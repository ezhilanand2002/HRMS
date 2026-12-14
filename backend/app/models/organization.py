"""Organization structure models: Departments, Designations, Branches, Holidays."""
from app.extensions import db
from app.models.base import TimestampMixin, TenantMixin


class Department(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "departments"
    __table_args__ = (db.UniqueConstraint("company_id", "code", name="uq_company_dept_code"),)

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    code = db.Column(db.String(32), nullable=False)
    description = db.Column(db.String(300))
    head_employee_id = db.Column(db.Integer, nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    designations = db.relationship("Designation", back_populates="department")
    employees = db.relationship("Employee", back_populates="department")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "code": self.code,
            "description": self.description,
            "head_employee_id": self.head_employee_id,
            "is_active": self.is_active,
            "employee_count": len([e for e in self.employees if e.employment_status == "active"]),
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Designation(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "designations"
    __table_args__ = (db.UniqueConstraint("company_id", "code", name="uq_company_desig_code"),)

    id = db.Column(db.Integer, primary_key=True)
    department_id = db.Column(db.Integer, db.ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    title = db.Column(db.String(120), nullable=False)
    code = db.Column(db.String(32), nullable=False)
    level = db.Column(db.String(50))
    description = db.Column(db.String(300))
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    department = db.relationship("Department", back_populates="designations")
    employees = db.relationship("Employee", back_populates="designation")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "department_id": self.department_id,
            "department_name": self.department.name if self.department else None,
            "title": self.title,
            "code": self.code,
            "level": self.level,
            "description": self.description,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Branch(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "branches"
    __table_args__ = (db.UniqueConstraint("company_id", "code", name="uq_company_branch_code"),)

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    code = db.Column(db.String(32), nullable=False)
    address = db.Column(db.String(300))
    city = db.Column(db.String(100))
    state = db.Column(db.String(100))
    country = db.Column(db.String(100))
    phone = db.Column(db.String(40))
    is_headquarters = db.Column(db.Boolean, nullable=False, default=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    employees = db.relationship("Employee", back_populates="branch")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "code": self.code,
            "address": self.address,
            "city": self.city,
            "state": self.state,
            "country": self.country,
            "phone": self.phone,
            "is_headquarters": self.is_headquarters,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Holiday(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "holidays"
    __table_args__ = (db.UniqueConstraint("company_id", "holiday_date", "name", name="uq_company_holiday"),)

    id = db.Column(db.Integer, primary_key=True)
    branch_id = db.Column(db.Integer, db.ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    name = db.Column(db.String(150), nullable=False)
    holiday_date = db.Column(db.Date, nullable=False, index=True)
    holiday_type = db.Column(db.String(50), nullable=False, default="public")  # public, company, optional
    is_optional = db.Column(db.Boolean, nullable=False, default=False)
    description = db.Column(db.String(300))

    branch = db.relationship("Branch")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "branch_id": self.branch_id,
            "branch_name": self.branch.name if self.branch else "All Branches",
            "name": self.name,
            "holiday_date": self.holiday_date.isoformat() if self.holiday_date else None,
            "holiday_type": self.holiday_type,
            "is_optional": self.is_optional,
            "description": self.description,
        }
