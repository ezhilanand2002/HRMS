"""Reports, Analytics, and Interactive Dashboard data routes (all backed by real DB queries)."""
from calendar import month_abbr
from datetime import date, timedelta
from flask import Blueprint, jsonify, request
from app.extensions import db
from app.middleware.auth import (
    HR_AND_ADMIN,
    MANAGEMENT_ROLES,
    PAYROLL_ROLES,
    ROLE_COMPANY_ADMIN,
    ROLE_HR_MANAGER,
    ROLE_MANAGER,
    ROLE_PAYROLL_FINANCE,
    get_current_user,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.attendance import Attendance
from app.models.employee import Employee
from app.models.leave import LeaveRequest
from app.models.operations import Candidate, RecruitmentJob
from app.models.organization import Department
from app.models.payroll import PayrollRun
from app.models.performance import EmployeeGoal, PerformanceReview
from app.utils.helpers import parse_date

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


@reports_bp.get("/dashboard")
@require_auth
def dashboard_analytics():
    """
    Real-time interactive dashboard KPIs and 6 Recharts datasets.
    Supports filters: month, year, department_id, attendance_status, leave_status, start_date, end_date.
    """
    user = get_current_user()
    company_id = user.company_id
    today = date.today()

    month = request.args.get("month", type=int) or today.month
    year = request.args.get("year", type=int) or today.year
    dept_id = request.args.get("department_id", type=int)
    att_status = (request.args.get("attendance_status") or "").strip()
    leave_status = (request.args.get("leave_status") or "").strip()

    emp_query = Employee.query.filter_by(company_id=company_id)
    if dept_id:
        emp_query = emp_query.filter_by(department_id=dept_id)
    if not user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE):
        if user.has_any_role(ROLE_MANAGER) and user.employee:
            emp_query = emp_query.filter(
                db.or_(Employee.id == user.employee.id, Employee.reporting_manager_id == user.employee.id)
            )
        elif user.employee:
            emp_query = emp_query.filter(Employee.id == user.employee.id)

    employees = emp_query.all()
    emp_ids = [e.id for e in employees]

    total_employees = len(employees)
    active_employees = sum(1 for e in employees if e.employment_status in ("active", "probation"))

    # Today's attendance & leaves
    if emp_ids:
        today_att = Attendance.query.filter(
            Attendance.company_id == company_id,
            Attendance.attendance_date == today,
            Attendance.employee_id.in_(emp_ids),
        ).all()
        present_today = sum(1 for a in today_att if a.status in ("present", "half_day"))

        on_leave_today = LeaveRequest.query.filter(
            LeaveRequest.company_id == company_id,
            LeaveRequest.employee_id.in_(emp_ids),
            LeaveRequest.status == "approved",
            LeaveRequest.start_date <= today,
            LeaveRequest.end_date >= today,
        ).count()

        pending_leaves = LeaveRequest.query.filter(
            LeaveRequest.company_id == company_id,
            LeaveRequest.employee_id.in_(emp_ids),
            LeaveRequest.status == "pending",
        ).count()
    else:
        present_today = 0
        on_leave_today = 0
        pending_leaves = 0

    absent_today = max(0, active_employees - present_today - on_leave_today)

    # Monthly Payroll KPI (only visible to Admin / Payroll)
    monthly_payroll_total = None
    if user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE):
        pr = PayrollRun.query.filter_by(company_id=company_id, month=month, year=year).first()
        if not pr:
            pr = (
                PayrollRun.query.filter_by(company_id=company_id)
                .order_by(PayrollRun.year.desc(), PayrollRun.month.desc())
                .first()
            )
        monthly_payroll_total = float(pr.total_net) if pr else 0.0

    # Upcoming Birthdays & Work Anniversaries (next 30 days)
    upcoming_birthdays = []
    upcoming_anniversaries = []
    for e in employees:
        if e.employment_status not in ("active", "probation"):
            continue
        if e.date_of_birth:
            try:
                bday = e.date_of_birth.replace(year=today.year)
            except ValueError:
                bday = e.date_of_birth.replace(year=today.year, day=28)
            if bday < today:
                try:
                    bday = bday.replace(year=today.year + 1)
                except ValueError:
                    bday = bday.replace(year=today.year + 1, day=28)
            if 0 <= (bday - today).days <= 30:
                upcoming_birthdays.append(
                    {"employee_id": e.id, "name": e.full_name, "date": bday.isoformat(), "department": e.department.name if e.department else ""}
                )
        if e.joining_date and e.joining_date.year < today.year:
            try:
                anniv = e.joining_date.replace(year=today.year)
            except ValueError:
                anniv = e.joining_date.replace(year=today.year, day=28)
            if anniv < today:
                try:
                    anniv = anniv.replace(year=today.year + 1)
                except ValueError:
                    anniv = anniv.replace(year=today.year + 1, day=28)
            if 0 <= (anniv - today).days <= 30:
                upcoming_anniversaries.append(
                    {
                        "employee_id": e.id,
                        "name": e.full_name,
                        "date": anniv.isoformat(),
                        "years": anniv.year - e.joining_date.year,
                        "department": e.department.name if e.department else "",
                    }
                )

    # Chart 1: Monthly Attendance Trend (daily/weekly for selected month & year)
    att_query = Attendance.query.filter(
        Attendance.company_id == company_id,
        db.extract("year", Attendance.attendance_date) == year,
        db.extract("month", Attendance.attendance_date) == month,
    )
    if emp_ids:
        att_query = att_query.filter(Attendance.employee_id.in_(emp_ids))
    if att_status:
        att_query = att_query.filter(Attendance.status == att_status)
    month_atts = att_query.order_by(Attendance.attendance_date.asc()).all()

    att_by_day = {}
    for a in month_atts:
        d_str = a.attendance_date.strftime("%d %b")
        bucket = att_by_day.setdefault(d_str, {"date": d_str, "present": 0, "late": 0, "absent": 0})
        if a.status in ("present", "half_day"):
            bucket["present"] += 1
        if (a.late_minutes or 0) > 0:
            bucket["late"] += 1
        if a.status == "absent":
            bucket["absent"] += 1
    attendance_trend = list(att_by_day.values())

    # Chart 2: Department Employee Distribution
    depts = Department.query.filter_by(company_id=company_id, is_active=True).all()
    dept_distribution = []
    for d in depts:
        cnt = sum(1 for e in employees if e.department_id == d.id and e.employment_status in ("active", "probation"))
        if cnt > 0:
            dept_distribution.append({"name": d.name, "value": cnt, "code": d.code})

    # Chart 3: Leave Statistics by Type & Status
    lr_query = LeaveRequest.query.filter(
        LeaveRequest.company_id == company_id,
        db.extract("year", LeaveRequest.start_date) == year,
    )
    if emp_ids:
        lr_query = lr_query.filter(LeaveRequest.employee_id.in_(emp_ids))
    if leave_status:
        lr_query = lr_query.filter(LeaveRequest.status == leave_status)
    leave_reqs = lr_query.all()

    leave_by_type = {}
    for lr in leave_reqs:
        t_name = lr.leave_type.name if lr.leave_type else "Other"
        bucket = leave_by_type.setdefault(t_name, {"name": t_name, "approved": 0, "pending": 0, "rejected": 0})
        if lr.status in ("approved", "pending", "rejected"):
            bucket[lr.status] += float(lr.total_days or 0)
    leave_statistics = list(leave_by_type.values())

    # Chart 4: Payroll Overview (last 6 runs)
    payroll_overview = []
    if user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE):
        runs = (
            PayrollRun.query.filter_by(company_id=company_id, year=year)
            .order_by(PayrollRun.month.asc())
            .all()
        )
        for r in runs:
            payroll_overview.append(
                {
                    "period": f"{month_abbr[r.month]} {r.year}",
                    "gross": float(r.total_gross or 0),
                    "deductions": float(r.total_deductions or 0),
                    "net": float(r.total_net or 0),
                }
            )

    # Chart 5: Employee Performance Ratings by Department
    perf_query = PerformanceReview.query.filter_by(company_id=company_id)
    if emp_ids:
        perf_query = perf_query.filter(PerformanceReview.employee_id.in_(emp_ids))
    reviews = perf_query.all()
    perf_by_dept = {}
    for rev in reviews:
        rating = rev.final_rating or rev.manager_rating or rev.self_rating
        if rating is None:
            continue
        d_name = rev.employee.department.name if rev.employee and rev.employee.department else "General"
        bucket = perf_by_dept.setdefault(d_name, {"department": d_name, "sum": 0.0, "count": 0})
        bucket["sum"] += float(rating)
        bucket["count"] += 1
    performance_summary = [
        {"department": k, "avg_rating": round(v["sum"] / v["count"], 2), "reviews": v["count"]}
        for k, v in perf_by_dept.items()
    ]

    # Chart 6: Employee Growth (cumulative headcount by month in selected year)
    all_company_emps = Employee.query.filter_by(company_id=company_id).all()
    if dept_id:
        all_company_emps = [e for e in all_company_emps if e.department_id == dept_id]
    employee_growth = []
    for m in range(1, 13):
        cutoff = date(year, m, 28)
        headcount = sum(
            1
            for e in all_company_emps
            if e.joining_date and e.joining_date <= cutoff and (not e.exit_date or e.exit_date > cutoff)
        )
        new_hires = sum(
            1 for e in all_company_emps if e.joining_date and e.joining_date.year == year and e.joining_date.month == m
        )
        employee_growth.append({"month": month_abbr[m], "headcount": headcount, "new_hires": new_hires})

    return jsonify(
        {
            "filters": {"month": month, "year": year, "department_id": dept_id},
            "summary": {
                "total_employees": total_employees,
                "active_employees": active_employees,
                "on_leave_today": on_leave_today,
                "present_today": present_today,
                "absent_today": absent_today,
                "pending_leave_approvals": pending_leaves,
                "monthly_payroll": monthly_payroll_total,
                "upcoming_birthdays": upcoming_birthdays[:5],
                "upcoming_anniversaries": upcoming_anniversaries[:5],
            },
            "charts": {
                "attendance_trend": attendance_trend,
                "department_distribution": dept_distribution,
                "leave_statistics": leave_statistics,
                "payroll_overview": payroll_overview,
                "performance_summary": performance_summary,
                "employee_growth": employee_growth,
            },
        }
    ), 200


