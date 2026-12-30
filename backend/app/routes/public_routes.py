"""Public marketing / pre-login routes (Book a Demo lead capture & email dispatch)."""
from flask import Blueprint, current_app, jsonify, request
from marshmallow import ValidationError
from app.extensions import db, limiter
from app.middleware.auth import ROLE_COMPANY_ADMIN, require_roles
from app.models.base import utcnow
from app.models.operations import DemoRequest
from app.schemas import DemoRequestSchema, validate_payload
from app.services.mail_service import send_demo_request_email
from app.utils.helpers import paginate_query

public_bp = Blueprint("public", __name__, url_prefix="/api/public")
_DEMO_TABLE_READY = False


def _ensure_demo_table() -> None:
    """Create demo_requests table on first use if production DB hasn't run flask db upgrade yet."""
    global _DEMO_TABLE_READY
    if _DEMO_TABLE_READY:
        return
    DemoRequest.__table__.create(db.engine, checkfirst=True)
    _DEMO_TABLE_READY = True


@public_bp.post("/demo-requests")
@limiter.limit("10 per minute")
def create_demo_request():
    """Persist a public Book a Demo request and send notification email to QoroLabs sales."""
    _ensure_demo_table()
    try:
        data = validate_payload(DemoRequestSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    recipient = (current_app.config.get("DEMO_RECIPIENT_EMAIL") or "sales@qorolabs.com").strip()
    demo_req = DemoRequest(
        full_name=data["full_name"],
        email=data["email"].lower(),
        company_name=data["company_name"],
        phone=data.get("phone"),
        team_size=data.get("team_size"),
        preferred_date=data.get("preferred_date"),
        notes=data.get("notes"),
        source_button=data.get("source_button"),
        recipient_email=recipient,
        email_status="pending_smtp",
    )
    db.session.add(demo_req)
    db.session.flush()

    sent_ok, status, err_msg = send_demo_request_email(demo_req)
    demo_req.email_status = status
    demo_req.email_error = err_msg
    if sent_ok:
        demo_req.sent_at = utcnow()

    db.session.commit()

    if sent_ok:
        msg_text = f"Demo request (#{demo_req.id}) emailed to {recipient}. Our team will contact you shortly."
    elif status == "pending_smtp":
        msg_text = f"Demo request (#{demo_req.id}) saved for {recipient}. Our team will contact you shortly."
    else:
        msg_text = f"Demo request (#{demo_req.id}) saved for {recipient} (outbound SMTP relay currently unavailable)."

    return (
        jsonify(
            {
                "message": msg_text,
                "email_dispatched": sent_ok,
                "demo_request": demo_req.to_dict(),
            }
        ),
        201,
    )


@public_bp.get("/demo-requests")
@require_roles(ROLE_COMPANY_ADMIN)
def list_demo_requests():
    """Allow Company Admins to review submitted demo requests."""
    _ensure_demo_table()
    query = DemoRequest.query.order_by(DemoRequest.created_at.desc(), DemoRequest.id.desc())
    return jsonify(paginate_query(query)), 200
