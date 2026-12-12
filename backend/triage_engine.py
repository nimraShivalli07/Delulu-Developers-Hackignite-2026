import json
import logging
import os
import re
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from dotenv import load_dotenv
from pydantic import BaseModel, Field

from schemas import CategoryType, SentimentType, TriageResult, UrgencyType
from security import scrub_pii_for_llm

logger = logging.getLogger(__name__)

# Load .env from /backend if present
load_dotenv(Path(__file__).resolve().parent / ".env")

GEMINI_MODEL = "gemini-4-hydrogen"

SPAM_PATTERNS = [
    r"\bunsubscribe\b",
    r"\bcrypto\s+bonus\b",
    r"\bfree\s+backlinks\b",
    r"\bseo\s+services\b",
    r"\bcongratulations[!,\s]+you\s+(?:have\s+)?won\b",
    r"\bclaim\s+your\s+(?:prize|bonus|reward)\b",
    r"\b100%\s+free\b",
    r"\bwire\s+transfer\b",
    r"\bcasino\b",
    r"\bbuy\s+followers\b",
    r"\blimited\s+time\s+offer\b",
    r"\bsponsored\s+post\b",
    r"\bguaranteed\s+roi\b",
]

BUG_KEYWORDS = [
    "bug",
    "crash",
    "crashes",
    "crashing",
    "error 500",
    "http 500",
    "500 error",
    "502",
    "503",
    "404",
    "exception",
    "stack trace",
    "broken",
    "not loading",
    "stuck",
    "freeze",
    "freezing",
    "cannot login",
    "can't log in",
    "login failing",
    "failing",
    "checkout api",
    "outage",
    "timeout",
    "glitch",
    "unresponsive",
    "sso",
    "saml",
]

REFUND_KEYWORDS = [
    "refund",
    "money back",
    "chargeback",
    "charged twice",
    "double charge",
    "double charged",
    "duplicate charge",
    "overcharged",
    "billing error",
    "reimburse",
    "reimbursement",
    "unauthorized charge",
    "cancel my order",
    "return item",
    "damaged hardware",
]

RECOMMENDATION_KEYWORDS = [
    "recommend",
    "recommendation",
    "feature request",
    "suggestion",
    "suggest",
    "would love to see",
    "feedback",
    "improvement",
    "roadmap",
    "dark mode",
    "integration idea",
    "nice to have",
]

CRITICAL_SIGNALS = [
    "outage",
    "all users",
    "all eu customers",
    "production",
    "system down",
    "security breach",
    "data loss",
    "http 500",
    "error 500",
    "checkout api returning",
    "payment failing",
    "chargeback",
    "legal action",
    "lawyer",
    "urgent",
    "immediately",
    "completely down",
]

HIGH_SIGNALS = [
    "double charge",
    "charged twice",
    "cannot login",
    "can't log in",
    "login failing",
    "intermittently",
    "crashes",
    "crashing",
    "broken",
    "damaged",
    "escalate",
    "before friday",
    "still waiting",
    "no update",
    "asap",
]

ANGRY_SIGNALS = [
    "unacceptable",
    "ridiculous",
    "furious",
    "scam",
    "lawyer",
    "chargeback",
    "worst",
    "useless",
    "outrageous",
    "terrible",
    "incompetent",
]

FRUSTRATED_SIGNALS = [
    "still waiting",
    "no update",
    "again",
    "disappointed",
    "frustrating",
    "annoying",
    "multiple times",
    "hours",
    "broken",
    "stuck",
    "failing",
    "double charged",
    "charged twice",
    "damaged",
]

POSITIVE_SIGNALS = [
    "love",
    "great",
    "thanks",
    "thank you",
    "awesome",
    "appreciate",
    "excited",
    "happy",
    "helpful",
]

ID_PATTERNS = [
    r"\b(ORD[-_#]?\d{3,10})\b",
    r"\b(ACC(?:T)?[-_#]?\d{3,10})\b",
    r"\b(INV[-_#]?\d{3,10})\b",
    r"\b(TXN[-_#]?\d{3,10})\b",
    r"\bOrder\s*#?\s*([A-Z]{2,5}[-_]?\d{3,10}|\d{4,10})\b",
    r"\bAccount\s*(?:ID)?\s*#?\s*([A-Z]{2,5}[-_]?\d{3,10}|\d{4,10})\b",
]


class _GeminiTriageSchema(BaseModel):
    """JSON schema passed to Gemini structured outputs."""

    category: CategoryType
    confidence: float = Field(..., ge=0.0, le=1.0)
    reasoning: str
    urgency: UrgencyType
    sentiment: SentimentType
    order_or_account_id: Optional[str] = None
    summary: str
    requested_action: str
    draft_reply: str


