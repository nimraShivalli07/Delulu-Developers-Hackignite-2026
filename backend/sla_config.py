from datetime import datetime, timedelta, timezone
from typing import Dict

URGENCY_ORDER = ["Low", "Medium", "High", "Critical"]
URGENCY_RANK: Dict[str, int] = {
    "Critical": 0,
    "High": 1,
    "Medium": 2,
    "Low": 3,
}

DEFAULT_SLA_CONFIG: Dict[str, int] = {
    "Critical": 4,
    "Bug Report": 8,
    "Refund Request": 24,
    "General Inquiry": 48,
    "Recommendations": 48,
    "Spam": 72,
}

# In-memory mutable SLA configuration updated via PUT /api/sla-config
_sla_config: Dict[str, int] = dict(DEFAULT_SLA_CONFIG)


def get_sla_config() -> Dict[str, int]:
    """Return a copy of the active SLA hours configuration."""
    return dict(_sla_config)


def update_sla_config(updates: Dict[str, int]) -> Dict[str, int]:
    """Update one or more SLA hour rules in memory."""
    for key, hours in updates.items():
        if key in _sla_config and hours is not None:
            _sla_config[key] = max(1, int(hours))
    return get_sla_config()


def resolve_sla_hours(category: str, urgency: str) -> int:
    """Determine SLA hours from current config: Critical overrides category SLA."""
    if urgency == "Critical":
        return _sla_config["Critical"]
    return _sla_config.get(category, _sla_config["General Inquiry"])


def bump_urgency(current_urgency: str) -> str:
    """Escalate urgency by one level (Low -> Medium -> High -> Critical)."""
    if current_urgency not in URGENCY_ORDER:
        return "High"
    idx = URGENCY_ORDER.index(current_urgency)
    return URGENCY_ORDER[min(idx + 1, len(URGENCY_ORDER) - 1)]


def parse_iso_datetime(value: str) -> datetime:
    """Parse an ISO-8601 timestamp string into an aware UTC datetime."""
    cleaned = value.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def compute_sla_deadline(created_at_iso: str, sla_hours: int) -> str:
    """Compute SLA deadline ISO timestamp from creation time and SLA hours."""
    created_dt = parse_iso_datetime(created_at_iso)
    deadline_dt = created_dt + timedelta(hours=sla_hours)
    return deadline_dt.isoformat()


def compute_remaining_sla_seconds(sla_deadline_iso: str, now: datetime | None = None) -> int:
    """Compute remaining seconds until SLA deadline (negative if overdue)."""
    current_dt = now or datetime.now(timezone.utc)
    deadline_dt = parse_iso_datetime(sla_deadline_iso)
    return int((deadline_dt - current_dt).total_seconds())