@reports_bp.get("/summary")
@require_roles(*MANAGEMENT_ROLES, ROLE_PAYROLL_FINANCE)
def module_reports():
    """Department, Attendance, Leave, Performance, Payroll, and Recruitment analytical report."""
    user = get_current_user()
    company_id = user.company_id
    report_type = request.args.get("type", "department")
    dept_id = request.args.get("department_id", type=int)
    month = request.args.get("month", type=int) or date.today().month
    year = request.args.get("year", type=int) or date.today().year

    if report_type == "employee":
        q = Employee.query.filter_by(company_id=company_id)
        if dept_id:
            q = q.filter_by(department_id=dept_id)
        return jsonify({"type": "employee", "items": [e.to_dict(include_sensitive=False) for e in q.all()]}), 200

    if report_type == "attendance":
        q = Attendance.query.join(Employee, Attendance.employee_id == Employee.id).filter(
            Attendance.company_id == company_id,
            db.extract("year", Attendance.attendance_date) == year,
            db.extract("month", Attendance.attendance_date) == month,
        )
        if dept_id:
            q = q.filter(Employee.department_id == dept_id)
        rows = q.all()
        by_dept = {}
        for r in rows:
            d_name = r.employee.department.name if r.employee and r.employee.department else "Unassigned"
            b = by_dept.setdefault(d_name, {"department": d_name, "present": 0, "late": 0, "absent": 0, "total_hours": 0.0})
            if r.status in ("present", "half_day"):
                b["present"] += 1
            if (r.late_minutes or 0) > 0:
                b["late"] += 1
            if r.status == "absent":
                b["absent"] += 1
            b["total_hours"] = round(b["total_hours"] + (r.work_minutes or 0) / 60.0, 2)
        return jsonify({"type": "attendance", "items": list(by_dept.values())}), 200

    if report_type == "leave":
        q = LeaveRequest.query.join(Employee, LeaveRequest.employee_id == Employee.id).filter(
            LeaveRequest.company_id == company_id,
            db.extract("year", LeaveRequest.start_date) == year,
        )
        if dept_id:
            q = q.filter(Employee.department_id == dept_id)
        rows = q.all()
        by_dept = {}
        for r in rows:
            d_name = r.employee.department.name if r.employee and r.employee.department else "Unassigned"
            b = by_dept.setdefault(d_name, {"department": d_name, "requests": 0, "approved_days": 0.0, "pending": 0, "rejected": 0})
            b["requests"] += 1
            if r.status == "approved":
                b["approved_days"] += float(r.total_days or 0)
            elif r.status == "pending":
                b["pending"] += 1
            elif r.status == "rejected":
                b["rejected"] += 1
        return jsonify({"type": "leave", "items": list(by_dept.values())}), 200

    if report_type == "payroll":
        if not user.has_any_role(*PAYROLL_ROLES):
            return jsonify({"error": "Forbidden: payroll reports require Payroll/Finance or Admin role."}), 403
        runs = PayrollRun.query.filter_by(company_id=company_id, year=year).order_by(PayrollRun.month.asc()).all()
        return jsonify({"type": "payroll", "items": [r.to_dict() for r in runs]}), 200

    if report_type == "performance":
        q = PerformanceReview.query.join(Employee, PerformanceReview.employee_id == Employee.id).filter(
            PerformanceReview.company_id == company_id
        )
        if dept_id:
            q = q.filter(Employee.department_id == dept_id)
        return jsonify({"type": "performance", "items": [r.to_dict() for r in q.all()]}), 200

    if report_type == "recruitment":
        jobs = RecruitmentJob.query.filter_by(company_id=company_id).all()
        cands = Candidate.query.filter_by(company_id=company_id).all()
        stages = {}
        for c in cands:
            stages[c.stage] = stages.get(c.stage, 0) + 1
        return jsonify(
            {
                "type": "recruitment",
                "items": [j.to_dict() for j in jobs],
                "pipeline_stages": [{"stage": k, "count": v} for k, v in stages.items()],
            }
        ), 200

    # Default: department report
    depts = Department.query.filter_by(company_id=company_id).all()
    items = []
    for d in depts:
        active_cnt = sum(1 for e in d.employees if e.employment_status in ("active", "probation"))
        items.append(
            {
                "id": d.id,
                "name": d.name,
                "code": d.code,
                "active_employees": active_cnt,
                "total_employees": len(d.employees),
                "is_active": d.is_active,
            }
        )
    return jsonify({"type": "department", "items": items}), 200
