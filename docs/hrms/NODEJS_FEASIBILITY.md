# QoroLabs HRMS — Node.js Backend Feasibility Assessment

**Document:** Phase 2 Deliverable (`docs/hrms/NODEJS_FEASIBILITY.md`)  
**Date:** 2026-12-28  
**Scope:** Audit of existing Python Flask backend (`backend/`), evaluation of a proposed Node.js / Express.js 5 architecture, 12-factor comparison, Flask-to-Express API mapping, compatibility & risk analysis, and migration recommendation.  
**Rule Check:** No Flask files have been deleted or replaced; bug fixing continues in Flask unless an explicit migration decision is approved.

---

## 1. Audit of Existing Flask Backend (`d:\HRMS\backend`)

### 1.1 Directory & Module Structure
- **Entry & Deployment:** `run.py` (Flask CLI `init-db`, `seed`), `wsgi.py` (WSGI entrypoint), `Procfile` (`gunicorn --bind 0.0.0.0:$PORT --workers 1 --threads 4 wsgi:app`), `requirements.txt`, `.env` / `.env.example`.
- **Configuration (`app/config/`):**
  - `settings.py`: `BaseConfig`, `DevelopmentConfig`, `TestingConfig`, `ProductionConfig` reading env vars via `python-dotenv`; SQLAlchemy engine pooling (`pool_pre_ping`, `pool_recycle`, `pool_size=2`, `max_overflow=1`, `pool_timeout=30` tuned for Filess.io `max_user_connections=5`); CORS regex for `*.vercel.app` and localhost origins.
  - `database.py`: `verify_and_ensure_mysql_database()` verifying MySQL 8 via `PyMySQL` and auto-creating the schema if absent (never falling back to SQLite).
- **Extensions & Middleware (`app/extensions.py`, `app/middleware/auth.py`):**
  - SQLAlchemy 2.0 + Flask-Migrate (Alembic), Flask-JWT-Extended (HS256 access tokens `8h`, refresh tokens `30d`), Flask-CORS, Flask-Limiter (`memory://`), in-memory `REVOKED_JTIS` blocklist.
  - RBAC & Tenant Guards: `load_current_user()`, `require_auth`, `require_roles(...)`, `tenant_query(Model)`, `get_tenant_record(Model, id)` enforcing `company_id` exclusively from authenticated user/JWT claims.
- **Database Models (`app/models/`, 40 models / 40 MySQL tables):**
  - `auth.py`: `Company`, `Role`, `Permission`, `RolePermission`, `User`, `UserRole`, `AuditLog`
  - `organization.py`: `Department`, `Designation`, `Branch`, `Holiday`
  - `employee.py`: `Employee`, `EmployeeDocument`
  - `attendance.py`: `Attendance`, `AttendanceCorrection`
  - `leave.py`: `LeaveType`, `LeavePolicy`, `LeaveBalance`, `LeaveRequest`, `LeaveApproval`
  - `payroll.py`: `SalaryComponent`, `EmployeeSalary`, `PayrollRun`, `PayrollItem`, `Payslip`
  - `performance.py`: `PerformanceCycle`, `EmployeeGoal`, `PerformanceReview`
  - `operations.py`: `Notification`, `Announcement`, `RecruitmentJob`, `Candidate`, `Interview`, `OnboardingChecklist`, `OffboardingRecord`, `Asset`, `AssetAssignment`, `ExpenseCategory`, `Expense`, `HRRequest`
- **Business Services (`app/services/`):**
  - `attendance_service.py`: `compute_attendance_metrics()` (work minutes, late/early grace checks, overtime threshold, half-day status).
  - `leave_service.py`: `calculate_leave_days()` (excluding company work-week off days & branch/company holidays), `get_or_create_leave_balance()`, `validate_no_overlapping_leave()`.
  - `payroll_service.py`: `compute_salary_structure_totals()`, `count_working_days_in_month()`, `compute_employee_monthly_payroll()` using exact Python `decimal.Decimal` (`ROUND_HALF_UP`).
- **Validation & Utilities (`app/schemas/__init__.py`, `app/utils/helpers.py`):**
  - 9 Marshmallow 4.3 schemas + manual JSON parsing in remaining routes.
  - `parse_date`, `parse_datetime`, `paginate_query`, `record_audit_log`, `create_notification`, `allowed_file`, `save_uploaded_file` (`UPLOAD_FOLDER`, 10 MB limit, `secure_filename`).
