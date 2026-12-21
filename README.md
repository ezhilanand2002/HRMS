# QoroLabs HRMS — Enterprise Human Resource Management System

A full-stack, multi-tenant, role-based **Human Resource Management System (HRMS)** engineered for Indian SMEs and growing enterprises. Built with **React + Vite + Bootstrap 5 + Recharts** (Admin Web Dashboard), **React Native + Expo** (Employee Mobile Application), **Python Flask + SQLAlchemy + JWT + Marshmallow** (REST API), and **MySQL 8.x** (`qorolabs_hrms`) with **INR (`₹`)** currency formatting.

---

## Live Deployment

- **Admin Web Dashboard (Vercel):** https://qorolabs-hrms-two.vercel.app
- **Backend API Base URL (Render):** https://qorolabs-hrms-api.onrender.com/api
- **API Health Check:** https://qorolabs-hrms-api.onrender.com/api/health
- **Database:** Cloud MySQL 8.x (Filess.io)

> **Note:** The backend is deployed on Render's free tier, so the first API request after inactivity may take ~30–50 seconds while the server wakes up. See [Roles & Demo Credentials](#roles--demo-credentials) below to sign in and explore each role.

---

## Table of Contents

1. [Live Deployment](#live-deployment)
2. [Key Features & Modules](#key-features--modules)
3. [Technology Stack](#technology-stack)
4. [Project Structure](#project-structure)
5. [Prerequisites](#prerequisites)
6. [Installation & Database Setup](#installation--database-setup)
7. [Running the Applications](#running-the-applications)
8. [Roles & Demo Credentials](#roles--demo-credentials)
9. [Multi-Tenant & Security Architecture](#multi-tenant--security-architecture)
10. [Running Tests](#running-tests)
11. [Cloud Deployment](#cloud-deployment-vercel--render--railway--managed-mysql)
12. [Documentation & Database Artifacts](#documentation--database-artifacts)

---

## Key Features & Modules

- **Authentication & RBAC**: JWT access/refresh tokens, PBKDF2-SHA256 password hashing, token revocation on logout, password reset flow, rate limiting (`Flask-Limiter`), and 5 strictly enforced roles (`company_admin`, `hr_manager`, `manager`, `payroll_finance`, `employee`).
- **Interactive Admin Dashboard**: HR Crew-inspired dark teal-navy hero headers, segmented multi-filter bar (Month, Year, Department, Attendance Status, Leave Status), 9 interactive KPI cards, 6 database-backed **Recharts** visualizations, Featured Openings, and Our Employees cards.
- **Organization & Settings**: Company profile, work week & attendance rules, branches (`Bengaluru HQ`, `Mumbai Hub`), departments, designations, holiday calendar, user role management, and security audit logs.
- **Employee Management**: Card-grid & table views, search, filters, pagination, CSV export, profile pages, and secure document upload/download.
- **Attendance Management**: Self check-in / check-out, work-hour/late/overtime calculations, attendance logs, HR regularization (`POST /api/attendance/mark`), and correction request approvals.
- **Leave Management**: Configurable leave types & policies, automatic leave balances, overlap validation, approval/rejection workflow, and notifications.
- **Performance Management**: Review cycles, employee goals/KPIs with progress tracking, self-assessments, and manager evaluations.
- **Payroll & Payslips (INR `₹`)**: Configurable salary components (`HRA`, `MED`, `PF`), salary structures, monthly payroll generation (factoring attendance, overtime, and LWP), approval workflow, and itemized payslips.
- **Recruitment, Onboarding & Offboarding**: Featured job openings, candidate pipeline stages, resume uploads, interview scheduling, onboarding checklists, and exit clearances.
- **Assets, Expenses & HR Helpdesk**: Company asset inventory/assignment/returns, expense claims with receipt uploads & reimbursements, announcements, and employee HR requests.
- **Employee Mobile App (React Native + Expo)**: 16 screens covering splash, login, home dashboard, profile, attendance check-in/out & history, leave application/balance/history, payslips, performance feedback, notifications, HR requests, settings, and logout.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Admin Web Dashboard** | React 18, Vite, JavaScript, Bootstrap 5, React Router, Axios, Recharts, Lucide React, React Hook Form |
| **Employee Mobile App** | React Native, Expo, JavaScript, React Navigation, Axios, `expo-secure-store` |
| **Backend API** | Python 3.11+, Flask 3, Flask-SQLAlchemy, Flask-Migrate (Alembic), Flask-JWT-Extended, Flask-CORS, Flask-Limiter, Marshmallow, PyMySQL |
| **Database** | MySQL Server 8.x (`qorolabs_hrms`), SQLAlchemy ORM |
| **Testing** | Pytest (MySQL-backed backend suite), Vitest + React Testing Library (frontend suite) |

---

## Project Structure

```text
HRMS/
├── admin-frontend/                 # React + Vite + Bootstrap 5 + Recharts Admin Dashboard
│   ├── src/
│   │   ├── components/             # DataTable, ModalDialog, ConfirmModal, PageHeader
│   │   ├── context/                # AuthContext, ToastContext
│   │   ├── layouts/                # DashboardLayout (collapsible sidebar + topbar)
│   │   ├── pages/                  # All 16 interactive HRMS modules
│   │   ├── services/               # Axios API client & error handler
│   │   ├── styles/                 # HR Crew-inspired light/dark theme CSS
│   │   └── __tests__/              # Vitest UI integration tests
│   └── package.json
│
├── employee-mobile/                # React Native + Expo Employee Self-Service App
│   ├── src/
│   │   ├── components/             # Shared RN UI cards, buttons, status pills
│   │   ├── context/                # AuthContext with SecureStore token persistence
│   │   ├── navigation/             # Bottom tabs + stack navigation (16 screens)
│   │   ├── screens/                # Auth, Home/Profile, Attendance, Leave, Services
│   │   └── services/               # Axios client
│   └── package.json
│
├── backend/                        # Modular Flask REST API
│   ├── app/
│   │   ├── config/                 # Environment settings & MySQL connection verifier
│   │   ├── middleware/             # JWT, RBAC, and tenant isolation guards
│   │   ├── models/                 # 38+ SQLAlchemy relational models
│   │   ├── routes/                 # Modular Flask blueprints (/api/*)
│   │   ├── schemas/                # Marshmallow input validation schemas
│   │   ├── services/               # Attendance, Leave, and Payroll engines
│   │   ├── utils/                  # Pagination, audit logs, notifications, file uploads
│   │   └── seed.py                 # Idempotent Indian SME sample data seeder
│   ├── migrations/                 # Flask-Migrate / Alembic migrations
│   ├── tests/                      # Pytest suite (MySQL test database)
│   ├── .env.example                # Environment variable template
│   ├── requirements.txt
│   └── run.py
│
├── database/                       # MySQL schema.sql, seed.sql, ER diagram & backup guide
├── docs/                           # Architecture, API docs, setup & testing reports
├── .gitignore
└── README.md
```

---

## Prerequisites

- **MySQL Server 8.x** running locally (e.g., Windows service `MySQL80`)
- **Python 3.11+**
- **Node.js 18+** & **npm 9+**
- **Expo Go** (optional, for running the mobile app on Android/iOS)

---

## Installation & Database Setup

### 1. Clone the Repository
```bash
git clone https://github.com/ezhilanand2002/HRMS.git
cd HRMS
```

### 2. Configure Backend Environment
Copy `backend/.env.example` to `backend/.env` and set your local MySQL credentials (never commit `.env`):
```ini
SECRET_KEY=replace_with_a_long_random_secret_key
JWT_SECRET_KEY=replace_with_another_long_random_jwt_secret

DB_HOST=localhost
DB_PORT=3306
DB_NAME=qorolabs_hrms
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_CHARSET=utf8mb4

FLASK_ENV=development
DEBUG=True
FRONTEND_URL=http://localhost:5173
```

### 3. Install Backend Dependencies, Migrate & Seed MySQL
```powershell
cd backend
pip install -r requirements.txt
python -m flask --app run db upgrade
python -m flask --app run seed
```
*(The backend automatically verifies MySQL connectivity and creates `qorolabs_hrms` if it does not exist.)*

### 4. Install Frontend & Mobile Dependencies
```powershell
cd ..\admin-frontend
npm install

cd ..\employee-mobile
npm install --legacy-peer-deps
```

---

## Running the Applications

Run each service in a separate VS Code PowerShell terminal from the repository root:

**1. Flask Backend (`http://localhost:5000`)**
```powershell
cd backend
python run.py
```

**2. Admin Web Dashboard (`http://localhost:5173`)**
```powershell
cd admin-frontend
npm run dev
```

**3. Employee Mobile App (Expo)**
```powershell
cd employee-mobile
npx expo start
```

---

## Roles & Demo Credentials

Seeded workspace: **QoroLabs Technologies Pvt. Ltd.** (`INR / ₹`, Bengaluru HQ & Mumbai Hub)

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| **Company Admin** | Anand Sharma | `admin@qorolabs.com` | `Admin@123` |
| **HR Manager** | Priya Nair | `hr@qorolabs.com` | `HrManager@123` |
| **Manager / Team Lead** | Rohan Kulkarni | `manager@qorolabs.com` | `Manager@123` |
| **Payroll / Finance** | Kavita Iyer | `payroll@qorolabs.com` | `Payroll@123` |
| **Employee** | Arjun Verma | `employee@qorolabs.com` | `Employee@123` |

*(Secondary tenant for multi-tenant isolation verification: **Acme Labs Pvt. Ltd.** — `acme@acmelabs.com` / `AcmeAdmin@123`)*

---

## Multi-Tenant & Security Architecture

- **Tenant Scoping**: Every tenant-owned record carries `company_id`, strictly derived server-side from the authenticated user rather than client payloads. Cross-tenant requests return `404`.
- **Role Authorization**: Enforced on every Flask blueprint via `@require_roles(...)` and mirrored in React Router navigation.
- **Data Privacy**: Bank account details and employee documents are withheld from unauthorized roles; payslip access is limited to Admin/Payroll or the owning employee.
- **Upload & Audit Safety**: File uploads validate extensions and sanitize filenames inside company-scoped directories; sensitive actions write immutable `audit_logs`.

---

## Running Tests

**Backend (`pytest` against MySQL `qorolabs_hrms_test`):**
```powershell
cd backend
python -m pytest -v
```
*(9/9 tests passing: MySQL health & connection errors, auth/JWT/logout/reset, RBAC & sensitive data protection, multi-tenant isolation, employee CRUD & upload validation, attendance check-in/out & corrections, leave balances & approvals, payroll math & payslip isolation, dashboard analytics.)*

**Admin Frontend (`vitest` & production build):**
```powershell
cd admin-frontend
npm test
npm run build
```
*(4/4 Vitest specs passing and Vite production bundle verified.)*

---

## Cloud Deployment (Vercel + Render / Railway + Managed MySQL)

1. **Managed MySQL 8 Database** (Railway, Aiven, or AWS RDS):
   - Create a MySQL 8 database named `qorolabs_hrms` and run migrations + seed once:
     ```bash
     python -m flask --app run db upgrade
     python -m flask --app run seed
     ```
2. **Backend API (`backend/`)** — Deploy to **Render** (using [`render.yaml`](render.yaml)) or **Railway** (using [`backend/Procfile`](backend/Procfile) and [`backend/wsgi.py`](backend/wsgi.py)):
   - Set `FLASK_ENV=production`, `DEBUG=False`, strong `SECRET_KEY` & `JWT_SECRET_KEY`, `DB_*` credentials, `FRONTEND_URL`, and `CORS_ORIGINS`.
3. **Admin Dashboard (`admin-frontend/`)** — Deploy to **Vercel**:
   - Set **Root Directory** to `admin-frontend` ([`vercel.json`](admin-frontend/vercel.json) handles React Router SPA rewrites).
   - Set Environment Variable: `VITE_API_URL=https://<your-backend-domain>/api`.

---

## Documentation & Database Artifacts

- [Architecture Overview](docs/architecture.md)
- [REST API Documentation](docs/api_documentation.md)
- [Setup Guide](docs/setup_guide.md)
- [Testing Report](docs/testing_report.md)
- [Database ER Diagram](database/er_diagram/er_diagram.md)
- [MySQL Setup, Backup & Restore Guide](database/README.md)
