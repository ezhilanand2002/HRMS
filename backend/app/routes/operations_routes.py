"""Operational modules: Notifications, Announcements, Recruitment, Onboarding/Offboarding, Assets, Expenses, HR Requests."""
from decimal import Decimal
from pathlib import Path
from flask import Blueprint, current_app, jsonify, request, send_file
from app.extensions import db
from app.middleware.auth import (
    HR_AND_ADMIN,
    PAYROLL_ROLES,
    ROLE_COMPANY_ADMIN,
    ROLE_HR_MANAGER,
    ROLE_PAYROLL_FINANCE,
    get_current_company_id,
    get_current_user,
    get_tenant_record,
    require_auth,
    require_roles,
    tenant_query,
)
from app.models.auth import User
from app.models.base import utcnow
from app.models.employee import Employee
from app.models.operations import (
    Announcement,
    Asset,
    AssetAssignment,
    Candidate,
    Expense,
    ExpenseCategory,
    HRRequest,
    Interview,
    Notification,
    OffboardingRecord,
    OnboardingChecklist,
    RecruitmentJob,
)
from app.utils.helpers import (
    create_notification,
    paginate_query,
    parse_date,
    parse_datetime,
    record_audit_log,
    save_uploaded_file,
)

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")
recruitment_bp = Blueprint("recruitment", __name__, url_prefix="/api/recruitment")
onboarding_bp = Blueprint("onboarding", __name__, url_prefix="/api/onboarding")
assets_bp = Blueprint("assets", __name__, url_prefix="/api/assets")
expenses_bp = Blueprint("expenses", __name__, url_prefix="/api/expenses")
hr_requests_bp = Blueprint("hr_requests", __name__, url_prefix="/api/hr-requests")


# ==================== NOTIFICATIONS & ANNOUNCEMENTS ====================


@notifications_bp.get("")
@require_auth
def list_notifications():
    user = get_current_user()
    unread_only = request.args.get("unread_only", "false").lower() == "true"
    query = tenant_query(Notification).filter_by(user_id=user.id)
    if unread_only:
        query = query.filter_by(is_read=False)
    query = query.order_by(Notification.created_at.desc())
    res = paginate_query(query, default_per_page=30)
    res["unread_count"] = tenant_query(Notification).filter_by(user_id=user.id, is_read=False).count()
    return jsonify(res), 200


@notifications_bp.post("/<int:notif_id>/read")
@require_auth
def mark_notification_read(notif_id: int):
    user = get_current_user()
    notif = get_tenant_record(Notification, notif_id, "Notification")
    if notif.user_id != user.id:
        return jsonify({"error": "Forbidden."}), 403
    notif.is_read = True
    notif.read_at = utcnow()
    db.session.commit()
    return jsonify({"notification": notif.to_dict()}), 200


@notifications_bp.post("/read-all")
@require_auth
def mark_all_notifications_read():
    user = get_current_user()
    tenant_query(Notification).filter_by(user_id=user.id, is_read=False).update(
        {"is_read": True, "read_at": utcnow()}, synchronize_session=False
    )
    db.session.commit()
    return jsonify({"message": "All notifications marked as read."}), 200


@notifications_bp.get("/announcements")
@require_auth
def list_announcements():
    items = (
        tenant_query(Announcement)
        .filter_by(is_active=True)
        .order_by(Announcement.published_at.desc())
        .all()
    )
    return jsonify({"items": [a.to_dict() for a in items]}), 200


@notifications_bp.post("/announcements")
@require_roles(*HR_AND_ADMIN)
def create_announcement():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    content = (data.get("content") or "").strip()
    if not title or not content:
        return jsonify({"error": "Title and content are required."}), 400

    ann = Announcement(
        company_id=user.company_id,
        title=title,
        content=content,
        priority=data.get("priority", "normal"),
        target_department_id=data.get("target_department_id"),
        published_by=user.id,
        expires_at=parse_datetime(data.get("expires_at")),
        is_active=True,
    )
    db.session.add(ann)
    db.session.flush()

    # Notify active company users
    users = User.query.filter_by(company_id=user.company_id, is_active=True).all()
    for u in users:
        create_notification(
            user.company_id,
            u.id,
            f"Announcement: {title}",
            content[:220],
            category="announcement",
            reference_type="announcement",
            reference_id=ann.id,
        )

    db.session.commit()
    return jsonify({"announcement": ann.to_dict()}), 201


