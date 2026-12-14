# QoroLabs HRMS — Testing & Verification Report

## 1. Backend Automated Test Suite (`pytest`)
Executed against live **MySQL 8.0.44** (`qorolabs_hrms_test` database):

Command:
```powershell
cd d:\HRMS\backend
python -m pytest -v
```

Results (**9/9 PASSED**):
1. `test_mysql_health_and_connection_error` — Verified `/api/health` MySQL connectivity and explicit `DatabaseConnectionError` on invalid credentials (no SQLite fallback).
2. `test_auth_login_invalid_hashing_logout_and_reset` — Verified invalid login rejection (`401`), PBKDF2-SHA256 hashing, JWT `/api/auth/me`, token revocation on `/api/auth/logout`, and forgot/reset password flow.
3. `test_role_permissions_and_sensitive_data_protection` — Verified RBAC enforcement across `employee`, `hr_manager`, and `payroll_finance` roles, including hiding `bank_account_number` from non-payroll/non-admin roles.
4. `test_multi_tenant_isolation` — Verified `Acme Labs` (`acme@acmelabs.com`) cannot read or modify `QoroLabs` employee IDs (`404`) and cannot forge `company_id` on resource creation.
5. `test_employee_crud_and_file_upload_validation` — Verified employee creation with auto-generated `EMP-XXXX` ID, rejection of `.exe` uploads (`400`), valid `.pdf` upload (`201`), and deactivation.
6. `test_attendance_checkin_checkout_and_correction` — Verified check-in, duplicate check-in rejection (`400`), check-out work-hour calculation, and manager correction approval.
7. `test_leave_balance_overlap_and_approval_workflow` — Verified leave balance pending/used transitions, overlapping leave prevention (`409`), and manager approval.
8. `test_payroll_calculations_run_and_payslip_isolation` — Verified salary component math (`compute_salary_structure_totals`), monthly payroll generation, approval/payslip publishing, and strict employee payslip isolation (`403` on cross-employee access).
9. `test_dashboard_analytics_and_performance_workflow` — Verified `/api/reports/dashboard` real-time metrics and Recharts datasets.

## 2. Admin Frontend Tests & Production Build (`vitest` + `vite build`)
Command:
```powershell
cd d:\HRMS\admin-frontend
npm test
npm run build
```

Results (**4/4 PASSED**, Vite production bundle built in `dist/`):
- `LoginPage`: Form validation error messages verified.
- `DataTable`: Search filtering and column rendering verified.
- `ModalDialog`: Open/close callback verified.
- `DashboardPage`: KPI rendering and dynamic department filter API refetch verified.

## 3. Live End-to-End Browser Verification
Verified against running Flask (`localhost:5000`) + MySQL (`qorolabs_hrms`) + Vite (`localhost:5173`):
- Logged in as `admin@qorolabs.com`.
- Verified all KPI cards (`Total Employees: 8`, `Active Employees: 8`, `Monthly Payroll Net: $70,440`) and all 6 Recharts visualizations rendered with zero console/HTTP errors.
- Verified Department filter (`Engineering`) dynamically updated KPIs (`Total Employees: 4`) and charts.
- Verified `/employees` directory and `/payroll` runs table (`PR-2026-11`, Paid, `$70,440` net).

## 4. Known Limitations
- Password reset issues a `dev_reset_token` in the API response for local development testing because no external SMTP server is configured in `.env`.
- Mobile push notifications use in-app polling (`/api/notifications`) rather than Firebase/APNs remote push.
- Native Android/iOS APK/IPA binary builds require Expo EAS / Android Studio / Xcode, while Expo JS/Metro bundling is verified locally.
