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


class Ticket(Base):
    """Represents a triaged support ticket and its latest thread state."""

    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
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
    """Create database tables if they do not exist and run lightweight migrations."""
    Base.metadata.create_all(bind=engine)
    with engine.connect() as conn:
        cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(tickets)").fetchall()]
        if "is_deleted" not in cols:
            conn.exec_driver_sql("ALTER TABLE tickets ADD COLUMN is_deleted BOOLEAN NOT NULL DEFAULT 0")
            conn.commit()


def get_db():
    """FastAPI dependency yielding a SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
