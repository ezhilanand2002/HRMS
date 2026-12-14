"""Leave balance calculation, policy checks, and workflow service."""
from datetime import date, timedelta
from decimal import Decimal
from app.extensions import db
from app.models.auth import Company
from app.models.leave import LeaveBalance, LeavePolicy, LeaveRequest, LeaveType
from app.models.organization import Holiday


WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def calculate_leave_days(
    company: Company,
    start_date: date,
    end_date: date,
    is_half_day: bool = False,
    branch_id: int | None = None,
) -> float:
    """Calculate working leave days excluding company non-working days and public holidays."""
    if is_half_day:
        return 0.5

    work_days = set(company.work_week_days or ["Mon", "Tue", "Wed", "Thu", "Fri"])
    holiday_dates = {
        h.holiday_date
        for h in Holiday.query.filter(
            Holiday.company_id == company.id,
            Holiday.holiday_date >= start_date,
            Holiday.holiday_date <= end_date,
            Holiday.is_optional.is_(False),
        ).all()
        if (h.branch_id is None or h.branch_id == branch_id)
    }

    days_count = 0
    cur = start_date
    while cur <= end_date:
        day_name = WEEKDAY_NAMES[cur.weekday()]
        if day_name in work_days and cur not in holiday_dates:
            days_count += 1
        cur += timedelta(days=1)

    return float(days_count)


def get_or_create_leave_balance(
    company_id: int,
    employee_id: int,
    leave_type: LeaveType,
    year: int,
) -> LeaveBalance:
    bal = LeaveBalance.query.filter_by(
        company_id=company_id,
        employee_id=employee_id,
        leave_type_id=leave_type.id,
        year=year,
    ).first()
    if bal:
        return bal

    policy = LeavePolicy.query.filter_by(
        company_id=company_id,
        leave_type_id=leave_type.id,
        is_active=True,
    ).first()
    allowance = policy.annual_allowance if policy else leave_type.default_days_per_year

    bal = LeaveBalance(
        company_id=company_id,
        employee_id=employee_id,
        leave_type_id=leave_type.id,
        year=year,
        total_allowance=Decimal(str(allowance or 0)),
        carried_forward=Decimal("0"),
        adjusted_days=Decimal("0"),
        used_days=Decimal("0"),
        pending_days=Decimal("0"),
        adjustment_history=[],
    )
    db.session.add(bal)
    db.session.flush()
    return bal


def validate_no_overlapping_leave(
    company_id: int,
    employee_id: int,
    start_date: date,
    end_date: date,
    exclude_request_id: int | None = None,
) -> bool:
    query = LeaveRequest.query.filter(
        LeaveRequest.company_id == company_id,
        LeaveRequest.employee_id == employee_id,
        LeaveRequest.status.in_(["pending", "approved"]),
        LeaveRequest.start_date <= end_date,
        LeaveRequest.end_date >= start_date,
    )
    if exclude_request_id:
        query = query.filter(LeaveRequest.id != exclude_request_id)
    return query.first() is None
