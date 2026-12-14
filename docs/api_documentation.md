# QoroLabs HRMS — REST API Documentation

Base URL (Development): `http://localhost:5000/api`

All protected endpoints require the header:
```
Authorization: Bearer <access_token>
```

## 1. Health & Database Check

### `GET /api/health`
Response (`200 OK`):
```json
{
  "status": "healthy",
  "database": "mysql",
  "db_connected": true
}
```

## 2. Authentication, Users & Roles

### `POST /api/auth/login`
Request:
```json
{
  "email": "admin@qorolabs.com",
  "password": "Admin@123"
}
```
Response (`200 OK`):
```json
{
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "user": {
    "id": 1,
    "company_id": 1,
    "email": "admin@qorolabs.com",
    "full_name": "Anand Sharma",
    "roles": ["company_admin"],
    "primary_role": "company_admin"
  },
  "company": {
    "id": 1,
    "name": "QoroLabs Technologies",
    "currency": "USD"
  }
}
```

Other Auth/User/Role endpoints:
- `POST /api/auth/refresh` — Refresh access token
- `POST /api/auth/logout` — Revoke current JWT
- `GET /api/auth/me` — Current user, company, and employee profile
- `PUT /api/auth/me/preferences` — Update theme/UI preferences
- `POST /api/auth/change-password` — Change current password
- `POST /api/auth/forgot-password` — Issue password reset token
- `POST /api/auth/reset-password` — Reset password using token
- `GET /api/users`, `POST /api/users`, `PUT /api/users/<id>` — User & role assignment (`company_admin`)
- `GET /api/roles` — List roles and permission codes

## 3. Organization & Settings

- `GET /api/companies/current`, `PUT /api/companies/current`
- `GET /api/settings`, `PUT /api/settings`
- `GET /api/settings/holidays`, `POST /api/settings/holidays`, `DELETE /api/settings/holidays/<id>`
- `GET /api/settings/audit-logs` (`company_admin`)
- `GET /api/departments`, `POST /api/departments`, `PUT /api/departments/<id>`, `DELETE /api/departments/<id>`
- `GET /api/designations`, `POST /api/designations`, `PUT /api/designations/<id>`, `DELETE /api/designations/<id>`
- `GET /api/branches`, `POST /api/branches`, `PUT /api/branches/<id>`, `DELETE /api/branches/<id>`

## 4. Employees & Documents

- `GET /api/employees?search=&department_id=&status=&page=1&per_page=20`
- `POST /api/employees` — Creates employee record (and optional linked user account)
- `GET /api/employees/<id>`, `PUT /api/employees/<id>`, `DELETE /api/employees/<id>`
- `GET /api/employees/export` — CSV export
- `GET /api/employees/<id>/documents`, `POST /api/employees/<id>/documents` (multipart upload), `GET /api/employees/documents/<doc_id>/download`, `DELETE /api/employees/documents/<doc_id>`

## 5. Attendance

- `GET /api/attendance/today` — Today's check-in/out status
- `POST /api/attendance/check-in` — Record check-in
- `POST /api/attendance/check-out` — Record check-out & compute work/late/overtime minutes
- `GET /api/attendance` — Paginated attendance records with date/month/department/status filters
- `POST /api/attendance/mark` — HR/Admin attendance regularization (audited)
- `GET /api/attendance/calendar` — Monthly calendar entries
- `GET /api/attendance/corrections`, `POST /api/attendance/corrections`, `POST /api/attendance/corrections/<id>/review`

## 6. Leave Management

- `GET /api/leave/types`, `POST /api/leave/types`, `PUT /api/leave/types/<id>`
- `GET /api/leave/policies`, `POST /api/leave/policies`, `PUT /api/leave/policies/<id>`
- `GET /api/leave/balances`, `POST /api/leave/balances/adjust`
- `GET /api/leave/requests`, `POST /api/leave/requests`, `POST /api/leave/requests/<id>/action` (`approved` | `rejected` | `cancelled`)
- `GET /api/leave/calendar`

## 7. Performance Management

- `GET /api/performance/cycles`, `POST /api/performance/cycles`, `PUT /api/performance/cycles/<id>`
- `GET /api/performance/goals`, `POST /api/performance/goals`, `PUT /api/performance/goals/<id>`
- `GET /api/performance/reviews`, `POST /api/performance/reviews`
- `POST /api/performance/reviews/<id>/self-assess`, `POST /api/performance/reviews/<id>/manager-review`

## 8. Payroll & Payslips

- `GET /api/payroll/components`, `POST /api/payroll/components`, `PUT /api/payroll/components/<id>`
- `GET /api/payroll/salaries`, `POST /api/payroll/salaries`
- `GET /api/payroll/runs`, `GET /api/payroll/runs/<id>`
- `POST /api/payroll/runs/generate` — Generate monthly payroll run from salary structures + attendance + LWP
- `POST /api/payroll/runs/<id>/status` — Transition `draft` -> `reviewed` -> `approved` (publishes payslips) -> `paid`
- `GET /api/payslips`, `GET /api/payslips/<id>`

## 9. Notifications, Recruitment, Onboarding, Assets, Expenses, HR Requests, Reports

- `GET /api/notifications`, `POST /api/notifications/<id>/read`, `POST /api/notifications/read-all`
- `GET /api/notifications/announcements`, `POST /api/notifications/announcements`, `DELETE /api/notifications/announcements/<id>`
- `GET/POST/PUT /api/recruitment/jobs`, `/api/recruitment/candidates`, `/api/recruitment/interviews`
- `GET/POST/PUT /api/onboarding/checklists`, `/api/onboarding/offboarding`
- `GET/POST/PUT /api/assets`, `POST /api/assets/<id>/assign`, `POST /api/assets/<id>/return`, `GET /api/assets/<id>/history`
- `GET/POST /api/expenses/categories`, `GET/POST /api/expenses`, `POST /api/expenses/<id>/action`
- `GET/POST/PUT /api/hr-requests`
- `GET /api/reports/dashboard` — KPI summary + 6 real-time Recharts datasets
- `GET /api/reports/summary?type=employee|attendance|leave|payroll|performance|department|recruitment`
