import difflib
import re
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple

from sqlalchemy.orm import Session

from database import Message, Ticket
from schemas import EmailIngestRequest, MessageOut, TicketOut
from security import sanitize_email_text
from sla_config import (
    bump_urgency,
    compute_remaining_sla_seconds,
    compute_sla_deadline,
    parse_iso_datetime,
    resolve_sla_hours,
    utc_now_iso,
)
from triage_engine import (
    extract_order_or_account_id,
    regenerate_thread_reply,
    triage_email,
)

STOPWORDS = {
    "the", "a", "an", "and", "or", "is", "are", "was", "were", "to", "for",
    "of", "in", "on", "with", "my", "our", "we", "i", "it", "this", "that",
    "please", "hi", "hello", "team", "support", "regarding", "about",
}

SENTIMENT_SEVERITY = {
    "Positive": 0,
    "Neutral": 1,
    "Frustrated": 2,
    "Angry": 3,
}


def normalize_subject(subject: str) -> str:
    """Strip common reply/forward prefixes and normalize whitespace."""
    cleaned = subject.strip()
    while True:
        updated = re.sub(r"^(?:re|fwd?|fw)\s*:\s*", "", cleaned, flags=re.IGNORECASE).strip()
        if updated == cleaned:
            break
        cleaned = updated
    return " ".join(cleaned.lower().split())


def normalize_text(text: str) -> str:
    """Collapse whitespace and lowercase for text comparison."""
    return " ".join(text.lower().split())


def _tokenize_meaningful(text: str) -> set[str]:
    tokens = set(re.findall(r"[a-z0-9]{3,}", text.lower()))
    return tokens - STOPWORDS


def _text_similarity(a: str, b: str) -> float:
    norm_a = normalize_text(a)
    norm_b = normalize_text(b)
    if not norm_a or not norm_b:
        return 0.0
    seq_ratio = difflib.SequenceMatcher(None, norm_a, norm_b).ratio()
    tok_a = _tokenize_meaningful(norm_a)
    tok_b = _tokenize_meaningful(norm_b)
    if tok_a and tok_b:
        jaccard = len(tok_a & tok_b) / len(tok_a | tok_b)
        return max(seq_ratio, jaccard)
    return seq_ratio


def _is_duplicate_body(incoming_body: str, sender_email: str, ticket: Ticket) -> bool:
    """Check whether the incoming email body is an exact or near-exact duplicate from same sender."""
    norm_incoming = normalize_text(incoming_body)
    for msg in ticket.messages:
        if msg.sender_email.strip().lower() != sender_email:
            continue
        norm_existing = normalize_text(msg.body)
        if norm_incoming == norm_existing:
            return True
        if difflib.SequenceMatcher(None, norm_incoming, norm_existing).ratio() >= 0.90:
            return True
    return False


def _find_duplicate_ticket_before_triage(
    db: Session,
    user_id: int,
    sender_email: str,
    incoming_body: str,
) -> Optional[Ticket]:
    """Quickly check open tickets for this user from same sender for exact/near-exact duplicate body."""
    open_tickets = (
        db.query(Ticket)
        .filter(
            Ticket.user_id == user_id,
            Ticket.is_deleted == False,  # noqa: E712
            Ticket.status != "Resolved",
            Ticket.sender_email == sender_email,
        )
        .all()
    )
    for ticket in open_tickets:
        if _is_duplicate_body(incoming_body, sender_email, ticket):
            return ticket
    return None


def _find_matching_open_ticket(
    db: Session,
    user_id: int,
    sender_email: str,
    subject: str,
    body: str,
    order_or_account_id: Optional[str],
    summary: str,
) -> Optional[Ticket]:
    """
    Match an inbound email against this user's existing open tickets by:
    1. Matching order_or_account_id
    2. Matching sender_email + normalized subject
    3. Matching sender_email + high text similarity in issue summary
    """
    open_tickets: List[Ticket] = (
        db.query(Ticket)
        .filter(
            Ticket.user_id == user_id,
            Ticket.is_deleted == False,  # noqa: E712
            Ticket.status != "Resolved",
        )
        .all()
    )

    # 1. Match by order_or_account_id
    if order_or_account_id:
        target_id = order_or_account_id.strip().upper()
        for ticket in open_tickets:
            if ticket.order_or_account_id and ticket.order_or_account_id.strip().upper() == target_id:
                return ticket

    # 2. Match by sender_email + normalized subject
    norm_subj = normalize_subject(subject)
    for ticket in open_tickets:
        if ticket.sender_email.strip().lower() == sender_email:
            if normalize_subject(ticket.subject) == norm_subj:
                return ticket

    # 3. Match by sender_email + high similarity in issue summary or body
    best_ticket: Optional[Ticket] = None
    best_score = 0.0
    for ticket in open_tickets:
        if ticket.sender_email.strip().lower() != sender_email:
            continue
        score = max(
            _text_similarity(summary, ticket.summary),
            _text_similarity(body, ticket.summary),
        )
        if score >= 0.58 and score > best_score:
            best_score = score
            best_ticket = ticket
    if best_ticket is not None:
        return best_ticket

    return None


