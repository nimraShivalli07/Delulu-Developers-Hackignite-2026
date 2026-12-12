import base64
import hashlib
import logging
import os
import re
import secrets
import socket
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Optional

import bleach
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Request, Response
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from sqlalchemy.orm import Session

from database import AuditLog, User, get_db

logger = logging.getLogger(__name__)
load_dotenv(Path(__file__).resolve().parent / ".env")

SESSION_COOKIE_NAME = "correspond_session"
SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7  # 7 days

# Ephemeral process fallback only if env vars are omitted in local dev
_DEV_EPHEMERAL_KEY = secrets.token_bytes(32)
_DEV_SESSION_SECRET = secrets.token_urlsafe(32)


def _get_aes_key() -> bytes:
    """Derive a 256-bit AES key from TOKEN_ENCRYPTION_KEY env var."""
    raw = os.getenv("TOKEN_ENCRYPTION_KEY", "").strip()
    if not raw or raw.startswith("replace_with"):
        logger.warning("TOKEN_ENCRYPTION_KEY not set in .env; using ephemeral dev key.")
        return _DEV_EPHEMERAL_KEY
    try:
        decoded = base64.urlsafe_b64decode(raw.encode("utf-8"))
        if len(decoded) == 32:
            return decoded
    except Exception:
        pass
    return hashlib.sha256(raw.encode("utf-8")).digest()


def encrypt_secret(plaintext: Optional[str]) -> Optional[str]:
    """Encrypt a sensitive token at rest using AES-256-GCM."""
    if not plaintext:
        return None
    aesgcm = AESGCM(_get_aes_key())
    nonce = secrets.token_bytes(12)
    ct = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
    return base64.urlsafe_b64encode(nonce + ct).decode("ascii")


def decrypt_secret(ciphertext: Optional[str]) -> Optional[str]:
    """Decrypt an AES-256-GCM encrypted token stored in SQLite."""
    if not ciphertext:
        return None
    raw = base64.urlsafe_b64decode(ciphertext.encode("ascii"))
    nonce, ct = raw[:12], raw[12:]
    aesgcm = AESGCM(_get_aes_key())
    return aesgcm.decrypt(nonce, ct, None).decode("utf-8")


def _get_serializer() -> URLSafeTimedSerializer:
    secret = os.getenv("SESSION_SECRET", "").strip()
    if not secret or secret.startswith("replace_with"):
        secret = _DEV_SESSION_SECRET
    return URLSafeTimedSerializer(secret, salt="correspond-auth-session")


def is_cookie_secure() -> bool:
    """Return True in HTTPS production; configurable via COOKIE_SECURE env var."""
    flag = os.getenv("COOKIE_SECURE", "").strip().lower()
    if flag in {"true", "1", "yes"}:
        return True
    if flag in {"false", "0", "no"}:
        return False
    frontend = os.getenv("FRONTEND_URL", "http://localhost:5173").lower()
    return frontend.startswith("https://")


def set_session_cookie(response: Response, user: User) -> None:
    """Sign user session and store in HttpOnly, SameSite=Lax cookie."""
    token = _get_serializer().dumps({"uid": user.id, "email": user.email})
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        secure=is_cookie_secure(),
        samesite="lax",
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    """Clear the HttpOnly session cookie."""
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        httponly=True,
        secure=is_cookie_secure(),
        samesite="lax",
        path="/",
    )


def try_get_user_from_cookie(request: Request, db: Session) -> Optional[User]:
    """Decode signed HttpOnly session cookie into a User, or return None."""
    cookie_val = request.cookies.get(SESSION_COOKIE_NAME)
    if not cookie_val:
        return None
    try:
        data = _get_serializer().loads(cookie_val, max_age=SESSION_MAX_AGE_SECONDS)
        uid = int(data.get("uid"))
    except (BadSignature, SignatureExpired, TypeError, ValueError):
        return None
    return db.query(User).filter(User.id == uid).first()


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """FastAPI dependency enforcing authenticated HttpOnly cookie session."""
    user = try_get_user_from_cookie(request, db)
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Please sign in.",
        )
    return user