- **Error Handling & Health (`app/__init__.py`):**
  - Custom JWT error callbacks (`401` JSON), `HTTPException` handler, global `Exception` rollback + `500` JSON handler, and `GET /api/health` (`SELECT 1`).
- **Tests (`tests/test_hrms_backend.py`):** 9 Pytest integration/unit checks against MySQL (`qorolabs_hrms_test`).

### 1.2 Observed Authentication, Hashing & Endpoint Surface
- **Password Hashing (`app/models/auth.py:138-142`):** Uses Werkzeug `generate_password_hash(raw_password, method="pbkdf2:sha256", salt_length=16)` — stored hashes start with `pbkdf2:sha256:<iterations>$<salt>$<digest>` (NOT bcrypt).
- **Total Surface:** 21 Flask blueprints (`/api/auth`, `/api/users`, `/api/roles`, `/api/companies`, `/api/departments`, `/api/designations`, `/api/branches`, `/api/settings`, `/api/employees`, `/api/attendance`, `/api/leave`, `/api/performance`, `/api/payroll`, `/api/payslips`, `/api/notifications`, `/api/recruitment`, `/api/onboarding`, `/api/assets`, `/api/expenses`, `/api/hr-requests`, `/api/reports`) plus `/api/health` (~85+ REST endpoints).

---

## 2. Proposed Node.js Architecture Evaluation

If QoroLabs HRMS were implemented on Node.js, the cleanest, lowest-bloat architecture matching our existing stack would be:

| Concern | Proposed Node.js Choice | Rationale |
|---|---|---|
| **Runtime & Framework** | **Node.js 22 LTS + Express.js 5** (ESM JavaScript, or TypeScript if strict typing is desired) | Express 5 natively awaits rejected async route promises (eliminating boilerplate try/catch wrappers). ESM JavaScript aligns directly with `admin-frontend` and `employee-mobile` without adding a compilation step, though TypeScript improves large-model safety. |
| **Database & ORM** | **MySQL 8 (`mysql2`) + Prisma ORM** *(or Sequelize 6)* | **Prisma** can run `prisma db pull` directly against the existing 40-table `qorolabs_hrms` MySQL schema, preserves exact column names/constraints (`@map`), uses `Decimal` (`prisma/decimal.js`) for monetary columns, and maintains strict connection pooling (`connection_limit=3` for Filess.io). |
| **Authentication & Security** | **`jsonwebtoken`**, Node built-in `crypto` (for `pbkdf2:sha256`) + `bcryptjs` (for newly rotated passwords or uniform `pbkdf2`), `cors`, `helmet`, `express-rate-limit` | Node `crypto.pbkdf2Sync` reproduces Werkzeug's `pbkdf2:sha256` hash format identically so existing passwords keep working without resets. |
| **Validation & Uploads** | **`zod`** (schema validation + `.trim()` / `^\d{10}$` regex) + **`multer`** (`memoryStorage` / `diskStorage`, 10 MB limit, MIME + extension guard) | Zod maps cleanly to Marshmallow schemas and adds strong coercion/trimming across both `POST` and `PUT` endpoints. |
| **Monetary Precision** | **`decimal.js`** | Mandatory because native JS `Number` (IEEE-754 float) introduces paise rounding errors in payroll totals. |
| **Error Handling & Tests** | Centralized Express 5 error middleware + **`vitest`** / **`supertest`** | Unified `{ error, details }` JSON errors matching current frontend/mobile expectations. |

---

## 3. Flask vs. Node.js Comparison (12 Factors)

