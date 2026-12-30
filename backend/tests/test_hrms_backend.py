"""Comprehensive backend tests for QoroLabs HRMS (MySQL-backed)."""
import io
from datetime import date, timedelta
from decimal import Decimal
from app.config.database import DatabaseConnectionError, verify_and_ensure_mysql_database
from app.config.settings import TestingConfig
from app.extensions import db
from app.models.auth import User
from app.models.employee import Employee
from app.services.payroll_service import compute_salary_structure_totals
from tests.conftest import auth_headers, login_as


def test_mysql_health_and_connection_error(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["database"] == "mysql"
    assert body["db_connected"] is True

    class BadConfig:
        DB_HOST = "localhost"
        DB_PORT = 3306
        DB_USER = "invalid_user_xyz"
        DB_PASSWORD = "wrong_password"
        DB_NAME = "qorolabs_hrms_test"
        DB_CHARSET = "utf8mb4"

    try:
        verify_and_ensure_mysql_database(BadConfig)
        assert False, "Expected DatabaseConnectionError for bad MySQL credentials"
    except DatabaseConnectionError as exc:
        assert "authentication failed" in str(exc).lower() or "mysql" in str(exc).lower()


def test_auth_login_invalid_hashing_logout_and_reset(client, app):
    # Invalid credentials
    bad = client.post("/api/auth/login", json={"email": "admin@qorolabs.com", "password": "WrongPassword"})
    assert bad.status_code == 401
    assert "Invalid email or password" in bad.get_json()["error"]

    # Password hashing verification
    with app.app_context():
        u = User.query.filter_by(email="admin@qorolabs.com").first()
        assert u.password_hash != "Admin@123"
        assert u.password_hash.startswith("pbkdf2:sha256:")
        assert u.check_password("Admin@123")

    # Login + /me + Logout revocation
    token = login_as(client, "admin@qorolabs.com", "Admin@123")
    me_resp = client.get("/api/auth/me", headers=auth_headers(token))
    assert me_resp.status_code == 200
    assert me_resp.get_json()["user"]["primary_role"] == "company_admin"

    out_resp = client.post("/api/auth/logout", headers=auth_headers(token))
    assert out_resp.status_code == 200

    # Revoked token must be rejected
    revoked_resp = client.get("/api/auth/me", headers=auth_headers(token))
    assert revoked_resp.status_code == 401

    # Forgot + Reset password flow
    forgot = client.post("/api/auth/forgot-password", json={"email": "employee@qorolabs.com"})
    assert forgot.status_code == 200
    reset_token = forgot.get_json()["dev_reset_token"]
    reset = client.post("/api/auth/reset-password", json={"token": reset_token, "new_password": "NewEmployee@123"})
    assert reset.status_code == 200
    new_tok = login_as(client, "employee@qorolabs.com", "NewEmployee@123")
    assert new_tok
    # Restore original password for subsequent tests
    client.post(
        "/api/auth/change-password",
        headers=auth_headers(new_tok),
        json={"current_password": "NewEmployee@123", "new_password": "Employee@123"},
    )


def test_role_permissions_and_sensitive_data_protection(client):
    emp_tok = login_as(client, "employee@qorolabs.com", "Employee@123")
    hr_tok = login_as(client, "hr@qorolabs.com", "HrManager@123")
    pay_tok = login_as(client, "payroll@qorolabs.com", "Payroll@123")

    # Employee cannot access company settings update, users list, or payroll runs
    assert client.put("/api/companies/current", headers=auth_headers(emp_tok), json={"name": "Hacked"}).status_code == 403
    assert client.get("/api/users", headers=auth_headers(emp_tok)).status_code == 403
    assert client.get("/api/payroll/runs", headers=auth_headers(emp_tok)).status_code == 403

    # HR Manager cannot access payroll runs or modify company admin user roles
    assert client.get("/api/payroll/runs", headers=auth_headers(hr_tok)).status_code == 403
    assert client.post("/api/users", headers=auth_headers(hr_tok), json={}).status_code == 403

    # HR Manager does NOT see bank details in employee directory, whereas Payroll does
    hr_emp_list = client.get("/api/employees", headers=auth_headers(hr_tok)).get_json()["items"]
    assert "bank_account_number" not in hr_emp_list[0]
    pay_emp_list = client.get("/api/employees", headers=auth_headers(pay_tok)).get_json()["items"]
    assert "bank_account_number" in pay_emp_list[0]


def test_multi_tenant_isolation(client, app):
    qoro_tok = login_as(client, "admin@qorolabs.com", "Admin@123")
    acme_tok = login_as(client, "acme@acmelabs.com", "AcmeAdmin@123")

    qoro_emps = client.get("/api/employees", headers=auth_headers(qoro_tok)).get_json()["items"]
    acme_emps = client.get("/api/employees", headers=auth_headers(acme_tok)).get_json()["items"]

    assert all(e["employee_code"].startswith("EMP-") for e in qoro_emps)
    assert len(acme_emps) == 1
    assert acme_emps[0]["employee_code"] == "ACME-001"

    # Cross-tenant access attempt by ID must return 404
    qoro_emp_id = qoro_emps[0]["id"]
    cross_get = client.get(f"/api/employees/{qoro_emp_id}", headers=auth_headers(acme_tok))
    assert cross_get.status_code == 404

    cross_put = client.put(
        f"/api/employees/{qoro_emp_id}",
        headers=auth_headers(acme_tok),
        json={"first_name": "Breached"},
    )
    assert cross_put.status_code == 404

    # Supplying forged company_id in create payload must NEVER create record in target tenant
    res = client.post(
        "/api/departments",
        headers=auth_headers(acme_tok),
        json={"name": "Acme R&D", "code": "ACRD", "company_id": 1},
    )
    assert res.status_code in (201, 400)
    if res.status_code == 201:
        assert res.get_json()["department"]["company_id"] != 1
    qoro_depts = client.get("/api/departments", headers=auth_headers(qoro_tok)).get_json()["items"]
    assert all(d["code"] != "ACRD" for d in qoro_depts)


def test_employee_crud_and_file_upload_validation(client):
    hr_tok = login_as(client, "hr@qorolabs.com", "HrManager@123")

    create = client.post(
        "/api/employees",
        headers=auth_headers(hr_tok),
        json={
            "first_name": "Ananya",
            "last_name": "Rao",
            "email": "ananya.rao@qorolabs.com",
            "joining_date": "2026-02-01",
            "employment_type": "full_time",
            "roles": ["employee"],
        },
    )
    assert create.status_code == 201
    emp = create.get_json()["employee"]
    assert emp["employee_code"].startswith("EMP-")

    # Reject disallowed executable file upload
    bad_upload = client.post(
        f"/api/employees/{emp['id']}/documents",
        headers=auth_headers(hr_tok),
        data={
            "title": "Malicious",
            "document_type": "other",
            "file": (io.BytesIO(b"MZ"), "evil.exe"),
        },
        content_type="multipart/form-data",
    )
    assert bad_upload.status_code == 400

    # Valid PDF upload succeeds
    good_upload = client.post(
        f"/api/employees/{emp['id']}/documents",
        headers=auth_headers(hr_tok),
        data={
            "title": "Offer Letter",
            "document_type": "offer_letter",
            "file": (io.BytesIO(b"%PDF-1.4 test"), "offer.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert good_upload.status_code == 201

    # Deactivate employee
    deact = client.delete(f"/api/employees/{emp['id']}", headers=auth_headers(hr_tok))
    assert deact.status_code == 200
    assert deact.get_json()["employee"]["employment_status"] == "inactive"


def test_attendance_checkin_checkout_and_correction(client):
    emp_tok = login_as(client, "sneha@qorolabs.com", "Employee@123")
    mgr_tok = login_as(client, "manager@qorolabs.com", "Manager@123")

    cin = client.post("/api/attendance/check-in", headers=auth_headers(emp_tok), json={"location": "Remote"})
    assert cin.status_code == 201
    # Duplicate check-in blocked
    assert client.post("/api/attendance/check-in", headers=auth_headers(emp_tok), json={}).status_code == 400

    cout = client.post("/api/attendance/check-out", headers=auth_headers(emp_tok), json={"note": "Done"})
    assert cout.status_code == 200

    # Submit correction and manager approves
    corr = client.post(
        "/api/attendance/corrections",
        headers=auth_headers(emp_tok),
        json={
            "attendance_date": date.today().isoformat(),
            "requested_check_in": f"{date.today().isoformat()}T09:00:00",
            "requested_check_out": f"{date.today().isoformat()}T19:00:00",
            "reason": "Worked extra hour for release",
        },
    )
    assert corr.status_code == 201
    corr_id = corr.get_json()["correction"]["id"]

    rev = client.post(
        f"/api/attendance/corrections/{corr_id}/review",
        headers=auth_headers(mgr_tok),
        json={"action": "approved", "reviewer_note": "Verified"},
    )
    assert rev.status_code == 200
    assert rev.get_json()["correction"]["status"] == "approved"


def test_leave_balance_overlap_and_approval_workflow(client):
    emp_tok = login_as(client, "employee@qorolabs.com", "Employee@123")
    mgr_tok = login_as(client, "manager@qorolabs.com", "Manager@123")

    types_resp = client.get("/api/leave/types", headers=auth_headers(emp_tok)).get_json()["items"]
    annual = next(t for t in types_resp if t["code"] == "AL")

    # Find next Monday -> Tuesday so it is guaranteed working days
    d = date.today() + timedelta(days=14)
    while d.weekday() != 0:
        d += timedelta(days=1)
    start_s = d.isoformat()
    end_s = (d + timedelta(days=1)).isoformat()

    bal_before = next(
        b for b in client.get(f"/api/leave/balances?year={d.year}", headers=auth_headers(emp_tok)).get_json()["items"]
        if b["leave_type_id"] == annual["id"]
    )

    apply_resp = client.post(
        "/api/leave/requests",
        headers=auth_headers(emp_tok),
        json={"leave_type_id": annual["id"], "start_date": start_s, "end_date": end_s, "reason": "Short break"},
    )
    assert apply_resp.status_code == 201
    req_id = apply_resp.get_json()["leave_request"]["id"]
    assert apply_resp.get_json()["balance"]["pending_days"] == bal_before["pending_days"] + 2.0

    # Overlapping leave must be rejected
    overlap = client.post(
        "/api/leave/requests",
        headers=auth_headers(emp_tok),
        json={"leave_type_id": annual["id"], "start_date": start_s, "end_date": end_s, "reason": "Duplicate"},
    )
    assert overlap.status_code == 409

    # Manager approves
    approve = client.post(
        f"/api/leave/requests/{req_id}/action",
        headers=auth_headers(mgr_tok),
        json={"action": "approved", "comments": "Enjoy"},
    )
    assert approve.status_code == 200
    bal_after = approve.get_json()["balance"]
    assert bal_after["pending_days"] == bal_before["pending_days"]
    assert bal_after["used_days"] == bal_before["used_days"] + 2.0


def test_payroll_calculations_run_and_payslip_isolation(client):
    # Pure unit test on configurable salary structure math
    totals = compute_salary_structure_totals(
        Decimal("5000.00"),
        [
            {"code": "HRA", "name": "HRA", "component_type": "earning", "calculation_type": "percentage_of_basic", "value": 40},
            {"code": "MED", "name": "Medical", "component_type": "earning", "calculation_type": "fixed", "value": 300},
            {"code": "RET", "name": "Retirement", "component_type": "deduction", "calculation_type": "percentage_of_basic", "value": 5},
        ],
    )
    assert totals["gross_salary"] == Decimal("7300.00")
    assert totals["total_deductions"] == Decimal("250.00")
    assert totals["net_salary"] == Decimal("7050.00")

    pay_tok = login_as(client, "payroll@qorolabs.com", "Payroll@123")
    emp_tok = login_as(client, "employee@qorolabs.com", "Employee@123")
    sneha_tok = login_as(client, "sneha@qorolabs.com", "Employee@123")

    today = date.today()
    gen = client.post(
        "/api/payroll/runs/generate",
        headers=auth_headers(pay_tok),
        json={"month": today.month, "year": today.year},
    )
    assert gen.status_code == 201
    run_id = gen.get_json()["payroll_run"]["id"]

    # Approve payroll run -> publishes payslips
    app_resp = client.post(
        f"/api/payroll/runs/{run_id}/status",
        headers=auth_headers(pay_tok),
        json={"status": "approved"},
    )
    assert app_resp.status_code == 200

    # Employee sees only their own payslips and cannot open another employee's payslip
    emp_slips = client.get("/api/payslips", headers=auth_headers(emp_tok)).get_json()["items"]
    sneha_slips = client.get("/api/payslips", headers=auth_headers(sneha_tok)).get_json()["items"]
    assert len(emp_slips) >= 1
    assert len(sneha_slips) >= 1
    assert emp_slips[0]["employee_id"] != sneha_slips[0]["employee_id"]

    forbidden_slip = client.get(f"/api/payslips/{sneha_slips[0]['id']}", headers=auth_headers(emp_tok))
    assert forbidden_slip.status_code == 403


def test_dashboard_analytics_and_performance_workflow(client):
    admin_tok = login_as(client, "admin@qorolabs.com", "Admin@123")
    dash = client.get("/api/reports/dashboard", headers=auth_headers(admin_tok))
    assert dash.status_code == 200
    body = dash.get_json()
    assert body["summary"]["total_employees"] >= 8
    assert "attendance_trend" in body["charts"]
    assert "department_distribution" in body["charts"]
    assert "employee_growth" in body["charts"]


def test_refresh_token_revocation_and_user_management(client, app):
    from app.extensions import REVOKED_JTIS
    from app.models.organization import Department

    # Login returns both access_token and refresh_token without requiring category
    login_resp = client.post("/api/auth/login", json={"email": "employee@qorolabs.com", "password": "Employee@123"})
    assert login_resp.status_code == 200
    tokens = login_resp.get_json()
    acc_tok = tokens["access_token"]
    ref_tok = tokens["refresh_token"]

    # Refresh token returns a fresh valid access_token
    ref_resp = client.post("/api/auth/refresh", headers=auth_headers(ref_tok))
    assert ref_resp.status_code == 200
    new_acc = ref_resp.get_json()["access_token"]
    assert client.get("/api/auth/me", headers=auth_headers(new_acc)).status_code == 200

    # Logout with refresh_token revokes both access and refresh persistently in DB
    out = client.post("/api/auth/logout", headers=auth_headers(new_acc), json={"refresh_token": ref_tok})
    assert out.status_code == 200
    REVOKED_JTIS.clear()  # Prove DB RevokedToken enforcement works even after memory cache clear
    assert client.get("/api/auth/me", headers=auth_headers(new_acc)).status_code == 401
    assert client.post("/api/auth/refresh", headers=auth_headers(ref_tok)).status_code == 401

    # Non-Admin receives 403 on User Management endpoints (#21)
    hr_tok = login_as(client, "hr@qorolabs.com", "HrManager@123")
    emp_tok = login_as(client, "employee@qorolabs.com", "Employee@123")
    assert client.get("/api/users", headers=auth_headers(hr_tok)).status_code == 403
    assert client.get("/api/users", headers=auth_headers(emp_tok)).status_code == 403
    assert client.get("/api/roles", headers=auth_headers(hr_tok)).status_code == 403

    # Admin updates user department & deactivates user -> existing tokens immediately fail (#21)
    admin_tok = login_as(client, "admin@qorolabs.com", "Admin@123")
    sneha_login = client.post("/api/auth/login", json={"email": "sneha@qorolabs.com", "password": "Employee@123"}).get_json()
    sneha_acc = sneha_login["access_token"]
    sneha_ref = sneha_login["refresh_token"]
    sneha_uid = sneha_login["user"]["id"]

    with app.app_context():
        dept = Department.query.filter_by(company_id=1).first()
        dept_id = dept.id

    upd = client.put(
        f"/api/users/{sneha_uid}",
        headers=auth_headers(admin_tok),
        json={"department_id": dept_id, "is_active": False},
    )
    assert upd.status_code == 200
    assert upd.get_json()["user"]["department_id"] == dept_id
    assert upd.get_json()["user"]["is_active"] is False

    # Deactivated user's existing access + refresh tokens and login are blocked
    assert client.get("/api/auth/me", headers=auth_headers(sneha_acc)).status_code == 401
    assert client.post("/api/auth/refresh", headers=auth_headers(sneha_ref)).status_code == 401
    assert client.post("/api/auth/login", json={"email": "sneha@qorolabs.com", "password": "Employee@123"}).status_code == 403

    # Reactivate for clean state
    react = client.put(f"/api/users/{sneha_uid}", headers=auth_headers(admin_tok), json={"is_active": True})
    assert react.status_code == 200


def test_validation_phone_search_avatar_holidays_and_pagination(client):
    hr_tok = login_as(client, "hr@qorolabs.com", "HrManager@123")
    emp_tok = login_as(client, "employee@qorolabs.com", "Employee@123")

    # Whitespace-only required fields rejected (#12)
    ws_emp = client.post(
        "/api/employees",
        headers=auth_headers(hr_tok),
        json={"first_name": "   ", "last_name": "   ", "email": "ws@qorolabs.com", "joining_date": "2026-03-01"},
    )
    assert ws_emp.status_code == 400
    assert client.post("/api/departments", headers=auth_headers(hr_tok), json={"name": "  ", "code": "  "}).status_code == 400

    # Invalid phone numbers rejected (#13)
    for bad_phone in ("12345", "12345678901", "98765abcde", "+919845010100", "   "):
        r = client.post(
            "/api/employees",
            headers=auth_headers(hr_tok),
            json={
                "first_name": "Kiran",
                "last_name": "Bhat",
                "email": "kiran.bhat@qorolabs.com",
                "phone": bad_phone,
                "joining_date": "2026-03-01",
            },
        )
        assert r.status_code == 400

    # Valid 10-digit phone & full-name mixed-case search (#11, #13)
    ok_emp = client.post(
        "/api/employees",
        headers=auth_headers(hr_tok),
        json={
            "first_name": "  Kiran ",
            "last_name": " Bhat ",
            "email": "kiran.bhat@qorolabs.com",
            "phone": "9876543210",
            "joining_date": "2026-03-01",
        },
    )
    assert ok_emp.status_code == 201
    kiran = ok_emp.get_json()["employee"]
    assert kiran["first_name"] == "Kiran"
    assert kiran["phone"] == "9876543210"

    srch = client.get("/api/employees?search=kiran%20bhat", headers=auth_headers(hr_tok))
    assert srch.status_code == 200
    assert any(e["id"] == kiran["id"] for e in srch.get_json()["items"])

    # Standardized pagination metadata (#34)
    depts_page = client.get("/api/departments?page=1&per_page=2", headers=auth_headers(hr_tok))
    assert depts_page.status_code == 200
    pg = depts_page.get_json()["pagination"]
    assert {"page", "per_page", "total", "pages", "has_next", "has_prev"} <= set(pg.keys())
    assert len(depts_page.get_json()["items"]) == 2

    # Self profile edit: permitted succeeds, restricted rejected, avatar upload/get/delete (#20)
    me_emp = client.get("/api/auth/me", headers=auth_headers(emp_tok)).get_json()["employee"]
    assert client.put(
        f"/api/employees/{me_emp['id']}",
        headers=auth_headers(emp_tok),
        json={"roles": ["company_admin"]},
    ).status_code == 403
    assert client.put(
        f"/api/employees/{me_emp['id']}",
        headers=auth_headers(emp_tok),
        json={"phone": "9988776655", "city": " Pune "},
    ).status_code == 200

    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    up_av = client.post(
        f"/api/employees/{me_emp['id']}/avatar",
        headers=auth_headers(emp_tok),
        data={"file": (io.BytesIO(png_bytes), "avatar.png")},
        content_type="multipart/form-data",
    )
    assert up_av.status_code == 200
    assert "/avatar" in up_av.get_json()["employee"]["avatar_url"]
    assert client.get(f"/api/employees/{me_emp['id']}/avatar", headers=auth_headers(emp_tok)).status_code == 200
    assert client.delete(f"/api/employees/{me_emp['id']}/avatar", headers=auth_headers(emp_tok)).status_code == 200

    # Holiday duplicate 409 & PUT update + employee read visibility (#26, #32)
    h1 = client.post("/api/settings/holidays", headers=auth_headers(hr_tok), json={"name": "Pongal", "holiday_date": "2026-01-14"})
    assert h1.status_code == 201
    hid = h1.get_json()["holiday"]["id"]
    assert client.post("/api/settings/holidays", headers=auth_headers(hr_tok), json={"name": "Pongal", "holiday_date": "2026-01-14"}).status_code == 409
    assert client.put(f"/api/settings/holidays/{hid}", headers=auth_headers(hr_tok), json={"name": "Makar Sankranti"}).status_code == 200
    emp_hols = client.get("/api/settings/holidays?year=2026", headers=auth_headers(emp_tok)).get_json()["items"]
    assert any(h["name"] == "Makar Sankranti" for h in emp_hols)


def test_data_consistency_absent_timing_and_payroll_parity(client, app):
    from datetime import datetime as dt_cls
    from app.models.auth import Company
    from app.services.attendance_service import compute_attendance_metrics

    # Attendance timing scenarios: normal, late, early, cross-midnight (#24)
    with app.app_context():
        comp = db.session.get(Company, 1)
        m_norm = compute_attendance_metrics(comp, dt_cls(2026, 12, 16, 9, 0), dt_cls(2026, 12, 16, 18, 0))
        assert m_norm["late_minutes"] == 0 and m_norm["early_departure_minutes"] == 0 and m_norm["work_minutes"] == 540

        m_late = compute_attendance_metrics(comp, dt_cls(2026, 12, 16, 9, 30), dt_cls(2026, 12, 16, 18, 0))
        assert m_late["late_minutes"] == 30 and m_late["status"] == "present"

        m_early = compute_attendance_metrics(comp, dt_cls(2026, 12, 16, 9, 0), dt_cls(2026, 12, 16, 17, 0))
        assert m_early["early_departure_minutes"] == 60

        m_midnight = compute_attendance_metrics(comp, dt_cls(2026, 12, 16, 22, 0), dt_cls(2026, 12, 17, 6, 0))
        assert m_midnight["work_minutes"] == 480 and m_midnight["status"] == "present"

    admin_tok = login_as(client, "admin@qorolabs.com", "Admin@123")
    pay_tok = login_as(client, "payroll@qorolabs.com", "Payroll@123")

    # Dashboard vs Absent Today parity & Dec 15-21 coverage (#14, #17, #18)
    dash_2026_12 = client.get("/api/reports/dashboard?month=12&year=2026", headers=auth_headers(admin_tok)).get_json()
    absent_today_res = client.get("/api/attendance/absent", headers=auth_headers(admin_tok)).get_json()
    assert dash_2026_12["summary"]["absent_today"] == absent_today_res["pagination"]["total"]

    trend_dates = {row["iso_date"]: row for row in dash_2026_12["charts"]["attendance_trend"]}
    for d_iso in ("2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21"):
        assert d_iso in trend_dates
        assert trend_dates[d_iso]["absent"] >= 0
    # Dec 25 holiday must not appear as absent (#26)
    if "2026-12-25" in trend_dates:
        assert trend_dates["2026-12-25"]["absent"] == 0

    # Leave counts parity between Dashboard and Leave Management (#15)
    yr = dash_2026_12["filters"]["year"]
    leave_list_res = client.get(f"/api/leave/requests?year={yr}", headers=auth_headers(admin_tok)).get_json()
    assert dash_2026_12["summary"]["pending_leave_approvals"] == leave_list_res["summary"]["pending"]
    pending_filtered = client.get(f"/api/leave/requests?year={yr}&status=pending", headers=auth_headers(admin_tok)).get_json()
    assert dash_2026_12["summary"]["leave_counts"]["pending"] == pending_filtered["pagination"]["total"]

    # Year filter changes data (#16)
    dash_2025 = client.get("/api/reports/dashboard?month=12&year=2025", headers=auth_headers(admin_tok)).get_json()
    assert dash_2025["summary"]["monthly_payroll"] == 0.0

    # Admin vs Payroll Finance payroll net parity (#31) and Payroll Finance read-only leave (#28)
    adm_pay = client.get("/api/reports/dashboard?month=11&year=2026", headers=auth_headers(admin_tok)).get_json()
    fin_pay = client.get("/api/reports/dashboard?month=11&year=2026", headers=auth_headers(pay_tok)).get_json()
    assert adm_pay["summary"]["monthly_payroll"] == fin_pay["summary"]["monthly_payroll"]
    assert adm_pay["charts"]["payroll_overview"] == fin_pay["charts"]["payroll_overview"]

    fin_leaves = client.get("/api/leave/requests", headers=auth_headers(pay_tok))
    assert fin_leaves.status_code == 200
    assert len(fin_leaves.get_json()["items"]) >= 1
    req_id = fin_leaves.get_json()["items"][0]["id"]
    assert client.post(
        f"/api/leave/requests/{req_id}/action",
        headers=auth_headers(pay_tok),
        json={"action": "approved"},
    ).status_code == 403


def test_recruitment_hr_requests_duplicate_guards_and_actions(client):
    hr_tok = login_as(client, "hr@qorolabs.com", "HrManager@123")
    emp_tok = login_as(client, "employee@qorolabs.com", "Employee@123")

    # Recruitment job-specific applicants filter (#22) + duplicate candidate guard (#32)
    j1 = client.post("/api/recruitment/jobs", headers=auth_headers(hr_tok), json={"title": "Backend Python Engineer"}).get_json()["job"]
    j2 = client.post("/api/recruitment/jobs", headers=auth_headers(hr_tok), json={"title": "QA Automation Lead"}).get_json()["job"]

    c1 = client.post(
        "/api/recruitment/candidates",
        headers=auth_headers(hr_tok),
        json={"job_id": j1["id"], "full_name": "Neha Kapoor", "email": "neha.kapoor@example.com", "phone": "9811122233"},
    )
    assert c1.status_code == 201
    # Duplicate candidate on same job returns 409
    assert client.post(
        "/api/recruitment/candidates",
        headers=auth_headers(hr_tok),
        json={"job_id": j1["id"], "full_name": "Neha Kapoor", "email": "neha.kapoor@example.com", "phone": "9811122233"},
    ).status_code == 409

    c2 = client.post(
        "/api/recruitment/candidates",
        headers=auth_headers(hr_tok),
        json={"job_id": j2["id"], "full_name": "Rahul Nair", "email": "rahul.nair@example.com", "phone": "9822233344"},
    )
    assert c2.status_code == 201

    j1_cands = client.get(f"/api/recruitment/candidates?job_id={j1['id']}", headers=auth_headers(hr_tok)).get_json()["items"]
    assert len(j1_cands) == 1 and j1_cands[0]["full_name"] == "Neha Kapoor"

    # Full multi-line HR Request description preserved (#23) + duplicate open request blocked (#32)
    long_desc = "Line 1: Requesting salary certificate.\nLine 2: Needed for housing loan verification.\n" + ("Detail " * 30)
    hr_req = client.post(
        "/api/hr-requests",
        headers=auth_headers(emp_tok),
        json={"subject": "Salary Certificate", "description": long_desc, "category": "certificate"},
    )
    assert hr_req.status_code == 201
    assert hr_req.get_json()["hr_request"]["description"] == long_desc.strip()

    assert client.post(
        "/api/hr-requests",
        headers=auth_headers(emp_tok),
        json={"subject": "Salary Certificate", "description": long_desc, "category": "certificate"},
    ).status_code == 409

    # Apply Leave with optional reason succeeds (#27)
    lt_id = client.get("/api/leave/types", headers=auth_headers(emp_tok)).get_json()["items"][0]["id"]
    d = date.today() + timedelta(days=28)
    while d.weekday() != 2:  # Wednesday
        d += timedelta(days=1)
    opt_leave = client.post(
        "/api/leave/requests",
        headers=auth_headers(emp_tok),
        json={"leave_type_id": lt_id, "start_date": d.isoformat(), "end_date": d.isoformat()},
    )
    assert opt_leave.status_code == 201
    assert opt_leave.get_json()["leave_request"]["reason"] == ""


def test_public_demo_request_persistence_and_smtp_dispatch(client, app, monkeypatch):
    # Validation: reject whitespace-only name/company and invalid 10-digit phone
    bad = client.post(
        "/api/public/demo-requests",
        json={"full_name": "   ", "email": "not-an-email", "company_name": " ", "phone": "12345"},
    )
    assert bad.status_code == 400

    # Valid demo request when SMTP_HOST is blank: persists in MySQL with pending_smtp
    res_saved = client.post(
        "/api/public/demo-requests",
        json={
            "full_name": " Karthik Subramanian ",
            "email": "Karthik@AcmeIndia.in",
            "company_name": " Acme India Tech Pvt Ltd ",
            "phone": "9876543210",
            "team_size": "26-100",
            "notes": "Interested in INR payroll walkthrough.",
            "source_button": "Book a Demo",
        },
    )
    assert res_saved.status_code == 201
    body_saved = res_saved.get_json()
    assert body_saved["email_dispatched"] is False
    assert body_saved["demo_request"]["recipient_email"] == "sales@qorolabs.com"
    assert body_saved["demo_request"]["email_status"] == "pending_smtp"
    assert body_saved["demo_request"]["full_name"] == "Karthik Subramanian"
    assert body_saved["demo_request"]["email"] == "karthik@acmeindia.in"

    # Mocked SMTP dispatch verifies email_status == "sent" and Reply-To requester email
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=12):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            return None

        def starttls(self, context=None):
            return None

        def login(self, user, password):
            self.logged_in_user = user

        def send_message(self, msg):
            sent_messages.append(msg)

    import app.services.mail_service as mail_mod

    monkeypatch.setattr(mail_mod.smtplib, "SMTP", FakeSMTP)
    old_host = app.config.get("SMTP_HOST", "")
    old_user = app.config.get("SMTP_USERNAME", "")
    old_pass = app.config.get("SMTP_PASSWORD", "")
    app.config["SMTP_HOST"] = "smtp.example.com"
    app.config["SMTP_USERNAME"] = "bot@qorolabs.com"
    app.config["SMTP_PASSWORD"] = "app-secret"
    try:
        res_sent = client.post(
            "/api/public/demo-requests",
            json={
                "full_name": "Meenakshi Sundaram",
                "email": "meenakshi@chennaiops.in",
                "company_name": "Chennai Ops Solutions",
                "source_button": "Request Demo",
            },
        )
    finally:
        app.config["SMTP_HOST"] = old_host
        app.config["SMTP_USERNAME"] = old_user
        app.config["SMTP_PASSWORD"] = old_pass

    assert res_sent.status_code == 201
    body_sent = res_sent.get_json()
    assert body_sent["email_dispatched"] is True
    assert body_sent["demo_request"]["email_status"] == "sent"
    assert len(sent_messages) == 1
    assert sent_messages[0]["To"] == "sales@qorolabs.com"
    assert sent_messages[0]["Reply-To"] == "meenakshi@chennaiops.in"

    # Admin can review submitted demo requests; employee receives 403
    adm_tok = login_as(client, "admin@qorolabs.com", "Admin@123")
    emp_tok = login_as(client, "employee@qorolabs.com", "Employee@123")
    assert client.get("/api/public/demo-requests", headers=auth_headers(emp_tok)).status_code == 403
    list_res = client.get("/api/public/demo-requests", headers=auth_headers(adm_tok))
    assert list_res.status_code == 200
    assert list_res.get_json()["pagination"]["total"] >= 2




