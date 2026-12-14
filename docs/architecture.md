# QoroLabs HRMS — System Architecture

## 1. Overview

QoroLabs HRMS is a multi-tenant, role-based Human Resource Management System engineered for small and medium-sized businesses. It consists of three coordinated tiers backed by a normalized MySQL 8.x relational database:

1. **Admin Web Dashboard (`admin-frontend/`)** — React 18 + Vite + Bootstrap 5 + Recharts SPA for Company Admins, HR Managers, Managers/Team Leads, Payroll/Finance specialists, and self-service web access.
2. **Employee Mobile Application (`employee-mobile/`)** — React Native + Expo application for employees to manage attendance check-in/out, leave applications, payslips, goals/performance, notifications, and HR requests.
3. **REST API Backend (`backend/`)** — Modular Python Flask application using SQLAlchemy ORM, Flask-Migrate (Alembic), Flask-JWT-Extended, Marshmallow validation, Flask-Limiter, and PyMySQL.
4. **Relational Database (`MySQL 8.x`)** — `qorolabs_hrms` database with strict `company_id` tenant scoping, foreign keys, indexes, decimal monetary types, and audit logging.

```mermaid
flowchart LR
    Admin["Admin Web Dashboard (React + Vite)"] -->|HTTPS / JWT + JSON| API["Flask REST API (Blueprints + RBAC + Tenant Guard)"]
    Mobile["Employee Mobile App (React Native + Expo)"] -->|HTTPS / JWT + JSON| API
    API -->|SQLAlchemy + PyMySQL| MySQL[("MySQL 8.x (qorolabs_hrms)")]
    API -->|Local Storage| Uploads["Secure Upload Store (Documents, Receipts, Resumes)"]
```

## 2. Multi-Tenant Data Isolation

- Every tenant-owned entity stores a non-nullable `company_id` foreign key referencing `companies.id`.
- Upon authentication, the backend resolves the user's `company_id` from the `users` record and embeds `company_id` and `roles` in signed JWT claims.
- A centralized tenant guard (`get_current_company_id()` / `require_roles(...)`) enforces that:
  - Queries always scope by `Model.company_id == current_user.company_id`.
  - Any `company_id` passed in client payloads is ignored or rejected on mismatch.
  - Direct record lookups verify ownership before returning data, returning HTTP `404` or `403` on cross-tenant access attempts.

## 3. Role-Based Access Control (RBAC)

Five roles are enforced at both the Flask API decorator layer and React/Expo navigation layer:

| Role | Key Capabilities |
| :--- | :--- |
| `company_admin` | Full company settings, user & role management, branches/departments/designations, all HR & analytics modules |
| `hr_manager` | Employee CRUD & documents, attendance rules & approvals, leave policies & approvals, recruitment, onboarding/offboarding, HR reports |
| `manager` | View assigned team members, review team attendance, approve/reject team leaves, review goals & performance |
| `payroll_finance` | Salary components & structures, monthly payroll preparation/review/approval, payslip generation, payroll & expense reports |
| `employee` | Own profile, check-in/check-out, attendance history & corrections, leave application/balances, own payslips, performance self-assessment, notifications, expenses, HR requests |

## 4. Security Architecture

- **Password Hashing**: `werkzeug.security` PBKDF2-SHA256 salted hashes.
- **JWT Authentication**: Short-lived access tokens + refresh tokens via `Flask-JWT-Extended`, plus token blocklist/logout tracking.
- **Rate Limiting**: `Flask-Limiter` protecting `/api/auth/login`, `/api/auth/forgot-password`, and `/api/auth/reset-password`.
- **File Uploads**: Extension allowlists, MIME inspection, randomized UUID filenames, path-traversal protection, and role-checked download endpoints (never raw public directory listing).
- **Salary & Document Privacy**: Salary breakdowns, bank details, and personal employee documents are filtered out for unauthorized roles.
- **Audit Logging**: Immutable `audit_logs` entries recorded for login anomalies, role/permission updates, employee status changes, attendance edits, leave approvals/rejections, salary revisions, payroll approvals, and performance finalizations.
