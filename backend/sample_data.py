from datetime import datetime, timedelta, timezone
from typing import List

from schemas import EmailIngestRequest


def build_sample_emails() -> List[EmailIngestRequest]:
    """
    Generate 10 realistic mixed emails:
    - Bugs, refunds, general inquiries, spam
    - 1 multi-message follow-up thread (emails #6 and #7)
    - 1 duplicate complaint (emails #4 and #5)
    - 1 overdue SLA item (#1) and 1 near-breach SLA item (#2)
    """
    now = datetime.now(timezone.utc)

    def ago(hours: float = 0, minutes: float = 0) -> str:
        return (now - timedelta(hours=hours, minutes=minutes)).isoformat()

    return [
        # 1. Critical Bug Report — Overdue SLA (4h Critical SLA, received 4h 25m ago)
        EmailIngestRequest(
            sender_email="priya.sharma@finscale.io",
            sender_name="Priya Sharma",
            subject="URGENT: Checkout API returning HTTP 500 for all EU customers",
            body=(
                "Our production checkout integration on account ACC-9042 has been throwing HTTP 500 "
                "errors for all EU customers for the past 30 minutes. Every payment attempt is failing "
                "and our storefront is completely blocked. Please escalate immediately!"
            ),
            received_at=ago(hours=4, minutes=25),
        ),
        # 2. High Bug Report — Near-breach SLA (8h Bug Report SLA, received 7h 42m ago)
        EmailIngestRequest(
            sender_email="alex.rivera@cloudops.io",
            sender_name="Alex Rivera",
            subject="SSO SAML login failing intermittently for enterprise workspace",
            body=(
                "Hi support, our engineering team on account ACC-1180 is seeing intermittent SAML SSO "
                "login failures since this morning. About half of our staff cannot log in to the dashboard."
            ),
            received_at=ago(hours=7, minutes=42),
        ),
        # 3. Medium Bug Report (Ticket Created)
        EmailIngestRequest(
            sender_email="marcus.chen@pixelcraft.dev",
            sender_name="Marcus Chen",
            subject="Dashboard analytics export CSV crashes on Safari 18",
            body=(
                "Hello, whenever I click 'Export CSV' on the analytics tab in Safari 18, the browser tab "
                "freezes and crashes with an uncaught exception. Account ID is ACC-3318. Chrome works fine."
            ),
            received_at=ago(hours=1, minutes=15),
            initial_status="Ticket Created",
        ),
        # 4. Refund Request #1 (Original)
        EmailIngestRequest(
            sender_email="elena.rostova@gmail.com",
            sender_name="Elena Rostova",
            subject="Double charged $149 on Order #ORD-7821",
            body=(
                "Hi team, I just checked my credit card statement and I was charged twice ($149 x 2) "
                "for Order #ORD-7821. This is unacceptable — please review the duplicate charge and "
                "issue a refund for the extra $149."
            ),
            received_at=ago(hours=3, minutes=10),
        ),
        # 5. Exact/Near-Exact Duplicate Complaint of #4 (Same sender & body)
        EmailIngestRequest(
            sender_email="elena.rostova@gmail.com",
            sender_name="Elena Rostova",
            subject="Double charged $149 on Order #ORD-7821",
            body=(
                "Hi team, I just checked my credit card statement and I was charged twice ($149 x 2) "
                "for Order #ORD-7821. This is unacceptable — please review the duplicate charge and "
                "issue a refund for the extra $149."
            ),
            received_at=ago(hours=3, minutes=5),
        ),
        # 6. Refund Request #2 — Multi-message Thread Part 1
        EmailIngestRequest(
            sender_email="david.kim@northstar.co",
            sender_name="David Kim",
            subject="Requesting refund for damaged hardware kit ORD-5510",
            body=(
                "Hello, the developer hardware kit from order ORD-5510 arrived with a cracked display "
                "and broken power adapter. I would like to return it for a refund."
            ),
            received_at=ago(hours=2, minutes=30),
        ),
        # 7. Multi-message Follow-up Thread Part 2 (escalates #6)
        EmailIngestRequest(
            sender_email="david.kim@northstar.co",
            sender_name="David Kim",
            subject="Re: Requesting refund for damaged hardware kit ORD-5510",
            body=(
                "I'm still waiting and haven't received any update on ORD-5510. We have a team demo "
                "before Friday and this is getting really frustrating — can someone please escalate this?"
            ),
            received_at=ago(minutes=20),
        ),
        # 8. General Inquiry #1 (Resolved)
        EmailIngestRequest(
            sender_email="sophia.patel@brightedu.org",
            sender_name="Sophia Patel",
            subject="Annual nonprofit discount & SOC2 compliance documentation?",
            body=(
                "Hi there! We are a 501(c)(3) education nonprofit evaluating your platform for 40 seats. "
                "Could you share whether you offer an annual nonprofit discount and send over your SOC2 "
                "compliance overview?"
            ),
            received_at=ago(hours=5, minutes=0),
            initial_status="Resolved",
        ),
        # 9. Recommendations & Product Feedback (Ticket Created)
        EmailIngestRequest(
            sender_email="liam.oconnor@verdehq.com",
            sender_name="Liam O'Connor",
            subject="Feature suggestion: Slack SLA alerts & dark mode recommendation",
            body=(
                "Love the platform! As a product recommendation, we would love to see native Slack "
                "webhook alerts when a ticket approaches its SLA deadline, plus a dark mode option."
            ),
            received_at=ago(minutes=45),
            initial_status="Ticket Created",
        ),
        # 10. General Inquiry (Password / Account Help - Resolved)
        EmailIngestRequest(
            sender_email="neha.kulkarni@acmehealth.org",
            sender_name="Neha Kulkarni",
            subject="How do I change my account password and enable 2FA?",
            body=(
                "Hi support, could you guide me on how to reset or change my account password and "
                "turn on two-factor authentication for my team profile?"
            ),
            received_at=ago(hours=1, minutes=30),
            initial_status="Resolved",
        ),
        # 11. Refund Time-Limit (Critical SLA — ~20m remaining)
        EmailIngestRequest(
            sender_email="kiran.rao@retailpulse.com",
            sender_name="Kiran Rao",
            subject="URGENT: Refund time limit expires today for Order #ORD-9104",
            body=(
                "Hi billing team, we were overcharged $299 on Order #ORD-9104 and our finance "
                "refund window closes soon. If this isn't reviewed immediately, our bank will "
                "file a chargeback. Please escalate!"
            ),
            received_at=ago(hours=3, minutes=40),
        ),
        # 12. Spam
        EmailIngestRequest(
            sender_email="promo@fast-seo-boosters.biz",
            sender_name="Fast SEO Boosters",
            subject="CONGRATULATIONS! Claim 50,000 FREE Backlinks & $500 Crypto Bonus!!!",
            body=(
                "CONGRATULATIONS YOU WON! Limited time offer: click here now at http://fast-seo-boosters.biz/claim "
                "for 100% free SEO services, 50,000 backlinks, and a $500 crypto bonus with guaranteed ROI. Reply or unsubscribe."
            ),
            received_at=ago(hours=6, minutes=0),
        ),
    ]
