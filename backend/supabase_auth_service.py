import os
from pathlib import Path
from typing import Dict

import requests
from dotenv import load_dotenv


def get_supabase_config() -> Dict[str, str]:
    """Read Supabase Auth configuration dynamically from backend/.env."""
    load_dotenv(Path(__file__).resolve().parent / ".env", override=True)
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    anon_key = os.getenv("SUPABASE_ANON_KEY", "").strip()
    configured = bool(
        url
        and anon_key
        and url.startswith("https://")
        and "your-project" not in url.lower()
        and not anon_key.startswith("your_")
    )
    return {
        "configured": configured,
        "url": url if configured else "",
        "anon_key": anon_key if configured else "",
    }


def verify_supabase_access_token(access_token: str) -> Dict[str, str]:
    """
    Verify a Supabase Auth JWT access token directly against Supabase /auth/v1/user.
    Returns verified user email, display name, and Supabase user ID.
    """
    cfg = get_supabase_config()
    if not cfg["configured"]:
        raise ValueError(
            "Supabase Auth is not configured yet. Add SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env."
        )

    token = (access_token or "").strip()
    if not token:
        raise ValueError("Missing Supabase access token.")

    try:
        resp = requests.get(
            f"{cfg['url']}/auth/v1/user",
            headers={
                "apikey": cfg["anon_key"],
                "Authorization": f"Bearer {token}",
            },
            timeout=10,
        )
    except Exception as exc:
        raise ValueError(f"Could not reach Supabase Auth server: {exc}") from exc

    if resp.status_code != 200:
        raise ValueError("Supabase session could not be verified or has expired. Please sign in again.")

    data = resp.json() or {}
    email = (data.get("email") or "").strip().lower()
    if not email or "@" not in email:
        raise ValueError("Verified Supabase account does not have an email address.")

    meta = data.get("user_metadata") or {}
    name = (
        (meta.get("full_name") or meta.get("name") or "").strip()
        or email.split("@")[0]
    )
    return {
        "email": email,
        "name": name,
        "supabase_uid": str(data.get("id") or ""),
    }
