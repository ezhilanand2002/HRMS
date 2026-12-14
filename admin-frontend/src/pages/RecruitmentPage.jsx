import React, { useEffect, useState } from "react";
import { Briefcase, MapPin, Plus } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function RecruitmentPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("jobs");
  const [jobs, setJobs] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showJobModal, setShowJobModal] = useState(false);
  const [jobForm, setJobForm] = useState({ title: "", department_id: "", openings_count: 1, salary_range: "", description: "" });
  const [showCandModal, setShowCandModal] = useState(false);
  const [candForm, setCandForm] = useState({ job_id: "", full_name: "", email: "", phone: "", experience_years: 2 });
  const [resumeFile, setResumeFile] = useState(null);

  const canManage = hasRole("company_admin", "hr_manager");

  const loadData = async () => {
    setLoading(true);
    try {
      const [jRes, cRes, iRes, dRes] = await Promise.all([
        api.get("/recruitment/jobs"),
        api.get("/recruitment/candidates"),
        api.get("/recruitment/interviews"),
        api.get("/departments"),
      ]);
      const jobItems = jRes.data.items || [];
      setJobs(jobItems);
      setCandidates(cRes.data.items || []);
      setInterviews(iRes.data.items || []);
      setDepartments(dRes.data.items || []);
      if (jobItems.length && !candForm.job_id) setCandForm((f) => ({ ...f, job_id: jobItems[0].id }));
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const createJob = async (e) => {
    e.preventDefault();
    try {
      await api.post("/recruitment/jobs", { ...jobForm, department_id: jobForm.department_id ? Number(jobForm.department_id) : null });
      showToast("Job opening posted.");
      setShowJobModal(false);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const createCandidate = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(candForm).forEach(([k, v]) => fd.append(k, v));
      if (resumeFile) fd.append("resume", resumeFile);
      await api.post("/recruitment/candidates", fd);
      showToast("Candidate added.");
      setShowCandModal(false);
      setResumeFile(null);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const moveStage = async (candId, stage) => {
    try {
      await api.put(`/recruitment/candidates/${candId}`, { stage });
      showToast(`Candidate moved to ${stage}.`);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Talent Acquisition"
        title="Featured Jobs & Recruitment"
        subtitle="Manage open requisitions, candidate pipelines, resumes, and interview scheduling."
        actions={
          canManage && (
            <div className="d-flex gap-2">
              <button type="button" className="btn btn-light btn-sm" onClick={() => setShowCandModal(true)}>+ Add Candidate</button>
              <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowJobModal(true)}>
                <Plus size={16} /> Job Post
              </button>
            </div>
          )
        }
      />

      <ul className="nav nav-pills gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "jobs" ? "active" : ""}`} onClick={() => setTab("jobs")}>Featured Jobs ({jobs.length})</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "candidates" ? "active" : ""}`} onClick={() => setTab("candidates")}>Candidates ({candidates.length})</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "interviews" ? "active" : ""}`} onClick={() => setTab("interviews")}>Interviews ({interviews.length})</button></li>
      </ul>

      {/* Template-matched "Featured Jobs" horizontal row cards */}
      {tab === "jobs" && (
        <div className="d-flex flex-column gap-3">
          {loading ? (
            <div className="hrms-card p-5 text-center text-muted">Loading job openings...</div>
          ) : jobs.length === 0 ? (
            <div className="hrms-card p-5 text-center text-muted">No job openings posted yet.</div>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="hrms-job-row">
                <div className="d-flex align-items-center gap-3">
                  <div className="hrms-icon-box bg-danger bg-opacity-10 text-brand">
                    <Briefcase size={20} />
                  </div>
                  <div>
                    <div className="d-flex align-items-center gap-2">
                      <span className="fw-bold">{j.title}</span>
                      <StatusBadge status={j.status} />
                    </div>
                    <div className="text-muted small d-flex flex-wrap align-items-center gap-3 mt-1">
                      <span>{j.department_name || "General"}</span>
                      <span className="d-inline-flex align-items-center gap-1"><MapPin size={13} /> {j.branch_name || "Remote / HQ"}</span>
                      <span>{j.openings_count} Opening(s)</span>
                      <span className="fw-semibold text-success">{j.salary_range || "Competitive"}</span>
                    </div>
                  </div>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <span className="small text-muted me-2">{j.candidate_count} Applicants</span>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => setTab("candidates")}>
                    View Applicants
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "candidates" && (
        <DataTable
          loading={loading}
          data={candidates}
          exportFilename="candidates.csv"
          columns={[
            { header: "Candidate", accessor: "full_name", render: (r) => <div><div className="fw-semibold">{r.full_name}</div><div className="text-muted small">{r.email}</div></div> },
            { header: "Job Role", accessor: "job_title" },
            { header: "Exp (yrs)", accessor: "experience_years" },
            { header: "Stage", accessor: "stage", render: (r) => <StatusBadge status={r.stage} /> },
            {
              header: "Update Stage",
              sortable: false,
              render: (r) => (
                <select className="form-select form-select-sm" style={{ width: 135 }} value={r.stage} onChange={(e) => moveStage(r.id, e.target.value)}>
                  {["applied", "screening", "interview", "offered", "hired", "rejected"].map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              ),
            },
          ]}
        />
      )}

      {tab === "interviews" && (
        <DataTable
          loading={loading}
          data={interviews}
          columns={[
            { header: "Candidate", accessor: "candidate_name" },
            { header: "Job", accessor: "job_title" },
            { header: "Round", accessor: "round_name" },
            { header: "Interviewer", accessor: "interviewer_name" },
            { header: "Scheduled", accessor: "scheduled_at", render: (r) => r.scheduled_at?.replace("T", " ").slice(0, 16) },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      )}

      <ModalDialog show={showJobModal} title="Post Job Opening" size="md" onClose={() => setShowJobModal(false)}>
        <form onSubmit={createJob} className="d-flex flex-column gap-3">
          <div><label className="form-label small fw-semibold">Job Title *</label><input required className="form-control form-control-sm" value={jobForm.title} onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })} /></div>
          <div className="row g-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Department</label>
              <select className="form-select form-select-sm" value={jobForm.department_id} onChange={(e) => setJobForm({ ...jobForm, department_id: e.target.value })}>
                <option value="">Any</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="col-6"><label className="form-label small fw-semibold">Openings</label><input type="number" min="1" className="form-control form-control-sm" value={jobForm.openings_count} onChange={(e) => setJobForm({ ...jobForm, openings_count: Number(e.target.value) })} /></div>
          </div>
          <div><label className="form-label small fw-semibold">Salary Range</label><input className="form-control form-control-sm" value={jobForm.salary_range} onChange={(e) => setJobForm({ ...jobForm, salary_range: e.target.value })} placeholder="e.g., ₹12L - ₹20L" /></div>
          <div><label className="form-label small fw-semibold">Description</label><textarea rows={3} className="form-control form-control-sm" value={jobForm.description} onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })} /></div>
          <button type="submit" className="btn btn-primary btn-sm">Publish Opening</button>
        </form>
      </ModalDialog>

      <ModalDialog show={showCandModal} title="Add Candidate" size="md" onClose={() => setShowCandModal(false)}>
        <form onSubmit={createCandidate} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Job Opening *</label>
            <select required className="form-select form-select-sm" value={candForm.job_id} onChange={(e) => setCandForm({ ...candForm, job_id: e.target.value })}>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
          </div>
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Full Name *</label><input required className="form-control form-control-sm" value={candForm.full_name} onChange={(e) => setCandForm({ ...candForm, full_name: e.target.value })} /></div>
            <div className="col-6"><label className="form-label small fw-semibold">Email *</label><input type="email" required className="form-control form-control-sm" value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} /></div>
          </div>
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Phone</label><input className="form-control form-control-sm" value={candForm.phone} onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })} /></div>
            <div className="col-6"><label className="form-label small fw-semibold">Experience (yrs)</label><input type="number" step="0.5" className="form-control form-control-sm" value={candForm.experience_years} onChange={(e) => setCandForm({ ...candForm, experience_years: e.target.value })} /></div>
          </div>
          <div><label className="form-label small fw-semibold">Resume (PDF/DOC)</label><input type="file" className="form-control form-control-sm" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} /></div>
          <button type="submit" className="btn btn-primary btn-sm">Add Candidate</button>
        </form>
      </ModalDialog>
    </div>
  );
}
