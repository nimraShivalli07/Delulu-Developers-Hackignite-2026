import csv
import io
import json
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import Depends, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from database import Message, Ticket, get_db, init_db
from imap_service import fetch_inbox_emails, test_imap_login
from sample_data import build_sample_emails
from schemas import (
    BulkUploadResponse,
    EmailIngestRequest,
    IngestResponse,
    MailboxSyncRequest,
    SlaConfigPayload,
    StatsResponse,
    TicketOut,
    TicketPatchRequest,
)
from sla_config import (
    URGENCY_RANK,
    compute_remaining_sla_seconds,
    compute_sla_deadline,
    get_sla_config,
    resolve_sla_hours,
    update_sla_config,
)
from threading_service import process_inbound_email, serialize_ticket


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Smart Email Triage & Action Board API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    """Simple healthcheck endpoint."""
    return {"status": "ok"}


@app.post("/api/mailbox/test")
def test_mailbox_connection(payload: MailboxSyncRequest):
    """Verify real email IMAP credentials without persisting the password."""
    try:
        inbox_count = test_imap_login(
            provider=payload.provider,
            email_address=payload.email,
            password=payload.password,
            imap_host=payload.imap_host,
            imap_port=payload.imap_port,
        )
        return {
            "status": "connected",
            "provider": payload.provider,
            "email": payload.email,
            "inbox_count": inbox_count,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/mailbox/sync", response_model=BulkUploadResponse)
def sync_real_mailbox(payload: MailboxSyncRequest, db: Session = Depends(get_db)):
    """Fetch latest emails from a real IMAP inbox and triage them into triage.db."""
    try:
        emails = fetch_inbox_emails(
            provider=payload.provider,
            email_address=payload.email,
            password=payload.password,
            imap_host=payload.imap_host,
            imap_port=payload.imap_port,
            limit=payload.limit,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return _process_email_batch(db, emails)


@app.post("/api/emails/ingest", response_model=IngestResponse)
def ingest_single_email(payload: EmailIngestRequest, db: Session = Depends(get_db)):
    """Ingest a single pasted email, run threading/dedup and hybrid AI triage."""
    ticket, action, triage_mode = process_inbound_email(db, payload)
    return IngestResponse(
        action=action,
        triage_mode=triage_mode,
        ticket=serialize_ticket(ticket),
    )


def _extract_email_from_mapping(row: Dict[str, object], index: int) -> EmailIngestRequest:
    normalized = {str(k).strip().lower(): v for k, v in row.items() if k is not None}

    def pick(*keys: str) -> str:
        for key in keys:
            val = normalized.get(key)
            if val is not None and str(val).strip():
                return str(val).strip()
        return ""

    sender_email = pick("sender_email", "from_email", "from", "email", "sender")
    sender_name = pick("sender_name", "from_name", "name")
    subject = pick("subject", "title")
    body = pick("body", "message", "content", "text", "description")
    received_at = pick("received_at", "timestamp", "created_at", "date") or None

    if not sender_email or not subject or not body:
        raise ValueError(
            f"Row {index}: missing required field(s) among sender_email, subject, and body"
        )

    return EmailIngestRequest(
        sender_email=sender_email,
        sender_name=sender_name,
        subject=subject,
        body=body,
        received_at=received_at,
    )


def _process_email_batch(
    db: Session,
    emails: List[EmailIngestRequest],
) -> BulkUploadResponse:
    created_tickets = 0
    escalated_follow_ups = 0
    duplicates_prevented = 0
    touched_ticket_ids: List[int] = []

    for email in emails:
        ticket, action, _ = process_inbound_email(db, email)
        if action == "created":
            created_tickets += 1
        elif action == "follow_up_escalated":
            escalated_follow_ups += 1
        elif action == "duplicate_attached":
            duplicates_prevented += 1

        if ticket.id not in touched_ticket_ids:
            touched_ticket_ids.append(ticket.id)

    now = datetime.now(timezone.utc)
    tickets_out: List[TicketOut] = []
    for tid in touched_ticket_ids:
        t = db.query(Ticket).filter(Ticket.id == tid).first()
        if t is not None:
            tickets_out.append(serialize_ticket(t, now=now))

    return BulkUploadResponse(
        processed=len(emails),
        created_tickets=created_tickets,
        escalated_follow_ups=escalated_follow_ups,
        duplicates_prevented=duplicates_prevented,
        errors=[],
        tickets=tickets_out,
    )


@app.post("/api/emails/upload", response_model=BulkUploadResponse)
async def upload_emails_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Bulk ingest emails from an uploaded JSON or CSV file."""
    raw_bytes = await file.read()
    try:
        text = raw_bytes.decode("utf-8-sig").strip()
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="Uploaded file must be UTF-8 encoded") from exc

    if not text:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    filename = (file.filename or "").lower()
    is_json = filename.endswith(".json") or text.startswith("[") or text.startswith("{")

    emails: List[EmailIngestRequest] = []
    errors: List[str] = []

    if is_json:
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid JSON file: {exc}") from exc

        if isinstance(parsed, dict) and isinstance(parsed.get("emails"), list):
            rows = parsed["emails"]
        elif isinstance(parsed, list):
            rows = parsed
        else:
            raise HTTPException(
                status_code=400,
                detail="JSON upload must be a list of email objects or {'emails': [...]}",
            )

        for idx, item in enumerate(rows, start=1):
            if not isinstance(item, dict):
                errors.append(f"Row {idx}: expected JSON object")
                continue
            try:
                emails.append(_extract_email_from_mapping(item, idx))
            except ValueError as exc:
                errors.append(str(exc))
    else:
        reader = csv.DictReader(io.StringIO(text))
        if not reader.fieldnames:
            raise HTTPException(status_code=400, detail="CSV file is missing a header row")
        for idx, row in enumerate(reader, start=1):
            try:
                emails.append(_extract_email_from_mapping(row, idx))
            except ValueError as exc:
                errors.append(str(exc))

    if not emails and errors:
        raise HTTPException(status_code=400, detail="; ".join(errors))

    result = _process_email_batch(db, emails)
    result.errors = errors
    return result


@app.post("/api/emails/load-sample", response_model=BulkUploadResponse)
def load_sample_emails(
    reset: bool = Query(default=False, description="Clear existing tickets/messages before loading sample data"),
    db: Session = Depends(get_db),
):
    """Load 10 realistic mixed emails demonstrating triage, threading, dedup, and SLA risk."""
    if reset:
        db.query(Message).delete()
        db.query(Ticket).delete()
        db.commit()

    sample_emails = build_sample_emails()
    return _process_email_batch(db, sample_emails)


@app.get("/api/tickets", response_model=List[TicketOut])
def list_tickets(
    status: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    urgency: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Return tickets sorted by urgency and SLA breach risk, including messages and remaining SLA seconds."""
    query = db.query(Ticket).filter(Ticket.is_deleted == False)  # noqa: E712
    if status:
        query = query.filter(Ticket.status == status)
    if category:
        query = query.filter(Ticket.category == category)
    if urgency:
        query = query.filter(Ticket.urgency == urgency)

    tickets = query.all()
    if search:
        needle = search.strip().lower()
        tickets = [
            t
            for t in tickets
            if needle in t.subject.lower()
            or needle in t.sender_email.lower()
            or needle in t.sender_name.lower()
            or needle in t.summary.lower()
            or (t.order_or_account_id and needle in t.order_or_account_id.lower())
        ]

    now = datetime.now(timezone.utc)
    serialized = [serialize_ticket(t, now=now) for t in tickets]

    serialized.sort(
        key=lambda t: (
            1 if t.status == "Resolved" else 0,
            URGENCY_RANK.get(t.urgency, 99),
            t.remaining_sla_seconds,
        )
    )
    return serialized


@app.patch("/api/tickets/{ticket_id}", response_model=TicketOut)
def update_ticket(
    ticket_id: int,
    payload: TicketPatchRequest,
    db: Session = Depends(get_db),
):
    """Update ticket status, urgency, or edited draft_reply."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found")

    if payload.status is not None:
        ticket.status = payload.status

    if payload.urgency is not None and payload.urgency != ticket.urgency:
        ticket.urgency = payload.urgency
        new_sla_hours = resolve_sla_hours(ticket.category, ticket.urgency)
        ticket.sla_hours = new_sla_hours
        ticket.sla_deadline = compute_sla_deadline(ticket.created_at, new_sla_hours)

    if payload.draft_reply is not None:
        ticket.draft_reply = payload.draft_reply

    db.commit()
    db.refresh(ticket)
    return serialize_ticket(ticket)


@app.get("/api/bin", response_model=List[TicketOut])
def list_bin_tickets(db: Session = Depends(get_db)):
    """Return soft-deleted tickets in the Bin."""
    tickets = db.query(Ticket).filter(Ticket.is_deleted == True).all()  # noqa: E712
    now = datetime.now(timezone.utc)
    return [serialize_ticket(t, now=now) for t in tickets]


@app.delete("/api/tickets/{ticket_id}")
def move_ticket_to_bin(ticket_id: int, db: Session = Depends(get_db)):
    """Soft-delete a ticket by moving it to the Bin."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found")
    ticket.is_deleted = True
    db.commit()
    return {"status": "moved_to_bin", "id": ticket_id}


@app.post("/api/tickets/{ticket_id}/restore", response_model=TicketOut)
def restore_ticket_from_bin(ticket_id: int, db: Session = Depends(get_db)):
    """Restore a soft-deleted ticket from the Bin."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found")
    ticket.is_deleted = False
    db.commit()
    db.refresh(ticket)
    return serialize_ticket(ticket)


@app.get("/api/stats", response_model=StatsResponse)
def get_stats(db: Session = Depends(get_db)):
    """Return aggregate ticket and message counts by status, category, urgency, escalation, and SLA breach."""
    tickets = db.query(Ticket).filter(Ticket.is_deleted == False).all()  # noqa: E712
    messages = db.query(Message).all()

    by_status: Dict[str, int] = {
        "New": 0,
        "Draft Ready": 0,
        "Ticket Created": 0,
        "Resolved": 0,
    }
    by_category: Dict[str, int] = {
        "Bug Report": 0,
        "Refund Request": 0,
        "General Inquiry": 0,
        "Recommendations": 0,
        "Spam": 0,
    }
    by_urgency: Dict[str, int] = {
        "Critical": 0,
        "High": 0,
        "Medium": 0,
        "Low": 0,
    }

    now = datetime.now(timezone.utc)
    escalated_count = 0
    overdue_count = 0
    open_count = 0

    for t in tickets:
        by_status[t.status] = by_status.get(t.status, 0) + 1
        by_category[t.category] = by_category.get(t.category, 0) + 1
        by_urgency[t.urgency] = by_urgency.get(t.urgency, 0) + 1
        if t.is_escalated:
            escalated_count += 1
        if t.status != "Resolved":
            open_count += 1
            if compute_remaining_sla_seconds(t.sla_deadline, now=now) < 0:
                overdue_count += 1

    duplicate_blocked = sum(1 for m in messages if m.is_duplicate)

    return StatsResponse(
        total_tickets=len(tickets),
        open_tickets=open_count,
        total_messages=len(messages),
        duplicate_messages_blocked=duplicate_blocked,
        escalated=escalated_count,
        overdue=overdue_count,
        by_status=by_status,
        by_category=by_category,
        by_urgency=by_urgency,
    )


@app.get("/api/sla-config")
def read_sla_config():
    """Return current SLA threshold hours per rule."""
    return get_sla_config()


@app.put("/api/sla-config")
def write_sla_config(
    payload: SlaConfigPayload,
    db: Session = Depends(get_db),
):
    """Update SLA threshold hours and recalculate deadlines for open tickets."""
    updates = payload.to_rule_dict()
    if not updates:
        raise HTTPException(status_code=400, detail="Provide at least one SLA rule to update")

    updated = update_sla_config(updates)

    open_tickets = db.query(Ticket).filter(Ticket.status != "Resolved").all()
    for ticket in open_tickets:
        new_hours = resolve_sla_hours(ticket.category, ticket.urgency)
        ticket.sla_hours = new_hours
        ticket.sla_deadline = compute_sla_deadline(ticket.created_at, new_hours)
    db.commit()

    return updated
