import email
import hashlib
import html
import imaplib
import logging
import re
from email.header import decode_header
from email.utils import parseaddr, parsedate_to_datetime
from typing import List, Optional, Tuple

from schemas import EmailIngestRequest
from security import detect_provider_from_email, sanitize_email_text

logger = logging.getLogger(__name__)

PROVIDER_SERVERS = {
    "gmail": ("imap.gmail.com", 993),
    "google": ("imap.gmail.com", 993),
    "outlook": ("outlook.office365.com", 993),
    "yahoo": ("imap.mail.yahoo.com", 993),
    "icloud": ("imap.mail.me.com", 993),
    "zoho": ("imap.zoho.com", 993),
    "aol": ("imap.aol.com", 993),
    "gmx": ("imap.gmx.com", 993),
}


def resolve_imap_server(
    provider: Optional[str],
    email_address: str = "",
    custom_host: Optional[str] = None,
    custom_port: int = 993,
) -> Tuple[str, int]:
    """Resolve mail server host and SSL port from provider preset, email domain, or custom input."""
    host_override = (custom_host or "").strip()
    if host_override:
        return host_override, int(custom_port or 993)

    key = (provider or "").strip().lower()
    if not key or key == "auto":
        key = detect_provider_from_email(email_address)
    if key in PROVIDER_SERVERS:
        return PROVIDER_SERVERS[key]

    domain = email_address.split("@")[-1].strip().lower() if "@" in email_address else ""
    if domain:
        if domain in {"icloud.com", "me.com", "mac.com"}:
            return ("imap.mail.me.com", 993)
        if domain.startswith("zoho."):
            return ("imap.zoho.com", 993)
        return (f"imap.{domain}", int(custom_port or 993))

    raise ValueError("Unable to locate the mail server for this email address.")


def _decode_mime_words(raw_value: Optional[str]) -> str:
    if not raw_value:
        return ""
    parts = decode_header(raw_value)
    decoded_chunks: List[str] = []
    for chunk, charset in parts:
        if isinstance(chunk, bytes):
            enc = charset or "utf-8"
            try:
                decoded_chunks.append(chunk.decode(enc, errors="replace"))
            except LookupError:
                decoded_chunks.append(chunk.decode("utf-8", errors="replace"))
        else:
            decoded_chunks.append(str(chunk))
    return "".join(decoded_chunks).strip()


def _strip_html(raw_html: str) -> str:
    no_scripts = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw_html, flags=re.I | re.S)
    text = re.sub(r"<[^>]+>", " ", no_scripts)
    text = html.unescape(text)
    return " ".join(text.split())


def _extract_body(msg: email.message.Message) -> str:
    plain_parts: List[str] = []
    html_parts: List[str] = []

    if msg.is_multipart():
        for part in msg.walk():
            content_disposition = str(part.get("Content-Disposition") or "").lower()
            if "attachment" in content_disposition:
                continue
            ctype = part.get_content_type()
            payload = part.get_payload(decode=True)
            if not payload:
                continue
            charset = part.get_content_charset() or "utf-8"
            try:
                text = payload.decode(charset, errors="replace")
            except LookupError:
                text = payload.decode("utf-8", errors="replace")
            if ctype == "text/plain":
                plain_parts.append(text)
            elif ctype == "text/html":
                html_parts.append(text)
    else:
        payload = msg.get_payload(decode=True)
        if payload:
            charset = msg.get_content_charset() or "utf-8"
            try:
                text = payload.decode(charset, errors="replace")
            except LookupError:
                text = payload.decode("utf-8", errors="replace")
            if msg.get_content_type() == "text/html":
                html_parts.append(text)
            else:
                plain_parts.append(text)

    if plain_parts:
        return sanitize_email_text("\n".join(p.strip() for p in plain_parts if p.strip()))
    if html_parts:
        return sanitize_email_text("\n".join(html_parts))
    return "(No readable body content)"


def _normalize_password(provider: str, password: str) -> str:
    cleaned = (password or "").strip()
    if provider.lower() in {"gmail", "google", "yahoo", "icloud"}:
        cleaned = re.sub(r"[\s\u00a0\u200b]+", "", cleaned)
    return cleaned


def _format_imap_error(provider: str, exc: Exception, email_address: str = "") -> str:
    raw = str(exc)
    logger.warning("Email login failed for %s (%s): %s", email_address or "unknown", provider, raw)
    low = raw.lower()
    if any(
        k in low
        for k in (
            "authenticationfailed",
            "invalid credentials",
            "application-specific password",
            "login failed",
            "bad credentials",
            "webloginrequired",
        )
    ):
        if provider.lower() in {"gmail", "google"}:
            return (
                "Email or password was rejected by Google. Normal Gmail passwords are blocked here — "
                "use Continue with Google or a 16-character Google App Password (myaccount.google.com/apppasswords)."
            )
        return "Invalid email or password. Please verify your email credentials or use an App Password if 2-Step Verification is enabled."
    return "Could not connect to your email provider. Please check your email address and try again."


