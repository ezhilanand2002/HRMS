"""Authentication, RBAC, Company, and AuditLog models."""
from werkzeug.security import check_password_hash, generate_password_hash
from app.extensions import db
from app.models.base import TimestampMixin, TenantMixin, utcnow


class Company(TimestampMixin, db.Model):
    __tablename__ = "companies"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False)
    legal_name = db.Column(db.String(200))
    slug = db.Column(db.String(100), unique=True, nullable=False)
    email = db.Column(db.String(150))
    phone = db.Column(db.String(40))
    website = db.Column(db.String(200))
    address = db.Column(db.String(300))
    city = db.Column(db.String(100))
    state = db.Column(db.String(100))
    country = db.Column(db.String(100), default="India")
    postal_code = db.Column(db.String(30))
    logo_url = db.Column(db.String(300))
    timezone = db.Column(db.String(64), nullable=False, default="Asia/Kolkata")
    currency = db.Column(db.String(10), nullable=False, default="INR")

    # Configurable Work Calendar & Attendance Rules
    work_week_days = db.Column(db.JSON, nullable=False, default=lambda: ["Mon", "Tue", "Wed", "Thu", "Fri"])
    work_start_time = db.Column(db.String(10), nullable=False, default="09:00")
    work_end_time = db.Column(db.String(10), nullable=False, default="18:00")
    late_grace_minutes = db.Column(db.Integer, nullable=False, default=15)
    early_leave_grace_minutes = db.Column(db.Integer, nullable=False, default=15)
    overtime_threshold_minutes = db.Column(db.Integer, nullable=False, default=480)
    leave_year_start_month = db.Column(db.Integer, nullable=False, default=1)
    settings = db.Column(db.JSON, nullable=False, default=dict)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "legal_name": self.legal_name,
            "slug": self.slug,
            "email": self.email,
            "phone": self.phone,
            "website": self.website,
            "address": self.address,
            "city": self.city,
            "state": self.state,
            "country": self.country,
            "postal_code": self.postal_code,
            "logo_url": self.logo_url,
            "timezone": self.timezone,
            "currency": self.currency,
            "work_week_days": self.work_week_days or ["Mon", "Tue", "Wed", "Thu", "Fri"],
            "work_start_time": self.work_start_time,
            "work_end_time": self.work_end_time,
            "late_grace_minutes": self.late_grace_minutes,
            "early_leave_grace_minutes": self.early_leave_grace_minutes,
            "overtime_threshold_minutes": self.overtime_threshold_minutes,
            "leave_year_start_month": self.leave_year_start_month,
            "settings": self.settings or {},
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class Role(TimestampMixin, db.Model):
    __tablename__ = "roles"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(64), unique=True, nullable=False)
    display_name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.String(255))
    is_system = db.Column(db.Boolean, nullable=False, default=True)

    role_permissions = db.relationship("RolePermission", back_populates="role", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "display_name": self.display_name,
            "description": self.description,
            "is_system": self.is_system,
            "permissions": [rp.permission.code for rp in self.role_permissions if rp.permission],
        }


class Permission(TimestampMixin, db.Model):
    __tablename__ = "permissions"

    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(100), unique=True, nullable=False)
    module = db.Column(db.String(64), nullable=False)
    description = db.Column(db.String(255))

    def to_dict(self):
        return {
            "id": self.id,
            "code": self.code,
            "module": self.module,
            "description": self.description,
        }


class RolePermission(db.Model):
    __tablename__ = "role_permissions"
    __table_args__ = (db.UniqueConstraint("role_id", "permission_id", name="uq_role_permission"),)

    id = db.Column(db.Integer, primary_key=True)
    role_id = db.Column(db.Integer, db.ForeignKey("roles.id", ondelete="CASCADE"), nullable=False)
    permission_id = db.Column(db.Integer, db.ForeignKey("permissions.id", ondelete="CASCADE"), nullable=False)

    role = db.relationship("Role", back_populates="role_permissions")
    permission = db.relationship("Permission")


