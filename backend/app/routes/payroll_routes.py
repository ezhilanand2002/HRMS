"""Payroll & Payslip routes: salary components, structures, monthly runs, approvals, payslips."""
from decimal import Decimal
from flask import Blueprint, jsonify, request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload
from app.extensions import db
from app.middleware.auth import (
    PAYROLL_ROLES,
    ROLE_COMPANY_ADMIN,
    ROLE_PAYROLL_FINANCE,
    get_current_company_id,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.auth import Company
from app.models.base import utcnow
from app.models.employee import Employee
from app.models.payroll import EmployeeSalary, PayrollItem, PayrollRun, Payslip, SalaryComponent
from app.services.payroll_service import (
    compute_employee_monthly_payroll,
    compute_salary_structure_totals,
    get_authoritative_payroll_totals,
)
from app.utils.helpers import (
    clean_optional_str,
    clean_required_str,
    create_notification,
    empty_pagination,
    paginate_query,
    parse_date,
    record_audit_log,
)

payroll_bp = Blueprint("payroll", __name__, url_prefix="/api/payroll")
payslips_bp = Blueprint("payslips", __name__, url_prefix="/api/payslips")


# --- SALARY COMPONENTS ---


@payroll_bp.get("/components")
@require_roles(*PAYROLL_ROLES)
def list_salary_components():
    query = tenant_query(SalaryComponent).order_by(SalaryComponent.component_type.asc(), SalaryComponent.name.asc())
    return jsonify(paginate_query(query, default_per_page=50)), 200


@payroll_bp.post("/components")
@require_roles(*PAYROLL_ROLES)
def create_salary_component():
    company_id = get_current_company_id()
    data = request.get_json(silent=True) or {}
    try:
        name = clean_required_str(data.get("name"), "Component name", min_len=2, max_len=120)
        code = clean_required_str(data.get("code"), "Component code", min_len=1, max_len=30).upper()
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    comp_type = (data.get("component_type") or "").strip()
    if comp_type not in ("earning", "deduction"):
        return jsonify({"error": "component_type ('earning'|'deduction') is required."}), 400
    if SalaryComponent.query.filter_by(company_id=company_id, code=code).first():
        return jsonify({"error": "Component code already exists."}), 409

    comp = SalaryComponent(
        company_id=company_id,
        name=name,
        code=code,
        component_type=comp_type,
        calculation_type=(data.get("calculation_type") or "fixed").strip(),
        default_value=Decimal(str(data.get("default_value", 0))),
        is_taxable=bool(data.get("is_taxable", True)),
        is_active=bool(data.get("is_active", True)),
        description=clean_optional_str(data.get("description"), max_len=300),
    )
    db.session.add(comp)
    db.session.commit()
    return jsonify({"component": comp.to_dict()}), 201


@payroll_bp.put("/components/<int:comp_id>")
@require_roles(*PAYROLL_ROLES)
def update_salary_component(comp_id: int):
    comp = get_tenant_record(SalaryComponent, comp_id, "Salary Component")
    data = request.get_json(silent=True) or {}
    if "name" in data:
        try:
            comp.name = clean_required_str(data["name"], "Component name", min_len=2, max_len=120)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "description" in data:
        comp.description = clean_optional_str(data["description"], max_len=300)
    for field in ("component_type", "calculation_type", "is_taxable", "is_active"):
        if field in data:
            setattr(comp, field, data[field])
    if "default_value" in data:
        comp.default_value = Decimal(str(data["default_value"]))
    db.session.commit()
    return jsonify({"component": comp.to_dict()}), 200


@payroll_bp.delete("/components/<int:comp_id>")
@require_roles(*PAYROLL_ROLES)
def deactivate_salary_component(comp_id: int):
    comp = get_tenant_record(SalaryComponent, comp_id, "Salary Component")
    comp.is_active = False
    db.session.commit()
    return jsonify({"message": "Salary component deactivated.", "component": comp.to_dict()}), 200


# --- EMPLOYEE SALARY STRUCTURES ---


@payroll_bp.get("/salaries")
@require_roles(*PAYROLL_ROLES)
def list_salaries():
    emp_id = request.args.get("employee_id", type=int)
    current_only = request.args.get("current_only", "true").lower() == "true"
    query = tenant_query(EmployeeSalary).options(
        joinedload(EmployeeSalary.employee).joinedload(Employee.department)
    )
    if emp_id:
        query = query.filter_by(employee_id=emp_id)
    if current_only:
        query = query.filter_by(is_current=True)
    query = query.order_by(EmployeeSalary.effective_from.desc(), EmployeeSalary.id.desc())
    return jsonify(paginate_query(query)), 200


@payroll_bp.post("/salaries")
@require_roles(*PAYROLL_ROLES)
def assign_or_revise_salary():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id")
    basic = data.get("basic_salary")
    eff_date = parse_date(data.get("effective_from")) or parse_date("2026-01-01")

    if not emp_id or basic is None or float(basic) <= 0:
        return jsonify({"error": "employee_id and positive basic_salary are required."}), 400

    emp = get_tenant_record(Employee, int(emp_id), "Employee")
    company = db.session.get(Company, user.company_id)

    totals = compute_salary_structure_totals(Decimal(str(basic)), data.get("components", []))

    prev_list = EmployeeSalary.query.filter_by(company_id=user.company_id, employee_id=emp.id, is_current=True).all()
    old_gross = float(prev_list[0].gross_salary) if prev_list else None
    for prev in prev_list:
        prev.is_current = False
        prev.effective_to = eff_date

    sal = EmployeeSalary(
        company_id=user.company_id,
        employee_id=emp.id,
        effective_from=eff_date,
        basic_salary=totals["basic_salary"],
        gross_salary=totals["gross_salary"],
        net_salary=totals["net_salary"],
        components_breakdown=totals["components_breakdown"],
        currency=data.get("currency", company.currency if company else "INR"),
        revision_reason=clean_optional_str(data.get("revision_reason"), max_len=250) or "Salary structure assigned",
        is_current=True,
        created_by=user.id,
    )
    db.session.add(sal)
    db.session.flush()

    record_audit_log(
        user.company_id,
        user.id,
        "salary_revised",
        "payroll",
        "employee_salary",
        sal.id,
        old_values={"employee_id": emp.id, "gross_salary": old_gross},
        new_values={"employee_id": emp.id, "gross_salary": float(sal.gross_salary), "net_salary": float(sal.net_salary)},
    )
    db.session.commit()
    return jsonify({"salary": sal.to_dict()}), 201


# --- PAYROLL RUNS ---


@payroll_bp.get("/runs")
@require_roles(*PAYROLL_ROLES)
def list_payroll_runs():
    year = request.args.get("year", type=int)
    month = request.args.get("month", type=int)
    dept_id = request.args.get("department_id", type=int)

    query = tenant_query(PayrollRun)
    if year:
        query = query.filter(PayrollRun.year == year)
    if month:
        query = query.filter(PayrollRun.month == month)
    query = query.order_by(PayrollRun.year.desc(), PayrollRun.month.desc())
    res = paginate_query(query)

    # Align displayed totals with authoritative Decimal summary (especially when filtered by department_id)
    auth_map = {
        r["id"]: r
        for r in get_authoritative_payroll_totals(get_current_company_id(), month=month, year=year, department_id=dept_id)
    }
    for row in res["items"]:
        if row["id"] in auth_map:
            row["total_gross"] = auth_map[row["id"]]["total_gross"]
            row["total_deductions"] = auth_map[row["id"]]["total_deductions"]
            row["total_net"] = auth_map[row["id"]]["total_net"]
            row["total_employees"] = auth_map[row["id"]]["total_employees"]
    return jsonify(res), 200


@payroll_bp.get("/runs/<int:run_id>")
@require_roles(*PAYROLL_ROLES)
def get_payroll_run(run_id: int):
    run = get_tenant_record(PayrollRun, run_id, "Payroll Run")
    items = [item.to_dict() for item in run.items]
    return jsonify({"payroll_run": run.to_dict(), "items": items}), 200


@payroll_bp.post("/runs/generate")
@require_roles(*PAYROLL_ROLES)
def generate_payroll_run():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    month = int(data.get("month") or 0)
    year = int(data.get("year") or 0)
    ot_mult = Decimal(str(data.get("overtime_rate_multiplier", 1.0)))

    if month < 1 or month > 12 or year < 2000 or year > 2100:
        return jsonify({"error": "Valid month (1-12) and year are required."}), 400

    existing = PayrollRun.query.filter_by(company_id=user.company_id, month=month, year=year).first()
    if existing and existing.status in ("approved", "paid"):
        return jsonify({"error": f"Payroll for {year}-{month:02d} is already {existing.status} and locked."}), 400

    company = db.session.get(Company, user.company_id)
    active_employees = Employee.query.filter(
        Employee.company_id == user.company_id,
        Employee.employment_status.in_(["active", "probation", "on_leave"]),
    ).all()

    if existing:
        run = existing
        PayrollItem.query.filter_by(payroll_run_id=run.id).delete()
        db.session.flush()
    else:
        run = PayrollRun(
            company_id=user.company_id,
            month=month,
            year=year,
            run_code=f"PR-{year}-{month:02d}",
            status="draft",
            prepared_by=user.id,
            notes=clean_optional_str(data.get("notes"), max_len=400),
        )
        db.session.add(run)
        try:
            db.session.flush()
        except IntegrityError:
            db.session.rollback()
            return jsonify({"error": f"Payroll run for {year}-{month:02d} is already being prepared."}), 409

    total_gross = Decimal("0.00")
    total_deductions = Decimal("0.00")
    total_net = Decimal("0.00")
    emp_count = 0

    for emp in active_employees:
        sal = EmployeeSalary.query.filter_by(company_id=user.company_id, employee_id=emp.id, is_current=True).first()
        if not sal:
            continue
        calc = compute_employee_monthly_payroll(company, emp, sal, month, year, ot_mult)
        item = PayrollItem(
            company_id=user.company_id,
            payroll_run_id=run.id,
            employee_id=emp.id,
            working_days=calc["working_days"],
            present_days=calc["present_days"],
            paid_leave_days=calc["paid_leave_days"],
            unpaid_leave_days=calc["unpaid_leave_days"],
            overtime_hours=calc["overtime_hours"],
            basic_salary=calc["basic_salary"],
            total_allowances=calc["total_allowances"],
            total_deductions=calc["total_deductions"],
            unpaid_leave_deduction=calc["unpaid_leave_deduction"],
            overtime_pay=calc["overtime_pay"],
            gross_pay=calc["gross_pay"],
            net_pay=calc["net_pay"],
            earnings_breakdown=calc["earnings_breakdown"],
            deductions_breakdown=calc["deductions_breakdown"],
            status="draft",
        )
        db.session.add(item)
        total_gross += calc["gross_pay"]
        total_deductions += calc["total_deductions"]
        total_net += calc["net_pay"]
        emp_count += 1

    run.total_employees = emp_count
    run.total_gross = total_gross
    run.total_deductions = total_deductions
    run.total_net = total_net
    run.status = "draft"
    run.prepared_by = user.id

    record_audit_log(
        user.company_id,
        user.id,
        "payroll_generated",
        "payroll",
        "payroll_run",
        run.id,
        new_values={"month": month, "year": year, "employees": emp_count, "total_net": float(total_net)},
    )
    db.session.commit()
    return jsonify({"payroll_run": run.to_dict(), "items": [i.to_dict() for i in run.items]}), 201


@payroll_bp.post("/runs/<int:run_id>/status")
@require_roles(*PAYROLL_ROLES)
def transition_payroll_run(run_id: int):
    user = get_current_user()
    run = get_tenant_record(PayrollRun, run_id, "Payroll Run")
    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip()

    allowed_transitions = {
        "draft": ["reviewed", "approved"],
        "reviewed": ["approved", "draft"],
        "approved": ["paid"],
        "paid": [],
    }
    if new_status not in allowed_transitions.get(run.status, []):
        return jsonify({"error": f"Invalid payroll transition from '{run.status}' to '{new_status}'."}), 400

    old_status = run.status
    run.status = new_status
    if new_status == "approved":
        run.approved_by = user.id
        run.approved_at = utcnow()
        company = db.session.get(Company, user.company_id)
        for item in run.items:
            item.status = "approved"
            existing_slip = Payslip.query.filter_by(payroll_item_id=item.id).first()
            if not existing_slip:
                slip_num = f"PS-{run.year}{run.month:02d}-{item.employee.employee_code}"
                slip = Payslip(
                    company_id=user.company_id,
                    payroll_item_id=item.id,
                    payroll_run_id=run.id,
                    employee_id=item.employee_id,
                    payslip_number=slip_num,
                    month=run.month,
                    year=run.year,
                    gross_pay=item.gross_pay,
                    total_deductions=item.total_deductions,
                    net_pay=item.net_pay,
                    is_published=True,
                    snapshot_data={
                        "company_name": company.name if company else "",
                        "currency": company.currency if company else "INR",
                        "employee_name": item.employee.full_name,
                        "employee_code": item.employee.employee_code,
                        "department": item.employee.department.name if item.employee.department else None,
                        "designation": item.employee.designation.title if item.employee.designation else None,
                        "working_days": item.working_days,
                        "present_days": float(item.present_days),
                        "unpaid_leave_days": float(item.unpaid_leave_days),
                        "overtime_hours": float(item.overtime_hours),
                        "earnings": item.earnings_breakdown,
                        "deductions": item.deductions_breakdown,
                    },
                )
                db.session.add(slip)
                if item.employee and item.employee.user_id:
                    create_notification(
                        user.company_id,
                        item.employee.user_id,
                        f"Payslip Published ({run.year}-{run.month:02d})",
                        f"Your payslip {slip_num} for {run.month:02d}/{run.year} is now available.",
                        category="payroll",
                        reference_type="payslip",
                        reference_id=run.id,
                    )
    elif new_status == "paid":
        run.paid_at = utcnow()
        for item in run.items:
            item.status = "paid"

    record_audit_log(
        user.company_id,
        user.id,
        f"payroll_{new_status}",
        "payroll",
        "payroll_run",
        run.id,
        old_values={"status": old_status},
        new_values={"status": new_status},
    )
    db.session.commit()
    return jsonify({"payroll_run": run.to_dict()}), 200


# --- PAYSLIPS ---


@payslips_bp.get("")
@require_auth
def list_payslips():
    user = get_current_user()
    query = tenant_query(Payslip).options(joinedload(Payslip.employee).joinedload(Employee.department))

    if not user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE):
        if not user.employee:
            return jsonify(empty_pagination()), 200
        query = query.filter(Payslip.employee_id == user.employee.id)
    else:
        emp_id = request.args.get("employee_id", type=int)
        if emp_id:
            query = query.filter(Payslip.employee_id == emp_id)

    month = request.args.get("month", type=int)
    year = request.args.get("year", type=int)
    if month:
        query = query.filter(Payslip.month == month)
    if year:
        query = query.filter(Payslip.year == year)

    query = query.order_by(Payslip.year.desc(), Payslip.month.desc(), Payslip.id.desc())
    return jsonify(paginate_query(query)), 200


@payslips_bp.get("/<int:slip_id>")
@require_auth
def get_payslip(slip_id: int):
    user = get_current_user()
    slip = get_tenant_record(Payslip, slip_id, "Payslip")
    if not user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_PAYROLL_FINANCE):
        if not user.employee or user.employee.id != slip.employee_id:
            return jsonify({"error": "Forbidden: you may only view your own payslips."}), 403
    return jsonify({"payslip": slip.to_dict()}), 200