def _imap_login_with_fallback(
    client: imaplib.IMAP4_SSL,
    detected: str,
    email_address: str,
    cleaned_password: str,
) -> None:
    try:
        client.login(email_address.strip(), cleaned_password)
    except Exception as first_exc:
        no_hyphens = cleaned_password.replace("-", "")
        if detected.lower() in {"gmail", "google"} and "-" in cleaned_password and len(no_hyphens) == 16:
            client.login(email_address.strip(), no_hyphens)
        else:
            raise first_exc


def test_imap_login(
    provider: Optional[str],
    email_address: str,
    password: str,
    imap_host: Optional[str] = None,
    imap_port: int = 993,
) -> int:
    """Verify mailbox credentials over SSL and return total message count in INBOX."""
    detected = provider or detect_provider_from_email(email_address)
    host, port = resolve_imap_server(detected, email_address, imap_host, imap_port)
    cleaned_password = _normalize_password(detected, password)
    client: Optional[imaplib.IMAP4_SSL] = None
    try:
        client = imaplib.IMAP4_SSL(host, port, timeout=10)
        _imap_login_with_fallback(client, detected, email_address, cleaned_password)
        status, data = client.select("INBOX", readonly=True)
        if status != "OK":
            raise ValueError("Unable to open inbox folder.")
        return int(data[0]) if data and data[0] else 0
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(_format_imap_error(detected, exc, email_address)) from exc
    finally:
        if client is not None:
            try:
                client.logout()
            except Exception:
                pass


def fetch_inbox_emails(
    provider: Optional[str],
    email_address: str,
    password: str,
    imap_host: Optional[str] = None,
    imap_port: int = 993,
    limit: int = 25,
) -> List[EmailIngestRequest]:
    """Connect to mailbox INBOX over SSL and fetch the latest `limit` emails."""
    detected = provider or detect_provider_from_email(email_address)
    host, port = resolve_imap_server(detected, email_address, imap_host, imap_port)
    cleaned_password = _normalize_password(detected, password)
    client: Optional[imaplib.IMAP4_SSL] = None
    fetched: List[EmailIngestRequest] = []
    try:
        client = imaplib.IMAP4_SSL(host, port, timeout=12)
        _imap_login_with_fallback(client, detected, email_address, cleaned_password)
        status, _ = client.select("INBOX", readonly=True)
        if status != "OK":
            raise ValueError("Unable to open INBOX folder.")

        search_status, msg_nums = client.search(None, "ALL")
        if search_status != "OK" or not msg_nums or not msg_nums[0]:
            return []

        all_ids = msg_nums[0].split()
        recent_ids = all_ids[-max(1, min(limit, 25)):]

        for msg_id in recent_ids:
            fetch_status, msg_data = client.fetch(msg_id, "(RFC822)")
            if fetch_status != "OK" or not msg_data:
                continue
            raw_bytes = None
            for item in msg_data:
                if isinstance(item, tuple) and len(item) >= 2 and isinstance(item[1], bytes):
                    raw_bytes = item[1]
                    break
            if not raw_bytes:
                continue

            parsed = email.message_from_bytes(raw_bytes)
            raw_from = _decode_mime_words(parsed.get("From"))
            sender_name, sender_email = parseaddr(raw_from)
            sender_email = (sender_email or email_address).strip().lower()
            sender_name = _decode_mime_words(sender_name) or sender_email.split("@")[0]

            subject = _decode_mime_words(parsed.get("Subject")) or "(No Subject)"
            body = _extract_body(parsed) or "(Empty message)"
            if len(body) > 4000:
                body = body[:4000] + "\n...[truncated]"

            received_at = None
            raw_date = parsed.get("Date")
            if raw_date:
                try:
                    dt = parsedate_to_datetime(raw_date)
                    if dt is not None:
                        received_at = dt.isoformat()
                except Exception:
                    received_at = None

            msg_hdr_id = (parsed.get("Message-ID") or "").strip()
            if msg_hdr_id:
                ext_id = f"imap:{msg_hdr_id[:200]}"
            else:
                digest = hashlib.sha256(f"{sender_email}|{subject}|{received_at}|{body[:120]}".encode("utf-8")).hexdigest()[:32]
                ext_id = f"imap:{digest}"

            fetched.append(
                EmailIngestRequest(
                    sender_email=sender_email,
                    sender_name=sender_name,
                    subject=subject,
                    body=body,
                    received_at=received_at,
                    external_message_id=ext_id,
                )
            )
        return fetched
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(_format_imap_error(detected, exc, email_address)) from exc
    finally:
        if client is not None:
            try:
                client.logout()
            except Exception:
                pass
