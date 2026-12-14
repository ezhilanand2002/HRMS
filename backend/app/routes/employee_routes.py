"""Employee management & secure employee documents routes."""
import csv
import io
from pathlib import Path
from flask import Blueprint, Response, current_app, jsonify, request, send_file
from marshmallow import ValidationError
from app.extensions import db
from app.middleware.auth import (
    ALL_ROLES,
    HR_AND_ADMIN,
    MANAGEMENT_ROLES,
    PAYROLL_ROLES,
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
from app.models.employee import Employee, EmployeeDocument
from app.models.organization import Branch, Department, Designation
from app.schemas import EmployeeCreateSchema, validate_payload
from app.utils.helpers import paginate_query, parse_date, record_audit_log, save_uploaded_file

employees_bp = Blueprint("employees", __name__, url_prefix="/api/employees")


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
    query = tenant_query(Employee)

    # Role scoping: Employee sees only self; Manager sees self + direct reports (unless also Admin/HR/Payroll)
    if not user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE):
        if not user.employee:
            return jsonify({"items": [], "pagination": {"page": 1, "per_page": 20, "total": 0, "pages": 0}}), 200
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
        like = f"%{search}%"
        query = query.filter(
            db.or_(
                Employee.first_name.ilike(like),
                Employee.last_name.ilike(like),
                Employee.email.ilike(like),
                Employee.employee_code.ilike(like),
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

    sort_col = getattr(Employee, sort_by, Employee.created_at)
    query = query.order_by(sort_col.asc() if sort_dir == "asc" else sort_col.desc())

    include_sensitive = user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE)
    return jsonify(paginate_query(query, serializer=lambda e: e.to_dict(include_sensitive=include_sensitive))), 200


@employees_bp.get("/export")
@require_roles(*HR_AND_ADMIN, ROLE_PAYROLL_FINANCE)
def export_employees():
    user = get_current_user()
    employees = tenant_query(Employee).order_by(Employee.employee_code.asc()).all()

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
            user_id = existing_user.id
        else:
            raw_pwd = data.get("password") or "Welcome@123"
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
        phone=data.get("phone"),
        personal_email=data.get("personal_email"),
        date_of_birth=parse_date(data.get("date_of_birth")),
        gender=data.get("gender"),
        marital_status=data.get("marital_status"),
        blood_group=data.get("blood_group"),
        address=data.get("address"),
        city=data.get("city"),
        state=data.get("state"),
        country=data.get("country"),
        emergency_contact_name=data.get("emergency_contact_name"),
        emergency_contact_phone=data.get("emergency_contact_phone"),
        emergency_contact_relation=data.get("emergency_contact_relation"),
        department_id=data.get("department_id"),
        designation_id=data.get("designation_id"),
        branch_id=data.get("branch_id"),
        reporting_manager_id=data.get("reporting_manager_id"),
        joining_date=joining_date,
        confirmation_date=parse_date(data.get("confirmation_date")),
        employment_type=data.get("employment_type", "full_time"),
        employment_status=data.get("employment_status", "active"),
        work_location=data.get("work_location", "Office"),
        bank_name=data.get("bank_name"),
        bank_account_number=data.get("bank_account_number"),
        bank_ifsc_swift=data.get("bank_ifsc_swift"),
        tax_id=data.get("tax_id"),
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

    allowed_fields = hr_editable if is_hr_admin else self_editable
    if user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE):
        allowed_fields = allowed_fields + bank_editable

    date_fields = {"date_of_birth", "joining_date", "confirmation_date", "exit_date"}
    for field in allowed_fields:
        if field in data:
            val = parse_date(data[field]) if field in date_fields else data[field]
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
    doc_type = (request.form.get("document_type") or "other").strip()
    notes = request.form.get("notes")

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
