"""Attendance calculation engine and single-source-of-truth daily/monthly summary service."""
from calendar import monthrange
from datetime import date, datetime, time, timedelta
from app.models.attendance import Attendance
from app.models.auth import Company
from app.models.employee import Employee
from app.models.leave import LeaveRequest
from app.models.organization import Holiday
from app.utils.helpers import company_today

WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _parse_hhmm(hhmm: str, default_h: int, default_m: int) -> time:
    try:
        parts = str(hhmm).strip().split(":")
        return time(int(parts[0]), int(parts[1]))
    except (ValueError, IndexError):
        return time(default_h, default_m)


def compute_attendance_metrics(
    company: Company,
    check_in_dt: datetime | None,
    check_out_dt: datetime | None,
) -> dict:
    """Compute work_minutes, late_minutes, early_departure_minutes, overtime_minutes, and status."""
    if not check_in_dt:
        return {
            "work_minutes": 0,
            "late_minutes": 0,
            "early_departure_minutes": 0,
            "overtime_minutes": 0,
            "status": "absent",
        }

    start_t = _parse_hhmm(company.work_start_time or "09:00", 9, 0)
    end_t = _parse_hhmm(company.work_end_time or "18:00", 18, 0)
    late_grace = int(company.late_grace_minutes or 0)
    early_grace = int(company.early_leave_grace_minutes or 0)
    ot_threshold = int(company.overtime_threshold_minutes or 480)

    expected_start = datetime.combine(check_in_dt.date(), start_t)
    expected_end = datetime.combine(check_in_dt.date(), end_t)
    if expected_end <= expected_start:
        expected_end += timedelta(days=1)

    late_minutes = 0
    if check_in_dt > expected_start:
        diff_in = int((check_in_dt - expected_start).total_seconds() // 60)
        if diff_in > late_grace:
            late_minutes = diff_in

    work_minutes = 0
    early_departure_minutes = 0
    overtime_minutes = 0
    status = "present"

    if check_out_dt and check_out_dt >= check_in_dt:
        work_minutes = int((check_out_dt - check_in_dt).total_seconds() // 60)
        if check_out_dt < expected_end:
            diff_out = int((expected_end - check_out_dt).total_seconds() // 60)
            if diff_out > early_grace:
                early_departure_minutes = diff_out
        if work_minutes > ot_threshold:
            overtime_minutes = work_minutes - ot_threshold
        if 0 < work_minutes < (ot_threshold // 2):
            status = "half_day"

    return {
        "work_minutes": work_minutes,
        "late_minutes": late_minutes,
        "early_departure_minutes": early_departure_minutes,
        "overtime_minutes": overtime_minutes,
        "status": status,
    }


def _holiday_map_for_range(company_id: int, start_date: date, end_date: date) -> dict[date, set[int | None]]:
    """Map holiday_date -> set of branch_ids (None means company-wide holiday)."""
    rows = Holiday.query.filter(
        Holiday.company_id == company_id,
        Holiday.holiday_date >= start_date,
        Holiday.holiday_date <= end_date,
        Holiday.is_optional.is_(False),
    ).all()
    hmap: dict[date, set[int | None]] = {}
    for h in rows:
        hmap.setdefault(h.holiday_date, set()).add(h.branch_id)
    return hmap


def is_working_day(company: Company, target_date: date, branch_id: int | None, holiday_map: dict[date, set[int | None]]) -> bool:
    work_days = set(company.work_week_days or ["Mon", "Tue", "Wed", "Thu", "Fri"])
    if WEEKDAY_NAMES[target_date.weekday()] not in work_days:
        return False
    branches_on_holiday = holiday_map.get(target_date)
    if branches_on_holiday and (None in branches_on_holiday or branch_id in branches_on_holiday):
        return False
    return True


def _eligible_for_date(emp: Employee, target_date: date) -> bool:
    if emp.employment_status not in ("active", "probation", "on_leave"):
        return False
    if emp.joining_date and emp.joining_date > target_date:
        return False
    if emp.exit_date and emp.exit_date <= target_date:
        return False
    return True


def compute_attendance_range_summary(
    company: Company,
    employees: list[Employee],
    start_date: date,
    end_date: date,
    status_filter: str = "",
) -> dict:
    """
    Authoritative attendance calculator shared by Admin/Employee Dashboard, Attendance Reports,
    and Absent Today list. Never fabricates DB rows; unrecorded past/current working days with
    no approved leave and no holiday are classified as absent dynamically.
    """
    today_ist = company_today(company)
    emp_ids = [e.id for e in employees]
    if not emp_ids or end_date < start_date:
        return {"days": [], "absent_by_day": {}, "totals": {"present": 0, "late": 0, "absent": 0, "on_leave": 0}}

    holiday_map = _holiday_map_for_range(company.id, start_date, end_date)
    att_rows = Attendance.query.filter(
        Attendance.company_id == company.id,
        Attendance.employee_id.in_(emp_ids),
        Attendance.attendance_date >= start_date,
        Attendance.attendance_date <= end_date,
    ).all()
    att_lookup = {(a.employee_id, a.attendance_date): a for a in att_rows}

    approved_leaves = LeaveRequest.query.filter(
        LeaveRequest.company_id == company.id,
        LeaveRequest.employee_id.in_(emp_ids),
        LeaveRequest.status == "approved",
        LeaveRequest.start_date <= end_date,
        LeaveRequest.end_date >= start_date,
    ).all()
    leaves_by_emp: dict[int, list[LeaveRequest]] = {}
    for lr in approved_leaves:
        leaves_by_emp.setdefault(lr.employee_id, []).append(lr)

    days = []
    absent_by_day: dict[date, list[dict]] = {}
    totals = {"present": 0, "late": 0, "absent": 0, "on_leave": 0}

    cur = start_date
    while cur <= end_date:
        is_future = cur > today_ist
        present_cnt = 0
        late_cnt = 0
        absent_cnt = 0
        on_leave_cnt = 0
        day_absent_list: list[dict] = []
        has_any_working_emp = False

        for emp in employees:
            if not _eligible_for_date(emp, cur):
                continue
            working = is_working_day(company, cur, emp.branch_id, holiday_map)
            if working:
                has_any_working_emp = True

            att = att_lookup.get((emp.id, cur))
            on_leave = any(lr.start_date <= cur <= lr.end_date for lr in leaves_by_emp.get(emp.id, []))

            if att and att.status in ("present", "half_day"):
                if not status_filter or status_filter == att.status or (status_filter == "late" and (att.late_minutes or 0) > 0):
                    present_cnt += 1
                    if (att.late_minutes or 0) > 0:
                        late_cnt += 1
            elif att and att.status == "on_leave":
                if not status_filter or status_filter == "on_leave":
                    on_leave_cnt += 1
            elif att and att.status == "absent":
                if not status_filter or status_filter == "absent":
                    absent_cnt += 1
                    day_absent_list.append({
                        "employee_id": emp.id,
                        "employee_code": emp.employee_code,
                        "employee_name": emp.full_name,
                        "email": emp.email,
                        "department_id": emp.department_id,
                        "department_name": emp.department.name if emp.department else None,
                        "designation_title": emp.designation.title if emp.designation else None,
                        "attendance_date": cur.isoformat(),
                        "status": "absent",
                        "reason": att.check_in_note or "Marked absent",
                    })
            elif on_leave:
                if not status_filter or status_filter == "on_leave":
                    on_leave_cnt += 1
            elif not is_future and working and emp.employment_status != "on_leave":
                if not status_filter or status_filter == "absent":
                    absent_cnt += 1
                    day_absent_list.append({
                        "employee_id": emp.id,
                        "employee_code": emp.employee_code,
                        "employee_name": emp.full_name,
                        "email": emp.email,
                        "department_id": emp.department_id,
                        "department_name": emp.department.name if emp.department else None,
                        "designation_title": emp.designation.title if emp.designation else None,
                        "attendance_date": cur.isoformat(),
                        "status": "absent",
                        "reason": "No check-in recorded on working day",
                    })

        # Include working days up to today (or any day with explicit attendance/leave activity)
        if (not is_future and has_any_working_emp) or present_cnt or absent_cnt or on_leave_cnt:
            days.append({
                "date": cur.strftime("%d %b"),
                "iso_date": cur.isoformat(),
                "present": present_cnt,
                "late": late_cnt,
                "absent": absent_cnt,
                "on_leave": on_leave_cnt,
            })
            totals["present"] += present_cnt
            totals["late"] += late_cnt
            totals["absent"] += absent_cnt
            totals["on_leave"] += on_leave_cnt
        absent_by_day[cur] = day_absent_list
        cur += timedelta(days=1)

    return {"days": days, "absent_by_day": absent_by_day, "totals": totals}


def get_month_attendance_summary(
    company: Company,
    employees: list[Employee],
    year: int,
    month: int,
    status_filter: str = "",
) -> dict:
    _, last_day = monthrange(year, month)
    start_d = date(year, month, 1)
    today_ist = company_today(company)
    end_d = date(year, month, last_day)
    if year == today_ist.year and month == today_ist.month:
        end_d = min(end_d, today_ist)
    elif date(year, month, 1) > today_ist:
        return {"days": [], "absent_by_day": {}, "totals": {"present": 0, "late": 0, "absent": 0, "on_leave": 0}}
    return compute_attendance_range_summary(company, employees, start_d, end_d, status_filter=status_filter)
