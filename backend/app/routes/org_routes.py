"""Organization routes: Companies, Departments, Designations, Branches, Holidays, Settings, Audit Logs."""
from flask import Blueprint, jsonify, request
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError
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
from app.utils.helpers import (
    clean_optional_str,
    clean_required_str,
    escape_like,
    paginate_query,
    parse_date,
    record_audit_log,
    validate_optional_phone,
)

companies_bp = Blueprint("companies", __name__, url_prefix="/api/companies")
departments_bp = Blueprint("departments", __name__, url_prefix="/api/departments")
designations_bp = Blueprint("designations", __name__, url_prefix="/api/designations")
branches_bp = Blueprint("branches", __name__, url_prefix="/api/branches")
settings_bp = Blueprint("settings", __name__, url_prefix="/api/settings")


def _clean_company_payload(company: Company, data: dict, allowed: list[str]) -> tuple[bool, str | None]:
    for field in allowed:
        if field not in data:
            continue
        val = data[field]
        if field == "name":
            try:
                val = clean_required_str(val, "Company name", min_len=2, max_len=150)
            except ValueError as err:
                return False, str(err)
        elif field == "phone":
            try:
                val = validate_optional_phone(val, "Company phone")
            except ValueError as err:
                return False, str(err)
        elif isinstance(val, str) and field not in ("work_start_time", "work_end_time", "timezone", "currency"):
            val = val.strip() or None
        elif isinstance(val, str):
            val = val.strip()
        setattr(company, field, val)
    return True, None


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
    ok, err_msg = _clean_company_payload(company, data, editable_fields)
    if not ok:
        return jsonify({"error": err_msg}), 400

    record_audit_log(company.id, user.id, "update_company_settings", "settings", "company", company.id)
    db.session.commit()
    return jsonify({"company": company.to_dict()}), 200


# --- SETTINGS & HOLIDAYS ---


@settings_bp.get("")
@require_auth
def get_settings():
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    q = tenant_query(Holiday).order_by(Holiday.holiday_date.asc())
    if user.employee and user.employee.branch_id and not user.has_any_role(*HR_AND_ADMIN):
        q = q.filter(db.or_(Holiday.branch_id.is_(None), Holiday.branch_id == user.employee.branch_id))
    holidays = q.all()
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
    ok, err_msg = _clean_company_payload(company, data, allowed)
    if not ok:
        return jsonify({"error": err_msg}), 400

    record_audit_log(company.id, user.id, "update_settings", "settings", "company", company.id)
    db.session.commit()
    return jsonify({"company": company.to_dict()}), 200


@settings_bp.get("/holidays")
@require_roles(*ALL_STAFF_ROLES)
def list_holidays():
    user = get_current_user()
    year = request.args.get("year", type=int)
    branch_id = request.args.get("branch_id", type=int)
    query = tenant_query(Holiday).order_by(Holiday.holiday_date.asc())
    if year:
        query = query.filter(db.extract("year", Holiday.holiday_date) == year)
    if branch_id:
        query = query.filter(db.or_(Holiday.branch_id.is_(None), Holiday.branch_id == branch_id))
    elif user.employee and user.employee.branch_id and not user.has_any_role(*HR_AND_ADMIN):
        query = query.filter(db.or_(Holiday.branch_id.is_(None), Holiday.branch_id == user.employee.branch_id))
    return jsonify(paginate_query(query, default_per_page=100)), 200


@settings_bp.post("/holidays")
@require_roles(*HR_AND_ADMIN)
def create_holiday():
    data = request.get_json(silent=True) or {}
    h_date = parse_date(data.get("holiday_date"))
    try:
        name = clean_required_str(data.get("name"), "Holiday name", min_len=2, max_len=150)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    if not h_date:
        return jsonify({"error": "Valid holiday_date (YYYY-MM-DD) is required."}), 400

    company_id = get_current_company_id()
    user = get_current_user()
    branch_id = data.get("branch_id")
    if branch_id:
        get_tenant_record(Branch, int(branch_id), "Branch")
    else:
        branch_id = None

    if Holiday.query.filter_by(company_id=company_id, holiday_date=h_date, name=name).first():
        return jsonify({"error": f"Holiday '{name}' on {h_date.isoformat()} already exists."}), 409

    holiday = Holiday(
        company_id=company_id,
        branch_id=branch_id,
        name=name,
        holiday_date=h_date,
        holiday_type=(data.get("holiday_type") or "public").strip() or "public",
        is_optional=bool(data.get("is_optional", False)),
        description=clean_optional_str(data.get("description"), max_len=300),
    )
    db.session.add(holiday)
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": f"Holiday '{name}' on {h_date.isoformat()} already exists."}), 409

    record_audit_log(company_id, user.id, "create_holiday", "settings", "holiday", holiday.id, new_values={"name": name, "date": h_date.isoformat()})
    db.session.commit()
    return jsonify({"holiday": holiday.to_dict()}), 201


