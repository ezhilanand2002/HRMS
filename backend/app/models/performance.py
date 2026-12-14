"""Performance management models."""
from app.extensions import db
from app.models.base import TimestampMixin, TenantMixin


class PerformanceCycle(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "performance_cycles"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)
    status = db.Column(db.String(32), nullable=False, default="active")  # draft, active, closed
    description = db.Column(db.String(400))

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "start_date": self.start_date.isoformat() if self.start_date else None,
            "end_date": self.end_date.isoformat() if self.end_date else None,
            "status": self.status,
            "description": self.description,
        }


class EmployeeGoal(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "employee_goals"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    cycle_id = db.Column(db.Integer, db.ForeignKey("performance_cycles.id", ondelete="SET NULL"), nullable=True, index=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.String(500))
    kpi_metric = db.Column(db.String(150))
    target_value = db.Column(db.String(100))
    achieved_value = db.Column(db.String(100))
    weightage = db.Column(db.Integer, nullable=False, default=25)
    progress_percent = db.Column(db.Integer, nullable=False, default=0)
    status = db.Column(db.String(32), nullable=False, default="in_progress")  # not_started, in_progress, completed, cancelled
    due_date = db.Column(db.Date)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    employee = db.relationship("Employee")
    cycle = db.relationship("PerformanceCycle")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "cycle_id": self.cycle_id,
            "cycle_name": self.cycle.name if self.cycle else None,
            "title": self.title,
            "description": self.description,
            "kpi_metric": self.kpi_metric,
            "target_value": self.target_value,
            "achieved_value": self.achieved_value,
            "weightage": self.weightage,
            "progress_percent": self.progress_percent,
            "status": self.status,
            "due_date": self.due_date.isoformat() if self.due_date else None,
        }


class PerformanceReview(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "performance_reviews"
    __table_args__ = (
        db.UniqueConstraint("company_id", "employee_id", "cycle_id", name="uq_company_emp_perf_cycle"),
    )

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    cycle_id = db.Column(db.Integer, db.ForeignKey("performance_cycles.id", ondelete="CASCADE"), nullable=False, index=True)
    reviewer_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    self_assessment = db.Column(db.Text)
    self_rating = db.Column(db.Numeric(3, 2))
    manager_assessment = db.Column(db.Text)
    manager_rating = db.Column(db.Numeric(3, 2))
    final_rating = db.Column(db.Numeric(3, 2))
    strengths = db.Column(db.Text)
    improvements = db.Column(db.Text)
    status = db.Column(db.String(32), nullable=False, default="pending_self")  # pending_self, pending_manager, finalized
    submitted_at = db.Column(db.DateTime)
    reviewed_at = db.Column(db.DateTime)
    finalized_at = db.Column(db.DateTime)

    employee = db.relationship("Employee")
    cycle = db.relationship("PerformanceCycle")
    reviewer = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "employee_code": self.employee.employee_code if self.employee else None,
            "department_id": self.employee.department_id if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "cycle_id": self.cycle_id,
            "cycle_name": self.cycle.name if self.cycle else None,
            "reviewer_id": self.reviewer_id,
            "reviewer_name": self.reviewer.full_name if self.reviewer else None,
            "self_assessment": self.self_assessment,
            "self_rating": float(self.self_rating) if self.self_rating is not None else None,
            "manager_assessment": self.manager_assessment,
            "manager_rating": float(self.manager_rating) if self.manager_rating is not None else None,
            "final_rating": float(self.final_rating) if self.final_rating is not None else None,
            "strengths": self.strengths,
            "improvements": self.improvements,
            "status": self.status,
            "submitted_at": self.submitted_at.isoformat() if self.submitted_at else None,
            "reviewed_at": self.reviewed_at.isoformat() if self.reviewed_at else None,
            "finalized_at": self.finalized_at.isoformat() if self.finalized_at else None,
        }
