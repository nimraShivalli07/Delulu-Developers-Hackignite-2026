import base64
import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone
from email.utils import parseaddr, parsedate_to_datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlencode

import requests
from dotenv import load_dotenv
from sqlalchemy.orm import Session

from database import EmailAccount, OAuthState, Ticket, User
from schemas import EmailIngestRequest
from security import (
    decrypt_secret,
    encrypt_secret,
    sanitize_email_text,
    write_audit_log,
)

GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo"
GOOGLE_REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke"
GMAIL_MESSAGES_ENDPOINT = "https://gmail.googleapis.com/gmail/v1/users/me/messages"

LEAST_PRIVILEGE_SCOPES = [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/gmail.readonly",
]


def get_google_oauth_config() -> Dict[str, str]:
    """Read Google OAuth settings strictly from environment variables (reloading backend/.env)."""
    load_dotenv(Path(__file__).resolve().parent / ".env", override=True)
    redirect_uri = (
        os.getenv("GOOGLE_REDIRECT_URI", "").strip()
        or os.getenv("REDIRECT_URI", "http://localhost:8000/api/auth/google/callback").strip()
    )
    return {
        "client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        "client_secret": os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
        "redirect_uri": redirect_uri,
        "frontend_url": os.getenv("FRONTEND_URL", "http://localhost:5173").strip().rstrip("/"),
    }


def is_google_oauth_configured() -> bool:
    cfg = get_google_oauth_config()
    return bool(
        cfg["client_id"]
        and cfg["client_secret"]
        and not cfg["client_id"].startswith("your_")
        and not cfg["client_secret"].startswith("your_")
    )


def _pkce_challenge(code_verifier: str) -> str:
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")


def create_google_auth_url(
    db: Session,
    intent: str = "login",
    user_id: Optional[int] = None,
    include_send_scope: bool = False,
) -> str:
    """Create a Google OAuth 2.0 + PKCE authorization URL with cryptographic CSRF state."""
    cfg = get_google_oauth_config()
    if not is_google_oauth_configured():
        raise ValueError(
            "Google OAuth credentials are not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env."
        )

    state = secrets.token_urlsafe(32)
    code_verifier = secrets.token_urlsafe(64)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=10)

    db_state = OAuthState(
        state=state,
        user_id=user_id,
        code_verifier=code_verifier,
        intent=intent,
        created_at=now.isoformat(),
        expires_at=expires.isoformat(),
    )
    db.add(db_state)
    db.commit()

    scopes = list(LEAST_PRIVILEGE_SCOPES)
    if include_send_scope:
        scopes.append("https://www.googleapis.com/auth/gmail.send")

    params = {
        "client_id": cfg["client_id"],
        "redirect_uri": cfg["redirect_uri"],
        "response_type": "code",
        "scope": " ".join(scopes),
        "state": state,
        "code_challenge": _pkce_challenge(code_verifier),
        "code_challenge_method": "S256",
        "access_type": "offline",
        "prompt": "consent",
    }
    return f"{GOOGLE_AUTH_ENDPOINT}?{urlencode(params)}"