@settings_bp.put("/holidays/<int:holiday_id>")
@require_roles(*HR_AND_ADMIN)
def update_holiday(holiday_id: int):
    holiday = get_tenant_record(Holiday, holiday_id, "Holiday")
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    if "name" in data:
        try:
            holiday.name = clean_required_str(data["name"], "Holiday name", min_len=2, max_len=150)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "holiday_date" in data:
        h_date = parse_date(data["holiday_date"])
        if not h_date:
            return jsonify({"error": "Valid holiday_date (YYYY-MM-DD) is required."}), 400
        holiday.holiday_date = h_date
    if "branch_id" in data:
        if data["branch_id"]:
            get_tenant_record(Branch, int(data["branch_id"]), "Branch")
            holiday.branch_id = int(data["branch_id"])
        else:
            holiday.branch_id = None
    if "holiday_type" in data:
        holiday.holiday_type = (data["holiday_type"] or "public").strip() or "public"
    if "is_optional" in data:
        holiday.is_optional = bool(data["is_optional"])
    if "description" in data:
        holiday.description = clean_optional_str(data["description"], max_len=300)

    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Another holiday with the same name and date already exists."}), 409

    record_audit_log(user.company_id, user.id, "update_holiday", "settings", "holiday", holiday.id)
    db.session.commit()
    return jsonify({"holiday": holiday.to_dict()}), 200


@settings_bp.delete("/holidays/<int:holiday_id>")
@require_roles(*HR_AND_ADMIN)
def delete_holiday(holiday_id: int):
    holiday = get_tenant_record(Holiday, holiday_id, "Holiday")
    user = get_current_user()
    record_audit_log(user.company_id, user.id, "delete_holiday", "settings", "holiday", holiday.id)
    db.session.delete(holiday)
    db.session.commit()
    return jsonify({"message": "Holiday removed."}), 200


@settings_bp.get("/audit-logs")
@require_roles(ROLE_COMPANY_ADMIN)
def list_audit_logs():
    module = (request.args.get("module") or "").strip()
    search = (request.args.get("search") or "").strip()
    query = tenant_query(AuditLog).order_by(AuditLog.created_at.desc())
    if module:
        query = query.filter_by(module=module)
    if search:
        like = f"%{escape_like(search)}%"
        query = query.filter(db.or_(AuditLog.action.ilike(like, escape="\\"), AuditLog.module.ilike(like, escape="\\")))
    return jsonify(paginate_query(query, default_per_page=25)), 200


# --- DEPARTMENTS ---


@departments_bp.get("")
@require_auth
def list_departments():
    search = (request.args.get("search") or "").strip()
    query = tenant_query(Department).order_by(Department.name.asc())
    if search:
        like = f"%{escape_like(search)}%"
        query = query.filter(
            db.or_(
                Department.name.ilike(like, escape="\\"),
                Department.code.ilike(like, escape="\\"),
            )
        )
    return jsonify(paginate_query(query, default_per_page=50)), 200


