"""Performance management routes: cycles, goals/KPIs, self & manager assessments."""
from decimal import Decimal
from flask import Blueprint, jsonify, request
from sqlalchemy.orm import joinedload
from app.extensions import db
from app.middleware.auth import (
    HR_AND_ADMIN,
    MANAGEMENT_ROLES,
    ROLE_MANAGER,
    get_current_company_id,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.base import utcnow
from app.models.employee import Employee
from app.models.performance import EmployeeGoal, PerformanceCycle, PerformanceReview
from app.utils.helpers import (
    clean_optional_str,
    clean_required_str,
    create_notification,
    empty_pagination,
    escape_like,
    paginate_query,
    parse_date,
    record_audit_log,
)

performance_bp = Blueprint("performance", __name__, url_prefix="/api/performance")


def _can_manage_employee_perf(user, emp: Employee) -> bool:
    if user.has_any_role(*HR_AND_ADMIN):
        return True
    if user.has_any_role(ROLE_MANAGER) and user.employee and emp.reporting_manager_id == user.employee.id:
        return True
    return False


# --- CYCLES ---


@performance_bp.get("/cycles")
@require_auth
def list_cycles():
    query = tenant_query(PerformanceCycle).order_by(PerformanceCycle.start_date.desc())
    return jsonify(paginate_query(query, default_per_page=25)), 200


@performance_bp.post("/cycles")
@require_roles(*HR_AND_ADMIN)
def create_cycle():
    company_id = get_current_company_id()
    data = request.get_json(silent=True) or {}
    try:
        name = clean_required_str(data.get("name"), "Cycle name", min_len=2, max_len=150)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    start_d = parse_date(data.get("start_date"))
    end_d = parse_date(data.get("end_date"))
    if not start_d or not end_d or end_d < start_d:
        return jsonify({"error": "Valid start_date and end_date are required."}), 400

    cycle = PerformanceCycle(
        company_id=company_id,
        name=name,
        start_date=start_d,
        end_date=end_d,
        status=(data.get("status") or "active").strip(),
        description=clean_optional_str(data.get("description"), max_len=500),
    )
    db.session.add(cycle)
    db.session.commit()
    return jsonify({"cycle": cycle.to_dict()}), 201


@performance_bp.put("/cycles/<int:cycle_id>")
@require_roles(*HR_AND_ADMIN)
def update_cycle(cycle_id: int):
    cycle = get_tenant_record(PerformanceCycle, cycle_id, "Performance Cycle")
    data = request.get_json(silent=True) or {}
    if "name" in data:
        try:
            cycle.name = clean_required_str(data["name"], "Cycle name", min_len=2, max_len=150)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    if "status" in data:
        cycle.status = (data["status"] or "active").strip()
    if "description" in data:
        cycle.description = clean_optional_str(data["description"], max_len=500)
    if "start_date" in data:
        cycle.start_date = parse_date(data["start_date"]) or cycle.start_date
    if "end_date" in data:
        cycle.end_date = parse_date(data["end_date"]) or cycle.end_date
    db.session.commit()
    return jsonify({"cycle": cycle.to_dict()}), 200


# --- GOALS / KPIs ---


@performance_bp.get("/goals")
@require_auth
def list_goals():
    user = get_current_user()
    query = (
        tenant_query(EmployeeGoal)
        .options(joinedload(EmployeeGoal.employee), joinedload(EmployeeGoal.cycle))
        .join(Employee, EmployeeGoal.employee_id == Employee.id)
    )

    if not user.has_any_role(*HR_AND_ADMIN):
        if not user.employee:
            return jsonify(empty_pagination()), 200
        if user.has_any_role(ROLE_MANAGER):
            team_ids = [
                e.id for e in Employee.query.filter_by(company_id=user.company_id, reporting_manager_id=user.employee.id).all()
            ]
            query = query.filter(EmployeeGoal.employee_id.in_([user.employee.id] + team_ids))
        else:
            query = query.filter(EmployeeGoal.employee_id == user.employee.id)

    emp_id = request.args.get("employee_id", type=int)
    cycle_id = request.args.get("cycle_id", type=int)
    status = (request.args.get("status") or "").strip()
    search = (request.args.get("search") or "").strip()
    if emp_id:
        query = query.filter(EmployeeGoal.employee_id == emp_id)
    if cycle_id:
        query = query.filter(EmployeeGoal.cycle_id == cycle_id)
    if status:
        query = query.filter(EmployeeGoal.status == status)
    if search:
        like = f"%{escape_like(search)}%"
        full_name_expr = db.func.concat(Employee.first_name, " ", Employee.last_name)
        query = query.filter(
            db.or_(
                EmployeeGoal.title.ilike(like, escape="\\"),
                Employee.first_name.ilike(like, escape="\\"),
                Employee.last_name.ilike(like, escape="\\"),
                full_name_expr.ilike(like, escape="\\"),
            )
        )

    query = query.order_by(EmployeeGoal.created_at.desc())
    return jsonify(paginate_query(query)), 200


@performance_bp.post("/goals")
@require_auth
def create_goal():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id") or (user.employee.id if user.employee else None)
    try:
        title = clean_required_str(data.get("title"), "Goal title", min_len=2, max_len=200)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    if not emp_id:
        return jsonify({"error": "employee_id is required."}), 400

    emp = get_tenant_record(Employee, int(emp_id), "Employee")
    is_self = user.employee and user.employee.id == emp.id
    if not is_self and not _can_manage_employee_perf(user, emp):
        return jsonify({"error": "Forbidden: cannot create goals for this employee."}), 403

    if data.get("cycle_id"):
        get_tenant_record(PerformanceCycle, int(data["cycle_id"]), "Performance Cycle")

    goal = EmployeeGoal(
        company_id=user.company_id,
        employee_id=emp.id,
        cycle_id=data.get("cycle_id") or None,
        title=title,
        description=clean_optional_str(data.get("description"), max_len=500),
        kpi_metric=clean_optional_str(data.get("kpi_metric"), max_len=150),
        target_value=clean_optional_str(data.get("target_value"), max_len=100),
        achieved_value=clean_optional_str(data.get("achieved_value"), max_len=100),
        weightage=int(data.get("weightage", 25)),
        progress_percent=max(0, min(100, int(data.get("progress_percent", 0)))),
        status=(data.get("status") or "in_progress").strip(),
        due_date=parse_date(data.get("due_date")),
        created_by=user.id,
    )
    db.session.add(goal)
    db.session.commit()
    return jsonify({"goal": goal.to_dict()}), 201


@performance_bp.put("/goals/<int:goal_id>")
@require_auth
def update_goal(goal_id: int):
    user = get_current_user()
    goal = get_tenant_record(EmployeeGoal, goal_id, "Goal")
    is_self = user.employee and user.employee.id == goal.employee_id
    if not is_self and not _can_manage_employee_perf(user, goal.employee):
        return jsonify({"error": "Forbidden."}), 403

    data = request.get_json(silent=True) or {}
    if "title" in data:
        try:
            goal.title = clean_required_str(data["title"], "Goal title", min_len=2, max_len=200)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    for field in ("description", "kpi_metric", "target_value", "achieved_value", "status"):
        if field in data:
            val = clean_optional_str(data[field]) if isinstance(data[field], str) else data[field]
            setattr(goal, field, val)
    if "weightage" in data:
        goal.weightage = int(data["weightage"])
    if "progress_percent" in data:
        goal.progress_percent = max(0, min(100, int(data["progress_percent"])))
        if goal.progress_percent == 100 and "status" not in data:
            goal.status = "completed"
    if "due_date" in data:
        goal.due_date = parse_date(data["due_date"])
    db.session.commit()
    return jsonify({"goal": goal.to_dict()}), 200


@performance_bp.delete("/goals/<int:goal_id>")
@require_auth
def delete_goal(goal_id: int):
    user = get_current_user()
    goal = get_tenant_record(EmployeeGoal, goal_id, "Goal")
    is_self = user.employee and user.employee.id == goal.employee_id
    if not is_self and not _can_manage_employee_perf(user, goal.employee):
        return jsonify({"error": "Forbidden."}), 403
    db.session.delete(goal)
    db.session.commit()
    return jsonify({"message": "Goal deleted."}), 200


# --- PERFORMANCE REVIEWS ---


@performance_bp.get("/reviews")
@require_auth
def list_reviews():
    user = get_current_user()
    query = (
        tenant_query(PerformanceReview)
        .options(joinedload(PerformanceReview.employee), joinedload(PerformanceReview.cycle))
        .join(Employee, PerformanceReview.employee_id == Employee.id)
    )

    if not user.has_any_role(*HR_AND_ADMIN):
        if not user.employee:
            return jsonify(empty_pagination()), 200
        if user.has_any_role(ROLE_MANAGER):
            team_ids = [
                e.id for e in Employee.query.filter_by(company_id=user.company_id, reporting_manager_id=user.employee.id).all()
            ]
            query = query.filter(PerformanceReview.employee_id.in_([user.employee.id] + team_ids))
        else:
            query = query.filter(PerformanceReview.employee_id == user.employee.id)

    cycle_id = request.args.get("cycle_id", type=int)
    dept_id = request.args.get("department_id", type=int)
    status = (request.args.get("status") or "").strip()
    search = (request.args.get("search") or "").strip()
    if cycle_id:
        query = query.filter(PerformanceReview.cycle_id == cycle_id)
    if dept_id:
        query = query.filter(Employee.department_id == dept_id)
    if status:
        query = query.filter(PerformanceReview.status == status)
    if search:
        like = f"%{escape_like(search)}%"
        full_name_expr = db.func.concat(Employee.first_name, " ", Employee.last_name)
        query = query.filter(
            db.or_(
                Employee.first_name.ilike(like, escape="\\"),
                Employee.last_name.ilike(like, escape="\\"),
                full_name_expr.ilike(like, escape="\\"),
            )
        )

    query = query.order_by(PerformanceReview.updated_at.desc())
    return jsonify(paginate_query(query)), 200


@performance_bp.post("/reviews")
@require_roles(*MANAGEMENT_ROLES)
def create_review():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id")
    cycle_id = data.get("cycle_id")
    if not emp_id or not cycle_id:
        return jsonify({"error": "employee_id and cycle_id are required."}), 400

    emp = get_tenant_record(Employee, int(emp_id), "Employee")
    get_tenant_record(PerformanceCycle, int(cycle_id), "Performance Cycle")

    if not _can_manage_employee_perf(user, emp):
        return jsonify({"error": "Forbidden: cannot initiate review for this employee."}), 403

    existing = PerformanceReview.query.filter_by(
        company_id=user.company_id, employee_id=emp.id, cycle_id=int(cycle_id)
    ).first()
    if existing:
        return jsonify({"error": "A review already exists for this employee in this cycle."}), 409

    reviewer_user_id = emp.reporting_manager.user_id if emp.reporting_manager else user.id
    review = PerformanceReview(
        company_id=user.company_id,
        employee_id=emp.id,
        cycle_id=int(cycle_id),
        reviewer_id=reviewer_user_id,
        status="pending_self",
    )
    db.session.add(review)
    db.session.flush()
    if emp.user_id:
        create_notification(
            user.company_id,
            emp.user_id,
            "Performance Review Initiated",
            "A new performance review cycle is open for your self-assessment.",
            category="performance",
            reference_type="performance_review",
            reference_id=review.id,
        )
    db.session.commit()
    return jsonify({"review": review.to_dict()}), 201


@performance_bp.post("/reviews/<int:review_id>/self-assess")
@require_auth
def submit_self_assessment(review_id: int):
    user = get_current_user()
    review = get_tenant_record(PerformanceReview, review_id, "Performance Review")
    if not user.employee or user.employee.id != review.employee_id:
        return jsonify({"error": "Forbidden: only the employee can submit self-assessment."}), 403

    data = request.get_json(silent=True) or {}
    try:
        text = clean_required_str(data.get("self_assessment"), "Self assessment", min_len=2, max_len=4000)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    rating = data.get("self_rating")
    if rating is None:
        return jsonify({"error": "self_rating (1-5) is required."}), 400

    r_val = float(rating)
    if r_val < 1 or r_val > 5:
        return jsonify({"error": "Rating must be between 1 and 5."}), 400

    review.self_assessment = text
    review.self_rating = Decimal(str(round(r_val, 2)))
    review.status = "pending_manager"
    review.submitted_at = utcnow()
    db.session.commit()
    return jsonify({"review": review.to_dict()}), 200


@performance_bp.post("/reviews/<int:review_id>/manager-review")
@require_roles(*MANAGEMENT_ROLES)
def submit_manager_review(review_id: int):
    user = get_current_user()
    review = get_tenant_record(PerformanceReview, review_id, "Performance Review")
    if not _can_manage_employee_perf(user, review.employee):
        return jsonify({"error": "Forbidden: you cannot review this employee."}), 403

    data = request.get_json(silent=True) or {}
    try:
        mgr_text = clean_required_str(data.get("manager_assessment"), "Manager assessment", min_len=2, max_len=4000)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    mgr_rating = data.get("manager_rating")
    if mgr_rating is None:
        return jsonify({"error": "manager_rating (1-5) is required."}), 400

    m_val = float(mgr_rating)
    if m_val < 1 or m_val > 5:
        return jsonify({"error": "Rating must be between 1 and 5."}), 400

    finalize = bool(data.get("finalize", True))
    final_val = float(data.get("final_rating") or m_val)

    review.reviewer_id = user.id
    review.manager_assessment = mgr_text
    review.manager_rating = Decimal(str(round(m_val, 2)))
    review.strengths = clean_optional_str(data.get("strengths"), max_len=2000)
    review.improvements = clean_optional_str(data.get("improvements"), max_len=2000)
    review.reviewed_at = utcnow()
    if finalize:
        review.final_rating = Decimal(str(round(final_val, 2)))
        review.status = "finalized"
        review.finalized_at = utcnow()

    if review.employee and review.employee.user_id:
        create_notification(
            user.company_id,
            review.employee.user_id,
            "Performance Review Updated",
            f"Your performance review has been {'finalized' if finalize else 'reviewed'} by {user.full_name}.",
            category="performance",
            reference_type="performance_review",
            reference_id=review.id,
        )

    record_audit_log(
        user.company_id,
        user.id,
        "performance_review_submitted",
        "performance",
        "performance_review",
        review.id,
        new_values={"status": review.status, "final_rating": float(review.final_rating) if review.final_rating else None},
    )
    db.session.commit()
    return jsonify({"review": review.to_dict()}), 200
