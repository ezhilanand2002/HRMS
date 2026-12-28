"""Reports, Analytics, and Interactive Dashboard data routes (single-source-of-truth DB queries)."""
from calendar import month_abbr, month_name, monthrange
from datetime import date
from decimal import Decimal
from flask import Blueprint, jsonify, request
from sqlalchemy.orm import joinedload
from app.extensions import db
from app.middleware.auth import (
    MANAGEMENT_ROLES,
    ROLE_COMPANY_ADMIN,
    ROLE_HR_MANAGER,
    ROLE_MANAGER,
    ROLE_PAYROLL_FINANCE,
    get_current_user,
    require_auth,
    require_roles,
)
from app.models.auth import Company
from app.models.employee import Employee
from app.models.operations import Candidate, RecruitmentJob
from app.models.organization import Department
from app.models.performance import PerformanceCycle, PerformanceReview
from app.services.attendance_service import compute_attendance_range_summary, get_month_attendance_summary
from app.services.leave_service import get_leave_summary
from app.services.payroll_service import get_authoritative_payroll_totals
from app.utils.helpers import company_today, paginate_query

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


@reports_bp.get("/dashboard")
@require_auth
def dashboard_analytics():
    """
    Real-time interactive dashboard KPIs and Recharts datasets.
    Uses single authoritative service functions shared with Attendance, Leave, and Payroll modules.
    """
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    today = company_today(company)

    month = request.args.get("month", type=int) or today.month
    year = request.args.get("year", type=int) or today.year
    dept_id = request.args.get("department_id", type=int)
    att_status = (request.args.get("attendance_status") or "").strip()
    leave_status = (request.args.get("leave_status") or "").strip()

    emp_query = (
        Employee.query.options(joinedload(Employee.department), joinedload(Employee.designation))
        .filter_by(company_id=company.id)
    )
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

    # Year-aware headcount summary (#16): for selected historical/future year evaluate at Dec 31 (or today for current year)
    as_of_date = today if year == today.year else date(year, 12, 31)
    year_employees = [
        e for e in employees
        if (not e.joining_date or e.joining_date <= as_of_date)
        and (not e.exit_date or e.exit_date >= date(year, 1, 1))
    ]
    total_employees = len(year_employees)
    active_employees = sum(
        1
        for e in year_employees
        if e.employment_status in ("active", "probation")
        and (not e.exit_date or e.exit_date > as_of_date)
    )
    emp_ids = [e.id for e in employees]

    # Single authoritative attendance calculation for Today (#14, #17, #18)
    today_att_summary = compute_attendance_range_summary(company, employees, today, today)
    today_bucket = today_att_summary["days"][0] if today_att_summary["days"] else {"present": 0, "on_leave": 0, "absent": 0, "late": 0}
    present_today = today_bucket["present"]
    on_leave_today = today_bucket["on_leave"]
    absent_today = today_bucket["absent"]

    # Monthly attendance trend for selected month & year (#14, #16, #17)
    month_att = get_month_attendance_summary(company, employees, year, month, status_filter=att_status)
    attendance_trend = month_att["days"]

    # Single authoritative leave summary filtered by selected year & leave_status (#15, #16)
    leave_summary_all = get_leave_summary(company.id, emp_ids, year=year)
    leave_summary_filtered = get_leave_summary(company.id, emp_ids, year=year, status_filter=leave_status)
    pending_leaves = leave_summary_all["counts"]["pending"]
    leave_statistics = leave_summary_filtered["by_type"]

    # Authoritative Decimal Monthly Payroll KPI + Payroll Overview (#16, #29, #31)
    monthly_payroll_total = None
    payroll_overview = []
    if user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE):
        period_runs = get_authoritative_payroll_totals(company.id, month=month, year=year, department_id=dept_id)
        if period_runs:
            monthly_payroll_total = float(sum((r["total_net_dec"] for r in period_runs), Decimal("0.00")))
        else:
            monthly_payroll_total = 0.0

        year_runs = get_authoritative_payroll_totals(company.id, year=year, department_id=dept_id)
        for r in year_runs:
            payroll_overview.append(
                {
                    "period": f"{month_abbr[r['month']]} {r['year']}",
                    "month": r["month"],
                    "month_name": month_name[r["month"]],
                    "year": r["year"],
                    "gross": r["total_gross"],
                    "deductions": r["total_deductions"],
                    "net": r["total_net"],
                }
            )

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

    # Department Employee Distribution (year-aware active roster #9, #16)
    depts = Department.query.filter_by(company_id=company.id, is_active=True).all()
    dept_distribution = []
    for d in depts:
        cnt = sum(
            1
            for e in year_employees
            if e.department_id == d.id and e.employment_status in ("active", "probation")
        )
        if cnt > 0:
            dept_distribution.append({"name": d.name, "value": cnt, "code": d.code})

    # Performance Ratings by Department (filtered by selected year's cycles #16)
    year_start = date(year, 1, 1)
    year_end = date(year, 12, 31)
    perf_query = (
        PerformanceReview.query.options(joinedload(PerformanceReview.employee).joinedload(Employee.department))
        .join(PerformanceCycle, PerformanceReview.cycle_id == PerformanceCycle.id)
        .filter(
            PerformanceReview.company_id == company.id,
            PerformanceCycle.start_date <= year_end,
            PerformanceCycle.end_date >= year_start,
        )
    )
    if emp_ids:
        perf_query = perf_query.filter(PerformanceReview.employee_id.in_(emp_ids))
    else:
        perf_query = perf_query.filter(db.false())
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

    # Employee Growth across full calendar months of selected year (#16)
    employee_growth = []
    for m in range(1, 13):
        _, m_last = monthrange(year, m)
        cutoff = date(year, m, m_last)
        headcount = sum(
            1
            for e in employees
            if e.joining_date and e.joining_date <= cutoff and (not e.exit_date or e.exit_date > cutoff)
        )
        new_hires = sum(
            1 for e in employees if e.joining_date and e.joining_date.year == year and e.joining_date.month == m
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
                "leave_counts": leave_summary_all["counts"],
                "attendance_period_totals": month_att["totals"],
                "monthly_payroll": monthly_payroll_total,
                "upcoming_birthdays": upcoming_birthdays[:5],
                "upcoming_anniversaries": upcoming_anniversaries[:5],
                "today": today.isoformat(),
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
    """Department, Attendance, Leave, Performance, Payroll, and Recruitment analytical reports."""
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    today = company_today(company)
    report_type = request.args.get("type", "department")
    dept_id = request.args.get("department_id", type=int)
    month = request.args.get("month", type=int) or today.month
    year = request.args.get("year", type=int) or today.year

    if report_type == "employee":
        q = (
            Employee.query.options(joinedload(Employee.department), joinedload(Employee.designation), joinedload(Employee.branch))
            .filter_by(company_id=company.id)
        )
        if dept_id:
            q = q.filter_by(department_id=dept_id)
        q = q.order_by(Employee.employee_code.asc())
        res = paginate_query(q, serializer=lambda e: e.to_dict(include_sensitive=False), default_per_page=25)
        return jsonify({"type": "employee", **res}), 200

    if report_type == "attendance":
        emp_q = Employee.query.options(joinedload(Employee.department)).filter_by(company_id=company.id)
        if dept_id:
            emp_q = emp_q.filter_by(department_id=dept_id)
        emps = emp_q.all()
        by_dept = {}
        # Group employees by department and compute via single authoritative summary service (#14, #17, #19)
        emps_by_dept: dict[str, list[Employee]] = {}
        for e in emps:
            d_name = e.department.name if e.department else "Unassigned"
            emps_by_dept.setdefault(d_name, []).append(e)

        for d_name, d_emps in sorted(emps_by_dept.items()):
            summary = get_month_attendance_summary(company, d_emps, year, month)
            totals = summary["totals"]
            by_dept[d_name] = {
                "department": d_name,
                "month": month_name[month],
                "year": year,
                "present": totals["present"],
                "late": totals["late"],
                "absent": totals["absent"],
                "on_leave": totals["on_leave"],
            }
        return jsonify({"type": "attendance", "month": month, "month_name": month_name[month], "year": year, "items": list(by_dept.values())}), 200

    if report_type == "leave":
        emp_q = Employee.query.options(joinedload(Employee.department)).filter_by(company_id=company.id)
        if dept_id:
            emp_q = emp_q.filter_by(department_id=dept_id)
        emps = emp_q.all()
        emps_by_dept: dict[str, list[int]] = {}
        for e in emps:
            d_name = e.department.name if e.department else "Unassigned"
            emps_by_dept.setdefault(d_name, []).append(e.id)

        use_month = request.args.get("month", type=int)
        items = []
        for d_name, d_emp_ids in sorted(emps_by_dept.items()):
            ls = get_leave_summary(company.id, d_emp_ids, year=year, month=use_month)
            items.append(
                {
                    "department": d_name,
                    "requests": ls["counts"]["total"],
                    "approved": ls["counts"]["approved"],
                    "approved_days": ls["days"]["approved"],
                    "pending": ls["counts"]["pending"],
                    "rejected": ls["counts"]["rejected"],
                }
            )
        return jsonify({"type": "leave", "year": year, "month": use_month, "items": items}), 200

    if report_type == "payroll":
        if not user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE):
            return jsonify({"error": "Forbidden: payroll reports require Payroll/Finance or Admin role."}), 403
        runs = get_authoritative_payroll_totals(company.id, year=year, department_id=dept_id)
        items = [
            {
                "id": r["id"],
                "run_code": r["run_code"],
                "month": r["month"],
                "month_name": month_name[r["month"]],
                "year": r["year"],
                "period": f"{month_name[r['month']]} {r['year']}",
                "total_employees": r["total_employees"],
                "total_gross": r["total_gross"],
                "total_deductions": r["total_deductions"],
                "total_net": r["total_net"],
                "status": r["status"],
            }
            for r in runs
        ]
        return jsonify({"type": "payroll", "year": year, "items": items}), 200

    if report_type == "performance":
        year_start = date(year, 1, 1)
        year_end = date(year, 12, 31)
        q = (
            PerformanceReview.query.options(joinedload(PerformanceReview.employee), joinedload(PerformanceReview.cycle))
            .join(Employee, PerformanceReview.employee_id == Employee.id)
            .join(PerformanceCycle, PerformanceReview.cycle_id == PerformanceCycle.id)
            .filter(
                PerformanceReview.company_id == company.id,
                PerformanceCycle.start_date <= year_end,
                PerformanceCycle.end_date >= year_start,
            )
        )
        if dept_id:
            q = q.filter(Employee.department_id == dept_id)
        res = paginate_query(q, default_per_page=25)
        return jsonify({"type": "performance", **res}), 200

    if report_type == "recruitment":
        jobs = RecruitmentJob.query.filter_by(company_id=company.id).all()
        cands = Candidate.query.filter_by(company_id=company.id).all()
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
    depts = Department.query.options(joinedload(Department.employees)).filter_by(company_id=company.id).all()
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
