"""Shared utility helpers: pagination, date parsing, audit logs, notifications, secure uploads."""
import os
import uuid
from datetime import date, datetime
from pathlib import Path
from flask import current_app, request
from werkzeug.utils import secure_filename
from app.extensions import db
from app.models.auth import AuditLog
from app.models.operations import Notification


def parse_date(value: str | date | None) -> date | None:
    if value is None or value == "":
        return None
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def parse_datetime(value: str | datetime | None) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value
    try:
        cleaned = str(value).replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        return dt.replace(tzinfo=None)
    except ValueError:
        return None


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

    # Prevent path traversal outside UPLOAD_FOLDER
    if upload_root not in target_dir.parents and target_dir != upload_root:
        raise ValueError("Invalid upload path.")

    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / unique_name
    file_storage.save(str(target_path))
    file_size = os.path.getsize(target_path)
    rel_path = str(target_path.relative_to(upload_root))

    return original_name, rel_path, file_storage.mimetype or "application/octet-stream", file_size