def complete_google_oauth_callback(
    db: Session,
    code: str,
    state: str,
) -> Tuple[User, str]:
    """
    Verify one-time CSRF state, exchange authorization code + PKCE verifier for tokens,
    encrypt tokens at rest with AES-256-GCM, and return (User, intent).
    """
    cfg = get_google_oauth_config()
    stored = db.query(OAuthState).filter(OAuthState.state == state).first()
    if stored is None:
        raise ValueError("Invalid or expired OAuth state parameter (CSRF check failed).")

    expires_dt = datetime.fromisoformat(stored.expires_at)
    intent = stored.intent
    existing_user_id = stored.user_id
    code_verifier = stored.code_verifier

    # Consume state immediately (one-time use)
    db.delete(stored)
    db.commit()

    if datetime.now(timezone.utc) > expires_dt:
        raise ValueError("OAuth login session expired. Please try again.")

    token_resp = requests.post(
        GOOGLE_TOKEN_ENDPOINT,
        data={
            "client_id": cfg["client_id"],
            "client_secret": cfg["client_secret"],
            "code": code,
            "code_verifier": code_verifier,
            "grant_type": "authorization_code",
            "redirect_uri": cfg["redirect_uri"],
        },
        timeout=15,
    )
    if not token_resp.ok:
        raise ValueError(f"Google token exchange failed: {token_resp.text}")

    token_data = token_resp.json()
    access_token = token_data.get("access_token")
    refresh_token = token_data.get("refresh_token")
    expires_in = int(token_data.get("expires_in", 3600))
    granted_scopes = token_data.get("scope", " ".join(LEAST_PRIVILEGE_SCOPES))
    if not access_token:
        raise ValueError("Google did not return an access token.")

    userinfo_resp = requests.get(
        GOOGLE_USERINFO_ENDPOINT,
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=15,
    )
    if not userinfo_resp.ok:
        raise ValueError("Failed to verify Google user profile.")

    profile = userinfo_resp.json()
    google_email = (profile.get("email") or "").strip().lower()
    google_name = (profile.get("name") or google_email.split("@")[0]).strip()
    if not google_email:
        raise ValueError("Google account did not return an email address.")

    now_iso = datetime.now(timezone.utc).isoformat()
    expiry_iso = (datetime.now(timezone.utc) + timedelta(seconds=expires_in)).isoformat()

    user: Optional[User] = None
    if intent == "connect_gmail" and existing_user_id:
        user = db.query(User).filter(User.id == existing_user_id).first()

    if user is None:
        user = db.query(User).filter(User.email == google_email).first()
        if user is None:
            user = User(
                email=google_email,
                name=google_name,
                auth_provider="google",
                created_at=now_iso,
            )
            db.add(user)
            db.flush()

    acct = (
        db.query(EmailAccount)
        .filter(
            EmailAccount.user_id == user.id,
            EmailAccount.provider == "gmail_oauth",
            EmailAccount.email_address == google_email,
        )
        .first()
    )
    if acct is None:
        acct = EmailAccount(
            user_id=user.id,
            provider="gmail_oauth",
            email_address=google_email,
            encrypted_access_token=encrypt_secret(access_token),
            encrypted_refresh_token=encrypt_secret(refresh_token),
            token_expiry=expiry_iso,
            scopes=granted_scopes,
            created_at=now_iso,
            updated_at=now_iso,
        )
        db.add(acct)
    else:
        acct.encrypted_access_token = encrypt_secret(access_token)
        if refresh_token:
            acct.encrypted_refresh_token = encrypt_secret(refresh_token)
        acct.token_expiry = expiry_iso
        acct.scopes = granted_scopes
        acct.updated_at = now_iso

    db.commit()
    db.refresh(user)
    write_audit_log(db, user.id, "google_oauth_connected", f"Connected Gmail {google_email}")
    return user, intent


def _get_valid_gmail_access_token(db: Session, acct: EmailAccount) -> str:
    """Return a valid Gmail access token, automatically refreshing if expired."""
    access_token = decrypt_secret(acct.encrypted_access_token)
    refresh_token = decrypt_secret(acct.encrypted_refresh_token)

    needs_refresh = False
    if acct.token_expiry:
        try:
            exp_dt = datetime.fromisoformat(acct.token_expiry)
            if datetime.now(timezone.utc) >= (exp_dt - timedelta(seconds=60)):
                needs_refresh = True
        except ValueError:
            needs_refresh = True

    if not needs_refresh and access_token:
        return access_token

    if not refresh_token:
        raise ValueError("Gmail session expired and no refresh token is available. Please reconnect Gmail.")

    cfg = get_google_oauth_config()
    resp = requests.post(
        GOOGLE_TOKEN_ENDPOINT,
        data={
            "client_id": cfg["client_id"],
            "client_secret": cfg["client_secret"],
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        },
        timeout=15,
    )
    if not resp.ok:
        # Handle revoked tokens gracefully
        db.delete(acct)
        db.commit()
        raise ValueError("Gmail access was revoked or expired. Please reconnect your Google account.")

    data = resp.json()
    new_access = data.get("access_token")
    if not new_access:
        raise ValueError("Failed to refresh Gmail access token. Please reconnect.")

    expires_in = int(data.get("expires_in", 3600))
    acct.encrypted_access_token = encrypt_secret(new_access)
    acct.token_expiry = (datetime.now(timezone.utc) + timedelta(seconds=expires_in)).isoformat()
    acct.updated_at = datetime.now(timezone.utc).isoformat()
    db.commit()
    return new_access