@departments_bp.post("")
@require_roles(*HR_AND_ADMIN)
def create_department():
    try:
        data = validate_payload(DepartmentSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    company_id = get_current_company_id()
    code = data["code"].strip().upper()
    if Department.query.filter_by(company_id=company_id, code=code).first():
        return jsonify({"error": "Department code already exists."}), 409

    dept = Department(
        company_id=company_id,
        name=data["name"].strip(),
        code=code,
        description=clean_optional_str(data.get("description"), max_len=300),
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

    if "name" in data:
        try:
            dept.name = clean_required_str(data["name"], "Department name", min_len=2, max_len=120)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "code" in data:
        try:
            code = clean_required_str(data["code"], "Department code", min_len=2, max_len=32).upper()
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
        dup = Department.query.filter(Department.company_id == dept.company_id, Department.code == code, Department.id != dept.id).first()
        if dup:
            return jsonify({"error": "Department code already exists."}), 409
        dept.code = code
    if "description" in data:
        dept.description = clean_optional_str(data["description"], max_len=300)
    if "head_employee_id" in data:
        dept.head_employee_id = data["head_employee_id"] or None
    if "is_active" in data:
        dept.is_active = bool(data["is_active"])

    db.session.commit()
    return jsonify({"department": dept.to_dict()}), 200


@departments_bp.delete("/<int:dept_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def delete_department(dept_id: int):
    dept = get_tenant_record(Department, dept_id, "Department")
    dept.is_active = False
    db.session.commit()
    return jsonify({"message": "Department deactivated.", "department": dept.to_dict()}), 200


# --- DESIGNATIONS ---


@designations_bp.get("")
@require_auth
def list_designations():
    dept_id = request.args.get("department_id", type=int)
    search = (request.args.get("search") or "").strip()
    query = tenant_query(Designation).order_by(Designation.title.asc())
    if dept_id:
        query = query.filter_by(department_id=dept_id)
    if search:
        like = f"%{escape_like(search)}%"
        query = query.filter(
            db.or_(
                Designation.title.ilike(like, escape="\\"),
                Designation.code.ilike(like, escape="\\"),
            )
        )
    return jsonify(paginate_query(query, default_per_page=50)), 200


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

    code = data["code"].strip().upper()
    if Designation.query.filter_by(company_id=company_id, code=code).first():
        return jsonify({"error": "Designation code already exists."}), 409

    desig = Designation(
        company_id=company_id,
        department_id=data.get("department_id"),
        title=data["title"].strip(),
        code=code,
        level=clean_optional_str(data.get("level"), max_len=40),
        description=clean_optional_str(data.get("description"), max_len=300),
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
    if "department_id" in data:
        if data["department_id"]:
            get_tenant_record(Department, int(data["department_id"]), "Department")
            desig.department_id = int(data["department_id"])
        else:
            desig.department_id = None
    if "title" in data:
        try:
            desig.title = clean_required_str(data["title"], "Designation title", min_len=2, max_len=120)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "code" in data:
        try:
            code = clean_required_str(data["code"], "Designation code", min_len=2, max_len=32).upper()
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
        dup = Designation.query.filter(Designation.company_id == desig.company_id, Designation.code == code, Designation.id != desig.id).first()
        if dup:
            return jsonify({"error": "Designation code already exists."}), 409
        desig.code = code
    if "level" in data:
        desig.level = clean_optional_str(data["level"], max_len=40)
    if "description" in data:
        desig.description = clean_optional_str(data["description"], max_len=300)
    if "is_active" in data:
        desig.is_active = bool(data["is_active"])
    db.session.commit()
    return jsonify({"designation": desig.to_dict()}), 200


@designations_bp.delete("/<int:desig_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def delete_designation(desig_id: int):
    desig = get_tenant_record(Designation, desig_id, "Designation")
    desig.is_active = False
    db.session.commit()
    return jsonify({"message": "Designation deactivated.", "designation": desig.to_dict()}), 200


# --- BRANCHES ---


@branches_bp.get("")
@require_auth
def list_branches():
    search = (request.args.get("search") or "").strip()
    query = tenant_query(Branch).order_by(Branch.is_headquarters.desc(), Branch.name.asc())
    if search:
        like = f"%{escape_like(search)}%"
        query = query.filter(
            db.or_(
                Branch.name.ilike(like, escape="\\"),
                Branch.code.ilike(like, escape="\\"),
                Branch.city.ilike(like, escape="\\"),
            )
        )
    return jsonify(paginate_query(query, default_per_page=50)), 200


@branches_bp.post("")
@require_roles(ROLE_COMPANY_ADMIN)
def create_branch():
    try:
        data = validate_payload(BranchSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    company_id = get_current_company_id()
    code = data["code"].strip().upper()
    if Branch.query.filter_by(company_id=company_id, code=code).first():
        return jsonify({"error": "Branch code already exists."}), 409

    branch = Branch(
        company_id=company_id,
        name=data["name"].strip(),
        code=code,
        address=clean_optional_str(data.get("address"), max_len=255),
        city=clean_optional_str(data.get("city"), max_len=100),
        state=clean_optional_str(data.get("state"), max_len=100),
        country=clean_optional_str(data.get("country"), max_len=100),
        phone=clean_optional_str(data.get("phone"), max_len=20),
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
    if "name" in data:
        try:
            branch.name = clean_required_str(data["name"], "Branch name", min_len=2, max_len=120)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "code" in data:
        try:
            code = clean_required_str(data["code"], "Branch code", min_len=2, max_len=32).upper()
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
        dup = Branch.query.filter(Branch.company_id == branch.company_id, Branch.code == code, Branch.id != branch.id).first()
        if dup:
            return jsonify({"error": "Branch code already exists."}), 409
        branch.code = code
    if "phone" in data:
        try:
            branch.phone = validate_optional_phone(data["phone"], "Branch phone")
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    for field in ("address", "city", "state", "country"):
        if field in data:
            setattr(branch, field, clean_optional_str(data[field], max_len=255))
    if "is_headquarters" in data:
        branch.is_headquarters = bool(data["is_headquarters"])
    if "is_active" in data:
        branch.is_active = bool(data["is_active"])
    db.session.commit()
    return jsonify({"branch": branch.to_dict()}), 200


@branches_bp.delete("/<int:branch_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def delete_branch(branch_id: int):
    branch = get_tenant_record(Branch, branch_id, "Branch")
    branch.is_active = False
    db.session.commit()
    return jsonify({"message": "Branch deactivated.", "branch": branch.to_dict()}), 200
