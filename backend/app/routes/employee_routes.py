"""Employee management, profile pictures, & secure employee documents routes."""
import base64
import csv
import io
from pathlib import Path
from flask import Blueprint, Response, current_app, jsonify, request, send_file
from marshmallow import ValidationError
from sqlalchemy.orm import joinedload
from app.extensions import db
from app.middleware.auth import (
    ALL_ROLES,
    HR_AND_ADMIN,
    ROLE_COMPANY_ADMIN,
    ROLE_HR_MANAGER,
    ROLE_MANAGER,
    ROLE_PAYROLL_FINANCE,
    get_current_company_id,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.auth import Role, User, UserRole
from app.models.base import utcnow
from app.models.employee import Employee, EmployeeDocument
from app.models.organization import Branch, Department, Designation
from app.schemas import EmployeeCreateSchema, validate_payload
from app.utils.helpers import (
    clean_optional_str,
    clean_required_str,
    empty_pagination,
    escape_like,
    paginate_query,
    parse_date,
    record_audit_log,
    save_uploaded_file,
    validate_optional_phone,
    validate_required_phone,
)

employees_bp = Blueprint("employees", __name__, url_prefix="/api/employees")
ALLOWED_AVATAR_TYPES = {
    "png": ("image/png", b"\x89PNG\r\n\x1a\n"),
    "jpg": ("image/jpeg", b"\xff\xd8\xff"),
    "jpeg": ("image/jpeg", b"\xff\xd8\xff"),
    "webp": ("image/webp", b"RIFF"),
}
MAX_AVATAR_BYTES = 1 * 1024 * 1024  # 1 MB


def _can_view_sensitive(user, employee: Employee) -> bool:
    if user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE):
        return True
    return user.employee is not None and user.employee.id == employee.id


def _can_access_employee(user, employee: Employee) -> bool:
    if user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE):
        return True
    if user.employee is None:
        return False
    if employee.id == user.employee.id:
        return True
    if user.has_any_role(ROLE_MANAGER) and employee.reporting_manager_id == user.employee.id:
        return True
    return False


def _generate_employee_code(company_id: int) -> str:
    count = Employee.query.filter_by(company_id=company_id).count() + 1
    while True:
        code = f"EMP-{count:04d}"
        if not Employee.query.filter_by(company_id=company_id, employee_code=code).first():
            return code
        count += 1


@employees_bp.get("")
@require_auth
def list_employees():
    user = get_current_user()
    query = tenant_query(Employee).options(
        joinedload(Employee.department),
        joinedload(Employee.designation),
        joinedload(Employee.branch),
        joinedload(Employee.reporting_manager),
        joinedload(Employee.user).joinedload(User.user_roles).joinedload(UserRole.role),
    )

    if not user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE):
        if not user.employee:
            return jsonify(empty_pagination()), 200
        if user.has_any_role(ROLE_MANAGER):
            query = query.filter(
                db.or_(Employee.id == user.employee.id, Employee.reporting_manager_id == user.employee.id)
            )
        else:
            query = query.filter(Employee.id == user.employee.id)

    search = (request.args.get("search") or "").strip()
    dept_id = request.args.get("department_id", type=int)
    desig_id = request.args.get("designation_id", type=int)
    branch_id = request.args.get("branch_id", type=int)
    status = (request.args.get("status") or "").strip()
    emp_type = (request.args.get("employment_type") or "").strip()
    sort_by = request.args.get("sort_by", "created_at")
    sort_dir = request.args.get("sort_dir", "desc")

    if search:
        like = f"%{escape_like(search)}%"
        full_name_expr = db.func.concat(Employee.first_name, " ", Employee.last_name)
        query = query.filter(
            db.or_(
                Employee.first_name.ilike(like, escape="\\"),
                Employee.last_name.ilike(like, escape="\\"),
                full_name_expr.ilike(like, escape="\\"),
                Employee.email.ilike(like, escape="\\"),
                Employee.employee_code.ilike(like, escape="\\"),
                Employee.phone.ilike(like, escape="\\"),
            )
        )
    if dept_id:
        query = query.filter(Employee.department_id == dept_id)
    if desig_id:
        query = query.filter(Employee.designation_id == desig_id)
    if branch_id:
        query = query.filter(Employee.branch_id == branch_id)
    if status:
        query = query.filter(Employee.employment_status == status)
    if emp_type:
        query = query.filter(Employee.employment_type == emp_type)

    allowed_sorts = {"created_at", "first_name", "last_name", "employee_code", "joining_date", "employment_status"}
    sort_col = getattr(Employee, sort_by if sort_by in allowed_sorts else "created_at", Employee.created_at)
    query = query.order_by(sort_col.asc() if sort_dir == "asc" else sort_col.desc())

    include_sensitive = user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE)
    return jsonify(paginate_query(query, serializer=lambda e: e.to_dict(include_sensitive=include_sensitive))), 200


