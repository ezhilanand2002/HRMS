"""Database seeding script for QoroLabs HRMS (idempotent)."""
from datetime import date, datetime, timedelta
from decimal import Decimal
from app.extensions import db
from app.models import (
    Announcement,
    Asset,
    AssetAssignment,
    Attendance,
    AttendanceCorrection,
    Branch,
    Candidate,
    Company,
    Department,
    Designation,
    Employee,
    EmployeeGoal,
    EmployeeSalary,
    Expense,
    ExpenseCategory,
    HRRequest,
    Holiday,
    Interview,
    LeaveBalance,
    LeavePolicy,
    LeaveRequest,
    LeaveType,
    Notification,
    OnboardingChecklist,
    PayrollItem,
    PayrollRun,
    Payslip,
    PerformanceCycle,
    PerformanceReview,
    Permission,
    RecruitmentJob,
    Role,
    RolePermission,
    SalaryComponent,
    User,
    UserRole,
)
from app.services.attendance_service import compute_attendance_metrics
from app.services.payroll_service import compute_employee_monthly_payroll, compute_salary_structure_totals


DEFAULT_ROLES = [
    ("company_admin", "Company Admin", "Full administrative control over company settings, users, and HR operations."),
    ("hr_manager", "HR Manager", "Manage employees, documents, attendance, leave policies, recruitment, and onboarding."),
    ("manager", "Manager / Team Lead", "Manage assigned team attendance, leave approvals, and performance reviews."),
    ("payroll_finance", "Payroll / Finance", "Manage salary structures, monthly payroll runs, payslips, and financial reports."),
    ("employee", "Employee", "Self-service access to profile, attendance, leave, payslips, and HR requests."),
]

DEFAULT_PERMISSIONS = [
    ("company.manage", "company", "Manage company profile and settings"),
    ("users.manage", "users", "Manage users and role assignments"),
    ("org.manage", "organization", "Manage branches, departments, and designations"),
    ("employees.read", "employees", "View employee directory"),
    ("employees.write", "employees", "Create and edit employee records"),
    ("attendance.manage", "attendance", "Manage and approve attendance"),
    ("leave.manage", "leave", "Configure leave policies and approve leave"),
    ("performance.manage", "performance", "Manage review cycles and evaluations"),
    ("payroll.manage", "payroll", "Manage salary structures and run payroll"),
    ("recruitment.manage", "recruitment", "Manage job openings and candidates"),
    ("assets.manage", "assets", "Manage company assets"),
    ("expenses.manage", "expenses", "Approve and reimburse expenses"),
    ("reports.read", "reports", "Access analytics and reports"),
]


def seed_roles_and_permissions():
    roles_map = {}
    for name, display, desc in DEFAULT_ROLES:
        r = Role.query.filter_by(name=name).first()
        if not r:
            r = Role(name=name, display_name=display, description=desc, is_system=True)
            db.session.add(r)
            db.session.flush()
        roles_map[name] = r

    perms_map = {}
    for code, module, desc in DEFAULT_PERMISSIONS:
        p = Permission.query.filter_by(code=code).first()
        if not p:
            p = Permission(code=code, module=module, description=desc)
            db.session.add(p)
            db.session.flush()
        perms_map[code] = p

    role_perm_matrix = {
        "company_admin": list(perms_map.keys()),
        "hr_manager": [
            "org.manage", "employees.read", "employees.write", "attendance.manage",
            "leave.manage", "performance.manage", "recruitment.manage", "assets.manage", "reports.read",
        ],
        "manager": ["employees.read", "attendance.manage", "leave.manage", "performance.manage", "reports.read"],
        "payroll_finance": ["employees.read", "payroll.manage", "expenses.manage", "reports.read"],
        "employee": [],
    }
    for r_name, p_codes in role_perm_matrix.items():
        r = roles_map[r_name]
        for p_code in p_codes:
            p = perms_map[p_code]
            if not RolePermission.query.filter_by(role_id=r.id, permission_id=p.id).first():
                db.session.add(RolePermission(role_id=r.id, permission_id=p.id))

    db.session.flush()
    return roles_map


