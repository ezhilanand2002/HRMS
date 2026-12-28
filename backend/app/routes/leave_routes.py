"""Leave Management routes: types, policies, balances, requests, approvals, calendar."""
from decimal import Decimal
from flask import Blueprint, jsonify, request
from marshmallow import ValidationError
from sqlalchemy.orm import joinedload
from app.extensions import db
from app.middleware.auth import (
    HR_AND_ADMIN,
    MANAGEMENT_ROLES,
    ROLE_MANAGER,
    ROLE_PAYROLL_FINANCE,
    get_current_company_id,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.auth import Company
from app.models.base import utcnow
from app.models.employee import Employee
from app.models.leave import LeaveApproval, LeaveBalance, LeavePolicy, LeaveRequest, LeaveType
from app.schemas import LeaveRequestSchema, validate_payload
from app.services.leave_service import (
    calculate_leave_days,
    get_leave_summary,
    get_or_create_leave_balance,
    validate_no_overlapping_leave,
)
from app.utils.helpers import (
    clean_optional_str,
    clean_required_str,
    company_today,
    create_notification,
    empty_pagination,
    escape_like,
    paginate_query,
    parse_date,
    record_audit_log,
)

leave_bp = Blueprint("leave", __name__, url_prefix="/api/leave")


def _can_read_company_leave(user) -> bool:
    """Admin, HR Manager, and Payroll Finance (read-only LWP reconciliation) can view company leave records."""
    return user.has_any_role(*HR_AND_ADMIN, ROLE_PAYROLL_FINANCE)


# --- LEAVE TYPES & POLICIES ---


@leave_bp.get("/types")
@require_auth
def list_leave_types():
    query = tenant_query(LeaveType).order_by(LeaveType.name.asc())
    return jsonify(paginate_query(query, default_per_page=50)), 200


@leave_bp.post("/types")
@require_roles(*HR_AND_ADMIN)
def create_leave_type():
    company_id = get_current_company_id()
    data = request.get_json(silent=True) or {}
    try:
        name = clean_required_str(data.get("name"), "Leave type name", min_len=2, max_len=100)
        code = clean_required_str(data.get("code"), "Leave type code", min_len=1, max_len=20).upper()
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    if LeaveType.query.filter_by(company_id=company_id, code=code).first():
        return jsonify({"error": "Leave type code already exists."}), 409

    lt = LeaveType(
        company_id=company_id,
        name=name,
        code=code,
        description=clean_optional_str(data.get("description"), max_len=300),
        default_days_per_year=Decimal(str(data.get("default_days_per_year", 12))),
        is_paid=bool(data.get("is_paid", True)),
        allow_carry_forward=bool(data.get("allow_carry_forward", False)),
        max_carry_forward_days=Decimal(str(data.get("max_carry_forward_days", 0))),
        accrual_frequency=(data.get("accrual_frequency") or "annual").strip(),
        expires_at_year_end=bool(data.get("expires_at_year_end", True)),
        requires_approval=bool(data.get("requires_approval", True)),
        color=(data.get("color") or "#2563eb").strip(),
        is_active=bool(data.get("is_active", True)),
    )
    db.session.add(lt)
    db.session.commit()
    return jsonify({"leave_type": lt.to_dict()}), 201


@leave_bp.put("/types/<int:lt_id>")
@require_roles(*HR_AND_ADMIN)
def update_leave_type(lt_id: int):
    lt = get_tenant_record(LeaveType, lt_id, "Leave Type")
    data = request.get_json(silent=True) or {}
    if "name" in data:
        try:
            lt.name = clean_required_str(data["name"], "Leave type name", min_len=2, max_len=100)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "description" in data:
        lt.description = clean_optional_str(data["description"], max_len=300)
    for field in (
        "is_paid",
        "allow_carry_forward",
        "accrual_frequency",
        "expires_at_year_end",
        "requires_approval",
        "color",
        "is_active",
    ):
        if field in data:
            setattr(lt, field, data[field])
    if "default_days_per_year" in data:
        lt.default_days_per_year = Decimal(str(data["default_days_per_year"]))
    if "max_carry_forward_days" in data:
        lt.max_carry_forward_days = Decimal(str(data["max_carry_forward_days"]))
    db.session.commit()
    return jsonify({"leave_type": lt.to_dict()}), 200


@leave_bp.get("/policies")
@require_auth
def list_leave_policies():
    query = tenant_query(LeavePolicy).order_by(LeavePolicy.id.asc())
    return jsonify(paginate_query(query, default_per_page=50)), 200


@leave_bp.post("/policies")
@require_roles(*HR_AND_ADMIN)
def create_leave_policy():
    company_id = get_current_company_id()
    data = request.get_json(silent=True) or {}
    try:
        name = clean_required_str(data.get("name"), "Policy name", min_len=2, max_len=120)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    if not data.get("leave_type_id"):
        return jsonify({"error": "leave_type_id is required."}), 400
    get_tenant_record(LeaveType, int(data["leave_type_id"]), "Leave Type")

    policy = LeavePolicy(
        company_id=company_id,
        leave_type_id=int(data["leave_type_id"]),
        name=name,
        applicable_employment_type=(data.get("applicable_employment_type") or "all").strip(),
        annual_allowance=Decimal(str(data.get("annual_allowance", 12))),
        monthly_accrual_rate=Decimal(str(data.get("monthly_accrual_rate", 1))),
        carry_forward_limit=Decimal(str(data.get("carry_forward_limit", 0))),
        expiry_months=int(data.get("expiry_months", 12)),
        min_notice_days=int(data.get("min_notice_days", 0)),
        max_consecutive_days=int(data.get("max_consecutive_days", 30)),
        allow_half_day=bool(data.get("allow_half_day", True)),
        allow_negative_balance=bool(data.get("allow_negative_balance", False)),
        is_active=bool(data.get("is_active", True)),
    )
    db.session.add(policy)
    db.session.commit()
    return jsonify({"policy": policy.to_dict()}), 201


@leave_bp.put("/policies/<int:policy_id>")
@require_roles(*HR_AND_ADMIN)
def update_leave_policy(policy_id: int):
    policy = get_tenant_record(LeavePolicy, policy_id, "Leave Policy")
    data = request.get_json(silent=True) or {}
    if "name" in data:
        try:
            policy.name = clean_required_str(data["name"], "Policy name", min_len=2, max_len=120)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    for field in (
        "applicable_employment_type",
        "expiry_months",
        "min_notice_days",
        "max_consecutive_days",
        "allow_half_day",
        "allow_negative_balance",
        "is_active",
    ):
        if field in data:
            setattr(policy, field, data[field])
    for dec_field in ("annual_allowance", "monthly_accrual_rate", "carry_forward_limit"):
        if dec_field in data:
            setattr(policy, dec_field, Decimal(str(data[dec_field])))
    db.session.commit()
    return jsonify({"policy": policy.to_dict()}), 200


# --- LEAVE BALANCES ---


@leave_bp.get("/balances")
@require_auth
def get_leave_balances():
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    year = request.args.get("year", type=int) or company_today(company).year
    emp_id = request.args.get("employee_id", type=int)

    if emp_id:
        emp = get_tenant_record(Employee, emp_id, "Employee")
        if not _can_read_company_leave(user):
            if not user.employee or (
                emp.id != user.employee.id and emp.reporting_manager_id != user.employee.id
            ):
                return jsonify({"error": "Forbidden."}), 403
        target_emp = emp
    elif user.employee and not _can_read_company_leave(user):
        target_emp = user.employee
    elif user.employee and not request.args.get("scope") == "all":
        target_emp = user.employee
    else:
        balances = tenant_query(LeaveBalance).filter_by(year=year).all()
        return jsonify({"year": year, "items": [b.to_dict() for b in balances]}), 200

    active_types = tenant_query(LeaveType).filter_by(is_active=True).all()
    items = [get_or_create_leave_balance(user.company_id, target_emp.id, lt, year).to_dict() for lt in active_types]
    db.session.commit()
    return jsonify({"year": year, "employee_id": target_emp.id, "items": items}), 200


@leave_bp.post("/balances/adjust")
@require_roles(*HR_AND_ADMIN)
def adjust_leave_balance():
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id")
    lt_id = data.get("leave_type_id")
    year = int(data.get("year") or company_today(company).year)
    delta = data.get("delta_days")
    reason = clean_optional_str(data.get("reason"), max_len=300) or "Manual HR adjustment"

    if not emp_id or not lt_id or delta is None:
        return jsonify({"error": "employee_id, leave_type_id, and delta_days are required."}), 400

    emp = get_tenant_record(Employee, int(emp_id), "Employee")
    lt = get_tenant_record(LeaveType, int(lt_id), "Leave Type")
    bal = get_or_create_leave_balance(user.company_id, emp.id, lt, year)

    delta_dec = Decimal(str(delta))
    bal.adjusted_days = Decimal(str(bal.adjusted_days or 0)) + delta_dec
    history = list(bal.adjustment_history or [])
    history.append(
        {
            "delta_days": float(delta_dec),
            "reason": reason,
            "adjusted_by": user.full_name,
            "adjusted_at": utcnow().isoformat(),
        }
    )
    bal.adjustment_history = history
    record_audit_log(
        user.company_id,
        user.id,
        "leave_balance_adjusted",
        "leave",
        "leave_balance",
        bal.id,
        new_values={"delta_days": float(delta_dec), "reason": reason},
    )
    db.session.commit()
    return jsonify({"balance": bal.to_dict()}), 200


# --- LEAVE REQUESTS & WORKFLOW ---


@leave_bp.get("/requests")
@require_auth
def list_leave_requests():
    user = get_current_user()
    query = (
        tenant_query(LeaveRequest)
        .options(joinedload(LeaveRequest.employee), joinedload(LeaveRequest.leave_type))
        .join(Employee, LeaveRequest.employee_id == Employee.id)
    )

    scoped_emp_ids: list[int] | None = None
    if not _can_read_company_leave(user):
        if not user.employee:
            return jsonify({**empty_pagination(), "summary": {"pending": 0, "approved": 0, "rejected": 0, "cancelled": 0, "total": 0}}), 200
        if user.has_any_role(ROLE_MANAGER):
            team_ids = [
                e.id for e in Employee.query.filter_by(company_id=user.company_id, reporting_manager_id=user.employee.id).all()
            ]
            scoped_emp_ids = [user.employee.id] + team_ids
        else:
            scoped_emp_ids = [user.employee.id]
        query = query.filter(LeaveRequest.employee_id.in_(scoped_emp_ids))

    status = (request.args.get("status") or "").strip()
    dept_id = request.args.get("department_id", type=int)
    emp_id = request.args.get("employee_id", type=int)
    leave_type_id = request.args.get("leave_type_id", type=int)
    year = request.args.get("year", type=int)
    month = request.args.get("month", type=int)
    is_paid_param = (request.args.get("is_paid") or "").strip().lower()
    search = (request.args.get("search") or "").strip()

    if dept_id:
        query = query.filter(Employee.department_id == dept_id)
    if emp_id:
        query = query.filter(LeaveRequest.employee_id == emp_id)
    if leave_type_id:
        query = query.filter(LeaveRequest.leave_type_id == leave_type_id)
    if is_paid_param in ("true", "false"):
        query = query.join(LeaveType, LeaveRequest.leave_type_id == LeaveType.id).filter(
            LeaveType.is_paid.is_(is_paid_param == "true")
        )
    if year:
        query = query.filter(db.extract("year", LeaveRequest.start_date) == year)
    if month:
        query = query.filter(db.extract("month", LeaveRequest.start_date) == month)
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

    # Compute status summary for the same scope/year/month/department before applying status filter
    emp_q = Employee.query.filter_by(company_id=user.company_id)
    if scoped_emp_ids is not None:
        emp_q = emp_q.filter(Employee.id.in_(scoped_emp_ids))
    if dept_id:
        emp_q = emp_q.filter(Employee.department_id == dept_id)
    if emp_id:
        emp_q = emp_q.filter(Employee.id == emp_id)
    summary_emp_ids = [e.id for e in emp_q.all()]
    summary = get_leave_summary(user.company_id, summary_emp_ids, year=year, month=month)["counts"]

    if status:
        query = query.filter(LeaveRequest.status == status)

    query = query.order_by(LeaveRequest.applied_at.desc())
    result = paginate_query(query)
    result["summary"] = summary
    return jsonify(result), 200


@leave_bp.post("/requests")
@require_auth
def apply_for_leave():
    user = get_current_user()
    if not user.employee:
        return jsonify({"error": "Only employees with a linked profile can apply for leave."}), 400

    try:
        data = validate_payload(LeaveRequestSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    start_d = parse_date(data["start_date"])
    end_d = parse_date(data["end_date"])
    if not start_d or not end_d:
        return jsonify({"error": "Valid start_date and end_date (YYYY-MM-DD) are required."}), 400
    if end_d < start_d:
        return jsonify({"error": "End date cannot be earlier than start date."}), 400

    is_half_day = bool(data.get("is_half_day", False))
    if is_half_day and start_d != end_d:
        return jsonify({"error": "Half-day leave must have the same start and end date."}), 400

    lt = get_tenant_record(LeaveType, int(data["leave_type_id"]), "Leave Type")
    if not lt.is_active:
        return jsonify({"error": "This leave type is currently inactive."}), 400

    policy = LeavePolicy.query.filter_by(company_id=user.company_id, leave_type_id=lt.id, is_active=True).first()
    if is_half_day and policy and not policy.allow_half_day:
        return jsonify({"error": f"Half-day leave is not allowed for {lt.name}."}), 400

    if not validate_no_overlapping_leave(user.company_id, user.employee.id, start_d, end_d):
        return jsonify({"error": "You already have a pending or approved leave overlapping these dates."}), 409

    company = db.session.get(Company, user.company_id)
    total_days = calculate_leave_days(company, start_d, end_d, is_half_day, user.employee.branch_id)
    if total_days <= 0:
        return jsonify({"error": "Selected dates contain zero working days (weekends/holidays only)."}), 400

    if policy and total_days > policy.max_consecutive_days:
        return jsonify({"error": f"Request exceeds maximum consecutive limit of {policy.max_consecutive_days} days."}), 400

    bal = get_or_create_leave_balance(user.company_id, user.employee.id, lt, start_d.year)
    allow_negative = policy.allow_negative_balance if policy else False
    if lt.is_paid and not allow_negative and total_days > bal.remaining_days:
        return jsonify(
            {
                "error": f"Insufficient {lt.name} balance. Requested: {total_days} day(s), Remaining: {bal.remaining_days} day(s)."
            }
        ), 400

    approver_user_id = user.employee.reporting_manager.user_id if user.employee.reporting_manager else None
    reason_text = (data.get("reason") or "").strip()
    req = LeaveRequest(
        company_id=user.company_id,
        employee_id=user.employee.id,
        leave_type_id=lt.id,
        start_date=start_d,
        end_date=end_d,
        total_days=Decimal(str(total_days)),
        is_half_day=is_half_day,
        reason=reason_text,
        status="pending" if lt.requires_approval else "approved",
        current_approver_id=approver_user_id,
    )
    db.session.add(req)
    db.session.flush()

    if lt.requires_approval:
        bal.pending_days = Decimal(str(bal.pending_days or 0)) + Decimal(str(total_days))
        if approver_user_id:
            create_notification(
                user.company_id,
                approver_user_id,
                "New Leave Request",
                f"{user.employee.full_name} requested {total_days} day(s) of {lt.name} ({start_d} to {end_d}).",
                category="leave",
                reference_type="leave_request",
                reference_id=req.id,
            )
    else:
        bal.used_days = Decimal(str(bal.used_days or 0)) + Decimal(str(total_days))

    db.session.commit()
    return jsonify({"leave_request": req.to_dict(), "balance": bal.to_dict()}), 201


@leave_bp.post("/requests/<int:req_id>/action")
@require_auth
def act_on_leave_request(req_id: int):
    user = get_current_user()
    req = get_tenant_record(LeaveRequest, req_id, "Leave Request")
    data = request.get_json(silent=True) or {}
    action = (data.get("action") or "").strip()
    comments = clean_optional_str(data.get("comments"), max_len=300) or ""

    if action not in ("approved", "rejected", "cancelled"):
        return jsonify({"error": "Action must be 'approved', 'rejected', or 'cancelled'."}), 400

    if action == "cancelled":
        is_owner = user.employee and user.employee.id == req.employee_id
        if not is_owner and not user.has_any_role(*HR_AND_ADMIN):
            return jsonify({"error": "Forbidden: only the applicant or HR/Admin can cancel."}), 403
        if req.status not in ("pending", "approved"):
            return jsonify({"error": "Only pending or approved requests can be cancelled."}), 400
    else:
        if not user.has_any_role(*MANAGEMENT_ROLES):
            return jsonify({"error": "Forbidden: insufficient role permissions."}), 403
        if not user.has_any_role(*HR_AND_ADMIN):
            if not user.employee or req.employee.reporting_manager_id != user.employee.id:
                return jsonify({"error": "Forbidden: managers can only approve/reject their direct team."}), 403
        if req.status != "pending":
            return jsonify({"error": f"Cannot {action} a leave request that is already {req.status}."}), 400

    bal = get_or_create_leave_balance(user.company_id, req.employee_id, req.leave_type, req.start_date.year)
    days = Decimal(str(req.total_days))
    prev_status = req.status

    if prev_status == "pending":
        bal.pending_days = max(Decimal("0"), Decimal(str(bal.pending_days or 0)) - days)
        if action == "approved":
            bal.used_days = Decimal(str(bal.used_days or 0)) + days
    elif prev_status == "approved" and action == "cancelled":
        bal.used_days = max(Decimal("0"), Decimal(str(bal.used_days or 0)) - days)

    req.status = action
    db.session.add(
        LeaveApproval(
            company_id=user.company_id,
            leave_request_id=req.id,
            approver_id=user.id,
            action=action,
            comments=comments,
        )
    )

    if req.employee and req.employee.user_id and action in ("approved", "rejected"):
        create_notification(
            user.company_id,
            req.employee.user_id,
            f"Leave Request {action.title()}",
            f"Your {req.leave_type.name} request ({req.start_date} to {req.end_date}) was {action}.",
            category="leave",
            reference_type="leave_request",
            reference_id=req.id,
        )

    record_audit_log(
        user.company_id,
        user.id,
        f"leave_request_{action}",
        "leave",
        "leave_request",
        req.id,
        old_values={"status": prev_status},
        new_values={"status": action, "comments": comments},
    )
    db.session.commit()
    return jsonify({"leave_request": req.to_dict(), "balance": bal.to_dict()}), 200


@leave_bp.get("/calendar")
@require_auth
def leave_calendar():
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    today = company_today(company)
    month = request.args.get("month", type=int) or today.month
    year = request.args.get("year", type=int) or today.year
    dept_id = request.args.get("department_id", type=int)

    query = (
        tenant_query(LeaveRequest)
        .options(joinedload(LeaveRequest.employee), joinedload(LeaveRequest.leave_type))
        .join(Employee, LeaveRequest.employee_id == Employee.id)
        .filter(
            LeaveRequest.status == "approved",
            db.extract("year", LeaveRequest.start_date) == year,
            db.extract("month", LeaveRequest.start_date) == month,
        )
    )
    if dept_id:
        query = query.filter(Employee.department_id == dept_id)
    if not _can_read_company_leave(user):
        if user.has_any_role(ROLE_MANAGER) and user.employee:
            team_ids = [
                e.id for e in Employee.query.filter_by(company_id=user.company_id, reporting_manager_id=user.employee.id).all()
            ]
            query = query.filter(LeaveRequest.employee_id.in_([user.employee.id] + team_ids))
        elif user.employee:
            query = query.filter(LeaveRequest.employee_id == user.employee.id)

    return jsonify({"month": month, "year": year, "items": [r.to_dict() for r in query.all()]}), 200
