"""Authentication, User Management, and Role Management routes."""
import secrets
from datetime import timedelta
from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, create_refresh_token, get_jwt, get_jwt_identity, jwt_required
from marshmallow import ValidationError
from app.extensions import REVOKED_JTIS, db, limiter
from app.middleware.auth import (
    ALL_ROLES,
    HR_AND_ADMIN,
    ROLE_COMPANY_ADMIN,
    get_current_company_id,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.auth import AuditLog, Company, Permission, Role, User, UserRole
from app.models.base import utcnow
from app.schemas import ForgotPasswordSchema, LoginSchema, ResetPasswordSchema, UserCreateSchema, validate_payload
from app.utils.helpers import paginate_query, record_audit_log

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
users_bp = Blueprint("users", __name__, url_prefix="/api/users")
roles_bp = Blueprint("roles", __name__, url_prefix="/api/roles")


@auth_bp.post("/login")
@limiter.limit("20 per minute")
def login():
    try:
        data = validate_payload(LoginSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    email = data["email"].strip().lower()
    password = data["password"]

    # Optional company_slug if multi-company same email exists; otherwise resolve unique email
    company_slug = (request.get_json(silent=True) or {}).get("company_slug")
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

    claims = {
        "company_id": user.company_id,
        "roles": user.role_names,
    }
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
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)
    if not user or not user.is_active or user.is_locked:
        return jsonify({"error": "Account unavailable."}), 401
    claims = {"company_id": user.company_id, "roles": user.role_names}
    return jsonify({"access_token": create_access_token(identity=str(user.id), additional_claims=claims)}), 200


@auth_bp.post("/logout")
@require_auth
def logout():
    jti = get_jwt().get("jti")
    if jti:
        REVOKED_JTIS.add(jti)
    user = get_current_user()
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
    if len(new_password) < 8:
        return jsonify({"error": "New password must be at least 8 characters."}), 400
    user.set_password(new_password)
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
    if user and user.is_active:
        token = secrets.token_urlsafe(32)
        user.reset_token = token
        user.reset_token_expires_at = utcnow() + timedelta(hours=1)
        record_audit_log(user.company_id, user.id, "forgot_password_requested", "auth", "user", user.id)
        db.session.commit()
        # In local development/demo mode, return reset_token hint so workflow can be tested end-to-end
        response["dev_reset_token"] = token
    return jsonify(response), 200


@auth_bp.post("/reset-password")
@limiter.limit("10 per minute")
def reset_password():
    try:
        data = validate_payload(ResetPasswordSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    user = User.query.filter_by(reset_token=data["token"]).first()
    if not user or not user.reset_token_expires_at or user.reset_token_expires_at < utcnow():
        return jsonify({"error": "Reset token is invalid or has expired."}), 400

    user.set_password(data["new_password"])
    user.reset_token = None
    user.reset_token_expires_at = None
    record_audit_log(user.company_id, user.id, "reset_password", "auth", "user", user.id)
    db.session.commit()
    return jsonify({"message": "Password has been reset successfully. You can now sign in."}), 200


# --- USER MANAGEMENT ---


@users_bp.get("")
@require_roles(ROLE_COMPANY_ADMIN, *HR_AND_ADMIN)
def list_users():
    search = (request.args.get("search") or "").strip()
    role_filter = (request.args.get("role") or "").strip()
    query = tenant_query(User).order_by(User.created_at.desc())
    if search:
        like = f"%{search}%"
        query = query.filter(db.or_(User.full_name.ilike(like), User.email.ilike(like)))
    if role_filter:
        query = query.join(UserRole).join(Role).filter(Role.name == role_filter)
    return jsonify(paginate_query(query)), 200


@users_bp.post("")
@require_roles(ROLE_COMPANY_ADMIN)
def create_user():
    try:
        data = validate_payload(UserCreateSchema, request.get_json(silent=True))
    except ValidationError as err:
        return jsonify({"error": "Validation failed.", "details": err.messages}), 400

    company_id = get_current_company_id()
    actor = get_current_user()
    email = data["email"].strip().lower()
    if User.query.filter_by(company_id=company_id, email=email).first():
        return jsonify({"error": "A user with this email already exists in your company."}), 409

    user = User(
        company_id=company_id,
        email=email,
        full_name=data["full_name"].strip(),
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

    record_audit_log(
        company_id,
        actor.id,
        "create_user",
        "users",
        "user",
        user.id,
        new_values={"email": email, "roles": requested_roles},
    )
    db.session.commit()
    return jsonify({"user": user.to_dict()}), 201


@users_bp.put("/<int:user_id>")
@require_roles(ROLE_COMPANY_ADMIN)
def update_user(user_id: int):
    target = get_tenant_record(User, user_id, "User")
    actor = get_current_user()
    data = request.get_json(silent=True) or {}

    old_snapshot = {"full_name": target.full_name, "is_active": target.is_active, "roles": target.role_names}

    if "full_name" in data and data["full_name"]:
        target.full_name = data["full_name"].strip()
    if "is_active" in data:
        target.is_active = bool(data["is_active"])
    if "is_locked" in data:
        target.is_locked = bool(data["is_locked"])
    if "password" in data and data["password"]:
        if len(data["password"]) < 8:
            return jsonify({"error": "Password must be at least 8 characters."}), 400
        target.set_password(data["password"])

    if "roles" in data and isinstance(data["roles"], list):
        valid_roles = [r for r in data["roles"] if r in ALL_ROLES]
        if not valid_roles:
            return jsonify({"error": "At least one valid role is required."}), 400
        UserRole.query.filter_by(user_id=target.id).delete()
        for r_name in valid_roles:
            role = Role.query.filter_by(name=r_name).first()
            if role:
                db.session.add(UserRole(user_id=target.id, role_id=role.id))

    db.session.flush()
    record_audit_log(
        actor.company_id,
        actor.id,
        "update_user_permissions",
        "users",
        "user",
        target.id,
        old_values=old_snapshot,
        new_values={"full_name": target.full_name, "is_active": target.is_active, "roles": target.role_names},
    )
    db.session.commit()
    return jsonify({"user": target.to_dict()}), 200


# --- ROLES & PERMISSIONS ---


@roles_bp.get("")
@require_roles(ROLE_COMPANY_ADMIN, *HR_AND_ADMIN)
def list_roles():
    roles = Role.query.order_by(Role.id.asc()).all()
    perms = Permission.query.order_by(Permission.module.asc(), Permission.code.asc()).all()
    return jsonify(
        {
            "roles": [r.to_dict() for r in roles],
            "permissions": [p.to_dict() for p in perms],
        }
    ), 200
