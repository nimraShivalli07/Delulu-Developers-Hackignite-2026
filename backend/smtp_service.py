import smtplib
from email.message import EmailMessage
from typing import Optional, Tuple

from imap_service import _normalize_password
from security import detect_provider_from_email

SMTP_SERVERS = {
    "gmail": ("smtp.gmail.com", 465, True),
    "google": ("smtp.gmail.com", 465, True),
    "outlook": ("smtp.office365.com", 587, False),
    "yahoo": ("smtp.mail.yahoo.com", 465, True),
    "icloud": ("smtp.mail.me.com", 587, False),
    "zoho": ("smtp.zoho.com", 465, True),
    "aol": ("smtp.aol.com", 465, True),
    "gmx": ("mail.gmx.com", 587, False),
}


def resolve_smtp_server(
    provider: Optional[str],
    email_address: str,
    imap_host: Optional[str] = None,
) -> Tuple[str, int, bool]:
    """Resolve (smtp_host, port, use_ssl) from provider or email domain."""
    key = (provider or "").strip().lower()
    if not key or key in {"auto", "imap"}:
        key = detect_provider_from_email(email_address)
    if key in SMTP_SERVERS:
        return SMTP_SERVERS[key]

    if imap_host and imap_host.startswith("imap."):
        return ("smtp." + imap_host[5:], 587, False)

    domain = email_address.split("@")[-1].strip().lower() if "@" in email_address else ""
    if domain:
        return (f"smtp.{domain}", 587, False)

    raise ValueError("Unable to determine outbound mail server for this account.")


def send_smtp_email(
    from_email: str,
    password: str,
    to_email: str,
    subject: str,
    body: str,
    provider: Optional[str] = None,
    imap_host: Optional[str] = None,
    reply_to_message_id: Optional[str] = None,
    is_reply: bool = False,
) -> None:
    """Send an email over encrypted SMTP (SSL 465 or STARTTLS 587)."""
    detected = provider if provider and provider != "imap" else detect_provider_from_email(from_email)
    host, port, use_ssl = resolve_smtp_server(detected, from_email, imap_host)
    cleaned_password = _normalize_password(detected, password)

    msg = EmailMessage()
    msg["From"] = from_email.strip()
    msg["To"] = to_email.strip()
    clean_subj = (subject or "").strip() or "Support Follow-up"
    if is_reply and not clean_subj.lower().startswith("re:"):
        msg["Subject"] = f"Re: {clean_subj}"
    else:
        msg["Subject"] = clean_subj
    if reply_to_message_id and "@" in reply_to_message_id and not reply_to_message_id.startswith(("imap:", "mailtm:")):
        msg["In-Reply-To"] = reply_to_message_id
        msg["References"] = reply_to_message_id
    msg.set_content(body)

    try:
        if use_ssl:
            with smtplib.SMTP_SSL(host, port, timeout=12) as server:
                server.login(from_email.strip(), cleaned_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=12) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(from_email.strip(), cleaned_password)
                server.send_message(msg)
    except Exception as exc:
        raise ValueError(f"Failed to send email via {host}: {exc}") from exc


def send_smtp_reply(
    from_email: str,
    password: str,
    to_email: str,
    subject: str,
    body: str,
    provider: Optional[str] = None,
    imap_host: Optional[str] = None,
    reply_to_message_id: Optional[str] = None,
) -> None:
    """Send an actual email reply over encrypted SMTP."""
    send_smtp_email(
        from_email=from_email,
        password=password,
        to_email=to_email,
        subject=subject,
        body=body,
        provider=provider,
        imap_host=imap_host,
        reply_to_message_id=reply_to_message_id,
        is_reply=True,
    )
