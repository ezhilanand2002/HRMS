# QoroLabs HRMS — Verification & Testing Report (Phase 6)

**Date:** 2026-12-28  
**Branch:** `feat/hr-feedback-enhancements`  
**Database Scope:** Local MySQL (`localhost:3306 / qorolabs_hrms` for live local dev + `qorolabs_hrms_test` for isolated `pytest` runs). Production Filess.io database was **never** modified or targeted.

---

## 1. Summary of Automated & Build Runs (Executed After Final Code Edit)

| Suite / Check | Command Executed | Scope | Result | Timing |
|---|---|---|---|---|
| **Backend Pytest** | `Set-Location d:\HRMS\backend; python -m pytest -v` | 13 integration & regression test functions (MySQL connectivity, Auth/JWT/Refresh/Revocation, RBAC across all 5 roles, 2-company tenant isolation, Employee/Validation/Avatar, Attendance IST/Midnight/Absent, Leave parity & optional reason, Payroll Decimal parity, Recruitment/HR Requests/Duplicates/Pagination) | **13 passed, 0 failed, 0 skipped** | `55.62s` |
| **Admin Frontend Unit/Integration** | `Set-Location d:\HRMS\admin-frontend; npm test` | 5 Vitest tests (`LoginPage` no category tabs + whitespace + `payroll_finance` redirect, `DataTable` search/pagination, `ModalDialog`, `DashboardPage` KPI/dept filter/`Absent Today` modal, `ReportsPage` January–December names) | **5 passed, 0 failed, 0 skipped** | `14.92s` |
| **Admin Frontend Production Build** | `Set-Location d:\HRMS\admin-frontend; npm run build` | Vite 6 + Rollup bundle (`2092` modules) | **Exited 0, 0 errors, 0 chunk-size warnings** (`index` chunk reduced `906.22 kB` -> `55.36 kB` / `15.55 kB` gzip) | `14.82s` |
| **Employee Mobile Web Export** | `Set-Location d:\HRMS\employee-mobile; npx expo export --platform web` | Expo 52 / React Native 0.76.5 Metro bundle (`625` modules) | **Exited 0** (`_expo/static/js/web/AppEntry-*.js`) | `38.92s` |

---

## 2. Backend API Performance Benchmark (#3)

Measured via in-process Flask `app.test_client()` authenticated as Company Admin against local MySQL `qorolabs_hrms`:

| Endpoint | Request | Post-Optimization Latency | Status | Optimizations Applied |
|---|---|---|---|---|
| `GET /api/reports/dashboard?month=12&year=2026` | Dashboard summary + charts | `162.97 ms` | `200` | Single-pass attendance/leave/payroll services + removed redundant `/employees?per_page=3` client call |
| `GET /api/employees?per_page=20` | Directory list | `69.10 ms` | `200` | Added SQLAlchemy `joinedload` (department, designation, branch) eliminating N+1 `to_dict()` queries |
| `GET /api/attendance?per_page=20` | Attendance logs | `72.40 ms` | `200` | Eager-loaded employee relationship + pagination |
| `GET /api/leave/requests?per_page=20` | Leave requests | `73.70 ms` | `200` | Joined employee + leave_type + approver + unified summary aggregation |
| `GET /api/recruitment/jobs?per_page=20` | Open job requisitions | `41.69 ms` | `200` | Eager-loaded department, designation, branch, candidates |
| `GET /api/payroll/runs?per_page=20` | Payroll run list | `51.76 ms` | `200` | Department-aware Decimal summary service + pagination |
| `GET /api/settings/holidays` | Holiday calendar | `31.99 ms` | `200` | Indexed company/date query + pagination |

Additional frontend request optimizations verified:
- Initial Vite entry chunk reduced from **`906.22 kB`** (monolithic) to **`55.36 kB`** (`15.55 kB` gzip) via `React.lazy()` route code-splitting + `manualChunks`.
- `DashboardLayout.jsx` no longer re-fetches `/notifications?per_page=8` on every route transition (`useEffect` scoped to mount/toggle).
- Mobile login consumes `/auth/login` user/employee/company directly when returned, eliminating the redundant post-login `/auth/me` roundtrip.

---

## 3. Pytest Test Case Inventory (`backend/tests/test_hrms_backend.py`)

All 13 test functions executed against `qorolabs_hrms_test` and passed:

