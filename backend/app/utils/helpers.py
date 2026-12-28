"""Shared utility helpers: pagination, validation, IST timezone, date parsing, audit logs, notifications, secure uploads."""
import os
import re
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from flask import current_app, request
from werkzeug.utils import secure_filename
from app.extensions import db
from app.models.auth import AuditLog
from app.models.operations import Notification

PHONE_REGEX = re.compile(r"^\d{10}$")
DEFAULT_TIMEZONE = "Asia/Kolkata"


def company_tz(company=None) -> ZoneInfo:
    tz_name = (getattr(company, "timezone", None) or DEFAULT_TIMEZONE).strip() or DEFAULT_TIMEZONE
    try:
        return ZoneInfo(tz_name)
    except Exception:
        return ZoneInfo(DEFAULT_TIMEZONE)


def company_now(company=None) -> datetime:
    """Return current naive datetime in the company's local timezone (defaults to IST Asia/Kolkata)."""
    return datetime.now(timezone.utc).astimezone(company_tz(company)).replace(tzinfo=None)


def company_today(company=None) -> date:
    """Return today's date in the company's local timezone (defaults to IST Asia/Kolkata)."""
    return company_now(company).date()


def escape_like(value: str) -> str:
    """Escape SQL LIKE wildcard characters (% and _) safely."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def is_valid_phone(value: str | None) -> bool:
    return bool(value and PHONE_REGEX.match(str(value)))


def validate_optional_phone(value, label: str = "Phone number") -> str | None:
    if value is None:
        return None
    cleaned = str(value).strip()
    if not cleaned:
        return None
    if not PHONE_REGEX.match(cleaned):
        raise ValueError(f"{label} must be exactly 10 digits (numbers 0-9 only).")
    return cleaned


def validate_required_phone(value, label: str = "Phone number") -> str:
    cleaned = str(value or "").strip()
    if not cleaned:
        raise ValueError(f"{label} is required and cannot be blank or spaces only.")
    if not PHONE_REGEX.match(cleaned):
        raise ValueError(f"{label} must be exactly 10 digits (numbers 0-9 only).")
    return cleaned


def clean_required_str(value, label: str, min_len: int = 1, max_len: int | None = None) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{label} is required.")
    cleaned = value.strip()
    if len(cleaned) < min_len:
        if min_len <= 1:
            raise ValueError(f"{label} is required and cannot be blank or spaces only.")
        raise ValueError(f"{label} must be at least {min_len} non-space characters.")
    if max_len is not None and len(cleaned) > max_len:
        raise ValueError(f"{label} cannot exceed {max_len} characters.")
    return cleaned


def clean_optional_str(value, max_len: int | None = None) -> str | None:
    if value is None:
        return None
    cleaned = str(value).strip()
    if not cleaned:
        return None
    if max_len is not None and len(cleaned) > max_len:
        raise ValueError(f"Value cannot exceed {max_len} characters.")
    return cleaned


def parse_date(value: str | date | None) -> date | None:
    if value is None or value == "":
        return None
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    try:
        return date.fromisoformat(str(value).strip()[:10])
    except ValueError:
        return None


def parse_datetime(value: str | datetime | None, company=None) -> datetime | None:
    """Parse ISO datetime string into naive company-local datetime (converting tz-aware offsets to company TZ)."""
    if value is None or value == "":
        return None
    tz = company_tz(company)
    if isinstance(value, datetime):
        if value.tzinfo is not None:
            return value.astimezone(tz).replace(tzinfo=None)
        return value
    try:
        cleaned = str(value).strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is not None:
            return dt.astimezone(tz).replace(tzinfo=None)
        return dt
    except ValueError:
        return None


def empty_pagination(page: int = 1, per_page: int = 20) -> dict:
    return {
        "items": [],
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total": 0,
            "pages": 0,
            "has_next": False,
            "has_prev": False,
        },
    }


def paginate_query(query, serializer=None, default_per_page: int = 20, max_per_page: int = 200):
    try:
        page = max(1, int(request.args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        per_page = int(request.args.get("per_page", default_per_page))
        per_page = max(1, min(per_page, max_per_page))
    except (TypeError, ValueError):
        per_page = default_per_page

    pagination = query.paginate(page=page, per_page=per_page, error_out=False)
    items = [serializer(item) if serializer else item.to_dict() for item in pagination.items]
    return {
        "items": items,
        "pagination": {
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total": pagination.total,
            "pages": pagination.pages,
            "has_next": pagination.has_next,
            "has_prev": pagination.has_prev,
        },
    }


def record_audit_log(
    company_id: int,
    user_id: int | None,
    action: str,
    module: str,
    entity_type: str | None = None,
    entity_id: int | None = None,
    old_values: dict | None = None,
    new_values: dict | None = None,
) -> None:
    ip_addr = request.remote_addr if request else None
    ua = (request.headers.get("User-Agent", "")[:250]) if request else None
    log = AuditLog(
        company_id=company_id,
        user_id=user_id,
        action=action,
        module=module,
        entity_type=entity_type,
        entity_id=entity_id,
        old_values=old_values,
        new_values=new_values,
        ip_address=ip_addr,
        user_agent=ua,
    )
    db.session.add(log)


def create_notification(
    company_id: int,
    user_id: int,
    title: str,
    message: str,
    category: str = "general",
    reference_type: str | None = None,
    reference_id: int | None = None,
) -> Notification:
    notif = Notification(
        company_id=company_id,
        user_id=user_id,
        title=title,
        message=message,
        category=category,
        reference_type=reference_type,
        reference_id=reference_id,
    )
    db.session.add(notif)
    return notif


def allowed_file(filename: str) -> bool:
    if not filename or "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    allowed = current_app.config.get("ALLOWED_EXTENSIONS", {"pdf", "png", "jpg", "jpeg", "doc", "docx", "csv"})
    return ext in allowed


def save_uploaded_file(file_storage, company_id: int, subfolder: str) -> tuple[str, str, str, int]:
    """
    Validate and store an uploaded file safely inside company-scoped storage.
    Returns (original_filename, relative_storage_path, mime_type, file_size).
    """
    if not file_storage or not file_storage.filename:
        raise ValueError("No file provided.")

    original_name = secure_filename(file_storage.filename)
    if not original_name or not allowed_file(original_name):
        raise ValueError("Unsupported file type. Allowed: pdf, png, jpg, jpeg, doc, docx, csv.")

    ext = original_name.rsplit(".", 1)[1].lower()
    unique_name = f"{uuid.uuid4().hex}.{ext}"

    upload_root = Path(current_app.config["UPLOAD_FOLDER"]).resolve()
    target_dir = (upload_root / f"company_{company_id}" / secure_filename(subfolder)).resolve()

    if upload_root not in target_dir.parents and target_dir != upload_root:
        raise ValueError("Invalid upload path.")

    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / unique_name
    file_storage.save(str(target_path))
    file_size = os.path.getsize(target_path)
    rel_path = str(target_path.relative_to(upload_root))

    return original_name, rel_path, file_storage.mimetype or "application/octet-stream", file_size