def serialize_ticket(ticket: Ticket, now: Optional[datetime] = None) -> TicketOut:
    """Convert ORM Ticket into TicketOut with computed SLA seconds and message metrics."""
    remaining_seconds = compute_remaining_sla_seconds(ticket.sla_deadline, now=now)
    is_overdue = ticket.status != "Resolved" and remaining_seconds < 0
    messages_out = [MessageOut.model_validate(m) for m in ticket.messages]
    duplicate_count = sum(1 for m in messages_out if m.is_duplicate)

    return TicketOut(
        id=ticket.id,
        thread_key=ticket.thread_key,
        sender_email=ticket.sender_email,
        sender_name=ticket.sender_name,
        subject=ticket.subject,
        category=ticket.category,
        confidence=ticket.confidence,
        reasoning=ticket.reasoning,
        urgency=ticket.urgency,
        sentiment=ticket.sentiment,
        order_or_account_id=ticket.order_or_account_id,
        summary=ticket.summary,
        requested_action=ticket.requested_action,
        status=ticket.status,
        sla_hours=ticket.sla_hours,
        created_at=ticket.created_at,
        sla_deadline=ticket.sla_deadline,
        is_escalated=ticket.is_escalated,
        draft_reply=ticket.draft_reply,
        remaining_sla_seconds=remaining_seconds,
        is_overdue=is_overdue,
        message_count=len(messages_out),
        duplicate_count=duplicate_count,
        messages=messages_out,
    )