@employees_bp.get("/export")
@require_roles(*HR_AND_ADMIN, ROLE_PAYROLL_FINANCE)
def export_employees():
    user = get_current_user()
    employees = (
        tenant_query(Employee)
        .options(joinedload(Employee.department), joinedload(Employee.designation), joinedload(Employee.branch))
        .order_by(Employee.employee_code.asc())
        .all()
    )

    output = io.StringIO()
    writer = csv.writer(output)
    headers = [
        "Employee Code",
        "First Name",
        "Last Name",
        "Email",
        "Phone",
        "Department",
        "Designation",
        "Branch",
        "Joining Date",
        "Employment Type",
        "Status",
    ]
    writer.writerow(headers)
    for emp in employees:
        writer.writerow(
            [
                emp.employee_code,
                emp.first_name,
                emp.last_name,
                emp.email,
                emp.phone or "",
                emp.department.name if emp.department else "",
                emp.designation.title if emp.designation else "",
                emp.branch.name if emp.branch else "",
                emp.joining_date.isoformat() if emp.joining_date else "",
                emp.employment_type,
                emp.employment_status,
            ]
        )

    record_audit_log(user.company_id, user.id, "export_employees_csv", "employees", "employee", None)
    db.session.commit()
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=employees_export.csv"},
    )