class _GeminiReplySchema(BaseModel):
    """JSON schema for regenerating thread follow-up replies."""

    draft_reply: str
    summary: str
    sentiment: SentimentType


def _get_api_key() -> Optional[str]:
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key or key.lower() in {"your_key_here", "replace_me", "none", "null"}:
        return None
    return key


def extract_order_or_account_id(text: str) -> Optional[str]:
    """Deterministically extract order or account identifiers from text."""
    for pattern in ID_PATTERNS:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            raw = match.group(1).upper().replace("#", "").replace("_", "-")
            if raw.isdigit():
                return f"ORD-{raw}"
            return raw
    return None


def _friendly_first_name(sender_name: str, sender_email: str) -> str:
    if sender_name and sender_name.strip():
        return sender_name.strip().split()[0]
    local_part = sender_email.split("@")[0]
    cleaned = re.split(r"[._\-+]", local_part)[0]
    return cleaned.capitalize() if cleaned else "there"


def _build_grounded_summary(subject: str, body: str) -> str:
    clean_body = " ".join(body.strip().split())
    first_sentence = re.split(r"(?<=[.!?])\s+", clean_body)[0] if clean_body else subject
    if len(first_sentence) > 180:
        first_sentence = first_sentence[:177].rstrip() + "..."
    if subject.lower() in first_sentence.lower():
        return first_sentence
    return f"{subject}: {first_sentence}"


def _build_grounded_draft(
    sender_name: str,
    sender_email: str,
    category: CategoryType,
    urgency: UrgencyType,
    order_or_account_id: Optional[str],
    summary: str,
) -> str:
    if category == "Spam":
        return ""

    first_name = _friendly_first_name(sender_name, sender_email)
    ref_clause = f" regarding reference {order_or_account_id}" if order_or_account_id else ""

    if category == "Bug Report":
        priority_note = (
            "We have flagged this as a high-priority engineering issue and our on-call team is investigating."
            if urgency in {"Critical", "High"}
            else "Our engineering team is reviewing the behavior you reported."
        )
        return (
            f"Hi {first_name},\n\n"
            f"Thank you for reporting this issue{ref_clause}. {priority_note} "
            f"We are currently verifying the root cause based on the details you shared and will follow up "
            f"as soon as we have a confirmed update.\n\n"
            f"If you have any error timestamps or screenshots to add, please reply to this thread.\n\n"
            f"Best regards,\nSupport Team"
        )

    if category == "Refund Request":
        return (
            f"Hi {first_name},\n\n"
            f"Thank you for reaching out{ref_clause}. We have received your billing and refund inquiry "
            f"and routed it to our billing team for verification against your transaction records.\n\n"
            f"We cannot confirm an outcome until the review is complete, but a specialist will update you "
            f"directly on this thread as soon as the records are checked.\n\n"
            f"Best regards,\nBilling Support Team"
        )

    if category == "Recommendations":
        return (
            f"Hi {first_name},\n\n"
            f"Thank you for sharing your product recommendation{ref_clause}. We have logged your "
            f"feedback for our product team to review in upcoming planning.\n\n"
            f"We appreciate you helping us improve!\n\n"
            f"Best regards,\nProduct & Support Team"
        )

    # General Inquiry
    return (
        f"Hi {first_name},\n\n"
        f"Thank you for contacting us{ref_clause}. We have received your inquiry and our support team "
        f"is reviewing the details so we can share accurate documentation and next steps.\n\n"
        f"We will follow up shortly on this thread.\n\n"
        f"Best regards,\nSupport Team"
    )