@notifications_bp.delete("/announcements/<int:ann_id>")
@require_roles(*HR_AND_ADMIN)
def delete_announcement(ann_id: int):
    ann = get_tenant_record(Announcement, ann_id, "Announcement")
    ann.is_active = False
    db.session.commit()
    return jsonify({"message": "Announcement archived."}), 200


# ==================== RECRUITMENT ====================


@recruitment_bp.get("/jobs")
@require_roles(*HR_AND_ADMIN, "manager")
def list_jobs():
    status = (request.args.get("status") or "").strip()
    query = tenant_query(RecruitmentJob).order_by(RecruitmentJob.created_at.desc())
    if status:
        query = query.filter_by(status=status)
    return jsonify(paginate_query(query)), 200


@recruitment_bp.post("/jobs")
@require_roles(*HR_AND_ADMIN)
def create_job():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    if not data.get("title"):
        return jsonify({"error": "Job title is required."}), 400

    job = RecruitmentJob(
        company_id=user.company_id,
        title=data["title"].strip(),
        department_id=data.get("department_id"),
        designation_id=data.get("designation_id"),
        branch_id=data.get("branch_id"),
        openings_count=int(data.get("openings_count", 1)),
        employment_type=data.get("employment_type", "full_time"),
        experience_min=int(data.get("experience_min", 0)),
        experience_max=int(data.get("experience_max", 5)),
        salary_range=data.get("salary_range"),
        description=data.get("description"),
        requirements=data.get("requirements"),
        status=data.get("status", "open"),
        posted_by=user.id,
        closes_at=parse_date(data.get("closes_at")),
    )
    db.session.add(job)
    db.session.commit()
    return jsonify({"job": job.to_dict()}), 201


@recruitment_bp.put("/jobs/<int:job_id>")
@require_roles(*HR_AND_ADMIN)
def update_job(job_id: int):
    job = get_tenant_record(RecruitmentJob, job_id, "Job Opening")
    data = request.get_json(silent=True) or {}
    for field in (
        "title",
        "department_id",
        "designation_id",
        "branch_id",
        "openings_count",
        "employment_type",
        "experience_min",
        "experience_max",
        "salary_range",
        "description",
        "requirements",
        "status",
    ):
        if field in data:
            setattr(job, field, data[field])
    if "closes_at" in data:
        job.closes_at = parse_date(data["closes_at"])
    db.session.commit()
    return jsonify({"job": job.to_dict()}), 200


@recruitment_bp.get("/candidates")
@require_roles(*HR_AND_ADMIN, "manager")
def list_candidates():
    job_id = request.args.get("job_id", type=int)
    stage = (request.args.get("stage") or "").strip()
    search = (request.args.get("search") or "").strip()
    query = tenant_query(Candidate).order_by(Candidate.created_at.desc())
    if job_id:
        query = query.filter_by(job_id=job_id)
    if stage:
        query = query.filter_by(stage=stage)
    if search:
        like = f"%{search}%"
        query = query.filter(db.or_(Candidate.full_name.ilike(like), Candidate.email.ilike(like)))
    return jsonify(paginate_query(query)), 200


@recruitment_bp.post("/candidates")
@require_roles(*HR_AND_ADMIN)
def create_candidate():
    user = get_current_user()
    if request.content_type and "multipart/form-data" in request.content_type:
        data = request.form
        resume_file = request.files.get("resume")
    else:
        data = request.get_json(silent=True) or {}
        resume_file = None

    job_id = data.get("job_id")
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip()
    if not job_id or not full_name or not email:
        return jsonify({"error": "job_id, full_name, and email are required."}), 400

    get_tenant_record(RecruitmentJob, int(job_id), "Job Opening")

    resume_name = None
    resume_path = None
    if resume_file and resume_file.filename:
        try:
            resume_name, resume_path, _, _ = save_uploaded_file(resume_file, user.company_id, "resumes")
        except ValueError as err:
            return jsonify({"error": str(err)}), 400

    cand = Candidate(
        company_id=user.company_id,
        job_id=int(job_id),
        full_name=full_name,
        email=email,
        phone=data.get("phone"),
        source=data.get("source", "Career Portal"),
        current_company=data.get("current_company"),
        experience_years=Decimal(str(data.get("experience_years") or 0)),
        resume_file_name=resume_name,
        resume_file_path=resume_path,
        stage=data.get("stage", "applied"),
        rating=int(data["rating"]) if data.get("rating") else None,
        notes=data.get("notes"),
    )
    db.session.add(cand)
    db.session.commit()
    return jsonify({"candidate": cand.to_dict()}), 201


