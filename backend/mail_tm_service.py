import hashlib
import secrets
from datetime import datetime, timezone
from typing import List, Optional, Tuple

import requests
from sqlalchemy.orm import Session

from database import EmailAccount
from schemas import EmailIngestRequest
from security import decrypt_secret, encrypt_secret, sanitize_email_text

MAIL_TM_BASE = "https://api.mail.tm"


def _get_mail_tm_token(address: str, password: str) -> str:
    resp = requests.post(
        f"{MAIL_TM_BASE}/token",
        json={"address": address, "password": password},
        timeout=10,
    )
    if resp.status_code != 200:
        raise ValueError(f"Mail.tm authentication failed ({resp.status_code}).")
    token = (resp.json() or {}).get("token", "")
    if not token:
        raise ValueError("Mail.tm did not return an access token.")
    return token


def provision_mail_tm_account() -> Tuple[str, str, str]:
    """Create a real temporary inbox on Mail.tm and return (address, password, jwt_token)."""
    try:
        dom_resp = requests.get(f"{MAIL_TM_BASE}/domains", timeout=10)
        dom_resp.raise_for_status()
        members = (dom_resp.json() or {}).get("hydra:member", [])
    except Exception as exc:
        raise ValueError(f"Could not reach Mail.tm domain service: {exc}") from exc

    active = [d for d in members if d.get("isActive") and not d.get("isPrivate")]
    if not active:
        raise ValueError("No active Mail.tm domains available right now.")

    domain = active[0]["domain"]
    address = f"correspond_{secrets.token_hex(4)}@{domain}"
    password = secrets.token_urlsafe(16)

    create_resp = requests.post(
        f"{MAIL_TM_BASE}/accounts",
        json={"address": address, "password": password},
        timeout=10,
    )
    if create_resp.status_code not in {200, 201}:
        raise ValueError(f"Could not create Mail.tm demo account ({create_resp.status_code}).")

    token = _get_mail_tm_token(address, password)
    return address, password, token


def fetch_mail_tm_messages(
    db: Session,
    account: EmailAccount,
    max_results: int = 25,
) -> List[EmailIngestRequest]:
    """Fetch inbound emails from Mail.tm for the connected live demo account."""
    token = decrypt_secret(account.encrypted_access_token)
    raw_password = decrypt_secret(account.encrypted_imap_password)

    if not token:
        if not raw_password:
            raise ValueError("Demo inbox credentials are missing. Please launch a new demo inbox.")
        token = _get_mail_tm_token(account.email_address, raw_password)
        account.encrypted_access_token = encrypt_secret(token)
        account.updated_at = datetime.now(timezone.utc).isoformat()
        db.commit()

    headers = {"Authorization": f"Bearer {token}"}
    list_resp = requests.get(f"{MAIL_TM_BASE}/messages?page=1", headers=headers, timeout=10)

    if list_resp.status_code == 401 and raw_password:
        token = _get_mail_tm_token(account.email_address, raw_password)
        account.encrypted_access_token = encrypt_secret(token)
        account.updated_at = datetime.now(timezone.utc).isoformat()
        db.commit()
        headers = {"Authorization": f"Bearer {token}"}
        list_resp = requests.get(f"{MAIL_TM_BASE}/messages?page=1", headers=headers, timeout=10)

    if list_resp.status_code != 200:
        raise ValueError(f"Failed to fetch messages from Mail.tm ({list_resp.status_code}).")

    summaries = ((list_resp.json() or {}).get("hydra:member") or [])[:max_results]
    emails: List[EmailIngestRequest] = []

    for item in summaries:
        msg_id = str(item.get("id") or "")
        if not msg_id:
            continue

        detail_resp = requests.get(
            f"{MAIL_TM_BASE}/messages/{msg_id}",
            headers=headers,
            timeout=10,
        )
        if detail_resp.status_code != 200:
            continue
        detail = detail_resp.json() or {}

        sender_info = detail.get("from") or item.get("from") or {}
        sender_email = (sender_info.get("address") or "unknown@mail.tm").strip().lower()
        sender_name = (sender_info.get("name") or "").strip() or sender_email.split("@")[0]
        subject = (detail.get("subject") or item.get("subject") or "(No Subject)").strip()

        raw_text = detail.get("text") or ""
        if not raw_text:
            html_parts = detail.get("html") or []
            if isinstance(html_parts, list):
                raw_text = "\n".join(str(p) for p in html_parts)
            else:
                raw_text = str(html_parts)
        body = sanitize_email_text(raw_text) or "(No readable body content)"

        received_at: Optional[str] = detail.get("createdAt") or item.get("createdAt")
        msgid_header = (detail.get("msgid") or "").strip()
        ext_id = (
            f"mailtm:{msg_id}"
            if msg_id
            else f"mailtm:{hashlib.sha256(msgid_header.encode('utf-8')).hexdigest()[:32]}"
        )

        emails.append(
            EmailIngestRequest(
                sender_email=sender_email,
                sender_name=sender_name,
                subject=subject,
                body=body,
                received_at=received_at,
                external_message_id=ext_id,
            )
        )

    account.last_synced_at = datetime.now(timezone.utc).isoformat()
    account.updated_at = account.last_synced_at
    db.commit()
    return emails
