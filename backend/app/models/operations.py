"""Notifications, Announcements, Recruitment, Onboarding/Offboarding, Assets, Expenses, HR Requests."""
from app.extensions import db
from app.models.base import TimestampMixin, TenantMixin, utcnow


class Notification(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = db.Column(db.String(180), nullable=False)
    message = db.Column(db.String(500), nullable=False)
    category = db.Column(db.String(50), nullable=False, default="general")  # leave, attendance, payroll, performance, announcement, hr_request, general
    reference_type = db.Column(db.String(64))
    reference_id = db.Column(db.Integer)
    is_read = db.Column(db.Boolean, nullable=False, default=False, index=True)
    read_at = db.Column(db.DateTime)

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "user_id": self.user_id,
            "title": self.title,
            "message": self.message,
            "category": self.category,
            "reference_type": self.reference_type,
            "reference_id": self.reference_id,
            "is_read": self.is_read,
            "read_at": self.read_at.isoformat() if self.read_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Announcement(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "announcements"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    content = db.Column(db.Text, nullable=False)
    priority = db.Column(db.String(20), nullable=False, default="normal")  # low, normal, high, urgent
    target_department_id = db.Column(db.Integer, db.ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    published_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    published_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    expires_at = db.Column(db.DateTime)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    department = db.relationship("Department")
    author = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "title": self.title,
            "content": self.content,
            "priority": self.priority,
            "target_department_id": self.target_department_id,
            "target_department_name": self.department.name if self.department else "All Departments",
            "published_by": self.published_by,
            "author_name": self.author.full_name if self.author else None,
            "published_at": self.published_at.isoformat() if self.published_at else None,
            "expires_at": self.expires_at.isoformat() if self.expires_at else None,
            "is_active": self.is_active,
        }


class RecruitmentJob(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "recruitment_jobs"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(150), nullable=False)
    department_id = db.Column(db.Integer, db.ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    designation_id = db.Column(db.Integer, db.ForeignKey("designations.id", ondelete="SET NULL"), nullable=True)
    branch_id = db.Column(db.Integer, db.ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    openings_count = db.Column(db.Integer, nullable=False, default=1)
    employment_type = db.Column(db.String(40), nullable=False, default="full_time")
    experience_min = db.Column(db.Integer, nullable=False, default=0)
    experience_max = db.Column(db.Integer, nullable=False, default=5)
    salary_range = db.Column(db.String(100))
    description = db.Column(db.Text)
    requirements = db.Column(db.Text)
    status = db.Column(db.String(32), nullable=False, default="open", index=True)  # draft, open, on_hold, closed
    posted_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    posted_at = db.Column(db.DateTime, default=utcnow)
    closes_at = db.Column(db.Date)

    department = db.relationship("Department")
    designation = db.relationship("Designation")
    branch = db.relationship("Branch")
    candidates = db.relationship("Candidate", back_populates="job", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "title": self.title,
            "department_id": self.department_id,
            "department_name": self.department.name if self.department else None,
            "designation_id": self.designation_id,
            "designation_title": self.designation.title if self.designation else None,
            "branch_id": self.branch_id,
            "branch_name": self.branch.name if self.branch else None,
            "openings_count": self.openings_count,
            "employment_type": self.employment_type,
            "experience_min": self.experience_min,
            "experience_max": self.experience_max,
            "salary_range": self.salary_range,
            "description": self.description,
            "requirements": self.requirements,
            "status": self.status,
            "candidate_count": len(self.candidates),
            "posted_at": self.posted_at.isoformat() if self.posted_at else None,
            "closes_at": self.closes_at.isoformat() if self.closes_at else None,
        }


class Candidate(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "candidates"

    id = db.Column(db.Integer, primary_key=True)
    job_id = db.Column(db.Integer, db.ForeignKey("recruitment_jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    full_name = db.Column(db.String(150), nullable=False)
    email = db.Column(db.String(150), nullable=False)
    phone = db.Column(db.String(40))
    source = db.Column(db.String(64), default="Career Portal")
    current_company = db.Column(db.String(150))
    experience_years = db.Column(db.Numeric(4, 1), default=0)
    resume_file_name = db.Column(db.String(255))
    resume_file_path = db.Column(db.String(500))
    stage = db.Column(db.String(32), nullable=False, default="applied", index=True)  # applied, screening, interview, offered, hired, rejected
    rating = db.Column(db.Integer)
    notes = db.Column(db.Text)

    job = db.relationship("RecruitmentJob", back_populates="candidates")
    interviews = db.relationship("Interview", back_populates="candidate", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "job_id": self.job_id,
            "job_title": self.job.title if self.job else None,
            "full_name": self.full_name,
            "email": self.email,
            "phone": self.phone,
            "source": self.source,
            "current_company": self.current_company,
            "experience_years": float(self.experience_years or 0),
            "resume_file_name": self.resume_file_name,
            "stage": self.stage,
            "rating": self.rating,
            "notes": self.notes,
            "interview_count": len(self.interviews),
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Interview(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "interviews"

    id = db.Column(db.Integer, primary_key=True)
    candidate_id = db.Column(db.Integer, db.ForeignKey("candidates.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = db.Column(db.Integer, db.ForeignKey("recruitment_jobs.id", ondelete="CASCADE"), nullable=False)
    interviewer_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="SET NULL"), nullable=True)
    scheduled_at = db.Column(db.DateTime, nullable=False)
    duration_minutes = db.Column(db.Integer, nullable=False, default=45)
    mode = db.Column(db.String(32), nullable=False, default="video")  # video, in_person, phone
    location_or_link = db.Column(db.String(300))
    round_name = db.Column(db.String(100), nullable=False, default="Technical Round")
    status = db.Column(db.String(32), nullable=False, default="scheduled")  # scheduled, completed, cancelled, no_show
    feedback = db.Column(db.Text)
    rating = db.Column(db.Integer)
    recommendation = db.Column(db.String(32))  # strong_yes, yes, hold, no

    candidate = db.relationship("Candidate", back_populates="interviews")
    job = db.relationship("RecruitmentJob")
    interviewer = db.relationship("Employee")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "candidate_id": self.candidate_id,
            "candidate_name": self.candidate.full_name if self.candidate else None,
            "job_id": self.job_id,
            "job_title": self.job.title if self.job else None,
            "interviewer_id": self.interviewer_id,
            "interviewer_name": self.interviewer.full_name if self.interviewer else None,
            "scheduled_at": self.scheduled_at.isoformat() if self.scheduled_at else None,
            "duration_minutes": self.duration_minutes,
            "mode": self.mode,
            "location_or_link": self.location_or_link,
            "round_name": self.round_name,
            "status": self.status,
            "feedback": self.feedback,
            "rating": self.rating,
            "recommendation": self.recommendation,
        }


class OnboardingChecklist(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "onboarding_checklists"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    task_title = db.Column(db.String(200), nullable=False)
    category = db.Column(db.String(64), nullable=False, default="documentation")  # documentation, it_setup, orientation, compliance, asset_handover
    description = db.Column(db.String(400))
    assigned_to_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    due_date = db.Column(db.Date)
    status = db.Column(db.String(32), nullable=False, default="pending")  # pending, in_progress, completed
    completed_at = db.Column(db.DateTime)
    notes = db.Column(db.String(300))

    employee = db.relationship("Employee")
    assignee = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "task_title": self.task_title,
            "category": self.category,
            "description": self.description,
            "assigned_to_user_id": self.assigned_to_user_id,
            "assigned_to_name": self.assignee.full_name if self.assignee else None,
            "due_date": self.due_date.isoformat() if self.due_date else None,
            "status": self.status,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "notes": self.notes,
        }


class OffboardingRecord(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "offboarding_records"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    resignation_date = db.Column(db.Date, nullable=False)
    last_working_day = db.Column(db.Date, nullable=False)
    reason = db.Column(db.String(400))
    exit_type = db.Column(db.String(40), nullable=False, default="resignation")  # resignation, termination, retirement, contract_end
    exit_interview_notes = db.Column(db.Text)
    asset_clearance_done = db.Column(db.Boolean, nullable=False, default=False)
    finance_clearance_done = db.Column(db.Boolean, nullable=False, default=False)
    hr_clearance_done = db.Column(db.Boolean, nullable=False, default=False)
    exit_checklist = db.Column(db.JSON, nullable=False, default=list)
    status = db.Column(db.String(32), nullable=False, default="initiated")  # initiated, clearance_pending, completed
    processed_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    employee = db.relationship("Employee")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "employee_code": self.employee.employee_code if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "resignation_date": self.resignation_date.isoformat() if self.resignation_date else None,
            "last_working_day": self.last_working_day.isoformat() if self.last_working_day else None,
            "reason": self.reason,
            "exit_type": self.exit_type,
            "exit_interview_notes": self.exit_interview_notes,
            "asset_clearance_done": self.asset_clearance_done,
            "finance_clearance_done": self.finance_clearance_done,
            "hr_clearance_done": self.hr_clearance_done,
            "exit_checklist": self.exit_checklist or [],
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Asset(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "assets"
    __table_args__ = (db.UniqueConstraint("company_id", "asset_tag", name="uq_company_asset_tag"),)

    id = db.Column(db.Integer, primary_key=True)
    asset_tag = db.Column(db.String(64), nullable=False, index=True)
    name = db.Column(db.String(150), nullable=False)
    category = db.Column(db.String(64), nullable=False)  # laptop, monitor, phone, access_card, furniture, other
    brand = db.Column(db.String(100))
    model = db.Column(db.String(100))
    serial_number = db.Column(db.String(120))
    purchase_date = db.Column(db.Date)
    purchase_cost = db.Column(db.Numeric(12, 2))
    condition_status = db.Column(db.String(32), nullable=False, default="good")  # new, good, fair, damaged
    status = db.Column(db.String(32), nullable=False, default="available", index=True)  # available, assigned, maintenance, retired
    branch_id = db.Column(db.Integer, db.ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    notes = db.Column(db.String(400))

    branch = db.relationship("Branch")
    assignments = db.relationship("AssetAssignment", back_populates="asset", cascade="all, delete-orphan")

    def to_dict(self):
        active_assignment = next((a for a in self.assignments if a.status == "assigned"), None)
        return {
            "id": self.id,
            "company_id": self.company_id,
            "asset_tag": self.asset_tag,
            "name": self.name,
            "category": self.category,
            "brand": self.brand,
            "model": self.model,
            "serial_number": self.serial_number,
            "purchase_date": self.purchase_date.isoformat() if self.purchase_date else None,
            "purchase_cost": float(self.purchase_cost) if self.purchase_cost is not None else None,
            "condition_status": self.condition_status,
            "status": self.status,
            "branch_id": self.branch_id,
            "branch_name": self.branch.name if self.branch else None,
            "assigned_to_employee_id": active_assignment.employee_id if active_assignment else None,
            "assigned_to_name": active_assignment.employee.full_name if active_assignment and active_assignment.employee else None,
            "notes": self.notes,
        }


class AssetAssignment(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "asset_assignments"

    id = db.Column(db.Integer, primary_key=True)
    asset_id = db.Column(db.Integer, db.ForeignKey("assets.id", ondelete="CASCADE"), nullable=False, index=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    assigned_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    expected_return_date = db.Column(db.Date)
    returned_at = db.Column(db.DateTime)
    return_condition = db.Column(db.String(50))
    notes = db.Column(db.String(300))
    status = db.Column(db.String(32), nullable=False, default="assigned")  # assigned, returned

    asset = db.relationship("Asset", back_populates="assignments")
    employee = db.relationship("Employee")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "asset_id": self.asset_id,
            "asset_tag": self.asset.asset_tag if self.asset else None,
            "asset_name": self.asset.name if self.asset else None,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "assigned_at": self.assigned_at.isoformat() if self.assigned_at else None,
            "expected_return_date": self.expected_return_date.isoformat() if self.expected_return_date else None,
            "returned_at": self.returned_at.isoformat() if self.returned_at else None,
            "return_condition": self.return_condition,
            "notes": self.notes,
            "status": self.status,
        }


class ExpenseCategory(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "expense_categories"
    __table_args__ = (db.UniqueConstraint("company_id", "code", name="uq_company_exp_cat_code"),)

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    code = db.Column(db.String(32), nullable=False)
    max_limit = db.Column(db.Numeric(12, 2))
    requires_receipt = db.Column(db.Boolean, nullable=False, default=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    description = db.Column(db.String(300))

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "code": self.code,
            "max_limit": float(self.max_limit) if self.max_limit is not None else None,
            "requires_receipt": self.requires_receipt,
            "is_active": self.is_active,
            "description": self.description,
        }


class Expense(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "expenses"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("expense_categories.id", ondelete="RESTRICT"), nullable=False)
    title = db.Column(db.String(180), nullable=False)
    expense_date = db.Column(db.Date, nullable=False, index=True)
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    currency = db.Column(db.String(10), nullable=False, default="INR")
    description = db.Column(db.String(500))
    receipt_file_name = db.Column(db.String(255))
    receipt_file_path = db.Column(db.String(500))
    status = db.Column(db.String(32), nullable=False, default="pending", index=True)  # pending, approved, rejected, reimbursed
    reviewed_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at = db.Column(db.DateTime)
    reviewer_note = db.Column(db.String(300))
    reimbursed_at = db.Column(db.DateTime)

    employee = db.relationship("Employee")
    category = db.relationship("ExpenseCategory")
    reviewer = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "employee_code": self.employee.employee_code if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "category_id": self.category_id,
            "category_name": self.category.name if self.category else None,
            "title": self.title,
            "expense_date": self.expense_date.isoformat() if self.expense_date else None,
            "amount": float(self.amount or 0),
            "currency": self.currency,
            "description": self.description,
            "receipt_file_name": self.receipt_file_name,
            "status": self.status,
            "reviewer_name": self.reviewer.full_name if self.reviewer else None,
            "reviewed_at": self.reviewed_at.isoformat() if self.reviewed_at else None,
            "reviewer_note": self.reviewer_note,
            "reimbursed_at": self.reimbursed_at.isoformat() if self.reimbursed_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class HRRequest(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "hr_requests"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    category = db.Column(db.String(64), nullable=False, default="general")  # certificate, payroll_query, document_update, it_support, policy_query, general
    subject = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=False)
    priority = db.Column(db.String(20), nullable=False, default="normal")  # low, normal, high
    status = db.Column(db.String(32), nullable=False, default="open", index=True)  # open, in_progress, resolved, closed
    assigned_to_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    resolution_note = db.Column(db.Text)
    resolved_at = db.Column(db.DateTime)

    employee = db.relationship("Employee")
    assignee = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "employee_code": self.employee.employee_code if self.employee else None,
            "category": self.category,
            "subject": self.subject,
            "description": self.description,
            "priority": self.priority,
            "status": self.status,
            "assigned_to_user_id": self.assigned_to_user_id,
            "assigned_to_name": self.assignee.full_name if self.assignee else None,
            "resolution_note": self.resolution_note,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class DemoRequest(TimestampMixin, db.Model):
    __tablename__ = "demo_requests"

    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(150), nullable=False)
    email = db.Column(db.String(150), nullable=False, index=True)
    company_name = db.Column(db.String(180), nullable=False)
    phone = db.Column(db.String(20))
    team_size = db.Column(db.String(40))
    preferred_date = db.Column(db.String(64))
    notes = db.Column(db.Text)
    source_button = db.Column(db.String(80))
    recipient_email = db.Column(db.String(150), nullable=False, default="sales@qorolabs.com")
    email_status = db.Column(db.String(32), nullable=False, default="pending_smtp")
    email_error = db.Column(db.String(400))
    sent_at = db.Column(db.DateTime)

    def to_dict(self):
        return {
            "id": self.id,
            "full_name": self.full_name,
            "email": self.email,
            "company_name": self.company_name,
            "phone": self.phone,
            "team_size": self.team_size,
            "preferred_date": self.preferred_date,
            "notes": self.notes,
            "source_button": self.source_button,
            "recipient_email": self.recipient_email,
            "email_status": self.email_status,
            "email_error": self.email_error,
            "sent_at": self.sent_at.isoformat() if self.sent_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