@recruitment_bp.put("/candidates/<int:cand_id>")
@require_roles(*HR_AND_ADMIN, "manager")
def update_candidate(cand_id: int):
    cand = get_tenant_record(Candidate, cand_id, "Candidate")
    data = request.get_json(silent=True) or {}
    for field in ("stage", "rating", "notes", "phone", "current_company"):
        if field in data:
            setattr(cand, field, data[field])
    db.session.commit()
    return jsonify({"candidate": cand.to_dict()}), 200


@recruitment_bp.get("/candidates/<int:cand_id>/resume")
@require_roles(*HR_AND_ADMIN, "manager")
def download_candidate_resume(cand_id: int):
    cand = get_tenant_record(Candidate, cand_id, "Candidate")
    if not cand.resume_file_path:
        return jsonify({"error": "No resume uploaded for this candidate."}), 404
    upload_root = Path(current_app.config["UPLOAD_FOLDER"]).resolve()
    full_path = (upload_root / cand.resume_file_path).resolve()
    if upload_root not in full_path.parents or not full_path.exists():
        return jsonify({"error": "Resume file missing."}), 404
    return send_file(str(full_path), as_attachment=True, download_name=cand.resume_file_name)


@recruitment_bp.get("/interviews")
@require_roles(*HR_AND_ADMIN, "manager")
def list_interviews():
    cand_id = request.args.get("candidate_id", type=int)
    query = tenant_query(Interview).order_by(Interview.scheduled_at.desc())
    if cand_id:
        query = query.filter_by(candidate_id=cand_id)
    return jsonify(paginate_query(query)), 200


@recruitment_bp.post("/interviews")
@require_roles(*HR_AND_ADMIN)
def schedule_interview():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    cand_id = data.get("candidate_id")
    sched_at = parse_datetime(data.get("scheduled_at"))
    if not cand_id or not sched_at:
        return jsonify({"error": "candidate_id and valid scheduled_at are required."}), 400

    cand = get_tenant_record(Candidate, int(cand_id), "Candidate")
    interview = Interview(
        company_id=user.company_id,
        candidate_id=cand.id,
        job_id=cand.job_id,
        interviewer_id=data.get("interviewer_id"),
        scheduled_at=sched_at,
        duration_minutes=int(data.get("duration_minutes", 45)),
        mode=data.get("mode", "video"),
        location_or_link=data.get("location_or_link"),
        round_name=data.get("round_name", "Technical Round"),
        status="scheduled",
    )
    if cand.stage in ("applied", "screening"):
        cand.stage = "interview"
    db.session.add(interview)
    db.session.commit()
    return jsonify({"interview": interview.to_dict()}), 201


@recruitment_bp.put("/interviews/<int:interview_id>")
@require_roles(*HR_AND_ADMIN, "manager")
def update_interview(interview_id: int):
    interview = get_tenant_record(Interview, interview_id, "Interview")
    data = request.get_json(silent=True) or {}
    for field in ("status", "feedback", "rating", "recommendation", "location_or_link", "round_name"):
        if field in data:
            setattr(interview, field, data[field])
    db.session.commit()
    return jsonify({"interview": interview.to_dict()}), 200


# ==================== ONBOARDING & OFFBOARDING ====================


@onboarding_bp.get("/checklists")
@require_auth
def list_onboarding_checklists():
    user = get_current_user()
    emp_id = request.args.get("employee_id", type=int)
    query = tenant_query(OnboardingChecklist)
    if not user.has_any_role(*HR_AND_ADMIN):
        if not user.employee:
            return jsonify({"items": []}), 200
        query = query.filter_by(employee_id=user.employee.id)
    elif emp_id:
        query = query.filter_by(employee_id=emp_id)
    query = query.order_by(OnboardingChecklist.due_date.asc(), OnboardingChecklist.id.asc())
    return jsonify({"items": [t.to_dict() for t in query.all()]}), 200