| # | Dimension | Python Flask 3.0 (Current) | Node.js LTS + Express 5 (Proposed) | Assessment |
|---|---|---|---|---|
| 1 | **API Performance** | Very fast for DB-bound CRUD; WSGI Gunicorn (`--workers 1 --threads 4`) handles concurrent I/O well within Filess.io's 5-connection limit. | High event-loop concurrency for I/O bursts; however, with Filess.io capped at 5 MySQL connections, **DB concurrency is the bottleneck**, not Python vs V8. | **Tie** (DB-bound) |
| 2 | **Scalability** | Horizontal scaling via stateless containers on Render; needs DB-backed token revocation (or Redis) across multiple workers. | Single-process async event loop handles more simultaneous idle connections per container, still requires DB/Redis state for rate limits & revocation when scaled horizontally. | **Slight edge: Node.js** for high-connection workloads |
| 3 | **Maintainability** | Mature 3-layer separation (`routes/` -> `services/` -> `models/`), 40 SQLAlchemy models, Alembic migrations already written and tested. | Very clean with Express 5 + Zod + Prisma, especially if shared JS/TS conventions are enforced across frontend, mobile, and backend. | **Tie** (depends on team) |
| 4 | **Development Complexity** | Zero rewrite needed; incremental bug fixes only. Native `decimal.Decimal` and `datetime`/`zoneinfo` simplify payroll and IST rules. | Rebuilding ~85 endpoints, 40 models, role/tenant guards, attendance/leave/payroll engines, and test suite from scratch carries high effort. | **Flask wins** (already built) |
| 5 | **MySQL Integration** | `SQLAlchemy 2.0` + `PyMySQL` + `Alembic` (`flask db migrate/upgrade`) tightly integrated with MySQL 8 types (`DECIMAL`, `DATE`, `JSON`). | `Prisma` + `mysql2` works well with MySQL 8 via `db pull`, though Prisma schema migrations must carefully avoid clobbering existing Alembic metadata. | **Slight edge: Flask** (mature Alembic state) |
| 6 | **Authentication** | `Flask-JWT-Extended` + `Werkzeug` `pbkdf2:sha256` already wired with access/refresh tokens and blocklist callback. | `jsonwebtoken` + custom Werkzeug `pbkdf2:sha256` verifier via `crypto` (must implement refresh/blocklist/RBAC decorators manually). | **Flask wins** (built-in) |
| 7 | **Security** | Mature `@require_roles`, `tenant_query`, `Flask-Limiter`, Marshmallow, `secure_filename`, immutable `AuditLog`. | Equivalent security achievable with `helmet`, `express-rate-limit`, `zod`, and custom tenant/role middleware, but requires re-verifying every route against IDOR/cross-tenant leaks. | **Flask wins** (lower regression risk) |
| 8 | **Deployment** | Already live on Render (`wsgi:app`, `Procfile`, `render.yaml`) connected to Filess.io MySQL and Vercel. | Also natively supported on Render (or Vercel serverless functions, though Filess.io connection limits are harder under multi-instance serverless). | **Tie** on Render |
| 9 | **Frontend Compatibility** | `admin-frontend` (React + Vite + Axios) already integrates with every Flask endpoint. | Compatible if exact routes, status codes, and JSON shapes are replicated (`100%` contract parity required). | **Flask** (zero risk) |
| 10 | **Mobile Compatibility** | `employee-mobile` (React Native + Expo) already integrates with shared `/api/*` routes. | Same as web: requires strict contract parity on auth, pagination, dates, and error shapes. | **Flask** (zero risk) |
| 11 | **Long-Term Development** | Requires Python + JS skills on the engineering team. | Single-language stack (**JavaScript/TypeScript** across React web, React Native mobile, and Express backend) enables shared validation schemas & types. | **Node.js wins** (if team is JS-first) |
| 12 | **Developer Productivity** | Fastest right now because codebase, seeders, migrations, and Pytest suite already exist. | Higher velocity *for a JS-only team* over 12+ months, **after** paying the initial migration cost. | **Flask short-term / Node long-term (JS team)** |

---

## 4. Migration Feasibility Analysis