def process_inbound_email(
    db: Session,
    payload: EmailIngestRequest,
    user_id: int = 1,
) -> Tuple[Ticket, str, str]:
    """
    Run context-aware threading, duplicate prevention, and hybrid AI triage on an inbound email
    strictly scoped to `user_id`.
    Returns (ticket_orm, action, triage_mode).
    """
    sender_email = payload.sender_email.strip().lower()
    sender_name = sanitize_email_text(payload.sender_name.strip())
    subject = sanitize_email_text(payload.subject.strip()) or payload.subject.strip()
    body = sanitize_email_text(payload.body.strip()) or payload.body.strip()
    received_at = payload.received_at.strip() if payload.received_at else utc_now_iso()
    ext_id = (payload.external_message_id or "").strip() or None

    # Stage 0: Already-synced external message guard (idempotent inbox sync)
    if ext_id:
        already_synced = (
            db.query(Message)
            .join(Ticket)
            .filter(Ticket.user_id == user_id, Message.external_message_id == ext_id)
            .first()
        )
        if already_synced is not None:
            existing_t = db.query(Ticket).filter(Ticket.id == already_synced.ticket_id).first()
            if existing_t is not None:
                return existing_t, "already_synced", "skipped_synced"

    # Stage 1: Exact/near-exact duplicate body check from same sender
    dup_ticket = _find_duplicate_ticket_before_triage(db, user_id, sender_email, body)
    if dup_ticket is not None:
        dup_msg = Message(
            ticket_id=dup_ticket.id,
            external_message_id=ext_id,
            sender_email=sender_email,
            subject=subject,
            body=body,
            received_at=received_at,
            is_duplicate=True,
        )
        db.add(dup_msg)
        db.commit()
        db.refresh(dup_ticket)
        return dup_ticket, "duplicate_attached", "skipped_duplicate"

    # Stage 2: Run Hybrid AI Triage Engine
    triage, triage_mode = triage_email(
        sender_email=sender_email,
        sender_name=sender_name,
        subject=subject,
        body=body,
    )
    resolved_ref_id = triage.order_or_account_id or extract_order_or_account_id(f"{subject}\n{body}")

    # Stage 3: Match against existing open tickets for follow-up threading
    existing_ticket = _find_matching_open_ticket(
        db=db,
        user_id=user_id,
        sender_email=sender_email,
        subject=subject,
        body=body,
        order_or_account_id=resolved_ref_id,
        summary=triage.summary,
    )

    if existing_ticket is not None:
        # Double-check duplicate in case match happened via order_id
        if _is_duplicate_body(body, sender_email, existing_ticket):
            dup_msg = Message(
                ticket_id=existing_ticket.id,
                sender_email=sender_email,
                subject=subject,
                body=body,
                received_at=received_at,
                is_duplicate=True,
            )
            db.add(dup_msg)
            db.commit()
            db.refresh(existing_ticket)
            return existing_ticket, "duplicate_attached", "skipped_duplicate"

        # Follow-up on same issue: append message, bump urgency, escalate, regenerate reply
        followup_msg = Message(
            ticket_id=existing_ticket.id,
            external_message_id=ext_id,
            sender_email=sender_email,
            subject=subject,
            body=body,
            received_at=received_at,
            is_duplicate=False,
        )
        db.add(followup_msg)
        db.flush()
        db.refresh(existing_ticket)

        new_urgency = bump_urgency(existing_ticket.urgency)
        existing_ticket.urgency = new_urgency
        existing_ticket.is_escalated = True

        # Tighten SLA if urgency bumped (e.g. into Critical)
        target_sla_hours = resolve_sla_hours(existing_ticket.category, new_urgency)
        if target_sla_hours < existing_ticket.sla_hours:
            existing_ticket.sla_hours = target_sla_hours
            created_dt = parse_iso_datetime(existing_ticket.created_at)
            tightened_deadline = created_dt + timedelta(hours=target_sla_hours)
            old_deadline = parse_iso_datetime(existing_ticket.sla_deadline)
            if tightened_deadline < old_deadline:
                existing_ticket.sla_deadline = tightened_deadline.isoformat()

        # Escalate sentiment if latest message is worse
        if SENTIMENT_SEVERITY.get(triage.sentiment, 1) > SENTIMENT_SEVERITY.get(existing_ticket.sentiment, 1):
            existing_ticket.sentiment = triage.sentiment

        if not existing_ticket.order_or_account_id and resolved_ref_id:
            existing_ticket.order_or_account_id = resolved_ref_id

        thread_history = [
            {
                "sender_email": m.sender_email,
                "subject": m.subject,
                "body": m.body,
                "received_at": m.received_at,
            }
            for m in existing_ticket.messages
            if not m.is_duplicate
        ]
        new_draft, updated_summary, updated_sentiment = regenerate_thread_reply(
            sender_name=existing_ticket.sender_name or sender_name,
            sender_email=existing_ticket.sender_email,
            category=existing_ticket.category,
            urgency=existing_ticket.urgency,
            order_or_account_id=existing_ticket.order_or_account_id,
            messages=thread_history,
        )
        if new_draft:
            existing_ticket.draft_reply = new_draft
        if updated_summary:
            existing_ticket.summary = updated_summary
        if updated_sentiment and SENTIMENT_SEVERITY.get(updated_sentiment, 1) > SENTIMENT_SEVERITY.get(existing_ticket.sentiment, 1):
            existing_ticket.sentiment = updated_sentiment

        if existing_ticket.status == "New" and existing_ticket.category != "Spam":
            existing_ticket.status = "Draft Ready"

        db.commit()
        db.refresh(existing_ticket)
        return existing_ticket, "follow_up_escalated", triage_mode

    # Stage 4: Create a brand new ticket + initial message
    sla_hours = resolve_sla_hours(triage.category, triage.urgency)
    sla_deadline = compute_sla_deadline(received_at, sla_hours)
    thread_key = (
        f"ref:{resolved_ref_id.lower()}"
        if resolved_ref_id
        else f"subj:{sender_email}:{normalize_subject(subject)[:80]}"
    )
    initial_status = payload.initial_status or ("New" if triage.category == "Spam" else "Draft Ready")

    ticket = Ticket(
        user_id=user_id,
        thread_key=thread_key,
        sender_email=sender_email,
        sender_name=sender_name,
        subject=subject,
        category=triage.category,
        confidence=triage.confidence,
        reasoning=triage.reasoning,
        urgency=triage.urgency,
        sentiment=triage.sentiment,
        order_or_account_id=resolved_ref_id,
        summary=triage.summary,
        requested_action=triage.requested_action,
        status=initial_status,
        sla_hours=sla_hours,
        created_at=received_at,
        sla_deadline=sla_deadline,
        is_escalated=False,
        draft_reply=triage.draft_reply,
    )
    db.add(ticket)
    db.flush()

    initial_msg = Message(
        ticket_id=ticket.id,
        external_message_id=ext_id,
        sender_email=sender_email,
        subject=subject,
        body=body,
        received_at=received_at,
        is_duplicate=False,
    )
    db.add(initial_msg)
    db.commit()
    db.refresh(ticket)
    return ticket, "created", triage_mode
