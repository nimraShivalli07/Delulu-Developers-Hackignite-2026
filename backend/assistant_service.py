import json
import os
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from database import Ticket
from security import scrub_pii_for_llm
from sla_config import URGENCY_RANK, compute_remaining_sla_seconds


def _ticket_brief(t: Ticket, now: datetime) -> Dict[str, Any]:
    rem = compute_remaining_sla_seconds(t.sla_deadline, now=now)
    return {
        "id": t.id,
        "subject": t.subject,
        "category": t.category,
        "urgency": t.urgency,
        "status": t.status,
        "order_or_account_id": t.order_or_account_id,
        "is_escalated": t.is_escalated,
        "remaining_sla_seconds": rem,
        "is_overdue": t.status != "Resolved" and rem < 0,
        "summary": t.summary,
        "requested_action": t.requested_action,
    }


def _format_rem(seconds: int) -> str:
    if seconds < 0:
        mins = max(1, abs(seconds) // 60)
        return f"OVERDUE by {mins}m"
    hrs = seconds // 3600
    mins = (seconds % 3600) // 60
    return f"{hrs}h {mins}m left"


def handle_assistant_query(
    db: Session,
    user_id: int,
    message: str,
) -> Dict[str, Any]:
    """
    Answer user questions about their tickets, help navigate queues/filters,
    and surface tickets ready for reply—strictly scoped to `user_id`.
    """
    text = (message or "").strip()
    lower = text.lower()
    now = datetime.now(timezone.utc)

    tickets: List[Ticket] = (
        db.query(Ticket)
        .filter(Ticket.user_id == user_id, Ticket.is_deleted == False)  # noqa: E712
        .all()
    )
    open_tickets = [t for t in tickets if t.status != "Resolved"]
    open_tickets.sort(
        key=lambda t: (
            URGENCY_RANK.get(t.urgency, 99),
            compute_remaining_sla_seconds(t.sla_deadline, now=now),
        )
    )

    action: Optional[Dict[str, str]] = None
    matched: List[Ticket] = []
    deterministic_reply = ""

    # 1. Check explicit Ticket ID (#10 or ticket 10) or Order/Account ID (ORD-9104 / ACC-9042)
    tid_match = re.search(r"(?:#|ticket\s+)(\d+)\b", lower)
    ref_match = re.search(r"\b((?:ORD|ACC|ACCT|INV|TXN)[-_]?\d{3,10})\b", text, flags=re.I)

    if tid_match:
        tid = int(tid_match.group(1))
        found = next((t for t in tickets if t.id == tid), None)
        if found:
            matched = [found]
            rem = compute_remaining_sla_seconds(found.sla_deadline, now=now)
            action = {"type": "open_ticket", "target": str(found.id), "label": f"Open Ticket #{found.id} & Reply"}
            deterministic_reply = (
                f"Ticket #{found.id} ({found.urgency} • {found.category} • {found.status}, {_format_rem(rem)}): "
                f"{found.summary} Requested action: {found.requested_action}"
            )
        else:
            deterministic_reply = f"I couldn't find an active Ticket #{tid} in your workspace."

    elif ref_match:
        ref = ref_match.group(1).upper()
        matched = [t for t in tickets if t.order_or_account_id and t.order_or_account_id.upper() == ref]
        if matched:
            top = matched[0]
            action = {"type": "open_ticket", "target": str(top.id), "label": f"Open #{top.id} ({ref})"}
            deterministic_reply = (
                f"Found {len(matched)} ticket(s) for {ref}. Top match is #{top.id} ({top.urgency}, {top.status}): {top.summary}"
            )
        else:
            deterministic_reply = f"No tickets matched reference {ref}."

    # 2. Navigation / Queue Intents
    elif any(k in lower for k in ["dashboard", "analytics", "pie chart", "overview"]):
        action = {"type": "navigate", "target": "dashboard", "label": "Go to Dashboard"}
        deterministic_reply = (
            f"You currently have {len(tickets)} total tickets ({len(open_tickets)} open). "
            "Click below to open the Operations Dashboard with the Urgency Pie Chart & SLA health bars."
        )

    elif any(k in lower for k in ["bin", "trash", "deleted", "restore"]):
        action = {"type": "navigate", "target": "bin", "label": "Open Bin / Trash"}
        deterministic_reply = "Opening your Bin / Trash view so you can review or restore deleted tickets."

    elif any(k in lower for k in ["overdue", "breach", "late", "expired"]):
        overdue = [t for t in open_tickets if compute_remaining_sla_seconds(t.sla_deadline, now=now) < 0]
        matched = overdue[:4]
        action = {"type": "filter_kpi", "target": "overdue", "label": "Filter Overdue SLAs"}
        if overdue:
            deterministic_reply = (
                f"There are {len(overdue)} overdue ticket(s) right now. "
                f"Most urgent: #{overdue[0].id} ({overdue[0].subject}). Click below to filter the board or open one to reply."
            )
        else:
            deterministic_reply = "Great news — you have 0 overdue tickets right now!"

    elif any(k in lower for k in ["refund", "money", "chargeback", "billing"]):
        refunds = [t for t in open_tickets if t.category == "Refund Request"]
        refunds.sort(key=lambda t: compute_remaining_sla_seconds(t.sla_deadline, now=now))
        matched = refunds[:4]
        action = {"type": "navigate", "target": "refunds", "label": "Go to Refunds & Timers"}
        if refunds:
            rem = compute_remaining_sla_seconds(refunds[0].sla_deadline, now=now)
            deterministic_reply = (
                f"You have {len(refunds)} open Refund Request(s), sorted by least time left. "
                f"Most urgent is #{refunds[0].id} ({_format_rem(rem)}): {refunds[0].subject}."
            )
        else:
            deterministic_reply = "No open refund requests right now."

    elif any(k in lower for k in ["spam", "phish", "suspicious", "quarantine"]):
        spams = [t for t in tickets if t.category == "Spam"]
        matched = spams[:4]
        action = {"type": "navigate", "target": "spam", "label": "Go to Spam & Security"}
        deterministic_reply = f"You have {len(spams)} ticket(s) in Spam & Security with automated URL/domain checks."

    elif any(k in lower for k in ["inquir", "faq", "password", "2fa", "question"]):
        inqs = [t for t in tickets if t.category == "General Inquiry"]
        matched = inqs[:4]
        action = {"type": "navigate", "target": "inquiries", "label": "Go to Inquiries & FAQs"}
        deterministic_reply = f"You have {len(inqs)} ticket(s) in Inquiries & FAQs."

    elif any(k in lower for k in ["recommend", "feedback", "feature", "suggestion"]):
        recs = [t for t in tickets if t.category == "Recommendations"]
        matched = recs[:4]
        action = {"type": "navigate", "target": "recommendations", "label": "Go to Recommendations"}
        deterministic_reply = f"You have {len(recs)} product recommendation/feedback ticket(s)."

    elif any(k in lower for k in ["duplicate", "dups", "repeated"]):
        dups = [t for t in tickets if any(m.is_duplicate for m in t.messages)]
        matched = dups[:4]
        action = {"type": "filter_kpi", "target": "duplicates", "label": "Show Duplicates Only"}
        deterministic_reply = f"{len(dups)} ticket(s) have blocked duplicate emails attached."

    elif any(k in lower for k in ["escalat", "follow-up", "followup", "thread"]):
        esc = [t for t in tickets if t.is_escalated]
        matched = esc[:4]
        action = {"type": "filter_kpi", "target": "escalated", "label": "Filter Escalated Threads"}
        deterministic_reply = f"You have {len(esc)} escalated follow-up thread(s)."

    elif any(k in lower for k in ["reply", "respond", "draft", "urgent", "priority", "critical", "need"]):
        matched = open_tickets[:4]
        if matched:
            top = matched[0]
            rem = compute_remaining_sla_seconds(top.sla_deadline, now=now)
            action = {"type": "open_ticket", "target": str(top.id), "label": f"Open #{top.id} to Reply"}
            deterministic_reply = (
                f"Top ticket needing a reply is #{top.id} ({top.urgency} • {top.category}, {_format_rem(rem)}): "
                f"\"{top.subject}\". Click it below to review/edit the grounded AI draft and send."
            )
        else:
            deterministic_reply = "All tickets are currently resolved — nothing waiting for a reply!"

    else:
        # Keyword search across sender, subject, summary
        tokens = [w for w in re.findall(r"[a-z0-9]{3,}", lower) if w not in {"show", "find", "emails", "email", "ticket", "tickets", "help", "with", "about", "what", "which"}]
        if tokens:
            matched = [
                t
                for t in tickets
                if any(
                    tok in t.subject.lower()
                    or tok in t.summary.lower()
                    or tok in t.sender_name.lower()
                    or tok in t.sender_email.lower()
                    for tok in tokens
                )
            ][:4]
        if matched:
            top = matched[0]
            action = {"type": "open_ticket", "target": str(top.id), "label": f"Open Ticket #{top.id}"}
            deterministic_reply = f"Found {len(matched)} matching ticket(s). Click any ticket below to inspect the thread and reply."
        else:
            matched = open_tickets[:3]
            action = {"type": "navigate", "target": "board", "label": "View Action Board"}
            deterministic_reply = (
                f"You have {len(open_tickets)} open tickets ({sum(1 for t in open_tickets if compute_remaining_sla_seconds(t.sla_deadline, now=now) < 0)} overdue). "
                "Ask me things like \"What's overdue?\", \"Show urgent refunds\", \"Open #10 to reply\", or \"Go to Dashboard\"."
            )

    # Optional Gemini polish (strictly PII-scrubbed, zero crash fallback)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if api_key and api_key.lower() not in {"your_key_here", "replace_me"} and len(text.split()) >= 4:
        try:
            from google import genai
            from google.genai import types

            context_rows = [
                {
                    "id": t.id,
                    "urgency": t.urgency,
                    "category": t.category,
                    "status": t.status,
                    "ref": t.order_or_account_id,
                    "sla": _format_rem(compute_remaining_sla_seconds(t.sla_deadline, now=now)),
                    "summary": scrub_pii_for_llm(t.summary)[:120],
                }
                for t in (matched or open_tickets[:5])
            ]
            client = genai.Client(api_key=api_key)
            prompt = (
                "You are Correspond's helpful in-app Email Triage Assistant.\n"
                "Answer in 1-2 short, clear sentences using ONLY the ticket context provided. "
                "Guide the user on which ticket to open or which queue to check.\n\n"
                f"User query: {scrub_pii_for_llm(text)}\n"
                f"Relevant tickets JSON: {json.dumps(context_rows)}"
            )
            resp = client.models.generate_content(
                model="gemini-4-hydrogen",
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.2),
            )
            ai_text = (resp.text or "").strip()
            if ai_text:
                deterministic_reply = ai_text
        except Exception:
            pass

    return {
        "reply": deterministic_reply,
        "action": action,
        "suggested_tickets": [_ticket_brief(t, now) for t in matched],
    }
