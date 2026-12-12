from datetime import datetime, timezone
from pathlib import Path
from sqlalchemy import Boolean, Column, Float, ForeignKey, Integer, String, Text, create_engine
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "triage.db"
DATABASE_URL = f"sqlite:///{DATABASE_PATH.as_posix()}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    """Authenticated workspace user (Google OAuth or Demo)."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(255), nullable=False, default="")
    auth_provider = Column(String(30), nullable=False, default="demo")
    created_at = Column(String(64), nullable=False)

    connected_accounts = relationship(
        "ConnectedAccount",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    tickets = relationship(
        "Ticket",
        back_populates="owner",
        cascade="all, delete-orphan",
    )


class ConnectedAccount(Base):
    """Encrypted OAuth / IMAP mailbox connections scoped by user_id."""

    __tablename__ = "connected_accounts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    provider = Column(String(40), nullable=False)
    email_address = Column(String(255), nullable=False, index=True)
    encrypted_access_token = Column(Text, nullable=True)
    encrypted_refresh_token = Column(Text, nullable=True)
    token_expiry = Column(String(64), nullable=True)
    scopes = Column(Text, nullable=False, default="")
    imap_host = Column(String(255), nullable=True)
    imap_port = Column(Integer, nullable=True)
    created_at = Column(String(64), nullable=False)
    updated_at = Column(String(64), nullable=False)

    user = relationship("User", back_populates="connected_accounts")


class OAuthState(Base):
    """Short-lived CSRF state + PKCE verifier for Google OAuth 2.0 flow."""

    __tablename__ = "oauth_states"

    state = Column(String(128), primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)
    code_verifier = Column(String(256), nullable=False)
    intent = Column(String(30), nullable=False, default="login")
    created_at = Column(String(64), nullable=False)
    expires_at = Column(String(64), nullable=False)


class AuditLog(Base):
    """Security and data-lifecycle audit trail scoped by user_id."""

    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    action = Column(String(80), nullable=False)
    details = Column(Text, nullable=False, default="")
    created_at = Column(String(64), nullable=False)


class Ticket(Base):
    """Represents a triaged support ticket scoped to a specific user_id."""

    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False, default=1)
    thread_key = Column(String(255), index=True, nullable=False)
    sender_email = Column(String(255), index=True, nullable=False)
    sender_name = Column(String(255), nullable=False, default="")
    subject = Column(String(500), nullable=False)
    category = Column(String(50), nullable=False, index=True)
    confidence = Column(Float, nullable=False, default=0.8)
    reasoning = Column(Text, nullable=False, default="")
    urgency = Column(String(20), nullable=False, index=True)
    sentiment = Column(String(20), nullable=False, default="Neutral")
    order_or_account_id = Column(String(100), nullable=True, index=True)
    summary = Column(Text, nullable=False, default="")
    requested_action = Column(Text, nullable=False, default="")
    status = Column(String(30), nullable=False, default="New", index=True)
    sla_hours = Column(Integer, nullable=False, default=48)
    created_at = Column(String(64), nullable=False)
    sla_deadline = Column(String(64), nullable=False)
    is_escalated = Column(Boolean, nullable=False, default=False)
    is_deleted = Column(Boolean, nullable=False, default=False)
    draft_reply = Column(Text, nullable=False, default="")

    owner = relationship("User", back_populates="tickets")
    messages = relationship(
        "Message",
        back_populates="ticket",
        cascade="all, delete-orphan",
        order_by="Message.received_at.asc(), Message.id.asc()",
    )


class Message(Base):
    """Represents an individual inbound email attached to a ticket thread."""

    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id", ondelete="CASCADE"), index=True, nullable=False)
    sender_email = Column(String(255), nullable=False)
    subject = Column(String(500), nullable=False)
    body = Column(Text, nullable=False)
    received_at = Column(String(64), nullable=False)
    is_duplicate = Column(Boolean, nullable=False, default=False)

    ticket = relationship("Ticket", back_populates="messages")


def init_db() -> None:
    """Create database tables, run lightweight migrations, and seed default demo user."""
    Base.metadata.create_all(bind=engine)
    with engine.connect() as conn:
        cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(tickets)").fetchall()]
        if "is_deleted" not in cols:
            conn.exec_driver_sql("ALTER TABLE tickets ADD COLUMN is_deleted BOOLEAN NOT NULL DEFAULT 0")
        if "user_id" not in cols:
            conn.exec_driver_sql("ALTER TABLE tickets ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1")
        conn.commit()

    db = SessionLocal()
    try:
        demo = db.query(User).filter(User.id == 1).first()
        if demo is None:
            demo = User(
                id=1,
                email="admin@correspond.io",
                name="Support Lead",
                auth_provider="demo",
                created_at=datetime.now(timezone.utc).isoformat(),
            )
            db.add(demo)
            db.commit()
    finally:
        db.close()


def get_db():
    """FastAPI dependency yielding a SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
