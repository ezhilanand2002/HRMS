"""Employee and EmployeeDocument models."""
from sqlalchemy.dialects.mysql import MEDIUMTEXT
from app.extensions import db
from app.models.base import TimestampMixin, TenantMixin


class Employee(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "employees"
    __table_args__ = (
        db.UniqueConstraint("company_id", "employee_code", name="uq_company_emp_code"),
        db.UniqueConstraint("company_id", "email", name="uq_company_emp_email"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, unique=True)
    employee_code = db.Column(db.String(40), nullable=False, index=True)

    first_name = db.Column(db.String(100), nullable=False)
    last_name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(150), nullable=False, index=True)
    phone = db.Column(db.String(40))
    personal_email = db.Column(db.String(150))
    date_of_birth = db.Column(db.Date)
    gender = db.Column(db.String(20))
    marital_status = db.Column(db.String(30))
    blood_group = db.Column(db.String(10))

    address = db.Column(db.String(300))
    city = db.Column(db.String(100))
    state = db.Column(db.String(100))
    country = db.Column(db.String(100))

    emergency_contact_name = db.Column(db.String(120))
    emergency_contact_phone = db.Column(db.String(40))
    emergency_contact_relation = db.Column(db.String(50))

    department_id = db.Column(db.Integer, db.ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True)
    designation_id = db.Column(db.Integer, db.ForeignKey("designations.id", ondelete="SET NULL"), nullable=True, index=True)
    branch_id = db.Column(db.Integer, db.ForeignKey("branches.id", ondelete="SET NULL"), nullable=True, index=True)
    reporting_manager_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="SET NULL"), nullable=True, index=True)

    joining_date = db.Column(db.Date, nullable=False, index=True)
    confirmation_date = db.Column(db.Date)
    exit_date = db.Column(db.Date)
    employment_type = db.Column(db.String(40), nullable=False, default="full_time")  # full_time, part_time, contract, intern
    employment_status = db.Column(db.String(40), nullable=False, default="active", index=True)  # active, probation, on_leave, inactive, terminated, resigned
    work_location = db.Column(db.String(100), default="Office")

    # Sensitive payroll/bank fields — never serialized for unauthorized roles
    bank_name = db.Column(db.String(120))
    bank_account_number = db.Column(db.String(64))
    bank_ifsc_swift = db.Column(db.String(40))
    tax_id = db.Column(db.String(50))
    avatar_url = db.Column(db.String(300))
    avatar_data = db.Column(db.Text().with_variant(MEDIUMTEXT, "mysql"))

    user = db.relationship("User", back_populates="employee")
    department = db.relationship("Department", back_populates="employees")
    designation = db.relationship("Designation", back_populates="employees")
    branch = db.relationship("Branch", back_populates="employees")
    reporting_manager = db.relationship("Employee", remote_side=[id], backref="direct_reports")
    documents = db.relationship("EmployeeDocument", back_populates="employee", cascade="all, delete-orphan")

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    def to_dict(self, include_sensitive: bool = False):
        data = {
            "id": self.id,
            "company_id": self.company_id,
            "user_id": self.user_id,
            "employee_code": self.employee_code,
            "first_name": self.first_name,
            "last_name": self.last_name,
            "full_name": self.full_name,
            "email": self.email,
            "phone": self.phone,
            "personal_email": self.personal_email,
            "date_of_birth": self.date_of_birth.isoformat() if self.date_of_birth else None,
            "gender": self.gender,
            "marital_status": self.marital_status,
            "blood_group": self.blood_group,
            "address": self.address,
            "city": self.city,
            "state": self.state,
            "country": self.country,
            "emergency_contact_name": self.emergency_contact_name,
            "emergency_contact_phone": self.emergency_contact_phone,
            "emergency_contact_relation": self.emergency_contact_relation,
            "department_id": self.department_id,
            "department_name": self.department.name if self.department else None,
            "designation_id": self.designation_id,
            "designation_title": self.designation.title if self.designation else None,
            "branch_id": self.branch_id,
            "branch_name": self.branch.name if self.branch else None,
            "reporting_manager_id": self.reporting_manager_id,
            "reporting_manager_name": self.reporting_manager.full_name if self.reporting_manager else None,
            "joining_date": self.joining_date.isoformat() if self.joining_date else None,
            "confirmation_date": self.confirmation_date.isoformat() if self.confirmation_date else None,
            "exit_date": self.exit_date.isoformat() if self.exit_date else None,
            "employment_type": self.employment_type,
            "employment_status": self.employment_status,
            "work_location": self.work_location,
            "avatar_url": self.avatar_url,
            "roles": self.user.role_names if self.user else [],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_sensitive:
            data.update(
                {
                    "bank_name": self.bank_name,
                    "bank_account_number": self.bank_account_number,
                    "bank_ifsc_swift": self.bank_ifsc_swift,
                    "tax_id": self.tax_id,
                }
            )
        return data


class EmployeeDocument(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "employee_documents"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    title = db.Column(db.String(150), nullable=False)
    document_type = db.Column(db.String(64), nullable=False)  # id_proof, offer_letter, tax_doc, resume, certificate, other
    file_name = db.Column(db.String(255), nullable=False)
    file_path = db.Column(db.String(500), nullable=False)
    mime_type = db.Column(db.String(120))
    file_size = db.Column(db.Integer)
    uploaded_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_verified = db.Column(db.Boolean, nullable=False, default=False)
    notes = db.Column(db.String(300))

    employee = db.relationship("Employee", back_populates="documents")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "title": self.title,
            "document_type": self.document_type,
            "file_name": self.file_name,
            "mime_type": self.mime_type,
            "file_size": self.file_size,
            "uploaded_by": self.uploaded_by,
            "is_verified": self.is_verified,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
