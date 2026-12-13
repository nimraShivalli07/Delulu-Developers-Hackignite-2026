from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

CategoryType = Literal["Bug Report", "Refund Request", "General Inquiry", "Recommendations", "Spam"]
UrgencyType = Literal["Critical", "High", "Medium", "Low"]
SentimentType = Literal["Angry", "Frustrated", "Neutral", "Positive"]
StatusType = Literal["New", "Draft Ready", "Ticket Created", "Resolved"]


class EmailIngestRequest(BaseModel):
    """Payload for ingesting a single email."""

    sender_email: str = Field(..., min_length=3)
    sender_name: str = ""
    subject: str = Field(..., min_length=1)
    body: str = Field(..., min_length=1)
    received_at: Optional[str] = None
    initial_status: Optional[StatusType] = None
    external_message_id: Optional[str] = None


class TriageResult(BaseModel):
    """Structured triage output from Gemini or offline fallback engine."""

    category: CategoryType
    confidence: float = Field(..., ge=0.0, le=1.0)
    reasoning: str
    urgency: UrgencyType
    sentiment: SentimentType
    order_or_account_id: Optional[str] = None
    summary: str
    requested_action: str
    draft_reply: str


class MessageOut(BaseModel):
    """Serialized inbound message in a ticket thread."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    ticket_id: int
    sender_email: str
    subject: str
    body: str
    received_at: str
    is_duplicate: bool


class TicketOut(BaseModel):
    """Serialized ticket with computed SLA fields and full thread history."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    thread_key: str
    sender_email: str
    sender_name: str
    subject: str
    category: str
    confidence: float
    reasoning: str
    urgency: str
    sentiment: str
    order_or_account_id: Optional[str]
    summary: str
    requested_action: str
    status: str
    sla_hours: int
    created_at: str
    sla_deadline: str
    is_escalated: bool
    draft_reply: str
    remaining_sla_seconds: int
    is_overdue: bool
    message_count: int
    duplicate_count: int
    messages: List[MessageOut]


class IngestResponse(BaseModel):
    """Response returned after ingesting a single email."""

    action: Literal["created", "follow_up_escalated", "duplicate_attached"]
    triage_mode: Literal["gemini", "offline_fallback", "skipped_duplicate"]
    ticket: TicketOut


class BulkUploadResponse(BaseModel):
    """Summary returned after bulk CSV/JSON upload or sample load."""

    processed: int
    created_tickets: int
    escalated_follow_ups: int
    duplicates_prevented: int
    errors: List[str]
    tickets: List[TicketOut]


class TicketPatchRequest(BaseModel):
    """Allowed partial updates for an existing ticket."""

    status: Optional[StatusType] = None
    urgency: Optional[UrgencyType] = None
    draft_reply: Optional[str] = None


class TicketReplyRequest(BaseModel):
    """Payload for sending a real email reply to the ticket sender."""

    body: str = Field(..., min_length=1)
    resolve_ticket: bool = True


class ComposeEmailRequest(BaseModel):
    """Payload for composing and sending a brand-new outbound email."""

    to_email: str = Field(..., min_length=3)
    subject: str = Field(..., min_length=1)
    body: str = Field(..., min_length=1)


class SlaConfigPayload(BaseModel):
    """SLA hours configuration keyed by rule name."""

    Critical: Optional[int] = Field(default=None, ge=1, le=720)
    Bug_Report: Optional[int] = Field(default=None, alias="Bug Report", ge=1, le=720)
    Refund_Request: Optional[int] = Field(default=None, alias="Refund Request", ge=1, le=720)
    General_Inquiry: Optional[int] = Field(default=None, alias="General Inquiry", ge=1, le=720)
    Recommendations: Optional[int] = Field(default=None, ge=1, le=720)
    Spam: Optional[int] = Field(default=None, ge=1, le=720)

    model_config = ConfigDict(populate_by_name=True)

    def to_rule_dict(self) -> Dict[str, int]:
        mapping = {
            "Critical": self.Critical,
            "Bug Report": self.Bug_Report,
            "Refund Request": self.Refund_Request,
            "General Inquiry": self.General_Inquiry,
            "Recommendations": self.Recommendations,
            "Spam": self.Spam,
        }
        return {k: v for k, v in mapping.items() if v is not None}


class StatsResponse(BaseModel):
    """Dashboard metrics summary."""

    total_tickets: int
    open_tickets: int
    total_messages: int
    duplicate_messages_blocked: int
    escalated: int
    overdue: int
    by_status: Dict[str, int]
    by_category: Dict[str, int]
    by_urgency: Dict[str, int]


class MailboxSyncRequest(BaseModel):
    """Credentials for connecting & syncing a real IMAP mailbox (used in-memory only)."""

    provider: Literal["gmail", "google", "outlook", "yahoo", "custom"] = "gmail"
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=1)
    imap_host: Optional[str] = None
    imap_port: int = Field(default=993, ge=1, le=65535)
    limit: int = Field(default=8, ge=1, le=25)


class ImapLoginRequest(BaseModel):
    """Payload for real IMAP email login (verified over SSL port 993 before creating session)."""

    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=1)
    imap_host: Optional[str] = None
    imap_port: int = Field(default=993, ge=1, le=65535)
    limit: int = Field(default=25, ge=1, le=25)


class EmailVerifyRequest(BaseModel):
    """Payload for checking email syntax & DNS MX records."""

    email: str = Field(..., min_length=3)


class SupabaseLoginRequest(BaseModel):
    """Payload carrying a Supabase Auth access_token JWT for server-side verification."""

    access_token: str = Field(..., min_length=10)


class AssistantChatRequest(BaseModel):
    """Natural-language query for the in-app triage assistant."""

    message: str = Field(..., min_length=1, max_length=500)


class AssistantAction(BaseModel):
    type: Literal["navigate", "filter_kpi", "open_ticket"]
    target: str
    label: str


class AssistantTicketBrief(BaseModel):
    id: int
    subject: str
    category: str
    urgency: str
    status: str
    order_or_account_id: Optional[str] = None
    is_overdue: bool


class AssistantChatResponse(BaseModel):
    reply: str
    action: Optional[AssistantAction] = None
    suggested_tickets: List[AssistantTicketBrief] = []