### 4.1 Compatibility Checklist
- **Can existing Flask APIs be reproduced in Express?** **Yes.** Every Flask blueprint maps cleanly to an Express `Router()` under `/api/*`.
- **Can existing MySQL database & employee records be retained?** **Yes.** Express + Prisma/Sequelize can connect directly to `qorolabs_hrms` on MySQL 8 without resetting data.
- **Are password hashes compatible?** **Yes, with custom verification code — NOT `bcrypt`!**  
  Existing users in `users.password_hash` use Werkzeug's **`pbkdf2:sha256:600000$<salt>$<hex>`** format (`app/models/auth.py:139`). Installing `bcrypt` in Node.js and calling `bcrypt.compare()` would **reject every existing user's password**. A Node.js backend must parse `pbkdf2:sha256:<iterations>$<salt>$<digest>` and verify using Node's native `crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256')` with `crypto.timingSafeEqual`.
- **Can JWT sessions be migrated safely?** **Yes.** Using the same `JWT_SECRET_KEY` and HS256 algorithm preserves `sub` (user ID), `company_id`, `roles`, and `jti`, provided the token blocklist is moved from Flask's in-memory `REVOKED_JTIS` set into a MySQL `revoked_tokens` table.
- **Do React and React Native require API changes?** **No**, provided Express preserves exact response shapes (`items`, `pagination`, `error`, `access_token`, `refresh_token`, nested objects like `employee`, `leave_request`, `payroll_run`) and status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`).
- **Do Vercel and Render support Node.js?** **Yes.** Render runs Node.js web services (`npm start`) natively alongside Filess.io MySQL; Vercel continues serving `admin-frontend`.
- **Business Logic Risks:**
  1. **Payroll Rounding (`payroll_service.py`):** JavaScript floats (`0.1 + 0.2`) can break `₹` paise parity unless `decimal.js` is used consistently.
  2. **Tenant Isolation Regressions:** Rewriting ~85 endpoints risks missing a `company_id` scope filter if `tenant_query()` is not reproduced with strict query middleware.
  3. **IST Timezone & Date Serialization:** MySQL `DATE` vs `DATETIME` conversion in `mysql2` (which converts `DATE` to local JS `Date` objects unless `dateStrings: true` is set!) can introduce off-by-one day bugs in attendance, leave, holidays, and DOBs.

### 4.2 Complete Flask-to-Express API Mapping

| Domain | Flask Blueprint & Route(s) | Proposed Express 5 Mount & Handler(s) | Auth / Roles |
|---|---|---|---|
| **Health** | `GET /api/health` | `GET /api/health` -> `healthController.check` | Public |
| **Auth** | `POST /api/auth/login`, `/refresh`, `/logout`, `GET /me`, `PUT /me/preferences`, `POST /change-password`, `/forgot-password`, `/reset-password` | `app.use('/api/auth', authRouter)` | Public (login/reset + rate limit) / JWT |
| **Users & Roles** | `GET/POST /api/users`, `PUT /api/users/:id`, `GET /api/roles` | `app.use('/api/users', usersRouter)`, `app.use('/api/roles', rolesRouter)` | `company_admin` (HR read) |
| **Company & Org** | `GET/PUT /api/companies/current`, `GET/PUT /api/settings`, `GET/POST/DELETE /api/settings/holidays`, `GET /api/settings/audit-logs`, CRUD `/api/departments`, `/api/designations`, `/api/branches` | `companiesRouter`, `settingsRouter`, `departmentsRouter`, `designationsRouter`, `branchesRouter` | Auth / HR & Admin |
| **Employees** | `GET/POST /api/employees`, `GET /export`, `GET/PUT/DELETE /:id`, `GET/POST /:id/documents`, `GET/DELETE /documents/:docId` (+ new avatar endpoints) | `app.use('/api/employees', employeesRouter)` + `multer` | Role-scoped + self |
| **Attendance** | `GET /today`, `POST /check-in`, `POST /check-out`, `GET /`, `POST /mark`, `GET /calendar`, `GET/POST /corrections`, `POST /corrections/:id/review` | `app.use('/api/attendance', attendanceRouter)` | Staff / Management / HR |
| **Leave** | `GET/POST/PUT /types`, `/policies`, `GET /balances`, `POST /balances/adjust`, `GET/POST /requests`, `POST /requests/:id/action`, `GET /calendar` | `app.use('/api/leave', leaveRouter)` | Staff / Management / HR |
| **Performance** | `GET/POST/PUT /cycles`, `GET/POST/PUT /goals`, `GET/POST /reviews`, `POST /reviews/:id/self-assess`, `/manager-review` | `app.use('/api/performance', performanceRouter)` | Staff / Management / HR |
| **Payroll & Payslips** | `GET/POST/PUT /components`, `GET/POST /salaries`, `GET /runs`, `GET /runs/:id`, `POST /runs/generate`, `POST /runs/:id/status`, `GET /api/payslips`, `GET /:id` | `payrollRouter`, `payslipsRouter` (`decimal.js` engine) | `company_admin`, `payroll_finance` (+ self payslips) |
| **Notifications** | `GET /`, `POST /:id/read`, `POST /read-all`, `GET/POST/DELETE /announcements` | `app.use('/api/notifications', notificationsRouter)` | Staff / HR & Admin |
| **Recruitment** | `GET/POST/PUT /jobs`, `GET/POST/PUT /candidates`, `GET /candidates/:id/resume`, `GET/POST/PUT /interviews` | `app.use('/api/recruitment', recruitmentRouter)` + `multer` | HR, Admin, Manager |
| **Onboarding & Exit** | `GET/POST/PUT /checklists`, `GET/POST/PUT /offboarding` | `app.use('/api/onboarding', onboardingRouter)` | Staff / HR & Admin |
| **Assets, Expenses, HR Requests** | `/api/assets/*`, `/api/expenses/*`, `/api/hr-requests/*` | `assetsRouter`, `expensesRouter`, `hrRequestsRouter` | Staff / HR / Payroll |
| **Reports** | `GET /api/reports/dashboard`, `GET /api/reports/summary` | `app.use('/api/reports', reportsRouter)` | Auth / Management & Payroll |

