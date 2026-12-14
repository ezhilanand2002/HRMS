"""Attendance calculation engine driven by company-configured rules."""
from datetime import datetime, time
from app.models.auth import Company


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