def seed_database():
    roles_map = seed_roles_and_permissions()

    # Primary Demo Company: QoroLabs Technologies
    company = Company.query.filter_by(slug="qorolabs").first()
    if company:
        db.session.commit()
        return {"seeded": False, "message": "Database already seeded."}

    company = Company(
        name="QoroLabs Technologies",
        legal_name="QoroLabs Technologies Pvt. Ltd.",
        slug="qorolabs",
        email="hr@qorolabs.com",
        phone="8041238900",
        website="https://qorolabs.com",
        address="420 Outer Ring Road, Bellandur",
        city="Bengaluru",
        state="Karnataka",
        country="India",
        postal_code="560103",
        timezone="Asia/Kolkata",
        currency="INR",
        work_week_days=["Mon", "Tue", "Wed", "Thu", "Fri"],
        work_start_time="09:00",
        work_end_time="18:00",
        late_grace_minutes=15,
        early_leave_grace_minutes=15,
        overtime_threshold_minutes=480,
    )
    db.session.add(company)
    db.session.flush()

    # Branches
    hq = Branch(company_id=company.id, name="Bengaluru HQ", code="BLR-HQ", city="Bengaluru", state="Karnataka", country="India", is_headquarters=True)
    remote_hub = Branch(company_id=company.id, name="Mumbai Hub", code="BOM-IN", city="Mumbai", state="Maharashtra", country="India", is_headquarters=False)
    db.session.add_all([hq, remote_hub])
    db.session.flush()

    # Departments
    dept_eng = Department(company_id=company.id, name="Engineering", code="ENG", description="Software & Platform Engineering")
    dept_hr = Department(company_id=company.id, name="Human Resources", code="HR", description="People Operations & Talent")
    dept_fin = Department(company_id=company.id, name="Finance & Payroll", code="FIN", description="Accounting, Payroll & Compliance")
    dept_prod = Department(company_id=company.id, name="Product & Design", code="PRD", description="Product Management & UX")
    dept_sales = Department(company_id=company.id, name="Sales & Growth", code="SLS", description="Enterprise Sales & Customer Success")
    db.session.add_all([dept_eng, dept_hr, dept_fin, dept_prod, dept_sales])
    db.session.flush()

    # Designations
    des_cto = Designation(company_id=company.id, department_id=dept_eng.id, title="VP of Engineering", code="VPE", level="Executive")
    des_em = Designation(company_id=company.id, department_id=dept_eng.id, title="Engineering Manager", code="EM", level="Manager")
    des_swe = Designation(company_id=company.id, department_id=dept_eng.id, title="Senior Software Engineer", code="SSE", level="Senior")
    des_hrm = Designation(company_id=company.id, department_id=dept_hr.id, title="HR Manager", code="HRM", level="Manager")
    des_fin = Designation(company_id=company.id, department_id=dept_fin.id, title="Payroll Specialist", code="PAY", level="Senior")
    des_pm = Designation(company_id=company.id, department_id=dept_prod.id, title="Product Designer", code="UXD", level="Mid")
    des_ae = Designation(company_id=company.id, department_id=dept_sales.id, title="Account Executive", code="AE", level="Mid")
    db.session.add_all([des_cto, des_em, des_swe, des_hrm, des_fin, des_pm, des_ae])
    db.session.flush()

    today = date.today()
    cur_year = today.year
    cur_month = today.month

    def create_staff(code, first, last, email, pwd, role_name, dept, desig, branch, manager=None, join_offset_days=400, dob_offset_days=10, basic=50000):
        u = User(company_id=company.id, email=email, full_name=f"{first} {last}", is_active=True)
        u.set_password(pwd)
        db.session.add(u)
        db.session.flush()
        db.session.add(UserRole(user_id=u.id, role_id=roles_map[role_name].id))
        emp = Employee(
            company_id=company.id,
            user_id=u.id,
            employee_code=code,
            first_name=first,
            last_name=last,
            email=email,
            phone="9845010100",
            date_of_birth=date(1992, today.month, min(28, max(1, (today.day + dob_offset_days) % 28 + 1))),
            gender="Other",
            department_id=dept.id,
            designation_id=desig.id,
            branch_id=branch.id,
            reporting_manager_id=manager.id if manager else None,
            joining_date=today - timedelta(days=join_offset_days),
            employment_type="full_time",
            employment_status="active",
            work_location="Hybrid",
            bank_name="HDFC Bank",
            bank_account_number=f"XXXX-{code[-4:]}",
        )
        db.session.add(emp)
        db.session.flush()
        return u, emp

    u_admin, e_admin = create_staff("EMP-0001", "Anand", "Sharma", "admin@qorolabs.com", "Admin@123", "company_admin", dept_eng, des_cto, hq, join_offset_days=730, dob_offset_days=4, basic=95000)
    u_hr, e_hr = create_staff("EMP-0002", "Priya", "Nair", "hr@qorolabs.com", "HrManager@123", "hr_manager", dept_hr, des_hrm, hq, manager=e_admin, join_offset_days=550, dob_offset_days=7, basic=65000)
    u_mgr, e_mgr = create_staff("EMP-0003", "Rohan", "Kulkarni", "manager@qorolabs.com", "Manager@123", "manager", dept_eng, des_em, hq, manager=e_admin, join_offset_days=480, dob_offset_days=12, basic=78000)
    u_pay, e_pay = create_staff("EMP-0004", "Kavita", "Iyer", "payroll@qorolabs.com", "Payroll@123", "payroll_finance", dept_fin, des_fin, hq, manager=e_admin, join_offset_days=390, dob_offset_days=15, basic=62000)
    u_emp, e_emp = create_staff("EMP-0005", "Arjun", "Verma", "employee@qorolabs.com", "Employee@123", "employee", dept_eng, des_swe, hq, manager=e_mgr, join_offset_days=240, dob_offset_days=5, basic=54000)
    _, e_emp2 = create_staff("EMP-0006", "Sneha", "Reddy", "sneha@qorolabs.com", "Employee@123", "employee", dept_prod, des_pm, remote_hub, manager=e_mgr, join_offset_days=180, dob_offset_days=20, basic=50000)
    _, e_emp3 = create_staff("EMP-0007", "Vikram", "Desai", "vikram@qorolabs.com", "Employee@123", "employee", dept_sales, des_ae, remote_hub, manager=e_admin, join_offset_days=90, dob_offset_days=25, basic=48000)
    _, e_emp4 = create_staff("EMP-0008", "Aisha", "Patel", "aisha@qorolabs.com", "Employee@123", "employee", dept_eng, des_swe, hq, manager=e_mgr, join_offset_days=45, dob_offset_days=2, basic=52000)

    dept_eng.head_employee_id = e_admin.id
    dept_hr.head_employee_id = e_hr.id
    dept_fin.head_employee_id = e_pay.id

    all_emps = [e_admin, e_hr, e_mgr, e_pay, e_emp, e_emp2, e_emp3, e_emp4]

    # Holidays
    db.session.add_all([
        Holiday(company_id=company.id, name="New Year Day", holiday_date=date(cur_year, 1, 1), holiday_type="public"),
        Holiday(company_id=company.id, name="Founder's Day", holiday_date=date(cur_year, 6, 15), holiday_type="company"),
        Holiday(company_id=company.id, name="Year End Holiday", holiday_date=date(cur_year, 12, 25), holiday_type="public"),
    ])

    # Leave Types & Policies
    lt_annual = LeaveType(company_id=company.id, name="Annual Leave", code="AL", default_days_per_year=Decimal("18"), is_paid=True, allow_carry_forward=True, max_carry_forward_days=Decimal("5"), color="#2563eb")
    lt_sick = LeaveType(company_id=company.id, name="Sick Leave", code="SL", default_days_per_year=Decimal("10"), is_paid=True, allow_carry_forward=False, color="#dc2626")
    lt_casual = LeaveType(company_id=company.id, name="Casual Leave", code="CL", default_days_per_year=Decimal("6"), is_paid=True, allow_carry_forward=False, color="#059669")
    lt_unpaid = LeaveType(company_id=company.id, name="Unpaid Leave", code="LWP", default_days_per_year=Decimal("30"), is_paid=False, allow_carry_forward=False, color="#64748b")
    db.session.add_all([lt_annual, lt_sick, lt_casual, lt_unpaid])
    db.session.flush()

    db.session.add_all([
        LeavePolicy(company_id=company.id, leave_type_id=lt_annual.id, name="Standard Annual Policy", annual_allowance=Decimal("18"), monthly_accrual_rate=Decimal("1.5"), carry_forward_limit=Decimal("5")),
        LeavePolicy(company_id=company.id, leave_type_id=lt_sick.id, name="Standard Sick Policy", annual_allowance=Decimal("10"), monthly_accrual_rate=Decimal("0.83")),
        LeavePolicy(company_id=company.id, leave_type_id=lt_casual.id, name="Casual Leave Policy", annual_allowance=Decimal("6"), monthly_accrual_rate=Decimal("0.5")),
        LeavePolicy(company_id=company.id, leave_type_id=lt_unpaid.id, name="Unpaid Leave Policy", annual_allowance=Decimal("30"), allow_negative_balance=True),
    ])

    for emp in all_emps:
        for lt in (lt_annual, lt_sick, lt_casual, lt_unpaid):
            db.session.add(
                LeaveBalance(
                    company_id=company.id,
                    employee_id=emp.id,
                    leave_type_id=lt.id,
                    year=cur_year,
                    total_allowance=lt.default_days_per_year,
                    used_days=Decimal("2") if lt.id == lt_annual.id and emp.id == e_emp.id else Decimal("0"),
                    pending_days=Decimal("2") if lt.id == lt_casual.id and emp.id == e_emp.id else Decimal("0"),
                )
            )

    # Sample Leave Requests
    db.session.add_all([
        LeaveRequest(
            company_id=company.id, employee_id=e_emp.id, leave_type_id=lt_annual.id,
            start_date=today - timedelta(days=20), end_date=today - timedelta(days=19),
            total_days=Decimal("2"), reason="Family vacation", status="approved", current_approver_id=u_mgr.id,
        ),
        LeaveRequest(
            company_id=company.id, employee_id=e_emp.id, leave_type_id=lt_casual.id,
            start_date=today + timedelta(days=3), end_date=today + timedelta(days=4),
            total_days=Decimal("2"), reason="Personal errand", status="pending", current_approver_id=u_mgr.id,
        ),
        LeaveRequest(
            company_id=company.id, employee_id=e_emp2.id, leave_type_id=lt_sick.id,
            start_date=today, end_date=today,
            total_days=Decimal("1"), reason="Medical checkup", status="approved", current_approver_id=u_mgr.id,
        ),
    ])

    # Attendance records for the past 10 working days of current month
    for offset in range(1, min(today.day, 12)):
        d = date(cur_year, cur_month, offset)
        if d.weekday() >= 5:
            continue
        for idx, emp in enumerate(all_emps):
            if emp.id == e_emp2.id and d == today:
                continue
            in_min = 0 if (idx + offset) % 5 != 0 else 25
            cin = datetime.combine(d, datetime.strptime("09:00", "%H:%M").time()) + timedelta(minutes=in_min)
            cout = datetime.combine(d, datetime.strptime("18:15", "%H:%M").time())
            metrics = compute_attendance_metrics(company, cin, cout)
            db.session.add(
                Attendance(
                    company_id=company.id,
                    employee_id=emp.id,
                    attendance_date=d,
                    check_in_time=cin,
                    check_out_time=cout,
                    work_minutes=metrics["work_minutes"],
                    late_minutes=metrics["late_minutes"],
                    early_departure_minutes=metrics["early_departure_minutes"],
                    overtime_minutes=metrics["overtime_minutes"],
                    status=metrics["status"],
                    check_in_location="Bengaluru HQ",
                )
            )

    db.session.add(
        AttendanceCorrection(
            company_id=company.id,
            employee_id=e_emp.id,
            attendance_date=today - timedelta(days=2),
            requested_check_in=datetime.combine(today - timedelta(days=2), datetime.strptime("09:00", "%H:%M").time()),
            requested_check_out=datetime.combine(today - timedelta(days=2), datetime.strptime("18:05", "%H:%M").time()),
            reason="Forgot badge tap at entry gate",
            status="pending",
        )
    )

    # Performance Cycle, Goals & Reviews
    cycle = PerformanceCycle(
        company_id=company.id,
        name=f"Annual Performance Cycle {cur_year}",
        start_date=date(cur_year, 1, 1),
        end_date=date(cur_year, 12, 31),
        status="active",
        description="Company-wide OKR and competency evaluation cycle",
    )
    db.session.add(cycle)
    db.session.flush()

    db.session.add_all([
        EmployeeGoal(company_id=company.id, employee_id=e_emp.id, cycle_id=cycle.id, title="Deliver HRMS Core API & Mobile Sync", kpi_metric="API uptime & test coverage", target_value="95% coverage", achieved_value="82%", weightage=40, progress_percent=80, status="in_progress", due_date=today + timedelta(days=30), created_by=u_mgr.id),
        EmployeeGoal(company_id=company.id, employee_id=e_emp.id, cycle_id=cycle.id, title="Reduce API P95 Latency", kpi_metric="Latency in ms", target_value="< 120ms", achieved_value="110ms", weightage=30, progress_percent=100, status="completed", due_date=today - timedelta(days=5), created_by=u_mgr.id),
        EmployeeGoal(company_id=company.id, employee_id=e_emp2.id, cycle_id=cycle.id, title="Redesign Employee Self-Service UX", kpi_metric="SUS score", target_value=">= 85", achieved_value="88", weightage=50, progress_percent=90, status="in_progress", due_date=today + timedelta(days=20), created_by=u_mgr.id),
    ])

    db.session.add_all([
        PerformanceReview(company_id=company.id, employee_id=e_emp.id, cycle_id=cycle.id, reviewer_id=u_mgr.id, self_assessment="Shipped core backend modules and mentored junior devs.", self_rating=Decimal("4.3"), manager_assessment="Strong execution and ownership across sprints.", manager_rating=Decimal("4.5"), final_rating=Decimal("4.4"), strengths="Architecture, reliability", improvements="Cross-team documentation", status="finalized"),
        PerformanceReview(company_id=company.id, employee_id=e_emp2.id, cycle_id=cycle.id, reviewer_id=u_mgr.id, self_assessment="Led design system overhaul.", self_rating=Decimal("4.2"), status="pending_manager"),
        PerformanceReview(company_id=company.id, employee_id=e_emp3.id, cycle_id=cycle.id, reviewer_id=u_admin.id, manager_assessment="Exceeded Q3 enterprise pipeline targets.", manager_rating=Decimal("4.6"), final_rating=Decimal("4.6"), status="finalized"),
    ])

    # Salary Components & Employee Salaries
    c_hra = SalaryComponent(company_id=company.id, name="House Rent Allowance", code="HRA", component_type="earning", calculation_type="percentage_of_basic", default_value=Decimal("40"))
    c_med = SalaryComponent(company_id=company.id, name="Medical & Wellness Allowance", code="MED", component_type="earning", calculation_type="fixed", default_value=Decimal("3000"))
    c_ret = SalaryComponent(company_id=company.id, name="Provident Fund Contribution", code="PF", component_type="deduction", calculation_type="percentage_of_basic", default_value=Decimal("5"))
    db.session.add_all([c_hra, c_med, c_ret])
    db.session.flush()

    basic_map = {
        e_admin.id: 95000, e_hr.id: 65000, e_mgr.id: 78000, e_pay.id: 62000,
        e_emp.id: 54000, e_emp2.id: 50000, e_emp3.id: 48000, e_emp4.id: 52000,
    }
    for emp in all_emps:
        basic = Decimal(str(basic_map[emp.id]))
        comp_inputs = [
            {"component_id": c_hra.id, "code": "HRA", "name": "House Rent Allowance", "component_type": "earning", "calculation_type": "percentage_of_basic", "value": 40},
            {"component_id": c_med.id, "code": "MED", "name": "Medical & Wellness Allowance", "component_type": "earning", "calculation_type": "fixed", "value": 3000},
            {"component_id": c_ret.id, "code": "PF", "name": "Provident Fund Contribution", "component_type": "deduction", "calculation_type": "percentage_of_basic", "value": 5},
        ]
        totals = compute_salary_structure_totals(basic, comp_inputs)
        db.session.add(
            EmployeeSalary(
                company_id=company.id,
                employee_id=emp.id,
                effective_from=date(cur_year, 1, 1),
                basic_salary=totals["basic_salary"],
                gross_salary=totals["gross_salary"],
                net_salary=totals["net_salary"],
                components_breakdown=totals["components_breakdown"],
                currency="INR",
                revision_reason="Annual compensation package",
                is_current=True,
                created_by=u_pay.id,
            )
        )
    db.session.flush()

    # Generate previous month's approved/paid Payroll Run + Payslips
    prev_month = cur_month - 1 if cur_month > 1 else 12
    prev_year = cur_year if cur_month > 1 else cur_year - 1
    pr = PayrollRun(company_id=company.id, month=prev_month, year=prev_year, run_code=f"PR-{prev_year}-{prev_month:02d}", status="paid", prepared_by=u_pay.id, approved_by=u_admin.id)
    db.session.add(pr)
    db.session.flush()

    tg, td, tn = Decimal("0"), Decimal("0"), Decimal("0")
    for emp in all_emps:
        sal = EmployeeSalary.query.filter_by(company_id=company.id, employee_id=emp.id, is_current=True).first()
        calc = compute_employee_monthly_payroll(company, emp, sal, prev_month, prev_year)
        item = PayrollItem(
            company_id=company.id, payroll_run_id=pr.id, employee_id=emp.id,
            working_days=calc["working_days"], present_days=calc["present_days"],
            paid_leave_days=calc["paid_leave_days"], unpaid_leave_days=calc["unpaid_leave_days"],
            overtime_hours=calc["overtime_hours"], basic_salary=calc["basic_salary"],
            total_allowances=calc["total_allowances"], total_deductions=calc["total_deductions"],
            unpaid_leave_deduction=calc["unpaid_leave_deduction"], overtime_pay=calc["overtime_pay"],
            gross_pay=calc["gross_pay"], net_pay=calc["net_pay"],
            earnings_breakdown=calc["earnings_breakdown"], deductions_breakdown=calc["deductions_breakdown"], status="paid",
        )
        db.session.add(item)
        db.session.flush()
        db.session.add(
            Payslip(
                company_id=company.id, payroll_item_id=item.id, payroll_run_id=pr.id, employee_id=emp.id,
                payslip_number=f"PS-{prev_year}{prev_month:02d}-{emp.employee_code}",
                month=prev_month, year=prev_year,
                gross_pay=item.gross_pay, total_deductions=item.total_deductions, net_pay=item.net_pay,
                is_published=True,
                snapshot_data={"company_name": company.name, "currency": "INR", "employee_name": emp.full_name, "employee_code": emp.employee_code, "earnings": item.earnings_breakdown, "deductions": item.deductions_breakdown},
            )
        )
        tg += calc["gross_pay"]
        td += calc["total_deductions"]
        tn += calc["net_pay"]

    pr.total_employees = len(all_emps)
    pr.total_gross = tg
    pr.total_deductions = td
    pr.total_net = tn

    # Announcements & Notifications
    db.session.add(Announcement(company_id=company.id, title="Q4 All-Hands & Performance Reviews", content="Self-assessments for the annual review cycle are open. Please submit your updates before Friday.", priority="high", published_by=u_hr.id))
    db.session.add(Notification(company_id=company.id, user_id=u_emp.id, title="Welcome to QoroLabs HRMS", message="Your self-service profile, attendance, and payslips are ready.", category="general"))

    # Recruitment, Onboarding, Assets, Expenses, HR Requests
    job = RecruitmentJob(company_id=company.id, title="Full-Stack Python & React Engineer", department_id=dept_eng.id, designation_id=des_swe.id, branch_id=hq.id, openings_count=2, salary_range="₹14L - ₹22L", description="Build scalable HR SaaS services.", requirements="Python, Flask, React, MySQL", status="open", posted_by=u_hr.id)
    db.session.add(job)
    db.session.flush()

    cand = Candidate(company_id=company.id, job_id=job.id, full_name="Siddharth Menon", email="siddharth.menon@example.com", phone="9845022199", current_company="CloudScale India", experience_years=Decimal("4.5"), stage="interview", rating=4)
    db.session.add(cand)
    db.session.flush()
    db.session.add(Interview(company_id=company.id, candidate_id=cand.id, job_id=job.id, interviewer_id=e_mgr.id, scheduled_at=datetime.now() + timedelta(days=2), round_name="System Design", mode="video", location_or_link="https://meet.qorolabs.com/eng-101"))

    db.session.add_all([
        OnboardingChecklist(company_id=company.id, employee_id=e_emp4.id, task_title="Verify Aadhaar, PAN & Tax Docs", category="documentation", assigned_to_user_id=u_hr.id, due_date=today + timedelta(days=3), status="completed"),
        OnboardingChecklist(company_id=company.id, employee_id=e_emp4.id, task_title="Provision MacBook Pro & SSO", category="it_setup", assigned_to_user_id=u_admin.id, due_date=today + timedelta(days=5), status="in_progress"),
    ])

    laptop = Asset(company_id=company.id, asset_tag="AST-LP-001", name="MacBook Pro 16 M3", category="laptop", brand="Apple", model="MacBook Pro 16", serial_number="C02X9912Q", purchase_date=today - timedelta(days=200), purchase_cost=Decimal("189000.00"), status="assigned", branch_id=hq.id)
    monitor = Asset(company_id=company.id, asset_tag="AST-MN-002", name="Dell UltraSharp 27 4K", category="monitor", brand="Dell", model="U2723QE", serial_number="DL99821", purchase_date=today - timedelta(days=120), purchase_cost=Decimal("48500.00"), status="available", branch_id=hq.id)
    db.session.add_all([laptop, monitor])
    db.session.flush()
    db.session.add(AssetAssignment(company_id=company.id, asset_id=laptop.id, employee_id=e_emp.id, assigned_by=u_hr.id, status="assigned"))

    cat_travel = ExpenseCategory(company_id=company.id, name="Travel & Lodging", code="TRV", max_limit=Decimal("150000.00"))
    cat_sw = ExpenseCategory(company_id=company.id, name="Software & Subscriptions", code="SFT", max_limit=Decimal("40000.00"))
    db.session.add_all([cat_travel, cat_sw])
    db.session.flush()
    db.session.add(Expense(company_id=company.id, employee_id=e_emp.id, category_id=cat_travel.id, title="Bengaluru-Mumbai Client Flight", expense_date=today - timedelta(days=5), amount=Decimal("12450.00"), currency="INR", description="Round-trip airfare for customer workshop", status="pending"))

    db.session.add(HRRequest(company_id=company.id, employee_id=e_emp.id, category="certificate", subject="Employment Verification Letter", description="Need employment verification letter for apartment lease.", priority="normal", status="open"))

    # Second Tenant Company (for multi-tenant isolation verification)
    acme = Company(name="Acme Labs Pvt. Ltd.", legal_name="Acme Labs Pvt. Ltd.", slug="acmelabs", email="admin@acmelabs.com", currency="INR")
    db.session.add(acme)
    db.session.flush()
    acme_dept = Department(company_id=acme.id, name="Operations", code="OPS")
    db.session.add(acme_dept)
    db.session.flush()
    acme_user = User(company_id=acme.id, email="acme@acmelabs.com", full_name="Meera Joshi", is_active=True)
    acme_user.set_password("AcmeAdmin@123")
    db.session.add(acme_user)
    db.session.flush()
    db.session.add(UserRole(user_id=acme_user.id, role_id=roles_map["company_admin"].id))
    db.session.add(Employee(company_id=acme.id, user_id=acme_user.id, employee_code="ACME-001", first_name="Meera", last_name="Joshi", email="acme@acmelabs.com", phone="9845010199", department_id=acme_dept.id, joining_date=today - timedelta(days=100), employment_status="active"))

    db.session.commit()
    return {"seeded": True, "message": "QoroLabs HRMS database seeded successfully."}
