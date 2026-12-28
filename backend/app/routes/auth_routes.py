"""Authentication, User Management, and Role Management routes."""
from datetime import datetime, timezone, timedelta
import secrets
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_jwt,
    get_jwt_identity,
    jwt_required,
)
from marshmallow import ValidationError
from sqlalchemy.orm import joinedload
from app.extensions import REVOKED_JTIS, db, limiter
from app.middleware.auth import (
    ALL_ROLES,
    ROLE_COMPANY_ADMIN,
    get_current_company_id,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.auth import Company, Permission, RevokedToken, Role, User, UserRole
from app.models.base import utcnow
from app.models.employee import Employee
from app.models.organization import Branch, Department, Designation
from app.schemas import ForgotPasswordSchema, LoginSchema, ResetPasswordSchema, UserCreateSchema, validate_payload
from app.utils.helpers import paginate_query, record_audit_log

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
users_bp = Blueprint("users", __name__, url_prefix="/api/users")
roles_bp = Blueprint("roles", __name__, url_prefix="/api/roles")


def _persist_revoked_jti(jti: str | None, token_type: str, user_id: int | None, exp_ts: int | float | None) -> None:
    if not jti:
        return
    REVOKED_JTIS.add(jti)
    if RevokedToken.query.filter_by(jti=jti).first():
        return
    expires_at = None
    if exp_ts:
        expires_at = datetime.fromtimestamp(float(exp_ts), tz=timezone.utc).replace(tzinfo=None)
    db.session.add(RevokedToken(jti=jti, token_type=token_type, user_id=user_id, expires_at=expires_at))


def _user_claims(user: User) -> dict:
    return {
        "company_id": user.company_id,
        "roles": user.role_names,
        "token_version": int(user.token_version or 1),
    }


@auth_bp.post("/login")
@limiter.limit("20 per minute")
def login():
    try:
        data = validate_payload(LoginSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    email = data["email"].strip().lower()
    password = data["password"]
    company_slug = (data.get("company_slug") or "").strip()

    query = User.query.filter(db.func.lower(User.email) == email)
    if company_slug:
        comp = Company.query.filter_by(slug=company_slug).first()
        if not comp:
            return jsonify({"error": "Invalid company workspace or credentials."}), 401
        query = query.filter_by(company_id=comp.id)

    user = query.first()
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password."}), 401

    if not user.is_active or user.is_locked:
        return jsonify({"error": "Your account is deactivated or locked. Contact your administrator."}), 403

    user.last_login_at = utcnow()
    record_audit_log(user.company_id, user.id, "login", "auth", "user", user.id)
    db.session.commit()

    claims = _user_claims(user)
    access_token = create_access_token(identity=str(user.id), additional_claims=claims)
    refresh_token = create_refresh_token(identity=str(user.id), additional_claims=claims)

    return jsonify(
        {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "user": user.to_dict(),
            "company": user.company.to_dict() if user.company else None,
        }
    ), 200


@auth_bp.post("/refresh")
@jwt_required(refresh=True)
def refresh():
    jwt_payload = get_jwt()
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)
    if not user or not user.is_active or user.is_locked:
        return jsonify({"error": "Account unavailable."}), 401
    if int(jwt_payload.get("token_version", 1)) != int(user.token_version or 1):
        return jsonify({"error": "Session invalidated. Please sign in again."}), 401
    claims = _user_claims(user)
    return jsonify(
        {
            "access_token": create_access_token(identity=str(user.id), additional_claims=claims),
            "user": user.to_dict(),
        }
    ), 200


@auth_bp.post("/logout")
@require_auth
def logout():
    jwt_payload = get_jwt()
    user = get_current_user()
    _persist_revoked_jti(jwt_payload.get("jti"), "access", user.id, jwt_payload.get("exp"))

    body = request.get_json(silent=True) or {}
    raw_refresh = body.get("refresh_token")
    if isinstance(raw_refresh, str) and raw_refresh.strip():
        try:
            decoded = decode_token(raw_refresh.strip(), allow_expired=True)
            if str(decoded.get("sub")) == str(user.id) and decoded.get("type") == "refresh":
                _persist_revoked_jti(decoded.get("jti"), "refresh", user.id, decoded.get("exp"))
        except Exception:
            pass

    record_audit_log(user.company_id, user.id, "logout", "auth", "user", user.id)
    db.session.commit()
    return jsonify({"message": "Logged out successfully."}), 200


@auth_bp.get("/me")
@require_auth
def me():
    user = get_current_user()
    return jsonify(
        {
            "user": user.to_dict(),
            "company": user.company.to_dict() if user.company else None,
            "employee": user.employee.to_dict(include_sensitive=True) if user.employee else None,
        }
    ), 200


@auth_bp.put("/me/preferences")
@require_auth
def update_preferences():
    user = get_current_user()
    payload = request.get_json(silent=True) or {}
    prefs = dict(user.preferences or {})
    prefs.update(payload)
    user.preferences = prefs
    db.session.commit()
    return jsonify({"preferences": user.preferences}), 200


@auth_bp.post("/change-password")
@require_auth
def change_password():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    current_password = data.get("current_password", "")
    new_password = data.get("new_password", "")
    if not user.check_password(current_password):
        return jsonify({"error": "Current password is incorrect."}), 400
    if len(new_password) < 8 or not new_password.strip():
        return jsonify({"error": "New password must be at least 8 non-space characters."}), 400
    user.set_password(new_password)
    user.token_version = int(user.token_version or 1) + 1
    record_audit_log(user.company_id, user.id, "change_password", "auth", "user", user.id)
    db.session.commit()
    return jsonify({"message": "Password changed successfully."}), 200


@auth_bp.post("/forgot-password")
@limiter.limit("10 per minute")
def forgot_password():
    try:
        data = validate_payload(ForgotPasswordSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    email = data["email"].strip().lower()
    user = User.query.filter(db.func.lower(User.email) == email).first()
    response = {
        "message": "If an account exists for that email, password reset instructions have been issued."
    }
    if user and user.is_active and not user.is_locked:
        token = secrets.token_urlsafe(32)
        user.reset_token = token
        user.reset_token_expires_at = utcnow() + timedelta(hours=1)
        record_audit_log(user.company_id, user.id, "forgot_password_requested", "auth", "user", user.id)
        db.session.commit()
        if current_app.config.get("DEBUG") or current_app.config.get("TESTING"):
            response["dev_reset_token"] = token
    return jsonify(response), 200


@auth_bp.post("/reset-password")
@limiter.limit("10 per minute")
def reset_password():
    try:
        data = validate_payload(ResetPasswordSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    token = (data["token"] or "").strip()
    user = User.query.filter_by(reset_token=token).first()
    if not user or not user.is_active or user.is_locked or not user.reset_token_expires_at or user.reset_token_expires_at < utcnow():
        return jsonify({"error": "Reset token is invalid or has expired."}), 400

    user.set_password(data["new_password"])
    user.reset_token = None
    user.reset_token_expires_at = None
    user.token_version = int(user.token_version or 1) + 1
    record_audit_log(user.company_id, user.id, "reset_password", "auth", "user", user.id)
    db.session.commit()
    return jsonify({"message": "Password has been reset successfully. You can now sign in."}), 200


# --- USER MANAGEMENT (Admin Console) ---


@users_bp.get("")
@require_roles(ROLE_COMPANY_ADMIN)
def list_users():
    search = (request.args.get("search") or "").strip()
    role_filter = (request.args.get("role") or "").strip()
    status_filter = (request.args.get("status") or "").strip().lower()
    dept_id = request.args.get("department_id", type=int)

    query = (
        tenant_query(User)
        .options(
            joinedload(User.employee).joinedload(Employee.department),
            joinedload(User.employee).joinedload(Employee.designation),
            joinedload(User.employee).joinedload(Employee.branch),
        )
        .order_by(User.created_at.desc())
    )
    if search:
        escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        like = f"%{escaped}%"
        query = query.outerjoin(Employee, User.id == Employee.user_id).filter(
            db.or_(
                User.full_name.ilike(like, escape="\\"),
                User.email.ilike(like, escape="\\"),
                Employee.employee_code.ilike(like, escape="\\"),
            )
        )
    elif dept_id:
        query = query.join(Employee, User.id == Employee.user_id)

    if dept_id:
        query = query.filter(Employee.department_id == dept_id)

    if role_filter:
        query = query.join(UserRole, User.id == UserRole.user_id).join(Role, UserRole.role_id == Role.id).filter(Role.name == role_filter)

    if status_filter == "active":
        query = query.filter(User.is_active.is_(True), User.is_locked.is_(False))
    elif status_filter == "inactive":
        query = query.filter(User.is_active.is_(False))
    elif status_filter == "locked":
        query = query.filter(User.is_locked.is_(True))

    return jsonify(paginate_query(query)), 200


@users_bp.post("")
@require_roles(ROLE_COMPANY_ADMIN)
def create_user():
    payload = request.get_json(silent=True) or {}
    emp_id = payload.get("employee_id")
    schema_data = {k: v for k, v in payload.items() if k not in ("employee_id", "department_id", "designation_id", "branch_id")}
    try:
        data = validate_payload(UserCreateSchema, schema_data)
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    company_id = get_current_company_id()
    actor = get_current_user()
    email = data["email"].strip().lower()
    full_name = data["full_name"].strip()
    if len(full_name) < 2:
        return jsonify({"error": "Full name cannot be empty or whitespace only."}), 400

    if User.query.filter_by(company_id=company_id, email=email).first():
        return jsonify({"error": "A user with this email already exists in your company."}), 409

    linked_emp = None
    if emp_id is not None:
        linked_emp = get_tenant_record(Employee, int(emp_id), "Employee")
        if linked_emp.user_id is not None:
            return jsonify({"error": "This employee already has a linked user account."}), 409

    user = User(
        company_id=company_id,
        email=email,
        full_name=full_name,
        is_active=data.get("is_active", True),
    )
    user.set_password(data["password"])
    db.session.add(user)
    db.session.flush()

    requested_roles = [r for r in data.get("roles", ["employee"]) if r in ALL_ROLES] or ["employee"]
    for r_name in requested_roles:
        role = Role.query.filter_by(name=r_name).first()
        if role:
            db.session.add(UserRole(user_id=user.id, role_id=role.id))

    if linked_emp:
        linked_emp.user_id = user.id
        if payload.get("department_id") is not None:
            dept = get_tenant_record(Department, int(payload["department_id"]), "Department")
            linked_emp.department_id = dept.id
        if payload.get("designation_id") is not None:
            desig = get_tenant_record(Designation, int(payload["designation_id"]), "Designation")
            linked_emp.designation_id = desig.id
        if payload.get("branch_id") is not None:
            br = get_tenant_record(Branch, int(payload["branch_id"]), "Branch")
            linked_emp.branch_id = br.id

    record_audit_log(
        company_id,
        actor.id,
        "create_user",
        "users",
        "user",
        user.id,
        new_values={"email": email, "roles": requested_roles, "employee_id": linked_emp.id if linked_emp else None},
    )
    db.session.commit()
    return jsonify({"user": user.to_dict()}), 201


@users_bp.put("/<int:user_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def update_user(user_id: int):
    target = get_tenant_record(User, user_id, "User")
    actor = get_current_user()
    data = request.get_json(silent=True) or {}

    old_snapshot = {
        "full_name": target.full_name,
        "is_active": target.is_active,
        "is_locked": target.is_locked,
        "roles": target.role_names,
        "department_id": target.employee.department_id if target.employee else None,
        "designation_id": target.employee.designation_id if target.employee else None,
    }

    if "full_name" in data:
        cleaned_name = str(data.get("full_name") or "").strip()
        if len(cleaned_name) < 2:
            return jsonify({"error": "Full name must be at least 2 non-space characters."}), 400
        target.full_name = cleaned_name

    invalidate_tokens = False
    if "is_active" in data:
        new_active = bool(data["is_active"])
        if target.id == actor.id and not new_active:
            return jsonify({"error": "You cannot deactivate your own administrator account."}), 400
        if target.is_active != new_active and not new_active:
            invalidate_tokens = True
        target.is_active = new_active

    if "is_locked" in data:
        new_locked = bool(data["is_locked"])
        if target.id == actor.id and new_locked:
            return jsonify({"error": "You cannot lock your own administrator account."}), 400
        if new_locked:
            invalidate_tokens = True
        target.is_locked = new_locked

    if "password" in data and data["password"] is not None and str(data["password"]) != "":
        pw = str(data["password"])
        if len(pw) < 8 or not pw.strip():
            return jsonify({"error": "Password must be at least 8 non-space characters."}), 400
        target.set_password(pw)
        invalidate_tokens = True

    if "roles" in data and isinstance(data["roles"], list):
        valid_roles = [r for r in data["roles"] if r in ALL_ROLES]
        if not valid_roles:
            return jsonify({"error": "At least one valid role is required."}), 400
        UserRole.query.filter_by(user_id=target.id).delete()
        for r_name in valid_roles:
            role = Role.query.filter_by(name=r_name).first()
            if role:
                db.session.add(UserRole(user_id=target.id, role_id=role.id))

    if target.employee:
        if "department_id" in data:
            dept_val = data["department_id"]
            if dept_val in ("", None):
                target.employee.department_id = None
            else:
                dept = get_tenant_record(Department, int(dept_val), "Department")
                target.employee.department_id = dept.id
        if "designation_id" in data:
            desig_val = data["designation_id"]
            if desig_val in ("", None):
                target.employee.designation_id = None
            else:
                desig = get_tenant_record(Designation, int(desig_val), "Designation")
                target.employee.designation_id = desig.id
        if "branch_id" in data:
            branch_val = data["branch_id"]
            if branch_val in ("", None):
                target.employee.branch_id = None
            else:
                br = get_tenant_record(Branch, int(branch_val), "Branch")
                target.employee.branch_id = br.id

    if invalidate_tokens:
        target.token_version = int(target.token_version or 1) + 1

    db.session.flush()
    record_audit_log(
        actor.company_id,
        actor.id,
        "update_user_permissions",
        "users",
        "user",
        target.id,
        old_values=old_snapshot,
        new_values={
            "full_name": target.full_name,
            "is_active": target.is_active,
            "is_locked": target.is_locked,
            "roles": target.role_names,
            "department_id": target.employee.department_id if target.employee else None,
            "designation_id": target.employee.designation_id if target.employee else None,
        },
    )
    db.session.commit()
    return jsonify({"user": target.to_dict()}), 200


# --- ROLES & PERMISSIONS ---


@roles_bp.get("")
@require_roles(ROLE_COMPANY_ADMIN)
def list_roles():
    roles = Role.query.order_by(Role.id.asc()).all()
    perms = Permission.query.order_by(Permission.module.asc(), Permission.code.asc()).all()
    return jsonify(
        {
            "roles": [r.to_dict() for r in roles],
            "permissions": [p.to_dict() for p in perms],
        }
    ), 200