@employees_bp.post("")
@require_roles(*HR_AND_ADMIN)
def create_employee():
    try:
        data = validate_payload(EmployeeCreateSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    company_id = get_current_company_id()
    actor = get_current_user()
    email = data["email"].strip().lower()

    if Employee.query.filter_by(company_id=company_id, email=email).first():
        return jsonify({"error": "An employee with this email already exists."}), 409

    joining_date = parse_date(data.get("joining_date"))
    if not joining_date:
        return jsonify({"error": "Valid joining_date (YYYY-MM-DD) is required."}), 400

    if data.get("department_id"):
        get_tenant_record(Department, data["department_id"], "Department")
    if data.get("designation_id"):
        get_tenant_record(Designation, data["designation_id"], "Designation")
    if data.get("branch_id"):
        get_tenant_record(Branch, data["branch_id"], "Branch")
    if data.get("reporting_manager_id"):
        get_tenant_record(Employee, data["reporting_manager_id"], "Reporting Manager")

    emp_code = (data.get("employee_code") or "").strip().upper() or _generate_employee_code(company_id)
    if Employee.query.filter_by(company_id=company_id, employee_code=emp_code).first():
        return jsonify({"error": f"Employee ID '{emp_code}' already exists."}), 409

    user_id = None
    if data.get("create_user_account", True):
        existing_user = User.query.filter_by(company_id=company_id, email=email).first()
        if existing_user:
            if existing_user.employee is not None:
                return jsonify({"error": "A user account with this email is already linked to another employee."}), 409
            user_id = existing_user.id
        else:
            raw_pwd = data.get("password") or "Welcome@123"
            if len(raw_pwd) < 8 or not raw_pwd.strip():
                return jsonify({"error": "Password must be at least 8 non-space characters."}), 400
            new_user = User(
                company_id=company_id,
                email=email,
                full_name=f"{data['first_name'].strip()} {data['last_name'].strip()}",
                is_active=True,
            )
            new_user.set_password(raw_pwd)
            db.session.add(new_user)
            db.session.flush()
            requested_roles = [r for r in (data.get("roles") or ["employee"]) if r in ALL_ROLES] or ["employee"]
            for r_name in requested_roles:
                role = Role.query.filter_by(name=r_name).first()
                if role:
                    db.session.add(UserRole(user_id=new_user.id, role_id=role.id))
            user_id = new_user.id

    emp = Employee(
        company_id=company_id,
        user_id=user_id,
        employee_code=emp_code,
        first_name=data["first_name"].strip(),
        last_name=data["last_name"].strip(),
        email=email,
        phone=clean_optional_str(data.get("phone")),
        personal_email=clean_optional_str(data.get("personal_email")),
        date_of_birth=parse_date(data.get("date_of_birth")),
        gender=clean_optional_str(data.get("gender")),
        marital_status=clean_optional_str(data.get("marital_status")),
        blood_group=clean_optional_str(data.get("blood_group")),
        address=clean_optional_str(data.get("address")),
        city=clean_optional_str(data.get("city")),
        state=clean_optional_str(data.get("state")),
        country=clean_optional_str(data.get("country")),
        emergency_contact_name=clean_optional_str(data.get("emergency_contact_name")),
        emergency_contact_phone=clean_optional_str(data.get("emergency_contact_phone")),
        emergency_contact_relation=clean_optional_str(data.get("emergency_contact_relation")),
        department_id=data.get("department_id"),
        designation_id=data.get("designation_id"),
        branch_id=data.get("branch_id"),
        reporting_manager_id=data.get("reporting_manager_id"),
        joining_date=joining_date,
        confirmation_date=parse_date(data.get("confirmation_date")),
        employment_type=data.get("employment_type", "full_time"),
        employment_status=data.get("employment_status", "active"),
        work_location=clean_optional_str(data.get("work_location")) or "Office",
        bank_name=clean_optional_str(data.get("bank_name")),
        bank_account_number=clean_optional_str(data.get("bank_account_number")),
        bank_ifsc_swift=clean_optional_str(data.get("bank_ifsc_swift")),
        tax_id=clean_optional_str(data.get("tax_id")),
    )
    db.session.add(emp)
    db.session.flush()
    record_audit_log(
        company_id,
        actor.id,
        "create_employee",
        "employees",
        "employee",
        emp.id,
        new_values={"employee_code": emp.employee_code, "email": emp.email},
    )
    db.session.commit()
    return jsonify({"employee": emp.to_dict(include_sensitive=_can_view_sensitive(actor, emp))}), 201


@employees_bp.get("/<int:emp_id>")
@require_auth
def get_employee(emp_id: int):
    user = get_current_user()
    emp = get_tenant_record(Employee, emp_id, "Employee")
    if not _can_access_employee(user, emp):
        return jsonify({"error": "Forbidden: you cannot access this employee profile."}), 403
    return jsonify({"employee": emp.to_dict(include_sensitive=_can_view_sensitive(user, emp))}), 200


@employees_bp.put("/<int:emp_id>")
@require_auth
def update_employee(emp_id: int):
    user = get_current_user()
    emp = get_tenant_record(Employee, emp_id, "Employee")
    data = request.get_json(silent=True) or {}

    is_hr_admin = user.has_any_role(*HR_AND_ADMIN)
    is_self = user.employee is not None and user.employee.id == emp.id

    if not is_hr_admin and not is_self:
        return jsonify({"error": "Forbidden: insufficient permissions to update this employee."}), 403

    old_status = emp.employment_status
    self_editable = [
        "phone",
        "personal_email",
        "address",
        "city",
        "state",
        "country",
        "marital_status",
        "blood_group",
        "emergency_contact_name",
        "emergency_contact_phone",
        "emergency_contact_relation",
    ]
    hr_editable = self_editable + [
        "first_name",
        "last_name",
        "email",
        "date_of_birth",
        "gender",
        "department_id",
        "designation_id",
        "branch_id",
        "reporting_manager_id",
        "joining_date",
        "confirmation_date",
        "exit_date",
        "employment_type",
        "employment_status",
        "work_location",
    ]
    bank_editable = ["bank_name", "bank_account_number", "bank_ifsc_swift", "tax_id"]

    # Reject restricted fields explicitly if self-editor tries to tamper
    if not is_hr_admin:
        restricted_attempted = [
            f for f in ("roles", "employment_status", "employment_type", "department_id", "designation_id", "branch_id", "salary", "basic_salary")
            if f in data
        ]
        if restricted_attempted:
            return jsonify({"error": f"Forbidden: you cannot modify restricted fields ({', '.join(restricted_attempted)})."}), 403

    allowed_fields = hr_editable if is_hr_admin else self_editable
    if user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE) and is_hr_admin:
        allowed_fields = allowed_fields + bank_editable
    elif user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE) and is_self:
        allowed_fields = allowed_fields + bank_editable

    # Validate inputs before applying mutations
    if "first_name" in data and "first_name" in allowed_fields:
        try:
            data["first_name"] = clean_required_str(data["first_name"], "First name", min_len=1, max_len=100)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "last_name" in data and "last_name" in allowed_fields:
        try:
            data["last_name"] = clean_required_str(data["last_name"], "Last name", min_len=1, max_len=100)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "email" in data and "email" in allowed_fields:
        try:
            cleaned_email = clean_required_str(data["email"], "Email", min_len=3, max_len=150).lower()
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
        dup = Employee.query.filter(Employee.company_id == emp.company_id, Employee.email == cleaned_email, Employee.id != emp.id).first()
        if dup:
            return jsonify({"error": "Another employee already uses this email."}), 409
        data["email"] = cleaned_email
    if "phone" in data and "phone" in allowed_fields:
        try:
            data["phone"] = validate_required_phone(data["phone"], "Phone number")
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "emergency_contact_phone" in data and "emergency_contact_phone" in allowed_fields:
        try:
            data["emergency_contact_phone"] = validate_optional_phone(data["emergency_contact_phone"], "Emergency contact phone")
        except ValueError as err:
            return jsonify({"error": str(err)}), 400

    if is_hr_admin:
        if data.get("department_id"):
            get_tenant_record(Department, int(data["department_id"]), "Department")
        if data.get("designation_id"):
            get_tenant_record(Designation, int(data["designation_id"]), "Designation")
        if data.get("branch_id"):
            get_tenant_record(Branch, int(data["branch_id"]), "Branch")
        if data.get("reporting_manager_id"):
            get_tenant_record(Employee, int(data["reporting_manager_id"]), "Reporting Manager")

    date_fields = {"date_of_birth", "joining_date", "confirmation_date", "exit_date"}
    id_fields = {"department_id", "designation_id", "branch_id", "reporting_manager_id"}
    for field in allowed_fields:
        if field in data:
            if field in date_fields:
                val = parse_date(data[field])
            elif field in id_fields:
                val = int(data[field]) if data[field] else None
            elif isinstance(data[field], str):
                val = data[field].strip() or None
            else:
                val = data[field]
            setattr(emp, field, val)

    if is_hr_admin and "employment_status" in data and data["employment_status"] != old_status:
        record_audit_log(
            user.company_id,
            user.id,
            "employee_status_changed",
            "employees",
            "employee",
            emp.id,
            old_values={"employment_status": old_status},
            new_values={"employment_status": emp.employment_status},
        )
        if emp.user and emp.employment_status in ("terminated", "resigned", "inactive"):
            emp.user.is_active = False
            emp.user.token_version = int(emp.user.token_version or 1) + 1
        elif emp.user and emp.employment_status in ("active", "probation"):
            emp.user.is_active = True

    db.session.commit()
    return jsonify({"employee": emp.to_dict(include_sensitive=_can_view_sensitive(user, emp))}), 200


