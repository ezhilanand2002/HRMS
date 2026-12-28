"""Leave balance calculation, policy checks, consistency summary, and workflow service."""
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

    if is_half_day:
        day_name = WEEKDAY_NAMES[start_date.weekday()]
        if day_name not in work_days or start_date in holiday_dates:
            return 0.0
        return 0.5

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


def get_leave_summary(
    company_id: int,
    emp_ids: list[int],
    year: int | None = None,
    month: int | None = None,
    status_filter: str = "",
) -> dict:
    """
    Authoritative leave counter and type breakdown shared between Dashboard and Leave Management.
    """
    if not emp_ids:
        return {
            "counts": {"pending": 0, "approved": 0, "rejected": 0, "cancelled": 0, "total": 0},
            "days": {"pending": 0.0, "approved": 0.0, "rejected": 0.0, "total": 0.0},
            "by_type": [],
        }

    q = LeaveRequest.query.filter(
        LeaveRequest.company_id == company_id,
        LeaveRequest.employee_id.in_(emp_ids),
    )
    if year:
        q = q.filter(db.extract("year", LeaveRequest.start_date) == year)
    if month:
        q = q.filter(db.extract("month", LeaveRequest.start_date) == month)
    if status_filter:
        q = q.filter(LeaveRequest.status == status_filter)

    rows = q.all()
    counts = {"pending": 0, "approved": 0, "rejected": 0, "cancelled": 0, "total": 0}
    days_sum = {"pending": 0.0, "approved": 0.0, "rejected": 0.0, "total": 0.0}
    by_type: dict[str, dict] = {}

    for lr in rows:
        counts["total"] += 1
        d_val = float(lr.total_days or 0)
        if lr.status in counts:
            counts[lr.status] += 1
        if lr.status in ("pending", "approved", "rejected"):
            days_sum[lr.status] += d_val
            days_sum["total"] += d_val

        t_name = lr.leave_type.name if lr.leave_type else "Other"
        bucket = by_type.setdefault(
            t_name,
            {
                "name": t_name,
                "approved": 0.0,
                "pending": 0.0,
                "rejected": 0.0,
                "approved_count": 0,
                "pending_count": 0,
                "rejected_count": 0,
            },
        )
        if lr.status in ("approved", "pending", "rejected"):
            bucket[lr.status] += d_val
            bucket[f"{lr.status}_count"] += 1

    return {
        "counts": counts,
        "days": {k: round(v, 2) for k, v in days_sum.items()},
        "by_type": list(by_type.values()),
    }
