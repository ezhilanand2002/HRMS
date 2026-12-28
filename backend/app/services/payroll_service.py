"""Configurable payroll calculation and authoritative summary engine (Decimal precision, zero hardcoded statutory tax rates)."""
from calendar import monthrange
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from app.extensions import db
from app.models.attendance import Attendance
from app.models.auth import Company
from app.models.employee import Employee
from app.models.leave import LeaveRequest
from app.models.organization import Holiday
from app.models.payroll import EmployeeSalary, PayrollItem, PayrollRun


def _q2(val: Decimal | float | int) -> Decimal:
    return Decimal(str(val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compute_salary_structure_totals(basic_salary: Decimal, components_input: list[dict]) -> dict:
    basic = _q2(basic_salary)
    total_earnings = basic
    total_deductions = Decimal("0.00")
    normalized = []

    for item in components_input or []:
        comp_type = item.get("component_type", "earning")
        calc_type = item.get("calculation_type", "fixed")
        raw_val = Decimal(str(item.get("value", 0) or 0))
        if calc_type == "percentage_of_basic":
            amount = _q2(basic * raw_val / Decimal("100"))
        else:
            amount = _q2(raw_val)

        if comp_type == "earning":
            total_earnings += amount
        elif comp_type == "deduction":
            total_deductions += amount

        normalized.append(
            {
                "component_id": item.get("component_id"),
                "code": item.get("code"),
                "name": item.get("name"),
                "component_type": comp_type,
                "calculation_type": calc_type,
                "configured_value": float(raw_val),
                "amount": float(amount),
            }
        )

    gross = _q2(total_earnings)
    net = _q2(max(Decimal("0.00"), gross - total_deductions))
    return {
        "basic_salary": basic,
        "gross_salary": gross,
        "net_salary": net,
        "total_allowances": _q2(gross - basic),
        "total_deductions": _q2(total_deductions),
        "components_breakdown": normalized,
    }


def count_working_days_in_month(company: Company, month: int, year: int, branch_id: int | None = None) -> int:
    weekday_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    work_days = set(company.work_week_days or ["Mon", "Tue", "Wed", "Thu", "Fri"])
    _, num_days = monthrange(year, month)
    start_d = date(year, month, 1)
    end_d = date(year, month, num_days)
    holiday_dates = {
        h.holiday_date
        for h in Holiday.query.filter(
            Holiday.company_id == company.id,
            Holiday.holiday_date >= start_d,
            Holiday.holiday_date <= end_d,
            Holiday.is_optional.is_(False),
        ).all()
        if (h.branch_id is None or h.branch_id == branch_id)
    }
    count = 0
    for d in range(1, num_days + 1):
        dt = date(year, month, d)
        if weekday_names[dt.weekday()] in work_days and dt not in holiday_dates:
            count += 1
    return max(count, 1)


def _overlap_leave_days_in_month(company: Company, employee: Employee, lr: LeaveRequest, period_start: date, period_end: date) -> Decimal:
    if lr.is_half_day:
        if period_start <= lr.start_date <= period_end:
            return Decimal("0.50")
        return Decimal("0.00")

    overlap_start = max(lr.start_date, period_start)
    overlap_end = min(lr.end_date, period_end)
    if overlap_end < overlap_start:
        return Decimal("0.00")

    if lr.start_date >= period_start and lr.end_date <= period_end:
        return Decimal(str(lr.total_days or 0))

    weekday_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    work_days = set(company.work_week_days or ["Mon", "Tue", "Wed", "Thu", "Fri"])
    holiday_dates = {
        h.holiday_date
        for h in Holiday.query.filter(
            Holiday.company_id == company.id,
            Holiday.holiday_date >= overlap_start,
            Holiday.holiday_date <= overlap_end,
            Holiday.is_optional.is_(False),
        ).all()
        if (h.branch_id is None or h.branch_id == employee.branch_id)
    }
    cnt = 0
    cur = overlap_start
    while cur <= overlap_end:
        if weekday_names[cur.weekday()] in work_days and cur not in holiday_dates:
            cnt += 1
        cur += timedelta(days=1)
    return Decimal(cnt)


def compute_employee_monthly_payroll(
    company: Company,
    employee: Employee,
    salary: EmployeeSalary,
    month: int,
    year: int,
    overtime_rate_multiplier: Decimal = Decimal("1.0"),
) -> dict:
    _, last_day = monthrange(year, month)
    period_start = date(year, month, 1)
    period_end = date(year, month, last_day)

    working_days = count_working_days_in_month(company, month, year, employee.branch_id)

    att_records = Attendance.query.filter(
        Attendance.company_id == company.id,
        Attendance.employee_id == employee.id,
        Attendance.attendance_date >= period_start,
        Attendance.attendance_date <= period_end,
    ).all()

    total_ot_minutes = sum((a.overtime_minutes or 0) for a in att_records)
    overtime_hours = _q2(Decimal(total_ot_minutes) / Decimal("60"))

    approved_leaves = LeaveRequest.query.filter(
        LeaveRequest.company_id == company.id,
        LeaveRequest.employee_id == employee.id,
        LeaveRequest.status == "approved",
        LeaveRequest.start_date <= period_end,
        LeaveRequest.end_date >= period_start,
    ).all()

    paid_leave_days = Decimal("0.00")
    unpaid_leave_days = Decimal("0.00")
    for lr in approved_leaves:
        lt = lr.leave_type
        days = _overlap_leave_days_in_month(company, employee, lr, period_start, period_end)
        if lt and not lt.is_paid:
            unpaid_leave_days += days
        else:
            paid_leave_days += days

    if att_records:
        recorded_present = sum(
            Decimal("0.5") if a.status == "half_day" else (Decimal("1.0") if a.status == "present" else Decimal("0.0"))
            for a in att_records
        )
        present_days = min(Decimal(working_days), recorded_present + paid_leave_days)
    else:
        present_days = max(Decimal("0.00"), Decimal(working_days) - unpaid_leave_days)

    basic = _q2(salary.basic_salary)
    earnings = [{"name": "Basic Salary", "code": "BASIC", "amount": float(basic)}]
    deductions = []

    total_allowances = Decimal("0.00")
    configured_deductions = Decimal("0.00")

    for comp in salary.components_breakdown or []:
        amt = _q2(comp.get("amount", 0))
        if comp.get("component_type") == "earning":
            total_allowances += amt
            earnings.append({"name": comp.get("name"), "code": comp.get("code"), "amount": float(amt)})
        elif comp.get("component_type") == "deduction":
            configured_deductions += amt
            deductions.append({"name": comp.get("name"), "code": comp.get("code"), "amount": float(amt)})

    base_gross = basic + total_allowances
    per_day_rate = base_gross / Decimal(working_days)
    unpaid_leave_deduction = _q2(min(base_gross, per_day_rate * unpaid_leave_days))
    if unpaid_leave_deduction > 0:
        deductions.append(
            {
                "name": f"Unpaid Leave ({float(unpaid_leave_days)}d)",
                "code": "LWP",
                "amount": float(unpaid_leave_deduction),
            }
        )

    hourly_rate = basic / Decimal(working_days * 8)
    overtime_pay = _q2(overtime_hours * hourly_rate * overtime_rate_multiplier)
    if overtime_pay > 0:
        earnings.append(
            {
                "name": f"Overtime ({float(overtime_hours)}h)",
                "code": "OT",
                "amount": float(overtime_pay),
            }
        )

    gross_pay = _q2(base_gross + overtime_pay)
    total_deductions = _q2(configured_deductions + unpaid_leave_deduction)
    net_pay = _q2(max(Decimal("0.00"), gross_pay - total_deductions))

    return {
        "working_days": working_days,
        "present_days": _q2(present_days),
        "paid_leave_days": _q2(paid_leave_days),
        "unpaid_leave_days": _q2(unpaid_leave_days),
        "overtime_hours": overtime_hours,
        "basic_salary": basic,
        "total_allowances": _q2(total_allowances),
        "total_deductions": total_deductions,
        "unpaid_leave_deduction": unpaid_leave_deduction,
        "overtime_pay": overtime_pay,
        "gross_pay": gross_pay,
        "net_pay": net_pay,
        "earnings_breakdown": earnings,
        "deductions_breakdown": deductions,
    }


def get_authoritative_payroll_totals(
    company_id: int,
    month: int | None = None,
    year: int | None = None,
    department_id: int | None = None,
) -> list[dict]:
    """
    Single authoritative Decimal calculation for payroll totals used by Dashboard KPI,
    Payroll Overview chart, Payroll Reports, and Payroll Runs so Admin and Payroll Finance
    always see identical figures for the exact same company, period, and department scope.
    """
    q = PayrollRun.query.filter_by(company_id=company_id)
    if year:
        q = q.filter(PayrollRun.year == year)
    if month:
        q = q.filter(PayrollRun.month == month)
    runs = q.order_by(PayrollRun.year.asc(), PayrollRun.month.asc()).all()

    results = []
    for run in runs:
        if department_id:
            items = (
                PayrollItem.query.join(Employee, PayrollItem.employee_id == Employee.id)
                .filter(
                    PayrollItem.company_id == company_id,
                    PayrollItem.payroll_run_id == run.id,
                    Employee.department_id == department_id,
                )
                .all()
            )
            gross = _q2(sum((Decimal(str(i.gross_pay or 0)) for i in items), Decimal("0.00")))
            deductions = _q2(sum((Decimal(str(i.total_deductions or 0)) for i in items), Decimal("0.00")))
            net = _q2(sum((Decimal(str(i.net_pay or 0)) for i in items), Decimal("0.00")))
            emp_count = len(items)
        else:
            # Re-aggregate from PayrollItem with Decimal arithmetic to guarantee zero drift with PayrollRun
            items = PayrollItem.query.filter_by(company_id=company_id, payroll_run_id=run.id).all()
            if items:
                gross = _q2(sum((Decimal(str(i.gross_pay or 0)) for i in items), Decimal("0.00")))
                deductions = _q2(sum((Decimal(str(i.total_deductions or 0)) for i in items), Decimal("0.00")))
                net = _q2(sum((Decimal(str(i.net_pay or 0)) for i in items), Decimal("0.00")))
                emp_count = len(items)
            else:
                gross = _q2(run.total_gross or 0)
                deductions = _q2(run.total_deductions or 0)
                net = _q2(run.total_net or 0)
                emp_count = run.total_employees

        results.append(
            {
                "id": run.id,
                "run_code": run.run_code,
                "month": run.month,
                "year": run.year,
                "status": run.status,
                "total_employees": emp_count,
                "total_gross": float(gross),
                "total_deductions": float(deductions),
                "total_net": float(net),
                "total_gross_dec": gross,
                "total_deductions_dec": deductions,
                "total_net_dec": net,
            }
        )
    return results
