import React, { useCallback, useEffect, useState } from "react";
import { Edit3, Plus, Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function PerformancePage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("goals");
  const [cycles, setCycles] = useState([]);
  const [cyclesPagination, setCyclesPagination] = useState(null);
  const [goals, setGoals] = useState([]);
  const [goalsPagination, setGoalsPagination] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reviewsPagination, setReviewsPagination] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showGoalModal, setShowGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [goalForm, setGoalForm] = useState({ employee_id: "", cycle_id: "", title: "", kpi_metric: "", target_value: "", weightage: 25 });
  const [deleteGoalTarget, setDeleteGoalTarget] = useState(null);

  const [showCycleModal, setShowCycleModal] = useState(false);
  const [cycleForm, setCycleForm] = useState({ name: "", start_date: "", end_date: "", status: "active", description: "" });

  const [reviewModal, setReviewModal] = useState(null);
  const [reviewForm, setReviewForm] = useState({ assessment: "", rating: 4, strengths: "", improvements: "" });

  const canManage = hasRole("company_admin", "hr_manager", "manager");
  const isHRAdmin = hasRole("company_admin", "hr_manager");

  useEffect(() => {
    if (canManage) {
      api.get("/employees?per_page=100").then((r) => setEmployees(r.data.items || [])).catch(() => {});
    }
  }, [canManage]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qSearch = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : "";
      const [cRes, gRes, rRes] = await Promise.all([
        api.get(`/performance/cycles?page=${tab === "cycles" ? page : 1}&per_page=20`),
        api.get(`/performance/goals?page=${tab === "goals" ? page : 1}&per_page=20${qSearch}`),
        api.get(`/performance/reviews?page=${tab === "reviews" ? page : 1}&per_page=20${qSearch}`),
      ]);
      setCycles(cRes.data.items || []);
      setCyclesPagination(cRes.data.pagination || null);
      setGoals(gRes.data.items || []);
      setGoalsPagination(gRes.data.pagination || null);
      setReviews(rRes.data.items || []);
      setReviewsPagination(rRes.data.pagination || null);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [tab, page, search, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openGoalModal = (goal = null) => {
    setEditingGoal(goal);
    setGoalForm(
      goal
        ? {
            employee_id: String(goal.employee_id || ""),
            cycle_id: goal.cycle_id ? String(goal.cycle_id) : "",
            title: goal.title || "",
            kpi_metric: goal.kpi_metric || "",
            target_value: goal.target_value || "",
            weightage: goal.weightage ?? 25,
          }
        : { employee_id: "", cycle_id: "", title: "", kpi_metric: "", target_value: "", weightage: 25 }
    );
    setShowGoalModal(true);
  };

  const saveGoal = async (e) => {
    e.preventDefault();
    const title = (goalForm.title || "").trim();
    if (title.length < 2) {
      showToast("Goal title must be at least 2 non-space characters.", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title,
        kpi_metric: (goalForm.kpi_metric || "").trim(),
        target_value: (goalForm.target_value || "").trim(),
        weightage: Number(goalForm.weightage || 25),
        cycle_id: goalForm.cycle_id ? Number(goalForm.cycle_id) : null,
      };
      if (editingGoal) {
        await api.put(`/performance/goals/${editingGoal.id}`, payload);
        showToast("Goal updated.");
      } else {
        await api.post("/performance/goals", {
          ...payload,
          employee_id: Number(goalForm.employee_id || user?.employee_id),
        });
        showToast("Goal created.");
      }
      setShowGoalModal(false);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteGoal = async () => {
    if (!deleteGoalTarget) return;
    setBusy(true);
    try {
      await api.delete(`/performance/goals/${deleteGoalTarget.id}`);
      showToast("Goal deleted.");
      setDeleteGoalTarget(null);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const createCycle = async (e) => {
    e.preventDefault();
    const name = (cycleForm.name || "").trim();
    if (name.length < 2) {
      showToast("Cycle name cannot be blank or spaces only.", "error");
      return;
    }
    if (!cycleForm.start_date || !cycleForm.end_date || cycleForm.end_date < cycleForm.start_date) {
      showToast("End date must be on or after start date.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/performance/cycles", { ...cycleForm, name, description: cycleForm.description.trim() });
      showToast("Performance cycle created.");
      setShowCycleModal(false);
      setCycleForm({ name: "", start_date: "", end_date: "", status: "active", description: "" });
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const updateProgress = async (goal, nextPct) => {
    setBusy(true);
    try {
      await api.put(`/performance/goals/${goal.id}`, { progress_percent: nextPct });
      showToast("Goal progress updated.");
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    const assessment = (reviewForm.assessment || "").trim();
    if (assessment.length < 2) {
      showToast("Assessment commentary cannot be blank or spaces only.", "error");
      return;
    }
    setBusy(true);
    try {
      const { mode, review } = reviewModal;
      if (mode === "self") {
        await api.post(`/performance/reviews/${review.id}/self-assess`, {
          self_assessment: assessment,
          self_rating: Number(reviewForm.rating),
        });
      } else {
        await api.post(`/performance/reviews/${review.id}/manager-review`, {
          manager_assessment: assessment,
          manager_rating: Number(reviewForm.rating),
          strengths: (reviewForm.strengths || "").trim(),
          improvements: (reviewForm.improvements || "").trim(),
          finalize: true,
        });
      }
      showToast("Performance review saved.");
      setReviewModal(null);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const goalColumns = [
    { header: "Goal", accessor: "title", render: (r) => <div><div className="fw-semibold">{r.title}</div><div className="text-muted small">{r.kpi_metric || "KPI"} • Target: {r.target_value || "—"}</div></div> },
    { header: "Employee", accessor: "employee_name" },
    { header: "Weight", accessor: "weightage", render: (r) => `${r.weightage}%` },
    {
      header: "Progress",
      accessor: "progress_percent",
      render: (r) => (
        <div style={{ minWidth: 130 }}>
          <div className="progress" style={{ height: 8 }}>
            <div className="progress-bar bg-brand" style={{ width: `${r.progress_percent}%` }} />
          </div>
          <div className="d-flex justify-content-between align-items-center mt-1" style={{ fontSize: "0.72rem" }}>
            <span>{r.progress_percent}%</span>
            {r.progress_percent < 100 && (canManage || r.employee_id === user?.employee_id) && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none text-brand"
                style={{ fontSize: "0.72rem" }}
                disabled={busy}
                onClick={() => updateProgress(r, Math.min(100, r.progress_percent + 20))}
              >
                +20%
              </button>
            )}
          </div>
        </div>
      ),
    },
    { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
    {
      header: "Actions",
      align: "right",
      sortable: false,
      render: (r) =>
        canManage || r.employee_id === user?.employee_id ? (
          <div className="d-inline-flex gap-1">
            <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-2" disabled={busy} onClick={() => openGoalModal(r)} title="Edit Goal">
              <Edit3 size={14} />
            </button>
            <button type="button" className="btn btn-sm btn-outline-danger rounded-pill px-2" disabled={busy} onClick={() => setDeleteGoalTarget(r)} title="Delete Goal">
              <Trash2 size={14} />
            </button>
          </div>
        ) : (
          "—"
        ),
    },
  ];

  const reviewColumns = [
    { header: "Cycle", accessor: "cycle_name" },
    { header: "Employee", accessor: "employee_name" },
    { header: "Self Rating", accessor: "self_rating", render: (r) => r.self_rating ?? "—" },
    { header: "Manager Rating", accessor: "manager_rating", render: (r) => r.manager_rating ?? "—" },
    { header: "Final Rating", accessor: "final_rating", render: (r) => <span className="fw-bold text-brand">{r.final_rating ?? "—"}</span> },
    { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
    {
      header: "Actions",
      align: "right",
      sortable: false,
      render: (r) => (
        <div className="d-inline-flex gap-1">
          {r.employee_id === user?.employee_id && r.status === "pending_self" && (
            <button
              type="button"
              className="btn btn-sm btn-outline-primary rounded-pill px-2"
              disabled={busy}
              onClick={() => {
                setReviewForm({ assessment: "", rating: 4, strengths: "", improvements: "" });
                setReviewModal({ mode: "self", review: r });
              }}
            >
              Self Assess
            </button>
          )}
          {canManage && r.status !== "finalized" && (
            <button
              type="button"
              className="btn btn-sm btn-outline-success rounded-pill px-2"
              disabled={busy}
              onClick={() => {
                setReviewForm({ assessment: r.manager_assessment || "", rating: r.manager_rating || 4, strengths: r.strengths || "", improvements: r.improvements || "" });
                setReviewModal({ mode: "manager", review: r });
              }}
            >
              Evaluate
            </button>
          )}
        </div>
      ),
    },
  ];

  const cycleColumns = [
    { header: "Cycle Name", accessor: "name", render: (r) => <span className="fw-semibold">{r.name}</span> },
    { header: "Start Date", accessor: "start_date" },
    { header: "End Date", accessor: "end_date" },
    { header: "Description", accessor: "description", render: (r) => r.description || "—" },
    { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Growth & Reviews"
        title="Performance Management"
        subtitle="Track OKRs, KPI progress, self-assessments, and manager appraisal ratings."
        actions={
          <div className="d-flex gap-2 flex-wrap">
            {isHRAdmin && (
              <button type="button" className="btn btn-accent-purple btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowCycleModal(true)}>
                <Plus size={16} /> New Cycle
              </button>
            )}
            <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={() => openGoalModal(null)}>
              <Plus size={16} /> New Goal
            </button>
          </div>
        }
      />

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <ul className="nav nav-pills flex-wrap gap-2">
          <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "goals" ? "active" : ""}`} onClick={() => { setTab("goals"); setPage(1); }}>Goals & KPIs</button></li>
          <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "reviews" ? "active" : ""}`} onClick={() => { setTab("reviews"); setPage(1); }}>Reviews</button></li>
          <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "cycles" ? "active" : ""}`} onClick={() => { setTab("cycles"); setPage(1); }}>Review Cycles</button></li>
        </ul>
        {tab !== "cycles" && (
          <input
            type="search"
            className="form-control form-control-sm"
            style={{ maxWidth: 260 }}
            placeholder="Search employee or title..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        )}
      </div>

      {tab === "goals" && (
        <DataTable columns={goalColumns} data={goals} loading={loading} pagination={goalsPagination} onPageChange={setPage} exportFilename="performance_goals.csv" />
      )}
      {tab === "reviews" && (
        <DataTable columns={reviewColumns} data={reviews} loading={loading} pagination={reviewsPagination} onPageChange={setPage} exportFilename="performance_reviews.csv" />
      )}
      {tab === "cycles" && (
        <DataTable columns={cycleColumns} data={cycles} loading={loading} pagination={cyclesPagination} onPageChange={setPage} exportFilename="performance_cycles.csv" />
      )}

      <ModalDialog show={showGoalModal} title={editingGoal ? "Edit Employee Goal / KPI" : "Create Employee Goal / KPI"} size="md" onClose={() => setShowGoalModal(false)}>
        <form onSubmit={saveGoal} className="d-flex flex-column gap-3">
          {!editingGoal && canManage && (
            <div>
              <label className="form-label small fw-semibold">Employee</label>
              <select className="form-select form-select-sm" value={goalForm.employee_id} onChange={(e) => setGoalForm({ ...goalForm, employee_id: e.target.value })}>
                <option value="">Myself</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.employee_code})</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="form-label small fw-semibold">Review Cycle</label>
            <select className="form-select form-select-sm" value={goalForm.cycle_id} onChange={(e) => setGoalForm({ ...goalForm, cycle_id: e.target.value })}>
              <option value="">Select Cycle</option>
              {cycles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div><label className="form-label small fw-semibold">Goal Title *</label><input required className="form-control form-control-sm" value={goalForm.title} onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })} /></div>
          <div className="row g-2">
            <div className="col-5"><label className="form-label small fw-semibold">KPI Metric</label><input className="form-control form-control-sm" value={goalForm.kpi_metric} onChange={(e) => setGoalForm({ ...goalForm, kpi_metric: e.target.value })} /></div>
            <div className="col-4"><label className="form-label small fw-semibold">Target Value</label><input className="form-control form-control-sm" value={goalForm.target_value} onChange={(e) => setGoalForm({ ...goalForm, target_value: e.target.value })} /></div>
            <div className="col-3"><label className="form-label small fw-semibold">Weight %</label><input type="number" min="1" max="100" className="form-control form-control-sm" value={goalForm.weightage} onChange={(e) => setGoalForm({ ...goalForm, weightage: e.target.value })} /></div>
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowGoalModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Saving..." : editingGoal ? "Save Changes" : "Create Goal"}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog show={showCycleModal} title="Create Performance Review Cycle" size="md" onClose={() => setShowCycleModal(false)}>
        <form onSubmit={createCycle} className="d-flex flex-column gap-3">
          <div><label className="form-label small fw-semibold">Cycle Name *</label><input required className="form-control form-control-sm" value={cycleForm.name} onChange={(e) => setCycleForm({ ...cycleForm, name: e.target.value })} placeholder="e.g., Annual Appraisal 2026" /></div>
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Start Date *</label><input type="date" required className="form-control form-control-sm" value={cycleForm.start_date} onChange={(e) => setCycleForm({ ...cycleForm, start_date: e.target.value })} /></div>
            <div className="col-6"><label className="form-label small fw-semibold">End Date *</label><input type="date" required className="form-control form-control-sm" value={cycleForm.end_date} onChange={(e) => setCycleForm({ ...cycleForm, end_date: e.target.value })} /></div>
          </div>
          <div><label className="form-label small fw-semibold">Description</label><textarea rows={2} className="form-control form-control-sm" value={cycleForm.description} onChange={(e) => setCycleForm({ ...cycleForm, description: e.target.value })} /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowCycleModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Creating..." : "Create Cycle"}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog show={Boolean(reviewModal)} title={reviewModal?.mode === "self" ? "Submit Self-Assessment" : "Manager Evaluation"} size="md" onClose={() => setReviewModal(null)}>
        <form onSubmit={submitReview} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Rating (1 - 5) *</label>
            <input type="number" step="0.1" min="1" max="5" required className="form-control form-control-sm" value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: e.target.value })} />
          </div>
          <div>
            <label className="form-label small fw-semibold">Assessment *</label>
            <textarea required rows={3} className="form-control form-control-sm" value={reviewForm.assessment} onChange={(e) => setReviewForm({ ...reviewForm, assessment: e.target.value })} />
          </div>
          {reviewModal?.mode === "manager" && (
            <>
              <div><label className="form-label small fw-semibold">Strengths</label><input className="form-control form-control-sm" value={reviewForm.strengths} onChange={(e) => setReviewForm({ ...reviewForm, strengths: e.target.value })} /></div>
              <div><label className="form-label small fw-semibold">Areas of Improvement</label><input className="form-control form-control-sm" value={reviewForm.improvements} onChange={(e) => setReviewForm({ ...reviewForm, improvements: e.target.value })} /></div>
            </>
          )}
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setReviewModal(null)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Saving..." : "Submit Review"}</button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        show={Boolean(deleteGoalTarget)}
        title="Delete Goal"
        message={`Are you sure you want to delete "${deleteGoalTarget?.title}"?`}
        confirmText="Delete"
        loading={busy}
        onCancel={() => setDeleteGoalTarget(null)}
        onConfirm={confirmDeleteGoal}
      />
    </div>
  );
}