@employees_bp.delete("/<int:emp_id>")
@require_roles(*HR_AND_ADMIN)
def deactivate_employee(emp_id: int):
    user = get_current_user()
    emp = get_tenant_record(Employee, emp_id, "Employee")
    old_status = emp.employment_status
    emp.employment_status = "inactive"
    if emp.user:
        emp.user.is_active = False
        emp.user.token_version = int(emp.user.token_version or 1) + 1
    record_audit_log(
        user.company_id,
        user.id,
        "deactivate_employee",
        "employees",
        "employee",
        emp.id,
        old_values={"employment_status": old_status},
        new_values={"employment_status": "inactive"},
    )
    db.session.commit()
    return jsonify({"message": "Employee deactivated successfully.", "employee": emp.to_dict()}), 200


# --- PROFILE PICTURE (Persisted in MySQL so it survives ephemeral Render redeploys) ---


@employees_bp.post("/<int:emp_id>/avatar")
@require_auth
def upload_employee_avatar(emp_id: int):
    user = get_current_user()
    emp = get_tenant_record(Employee, emp_id, "Employee")
    if not (user.has_any_role(*HR_AND_ADMIN) or (user.employee and user.employee.id == emp.id)):
        return jsonify({"error": "Forbidden: cannot modify another employee's profile photo."}), 403

    if "file" not in request.files:
        return jsonify({"error": "Image file is required."}), 400
    f = request.files["file"]
    if not f or not f.filename or "." not in f.filename:
        return jsonify({"error": "Please select a valid image file (PNG, JPG, JPEG, or WEBP)."}), 400

    ext = f.filename.rsplit(".", 1)[1].lower()
    if ext not in ALLOWED_AVATAR_TYPES:
        return jsonify({"error": "Unsupported image type. Allowed: PNG, JPG, JPEG, WEBP."}), 400

    raw = f.read(MAX_AVATAR_BYTES + 1)
    if not raw:
        return jsonify({"error": "Uploaded image file is empty."}), 400
    if len(raw) > MAX_AVATAR_BYTES:
        return jsonify({"error": "Profile picture exceeds maximum allowed size of 1 MB."}), 400

    mime_type, magic = ALLOWED_AVATAR_TYPES[ext]
    if not raw.startswith(magic):
        return jsonify({"error": "File contents do not match the declared image format."}), 400

    encoded = base64.b64encode(raw).decode("ascii")
    emp.avatar_data = f"data:{mime_type};base64,{encoded}"
    emp.avatar_url = f"/api/employees/{emp.id}/avatar?v={int(utcnow().timestamp())}"
    record_audit_log(user.company_id, user.id, "upload_avatar", "employees", "employee", emp.id)
    db.session.commit()
    return jsonify({"employee": emp.to_dict(include_sensitive=_can_view_sensitive(user, emp))}), 200


