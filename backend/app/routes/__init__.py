"""Blueprint registration exports."""
from app.routes.attendance_routes import attendance_bp
from app.routes.auth_routes import auth_bp, roles_bp, users_bp
from app.routes.employee_routes import employees_bp
from app.routes.leave_routes import leave_bp
from app.routes.operations_routes import (
    assets_bp,
    expenses_bp,
    hr_requests_bp,
    notifications_bp,
    onboarding_bp,
    recruitment_bp,
)
from app.routes.org_routes import branches_bp, companies_bp, departments_bp, designations_bp, settings_bp
from app.routes.payroll_routes import payroll_bp, payslips_bp
from app.routes.performance_routes import performance_bp
from app.routes.public_routes import public_bp
from app.routes.reports_routes import reports_bp

ALL_BLUEPRINTS = [
    auth_bp,
    users_bp,
    roles_bp,
    companies_bp,
    departments_bp,
    designations_bp,
    branches_bp,
    settings_bp,
    employees_bp,
    attendance_bp,
    leave_bp,
    performance_bp,
    payroll_bp,
    payslips_bp,
    notifications_bp,
    recruitment_bp,
    onboarding_bp,
    assets_bp,
    expenses_bp,
    hr_requests_bp,
    reports_bp,
    public_bp,
]