class User(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "users"
    __table_args__ = (db.UniqueConstraint("company_id", "email", name="uq_company_user_email"),)

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(150), nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    full_name = db.Column(db.String(150), nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    is_locked = db.Column(db.Boolean, nullable=False, default=False)
    token_version = db.Column(db.Integer, nullable=False, default=1, server_default="1")
    reset_token = db.Column(db.String(128))
    reset_token_expires_at = db.Column(db.DateTime)
    last_login_at = db.Column(db.DateTime)
    preferences = db.Column(db.JSON, nullable=False, default=dict)

    company = db.relationship("Company")
    user_roles = db.relationship("UserRole", back_populates="user", cascade="all, delete-orphan")
    employee = db.relationship("Employee", back_populates="user", uselist=False)

    def set_password(self, raw_password: str) -> None:
        self.password_hash = generate_password_hash(raw_password, method="pbkdf2:sha256", salt_length=16)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    @property
    def role_names(self) -> list[str]:
        return [ur.role.name for ur in self.user_roles if ur.role]

    @property
    def primary_role(self) -> str:
        names = self.role_names
        return names[0] if names else "employee"

    @property
    def permission_codes(self) -> list[str]:
        codes: set[str] = set()
        for ur in self.user_roles:
            if ur.role:
                for rp in ur.role.role_permissions:
                    if rp.permission:
                        codes.add(rp.permission.code)
        return sorted(codes)

    def has_any_role(self, *roles: str) -> bool:
        return bool(set(self.role_names) & set(roles))

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "email": self.email,
            "full_name": self.full_name,
            "is_active": self.is_active,
            "is_locked": self.is_locked,
            "roles": self.role_names,
            "primary_role": self.primary_role,
            "permissions": self.permission_codes,
            "employee_id": self.employee.id if self.employee else None,
            "employee_code": self.employee.employee_code if self.employee else None,
            "department_id": self.employee.department_id if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "designation_id": self.employee.designation_id if self.employee else None,
            "designation_title": self.employee.designation.title if self.employee and self.employee.designation else None,
            "branch_id": self.employee.branch_id if self.employee else None,
            "branch_name": self.employee.branch.name if self.employee and self.employee.branch else None,
            "phone": self.employee.phone if self.employee else None,
            "employment_status": self.employee.employment_status if self.employee else None,
            "avatar_url": self.employee.avatar_url if self.employee else None,
            "last_login_at": self.last_login_at.isoformat() if self.last_login_at else None,
            "preferences": self.preferences or {},
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class UserRole(db.Model):
    __tablename__ = "user_roles"
    __table_args__ = (db.UniqueConstraint("user_id", "role_id", name="uq_user_role"),)

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role_id = db.Column(db.Integer, db.ForeignKey("roles.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    user = db.relationship("User", back_populates="user_roles")
    role = db.relationship("Role")


class AuditLog(db.Model):
    __tablename__ = "audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(db.Integer, db.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = db.Column(db.String(100), nullable=False, index=True)
    module = db.Column(db.String(64), nullable=False, index=True)
    entity_type = db.Column(db.String(64))
    entity_id = db.Column(db.Integer)
    old_values = db.Column(db.JSON)
    new_values = db.Column(db.JSON)
    ip_address = db.Column(db.String(64))
    user_agent = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)

    user = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "user_id": self.user_id,
            "user_name": self.user.full_name if self.user else "System",
            "action": self.action,
            "module": self.module,
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "old_values": self.old_values,
            "new_values": self.new_values,
            "ip_address": self.ip_address,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class RevokedToken(db.Model):
    __tablename__ = "revoked_tokens"

    id = db.Column(db.Integer, primary_key=True)
    jti = db.Column(db.String(64), unique=True, nullable=False, index=True)
    token_type = db.Column(db.String(16), nullable=False, default="access")
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    expires_at = db.Column(db.DateTime, nullable=True, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