def _offline_triage(
    sender_email: str,
    sender_name: str,
    subject: str,
    body: str,
) -> TriageResult:
    """Deterministic keyword/regex fallback engine when Gemini is unavailable."""
    combined = f"{subject}\n{body}"
    lower = combined.lower()

    order_or_account_id = extract_order_or_account_id(combined)

    spam_hits = [p for p in SPAM_PATTERNS if re.search(p, lower)]
    bug_hits = [kw for kw in BUG_KEYWORDS if kw in lower]
    refund_hits = [kw for kw in REFUND_KEYWORDS if kw in lower]
    rec_hits = [kw for kw in RECOMMENDATION_KEYWORDS if kw in lower]

    # Classify category
    if spam_hits and not refund_hits and not bug_hits:
        category: CategoryType = "Spam"
        matched_terms = [re.sub(r"\\b|\\s\+|[^a-zA-Z0-9 ]", "", p).strip() for p in spam_hits[:3]]
        confidence = min(0.97, 0.78 + 0.06 * len(spam_hits))
        reasoning = f"Spam patterns detected ({', '.join(t for t in matched_terms if t) or 'promotional blast'})"
    elif len(bug_hits) > len(refund_hits) and bug_hits:
        category = "Bug Report"
        confidence = min(0.95, 0.74 + 0.05 * len(bug_hits))
        reasoning = f"Technical defect keywords matched ({', '.join(bug_hits[:3])})"
    elif refund_hits:
        category = "Refund Request"
        confidence = min(0.95, 0.75 + 0.05 * len(refund_hits))
        reasoning = f"Billing/refund keywords matched ({', '.join(refund_hits[:3])})"
    elif bug_hits:
        category = "Bug Report"
        confidence = min(0.90, 0.72 + 0.05 * len(bug_hits))
        reasoning = f"Technical issue keywords matched ({', '.join(bug_hits[:3])})"
    elif rec_hits:
        category = "Recommendations"
        confidence = min(0.92, 0.78 + 0.05 * len(rec_hits))
        reasoning = f"Product feedback/recommendation matched ({', '.join(rec_hits[:3])})"
    else:
        category = "General Inquiry"
        confidence = 0.78
        reasoning = "No bug, refund, or spam triggers found; classified as general inquiry"

    # Sentiment
    angry_hits = [s for s in ANGRY_SIGNALS if s in lower]
    frustrated_hits = [s for s in FRUSTRATED_SIGNALS if s in lower]
    positive_hits = [s for s in POSITIVE_SIGNALS if s in lower]
    excl_count = combined.count("!")

    if angry_hits or excl_count >= 3 and category != "Spam":
        sentiment: SentimentType = "Angry"
    elif frustrated_hits:
        sentiment = "Frustrated"
    elif positive_hits and category == "General Inquiry":
        sentiment = "Positive"
    else:
        sentiment = "Neutral"

    # Urgency
    critical_hits = [s for s in CRITICAL_SIGNALS if s in lower]
    high_hits = [s for s in HIGH_SIGNALS if s in lower]

    if category == "Spam":
        urgency: UrgencyType = "Low"
    elif critical_hits:
        urgency = "Critical"
    elif high_hits or sentiment == "Angry":
        urgency = "High"
    elif category in {"Bug Report", "Refund Request"}:
        urgency = "Medium"
    else:
        urgency = "Low"

    summary = _build_grounded_summary(subject, body)

    if category == "Spam":
        requested_action = "Quarantine or ignore promotional spam; no customer reply needed."
    elif category == "Bug Report":
        requested_action = (
            f"Reproduce and escalate technical issue"
            f"{f' for {order_or_account_id}' if order_or_account_id else ''} to engineering."
        )
    elif category == "Refund Request":
        requested_action = (
            f"Verify billing ledger and eligibility"
            f"{f' for {order_or_account_id}' if order_or_account_id else ''} before issuing any refund."
        )
    elif category == "Recommendations":
        requested_action = "Log customer feature recommendation in product feedback backlog and thank sender."
    else:
        requested_action = "Provide accurate product/account information and close inquiry."

    draft_reply = _build_grounded_draft(
        sender_name=sender_name,
        sender_email=sender_email,
        category=category,
        urgency=urgency,
        order_or_account_id=order_or_account_id,
        summary=summary,
    )

    return TriageResult(
        category=category,
        confidence=round(confidence, 2),
        reasoning=reasoning,
        urgency=urgency,
        sentiment=sentiment,
        order_or_account_id=order_or_account_id,
        summary=summary,
        requested_action=requested_action,
        draft_reply=draft_reply,
    )


