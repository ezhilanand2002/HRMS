# QoroLabs HRMS — Phase 1 Technical Audit & Implementation Plan

**Audit Date:** 2026-12-28  
**Repository:** `d:\HRMS` (`main` branch, `https://github.com/ezhilanand2002/HRMS`)  
**Target Environment Checked:** `backend/.env` -> `DB_HOST=localhost`, `DB_PORT=3306`, `DB_NAME=qorolabs_hrms` (local MySQL 8.x; production Filess.io DB untouched)

---

## 1. Architecture & Version Verification

| Layer | Expected Stack | Observed in Repository | Status |
|---|---|---|---|
| **Admin Web Frontend** | React 18.3, Vite 6, JS, Bootstrap 5.3, React Router 7, Axios, Recharts, Lucide | `react ^18.3.1`, `vite ^6.0.6` (`v6.4.6`), `bootstrap ^5.3.3`, `react-router-dom ^7.1.1`, `axios ^1.7.9`, `recharts ^2.15.0`, `lucide-react ^0.469.0`, `react-hook-form ^7.54.2`, `vitest ^2.1.8` (`v2.1.9`) | Verified Match |
| **Backend API** | Python Flask 3.0, REST APIs, SQLAlchemy, Flask-Migrate, JWT, CORS, Flask-Limiter, PyMySQL, Gunicorn | Python `3.14.0`, `Flask==3.0.0`, `Flask-SQLAlchemy==3.1.1`, `SQLAlchemy==2.0.51`, `Flask-Migrate==4.1.0`, `alembic==1.20.0`, `Flask-JWT-Extended==4.7.4`, `Flask-Cors==4.0.0`, `Flask-Limiter==4.1.1`, `marshmallow==4.3.1`, `PyMySQL==1.2.0`, `Werkzeug==3.0.1`, `gunicorn>=21.2.0`, `pytest==9.1.1` | Verified Match |
| **Database** | MySQL 8.x, normalized schema | 40 SQLAlchemy models / 40 tables via `migrations/versions/8dcce09f3893_initial_qorolabs_hrms_schema.py` | Verified Match |
| **Employee Mobile App** | React Native, Expo 52 | `expo ~52.0.0`, `react-native 0.76.5`, `@react-navigation/native ^7.0.0`, `axios ^1.7.9`, `expo-secure-store ~14.0.0` | Verified Match |
| **Deployment** | Vercel, Render, Filess.io, GitHub | `admin-frontend/vercel.json`, `vercel.json`, `render.yaml`, `backend/Procfile`, `backend/wsgi.py` (Render Gunicorn `--workers 1 --threads 4`, SQLAlchemy `pool_size=2, max_overflow=1`) | Verified Match |

---

## 2. Starting State Baseline (Database & Tests)

### 2.1 Local MySQL Row Counts (`localhost / qorolabs_hrms`)
- `companies`: 2 (`QoroLabs Technologies Pvt. Ltd.`, `Acme Labs Pvt. Ltd.`)
- `users`: 9, `roles`: 5 (`company_admin`, `hr_manager`, `manager`, `payroll_finance`, `employee`), `user_roles`: 9
- `departments`: 6, `designations`: 7, `branches`: 2, `employees`: 9
- `attendance`: 72 (`MIN=2026-12-01`, `MAX=2026-12-11`, 9 distinct weekdays), `attendance_corrections`: 1
- `leave_types`: 4, `leave_requests`: 3, `leave_balances`: 32
- `holidays`: 3 (`2026-01-01 New Year Day`, `2026-06-15 Founder's Day`, `2026-12-25 Year End Holiday`)
- `payroll_runs`: 1 (`11/2026`, `paid`, `total_gross=729600.00`, `total_deductions=25200.00`, `total_net=704400.00`), `payroll_items`: 8, `payslips`: 8
- `recruitment_jobs`: 1, `candidates`: 1, `hr_requests`: 1 (`description` length 56 chars), `announcements`: 1
- Duplicate check on `attendance(company_id, employee_id, attendance_date)`: 0 duplicates.

