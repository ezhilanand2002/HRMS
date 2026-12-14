"""Leave management models."""
from app.extensions import db
from app.models.base import TimestampMixin, TenantMixin, utcnow


class LeaveType(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "leave_types"
    __table_args__ = (db.UniqueConstraint("company_id", "code", name="uq_company_leave_type_code"),)

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    code = db.Column(db.String(24), nullable=False)
    description = db.Column(db.String(300))
    default_days_per_year = db.Column(db.Numeric(6, 2), nullable=False, default=12)
    is_paid = db.Column(db.Boolean, nullable=False, default=True)
    allow_carry_forward = db.Column(db.Boolean, nullable=False, default=False)
    max_carry_forward_days = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    accrual_frequency = db.Column(db.String(32), nullable=False, default="annual")  # annual, monthly, quarterly
    expires_at_year_end = db.Column(db.Boolean, nullable=False, default=True)
    requires_approval = db.Column(db.Boolean, nullable=False, default=True)
    color = db.Column(db.String(20), default="#2563eb")
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "code": self.code,
            "description": self.description,
            "default_days_per_year": float(self.default_days_per_year or 0),
            "is_paid": self.is_paid,
            "allow_carry_forward": self.allow_carry_forward,
            "max_carry_forward_days": float(self.max_carry_forward_days or 0),
            "accrual_frequency": self.accrual_frequency,
            "expires_at_year_end": self.expires_at_year_end,
            "requires_approval": self.requires_approval,
            "color": self.color,
            "is_active": self.is_active,
        }


class LeavePolicy(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "leave_policies"

    id = db.Column(db.Integer, primary_key=True)
    leave_type_id = db.Column(db.Integer, db.ForeignKey("leave_types.id", ondelete="CASCADE"), nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False)
    applicable_employment_type = db.Column(db.String(40), nullable=False, default="all")
    annual_allowance = db.Column(db.Numeric(6, 2), nullable=False, default=12)
    monthly_accrual_rate = db.Column(db.Numeric(6, 2), nullable=False, default=1)
    carry_forward_limit = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    expiry_months = db.Column(db.Integer, nullable=False, default=12)
    min_notice_days = db.Column(db.Integer, nullable=False, default=0)
    max_consecutive_days = db.Column(db.Integer, nullable=False, default=30)
    allow_half_day = db.Column(db.Boolean, nullable=False, default=True)
    allow_negative_balance = db.Column(db.Boolean, nullable=False, default=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    leave_type = db.relationship("LeaveType")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "leave_type_id": self.leave_type_id,
            "leave_type_name": self.leave_type.name if self.leave_type else None,
            "name": self.name,
            "applicable_employment_type": self.applicable_employment_type,
            "annual_allowance": float(self.annual_allowance or 0),
            "monthly_accrual_rate": float(self.monthly_accrual_rate or 0),
            "carry_forward_limit": float(self.carry_forward_limit or 0),
            "expiry_months": self.expiry_months,
            "min_notice_days": self.min_notice_days,
            "max_consecutive_days": self.max_consecutive_days,
            "allow_half_day": self.allow_half_day,
            "allow_negative_balance": self.allow_negative_balance,
            "is_active": self.is_active,
        }


class LeaveBalance(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "leave_balances"
    __table_args__ = (
        db.UniqueConstraint("company_id", "employee_id", "leave_type_id", "year", name="uq_company_emp_leave_year"),
    )

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    leave_type_id = db.Column(db.Integer, db.ForeignKey("leave_types.id", ondelete="CASCADE"), nullable=False, index=True)
    year = db.Column(db.Integer, nullable=False, index=True)
    total_allowance = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    carried_forward = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    adjusted_days = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    used_days = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    pending_days = db.Column(db.Numeric(6, 2), nullable=False, default=0)
    adjustment_history = db.Column(db.JSON, nullable=False, default=list)

    employee = db.relationship("Employee")
    leave_type = db.relationship("LeaveType")

    @property
    def remaining_days(self) -> float:
        total = float(self.total_allowance or 0) + float(self.carried_forward or 0) + float(self.adjusted_days or 0)
        return round(total - float(self.used_days or 0) - float(self.pending_days or 0), 2)

    def to_dict(self):
        total = float(self.total_allowance or 0) + float(self.carried_forward or 0) + float(self.adjusted_days or 0)
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "leave_type_id": self.leave_type_id,
            "leave_type_name": self.leave_type.name if self.leave_type else None,
            "leave_type_code": self.leave_type.code if self.leave_type else None,
            "is_paid": self.leave_type.is_paid if self.leave_type else True,
            "color": self.leave_type.color if self.leave_type else "#2563eb",
            "year": self.year,
            "total_allowance": round(total, 2),
            "base_allowance": float(self.total_allowance or 0),
            "carried_forward": float(self.carried_forward or 0),
            "adjusted_days": float(self.adjusted_days or 0),
            "used_days": float(self.used_days or 0),
            "pending_days": float(self.pending_days or 0),
            "remaining_days": self.remaining_days,
            "adjustment_history": self.adjustment_history or [],
        }


class LeaveRequest(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "leave_requests"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    leave_type_id = db.Column(db.Integer, db.ForeignKey("leave_types.id", ondelete="RESTRICT"), nullable=False, index=True)
    start_date = db.Column(db.Date, nullable=False, index=True)
    end_date = db.Column(db.Date, nullable=False, index=True)
    total_days = db.Column(db.Numeric(6, 2), nullable=False)
    is_half_day = db.Column(db.Boolean, nullable=False, default=False)
    reason = db.Column(db.String(500), nullable=False)
    status = db.Column(db.String(32), nullable=False, default="pending", index=True)  # pending, approved, rejected, cancelled
    current_approver_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    applied_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    employee = db.relationship("Employee")
    leave_type = db.relationship("LeaveType")
    approvals = db.relationship("LeaveApproval", back_populates="leave_request", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_code": self.employee.employee_code if self.employee else None,
            "employee_name": self.employee.full_name if self.employee else None,
            "department_id": self.employee.department_id if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "leave_type_id": self.leave_type_id,
            "leave_type_name": self.leave_type.name if self.leave_type else None,
            "leave_type_code": self.leave_type.code if self.leave_type else None,
            "is_paid": self.leave_type.is_paid if self.leave_type else True,
            "color": self.leave_type.color if self.leave_type else "#2563eb",
            "start_date": self.start_date.isoformat() if self.start_date else None,
            "end_date": self.end_date.isoformat() if self.end_date else None,
            "total_days": float(self.total_days or 0),
            "is_half_day": self.is_half_day,
            "reason": self.reason,
            "status": self.status,
            "applied_at": self.applied_at.isoformat() if self.applied_at else None,
            "approvals": [a.to_dict() for a in self.approvals],
        }


class LeaveApproval(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "leave_approvals"

    id = db.Column(db.Integer, primary_key=True)
    leave_request_id = db.Column(db.Integer, db.ForeignKey("leave_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    approver_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action = db.Column(db.String(32), nullable=False)  # approved, rejected, cancelled
    comments = db.Column(db.String(400))
    acted_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    leave_request = db.relationship("LeaveRequest", back_populates="approvals")
    approver = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "leave_request_id": self.leave_request_id,
            "approver_id": self.approver_id,
            "approver_name": self.approver.full_name if self.approver else None,
            "action": self.action,
            "comments": self.comments,
            "acted_at": self.acted_at.isoformat() if self.acted_at else None,
        }
