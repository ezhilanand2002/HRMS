"""Authentication, Role-Based Access Control, and Multi-Tenant Isolation middleware."""
from functools import wraps
from flask import abort, g, jsonify, make_response
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request
from app.extensions import db
from app.models.auth import User


ROLE_COMPANY_ADMIN = "company_admin"
ROLE_HR_MANAGER = "hr_manager"
ROLE_MANAGER = "manager"
ROLE_PAYROLL_FINANCE = "payroll_finance"
ROLE_EMPLOYEE = "employee"

ALL_ROLES = [
    ROLE_COMPANY_ADMIN,
    ROLE_HR_MANAGER,
    ROLE_MANAGER,
    ROLE_PAYROLL_FINANCE,
    ROLE_EMPLOYEE,
]

HR_AND_ADMIN = (ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER)
MANAGEMENT_ROLES = (ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_MANAGER)
PAYROLL_ROLES = (ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE)
ALL_STAFF_ROLES = tuple(ALL_ROLES)


def load_current_user() -> User:
    """Resolve authenticated user from JWT identity and bind tenant scope on flask.g."""
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        abort(make_response(jsonify({"error": "Invalid authentication token."}), 401))

    cached = getattr(g, "current_user", None)
    if cached is not None and cached.id == user_id:
        return cached

    user = db.session.get(User, user_id)
    if not user or not user.is_active or user.is_locked:
        abort(make_response(jsonify({"error": "User account is inactive, locked, or missing."}), 401))

    claims = get_jwt() or {}
    if int(claims.get("token_version", 1)) != int(user.token_version or 1):
        abort(make_response(jsonify({"error": "Session has been invalidated. Please sign in again."}), 401))

    g.current_user = user
    g.company_id = user.company_id
    return user


def get_current_user() -> User:
    return load_current_user()


def get_current_company_id() -> int:
    user = load_current_user()
    return user.company_id


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        verify_jwt_in_request()
        load_current_user()
        return fn(*args, **kwargs)

    return wrapper


def require_roles(*allowed_roles: str):
    """Ensure the authenticated user has at least one of the allowed roles."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user = load_current_user()
            if allowed_roles and not user.has_any_role(*allowed_roles):
                return (
                    jsonify(
                        {
                            "error": "Forbidden: insufficient role permissions for this resource.",
                            "required_roles": list(allowed_roles),
                        }
                    ),
                    403,
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def tenant_query(model):
    """Return a SQLAlchemy query strictly scoped to the authenticated user's company_id."""
    return model.query.filter_by(company_id=get_current_company_id())


def get_tenant_record(model, record_id: int, label: str = "Record"):
    """Fetch a record by ID only if it belongs to the authenticated user's company."""
    company_id = get_current_company_id()
    record = model.query.filter_by(id=record_id, company_id=company_id).first()
    if not record:
        abort(make_response(jsonify({"error": f"{label} not found."}), 404))
    return record