def _decode_gmail_part(part: dict) -> Tuple[str, str]:
    """Recursively extract (plain_text, html_text) from a Gmail API message payload."""
    mime = part.get("mimeType", "")
    body_data = (part.get("body") or {}).get("data")
    plain_chunks: List[str] = []
    html_chunks: List[str] = []

    if body_data:
        padded = body_data + "=" * (-len(body_data) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8", errors="replace")
        if mime == "text/plain":
            plain_chunks.append(decoded)
        elif mime == "text/html":
            html_chunks.append(decoded)

    for sub in part.get("parts") or []:
        sub_plain, sub_html = _decode_gmail_part(sub)
        if sub_plain:
            plain_chunks.append(sub_plain)
        if sub_html:
            html_chunks.append(sub_html)

    return "\n".join(plain_chunks), "\n".join(html_chunks)


def fetch_gmail_api_messages(db: Session, user: User, max_results: int = 25) -> List[EmailIngestRequest]:
    """Fetch latest inbox messages via the Gmail API for the authenticated user."""
    acct = (
        db.query(EmailAccount)
        .filter(EmailAccount.user_id == user.id, EmailAccount.provider == "gmail_oauth")
        .order_by(EmailAccount.updated_at.desc())
        .first()
    )
    if acct is None:
        raise ValueError("No connected Gmail OAuth account found. Click 'Connect Real Email' to link Gmail.")

    access_token = _get_valid_gmail_access_token(db, acct)
    headers = {"Authorization": f"Bearer {access_token}"}

    list_resp = requests.get(
        GMAIL_MESSAGES_ENDPOINT,
        headers=headers,
        params={"q": "in:inbox", "maxResults": max(1, min(max_results, 25))},
        timeout=15,
    )
    if list_resp.status_code == 401:
        # Try one refresh in case token was invalidated early
        acct.token_expiry = datetime.now(timezone.utc).isoformat()
        access_token = _get_valid_gmail_access_token(db, acct)
        headers = {"Authorization": f"Bearer {access_token}"}
        list_resp = requests.get(
            GMAIL_MESSAGES_ENDPOINT,
            headers=headers,
            params={"q": "in:inbox", "maxResults": max(1, min(max_results, 25))},
            timeout=15,
        )

    if not list_resp.ok:
        raise ValueError(f"Gmail API error ({list_resp.status_code}): {list_resp.text}")

    refs = list_resp.json().get("messages") or []
    fetched: List[EmailIngestRequest] = []

    # Process oldest-to-newest so follow-up threads merge chronologically
    for ref in reversed(refs):
        msg_id = ref.get("id")
        if not msg_id:
            continue
        detail_resp = requests.get(
            f"{GMAIL_MESSAGES_ENDPOINT}/{msg_id}",
            headers=headers,
            params={"format": "full"},
            timeout=15,
        )
        if not detail_resp.ok:
            continue
        msg_json = detail_resp.json()
        payload = msg_json.get("payload") or {}
        hdrs = {h.get("name", "").lower(): h.get("value", "") for h in payload.get("headers") or []}

        raw_from = hdrs.get("from", "")
        sender_name, sender_email = parseaddr(raw_from)
        sender_email = (sender_email or acct.email_address).strip().lower()
        sender_name = sanitize_email_text(sender_name) or sender_email.split("@")[0]
        subject = sanitize_email_text(hdrs.get("subject", "")) or "(No Subject)"

        plain_text, html_text = _decode_gmail_part(payload)
        body = sanitize_email_text(plain_text or html_text or msg_json.get("snippet", "")) or "(Empty message)"
        if len(body) > 4000:
            body = body[:4000] + "\n...[truncated]"

        received_at = None
        if hdrs.get("date"):
            try:
                dt = parsedate_to_datetime(hdrs["date"])
                if dt is not None:
                    received_at = dt.isoformat()
            except Exception:
                received_at = None

        fetched.append(
            EmailIngestRequest(
                sender_email=sender_email,
                sender_name=sender_name,
                subject=subject,
                body=body,
                received_at=received_at,
                external_message_id=f"gmail:{msg_id}",
            )
        )

    acct.last_synced_at = datetime.now(timezone.utc).isoformat()
    db.commit()
    write_audit_log(db, user.id, "gmail_sync", f"Fetched {len(fetched)} messages from {acct.email_address}")
    return fetched


def revoke_and_purge_user_data(db: Session, user: User) -> Dict[str, int]:
    """
    Revoke all Google OAuth tokens for this user, delete encrypted tokens/passwords,
    and purge all cached tickets/messages belonging to this user.
    """
    accounts = db.query(EmailAccount).filter(EmailAccount.user_id == user.id).all()
    revoked_count = 0
    for acct in accounts:
        for enc_tok in (acct.encrypted_refresh_token, acct.encrypted_access_token):
            try:
                tok = decrypt_secret(enc_tok)
                if tok:
                    requests.post(GOOGLE_REVOKE_ENDPOINT, params={"token": tok}, timeout=10)
                    revoked_count += 1
            except Exception:
                pass
        db.delete(acct)

    deleted_tickets = db.query(Ticket).filter(Ticket.user_id == user.id).all()
    ticket_count = len(deleted_tickets)
    for t in deleted_tickets:
        db.delete(t)

    db.commit()
    write_audit_log(
        db,
        user.id,
        "disconnect_and_purge",
        f"Revoked {revoked_count} token(s), purged {ticket_count} ticket(s).",
    )
    return {"revoked_tokens": revoked_count, "purged_tickets": ticket_count}