@onboarding_bp.post("/checklists")
@require_roles(*HR_AND_ADMIN)
def create_onboarding_task():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id")
    title = (data.get("task_title") or "").strip()
    if not emp_id or not title:
        return jsonify({"error": "employee_id and task_title are required."}), 400
    get_tenant_record(Employee, int(emp_id), "Employee")

    task = OnboardingChecklist(
        company_id=user.company_id,
        employee_id=int(emp_id),
        task_title=title,
        category=data.get("category", "documentation"),
        description=data.get("description"),
        assigned_to_user_id=data.get("assigned_to_user_id"),
        due_date=parse_date(data.get("due_date")),
        status=data.get("status", "pending"),
        notes=data.get("notes"),
    )
    db.session.add(task)
    db.session.commit()
    return jsonify({"task": task.to_dict()}), 201


@onboarding_bp.put("/checklists/<int:task_id>")
@require_auth
def update_onboarding_task(task_id: int):
    user = get_current_user()
    task = get_tenant_record(OnboardingChecklist, task_id, "Onboarding Task")
    if not user.has_any_role(*HR_AND_ADMIN) and (not user.employee or user.employee.id != task.employee_id):
        return jsonify({"error": "Forbidden."}), 403

    data = request.get_json(silent=True) or {}
    for field in ("task_title", "category", "description", "status", "notes"):
        if field in data:
            setattr(task, field, data[field])
    if data.get("status") == "completed" and not task.completed_at:
        task.completed_at = utcnow()
    db.session.commit()
    return jsonify({"task": task.to_dict()}), 200


@onboarding_bp.get("/offboarding")
@require_roles(*HR_AND_ADMIN)
def list_offboarding():
    query = tenant_query(OffboardingRecord).order_by(OffboardingRecord.created_at.desc())
    return jsonify(paginate_query(query)), 200


@onboarding_bp.post("/offboarding")
@require_roles(*HR_AND_ADMIN)
def initiate_offboarding():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id")
    res_date = parse_date(data.get("resignation_date"))
    lwd = parse_date(data.get("last_working_day"))
    if not emp_id or not res_date or not lwd:
        return jsonify({"error": "employee_id, resignation_date, and last_working_day are required."}), 400

    emp = get_tenant_record(Employee, int(emp_id), "Employee")
    rec = OffboardingRecord(
        company_id=user.company_id,
        employee_id=emp.id,
        resignation_date=res_date,
        last_working_day=lwd,
        reason=data.get("reason"),
        exit_type=data.get("exit_type", "resignation"),
        exit_checklist=data.get(
            "exit_checklist",
            [
                {"task": "Return laptop & accessories", "done": False},
                {"task": "Revoke email & SSO access", "done": False},
                {"task": "Full & final settlement", "done": False},
                {"task": "Exit interview completed", "done": False},
            ],
        ),
        status="initiated",
        processed_by=user.id,
    )
    db.session.add(rec)
    record_audit_log(user.company_id, user.id, "offboarding_initiated", "onboarding", "offboarding", emp.id)
    db.session.commit()
    return jsonify({"offboarding": rec.to_dict()}), 201


@onboarding_bp.put("/offboarding/<int:rec_id>")
@require_roles(*HR_AND_ADMIN)
def update_offboarding(rec_id: int):
    user = get_current_user()
    rec = get_tenant_record(OffboardingRecord, rec_id, "Offboarding Record")
    data = request.get_json(silent=True) or {}
    for field in (
        "exit_interview_notes",
        "asset_clearance_done",
        "finance_clearance_done",
        "hr_clearance_done",
        "exit_checklist",
        "status",
    ):
        if field in data:
            setattr(rec, field, data[field])

    if rec.status == "completed" and rec.employee:
        rec.employee.employment_status = "resigned" if rec.exit_type == "resignation" else "terminated"
        rec.employee.exit_date = rec.last_working_day
        if rec.employee.user:
            rec.employee.user.is_active = False

    record_audit_log(user.company_id, user.id, "offboarding_updated", "onboarding", "offboarding", rec.id)
    db.session.commit()
    return jsonify({"offboarding": rec.to_dict()}), 200


