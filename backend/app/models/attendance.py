"""Attendance and AttendanceCorrection models."""
from app.extensions import db
from app.models.base import TimestampMixin, TenantMixin


class Attendance(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "attendance"
    __table_args__ = (
        db.UniqueConstraint("company_id", "employee_id", "attendance_date", name="uq_company_emp_att_date"),
    )

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    attendance_date = db.Column(db.Date, nullable=False, index=True)
    check_in_time = db.Column(db.DateTime)
    check_out_time = db.Column(db.DateTime)
    work_minutes = db.Column(db.Integer, nullable=False, default=0)
    overtime_minutes = db.Column(db.Integer, nullable=False, default=0)
    late_minutes = db.Column(db.Integer, nullable=False, default=0)
    early_departure_minutes = db.Column(db.Integer, nullable=False, default=0)
    status = db.Column(db.String(32), nullable=False, default="present", index=True)  # present, absent, half_day, on_leave, holiday, weekend
    check_in_note = db.Column(db.String(255))
    check_out_note = db.Column(db.String(255))
    check_in_location = db.Column(db.String(150))
    is_regularized = db.Column(db.Boolean, nullable=False, default=False)

    employee = db.relationship("Employee")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_code": self.employee.employee_code if self.employee else None,
            "employee_name": self.employee.full_name if self.employee else None,
            "department_id": self.employee.department_id if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "attendance_date": self.attendance_date.isoformat() if self.attendance_date else None,
            "check_in_time": self.check_in_time.isoformat() if self.check_in_time else None,
            "check_out_time": self.check_out_time.isoformat() if self.check_out_time else None,
            "work_minutes": self.work_minutes,
            "work_hours": round((self.work_minutes or 0) / 60.0, 2),
            "overtime_minutes": self.overtime_minutes,
            "overtime_hours": round((self.overtime_minutes or 0) / 60.0, 2),
            "late_minutes": self.late_minutes,
            "early_departure_minutes": self.early_departure_minutes,
            "status": self.status,
            "check_in_note": self.check_in_note,
            "check_out_note": self.check_out_note,
            "check_in_location": self.check_in_location,
            "is_regularized": self.is_regularized,
        }


class AttendanceCorrection(TimestampMixin, TenantMixin, db.Model):
    __tablename__ = "attendance_corrections"

    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    attendance_id = db.Column(db.Integer, db.ForeignKey("attendance.id", ondelete="SET NULL"), nullable=True)
    attendance_date = db.Column(db.Date, nullable=False, index=True)
    requested_check_in = db.Column(db.DateTime, nullable=False)
    requested_check_out = db.Column(db.DateTime, nullable=False)
    reason = db.Column(db.String(400), nullable=False)
    status = db.Column(db.String(32), nullable=False, default="pending", index=True)  # pending, approved, rejected
    reviewed_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at = db.Column(db.DateTime)
    reviewer_note = db.Column(db.String(300))

    employee = db.relationship("Employee")
    reviewer = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "employee_id": self.employee_id,
            "employee_name": self.employee.full_name if self.employee else None,
            "employee_code": self.employee.employee_code if self.employee else None,
            "department_name": self.employee.department.name if self.employee and self.employee.department else None,
            "attendance_id": self.attendance_id,
            "attendance_date": self.attendance_date.isoformat() if self.attendance_date else None,
            "requested_check_in": self.requested_check_in.isoformat() if self.requested_check_in else None,
            "requested_check_out": self.requested_check_out.isoformat() if self.requested_check_out else None,
            "reason": self.reason,
            "status": self.status,
            "reviewed_by": self.reviewed_by,
            "reviewer_name": self.reviewer.full_name if self.reviewer else None,
            "reviewed_at": self.reviewed_at.isoformat() if self.reviewed_at else None,
            "reviewer_note": self.reviewer_note,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
