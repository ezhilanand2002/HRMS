# QoroLabs HRMS — Database ER Diagram

```mermaid
erDiagram
    companies ||--o{ users : owns
    companies ||--o{ branches : has
    companies ||--o{ departments : has
    companies ||--o{ designations : has
    companies ||--o{ employees : employs
    companies ||--o{ holidays : defines
    companies ||--o{ leave_types : configures
    companies ||--o{ salary_components : configures
    companies ||--o{ payroll_runs : processes
    companies ||--o{ recruitment_jobs : posts
    companies ||--o{ assets : owns
    companies ||--o{ expense_categories : defines
    companies ||--o{ audit_logs : logs

    users ||--o{ user_roles : assigned
    roles ||--o{ user_roles : granted
    roles ||--o{ role_permissions : has
    permissions ||--o{ role_permissions : mapped
    users ||--o| employees : links
    users ||--o{ notifications : receives

    departments ||--o{ designations : groups
    departments ||--o{ employees : contains
    designations ||--o{ employees : classifies
    branches ||--o{ employees : locates
    employees ||--o{ employees : manages

    employees ||--o{ employee_documents : owns
    employees ||--o{ attendance : records
    employees ||--o{ attendance_corrections : requests
    attendance ||--o{ attendance_corrections : corrects

    leave_types ||--o{ leave_policies : governs
    leave_types ||--o{ leave_balances : tracks
    leave_types ||--o{ leave_requests : categorizes
    employees ||--o{ leave_balances : holds
    employees ||--o{ leave_requests : submits
    leave_requests ||--o{ leave_approvals : reviewed_by

    performance_cycles ||--o{ employee_goals : scopes
    performance_cycles ||--o{ performance_reviews : scopes
    employees ||--o{ employee_goals : owns
    employees ||--o{ performance_reviews : evaluated_in

    employees ||--o{ employee_salaries : receives
    payroll_runs ||--o{ payroll_items : contains
    employees ||--o{ payroll_items : paid_via
    payroll_items ||--|| payslips : generates

    recruitment_jobs ||--o{ candidates : receives
    candidates ||--o{ interviews : attends
    employees ||--o{ onboarding_checklists : completes
    employees ||--o{ offboarding_records : exits

    assets ||--o{ asset_assignments : tracked_by
    employees ||--o{ asset_assignments : holds

    expense_categories ||--o{ expenses : classifies
    employees ||--o{ expenses : claims
    employees ||--o{ hr_requests : raises
```

## Core Indexing & Monetary Rules

- All monetary columns (`basic_salary`, `gross_salary`, `net_salary`, `amount`, `purchase_cost`, `max_limit`, etc.) use `DECIMAL(12, 2)`.
- Date/time fields use `DATE`, `TIME`, and `DATETIME` (UTC timestamps for `created_at` and `updated_at`).
- Composite unique constraints enforce tenant integrity:
  - `(company_id, employee_code)` on `employees`
  - `(company_id, employee_id, attendance_date)` on `attendance`
  - `(company_id, employee_id, leave_type_id, year)` on `leave_balances`
  - `(company_id, month, year)` on `payroll_runs`
  - `(company_id, asset_tag)` on `assets`
