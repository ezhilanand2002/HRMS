import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function PerformancePage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("goals");
  const [cycles, setCycles] = useState([]);
  const [goals, setGoals] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalForm, setGoalForm] = useState({ employee_id: "", cycle_id: "", title: "", kpi_metric: "", target_value: "", weightage: 25 });
  const [reviewModal, setReviewModal] = useState(null);
  const [reviewForm, setReviewForm] = useState({ assessment: "", rating: 4, strengths: "", improvements: "" });

  const canManage = hasRole("company_admin", "hr_manager", "manager");

  const loadData = async () => {
    setLoading(true);
    try {
      const [cRes, gRes, rRes] = await Promise.all([
        api.get("/performance/cycles"),
        api.get("/performance/goals"),
        api.get("/performance/reviews"),
      ]);
      setCycles(cRes.data.items || []);
      setGoals(gRes.data.items || []);
      setReviews(rRes.data.items || []);
      if (canManage) {
        const eRes = await api.get("/employees?per_page=100");
        setEmployees(eRes.data.items || []);
      }
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const createGoal = async (e) => {
    e.preventDefault();
    try {
      await api.post("/performance/goals", {
        ...goalForm,
        employee_id: Number(goalForm.employee_id || user?.employee_id),
        cycle_id: goalForm.cycle_id ? Number(goalForm.cycle_id) : null,
      });
      showToast("Goal created.");
      setShowGoalModal(false);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const updateProgress = async (goal, nextPct) => {
    try {
      await api.put(`/performance/goals/${goal.id}`, { progress_percent: nextPct });
      showToast("Goal progress updated.");
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    try {
      const { mode, review } = reviewModal;
      if (mode === "self") {
        await api.post(`/performance/reviews/${review.id}/self-assess`, {
          self_assessment: reviewForm.assessment,
          self_rating: Number(reviewForm.rating),
        });
      } else {
        await api.post(`/performance/reviews/${review.id}/manager-review`, {
          manager_assessment: reviewForm.assessment,
          manager_rating: Number(reviewForm.rating),
          strengths: reviewForm.strengths,
          improvements: reviewForm.improvements,
          finalize: true,
        });
      }
      showToast("Performance review saved.");
      setReviewModal(null);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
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
            {r.progress_percent < 100 && (
              <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none text-brand" style={{ fontSize: "0.72rem" }} onClick={() => updateProgress(r, Math.min(100, r.progress_percent + 20))}>
                +20%
              </button>
            )}
          </div>
        </div>
      ),
    },
    { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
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
        <div className="btn-group btn-group-sm">
          {r.employee_id === user?.employee_id && r.status === "pending_self" && (
            <button
              type="button"
              className="btn btn-outline-primary"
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
              className="btn btn-outline-success"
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

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Growth & Reviews"
        title="Performance Management"
        subtitle="Track OKRs, KPI progress, self-assessments, and manager appraisal ratings."
        actions={
          <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowGoalModal(true)}>
            <Plus size={16} /> New Goal
          </button>
        }
      />

      <ul className="nav nav-pills gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "goals" ? "active" : ""}`} onClick={() => setTab("goals")}>Goals & KPIs</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "reviews" ? "active" : ""}`} onClick={() => setTab("reviews")}>Reviews</button></li>
      </ul>

      {tab === "goals" ? (
        <DataTable columns={goalColumns} data={goals} loading={loading} exportFilename="performance_goals.csv" />
      ) : (
        <DataTable columns={reviewColumns} data={reviews} loading={loading} exportFilename="performance_reviews.csv" />
      )}

      <ModalDialog show={showGoalModal} title="Create Employee Goal / KPI" size="md" onClose={() => setShowGoalModal(false)}>
        <form onSubmit={createGoal} className="d-flex flex-column gap-3">
          {canManage && (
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
            <div className="col-6"><label className="form-label small fw-semibold">KPI Metric</label><input className="form-control form-control-sm" value={goalForm.kpi_metric} onChange={(e) => setGoalForm({ ...goalForm, kpi_metric: e.target.value })} /></div>
            <div className="col-6"><label className="form-label small fw-semibold">Target Value</label><input className="form-control form-control-sm" value={goalForm.target_value} onChange={(e) => setGoalForm({ ...goalForm, target_value: e.target.value })} /></div>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Create Goal</button>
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
          <button type="submit" className="btn btn-primary btn-sm">Submit Review</button>
        </form>
      </ModalDialog>
    </div>
  );
}
