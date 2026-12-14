"""Organization routes: Companies, Departments, Designations, Branches, Holidays, Settings, Audit Logs."""
from flask import Blueprint, jsonify, request
from marshmallow import ValidationError
from app.extensions import db
from app.middleware.auth import (
    ALL_STAFF_ROLES,
    HR_AND_ADMIN,
    ROLE_COMPANY_ADMIN,
    get_current_company_id,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.auth import AuditLog, Company
from app.models.organization import Branch, Department, Designation, Holiday
from app.schemas import BranchSchema, DepartmentSchema, DesignationSchema, validate_payload
from app.utils.helpers import paginate_query, parse_date, record_audit_log

companies_bp = Blueprint("companies", __name__, url_prefix="/api/companies")
departments_bp = Blueprint("departments", __name__, url_prefix="/api/departments")
designations_bp = Blueprint("designations", __name__, url_prefix="/api/designations")
branches_bp = Blueprint("branches", __name__, url_prefix="/api/branches")
settings_bp = Blueprint("settings", __name__, url_prefix="/api/settings")


@companies_bp.get("/current")
@require_auth
def get_current_company():
    company = db.session.get(Company, get_current_company_id())
    return jsonify({"company": company.to_dict()}), 200


@companies_bp.put("/current")
@require_roles(ROLE_COMPANY_ADMIN)
def update_current_company():
    company = db.session.get(Company, get_current_company_id())
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    editable_fields = [
        "name",
        "legal_name",
        "email",
        "phone",
        "website",
        "address",
        "city",
        "state",
        "country",
        "postal_code",
        "logo_url",
        "timezone",
        "currency",
        "work_week_days",
        "work_start_time",
        "work_end_time",
        "late_grace_minutes",
        "early_leave_grace_minutes",
        "overtime_threshold_minutes",
        "leave_year_start_month",
        "settings",
    ]
    for field in editable_fields:
        if field in data:
            setattr(company, field, data[field])

    record_audit_log(company.id, user.id, "update_company_settings", "settings", "company", company.id)
    db.session.commit()
    return jsonify({"company": company.to_dict()}), 200


# --- SETTINGS & HOLIDAYS ---


@settings_bp.get("")
@require_auth
def get_settings():
    company = db.session.get(Company, get_current_company_id())
    holidays = tenant_query(Holiday).order_by(Holiday.holiday_date.asc()).all()
    return jsonify(
        {
            "company": company.to_dict(),
            "holidays": [h.to_dict() for h in holidays],
        }
    ), 200


@settings_bp.put("")
@require_roles(ROLE_COMPANY_ADMIN, *HR_AND_ADMIN)
def update_settings():
    company = db.session.get(Company, get_current_company_id())
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    # HR Manager can update work calendar/attendance rules; Company Admin can update everything
    hr_fields = [
        "work_week_days",
        "work_start_time",
        "work_end_time",
        "late_grace_minutes",
        "early_leave_grace_minutes",
        "overtime_threshold_minutes",
        "leave_year_start_month",
    ]
    admin_fields = [
        "name",
        "legal_name",
        "email",
        "phone",
        "website",
        "address",
        "city",
        "state",
        "country",
        "postal_code",
        "logo_url",
        "timezone",
        "currency",
        "settings",
    ]
    allowed = hr_fields + (admin_fields if user.has_any_role(ROLE_COMPANY_ADMIN) else [])
    for field in allowed:
        if field in data:
            setattr(company, field, data[field])

    record_audit_log(company.id, user.id, "update_settings", "settings", "company", company.id)
    db.session.commit()
    return jsonify({"company": company.to_dict()}), 200


@settings_bp.get("/holidays")
@require_roles(*ALL_STAFF_ROLES)
def list_holidays():
    year = request.args.get("year", type=int)
    query = tenant_query(Holiday).order_by(Holiday.holiday_date.asc())
    if year:
        query = query.filter(db.extract("year", Holiday.holiday_date) == year)
    return jsonify({"items": [h.to_dict() for h in query.all()]}), 200


@settings_bp.post("/holidays")
@require_roles(*HR_AND_ADMIN)
def create_holiday():
    data = request.get_json(silent=True) or {}
    h_date = parse_date(data.get("holiday_date"))
    name = (data.get("name") or "").strip()
    if not name or not h_date:
        return jsonify({"error": "Holiday name and valid holiday_date (YYYY-MM-DD) are required."}), 400

    company_id = get_current_company_id()
    if data.get("branch_id"):
        get_tenant_record(Branch, int(data["branch_id"]), "Branch")

    holiday = Holiday(
        company_id=company_id,
        branch_id=data.get("branch_id"),
        name=name,
        holiday_date=h_date,
        holiday_type=data.get("holiday_type", "public"),
        is_optional=bool(data.get("is_optional", False)),
        description=data.get("description"),
    )
    db.session.add(holiday)
    db.session.commit()
    return jsonify({"holiday": holiday.to_dict()}), 201


@settings_bp.delete("/holidays/<int:holiday_id>")
@require_roles(*HR_AND_ADMIN)
def delete_holiday(holiday_id: int):
    holiday = get_tenant_record(Holiday, holiday_id, "Holiday")
    db.session.delete(holiday)
    db.session.commit()
    return jsonify({"message": "Holiday removed."}), 200


@settings_bp.get("/audit-logs")
@require_roles(ROLE_COMPANY_ADMIN)
def list_audit_logs():
    module = (request.args.get("module") or "").strip()
    query = tenant_query(AuditLog).order_by(AuditLog.created_at.desc())
    if module:
        query = query.filter_by(module=module)
    return jsonify(paginate_query(query, default_per_page=25)), 200


# --- DEPARTMENTS ---


@departments_bp.get("")
@require_auth
def list_departments():
    search = (request.args.get("search") or "").strip()
    query = tenant_query(Department).order_by(Department.name.asc())
    if search:
        query = query.filter(db.or_(Department.name.ilike(f"%{search}%"), Department.code.ilike(f"%{search}%")))
    return jsonify({"items": [d.to_dict() for d in query.all()]}), 200


@departments_bp.post("")
@require_roles(*HR_AND_ADMIN)
def create_department():
    try:
        data = validate_payload(DepartmentSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    company_id = get_current_company_id()
    if Department.query.filter_by(company_id=company_id, code=data["code"].upper()).first():
        return jsonify({"error": "Department code already exists."}), 409

    dept = Department(
        company_id=company_id,
        name=data["name"].strip(),
        code=data["code"].strip().upper(),
        description=data.get("description"),
        head_employee_id=data.get("head_employee_id"),
        is_active=data.get("is_active", True),
    )
    db.session.add(dept)
    db.session.commit()
    return jsonify({"department": dept.to_dict()}), 201


@departments_bp.put("/<int:dept_id>")
@require_roles(*HR_AND_ADMIN)
def update_department(dept_id: int):
    dept = get_tenant_record(Department, dept_id, "Department")
    data = request.get_json(silent=True) or {}
    for field in ("name", "code", "description", "head_employee_id", "is_active"):
        if field in data:
            val = data[field].strip().upper() if field == "code" and isinstance(data[field], str) else data[field]
            setattr(dept, field, val)
    db.session.commit()
    return jsonify({"department": dept.to_dict()}), 200


@departments_bp.delete("/<int:dept_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def delete_department(dept_id: int):
    dept = get_tenant_record(Department, dept_id, "Department")
    dept.is_active = False
    db.session.commit()
    return jsonify({"message": "Department deactivated."}), 200


# --- DESIGNATIONS ---


@designations_bp.get("")
@require_auth
def list_designations():
    dept_id = request.args.get("department_id", type=int)
    query = tenant_query(Designation).order_by(Designation.title.asc())
    if dept_id:
        query = query.filter_by(department_id=dept_id)
    return jsonify({"items": [d.to_dict() for d in query.all()]}), 200


@designations_bp.post("")
@require_roles(*HR_AND_ADMIN)
def create_designation():
    try:
        data = validate_payload(DesignationSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    company_id = get_current_company_id()
    if data.get("department_id"):
        get_tenant_record(Department, data["department_id"], "Department")

    if Designation.query.filter_by(company_id=company_id, code=data["code"].upper()).first():
        return jsonify({"error": "Designation code already exists."}), 409

    desig = Designation(
        company_id=company_id,
        department_id=data.get("department_id"),
        title=data["title"].strip(),
        code=data["code"].strip().upper(),
        level=data.get("level"),
        description=data.get("description"),
        is_active=data.get("is_active", True),
    )
    db.session.add(desig)
    db.session.commit()
    return jsonify({"designation": desig.to_dict()}), 201


@designations_bp.put("/<int:desig_id>")
@require_roles(*HR_AND_ADMIN)
def update_designation(desig_id: int):
    desig = get_tenant_record(Designation, desig_id, "Designation")
    data = request.get_json(silent=True) or {}
    if data.get("department_id"):
        get_tenant_record(Department, int(data["department_id"]), "Department")
    for field in ("department_id", "title", "code", "level", "description", "is_active"):
        if field in data:
            val = data[field].strip().upper() if field == "code" and isinstance(data[field], str) else data[field]
            setattr(desig, field, val)
    db.session.commit()
    return jsonify({"designation": desig.to_dict()}), 200


@designations_bp.delete("/<int:desig_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def delete_designation(desig_id: int):
    desig = get_tenant_record(Designation, desig_id, "Designation")
    desig.is_active = False
    db.session.commit()
    return jsonify({"message": "Designation deactivated."}), 200


# --- BRANCHES ---


@branches_bp.get("")
@require_auth
def list_branches():
    query = tenant_query(Branch).order_by(Branch.is_headquarters.desc(), Branch.name.asc())
    return jsonify({"items": [b.to_dict() for b in query.all()]}), 200


@branches_bp.post("")
@require_roles(ROLE_COMPANY_ADMIN)
def create_branch():
    try:
        data = validate_payload(BranchSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    company_id = get_current_company_id()
    if Branch.query.filter_by(company_id=company_id, code=data["code"].upper()).first():
        return jsonify({"error": "Branch code already exists."}), 409

    branch = Branch(
        company_id=company_id,
        name=data["name"].strip(),
        code=data["code"].strip().upper(),
        address=data.get("address"),
        city=data.get("city"),
        state=data.get("state"),
        country=data.get("country"),
        phone=data.get("phone"),
        is_headquarters=bool(data.get("is_headquarters", False)),
        is_active=bool(data.get("is_active", True)),
    )
    db.session.add(branch)
    db.session.commit()
    return jsonify({"branch": branch.to_dict()}), 201


@branches_bp.put("/<int:branch_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def update_branch(branch_id: int):
    branch = get_tenant_record(Branch, branch_id, "Branch")
    data = request.get_json(silent=True) or {}
    for field in ("name", "code", "address", "city", "state", "country", "phone", "is_headquarters", "is_active"):
        if field in data:
            val = data[field].strip().upper() if field == "code" and isinstance(data[field], str) else data[field]
            setattr(branch, field, val)
    db.session.commit()
    return jsonify({"branch": branch.to_dict()}), 200


@branches_bp.delete("/<int:branch_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def delete_branch(branch_id: int):
    branch = get_tenant_record(Branch, branch_id, "Branch")
    branch.is_active = False
    db.session.commit()
    return jsonify({"message": "Branch deactivated."}), 200
