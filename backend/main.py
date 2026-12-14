import csv
import io
import json
import os
import secrets
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional
from urllib.parse import urlencode

from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from assistant_service import handle_assistant_query
from database import EmailAccount, Message, Ticket, User, get_db, init_db
from imap_service import fetch_inbox_emails, resolve_imap_server, test_imap_login
from mail_tm_service import fetch_mail_tm_messages, provision_mail_tm_account
from oauth_service import revoke_and_purge_user_data
from sample_data import build_sample_emails
from smtp_service import send_smtp_email, send_smtp_reply
from schemas import (
    AssistantChatRequest,
    AssistantChatResponse,
    BulkUploadResponse,
    ComposeEmailRequest,
    EmailIngestRequest,
    EmailVerifyRequest,
    ImapLoginRequest,
    IngestResponse,
    MailboxSyncRequest,
    SlaConfigPayload,
    StatsResponse,
    SupabaseLoginRequest,
    TicketOut,
    TicketPatchRequest,
    TicketReplyRequest,
)
from supabase_auth_service import get_supabase_config, verify_supabase_access_token
from security import (
    clear_session_cookie,
    decrypt_secret,
    encrypt_secret,
    get_current_user,
    set_session_cookie,
    try_get_user_from_cookie,
    verify_email_exists_mx,
    write_audit_log,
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
    version="2.0.0",
    lifespan=lifespan,
)

_frontend_origin = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
_cors_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://correspond-iq.vercel.app",
]
if _frontend_origin and _frontend_origin not in _cors_origins:
    _cors_origins.append(_frontend_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    """Simple healthcheck endpoint."""
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Authentication & Google OAuth 2.0 (PKCE + HttpOnly Session Cookies)
# ---------------------------------------------------------------------------

def _serialize_user_session(db: Session, user: User) -> dict:
    accounts = (
        db.query(EmailAccount)
        .filter(EmailAccount.user_id == user.id)
        .all()
    )
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "auth_provider": user.auth_provider,
        "connected_accounts": [
            {
                "id": a.id,
                "provider": a.provider,
                "email_address": a.email_address,
                "scopes": a.scopes.split() if a.scopes else [],
                "last_synced_at": a.last_synced_at,
                "updated_at": a.updated_at,
            }
            for a in accounts
        ],
    }


@app.get("/api/auth/google/status")
def google_oauth_status():
    """Google OAuth login is disabled to prevent disabled_client errors."""
    return {
        "configured": False,
        "disabled": True,
    }


@app.get("/api/auth/google/login")
@app.get("/api/auth/google/connect")
@app.get("/api/auth/google/callback")
def google_oauth_disabled():
    """Disable all Google OAuth redirect and callback endpoints cleanly."""
    raise HTTPException(
        status_code=410,
        detail="Google OAuth login is disabled. Use Supabase Auth, Email + App Password, or Launch Live Demo Inbox.",
    )


@app.get("/api/auth/supabase/config")
def supabase_auth_config():
    """Return public Supabase project URL & anon key if configured in backend/.env."""
    return get_supabase_config()