### 2.2 Existing Data Anomalies Found (Untouched)
1. **Phone numbers failing `^\d{10}$` (#13):** All 9 existing employee rows fail:
   - `EMP-0001` through `EMP-0008` (`Anand Sharma`, `Priya Nair`, `Rohan Kulkarni`, `Kavita Iyer`, `Arjun Verma`, `Sneha Reddy`, `Vikram Desai`, `Aisha Patel`, `company_id=1`) store `'+91-98450-10100'`.
   - `ACME-001` (`Meera Joshi`, `company_id=2`) stores `NULL`.
2. **Missing Attendance Dates (#17):** Local `attendance` contains rows only for `2026-12-01` through `2026-12-11` (`seed.py:277` loops `range(1, min(today.day, 12))`). Dates `2026-12-15, 16, 17, 18, 21` have **0 database rows** (none are holidays, all are Mon–Fri weekdays).

### 2.3 Baseline Automated Checks
- **Backend (`cd d:\HRMS\backend && python -m pytest -v`):** **9 passed** in `35.62s` (`tests/test_hrms_backend.py` against `qorolabs_hrms_test`).
- **Admin Frontend (`cd d:\HRMS\admin-frontend && npm test`):** **4 passed** (`src/__tests__/AdminDashboard.test.jsx`).
- **Admin Frontend Build (`npm run build`):** Succeeded in `17.83s` (`dist/assets/index-Dzl32c3H.js` = `906.22 kB`, triggers Vite >500 kB chunk warning — code-splitting recommended in Phase 4).

---

## 3. Complete Issue-to-File Mapping & Root Causes (Items 1–34)

### Module 1 — UI/UX and Navigation
1. **Login page (`#1`):**
   - *Root Cause:* `admin-frontend/src/pages/LoginPage.jsx:21-50, 173-194` renders `WORKSPACE_MODES` category tabs (`Admin & HR`, `Manager`, `Payroll`, `Employee`) that only change the email placeholder (`line 215`). `onSubmit` (`line 93`) always navigates to `/dashboard` regardless of role. `backend/app/routes/auth_routes.py:41` reads `company_slug` which isn't in `LoginSchema` (`schemas/__init__.py:10-12`, causing 400 if ever passed). `employee-mobile/src/screens/AuthScreens.js:23-24` hardcodes demo credentials.
   - *Files:* `admin-frontend/src/pages/LoginPage.jsx`, `admin-frontend/src/App.jsx`, `backend/app/schemas/__init__.py`, `backend/app/routes/auth_routes.py`, `employee-mobile/src/screens/AuthScreens.js`.
2. **Consistent website sizing (`#2`):**
   - *Root Cause:* `admin-frontend/src/styles/theme.css` inherits default 16px root sizing with wide hero/card/table paddings (`1.75rem 2rem` hero, `1.35rem 1.5rem` content, `66px` topbar, `256px` sidebar), making 100% zoom feel oversized compared to 80% zoom; only one breakpoint (`991.98px`) exists.
   - *Files:* `admin-frontend/src/styles/theme.css`, `admin-frontend/src/layouts/DashboardLayout.jsx`.
3. **Loading and response time (`#3`):**
   - *Root Cause:* `DashboardLayout.jsx:93-95` re-fetches `/notifications?per_page=8` on every route change (`[location.pathname]`). `DashboardPage.jsx:57-61` fires `teamPreview` (`/employees?per_page=3`) even for `employee` role. `RecruitmentPage.jsx:28-52` loads all 4 tabs eagerly. `employee-mobile/src/context/AuthContext.js:40` makes a redundant `GET /auth/me` immediately after `POST /auth/login`. `api.js:25` causes full-page `window.location.href = "/login"` reloads. Missing SQLAlchemy eager loading (`joinedload`) causes N+1 queries inside `to_dict()` (`Employee.to_dict`, `RecruitmentJob.to_dict`, `Candidate.to_dict`, `Interview.to_dict`, `LeaveRequest.to_dict`). Single 906 kB JS bundle.
   - *Files:* `admin-frontend/src/layouts/DashboardLayout.jsx`, `admin-frontend/src/pages/*.jsx`, `admin-frontend/vite.config.js`, `admin-frontend/src/App.jsx`, `backend/app/routes/*.py`, `employee-mobile/src/context/AuthContext.js`.
4. **Sidebar scrollbar (`#4`):**
   - *Root Cause:* `.hrms-nav-scroll` (`admin-frontend/src/styles/theme.css:126-130`) uses `overflow-y: auto` without `scrollbar-width: none` or `::-webkit-scrollbar { display: none; }`.
   - *Files:* `admin-frontend/src/styles/theme.css`, `admin-frontend/src/layouts/DashboardLayout.jsx`.
5. **Dashboard Employee Card (`#5`):**
   - *Root Cause:* `admin-frontend/src/pages/DashboardPage.jsx:392-414` renders an `"Our Employees"` preview card block alongside KPI cards (`Total Employees`, `Active Employees`). Confirmation requested on whether `"Our Employees"` is the exact card to remove.
   - *Files:* `admin-frontend/src/pages/DashboardPage.jsx`.
6. **Dashboard graphs (`#6`):**
   - *Root Cause:* `DashboardPage.jsx:255-355` renders 6 heavy charts simultaneously regardless of redundancy/role density (`Monthly Attendance Trend`, `Department Distribution`, `Leave Statistics`, `Payroll Overview`, `Employee Performance`, `Employee Growth`).
   - *Files:* `admin-frontend/src/pages/DashboardPage.jsx`, `backend/app/routes/reports_routes.py`.
7. **Dark mode contrast (`#7`):**
   - *Root Cause:* `AuthContext.jsx:27` sets `data-theme="dark"` on `<html>` without Bootstrap's `data-bs-theme="dark"` or Bootstrap CSS variable overrides (`--bs-body-bg`, `--bs-body-color`, `--bs-table-bg`, `--bs-secondary-color`). Consequently `.table`, `.text-muted`, `.text-secondary`, `.list-group-item`, `.btn-light`, `.btn-close`, `.dropdown-item`, `.input-group-text`, and Recharts (`#e4e7ec` gridlines, `#0f2c3f` dark strokes, white `<Tooltip />`) fail 4.5:1 contrast.
   - *Files:* `admin-frontend/src/context/AuthContext.jsx`, `admin-frontend/src/styles/theme.css`, `admin-frontend/src/pages/DashboardPage.jsx`, `admin-frontend/src/pages/ReportsPage.jsx`, `admin-frontend/src/pages/*.jsx`.
8. **Navigation (`#8`):**
   - *Root Cause:* `DashboardLayout.jsx:225-233` `+ Job Post` button only calls `navigate("/recruitment")` without opening the post modal. `RecruitmentPage.jsx:169` exposes stage select to `manager` even though `canManage` (`line 26`) excludes `manager`. Sidebar `NAV_GROUPS` omits `payroll_finance` on Attendance/Leave/Performance and `manager` on Onboarding/Assets even though `App.jsx` allows them. Query-string routes (`/employees?search=...`, `/leave?status=pending`, `/attendance`) aren't synchronized cleanly.
   - *Files:* `admin-frontend/src/layouts/DashboardLayout.jsx`, `admin-frontend/src/App.jsx`, `admin-frontend/src/pages/RecruitmentPage.jsx`, `LeavePage.jsx`, `AttendancePage.jsx`, `EmployeesPage.jsx`.
9. **Department Distribution (`#9`):**
   - *Root Cause:* `DashboardPage.jsx:272-286` renders `<Pie innerRadius={55} outerRadius={90}>` inside `height={270}` with `<Legend />` at bottom and no truncation/wrap handling, causing legend/chart crowding and overlap with long department names or many slices.
   - *Files:* `admin-frontend/src/pages/DashboardPage.jsx`.

### Module 2 — Authentication, Search and Validation
10. **Refresh Access Token (`#10`):**
    - *Root Cause:* `admin-frontend/src/services/api.js` and `employee-mobile/src/services/api.js` do **not** store/use `refresh_token` or intercept `401` to call `POST /api/auth/refresh`. `AuthContext.jsx` discards `refresh_token`. Backend `logout()` (`auth_routes.py:88-97`) only revokes access JTI into in-memory `REVOKED_JTIS` (lost across restarts/workers, refresh token unrevoked).
    - *Files:* `admin-frontend/src/services/api.js`, `admin-frontend/src/context/AuthContext.jsx`, `employee-mobile/src/services/api.js`, `employee-mobile/src/context/AuthContext.js`, `backend/app/routes/auth_routes.py`, `backend/app/models/auth.py` (optional DB token blocklist if needed — ask before schema change).
11. **Search (`#11`):**
    - *Root Cause:* No debouncing or `AbortController` cancellation in `EmployeesPage.jsx` or other list pages. `GET /api/employees` (`employee_routes.py:77-95`) does not match full `"First Last"` strings and does not escape `%`/`_` SQL wildcards. `EmployeesPage.jsx` ignores URL `?search=` updates while already mounted.
    - *Files:* `admin-frontend/src/pages/*.jsx`, `admin-frontend/src/components/DataTable.jsx`, `backend/app/routes/*.py`, `backend/app/utils/helpers.py`.
12. **Whitespace validation (`#12`):**
    - *Root Cause:* Marshmallow schemas (`backend/app/schemas/__init__.py`) and `PUT` route handlers validate *before* `.strip()` or skip stripping entirely, allowing `"   "` to pass and persist `""`. Frontend HTML `required` and `react-hook-form` rules lack whitespace checks and `.trim()` before submit.
    - *Files:* `backend/app/schemas/__init__.py`, `backend/app/routes/*.py`, `admin-frontend/src/pages/*.jsx`, `employee-mobile/src/screens/*.js`.
13. **Phone number validation (`#13`):**
    - *Root Cause:* `^\d{10}$` is not enforced anywhere in Marshmallow schemas, route handlers, React forms, or React Native inputs. Existing 9 seeded/local employee records fail this rule (`+91-98450-10100` / `NULL`).
    - *Files:* `backend/app/schemas/__init__.py`, `backend/app/routes/employee_routes.py`, `org_routes.py`, `operations_routes.py`, `backend/app/seed.py`, `admin-frontend/src/pages/*.jsx`, `employee-mobile/src/screens/*.js`.

### Module 3 — Dashboard and Data Consistency
14. **Absent count discrepancy (`#14`):**
    - *Root Cause:* `reports_routes.py:92` calculates `absent_today = max(0, active_employees - present_today - on_leave_today)` (ignoring weekends/holidays and double-counting overlapping leave+attendance), whereas `attendance_trend` (`L167-168`) and `module_reports("attendance")` (`L312-313`) only count explicit `Attendance.status == "absent"`.
    - *Files:* `backend/app/services/attendance_service.py` (centralize helper), `backend/app/routes/reports_routes.py`, `backend/app/routes/attendance_routes.py`.
15. **Leave count discrepancy (`#15`):**
    - *Root Cause:* `reports_routes.py:82-86` (`pending_leave_approvals`) counts `LeaveRequest` rows across all years without year/status filters, while `leave_statistics` (`L180-196`) sums `total_days` filtered by `year` and `leave_status`, and `LeavePage.jsx` displays request rows without matching filters.
    - *Files:* `backend/app/routes/reports_routes.py`, `backend/app/routes/leave_routes.py`, `admin-frontend/src/pages/DashboardPage.jsx`, `admin-frontend/src/pages/LeavePage.jsx`.
16. **Year filters (`#16`):**
    - *Root Cause:* In `reports_routes.py`, `summary` KPIs, `department_distribution`, and `performance_summary` ignore `year`; `monthly_payroll` falls back across years (`L98-103`). Employee Dashboard (`DashboardPage.jsx`) shares `/reports/dashboard` with limited year-scoped feedback.
    - *Files:* `backend/app/routes/reports_routes.py`, `admin-frontend/src/pages/DashboardPage.jsx`, `admin-frontend/src/pages/ReportsPage.jsx`.
17. **Missing attendance dates (`#17`):**
    - *Root Cause:* (a) Database has rows only for Dec 1–11, 2026 (`seed.py:277` `min(today.day, 12)`). (b) `reports_routes.py:159-169` aggregates only existing `Attendance` rows without generating calendar working-day buckets for Dec 15, 16, 17, 18, 21, and only counts explicit `status == "absent"`, leaving absent `0`. (c) `Company.timezone` (`"Asia/Kolkata"`) is unused; server uses naive `date.today()` / `datetime.now()`.
    - *Files:* `backend/app/routes/reports_routes.py`, `backend/app/services/attendance_service.py`, `backend/app/utils/helpers.py`, `admin-frontend/src/pages/AttendancePage.jsx`.
18. **Absent Today (`#18`):**
    - *Root Cause:* `DashboardPage.jsx:93, 203` navigates to `/attendance` with no absent-employee endpoint or modal/list. `AttendancePage.jsx` shows only `Attendance` DB records (so unrecorded absentees don't appear).
    - *Files:* `backend/app/routes/attendance_routes.py`, `backend/app/routes/reports_routes.py`, `admin-frontend/src/pages/DashboardPage.jsx`, `admin-frontend/src/pages/AttendancePage.jsx`.
19. **Overall data consistency (`#19`):**
    - *Root Cause:* Dashboard KPIs, chart aggregations, and detail routes use separate ad-hoc queries rather than shared service functions.
    - *Files:* `backend/app/services/`, `backend/app/routes/reports_routes.py`, `backend/tests/`.

### Module 4 — Roles and Employee Management
20. **Employee profile editing (`#20`):**
    - *Root Cause:* `EmployeeProfilePage.jsx` and mobile `MyProfileScreen` are read-only with no edit modal and no profile picture upload/replace/remove UI. Backend `PUT /api/employees/<id>` (`employee_routes.py:290-302`) blocks `avatar_url` updates, and no avatar upload/serve/delete endpoint exists. `UPLOAD_FOLDER` on Render free tier is ephemeral unless backed by persistent storage / object store.
    - *Files:* `backend/app/routes/employee_routes.py`, `backend/app/utils/helpers.py`, `admin-frontend/src/pages/EmployeeProfilePage.jsx`, `employee-mobile/src/screens/HomeAndProfileScreens.js`.
21. **User Management (`#21`):**
    - *Root Cause:* No dedicated `/users` route or sidebar item exists; only a basic inline role dropdown inside `SettingsPage.jsx:143-165` (`company_admin` only), missing user search, department/designation updates, activate/deactivate controls, and role-permission matrix visibility.
    - *Files:* `backend/app/routes/auth_routes.py`, `admin-frontend/src/App.jsx`, `admin-frontend/src/layouts/DashboardLayout.jsx`, new/updated `UsersPage.jsx` / `SettingsPage.jsx`.

### Module 5 — Recruitment and HR Requests
22. **View Applicants (`#22`):**
    - *Root Cause:* `RecruitmentPage.jsx:145-147` `View Applicants` calls `setTab("candidates")` without passing `job_id`, so all candidates across all jobs display. (`GET /api/recruitment/candidates` already supports `?job_id=` at `operations_routes.py:228`).
    - *Files:* `admin-frontend/src/pages/RecruitmentPage.jsx`, `backend/app/routes/operations_routes.py`.
23. **HR Request descriptions (`#23`):**
    - *Root Cause:* Local DB `hr_requests` record #1 has its full description (`"Need employment verification letter for apartment lease."`), and `HRRequest.to_dict()` returns it, **but** `admin-frontend/src/pages/HRRequestsPage.jsx:114-138` omits the `description` column and has no view-detail modal.
    - *Files:* `admin-frontend/src/pages/HRRequestsPage.jsx`, `backend/app/routes/operations_routes.py`.

### Module 6 — Attendance, Holidays and Leave
24. **Attendance timing (`#24`):**
    - *Root Cause:* `Company` defines shift defaults (`09:00`–`18:00`, `15` min grace, `480` min OT threshold, `Asia/Kolkata`), but `attendance_routes.py` uses server OS `date.today()`/`datetime.now()` (UTC on Linux cloud hosts!) instead of `Company.timezone` (`Asia/Kolkata`), `parse_datetime` strips `tzinfo` without converting offsets, `check_out` fails across midnight (`attendance_date == today`), and `late_minutes` records full minutes after `09:00` when `> grace` without explicit confirmation.
    - *Files:* `backend/app/utils/helpers.py`, `backend/app/services/attendance_service.py`, `backend/app/routes/attendance_routes.py`, `admin-frontend/src/pages/AttendancePage.jsx`, `employee-mobile/src/screens/AttendanceScreens.js`.
25. **HR Announcements – Absent text (`#25`):**
    - *Root Cause:* `admin-frontend/src/pages/HRRequestsPage.jsx:102` passes `status={a.priority === "high" || a.priority === "urgent" ? "absent" : "open"}` to `<StatusBadge>`, rendering literal **`ABSENT`** / **`OPEN`** text on announcements instead of priority badges (`HIGH` / `URGENT` / `NORMAL`).
    - *Files:* `admin-frontend/src/pages/HRRequestsPage.jsx`, `admin-frontend/src/components/DataTable.jsx`.
26. **Company holidays (`#26`):**
    - *Root Cause:* Backend `GET /api/settings/holidays` allows all staff (`ALL_STAFF_ROLES`), but has no `PUT` update endpoint (only `POST` & `DELETE`), doesn't check branch scoping cleanly, and isn't checked during attendance marking/absent calculation; on web `SettingsPage` blocks non-Admin/HR (`App.jsx:71`) and mobile has **zero** Holiday Calendar view.
    - *Files:* `backend/app/routes/org_routes.py`, `backend/app/services/attendance_service.py`, `admin-frontend/src/App.jsx`, `DashboardLayout.jsx`, `SettingsPage.jsx`/`LeavePage.jsx`, `employee-mobile/src/screens/LeaveScreens.js` & `AppNavigator.js`.
27. **Apply Leave (`#27`):**
    - *Root Cause:* Both web (`LeavePage.jsx`) and mobile (`LeaveScreens.js`) treat `reason` as strictly required (`min=3`), mobile lacks date pickers/validation (`end >= start`), and `calculate_leave_days` (`leave_service.py`) returns `0.5` for `is_half_day` without validating non-working days/holidays or `LeavePolicy.allow_half_day`.
    - *Files:* `backend/app/schemas/__init__.py`, `backend/app/routes/leave_routes.py`, `backend/app/services/leave_service.py`, `admin-frontend/src/pages/LeavePage.jsx`, `employee-mobile/src/screens/LeaveScreens.js`.
28. **Payroll Finance Leave Management (`#28`):**
    - *Root Cause:* `DashboardLayout.jsx:46` hides `Leave Management` from `payroll_finance` even though `App.jsx:61` permits it. Clarify whether `payroll_finance` should get self-service leave only or company-wide read-only LWP/approved-leave visibility.
    - *Files:* `admin-frontend/src/layouts/DashboardLayout.jsx`, `admin-frontend/src/pages/LeavePage.jsx`, `backend/app/routes/leave_routes.py`.

### Module 7 — Payroll and Reports
29. **Admin Dashboard payroll synchronization (`#29`):**
    - *Root Cause:* `reports_routes.py:96-104` uses `month`/`year` fallback to latest `PayrollRun` (ignoring `status` and `department_id`); `PayrollPage.jsx` does not refresh or invalidate any shared dashboard cache and `PayrollRun` totals vs `PayrollPage` tab data can appear out of sync across periods.
    - *Files:* `backend/app/routes/reports_routes.py`, `backend/app/routes/payroll_routes.py`, `admin-frontend/src/pages/DashboardPage.jsx`, `PayrollPage.jsx`.
30. **Month filter (`#30`):**
    - *Root Cause:* `admin-frontend/src/pages/ReportsPage.jsx:124` (and `PayrollPage.jsx:124`) displays `"Month 01"`..`"Month 12"`, and CSV export (`ReportsPage.jsx:99`) exports raw integer month without month name or year.
    - *Files:* `admin-frontend/src/pages/ReportsPage.jsx`, `admin-frontend/src/pages/PayrollPage.jsx`, `admin-frontend/src/components/DataTable.jsx`.
31. **Monthly Payroll Net discrepancy (`#31`):**
    - *Root Cause:* `reports_routes.py` converts `Decimal` totals to `float` (`L104, 212`), ignores `department_id` on payroll KPI/chart (`L96-104, 200-214`), falls back across periods on KPI but not on `payroll_overview` (`L202`), and `ReportsPage` / `PayrollPage` (`Salary Structures` vs `Payroll Runs`) compare different underlying totals (`EmployeeSalary.net_salary` vs `PayrollRun.total_net` including OT & LWP). Using one authoritative `Decimal`-based summary helper across Dashboard, Payroll, and Reports resolves all discrepancies.
    - *Files:* `backend/app/services/payroll_service.py`, `backend/app/routes/reports_routes.py`, `backend/app/routes/payroll_routes.py`, `admin-frontend/src/pages/DashboardPage.jsx`, `PayrollPage.jsx`, `ReportsPage.jsx`.

### Module 8 — General Functionality and Pagination
32. **Duplicate actions (`#32`):**
    - *Root Cause:* Majority of action/submit buttons across 15+ frontend pages and 5 mobile screens have no `submitting` state or `disabled` attribute; backend lacks idempotency / duplicate-guard checks on `holidays` (500 on `IntegrityError`), `corrections`, `hr_requests`, `expenses`, `candidates`, `salaries`, and `payslip_number` uniqueness is global rather than `(company_id, payslip_number)`.
    - *Files:* All `admin-frontend/src/pages/*.jsx`, `employee-mobile/src/screens/*.js`, `backend/app/routes/*.py`, `backend/app/models/payroll.py`.
33. **Action buttons (`#33`):**
    - *Root Cause:* Missing/incomplete action wiring identified across Organization (no Delete/Deactivate), Performance (no Edit/Delete goal, no Cycle create UI), Payroll (no Edit/Delete Salary/Component), Recruitment (no Edit/Close job, no Resume download, no Interview schedule UI, `manager` exposed to stage select), Onboarding (Complete button shown to all roles, no Offboarding actions), Expenses (no receipt download/preview), HR Requests (only Mark Resolved, no View detail), Settings (unconfirmed delete/role change).
    - *Files:* `admin-frontend/src/pages/*.jsx`, `backend/app/routes/*.py`.
34. **Standardized pagination (`#34`):**
    - *Root Cause:* Backend `paginate_query` is omitted on 16 list endpoints, and early-return empty payloads omit `has_next`/`has_prev`. Frontend only passes `pagination` on 3 tables (`EmployeesPage` table only, `AttendancePage` Logs, `LeavePage` Requests), and `AttendancePage.jsx:191-199` fails to reset `page` to `1` on filter changes.
    - *Files:* `backend/app/utils/helpers.py`, `backend/app/routes/*.py`, `admin-frontend/src/components/DataTable.jsx`, `admin-frontend/src/pages/*.jsx`, `employee-mobile/src/screens/*.js`.

---

## 4. Phased Implementation Plan (Awaiting Approval at Gate 1)

1. **Phase 2 — Node.js Feasibility Report (`docs/hrms/NODEJS_FEASIBILITY.md`):**
   - Complete Flask-vs-Node.js comparison (12 dimensions), full Flask-to-Express API mapping, PBKDF2-SHA256 / JWT / MySQL / React / Expo compatibility analysis, and 3 migration options (A/B/C) with recommendation (no Flask files deleted or modified for migration).
2. **Phase 3 — Backend Fixes (Batch-by-Batch on Feature Branch):**
   - Batch 3A: Auth, JWT refresh + persistent/complete token revocation, deactivated user checks, login schema (`#1, #10, #21`).
   - Batch 3B: Centralized trimming/whitespace validation & `^\d{10}$` phone validation (`#12, #13`), search hardening (`#11`), pagination standardization (`#34`), duplicate/idempotency protections (`#32`).
   - Batch 3C: Timezone (`Asia/Kolkata`) & attendance timing (`#24`), missing dates / absent rule (`#17, #18`), unified dashboard/attendance/leave/payroll consistency services (`#14, #15, #16, #19, #29, #31`).
   - Batch 3D: Profile edit + avatar upload (`#20`), User Management APIs (`#21`), Recruitment applicants & HR Requests (`#22, #23`), Company holidays CRUD + sync (`#26`), Apply Leave (`#27`), Payroll Finance Leave permissions (`#28`).
3. **Phase 4 — Admin Frontend & Mobile Fixes:**
   - Login cleanup (`#1`), 401 refresh interceptor with request queue (`#10`), sizing/zoom CSS (`#2`), hidden sidebar scrollbar (`#4`), dark mode contrast & Recharts theme (`#7`), Department Distribution pie fix (`#9`), Dashboard card/chart cleanup + Absent Today list + Year/Month filters (`#5, #6, #14–#19, #29–#31`), User Management UI (`#21`), Employee Profile edit & photo (`#20`), Recruitment/HR Requests/Announcements/Holidays/Leave/Payroll Finance/Pagination/Duplicate & Action button audit (`#8, #11–#13, #22–#28, #30, #32–#34`), mobile compatibility updates (`#10, #13, #20, #24, #26, #27, #32, #34`).
4. **Phase 5 — UI/UX Polish (greytHR Usability Reference):**
   - Consistent enterprise layout, spacing, loading skeletons/spinners, bundle splitting (`manualChunks`), light + dark browser screenshot verification.
5. **Phase 6 — Full Testing (`docs/hrms/TEST_REPORT.md`):**
   - Verify every item `1–34` across two test companies & all 5 roles, plus responsive/light/dark browser checks and mobile API compatibility.
6. **Phase 7 — Deployment Preparation (`docs/hrms/FINAL_REPORT.md`):**
   - Verify Vercel, Render, Filess.io configs, CORS, env vars, DB backup & rollback guide; await deployment approval.

---

## 5. Questions & Decisions Needed Before Phase 3 Edits

Please confirm the following items so we avoid assumptions and preserve data integrity:

1. **Item #5 (Dashboard Employee Card):** `DashboardPage.jsx` has a bottom-right **"Our Employees"** showcase card (listing 3 employee profile cards) plus the KPI count cards (`Total Employees`, `Active Employees`). Confirm **"Our Employees"** is the card to remove.
2. **Item #13 (Existing Non-10-Digit Phone Records):** All 9 existing local employee records fail `^\d{10}$` (`+91-98450-10100` on `EMP-0001..EMP-0008`, `NULL` on `ACME-001`). Approve normalizing `EMP-0001..0008` in local DB + `seed.py` to `9845010100` (and whether `phone` is nullable or required for `ACME-001` / new employees)?
3. **Item #17 & #24 (Absence Rule & Shift Timings):**
   - `Company` currently defines: `work_week_days = Mon–Fri`, `work_start_time = 09:00`, `work_end_time = 18:00`, `late_grace_minutes = 15`, `early_leave_grace_minutes = 15`, `overtime_threshold_minutes = 480`, `timezone = Asia/Kolkata`. Confirm these shift rules (and confirm whether `late_minutes` counts from `09:00` once `> 09:15`, or only excess past `09:15`).
   - Confirm the **absence rule** for missing dates (e.g., Dec 15, 16, 17, 18, 21, 2026): *For any working day `<= today` (IST, matching `work_week_days` and excluding company/branch holidays), active employees with `joining_date <= day` who have neither `present`/`half_day` attendance nor an `approved` leave are counted as `absent` in attendance trends/reports/Absent Today without inserting fabricated check-in records.*
4. **Item #20 (Profile Picture Persistent Storage):** Render's free filesystem is ephemeral (`uploads/` resets on redeploy). Should we store small validated avatars directly in MySQL (`LONGBLOB`/base64 or `avatar_data` column) or integrate an external object service like Cloudinary / S3 / Render Paid Disk?
5. **Item #27 (Apply Leave Optional Fields):** Currently `leave_type_id`, `start_date`, `end_date`, `reason` are required and `is_half_day` is optional. Should `reason` remain required or become optional?
6. **Item #28 (Payroll Finance Leave Management Permissions):** Should `payroll_finance` have:
   - **(A)** Self-service leave (apply/view own) + **company-wide read-only** approved/unpaid (LWP) leave view for payroll verification, OR
   - **(B)** Self-service leave only?
7. **Item #31 (Monthly Payroll Net Discrepancy):** Besides removing the cross-period fallback, applying `department_id` filtering consistently, and using `Decimal` math across Dashboard/Reports/Payroll, did HR observe a specific discrepancy between Admin and Payroll Finance (e.g., Dashboard card vs Payroll Salary Structures vs Payroll Runs)?
8. **Schema Changes Approval:** Confirm creating `revoked_tokens` (or storing refresh JTI / token version on `users`) for persistent logout/deactivation revocation (#10/#21) and updating `uq_payslip_number` to `(company_id, payslip_number)` (#32) via a safe Alembic migration.