1. `test_mysql_health_and_connection_error`: Verifies `/api/health` MySQL connectivity and explicit `DatabaseConnectionError` handling (no SQLite fallback).
2. `test_auth_login_invalid_hashing_logout_and_reset`: Verifies invalid password rejection, Werkzeug `pbkdf2:sha256` hash storage, logout token revocation, and forgot/reset password flow.
3. `test_role_permissions_and_sensitive_data_protection`: Verifies RBAC enforcement across roles (`employee`, `hr_manager`, `payroll_finance`, `company_admin`) and hides salary/bank details from unauthorized staff.
4. `test_multi_tenant_isolation`: Creates a second tenant company and verifies zero cross-company visibility or mutation on employees, leave, attendance, and payroll.
5. `test_employee_crud_and_file_upload_validation`: Tests employee creation, listing, update, document upload type/size checks, and deactivation.
6. `test_attendance_checkin_checkout_and_correction`: Tests check-in, check-out, work minutes/overtime calculation, and correction approval workflow.
7. `test_leave_balance_overlap_and_approval_workflow`: Tests overlapping leave blocking, insufficient balance rejection, and approval/deduction integrity.
8. `test_payroll_calculations_run_and_payslip_isolation`: Tests payroll run generation, LWP deduction accuracy, payslip publishing, and employee payslip isolation.
9. `test_dashboard_analytics_and_performance_workflow`: Tests dashboard KPI/chart structure and performance cycle/goal/review evaluation workflow.
10. `test_refresh_token_revocation_and_user_management` (**Added**): Tests `POST /api/auth/refresh`, `POST /api/auth/logout` revoking both access & refresh JWTs in MySQL `revoked_tokens`, `POST /api/auth/login` accepting optional `company_slug`, Admin CRUD on `/api/users` & `/api/roles`, `403` for HR/Employees on `/api/users`, and deactivated user (`token_version` bump) immediate `401` on existing access & refresh tokens (`#1, #10, #21`).
11. `test_validation_phone_search_avatar_holidays_and_pagination` (**Added**): Tests spaces-only `400` rejections, `^\d{10}$` phone rejections, partial/mixed-case/full-name search + `%` escape, employee self-profile editing + `403` on restricted fields (`roles`, `salary`), avatar upload/serve/delete (`#20`), Admin->Employee holiday CRUD sync (`#26`), and unified pagination shape (`#11, #12, #13, #20, #26, #32, #34`).
12. `test_data_consistency_absent_timing_and_payroll_parity` (**Added**): Tests IST shift rules (`09:15` on-time, `09:30` late=30m, `17:00` early=60m, `22:00`–`06:00` cross-midnight=480m), Dashboard `absent_today == /api/attendance/absent` total, working-day trend coverage for Dec 15–18 & Dec 21 + holiday Dec 25 non-absence, Dashboard vs Leave Management count parity, year filter isolation (`2025` vs `2026`), Admin vs Payroll Finance payroll net parity, and `payroll_finance` read-only leave access (`#14, #15, #16, #17, #18, #19, #24, #28, #29, #31`).
13. `test_recruitment_hr_requests_duplicate_guards_and_actions` (**Added**): Tests job-specific candidate filtering (`?job_id=`), duplicate candidate `409` guard, full multi-line HR request descriptions + duplicate `409` guard, optional `reason` on Apply Leave, and duplicate correction/expense protections (`#22, #23, #27, #32, #33`).

---

## 4. Browser Verification Evidence (`http://localhost:5173`)

Two interactive headless browser verification runs executed against local Vite (`5173`) + Flask (`5000`) connected to local MySQL `qorolabs_hrms`:

### Run 1 — Light Mode, Dark Mode, Responsive Viewports & Payroll Finance (`8bbbf10d-8f1b-4af7-b405-3052a9e37453`)
- **Console Errors:** `0` across all pages and modals.
- **API Errors (`>=400`):** `0` across all authenticated pages (`2` expected `401` responses from initial `/auth/me` check on unauthenticated `/login`).
- **Verified Outcomes:**
  - `/login` displays only Work Email + Password with Show/Hide toggle; zero role/category tabs (`#1`).
  - Company Admin (`admin@qorolabs.com`) redirected to `/dashboard`; `"Our Employees"` card removed (`#5`); 4 distinct charts rendered (`#6`); `Department Distribution` legend formatted cleanly with percentages and no label overlap (`#9`).
  - Sidebar has hidden scrollbar while remaining scrollable to `Company Settings` & `Sign Out` (`#4`).
  - Clicking `Absent Today` (`8`) opened modal `"Absent Today (2026-12-28 — 8)"` listing all 8 matching employees (`EMP-0001..EMP-0008`) (`#18`).
  - `/users` listed 8 users & 5 roles (`#21`); `/recruitment` displayed `Siddharth Menon` under `Full-Stack Python & React Engineer` (`#22`); `/hr-requests` announcements displayed `HIGH` / `NORMAL` priority badges (`#25`) and full modal descriptions (`#23`); `/leave` displayed `Company Holidays (3)` (`#26`); `/reports` showed `January`–`December` (`#30`).
  - Dark Mode toggled via topbar persisted cleanly across `/dashboard`, `/employees`, `/recruitment`, `/users`, and `/reports` with strong text/card/table/chart contrast (`#7`).
  - Tested `1920x1080` desktop (expanded sidebar, 7 KPI cards in 1 row, 2x2 charts) and `390x844` mobile (2-column KPI grid, drawer menu) (`#2`).
  - Payroll Finance (`payroll@qorolabs.com`) auto-landed on `/payroll`, saw `Leave Management` in sidebar (`#28`) and opened `/leave` with `0` errors; `November 2026` Monthly Payroll Net displayed **`₹7,04,400`** identically across Admin Dashboard, Finance Dashboard, and `/payroll` (`#31`).
