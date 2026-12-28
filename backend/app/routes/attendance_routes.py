"""Attendance management routes: IST check-in/out, history, absent list, calendar, corrections."""
from calendar import monthrange
from datetime import date, timedelta
from flask import Blueprint, jsonify, request
from sqlalchemy.orm import joinedload
from app.extensions import db
from app.middleware.auth import (
    HR_AND_ADMIN,
    MANAGEMENT_ROLES,
    ROLE_COMPANY_ADMIN,
    ROLE_HR_MANAGER,
    ROLE_MANAGER,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.attendance import Attendance, AttendanceCorrection
from app.models.auth import Company
from app.models.base import utcnow
from app.models.employee import Employee
from app.services.attendance_service import compute_attendance_metrics, compute_attendance_range_summary
from app.utils.helpers import (
    clean_optional_str,
    clean_required_str,
    company_now,
    company_today,
    create_notification,
    empty_pagination,
    escape_like,
    paginate_query,
    parse_date,
    parse_datetime,
    record_audit_log,
)

attendance_bp = Blueprint("attendance", __name__, url_prefix="/api/attendance")


def _scoped_employee_ids(user) -> list[int] | None:
    """Return None if user has company-wide attendance visibility; else list of allowed employee IDs."""
    if user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER):
        return None
    if not user.employee:
        return []
    if user.has_any_role(ROLE_MANAGER):
        team = Employee.query.filter_by(company_id=user.company_id, reporting_manager_id=user.employee.id).all()
        return [user.employee.id] + [e.id for e in team]
    return [user.employee.id]


@attendance_bp.get("/today")
@require_auth
def get_today_attendance():
    user = get_current_user()
    if not user.employee:
        return jsonify({"attendance": None}), 200
    company = db.session.get(Company, user.company_id)
    today = company_today(company)
    rec = Attendance.query.filter_by(
        company_id=user.company_id, employee_id=user.employee.id, attendance_date=today
    ).first()
    if not rec:
        yesterday = today - timedelta(days=1)
        open_prev = Attendance.query.filter(
            Attendance.company_id == user.company_id,
            Attendance.employee_id == user.employee.id,
            Attendance.attendance_date == yesterday,
            Attendance.check_in_time.isnot(None),
            Attendance.check_out_time.is_(None),
        ).first()
        if open_prev:
            rec = open_prev
    return jsonify({"attendance": rec.to_dict() if rec else None, "today": today.isoformat()}), 200


@attendance_bp.post("/check-in")
@require_auth
def check_in():
    user = get_current_user()
    if not user.employee:
        return jsonify({"error": "Only linked employee profiles can check in."}), 400

    company = db.session.get(Company, user.company_id)
    today = company_today(company)
    now = company_now(company)
    data = request.get_json(silent=True) or {}

    existing = Attendance.query.filter_by(
        company_id=user.company_id, employee_id=user.employee.id, attendance_date=today
    ).first()
    if existing and existing.check_in_time:
        return jsonify({"error": "You have already checked in today.", "attendance": existing.to_dict()}), 400

    metrics = compute_attendance_metrics(company, now, None)
    if existing:
        att = existing
    else:
        att = Attendance(
            company_id=user.company_id,
            employee_id=user.employee.id,
            attendance_date=today,
        )
        db.session.add(att)

    att.check_in_time = now
    att.late_minutes = metrics["late_minutes"]
    att.status = "present"
    att.check_in_note = clean_optional_str(data.get("note"), max_len=300)
    att.check_in_location = clean_optional_str(data.get("location"), max_len=120) or "Office"
    db.session.commit()

    return jsonify({"message": "Checked in successfully.", "attendance": att.to_dict()}), 201