# ==================== ASSETS ====================


@assets_bp.get("")
@require_auth
def list_assets():
    user = get_current_user()
    if user.has_any_role(*HR_AND_ADMIN):
        status = (request.args.get("status") or "").strip()
        category = (request.args.get("category") or "").strip()
        search = (request.args.get("search") or "").strip()
        query = tenant_query(Asset).order_by(Asset.created_at.desc())
        if status:
            query = query.filter_by(status=status)
        if category:
            query = query.filter_by(category=category)
        if search:
            like = f"%{search}%"
            query = query.filter(db.or_(Asset.name.ilike(like), Asset.asset_tag.ilike(like)))
        return jsonify(paginate_query(query)), 200

    # Regular employee sees their own assigned assets
    if not user.employee:
        return jsonify({"items": [], "pagination": {"page": 1, "per_page": 20, "total": 0, "pages": 0}}), 200
    assignments = AssetAssignment.query.filter_by(
        company_id=user.company_id, employee_id=user.employee.id, status="assigned"
    ).all()
    return jsonify(
        {
            "items": [a.asset.to_dict() for a in assignments if a.asset],
            "pagination": {"page": 1, "per_page": len(assignments) or 20, "total": len(assignments), "pages": 1},
        }
    ), 200


@assets_bp.post("")
@require_roles(*HR_AND_ADMIN)
def create_asset():
    company_id = get_current_company_id()
    data = request.get_json(silent=True) or {}
    tag = (data.get("asset_tag") or "").strip().upper()
    name = (data.get("name") or "").strip()
    if not tag or not name:
        return jsonify({"error": "asset_tag and name are required."}), 400
    if Asset.query.filter_by(company_id=company_id, asset_tag=tag).first():
        return jsonify({"error": f"Asset tag '{tag}' already exists."}), 409

    asset = Asset(
        company_id=company_id,
        asset_tag=tag,
        name=name,
        category=data.get("category", "laptop"),
        brand=data.get("brand"),
        model=data.get("model"),
        serial_number=data.get("serial_number"),
        purchase_date=parse_date(data.get("purchase_date")),
        purchase_cost=Decimal(str(data["purchase_cost"])) if data.get("purchase_cost") else None,
        condition_status=data.get("condition_status", "good"),
        status="available",
        branch_id=data.get("branch_id"),
        notes=data.get("notes"),
    )
    db.session.add(asset)
    db.session.commit()
    return jsonify({"asset": asset.to_dict()}), 201


@assets_bp.put("/<int:asset_id>")
@require_roles(*HR_AND_ADMIN)
def update_asset(asset_id: int):
    asset = get_tenant_record(Asset, asset_id, "Asset")
    data = request.get_json(silent=True) or {}
    for field in ("name", "category", "brand", "model", "serial_number", "condition_status", "status", "branch_id", "notes"):
        if field in data:
            setattr(asset, field, data[field])
    if "purchase_date" in data:
        asset.purchase_date = parse_date(data["purchase_date"])
    if "purchase_cost" in data and data["purchase_cost"] is not None:
        asset.purchase_cost = Decimal(str(data["purchase_cost"]))
    db.session.commit()
    return jsonify({"asset": asset.to_dict()}), 200


@assets_bp.post("/<int:asset_id>/assign")
@require_roles(*HR_AND_ADMIN)
def assign_asset(asset_id: int):
    user = get_current_user()
    asset = get_tenant_record(Asset, asset_id, "Asset")
    if asset.status == "assigned":
        return jsonify({"error": "Asset is already assigned. Return it before reassigning."}), 400

    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id")
    if not emp_id:
        return jsonify({"error": "employee_id is required."}), 400
    emp = get_tenant_record(Employee, int(emp_id), "Employee")

    assign = AssetAssignment(
        company_id=user.company_id,
        asset_id=asset.id,
        employee_id=emp.id,
        assigned_by=user.id,
        expected_return_date=parse_date(data.get("expected_return_date")),
        notes=data.get("notes"),
        status="assigned",
    )
    asset.status = "assigned"
    db.session.add(assign)
    db.session.commit()
    return jsonify({"asset": asset.to_dict(), "assignment": assign.to_dict()}), 200