- **Spotted Defects Fixed Immediately After Run 1:**
  - Fixed Dashboard `Featured Job Openings` button reading `job.applicant_count` (`0`) instead of `job.candidate_count` (`1`).

### Run 2 — Post-Fix Re-Verification & Employee Role QA (`26786916-bfbc-4b01-b54c-738dbc74e267`)
- **Console Errors:** `0` | **API `>=400` Errors:** `0`.
- **Verified Outcomes:**
  - Company Admin Dashboard `Featured Job Openings` now displays **`View Applicants (1)`**, and clicking it navigates to `/recruitment?job_id=1` filtered to `Siddharth Menon` (`#19, #22`).
  - Employee (`employee@qorolabs.com` / Arjun Verma) landed cleanly on `/dashboard`, switched Year filter `2026` -> `2025` -> `2026` updating `/reports/dashboard?month=12&year=2025` metrics/charts (`#16`), viewed all 3 holidays on `/leave` (`#26`), and opened `/employees/5` seeing `Edit Profile` & `Upload Photo` buttons (`#20`).
  - Visual review of Run 2's profile screenshot (`final_step_18.png`) caught `EMP-0005` overlapping the hero bottom edge; fixed immediately in `EmployeeProfilePage.jsx` (putting negative top margin only on avatar wrapper), followed by a clean re-run of Vitest `5/5`, Vite build (`14.82s`), and `pytest` (`13/13`).

---

## 5. Action Buttons Audit Checklist (#33)

| Page / Module | Verified Actions Wired with Backend & User Feedback |
|---|---|
| `LoginPage` | Sign In, Show/Hide Password eye button, Forgot Password (request & reset flow), Remember Email checkbox |
| `DashboardPage` | All 7 KPI card clicks (`Absent Today` -> modal list), Dept/Month/Year/Attendance/Leave filters, Reset, Featured Jobs `View Applicants (N)` & `View All` |
| `UsersPage` | Admin Search/Role/Status filters, Role & Dept/Desig edit modal, Activate/Deactivate toggle (`ConfirmModal`), Roles & Permissions view tab |
| `EmployeesPage` | Search (debounced), Dept/Status filters, Add Employee, Card/Table view toggle, Export CSV, View Profile, Deactivate / Reactivate (`ConfirmModal`) |
| `EmployeeProfilePage` | Edit Personal Profile modal (`10-digit` phone check), Upload/Change/Remove Photo, Upload/Download/Delete Document |
| `OrganizationPage` | Tab switch (Departments, Designations, Branches), Search, Add/Edit modal, Deactivate/Reactivate (`ConfirmModal`), Export CSV |
| `AttendancePage` | Check In, Check Out, Manual Mark (HR), Tabs (Logs, Corrections, Absent Today), Request Correction, Approve/Reject Correction, Export CSV |
| `LeavePage` | Year & Status filters, Apply Leave (reason optional), Approve/Reject (HR/Mgr), Company Holidays tab (Employee-visible), Adjust Balance (Admin), Create Leave Type, Export CSV |
| `PerformancePage` | Create Review Cycle (HR/Admin), Create/Edit/Delete Goal (`ConfirmModal`), +20% Progress, Submit Self-Assessment, Manager Evaluation |
| `PayrollPage` | Set Salary Structure, Create/Edit/Deactivate/Reactivate Salary Component (`ConfirmModal`), Run Payroll, Preview Items modal, Approve & Mark Paid, Export CSV |
| `PayslipsPage` | View itemized Payslip modal (Earnings & Deductions in INR, January–December), Print, Export CSV |
| `RecruitmentPage` | Post/Edit/Close Job Opening, Add Candidate (10-digit phone + resume), View Applicants filtered by Job ID, Schedule Interview modal, Download Resume (`blob`), Update Stage |
| `OnboardingPage` | Add Onboarding Task, Mark Complete (HR/Admin or task owner), Initiate Offboarding modal, Complete Exit (`ConfirmModal`) |
| `AssetsPage` | Add/Edit Asset modal, Assignment History modal, Assign Employee, Mark Returned |
| `ExpensesPage` | Search & Status filter, Submit Expense + Receipt upload, View Expense Details modal, Download Receipt (`blob`), Approve/Reject/Reimburse |
| `HRRequestsPage` | Search & Status filters, Submit HR Request, View Full Description modal, Mark In Progress / Mark Resolved, Publish/Archive Announcement (`ConfirmModal`) |
| `SettingsPage` | Save Company/Attendance Rules, Add/Edit/Delete Holiday (`ConfirmModal`), Quick User Role change + link to `/users`, Audit Logs table & CSV |
| `ReportsPage` | Department/Month (January–December)/Year filters, 7 Report tabs (`Department`..`Payroll`), Interactive chart, Paginated table & CSV Export |