def triage_email(
    sender_email: str,
    sender_name: str,
    subject: str,
    body: str,
) -> Tuple[TriageResult, str]:
    """
    Analyze an email using Gemini (`gemini-4-hydrogen`) with structured JSON output.
    Automatically falls back to deterministic offline rules on missing key, rate limits, or errors.
    Returns (TriageResult, mode) where mode is 'gemini' or 'offline_fallback'.
    """
    api_key = _get_api_key()
    if not api_key:
        return _offline_triage(sender_email, sender_name, subject, body), "offline_fallback"

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        safe_subject = scrub_pii_for_llm(subject)
        safe_body = scrub_pii_for_llm(body)
        prompt = (
            "You are an enterprise customer support triage AI.\n"
            "Analyze the inbound email below and return strictly structured JSON.\n\n"
            "STRICT GROUNDING RULES FOR draft_reply:\n"
            "- NEVER invent order statuses, shipment tracking, account verification results, or internal logs.\n"
            "- NEVER promise or approve a refund, credit, or SLA compensation unless verified facts exist in the email.\n"
            "- Acknowledge the sender politely, reference any Order/Account ID mentioned in the email, and state "
            "that the team is investigating or verifying records.\n"
            "- For Spam, set draft_reply to an empty string \"\".\n"
            "- Keep reasoning concise (short tag/explanation under 140 chars).\n\n"
            f"Sender Name: {sender_name or 'Customer'}\n"
            f"Subject: {safe_subject}\n"
            f"Body:\n{safe_body}"
        )

        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_GeminiTriageSchema,
                temperature=0.1,
            ),
        )

        raw_text = (response.text or "").strip()
        if not raw_text:
            raise ValueError("Empty response from Gemini")

        parsed = _GeminiTriageSchema.model_validate(json.loads(raw_text))
        order_id = parsed.order_or_account_id
        if order_id and order_id.strip().lower() in {"", "null", "none", "n/a"}:
            order_id = None
        if not order_id:
            order_id = extract_order_or_account_id(f"{subject}\n{body}")

        result = TriageResult(
            category=parsed.category,
            confidence=round(float(parsed.confidence), 2),
            reasoning=parsed.reasoning.strip(),
            urgency="Low" if parsed.category == "Spam" else parsed.urgency,
            sentiment=parsed.sentiment,
            order_or_account_id=order_id,
            summary=parsed.summary.strip(),
            requested_action=parsed.requested_action.strip(),
            draft_reply="" if parsed.category == "Spam" else parsed.draft_reply.strip(),
        )
        return result, "gemini"
    except Exception as exc:
        logger.warning("Gemini triage unavailable (%s); using offline fallback.", exc)
        return _offline_triage(sender_email, sender_name, subject, body), "offline_fallback"


def regenerate_thread_reply(
    sender_name: str,
    sender_email: str,
    category: str,
    urgency: str,
    order_or_account_id: Optional[str],
    messages: List[Dict[str, str]],
) -> Tuple[str, Optional[str], Optional[SentimentType]]:
    """
    Regenerate a grounded draft reply using the full non-duplicate thread history.
    Returns (draft_reply, optional_updated_summary, optional_updated_sentiment).
    """
    if category == "Spam":
        return "", None, None

    api_key = _get_api_key()
    if api_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=api_key)
            transcript = "\n\n".join(
                f"[{idx + 1}] ({m['received_at']}) Subject: {scrub_pii_for_llm(m['subject'])}\n{scrub_pii_for_llm(m['body'])}"
                for idx, m in enumerate(messages)
            )
            prompt = (
                "You are an enterprise support escalation AI.\n"
                "The customer sent a follow-up message on an existing open ticket that has now been ESCALATED.\n"
                f"Category: {category} | Escalated Urgency: {urgency} | Reference ID: {order_or_account_id or 'None'}\n\n"
                "STRICT GROUNDING RULES:\n"
                "- Acknowledge the follow-up and apologize for the delay.\n"
                "- Confirm the ticket has been escalated internally for priority review.\n"
                "- NEVER fabricate order status, tracking numbers, or guarantee/approve a refund.\n\n"
                f"Thread History:\n{transcript}"
            )
            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_GeminiReplySchema,
                    temperature=0.1,
                ),
            )
            raw_text = (response.text or "").strip()
            if raw_text:
                parsed = _GeminiReplySchema.model_validate(json.loads(raw_text))
                return parsed.draft_reply.strip(), parsed.summary.strip(), parsed.sentiment
        except Exception as exc:
            logger.warning("Gemini thread reply regeneration failed (%s); using offline fallback.", exc)

    # Deterministic offline follow-up reply
    first_name = _friendly_first_name(sender_name, sender_email)
    ref_clause = f" (Reference: {order_or_account_id})" if order_or_account_id else ""
    latest_body = messages[-1]["body"] if messages else ""
    latest_lower = latest_body.lower()

    updated_sentiment: Optional[SentimentType] = None
    if any(s in latest_lower for s in ANGRY_SIGNALS):
        updated_sentiment = "Angry"
    elif any(s in latest_lower for s in FRUSTRATED_SIGNALS):
        updated_sentiment = "Frustrated"

    if category == "Refund Request":
        action_line = (
            "Our billing team is actively reviewing the transaction records and will verify eligibility "
            "before confirming the next steps."
        )
    elif category == "Bug Report":
        action_line = (
            "Our engineering team has been alerted to your follow-up and is prioritizing investigation "
            "of the reported issue."
        )
    else:
        action_line = (
            "Our support lead is reviewing the full thread to provide a verified response as soon as possible."
        )

    draft = (
        f"Hi {first_name},\n\n"
        f"Thank you for following up{ref_clause}, and we sincerely apologize for the wait. "
        f"We have noted your latest message (thread count: {len(messages)}) and escalated this ticket "
        f"to {urgency} priority.\n\n"
        f"{action_line}\n\n"
        f"We will update you directly on this thread with verified details.\n\n"
        f"Best regards,\nPriority Support Team"
    )
    return draft, None, updated_sentiment