@app.post("/api/auth/supabase")
def supabase_login(
    payload: SupabaseLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """Verify a Supabase JWT access token on the backend and issue an HttpOnly session cookie."""
    try:
        verified = verify_supabase_access_token(payload.access_token)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    now_iso = datetime.now(timezone.utc).isoformat()
    email_norm = verified["email"]
    user = db.query(User).filter(User.email == email_norm).first()
    if user is None:
        user = User(
            email=email_norm,
            name=verified["name"],
            auth_provider="supabase",
            created_at=now_iso,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif verified["name"] and user.name != verified["name"]:
        user.name = verified["name"]
        db.commit()
        db.refresh(user)

    set_session_cookie(response, user)
    write_audit_log(db, user.id, "supabase_login", f"Verified Supabase Auth login for {email_norm}")
    return _serialize_user_session(db, user)


@app.post("/api/auth/demo-inbox")
def launch_live_demo_inbox(
    response: Response,
    offline: bool = Query(default=False, description="Force offline local demo workspace without calling Mail.tm"),
    db: Session = Depends(get_db),
):
    """
    Provision a live temporary Mail.tm inbox (https://api.mail.tm), or seamlessly fall back
    to an offline local demo workspace when running offline, populate starter triage tickets,
    and set an HttpOnly session cookie.
    """
    offline_mode = offline
    addr = ""
    pw = ""
    token = ""
    if not offline_mode:
        try:
            addr, pw, token = provision_mail_tm_account()
        except ValueError:
            offline_mode = True

    if offline_mode:
        addr = f"demo_{secrets.token_hex(4)}@correspond.local"
        pw = ""
        token = ""

    provider_name = "offline_demo" if offline_mode else "mail_tm"
    display_name = "Offline Demo Inbox" if offline_mode else "Live Demo Inbox"

    now_iso = datetime.now(timezone.utc).isoformat()
    user = User(
        email=addr,
        name=display_name,
        auth_provider=provider_name,
        created_at=now_iso,
    )
    db.add(user)
    db.flush()

    acct = EmailAccount(
        user_id=user.id,
        provider=provider_name,
        email_address=addr,
        encrypted_access_token=encrypt_secret(token) if token else None,
        encrypted_imap_password=encrypt_secret(pw) if pw else None,
        last_synced_at=now_iso,
        created_at=now_iso,
        updated_at=now_iso,
    )
    db.add(acct)
    db.commit()
    db.refresh(user)

    synced_count = 0
    created_count = 0
    if not offline_mode:
        try:
            live_emails = fetch_mail_tm_messages(db, acct, max_results=25)
            if live_emails:
                batch = _process_email_batch(db, live_emails, user_id=user.id)
                synced_count += batch.processed
                created_count += batch.created_tickets
        except Exception:
            pass

    sample_batch = _process_email_batch(db, build_sample_emails(), user_id=user.id)
    set_session_cookie(response, user)
    write_audit_log(
        db,
        user.id,
        "demo_inbox_login",
        f"Provisioned {provider_name} inbox {addr}",
    )
    session_data = _serialize_user_session(db, user)
    session_data["initial_sync"] = {
        "processed": synced_count + sample_batch.processed,
        "created_tickets": created_count + sample_batch.created_tickets,
        "live_address": addr,
        "offline_mode": offline_mode,
    }
    return session_data


@app.post("/api/auth/verify-email")
def verify_email_endpoint(payload: EmailVerifyRequest):
    """Verify email syntax and real DNS MX records before connecting."""
    try:
        info = verify_email_exists_mx(payload.email)
        return {"valid": True, **info}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/auth/imap-login")
def imap_login(
    payload: ImapLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Strictly verify email syntax, DNS MX records, and actual encrypted IMAP SSL login (port 993)
    BEFORE creating any user or session. Encrypts App Password at rest with Fernet and syncs inbox.
    """
    try:
        verified = verify_email_exists_mx(payload.email)
        email_norm = verified["email"]
        provider = verified["provider"]
        host, port = resolve_imap_server(provider, email_norm, payload.imap_host, payload.imap_port)
        test_imap_login(
            provider=provider,
            email_address=email_norm,
            password=payload.password,
            imap_host=host,
            imap_port=port,
        )
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    now_iso = datetime.now(timezone.utc).isoformat()
    user = db.query(User).filter(User.email == email_norm).first()
    if user is None:
        user = User(
            email=email_norm,
            name=email_norm.split("@")[0],
            auth_provider="imap",
            created_at=now_iso,
        )
        db.add(user)
        db.flush()

    acct = (
        db.query(EmailAccount)
        .filter(
            EmailAccount.user_id == user.id,
            EmailAccount.provider == "imap",
            EmailAccount.email_address == email_norm,
        )
        .first()
    )
    if acct is None:
        acct = EmailAccount(
            user_id=user.id,
            provider="imap",
            email_address=email_norm,
            encrypted_imap_password=encrypt_secret(payload.password),
            imap_host=host,
            imap_port=port,
            created_at=now_iso,
            updated_at=now_iso,
        )
        db.add(acct)
    else:
        acct.encrypted_imap_password = encrypt_secret(payload.password)
        acct.imap_host = host
        acct.imap_port = port
        acct.updated_at = now_iso

    db.commit()
    db.refresh(user)

    synced_summary = {"processed": 0, "created_tickets": 0}
    try:
        emails = fetch_inbox_emails(
            provider=provider,
            email_address=email_norm,
            password=payload.password,
            imap_host=host,
            imap_port=port,
            limit=min(payload.limit, 25),
        )
        batch = _process_email_batch(db, emails, user_id=user.id)
        acct.last_synced_at = datetime.now(timezone.utc).isoformat()
        db.commit()
        synced_summary = {
            "processed": batch.processed,
            "created_tickets": batch.created_tickets,
        }
    except Exception:
        pass

    set_session_cookie(response, user)
    write_audit_log(db, user.id, "imap_login", f"Verified SSL IMAP login for {email_norm} ({host}:{port})")
    session_data = _serialize_user_session(db, user)
    session_data["initial_sync"] = synced_summary
    return session_data


@app.get("/api/auth/me")
def get_me(request: Request, db: Session = Depends(get_db)):
    """Return current authenticated user from HttpOnly session cookie."""
    user = try_get_user_from_cookie(request, db)
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return _serialize_user_session(db, user)


@app.post("/api/auth/logout")
def logout(
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
):
    """Clear HttpOnly session cookie."""
    user = try_get_user_from_cookie(request, db)
    if user is not None:
        write_audit_log(db, user.id, "logout", "User signed out")
    clear_session_cookie(response)
    return {"status": "logged_out"}


@app.post("/api/auth/disconnect-purge")
def disconnect_and_purge(
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Revoke Google OAuth tokens, delete encrypted tokens, purge user tickets, and sign out."""
    result = revoke_and_purge_user_data(db, current_user)
    clear_session_cookie(response)
    return {"status": "purged", **result}


# ---------------------------------------------------------------------------
# Email Sync & Ingestion (Scoped by current_user.id)
# ---------------------------------------------------------------------------

@app.post("/api/mailbox/sync-now", response_model=BulkUploadResponse)
def sync_connected_inbox_now(
    max_results: int = Query(default=25, ge=1, le=25),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Sync latest inbox emails for current_user using their stored Mail.tm or encrypted IMAP account."""
    acct = (
        db.query(EmailAccount)
        .filter(EmailAccount.user_id == current_user.id)
        .order_by(EmailAccount.updated_at.desc())
        .first()
    )
    if acct is None:
        raise HTTPException(
            status_code=400,
            detail="No connected email account found. Sign in with Email + Password or Launch Live Demo Inbox.",
        )

    try:
        if acct.provider == "offline_demo":
            return BulkUploadResponse(
                processed=0,
                created_tickets=0,
                escalated_follow_ups=0,
                duplicates_prevented=0,
                errors=[],
                tickets=[],
            )
        if acct.provider == "mail_tm":
            emails = fetch_mail_tm_messages(db, acct, max_results=max_results)
        elif acct.provider == "gmail_oauth":
            raise ValueError("Google OAuth sign-in is disabled. Please connect with Email + App Password or Live Demo Inbox.")
        else:
            raw_pwd = decrypt_secret(acct.encrypted_imap_password)
            if not raw_pwd:
                raise ValueError("Stored mailbox credentials are missing. Please reconnect your email account.")
            emails = fetch_inbox_emails(
                provider=None,
                email_address=acct.email_address,
                password=raw_pwd,
                imap_host=acct.imap_host,
                imap_port=acct.imap_port or 993,
                limit=max_results,
            )
            acct.last_synced_at = datetime.now(timezone.utc).isoformat()
            db.commit()
    except ValueError as exc:
        msg = str(exc)
        status_code = 401 if "revoked" in msg.lower() or "expired" in msg.lower() or "invalid" in msg.lower() else 400
        raise HTTPException(status_code=status_code, detail=msg) from exc

    return _process_email_batch(db, emails, user_id=current_user.id)


@app.post("/api/mailbox/sync-gmail", response_model=BulkUploadResponse)
def sync_gmail_oauth(
    max_results: int = Query(default=25, ge=1, le=25),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Disabled Google OAuth sync endpoint."""
    raise HTTPException(
        status_code=410,
        detail="Google OAuth sync is disabled. Use Sync Inbox Now instead.",
    )


@app.post("/api/mailbox/test")
def test_mailbox_connection(
    payload: MailboxSyncRequest,
    _current_user: User = Depends(get_current_user),
):
    """Verify IMAP App-Password credentials without persisting the password."""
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
def sync_real_mailbox(
    payload: MailboxSyncRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetch latest emails from an IMAP inbox (App-Password fallback) and triage them for current_user."""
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

    write_audit_log(db, current_user.id, "imap_sync", f"Synced {len(emails)} IMAP messages from {payload.email}")
    return _process_email_batch(db, emails, user_id=current_user.id)


@app.post("/api/emails/ingest", response_model=IngestResponse)
def ingest_single_email(
    payload: EmailIngestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Ingest a single pasted email, run threading/dedup and hybrid AI triage for current_user."""
    ticket, action, triage_mode = process_inbound_email(db, payload, user_id=current_user.id)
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
    user_id: int = 1,
) -> BulkUploadResponse:
    created_tickets = 0
    escalated_follow_ups = 0
    duplicates_prevented = 0
    touched_ticket_ids: List[int] = []

    for email in emails:
        ticket, action, _ = process_inbound_email(db, email, user_id=user_id)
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
        t = db.query(Ticket).filter(Ticket.id == tid, Ticket.user_id == user_id).first()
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Bulk ingest emails from an uploaded JSON or CSV file for current_user."""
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

    result = _process_email_batch(db, emails, user_id=current_user.id)
    result.errors = errors
    return result


@app.post("/api/emails/load-sample", response_model=BulkUploadResponse)
def load_sample_emails(
    reset: bool = Query(default=False, description="Clear current user's tickets before loading sample data"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Load realistic mixed emails for the authenticated user."""
    if reset:
        user_tickets = db.query(Ticket).filter(Ticket.user_id == current_user.id).all()
        for t in user_tickets:
            db.delete(t)
        db.commit()

    sample_emails = build_sample_emails()
    return _process_email_batch(db, sample_emails, user_id=current_user.id)


# ---------------------------------------------------------------------------
# Tickets, Bin, Stats & SLA (Strictly Isolated by current_user.id)
# ---------------------------------------------------------------------------

@app.get("/api/tickets", response_model=List[TicketOut])
def list_tickets(
    status: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    urgency: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return authenticated user's active tickets sorted by urgency and SLA breach risk."""
    query = db.query(Ticket).filter(
        Ticket.user_id == current_user.id,
        Ticket.is_deleted == False,  # noqa: E712
    )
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


@app.post("/api/emails/compose")
def compose_and_send_email(
    payload: ComposeEmailRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Compose and send a brand-new live email via the user's connected SMTP mailbox."""
    acct = (
        db.query(EmailAccount)
        .filter(EmailAccount.user_id == current_user.id, EmailAccount.provider == "imap")
        .order_by(EmailAccount.updated_at.desc())
        .first()
    )
    if acct is None:
        raise HTTPException(
            status_code=400,
            detail="Connect your real email account (Actions / Import → Connect Email Account) to send live emails.",
        )

    raw_pwd = decrypt_secret(acct.encrypted_imap_password)
    if not raw_pwd:
        raise HTTPException(status_code=400, detail="Stored mailbox credentials are missing.")

    try:
        send_smtp_email(
            from_email=acct.email_address,
            password=raw_pwd,
            to_email=payload.to_email,
            subject=payload.subject,
            body=payload.body,
            provider=acct.provider,
            imap_host=acct.imap_host,
            is_reply=False,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    write_audit_log(
        db,
        current_user.id,
        "compose_email",
        f"Sent email to {payload.to_email} ({payload.subject})",
    )
    return {
        "status": "sent",
        "from_email": acct.email_address,
        "to_email": payload.to_email,
        "subject": payload.subject,
    }


@app.post("/api/tickets/{ticket_id}/reply")
def send_ticket_reply(
    ticket_id: int,
    payload: TicketReplyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Send a real email reply via SMTP using the user's connected mailbox (when available),
    append the outbound message to the ticket thread, and optionally mark the ticket Resolved.
    """
    ticket = (
        db.query(Ticket)
        .filter(Ticket.id == ticket_id, Ticket.user_id == current_user.id)
        .first()
    )
    if ticket is None:
        raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found")

    reply_body = payload.body.strip()
    if not reply_body:
        raise HTTPException(status_code=400, detail="Reply body cannot be empty")

    acct = (
        db.query(EmailAccount)
        .filter(EmailAccount.user_id == current_user.id, EmailAccount.provider == "imap")
        .order_by(EmailAccount.updated_at.desc())
        .first()
    )

    delivery_mode = "recorded_local"
    if acct is not None:
        raw_pwd = decrypt_secret(acct.encrypted_imap_password)
        if not raw_pwd:
            raise HTTPException(status_code=400, detail="Stored mailbox credentials are missing.")
        latest_ext_id = None
        for m in reversed(ticket.messages or []):
            if m.external_message_id:
                latest_ext_id = m.external_message_id
                break
        try:
            send_smtp_reply(
                from_email=acct.email_address,
                password=raw_pwd,
                to_email=ticket.sender_email,
                subject=ticket.subject,
                body=reply_body,
                provider=acct.provider,
                imap_host=acct.imap_host,
                reply_to_message_id=latest_ext_id,
            )
            delivery_mode = "smtp_sent"
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    now_iso = datetime.now(timezone.utc).isoformat()
    outbound_msg = Message(
        ticket_id=ticket.id,
        sender_email=acct.email_address if acct else current_user.email,
        subject=ticket.subject if ticket.subject.lower().startswith("re:") else f"Re: {ticket.subject}",
        body=reply_body,
        received_at=now_iso,
        is_duplicate=False,
        external_message_id=f"outbound:{ticket.id}:{now_iso}",
    )
    db.add(outbound_msg)
    ticket.draft_reply = reply_body
    if payload.resolve_ticket:
        ticket.status = "Resolved"
    ticket.updated_at = now_iso
    db.commit()
    db.refresh(ticket)

    write_audit_log(
        db,
        current_user.id,
        "ticket_reply",
        f"Replied to ticket #{ticket.id} ({ticket.sender_email}) via {delivery_mode}",
    )
    return {
        "delivery_mode": delivery_mode,
        "ticket": serialize_ticket(ticket),
    }


@app.patch("/api/tickets/{ticket_id}", response_model=TicketOut)
def update_ticket(
    ticket_id: int,
    payload: TicketPatchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update ticket status, urgency, or edited draft_reply (owner-verified)."""
    ticket = (
        db.query(Ticket)
        .filter(Ticket.id == ticket_id, Ticket.user_id == current_user.id)
        .first()
    )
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
def list_bin_tickets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return soft-deleted tickets in the Bin for current_user."""
    tickets = (
        db.query(Ticket)
        .filter(Ticket.user_id == current_user.id, Ticket.is_deleted == True)  # noqa: E712
        .all()
    )
    now = datetime.now(timezone.utc)
    return [serialize_ticket(t, now=now) for t in tickets]


@app.delete("/api/tickets/{ticket_id}")
def move_ticket_to_bin(
    ticket_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Soft-delete a ticket by moving it to the Bin (owner-verified)."""
    ticket = (
        db.query(Ticket)
        .filter(Ticket.id == ticket_id, Ticket.user_id == current_user.id)
        .first()
    )
    if ticket is None:
        raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found")
    ticket.is_deleted = True
    db.commit()
    return {"status": "moved_to_bin", "id": ticket_id}


@app.post("/api/tickets/{ticket_id}/restore", response_model=TicketOut)
def restore_ticket_from_bin(
    ticket_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Restore a soft-deleted ticket from the Bin (owner-verified)."""
    ticket = (
        db.query(Ticket)
        .filter(Ticket.id == ticket_id, Ticket.user_id == current_user.id)
        .first()
    )
    if ticket is None:
        raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found")
    ticket.is_deleted = False
    db.commit()
    db.refresh(ticket)
    return serialize_ticket(ticket)


@app.get("/api/stats", response_model=StatsResponse)
def get_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return aggregate ticket and message counts strictly for current_user."""
    tickets = (
        db.query(Ticket)
        .filter(Ticket.user_id == current_user.id, Ticket.is_deleted == False)  # noqa: E712
        .all()
    )
    user_ticket_ids = [t.id for t in tickets]
    messages = (
        db.query(Message).filter(Message.ticket_id.in_(user_ticket_ids)).all()
        if user_ticket_ids
        else []
    )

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
def read_sla_config(_current_user: User = Depends(get_current_user)):
    """Return current SLA threshold hours per rule."""
    return get_sla_config()


@app.put("/api/sla-config")
def write_sla_config(
    payload: SlaConfigPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update SLA threshold hours and recalculate deadlines for current_user's open tickets."""
    updates = payload.to_rule_dict()
    if not updates:
        raise HTTPException(status_code=400, detail="Provide at least one SLA rule to update")

    updated = update_sla_config(updates)

    open_tickets = (
        db.query(Ticket)
        .filter(
            Ticket.user_id == current_user.id,
            Ticket.is_deleted == False,  # noqa: E712
            Ticket.status != "Resolved",
        )
        .all()
    )
    for ticket in open_tickets:
        new_hours = resolve_sla_hours(ticket.category, ticket.urgency)
        ticket.sla_hours = new_hours
        ticket.sla_deadline = compute_sla_deadline(ticket.created_at, new_hours)
    db.commit()

    return updated


@app.post("/api/assistant/chat", response_model=AssistantChatResponse)
def assistant_chat(
    payload: AssistantChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """In-app AI Triage Assistant for navigating emails, queues, and replies (user-scoped)."""
    return handle_assistant_query(db, user_id=current_user.id, message=payload.message)


# ---------------------------------------------------------------------------
# Standalone / Offline Desktop SPA Serving (active in PyInstaller .exe build)
# ---------------------------------------------------------------------------

def _resolve_frontend_dist() -> Optional[Path]:
    candidates = []
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(meipass) / "frontend_dist")
    if os.getenv("CORRESPOND_SERVE_SPA", "").strip() in {"1", "true", "yes"}:
        candidates.append(Path(__file__).resolve().parent.parent / "frontend" / "dist")
    for p in candidates:
        if (p / "index.html").is_file():
            return p
    return None


_SPA_DIST = _resolve_frontend_dist()
if _SPA_DIST is not None:
    _assets_dir = _SPA_DIST / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="spa_assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api" or full_path == "health":
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (_SPA_DIST / full_path).resolve()
        if full_path and candidate.is_file() and _SPA_DIST.resolve() in candidate.parents:
            return FileResponse(str(candidate))
        return FileResponse(str(_SPA_DIST / "index.html"))