@attendance_bp.post("/check-out")
@require_auth
def check_out():
    user = get_current_user()
    if not user.employee:
        return jsonify({"error": "Only linked employee profiles can check out."}), 400

    company = db.session.get(Company, user.company_id)
    today = company_today(company)
    now = company_now(company)
    data = request.get_json(silent=True) or {}

    att = Attendance.query.filter_by(
        company_id=user.company_id, employee_id=user.employee.id, attendance_date=today
    ).first()
    # Cross-midnight shift support: allow checking out yesterday's open shift if not checked in today
    if not att or not att.check_in_time:
        yesterday = today - timedelta(days=1)
        prev_open = Attendance.query.filter(
            Attendance.company_id == user.company_id,
            Attendance.employee_id == user.employee.id,
            Attendance.attendance_date == yesterday,
            Attendance.check_in_time.isnot(None),
            Attendance.check_out_time.is_(None),
        ).first()
        if prev_open:
            att = prev_open

    if not att or not att.check_in_time:
        return jsonify({"error": "Cannot check out before checking in today."}), 400
    if att.check_out_time:
        return jsonify({"error": "You have already checked out today.", "attendance": att.to_dict()}), 400

    metrics = compute_attendance_metrics(company, att.check_in_time, now)
    att.check_out_time = now
    att.work_minutes = metrics["work_minutes"]
    att.late_minutes = metrics["late_minutes"]
    att.early_departure_minutes = metrics["early_departure_minutes"]
    att.overtime_minutes = metrics["overtime_minutes"]
    att.status = metrics["status"]
    att.check_out_note = clean_optional_str(data.get("note"), max_len=300)
    db.session.commit()

    return jsonify({"message": "Checked out successfully.", "attendance": att.to_dict()}), 200