---

## 5. Migration Options & Recommendation

### Option A — Continue with Flask (Recommended Now)
- **Advantages:** Zero rewrite delay; existing 40 SQLAlchemy models, Alembic migrations, `Decimal` payroll engine, Pytest suite, and live Render deployment remain intact. Team focuses 100% on fixing the 34 HR feedback items cleanly before the next HR review.
- **Disadvantages:** Requires maintaining Python alongside JavaScript across frontend/mobile.
- **Estimated Effort:** **0 migration days** (only targeted bug-fix/enhancement effort across the 34 items).
- **Risk:** **Low.**
- **Deployment Implications:** None; keeps existing Render (`gunicorn`) + Filess.io MySQL + Vercel setup.

### Option B — Full Migration to Node.js (Express 5 + Prisma + Zod)
- **Advantages:** Unified JavaScript/TypeScript stack across React, React Native, and backend; good fit if future QoroLabs hires are strictly Node.js/JS developers.
- **Disadvantages:** Requires rewriting ~85 endpoints, 40 Prisma models, custom Werkzeug `pbkdf2:sha256` verification, RBAC/tenant middleware, `decimal.js` payroll calculations, file upload safety, and the entire integration test suite—halting or delaying HR feedback delivery.
- **Estimated Effort:** **3–4 engineering weeks** (including full parity QA across all 15 modules, 5 roles, and mobile compatibility).
- **Risk:** **High** (payroll calculation rounding, `mysql2` UTC date shifting, and tenant/RBAC regression risks).
- **Deployment Implications:** Switch Render service runtime from Python to Node.js (`dateStrings: true`, `connection_limit=3`); database data remains intact.

### Option C — Controlled Phased Migration (Strangler Pattern)
- **Advantages:** Stand up a Node.js gateway/service behind the same domain/API contract and migrate modules incrementally (e.g., Auth/Notifications first, Payroll last) while keeping Flask live.
- **Disadvantages:** Operates **two** backend runtimes simultaneously on Render (doubling memory/connection overhead against Filess.io's **5-connection limit** unless routed carefully) and increases operational complexity.
- **Estimated Effort:** **4–5 engineering weeks** split across phases.
- **Risk:** **Medium–High** (dual connection pools on Filess.io free tier will trigger `max_user_connections=5` failures unless database plan is upgraded).

### Final Recommendation
**Recommend Option A (Continue with Flask)** for the immediate HR review cycle:
1. The live Flask backend already passes MySQL integration checks, uses native `Decimal` arithmetic for `₹` payroll, and cleanly supports React + Expo without API latency bottlenecks (Filess.io's 5-connection limit—not Flask—is the scaling constraint).
2. Rewriting in Node.js before resolving the 34 HR feedback items introduces avoidable risk to payroll precision, multi-tenant isolation, and delivery timelines.
3. **If QoroLabs wants a Node.js codebase long-term** (for unified JS staffing), approve **Option B** *after* HR signs off on the fixed HRMS MVP, using the API contract & Werkzeug `pbkdf2:sha256` strategy documented above on a dedicated migration branch.