def write_audit_log(db: Session, user_id: Optional[int], action: str, details: str = "") -> None:
    """Record security/lifecycle event in audit_logs table."""
    entry = AuditLog(
        user_id=user_id,
        action=action,
        details=details,
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    db.add(entry)
    db.commit()


def sanitize_email_text(raw_text: str) -> str:
    """
    Strip <script>, <style>, event handlers, tracking pixels, and HTML tags on the backend
    using bleach so stored email bodies are safe plaintext.
    """
    if not raw_text:
        return ""
    # Drop entire script/style blocks first so inner code isn't left behind as text
    cleaned = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw_text, flags=re.I | re.S)
    # Strip all HTML tags, attributes, event handlers, and tracking pixels
    cleaned = bleach.clean(cleaned, tags=[], attributes={}, strip=True)
    # Collapse excessive blank lines while preserving readable paragraphs
    lines = [" ".join(line.split()) for line in cleaned.splitlines()]
    return "\n".join(line for line in lines if line).strip()


def scrub_pii_for_llm(text: str) -> str:
    """
    Redact emails, phone numbers, and card/SSN-like sequences before sending text to an external LLM,
    while keeping Order/Account IDs (e.g. ORD-9104, ACC-9042) intact for extraction.
    """
    if not text:
        return ""
    # Redact email addresses
    redacted = re.sub(
        r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
        "[EMAIL_REDACTED]",
        text,
    )
    # Redact phone numbers (international / US / IN formats, 10+ digits)
    redacted = re.sub(
        r"(?<!\w)(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?){1,2}\d{3,4}[-.\s]?\d{4}(?!\w)",
        "[PHONE_REDACTED]",
        redacted,
    )
    # Redact credit card / SSN-like long numeric sequences (12-19 digits or XXX-XX-XXXX)
    redacted = re.sub(r"\b\d{3}-\d{2}-\d{4}\b", "[SSN_REDACTED]", redacted)
    redacted = re.sub(r"\b(?:\d[ -]*?){13,19}\b", "[CARD_REDACTED]", redacted)
    return redacted


_EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})$")


def _detect_provider_from_mx(mx_host: str, domain: str) -> str:
    low = f"{mx_host} {domain}".lower()
    if "google" in low or "gmail" in low:
        return "gmail"
    if "outlook" in low or "protection.outlook.com" in low or "hotmail" in low or "live.com" in low:
        return "outlook"
    if "yahoo" in low or "yahoodns" in low:
        return "yahoo"
    return "custom"


def verify_email_exists_mx(email_address: str) -> Dict[str, str]:
    """
    Verify email syntax and check real DNS MX (or A/AAAA fallback) records
    to confirm the email domain exists and can receive mail.
    """
    cleaned = (email_address or "").strip().lower()
    match = _EMAIL_REGEX.match(cleaned)
    if not match:
        raise ValueError("Invalid email address format.")

    domain = match.group(1)
    if domain in {"correspond.io"}:
        return {
            "email": cleaned,
            "domain": domain,
            "mx_host": "local-demo",
            "provider": "demo",
        }

    mx_hosts = []
    try:
        proc = subprocess.run(
            ["nslookup", "-type=mx", domain],
            capture_output=True,
            text=True,
            timeout=6,
        )
        for line in proc.stdout.splitlines():
            m = re.search(r"mail exchanger\s*=\s*([^\s,]+)", line, flags=re.I)
            if m:
                mx_hosts.append(m.group(1).rstrip("."))
    except Exception:
        pass

    if not mx_hosts:
        # Fallback to A/AAAA record check if nslookup returned nothing
        try:
            socket.getaddrinfo(domain, None)
            mx_hosts.append(domain)
        except socket.gaierror as exc:
            raise ValueError(
                f"Email domain '{domain}' does not exist or has no mail server (MX record not found)."
            ) from exc

    primary_mx = mx_hosts[0]
    return {
        "email": cleaned,
        "domain": domain,
        "mx_host": primary_mx,
        "provider": _detect_provider_from_mx(primary_mx, domain),
    }