@employees_bp.get("/<int:emp_id>/avatar")
@require_auth
def get_employee_avatar(emp_id: int):
    emp = get_tenant_record(Employee, emp_id, "Employee")
    if not emp.avatar_data or not emp.avatar_data.startswith("data:"):
        return jsonify({"error": "Profile picture not found."}), 404
    try:
        header, b64 = emp.avatar_data.split(",", 1)
        mime_type = header.split(";")[0].split(":", 1)[1]
        raw = base64.b64decode(b64)
    except Exception:
        return jsonify({"error": "Stored avatar could not be decoded."}), 404
    return Response(raw, mimetype=mime_type, headers={"Cache-Control": "private, max-age=300"})


@employees_bp.delete("/<int:emp_id>/avatar")
@require_auth
def delete_employee_avatar(emp_id: int):
    user = get_current_user()
    emp = get_tenant_record(Employee, emp_id, "Employee")
    if not (user.has_any_role(*HR_AND_ADMIN) or (user.employee and user.employee.id == emp.id)):
        return jsonify({"error": "Forbidden: cannot remove another employee's profile photo."}), 403
    emp.avatar_data = None
    emp.avatar_url = None
    record_audit_log(user.company_id, user.id, "remove_avatar", "employees", "employee", emp.id)
    db.session.commit()
    return jsonify({"message": "Profile picture removed.", "employee": emp.to_dict(include_sensitive=_can_view_sensitive(user, emp))}), 200


