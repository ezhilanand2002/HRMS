"""Configurable payroll calculation engine (zero hardcoded statutory tax rates)."""
from calendar import monthrange
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from app.models.attendance import Attendance
from app.models.auth import Company
from app.models.employee import Employee
from app.models.leave import LeaveRequest, LeaveType
from app.models.payroll import EmployeeSalary, SalaryComponent


def _q2(val: Decimal | float | int) -> Decimal:
    return Decimal(str(val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compute_salary_structure_totals(basic_salary: Decimal, components_input: list[dict]) -> dict:
    """
    Calculate gross and net salary from configurable salary components.
    Each item in components_input may include:
      component_id, code, name, component_type ('earning'|'deduction'),
      calculation_type ('fixed'|'percentage_of_basic'), value
    """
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


def count_working_days_in_month(company: Company, month: int, year: int) -> int:
    weekday_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    work_days = set(company.work_week_days or ["Mon", "Tue", "Wed", "Thu", "Fri"])
    _, num_days = monthrange(year, month)
    count = 0
    for d in range(1, num_days + 1):
        if weekday_names[date(year, month, d).weekday()] in work_days:
            count += 1
    return max(count, 1)


def compute_employee_monthly_payroll(
    company: Company,
    employee: Employee,
    salary: EmployeeSalary,
    month: int,
    year: int,
    overtime_rate_multiplier: Decimal = Decimal("1.0"),
) -> dict:
    """
    Compute an employee's monthly payroll item using:
    - Configured EmployeeSalary components
    - Attendance records (overtime hours, present days)
    - Approved unpaid leave days
    """
    _, last_day = monthrange(year, month)
    period_start = date(year, month, 1)
    period_end = date(year, month, last_day)

    working_days = count_working_days_in_month(company, month, year)

    att_records = Attendance.query.filter(
        Attendance.company_id == company.id,
        Attendance.employee_id == employee.id,
        Attendance.attendance_date >= period_start,
        Attendance.attendance_date <= period_end,
    ).all()

    total_ot_minutes = sum((a.overtime_minutes or 0) for a in att_records)
    overtime_hours = _q2(Decimal(total_ot_minutes) / Decimal("60"))

    # Approved leaves overlapping the month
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
        days = Decimal(str(lr.total_days or 0))
        if lt and not lt.is_paid:
            unpaid_leave_days += days
        else:
            paid_leave_days += days

    # Present days: if attendance records exist, count them + paid leaves; otherwise assume full working_days minus unpaid leaves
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

    # Overtime pay based on hourly basic rate if overtime_hours > 0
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