@attendance_bp.get("/absent")
@require_auth
def list_absent_employees():
    """Return exact absent employee list matching Dashboard 'Absent Today' using shared calculation."""
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    target_date = parse_date(request.args.get("date")) or company_today(company)
    dept_id = request.args.get("department_id", type=int)
    search = (request.args.get("search") or "").strip().lower()

    emp_q = (
        Employee.query.options(joinedload(Employee.department), joinedload(Employee.designation))
        .filter_by(company_id=user.company_id)
    )
    allowed_ids = _scoped_employee_ids(user)
    if allowed_ids is not None:
        if not allowed_ids:
            return jsonify({"date": target_date.isoformat(), **empty_pagination()}), 200
        emp_q = emp_q.filter(Employee.id.in_(allowed_ids))
    if dept_id:
        emp_q = emp_q.filter(Employee.department_id == dept_id)

    employees = emp_q.order_by(Employee.employee_code.asc()).all()
    summary = compute_attendance_range_summary(company, employees, target_date, target_date)
    absent_items = summary["absent_by_day"].get(target_date, [])

    if search:
        absent_items = [
            item
            for item in absent_items
            if search in (item.get("employee_name") or "").lower()
            or search in (item.get("employee_code") or "").lower()
            or search in (item.get("email") or "").lower()
        ]

    try:
        page = max(1, int(request.args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        per_page = max(1, min(int(request.args.get("per_page", 20)), 200))
    except (TypeError, ValueError):
        per_page = 20

    total = len(absent_items)
    pages = (total + per_page - 1) // per_page if total else 0
    start_idx = (page - 1) * per_page
    paged = absent_items[start_idx : start_idx + per_page]

    return jsonify(
        {
            "date": target_date.isoformat(),
            "items": paged,
            "pagination": {
                "page": page,
                "per_page": per_page,
                "total": total,
                "pages": pages,
                "has_next": page < pages,
                "has_prev": page > 1 and total > 0,
            },
        }
    ), 200


@attendance_bp.get("")
@require_auth
def list_attendance():
    user = get_current_user()
    query = tenant_query(Attendance).options(joinedload(Attendance.employee)).join(Employee, Attendance.employee_id == Employee.id)

    allowed_ids = _scoped_employee_ids(user)
    if allowed_ids is not None:
        if not allowed_ids:
            return jsonify(empty_pagination()), 200
        query = query.filter(Attendance.employee_id.in_(allowed_ids))

    emp_id = request.args.get("employee_id", type=int)
    dept_id = request.args.get("department_id", type=int)
    status = (request.args.get("status") or "").strip()
    start_date = parse_date(request.args.get("start_date"))
    end_date = parse_date(request.args.get("end_date"))
    month = request.args.get("month", type=int)
    year = request.args.get("year", type=int)
    search = (request.args.get("search") or "").strip()

    if emp_id:
        query = query.filter(Attendance.employee_id == emp_id)
    if dept_id:
        query = query.filter(Employee.department_id == dept_id)
    if status:
        query = query.filter(Attendance.status == status)
    if month and year:
        _, last_day = monthrange(year, month)
        start_date = date(year, month, 1)
        end_date = date(year, month, last_day)
    if start_date:
        query = query.filter(Attendance.attendance_date >= start_date)
    if end_date:
        query = query.filter(Attendance.attendance_date <= end_date)
    if search:
        like = f"%{escape_like(search)}%"
        full_name_expr = db.func.concat(Employee.first_name, " ", Employee.last_name)
        query = query.filter(
            db.or_(
                Employee.first_name.ilike(like, escape="\\"),
                Employee.last_name.ilike(like, escape="\\"),
                full_name_expr.ilike(like, escape="\\"),
                Employee.employee_code.ilike(like, escape="\\"),
            )
        )

    query = query.order_by(Attendance.attendance_date.desc(), Attendance.id.desc())
    return jsonify(paginate_query(query)), 200


@attendance_bp.post("/mark")
@require_roles(*HR_AND_ADMIN)
def mark_or_edit_attendance():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id")
    att_date = parse_date(data.get("attendance_date"))
    if not emp_id or not att_date:
        return jsonify({"error": "employee_id and valid attendance_date are required."}), 400

    emp = get_tenant_record(Employee, int(emp_id), "Employee")
    company = db.session.get(Company, user.company_id)

    check_in_dt = parse_datetime(data.get("check_in_time"), company)
    check_out_dt = parse_datetime(data.get("check_out_time"), company)
    if check_in_dt and check_out_dt and check_out_dt < check_in_dt:
        return jsonify({"error": "Check-out time cannot be earlier than check-in time."}), 400
    status = clean_optional_str(data.get("status"))

    att = Attendance.query.filter_by(company_id=user.company_id, employee_id=emp.id, attendance_date=att_date).first()
    old_vals = att.to_dict() if att else None

    if not att:
        att = Attendance(company_id=user.company_id, employee_id=emp.id, attendance_date=att_date)
        db.session.add(att)

    if check_in_dt:
        metrics = compute_attendance_metrics(company, check_in_dt, check_out_dt)
        att.check_in_time = check_in_dt
        att.check_out_time = check_out_dt
        att.work_minutes = metrics["work_minutes"]
        att.late_minutes = metrics["late_minutes"]
        att.early_departure_minutes = metrics["early_departure_minutes"]
        att.overtime_minutes = metrics["overtime_minutes"]
        att.status = status or metrics["status"]
    else:
        att.status = status or "absent"
        att.check_in_time = None
        att.check_out_time = None
        att.work_minutes = 0
        att.late_minutes = 0
        att.early_departure_minutes = 0
        att.overtime_minutes = 0

    att.is_regularized = True
    if "note" in data:
        att.check_in_note = clean_optional_str(data.get("note"), max_len=300)

    db.session.flush()
    record_audit_log(
        user.company_id,
        user.id,
        "attendance_edited",
        "attendance",
        "attendance",
        att.id,
        old_values=old_vals,
        new_values=att.to_dict(),
    )
    db.session.commit()
    return jsonify({"attendance": att.to_dict()}), 200


@attendance_bp.get("/calendar")
@require_auth
def attendance_calendar():
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    today = company_today(company)
    month = request.args.get("month", type=int) or today.month
    year = request.args.get("year", type=int) or today.year
    emp_id = request.args.get("employee_id", type=int)

    allowed_ids = _scoped_employee_ids(user)
    if emp_id:
        if allowed_ids is not None and emp_id not in allowed_ids:
            return jsonify({"error": "Forbidden."}), 403
        target_emp_id = emp_id
    elif user.employee:
        target_emp_id = user.employee.id
    else:
        target_emp_id = None

    _, last_day = monthrange(year, month)
    start_d = date(year, month, 1)
    end_d = date(year, month, last_day)

    query = tenant_query(Attendance).options(joinedload(Attendance.employee)).filter(
        Attendance.attendance_date >= start_d,
        Attendance.attendance_date <= end_d,
    )
    if target_emp_id:
        query = query.filter(Attendance.employee_id == target_emp_id)
    elif allowed_ids is not None:
        if not allowed_ids:
            return jsonify({"month": month, "year": year, "items": []}), 200
        query = query.filter(Attendance.employee_id.in_(allowed_ids))

    records = query.order_by(Attendance.attendance_date.asc()).all()
    return jsonify({"month": month, "year": year, "items": [r.to_dict() for r in records]}), 200


# --- ATTENDANCE CORRECTIONS ---


@attendance_bp.get("/corrections")
@require_auth
def list_corrections():
    user = get_current_user()
    query = tenant_query(AttendanceCorrection).options(joinedload(AttendanceCorrection.employee))
    allowed_ids = _scoped_employee_ids(user)
    if allowed_ids is not None:
        if not allowed_ids:
            return jsonify(empty_pagination()), 200
        query = query.filter(AttendanceCorrection.employee_id.in_(allowed_ids))

    status = (request.args.get("status") or "").strip()
    if status:
        query = query.filter(AttendanceCorrection.status == status)
    query = query.order_by(AttendanceCorrection.created_at.desc())
    return jsonify(paginate_query(query)), 200


@attendance_bp.post("/corrections")
@require_auth
def submit_correction():
    user = get_current_user()
    if not user.employee:
        return jsonify({"error": "Employee profile required to submit correction requests."}), 400

    company = db.session.get(Company, user.company_id)
    data = request.get_json(silent=True) or {}
    att_date = parse_date(data.get("attendance_date"))
    req_in = parse_datetime(data.get("requested_check_in"), company)
    req_out = parse_datetime(data.get("requested_check_out"), company)
    try:
        reason = clean_required_str(data.get("reason"), "Reason", min_len=3, max_len=400)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    if not att_date or not req_in or not req_out:
        return jsonify({"error": "attendance_date, requested_check_in, and requested_check_out are required."}), 400
    if req_out < req_in:
        return jsonify({"error": "Requested check-out cannot be earlier than check-in."}), 400

    # Prevent duplicate pending correction requests on same date (#32)
    existing_pending = AttendanceCorrection.query.filter_by(
        company_id=user.company_id,
        employee_id=user.employee.id,
        attendance_date=att_date,
        status="pending",
    ).first()
    if existing_pending:
        return jsonify({"error": f"A pending correction request for {att_date.isoformat()} already exists."}), 409

    existing_att = Attendance.query.filter_by(
        company_id=user.company_id, employee_id=user.employee.id, attendance_date=att_date
    ).first()

    corr = AttendanceCorrection(
        company_id=user.company_id,
        employee_id=user.employee.id,
        attendance_id=existing_att.id if existing_att else None,
        attendance_date=att_date,
        requested_check_in=req_in,
        requested_check_out=req_out,
        reason=reason,
        status="pending",
    )
    db.session.add(corr)
    db.session.commit()
    return jsonify({"correction": corr.to_dict()}), 201


@attendance_bp.post("/corrections/<int:corr_id>/review")
@require_roles(*MANAGEMENT_ROLES)
def review_correction(corr_id: int):
    user = get_current_user()
    corr = get_tenant_record(AttendanceCorrection, corr_id, "Attendance Correction")
    if corr.status != "pending":
        return jsonify({"error": "This correction request has already been reviewed."}), 400

    if not user.has_any_role(*HR_AND_ADMIN):
        if not user.employee or corr.employee.reporting_manager_id != user.employee.id:
            return jsonify({"error": "Forbidden: you may only review requests for your direct team."}), 403

    data = request.get_json(silent=True) or {}
    action = (data.get("action") or "").strip()
    if action not in ("approved", "rejected"):
        return jsonify({"error": "Action must be 'approved' or 'rejected'."}), 400

    corr.status = action
    corr.reviewed_by = user.id
    corr.reviewed_at = utcnow()
    corr.reviewer_note = clean_optional_str(data.get("reviewer_note"), max_len=300)

    if action == "approved":
        company = db.session.get(Company, user.company_id)
        att = Attendance.query.filter_by(
            company_id=user.company_id, employee_id=corr.employee_id, attendance_date=corr.attendance_date
        ).first()
        if not att:
            att = Attendance(
                company_id=user.company_id, employee_id=corr.employee_id, attendance_date=corr.attendance_date
            )
            db.session.add(att)
        metrics = compute_attendance_metrics(company, corr.requested_check_in, corr.requested_check_out)
        att.check_in_time = corr.requested_check_in
        att.check_out_time = corr.requested_check_out
        att.work_minutes = metrics["work_minutes"]
        att.late_minutes = metrics["late_minutes"]
        att.early_departure_minutes = metrics["early_departure_minutes"]
        att.overtime_minutes = metrics["overtime_minutes"]
        att.status = metrics["status"]
        att.is_regularized = True

    if corr.employee and corr.employee.user_id:
        create_notification(
            user.company_id,
            corr.employee.user_id,
            f"Attendance Correction {action.title()}",
            f"Your attendance correction for {corr.attendance_date.isoformat()} was {action}.",
            category="attendance",
            reference_type="attendance_correction",
            reference_id=corr.id,
        )

    record_audit_log(
        user.company_id,
        user.id,
        f"attendance_correction_{action}",
        "attendance",
        "attendance_correction",
        corr.id,
    )
    db.session.commit()
    return jsonify({"correction": corr.to_dict()}), 200