# --- EMPLOYEE DOCUMENTS ---


@employees_bp.get("/<int:emp_id>/documents")
@require_auth
def list_employee_documents(emp_id: int):
    user = get_current_user()
    emp = get_tenant_record(Employee, emp_id, "Employee")
    if not (user.has_any_role(*HR_AND_ADMIN) or (user.employee and user.employee.id == emp.id)):
        return jsonify({"error": "Forbidden: cannot view personal employee documents."}), 403
    docs = EmployeeDocument.query.filter_by(company_id=user.company_id, employee_id=emp.id).order_by(
        EmployeeDocument.created_at.desc()
    )
    return jsonify({"items": [d.to_dict() for d in docs.all()]}), 200


@employees_bp.post("/<int:emp_id>/documents")
@require_auth
def upload_employee_document(emp_id: int):
    user = get_current_user()
    emp = get_tenant_record(Employee, emp_id, "Employee")
    if not (user.has_any_role(*HR_AND_ADMIN) or (user.employee and user.employee.id == emp.id)):
        return jsonify({"error": "Forbidden: cannot upload documents for this employee."}), 403

    if "file" not in request.files:
        return jsonify({"error": "Document file is required."}), 400

    title = (request.form.get("title") or "").strip() or request.files["file"].filename
    doc_type = (request.form.get("document_type") or "other").strip() or "other"
    notes = clean_optional_str(request.form.get("notes"), max_len=300)

    try:
        orig_name, rel_path, mime_type, size = save_uploaded_file(
            request.files["file"], user.company_id, f"employees/{emp.id}"
        )
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    doc = EmployeeDocument(
        company_id=user.company_id,
        employee_id=emp.id,
        title=title,
        document_type=doc_type,
        file_name=orig_name,
        file_path=rel_path,
        mime_type=mime_type,
        file_size=size,
        uploaded_by=user.id,
        notes=notes,
    )
    db.session.add(doc)
    record_audit_log(user.company_id, user.id, "upload_employee_document", "employees", "employee_document", emp.id)
    db.session.commit()
    return jsonify({"document": doc.to_dict()}), 201


@employees_bp.get("/documents/<int:doc_id>/download")
@require_auth
def download_employee_document(doc_id: int):
    user = get_current_user()
    doc = get_tenant_record(EmployeeDocument, doc_id, "Document")
    if not (user.has_any_role(*HR_AND_ADMIN) or (user.employee and user.employee.id == doc.employee_id)):
        return jsonify({"error": "Forbidden: document access denied."}), 403

    upload_root = Path(current_app.config["UPLOAD_FOLDER"]).resolve()
    full_path = (upload_root / doc.file_path).resolve()
    if upload_root not in full_path.parents or not full_path.exists():
        return jsonify({"error": "File not found on server."}), 404
    return send_file(str(full_path), as_attachment=True, download_name=doc.file_name)


@employees_bp.delete("/documents/<int:doc_id>")
@require_roles(*HR_AND_ADMIN)
def delete_employee_document(doc_id: int):
    doc = get_tenant_record(EmployeeDocument, doc_id, "Document")
    db.session.delete(doc)
    db.session.commit()
    return jsonify({"message": "Document deleted."}), 200