@assets_bp.post("/<int:asset_id>/return")
@require_roles(*HR_AND_ADMIN)
def return_asset(asset_id: int):
    asset = get_tenant_record(Asset, asset_id, "Asset")
    active = AssetAssignment.query.filter_by(company_id=asset.company_id, asset_id=asset.id, status="assigned").first()
    if not active:
        return jsonify({"error": "No active assignment found for this asset."}), 400

    data = request.get_json(silent=True) or {}
    active.status = "returned"
    active.returned_at = utcnow()
    active.return_condition = data.get("return_condition", "good")
    asset.condition_status = active.return_condition
    asset.status = "available"
    db.session.commit()
    return jsonify({"asset": asset.to_dict(), "assignment": active.to_dict()}), 200


@assets_bp.get("/<int:asset_id>/history")
@require_roles(*HR_AND_ADMIN)
def asset_history(asset_id: int):
    asset = get_tenant_record(Asset, asset_id, "Asset")
    history = AssetAssignment.query.filter_by(company_id=asset.company_id, asset_id=asset.id).order_by(
        AssetAssignment.assigned_at.desc()
    )
    return jsonify({"items": [h.to_dict() for h in history.all()]}), 200


# ==================== EXPENSES ====================


@expenses_bp.get("/categories")
@require_auth
def list_expense_categories():
    items = tenant_query(ExpenseCategory).filter_by(is_active=True).order_by(ExpenseCategory.name.asc()).all()
    return jsonify({"items": [c.to_dict() for c in items]}), 200


@expenses_bp.post("/categories")
@require_roles(*HR_AND_ADMIN, ROLE_PAYROLL_FINANCE)
def create_expense_category():
    company_id = get_current_company_id()
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    code = (data.get("code") or "").strip().upper()
    if not name or not code:
        return jsonify({"error": "Category name and code are required."}), 400
    if ExpenseCategory.query.filter_by(company_id=company_id, code=code).first():
        return jsonify({"error": "Expense category code already exists."}), 409

    cat = ExpenseCategory(
        company_id=company_id,
        name=name,
        code=code,
        max_limit=Decimal(str(data["max_limit"])) if data.get("max_limit") else None,
        requires_receipt=bool(data.get("requires_receipt", True)),
        description=data.get("description"),
    )
    db.session.add(cat)
    db.session.commit()
    return jsonify({"category": cat.to_dict()}), 201


@expenses_bp.get("")
@require_auth
def list_expenses():
    user = get_current_user()
    query = tenant_query(Expense)
    if not user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE):
        if not user.employee:
            return jsonify({"items": [], "pagination": {"page": 1, "per_page": 20, "total": 0, "pages": 0}}), 200
        query = query.filter_by(employee_id=user.employee.id)

    status = (request.args.get("status") or "").strip()
    if status:
        query = query.filter_by(status=status)
    query = query.order_by(Expense.expense_date.desc(), Expense.id.desc())
    return jsonify(paginate_query(query)), 200


@expenses_bp.post("")
@require_auth
def submit_expense():
    user = get_current_user()
    if not user.employee:
        return jsonify({"error": "Employee profile required to submit expense claims."}), 400

    if request.content_type and "multipart/form-data" in request.content_type:
        data = request.form
        receipt_file = request.files.get("receipt")
    else:
        data = request.get_json(silent=True) or {}
        receipt_file = None

    cat_id = data.get("category_id")
    title = (data.get("title") or "").strip()
    exp_date = parse_date(data.get("expense_date"))
    amount = data.get("amount")

    if not cat_id or not title or not exp_date or not amount or float(amount) <= 0:
        return jsonify({"error": "category_id, title, expense_date, and positive amount are required."}), 400

    cat = get_tenant_record(ExpenseCategory, int(cat_id), "Expense Category")
    if cat.max_limit and Decimal(str(amount)) > cat.max_limit:
        return jsonify({"error": f"Amount exceeds category limit of {float(cat.max_limit)}."}), 400

    receipt_name = None
    receipt_path = None
    if receipt_file and receipt_file.filename:
        try:
            receipt_name, receipt_path, _, _ = save_uploaded_file(receipt_file, user.company_id, "receipts")
        except ValueError as err:
            return jsonify({"error": str(err)}), 400

    exp = Expense(
        company_id=user.company_id,
        employee_id=user.employee.id,
        category_id=cat.id,
        title=title,
        expense_date=exp_date,
        amount=Decimal(str(amount)),
        currency=data.get("currency", "INR"),
        description=data.get("description"),
        receipt_file_name=receipt_name,
        receipt_file_path=receipt_path,
        status="pending",
    )
    db.session.add(exp)
    db.session.commit()
    return jsonify({"expense": exp.to_dict()}), 201


