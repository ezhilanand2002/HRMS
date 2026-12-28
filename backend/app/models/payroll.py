"""Payroll, salary structures, and payslips models."""
from app.extensions import db
from app.models.base import TimestampMixin, TenantMixin, utcnow


class SalaryComponent(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "salary_components"
    __table_args__ = (db.UniqueConstraint("company_id", "code", name="uq_company_sal_comp_code"),)

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    code = db.Column(db.String(32), nullable=False)
    component_type = db.Column(db.String(20), nullable=False)  # earning, deduction
    calculation_type = db.Column(db.String(32), nullable=False, default="fixed")  # fixed, percentage_of_basic
    default_value = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    is_taxable = db.Column(db.Boolean, nullable=False, default=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    description = db.Column(db.String(300))

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "code": self.code,
            "component_type": self.component_type,
            "calculation_type": self.calculation_type,
            "default_value": float(self.default_value or 0),
            "is_taxable": self.is_taxable,
            "is_active": self.is_active,
            "description": self.description,
        }


class EmployeeSalary(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "employee_salaries"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    effective_from = db.Column(db.Date, nullable=False)
    effective_to = db.Column(db.Date)
    basic_salary = db.Column(db.Numeric(12, 2), nullable=False)
    gross_salary = db.Column(db.Numeric(12, 2), nullable=False)
    net_salary = db.Column(db.Numeric(12, 2), nullable=False)
    components_breakdown = db.Column(db.JSON, nullable=False, default=list)
    currency = db.Column(db.String(10), nullable=False, default="INR")
    revision_reason = db.Column(db.String(255))
    is_current = db.Column(db.Boolean, nullable=False, default=True, index=True)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    employee = db.relationship("Employee")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "employee_code": self.employee.employee_code if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "effective_from": self.effective_from.isoformat() if self.effective_from else None,
            "effective_to": self.effective_to.isoformat() if self.effective_to else None,
            "basic_salary": float(self.basic_salary or 0),
            "gross_salary": float(self.gross_salary or 0),
            "net_salary": float(self.net_salary or 0),
            "components_breakdown": self.components_breakdown or [],
            "currency": self.currency,
            "revision_reason": self.revision_reason,
            "is_current": self.is_current,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class PayrollRun(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "payroll_runs"
    __table_args__ = (db.UniqueConstraint("company_id", "month", "year", name="uq_company_payroll_month_year"),)

    id = db.Column(db.Integer, primary_key=True)
    month = db.Column(db.Integer, nullable=False)
    year = db.Column(db.Integer, nullable=False)
    run_code = db.Column(db.String(40), nullable=False)
    status = db.Column(db.String(32), nullable=False, default="draft", index=True)  # draft, reviewed, approved, paid
    total_employees = db.Column(db.Integer, nullable=False, default=0)
    total_gross = db.Column(db.Numeric(14, 2), nullable=False, default=0)
    total_deductions = db.Column(db.Numeric(14, 2), nullable=False, default=0)
    total_net = db.Column(db.Numeric(14, 2), nullable=False, default=0)
    notes = db.Column(db.String(400))
    prepared_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approved_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approved_at = db.Column(db.DateTime)
    paid_at = db.Column(db.DateTime)

    items = db.relationship("PayrollItem", back_populates="payroll_run", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "month": self.month,
            "year": self.year,
            "run_code": self.run_code,
            "status": self.status,
            "total_employees": self.total_employees,
            "total_gross": float(self.total_gross or 0),
            "total_deductions": float(self.total_deductions or 0),
            "total_net": float(self.total_net or 0),
            "notes": self.notes,
            "prepared_by": self.prepared_by,
            "approved_by": self.approved_by,
            "approved_at": self.approved_at.isoformat() if self.approved_at else None,
            "paid_at": self.paid_at.isoformat() if self.paid_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class PayrollItem(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "payroll_items"
    __table_args__ = (
        db.UniqueConstraint("payroll_run_id", "employee_id", name="uq_payroll_run_employee"),
    )

    id = db.Column(db.Integer, primary_key=True)
    payroll_run_id = db.Column(db.Integer, db.ForeignKey("payroll_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    working_days = db.Column(db.Integer, nullable=False, default=22)
    present_days = db.Column(db.Numeric(5, 2), nullable=False, default=22)
    paid_leave_days = db.Column(db.Numeric(5, 2), nullable=False, default=0)
    unpaid_leave_days = db.Column(db.Numeric(5, 2), nullable=False, default=0)
    overtime_hours = db.Column(db.Numeric(6, 2), nullable=False, default=0)

    basic_salary = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    total_allowances = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    total_deductions = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    unpaid_leave_deduction = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    overtime_pay = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    gross_pay = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    net_pay = db.Column(db.Numeric(12, 2), nullable=False, default=0)

    earnings_breakdown = db.Column(db.JSON, nullable=False, default=list)
    deductions_breakdown = db.Column(db.JSON, nullable=False, default=list)
    status = db.Column(db.String(32), nullable=False, default="draft")
    remarks = db.Column(db.String(300))

    payroll_run = db.relationship("PayrollRun", back_populates="items")
    employee = db.relationship("Employee")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "payroll_run_id": self.payroll_run_id,
            "employee_id": self.employee_id,
            "employee_code": self.employee.employee_code if self.employee else None,
            "employee_name": self.employee.full_name if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "working_days": self.working_days,
            "present_days": float(self.present_days or 0),
            "paid_leave_days": float(self.paid_leave_days or 0),
            "unpaid_leave_days": float(self.unpaid_leave_days or 0),
            "overtime_hours": float(self.overtime_hours or 0),
            "basic_salary": float(self.basic_salary or 0),
            "total_allowances": float(self.total_allowances or 0),
            "total_deductions": float(self.total_deductions or 0),
            "unpaid_leave_deduction": float(self.unpaid_leave_deduction or 0),
            "overtime_pay": float(self.overtime_pay or 0),
            "gross_pay": float(self.gross_pay or 0),
            "net_pay": float(self.net_pay or 0),
            "earnings_breakdown": self.earnings_breakdown or [],
            "deductions_breakdown": self.deductions_breakdown or [],
            "status": self.status,
            "remarks": self.remarks,
        }


class Payslip(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "payslips"
    __table_args__ = (
        db.UniqueConstraint("company_id", "payslip_number", name="uq_company_payslip_number"),
    )

    id = db.Column(db.Integer, primary_key=True)
    payroll_item_id = db.Column(db.Integer, db.ForeignKey("payroll_items.id", ondelete="CASCADE"), nullable=False, unique=True)
    payroll_run_id = db.Column(db.Integer, db.ForeignKey("payroll_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    payslip_number = db.Column(db.String(60), nullable=False)
    month = db.Column(db.Integer, nullable=False)
    year = db.Column(db.Integer, nullable=False)
    gross_pay = db.Column(db.Numeric(12, 2), nullable=False)
    total_deductions = db.Column(db.Numeric(12, 2), nullable=False)
    net_pay = db.Column(db.Numeric(12, 2), nullable=False)
    generated_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    is_published = db.Column(db.Boolean, nullable=False, default=True)
    snapshot_data = db.Column(db.JSON, nullable=False, default=dict)

    employee = db.relationship("Employee")
    payroll_item = db.relationship("PayrollItem")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "payroll_item_id": self.payroll_item_id,
            "payroll_run_id": self.payroll_run_id,
            "employee_id": self.employee_id,
            "employee_code": self.employee.employee_code if self.employee else None,
            "employee_name": self.employee.full_name if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "payslip_number": self.payslip_number,
            "month": self.month,
            "year": self.year,
            "gross_pay": float(self.gross_pay or 0),
            "total_deductions": float(self.total_deductions or 0),
            "net_pay": float(self.net_pay or 0),
            "generated_at": self.generated_at.isoformat() if self.generated_at else None,
            "is_published": self.is_published,
            "snapshot_data": self.snapshot_data or {},
        }
