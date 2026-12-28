"""Operational modules: Notifications, Announcements, Recruitment, Onboarding/Offboarding, Assets, Expenses, HR Requests."""
from decimal import Decimal
from pathlib import Path
from flask import Blueprint, current_app, jsonify, request, send_file
from sqlalchemy.orm import joinedload
from app.extensions import db
from app.middleware.auth import (
    HR_AND_ADMIN,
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
from app.models.auth import Company, User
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
    clean_optional_str,
    clean_required_str,
    create_notification,
    empty_pagination,
    escape_like,
    paginate_query,
    parse_date,
    parse_datetime,
    record_audit_log,
    save_uploaded_file,
    validate_optional_phone,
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
    query = (
        tenant_query(Announcement)
        .filter_by(is_active=True)
        .order_by(Announcement.published_at.desc())
    )
    return jsonify(paginate_query(query, default_per_page=25)), 200


@notifications_bp.post("/announcements")
@require_roles(*HR_AND_ADMIN)
def create_announcement():
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    data = request.get_json(silent=True) or {}
    try:
        title = clean_required_str(data.get("title"), "Title", min_len=2, max_len=200)
        content = clean_required_str(data.get("content"), "Content", min_len=2, max_len=3000)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    priority = (data.get("priority") or "normal").strip().lower()
    if priority not in ("low", "normal", "high", "urgent"):
        priority = "normal"

    ann = Announcement(
        company_id=user.company_id,
        title=title,
        content=content,
        priority=priority,
        target_department_id=data.get("target_department_id") or None,
        published_by=user.id,
        expires_at=parse_datetime(data.get("expires_at"), company),
        is_active=True,
    )
    db.session.add(ann)
    db.session.flush()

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
    search = (request.args.get("search") or "").strip()
    query = (
        tenant_query(RecruitmentJob)
        .options(
            joinedload(RecruitmentJob.department),
            joinedload(RecruitmentJob.designation),
            joinedload(RecruitmentJob.branch),
        )
        .order_by(RecruitmentJob.created_at.desc())
    )
    if status:
        query = query.filter_by(status=status)
    if search:
        like = f"%{escape_like(search)}%"
        query = query.filter(
            db.or_(
                RecruitmentJob.title.ilike(like, escape="\\"),
                RecruitmentJob.salary_range.ilike(like, escape="\\"),
            )
        )
    return jsonify(paginate_query(query)), 200


@recruitment_bp.post("/jobs")
@require_roles(*HR_AND_ADMIN)
def create_job():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    try:
        title = clean_required_str(data.get("title"), "Job title", min_len=2, max_len=150)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    job = RecruitmentJob(
        company_id=user.company_id,
        title=title,
        department_id=data.get("department_id") or None,
        designation_id=data.get("designation_id") or None,
        branch_id=data.get("branch_id") or None,
        openings_count=max(1, int(data.get("openings_count", 1))),
        employment_type=(data.get("employment_type") or "full_time").strip(),
        experience_min=max(0, int(data.get("experience_min", 0))),
        experience_max=max(0, int(data.get("experience_max", 5))),
        salary_range=clean_optional_str(data.get("salary_range"), max_len=100),
        description=clean_optional_str(data.get("description"), max_len=5000),
        requirements=clean_optional_str(data.get("requirements"), max_len=5000),
        status=(data.get("status") or "open").strip(),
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
    if "title" in data:
        try:
            job.title = clean_required_str(data["title"], "Job title", min_len=2, max_len=150)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    for field in (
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
            val = clean_optional_str(data[field]) if isinstance(data[field], str) else data[field]
            setattr(job, field, val)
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
    query = tenant_query(Candidate).options(joinedload(Candidate.job)).order_by(Candidate.created_at.desc())
    if job_id:
        query = query.filter_by(job_id=job_id)
    if stage:
        query = query.filter_by(stage=stage)
    if search:
        like = f"%{escape_like(search)}%"
        query = query.filter(
            db.or_(
                Candidate.full_name.ilike(like, escape="\\"),
                Candidate.email.ilike(like, escape="\\"),
                Candidate.phone.ilike(like, escape="\\"),
            )
        )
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
    try:
        full_name = clean_required_str(data.get("full_name"), "Candidate full name", min_len=2, max_len=150)
        email = clean_required_str(data.get("email"), "Candidate email", min_len=3, max_len=150).lower()
        phone = validate_optional_phone(data.get("phone"), "Candidate phone")
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    if not job_id:
        return jsonify({"error": "job_id is required."}), 400

    get_tenant_record(RecruitmentJob, int(job_id), "Job Opening")

    # Prevent duplicate candidate application for the same job (#32)
    dup = Candidate.query.filter(
        Candidate.company_id == user.company_id,
        Candidate.job_id == int(job_id),
        db.func.lower(Candidate.email) == email,
    ).first()
    if dup:
        return jsonify({"error": "This candidate has already applied for the selected job opening."}), 409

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
        phone=phone,
        source=clean_optional_str(data.get("source")) or "Career Portal",
        current_company=clean_optional_str(data.get("current_company"), max_len=150),
        experience_years=Decimal(str(data.get("experience_years") or 0)),
        resume_file_name=resume_name,
        resume_file_path=resume_path,
        stage=(data.get("stage") or "applied").strip(),
        rating=int(data["rating"]) if data.get("rating") else None,
        notes=clean_optional_str(data.get("notes"), max_len=1000),
    )
    db.session.add(cand)
    db.session.commit()
    return jsonify({"candidate": cand.to_dict()}), 201


@recruitment_bp.put("/candidates/<int:cand_id>")
@require_roles(*HR_AND_ADMIN, "manager")
def update_candidate(cand_id: int):
    cand = get_tenant_record(Candidate, cand_id, "Candidate")
    data = request.get_json(silent=True) or {}
    if "phone" in data:
        try:
            cand.phone = validate_optional_phone(data["phone"], "Candidate phone")
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    for field in ("stage", "rating", "notes", "current_company"):
        if field in data:
            val = clean_optional_str(data[field]) if isinstance(data[field], str) else data[field]
            setattr(cand, field, val)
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
    job_id = request.args.get("job_id", type=int)
    query = (
        tenant_query(Interview)
        .options(joinedload(Interview.candidate), joinedload(Interview.interviewer))
        .order_by(Interview.scheduled_at.desc())
    )
    if cand_id:
        query = query.filter_by(candidate_id=cand_id)
    if job_id:
        query = query.filter_by(job_id=job_id)
    return jsonify(paginate_query(query)), 200


@recruitment_bp.post("/interviews")
@require_roles(*HR_AND_ADMIN)
def schedule_interview():
    user = get_current_user()
    company = db.session.get(Company, user.company_id)
    data = request.get_json(silent=True) or {}
    cand_id = data.get("candidate_id")
    sched_at = parse_datetime(data.get("scheduled_at"), company)
    if not cand_id or not sched_at:
        return jsonify({"error": "candidate_id and valid scheduled_at are required."}), 400

    cand = get_tenant_record(Candidate, int(cand_id), "Candidate")
    interview = Interview(
        company_id=user.company_id,
        candidate_id=cand.id,
        job_id=cand.job_id,
        interviewer_id=data.get("interviewer_id") or None,
        scheduled_at=sched_at,
        duration_minutes=int(data.get("duration_minutes", 45)),
        mode=(data.get("mode") or "video").strip(),
        location_or_link=clean_optional_str(data.get("location_or_link"), max_len=300),
        round_name=clean_optional_str(data.get("round_name"), max_len=100) or "Technical Round",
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
            val = clean_optional_str(data[field]) if isinstance(data[field], str) else data[field]
            setattr(interview, field, val)
    db.session.commit()
    return jsonify({"interview": interview.to_dict()}), 200


# ==================== ONBOARDING & OFFBOARDING ====================


@onboarding_bp.get("/checklists")
@require_auth
def list_onboarding_checklists():
    user = get_current_user()
    emp_id = request.args.get("employee_id", type=int)
    query = tenant_query(OnboardingChecklist).options(joinedload(OnboardingChecklist.employee))
    if not user.has_any_role(*HR_AND_ADMIN):
        if not user.employee:
            return jsonify(empty_pagination()), 200
        query = query.filter_by(employee_id=user.employee.id)
    elif emp_id:
        query = query.filter_by(employee_id=emp_id)
    query = query.order_by(OnboardingChecklist.due_date.asc(), OnboardingChecklist.id.asc())
    return jsonify(paginate_query(query, default_per_page=25)), 200


@onboarding_bp.post("/checklists")
@require_roles(*HR_AND_ADMIN)
def create_onboarding_task():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    emp_id = data.get("employee_id")
    try:
        title = clean_required_str(data.get("task_title"), "Task title", min_len=2, max_len=200)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    if not emp_id:
        return jsonify({"error": "employee_id is required."}), 400
    get_tenant_record(Employee, int(emp_id), "Employee")

    task = OnboardingChecklist(
        company_id=user.company_id,
        employee_id=int(emp_id),
        task_title=title,
        category=(data.get("category") or "documentation").strip(),
        description=clean_optional_str(data.get("description"), max_len=400),
        assigned_to_user_id=data.get("assigned_to_user_id") or None,
        due_date=parse_date(data.get("due_date")),
        status=(data.get("status") or "pending").strip(),
        notes=clean_optional_str(data.get("notes"), max_len=300),
    )
    db.session.add(task)
    db.session.commit()
    return jsonify({"task": task.to_dict()}), 201


@onboarding_bp.put("/checklists/<int:task_id>")
@require_auth
def update_onboarding_task(task_id: int):
    user = get_current_user()
    task = get_tenant_record(OnboardingChecklist, task_id, "Onboarding Task")
    is_hr = user.has_any_role(*HR_AND_ADMIN)
    if not is_hr and (not user.employee or user.employee.id != task.employee_id):
        return jsonify({"error": "Forbidden."}), 403

    data = request.get_json(silent=True) or {}
    if is_hr and "task_title" in data:
        try:
            task.task_title = clean_required_str(data["task_title"], "Task title", min_len=2, max_len=200)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    allowed = ("category", "description", "status", "notes") if is_hr else ("status", "notes")
    for field in allowed:
        if field in data:
            val = clean_optional_str(data[field]) if isinstance(data[field], str) else data[field]
            setattr(task, field, val)
    if data.get("status") == "completed" and not task.completed_at:
        task.completed_at = utcnow()
    db.session.commit()
    return jsonify({"task": task.to_dict()}), 200


@onboarding_bp.get("/offboarding")
@require_roles(*HR_AND_ADMIN)
def list_offboarding():
    query = tenant_query(OffboardingRecord).options(joinedload(OffboardingRecord.employee)).order_by(OffboardingRecord.created_at.desc())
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
    if OffboardingRecord.query.filter(OffboardingRecord.company_id == user.company_id, OffboardingRecord.employee_id == emp.id, OffboardingRecord.status != "cancelled").first():
        return jsonify({"error": "An offboarding record already exists for this employee."}), 409

    rec = OffboardingRecord(
        company_id=user.company_id,
        employee_id=emp.id,
        resignation_date=res_date,
        last_working_day=lwd,
        reason=clean_optional_str(data.get("reason"), max_len=400),
        exit_type=(data.get("exit_type") or "resignation").strip(),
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
            rec.employee.user.token_version = int(rec.employee.user.token_version or 1) + 1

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
        query = tenant_query(Asset).options(joinedload(Asset.branch)).order_by(Asset.created_at.desc())
        if status:
            query = query.filter_by(status=status)
        if category:
            query = query.filter_by(category=category)
        if search:
            like = f"%{escape_like(search)}%"
            query = query.filter(db.or_(Asset.name.ilike(like, escape="\\"), Asset.asset_tag.ilike(like, escape="\\")))
        return jsonify(paginate_query(query)), 200

    if not user.employee:
        return jsonify(empty_pagination()), 200
    assignments = AssetAssignment.query.filter_by(
        company_id=user.company_id, employee_id=user.employee.id, status="assigned"
    ).all()
    items = [a.asset.to_dict() for a in assignments if a.asset]
    return jsonify(
        {
            "items": items,
            "pagination": {
                "page": 1,
                "per_page": len(items) or 20,
                "total": len(items),
                "pages": 1 if items else 0,
                "has_next": False,
                "has_prev": False,
            },
        }
    ), 200


@assets_bp.post("")
@require_roles(*HR_AND_ADMIN)
def create_asset():
    company_id = get_current_company_id()
    data = request.get_json(silent=True) or {}
    try:
        tag = clean_required_str(data.get("asset_tag"), "Asset tag", min_len=2, max_len=60).upper()
        name = clean_required_str(data.get("name"), "Asset name", min_len=2, max_len=150)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    if Asset.query.filter_by(company_id=company_id, asset_tag=tag).first():
        return jsonify({"error": f"Asset tag '{tag}' already exists."}), 409

    asset = Asset(
        company_id=company_id,
        asset_tag=tag,
        name=name,
        category=(data.get("category") or "laptop").strip(),
        brand=clean_optional_str(data.get("brand"), max_len=80),
        model=clean_optional_str(data.get("model"), max_len=100),
        serial_number=clean_optional_str(data.get("serial_number"), max_len=100),
        purchase_date=parse_date(data.get("purchase_date")),
        purchase_cost=Decimal(str(data["purchase_cost"])) if data.get("purchase_cost") else None,
        condition_status=(data.get("condition_status") or "good").strip(),
        status="available",
        branch_id=data.get("branch_id") or None,
        notes=clean_optional_str(data.get("notes"), max_len=300),
    )
    db.session.add(asset)
    db.session.commit()
    return jsonify({"asset": asset.to_dict()}), 201


@assets_bp.put("/<int:asset_id>")
@require_roles(*HR_AND_ADMIN)
def update_asset(asset_id: int):
    asset = get_tenant_record(Asset, asset_id, "Asset")
    data = request.get_json(silent=True) or {}
    if "name" in data:
        try:
            asset.name = clean_required_str(data["name"], "Asset name", min_len=2, max_len=150)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
    for field in ("category", "brand", "model", "serial_number", "condition_status", "status", "branch_id", "notes"):
        if field in data:
            val = clean_optional_str(data[field]) if isinstance(data[field], str) else data[field]
            setattr(asset, field, val)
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
        notes=clean_optional_str(data.get("notes"), max_len=300),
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
    active.return_condition = (data.get("return_condition") or "good").strip()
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
    return jsonify(paginate_query(history)), 200


# ==================== EXPENSES ====================


@expenses_bp.get("/categories")
@require_auth
def list_expense_categories():
    query = tenant_query(ExpenseCategory).filter_by(is_active=True).order_by(ExpenseCategory.name.asc())
    return jsonify(paginate_query(query, default_per_page=50)), 200


@expenses_bp.post("/categories")
@require_roles(*HR_AND_ADMIN, ROLE_PAYROLL_FINANCE)
def create_expense_category():
    company_id = get_current_company_id()
    data = request.get_json(silent=True) or {}
    try:
        name = clean_required_str(data.get("name"), "Category name", min_len=2, max_len=120)
        code = clean_required_str(data.get("code"), "Category code", min_len=1, max_len=30).upper()
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    if ExpenseCategory.query.filter_by(company_id=company_id, code=code).first():
        return jsonify({"error": "Expense category code already exists."}), 409

    cat = ExpenseCategory(
        company_id=company_id,
        name=name,
        code=code,
        max_limit=Decimal(str(data["max_limit"])) if data.get("max_limit") else None,
        requires_receipt=bool(data.get("requires_receipt", True)),
        description=clean_optional_str(data.get("description"), max_len=300),
    )
    db.session.add(cat)
    db.session.commit()
    return jsonify({"category": cat.to_dict()}), 201


@expenses_bp.get("")
@require_auth
def list_expenses():
    user = get_current_user()
    query = (
        tenant_query(Expense)
        .options(joinedload(Expense.employee), joinedload(Expense.category))
        .join(Employee, Expense.employee_id == Employee.id)
    )
    if not user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE):
        if not user.employee:
            return jsonify(empty_pagination()), 200
        query = query.filter(Expense.employee_id == user.employee.id)

    status = (request.args.get("status") or "").strip()
    search = (request.args.get("search") or "").strip()
    if status:
        query = query.filter(Expense.status == status)
    if search:
        like = f"%{escape_like(search)}%"
        full_name_expr = db.func.concat(Employee.first_name, " ", Employee.last_name)
        query = query.filter(
            db.or_(
                Expense.title.ilike(like, escape="\\"),
                Employee.first_name.ilike(like, escape="\\"),
                Employee.last_name.ilike(like, escape="\\"),
                full_name_expr.ilike(like, escape="\\"),
            )
        )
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
    try:
        title = clean_required_str(data.get("title"), "Expense title", min_len=2, max_len=200)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400
    exp_date = parse_date(data.get("expense_date"))
    amount = data.get("amount")

    if not cat_id or not exp_date or not amount or float(amount) <= 0:
        return jsonify({"error": "category_id, title, expense_date, and positive amount are required."}), 400

    cat = get_tenant_record(ExpenseCategory, int(cat_id), "Expense Category")
    amt_dec = Decimal(str(amount))
    if cat.max_limit and amt_dec > cat.max_limit:
        return jsonify({"error": f"Amount exceeds category limit of {float(cat.max_limit)}."}), 400

    # Prevent duplicate pending claim on rapid double submit (#32)
    dup = Expense.query.filter_by(
        company_id=user.company_id,
        employee_id=user.employee.id,
        title=title,
        expense_date=exp_date,
        amount=amt_dec,
        status="pending",
    ).first()
    if dup:
        return jsonify({"error": "An identical pending expense claim already exists."}), 409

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
        amount=amt_dec,
        currency=(data.get("currency") or "INR").strip(),
        description=clean_optional_str(data.get("description"), max_len=1000),
        receipt_file_name=receipt_name,
        receipt_file_path=receipt_path,
        status="pending",
    )
    db.session.add(exp)
    db.session.commit()
    return jsonify({"expense": exp.to_dict()}), 201


@expenses_bp.get("/<int:exp_id>/receipt")
@require_auth
def download_expense_receipt(exp_id: int):
    user = get_current_user()
    exp = get_tenant_record(Expense, exp_id, "Expense")
    if not (user.has_any_role(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE) or (user.employee and user.employee.id == exp.employee_id)):
        return jsonify({"error": "Forbidden: receipt access denied."}), 403
    if not exp.receipt_file_path:
        return jsonify({"error": "No receipt uploaded for this expense."}), 404
    upload_root = Path(current_app.config["UPLOAD_FOLDER"]).resolve()
    full_path = (upload_root / exp.receipt_file_path).resolve()
    if upload_root not in full_path.parents or not full_path.exists():
        return jsonify({"error": "Receipt file not found on server."}), 404
    return send_file(str(full_path), as_attachment=True, download_name=exp.receipt_file_name)


@expenses_bp.post("/<int:exp_id>/action")
@require_roles(ROLE_COMPANY_ADMIN, ROLE_HR_MANAGER, ROLE_PAYROLL_FINANCE)
def act_on_expense(exp_id: int):
    user = get_current_user()
    exp = get_tenant_record(Expense, exp_id, "Expense")
    data = request.get_json(silent=True) or {}
    action = (data.get("action") or "").strip()
    if action not in ("approved", "rejected", "reimbursed"):
        return jsonify({"error": "Action must be 'approved', 'rejected', or 'reimbursed'."}), 400

    exp.status = action
    exp.reviewed_by = user.id
    exp.reviewed_at = utcnow()
    exp.reviewer_note = clean_optional_str(data.get("reviewer_note"), max_len=300)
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
    query = tenant_query(HRRequest).options(joinedload(HRRequest.employee))
    if not user.has_any_role(*HR_AND_ADMIN):
        if not user.employee:
            return jsonify(empty_pagination()), 200
        query = query.filter_by(employee_id=user.employee.id)
    status = (request.args.get("status") or "").strip()
    search = (request.args.get("search") or "").strip()
    if status:
        query = query.filter_by(status=status)
    if search:
        like = f"%{escape_like(search)}%"
        query = query.filter(
            db.or_(
                HRRequest.subject.ilike(like, escape="\\"),
                HRRequest.description.ilike(like, escape="\\"),
            )
        )
    query = query.order_by(HRRequest.created_at.desc())
    return jsonify(paginate_query(query)), 200


@hr_requests_bp.post("")
@require_auth
def create_hr_request():
    user = get_current_user()
    if not user.employee:
        return jsonify({"error": "Employee profile required to submit an HR request."}), 400
    data = request.get_json(silent=True) or {}
    try:
        subject = clean_required_str(data.get("subject"), "Subject", min_len=2, max_len=200)
        description = clean_required_str(data.get("description"), "Description", min_len=2, max_len=5000)
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    # Prevent rapid duplicate identical open request (#32)
    dup = HRRequest.query.filter_by(
        company_id=user.company_id,
        employee_id=user.employee.id,
        subject=subject,
        status="open",
    ).first()
    if dup and dup.description == description:
        return jsonify({"error": "An identical open HR request already exists."}), 409

    req = HRRequest(
        company_id=user.company_id,
        employee_id=user.employee.id,
        category=(data.get("category") or "general").strip(),
        subject=subject,
        description=description,
        priority=(data.get("priority") or "normal").strip(),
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
        new_status = (data["status"] or "").strip()
        if new_status not in ("open", "in_progress", "resolved", "closed"):
            return jsonify({"error": "Status must be open, in_progress, resolved, or closed."}), 400
        req.status = new_status
        if req.status in ("resolved", "closed"):
            req.resolved_at = utcnow()
    if "resolution_note" in data:
        req.resolution_note = clean_optional_str(data["resolution_note"], max_len=2000)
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