@expenses_bp.post("/<int:exp_id>/action")
@require_roles(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE)
def act_on_expense(exp_id: int):
    user = get_current_user()
    exp = get_tenant_record(Expense, exp_id, "Expense")
    data = request.get_json(silent=True) or {}
    action = data.get("action")  # approved, rejected, reimbursed
    if action not in ("approved", "rejected", "reimbursed"):
        return jsonify({"error": "Action must be 'approved', 'rejected', or 'reimbursed'."}), 400

    exp.status = action
    exp.reviewed_by = user.id
    exp.reviewed_at = utcnow()
    exp.reviewer_note = data.get("reviewer_note")
    if action == "reimbursed":
        exp.reimbursed_at = utcnow()

    if exp.employee and exp.employee.user_id:
        create_notification(
            user.company_id,
            exp.employee.user_id,
            f"Expense Claim {action.title()}",
            f"Your expense '{exp.title}' ({float(exp.amount)}) was {action}.",
            category="general",
            reference_type="expense",
            reference_id=exp.id,
        )

    db.session.commit()
    return jsonify({"expense": exp.to_dict()}), 200


# ==================== HR REQUESTS ====================


@hr_requests_bp.get("")
@require_auth
def list_hr_requests():
    user = get_current_user()
    query = tenant_query(HRRequest)
    if not user.has_any_role(*HR_AND_ADMIN):
        if not user.employee:
            return jsonify({"items": [], "pagination": {"page": 1, "per_page": 20, "total": 0, "pages": 0}}), 200
        query = query.filter_by(employee_id=user.employee.id)
    status = (request.args.get("status") or "").strip()
    if status:
        query = query.filter_by(status=status)
    query = query.order_by(HRRequest.created_at.desc())
    return jsonify(paginate_query(query)), 200


@hr_requests_bp.post("")
@require_auth
def create_hr_request():
    user = get_current_user()
    if not user.employee:
        return jsonify({"error": "Employee profile required to submit an HR request."}), 400
    data = request.get_json(silent=True) or {}
    subject = (data.get("subject") or "").strip()
    description = (data.get("description") or "").strip()
    if not subject or not description:
        return jsonify({"error": "Subject and description are required."}), 400

    req = HRRequest(
        company_id=user.company_id,
        employee_id=user.employee.id,
        category=data.get("category", "general"),
        subject=subject,
        description=description,
        priority=data.get("priority", "normal"),
        status="open",
    )
    db.session.add(req)
    db.session.commit()
    return jsonify({"hr_request": req.to_dict()}), 201


@hr_requests_bp.put("/<int:req_id>")
@require_roles(*HR_AND_ADMIN)
def update_hr_request(req_id: int):
    user = get_current_user()
    req = get_tenant_record(HRRequest, req_id, "HR Request")
    data = request.get_json(silent=True) or {}
    if "status" in data:
        req.status = data["status"]
        if req.status in ("resolved", "closed"):
            req.resolved_at = utcnow()
    if "resolution_note" in data:
        req.resolution_note = data["resolution_note"]
    req.assigned_to_user_id = user.id

    if req.employee and req.employee.user_id:
        create_notification(
            user.company_id,
            req.employee.user_id,
            f"HR Request {req.status.replace('_', ' ').title()}",
            f"Your HR request '{req.subject}' is now {req.status}.",
            category="hr_request",
            reference_type="hr_request",
            reference_id=req.id,
        )

    db.session.commit()
    return jsonify({"hr_request": req.to_dict()}), 200
