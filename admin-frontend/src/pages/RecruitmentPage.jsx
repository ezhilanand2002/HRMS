import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Briefcase, CalendarPlus, Download, Edit2, MapPin, Plus, X } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

const PHONE_PATTERN = /^\d{10}$/;

export default function RecruitmentPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState("jobs");
  const [jobs, setJobs] = useState([]);
  const [jobsPagination, setJobsPagination] = useState(null);
  const [jobsPage, setJobsPage] = useState(1);

  const [candidates, setCandidates] = useState([]);
  const [candPagination, setCandPagination] = useState(null);
  const [candPage, setCandPage] = useState(1);
  const [selectedJobId, setSelectedJobId] = useState(searchParams.get("job_id") || "");
  const [candSearch, setCandSearch] = useState("");

  const [interviews, setInterviews] = useState([]);
  const [intPagination, setIntPagination] = useState(null);
  const [intPage, setIntPage] = useState(1);

  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showJobModal, setShowJobModal] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [jobForm, setJobForm] = useState({ title: "", department_id: "", openings_count: 1, salary_range: "", description: "", status: "open" });

  const [showCandModal, setShowCandModal] = useState(false);
  const [candForm, setCandForm] = useState({ job_id: "", full_name: "", email: "", phone: "", experience_years: 2 });
  const [resumeFile, setResumeFile] = useState(null);

  const [showInterviewModal, setShowInterviewModal] = useState(false);
  const [intForm, setIntForm] = useState({ candidate_id: "", round_name: "Technical Round", scheduled_at: "", mode: "video", location_or_link: "" });

  const canManage = hasRole("company_admin", "hr_manager");

  useEffect(() => {
    const action = searchParams.get("action");
    const jid = searchParams.get("job_id");
    if (action === "post-job" && canManage) {
      setEditingJob(null);
      setJobForm({ title: "", department_id: "", openings_count: 1, salary_range: "", description: "", status: "open" });
      setShowJobModal(true);
      setSearchParams({}, { replace: true });
    }
    if (jid) {
      setSelectedJobId(jid);
      setTab("candidates");
      setCandPage(1);
    }
  }, [searchParams, canManage, setSearchParams]);

  useEffect(() => {
    api.get("/departments?per_page=100").then((dRes) => setDepartments(dRes.data.items || [])).catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const cParams = new URLSearchParams({ page: candPage, per_page: 20 });
      if (selectedJobId) cParams.append("job_id", selectedJobId);
      if (candSearch.trim()) cParams.append("search", candSearch.trim());

      const iParams = new URLSearchParams({ page: intPage, per_page: 20 });
      if (selectedJobId) iParams.append("job_id", selectedJobId);

      const [jRes, cRes, iRes] = await Promise.all([
        api.get(`/recruitment/jobs?page=${jobsPage}&per_page=20`),
        api.get(`/recruitment/candidates?${cParams.toString()}`),
        api.get(`/recruitment/interviews?${iParams.toString()}`),
      ]);
      const jobItems = jRes.data.items || [];
      setJobs(jobItems);
      setJobsPagination(jRes.data.pagination);
      setCandidates(cRes.data.items || []);
      setCandPagination(cRes.data.pagination);
      setInterviews(iRes.data.items || []);
      setIntPagination(iRes.data.pagination);
      if (jobItems.length && !candForm.job_id) setCandForm((f) => ({ ...f, job_id: jobItems[0].id }));
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [jobsPage, candPage, intPage, selectedJobId, candSearch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openJobCreate = () => {
    setEditingJob(null);
    setJobForm({ title: "", department_id: "", openings_count: 1, salary_range: "", description: "", status: "open" });
    setShowJobModal(true);
  };

  const openJobEdit = (j) => {
    setEditingJob(j);
    setJobForm({
      title: j.title || "",
      department_id: j.department_id || "",
      openings_count: j.openings_count || 1,
      salary_range: j.salary_range || "",
      description: j.description || "",
      status: j.status || "open",
    });
    setShowJobModal(true);
  };

  const saveJob = async (e) => {
    e.preventDefault();
    const title = jobForm.title.trim();
    if (title.length < 2) {
      showToast("Job title must be at least 2 non-space characters.", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...jobForm,
        title,
        salary_range: jobForm.salary_range.trim(),
        description: jobForm.description.trim(),
        department_id: jobForm.department_id ? Number(jobForm.department_id) : null,
      };
      if (editingJob) {
        await api.put(`/recruitment/jobs/${editingJob.id}`, payload);
        showToast("Job opening updated.");
      } else {
        await api.post("/recruitment/jobs", payload);
        showToast("Job opening posted.");
      }
      setShowJobModal(false);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const createCandidate = async (e) => {
    e.preventDefault();
    const full_name = candForm.full_name.trim();
    const email = candForm.email.trim();
    const phone = candForm.phone.trim();
    if (full_name.length < 2 || !email) {
      showToast("Candidate name and email cannot be blank or spaces only.", "error");
      return;
    }
    if (phone && !PHONE_PATTERN.test(phone)) {
      showToast("Candidate phone must be exactly 10 digits (0-9 only).", "error");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("job_id", candForm.job_id);
      fd.append("full_name", full_name);
      fd.append("email", email);
      if (phone) fd.append("phone", phone);
      fd.append("experience_years", candForm.experience_years);
      if (resumeFile) fd.append("resume", resumeFile);
      await api.post("/recruitment/candidates", fd);
      showToast("Candidate added.");
      setShowCandModal(false);
      setResumeFile(null);
      setCandForm((f) => ({ ...f, full_name: "", email: "", phone: "", experience_years: 2 }));
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const moveStage = async (candId, stage) => {
    setBusy(true);
    try {
      await api.put(`/recruitment/candidates/${candId}`, { stage });
      showToast(`Candidate moved to ${stage}.`);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const downloadResume = async (cand) => {
    try {
      const res = await api.get(`/recruitment/candidates/${cand.id}/resume`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = cand.resume_file_name || "resume.pdf";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const scheduleInterview = async (e) => {
    e.preventDefault();
    if (!intForm.candidate_id || !intForm.scheduled_at) {
      showToast("Candidate and interview date/time are required.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/recruitment/interviews", {
        ...intForm,
        candidate_id: Number(intForm.candidate_id),
        round_name: intForm.round_name.trim() || "Technical Round",
        location_or_link: intForm.location_or_link.trim(),
      });
      showToast("Interview scheduled.");
      setShowInterviewModal(false);
      setIntForm({ candidate_id: "", round_name: "Technical Round", scheduled_at: "", mode: "video", location_or_link: "" });
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const selectedJob = jobs.find((j) => String(j.id) === String(selectedJobId));

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Talent Acquisition"
        title="Featured Jobs & Recruitment"
        subtitle="Manage open requisitions, candidate pipelines, resumes, and interview scheduling."
        actions={
          canManage && (
            <div className="d-flex flex-wrap gap-2">
              <button type="button" className="btn btn-accent-purple btn-sm px-3" onClick={() => setShowCandModal(true)}>+ Add Candidate</button>
              <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={openJobCreate}>
                <Plus size={16} /> Job Post
              </button>
            </div>
          )
        }
      />

      <div className="row g-3">
        <div className="col-sm-4">
          <div className="hrms-kpi-card hrms-pastel-lilac h-100" role="button" tabIndex={0} onClick={() => setTab("jobs")} onKeyDown={(e) => e.key === "Enter" && setTab("jobs")}>
            <div className="text-muted small fw-semibold">Featured Jobs</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{jobsPagination?.total ?? jobs.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>Open &amp; tracked requisitions</div>
          </div>
        </div>
        <div className="col-sm-4">
          <div className="hrms-kpi-card hrms-pastel-sky h-100" role="button" tabIndex={0} onClick={() => setTab("candidates")} onKeyDown={(e) => e.key === "Enter" && setTab("candidates")}>
            <div className="text-muted small fw-semibold">Candidates</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{candPagination?.total ?? candidates.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>{selectedJob ? `Filtered: ${selectedJob.title}` : "Across all openings"}</div>
          </div>
        </div>
        <div className="col-sm-4">
          <div className="hrms-kpi-card hrms-pastel-mint h-100" role="button" tabIndex={0} onClick={() => setTab("interviews")} onKeyDown={(e) => e.key === "Enter" && setTab("interviews")}>
            <div className="text-muted small fw-semibold">Interviews</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{intPagination?.total ?? interviews.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>Scheduled pipeline rounds</div>
          </div>
        </div>
      </div>

      <ul className="nav nav-pills flex-wrap gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "jobs" ? "active" : ""}`} onClick={() => setTab("jobs")}>Featured Jobs ({jobsPagination?.total ?? jobs.length})</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "candidates" ? "active" : ""}`} onClick={() => setTab("candidates")}>Candidates ({candPagination?.total ?? candidates.length})</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "interviews" ? "active" : ""}`} onClick={() => setTab("interviews")}>Interviews ({intPagination?.total ?? interviews.length})</button></li>
      </ul>

      {tab === "jobs" && (
        <div className="d-flex flex-column gap-3">
          {loading ? (
            <div className="hrms-card p-5 text-center text-muted">
              <div className="spinner-border spinner-border-sm text-primary me-2" /> Loading job openings...
            </div>
          ) : jobs.length === 0 ? (
            <div className="hrms-card p-5 text-center text-muted">No job openings posted yet.</div>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="hrms-job-row">
                <div className="d-flex align-items-center gap-3">
                  <div className="hrms-icon-box hrms-pastel-lilac text-brand">
                    <Briefcase size={20} />
                  </div>
                  <div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <span className="fw-bold hrms-heading">{j.title}</span>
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
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <span className="badge hrms-badge-lilac rounded-pill px-3 py-1">{j.candidate_count} Applicants</span>
                  {canManage && (
                    <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-2" onClick={() => openJobEdit(j)} title="Edit job opening">
                      <Edit2 size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-primary px-3"
                    onClick={() => {
                      setSelectedJobId(String(j.id));
                      setCandPage(1);
                      setTab("candidates");
                    }}
                  >
                    View Applicants
                  </button>
                </div>
              </div>
            ))
          )}
          {jobsPagination && jobsPagination.pages > 1 && (
            <div className="hrms-card p-3 d-flex justify-content-between align-items-center small">
              <span className="text-muted">Page {jobsPagination.page} of {jobsPagination.pages}</span>
              <div className="d-inline-flex gap-2">
                <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-3" disabled={!jobsPagination.has_prev} onClick={() => setJobsPage((p) => p - 1)}>Previous</button>
                <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-3" disabled={!jobsPagination.has_next} onClick={() => setJobsPage((p) => p + 1)}>Next</button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "candidates" && (
        <DataTable
          loading={loading}
          data={candidates}
          searchValue={candSearch}
          onSearchChange={(val) => {
            setCandSearch(val);
            setCandPage(1);
          }}
          searchPlaceholder="Search applicant name, email, or phone..."
          pagination={candPagination}
          onPageChange={setCandPage}
          emptyMessage={selectedJob ? `No applicants found for ${selectedJob.title}.` : "No candidates found."}
          toolbarExtras={
            <div className="d-flex flex-wrap align-items-center gap-2">
              <select
                className="form-select form-select-sm"
                style={{ width: 210, maxWidth: "100%" }}
                value={selectedJobId}
                onChange={(e) => {
                  setSelectedJobId(e.target.value);
                  setCandPage(1);
                }}
                aria-label="Filter applicants by job opening"
              >
                <option value="">All Job Openings</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>{j.title}</option>
                ))}
              </select>
              {selectedJobId && (
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1 rounded-pill"
                  onClick={() => {
                    setSelectedJobId("");
                    setCandPage(1);
                  }}
                >
                  <X size={13} /> Clear Filter
                </button>
              )}
            </div>
          }
          exportFilename="candidates.csv"
          columns={[
            {
              header: "Candidate",
              accessor: "full_name",
              render: (r) => (
                <div>
                  <div className="fw-semibold">{r.full_name}</div>
                  <div className="text-muted small">{r.email}{r.phone ? ` • ${r.phone}` : ""}</div>
                </div>
              ),
            },
            { header: "Job Role", accessor: "job_title" },
            { header: "Exp (yrs)", accessor: "experience_years" },
            { header: "Stage", accessor: "stage", render: (r) => <StatusBadge status={r.stage} /> },
            {
              header: "Update Stage",
              sortable: false,
              render: (r) => (
                <select className="form-select form-select-sm" style={{ width: 135 }} disabled={busy} value={r.stage} onChange={(e) => moveStage(r.id, e.target.value)}>
                  {["applied", "screening", "interview", "offered", "hired", "rejected"].map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              ),
            },
            {
              header: "Actions",
              align: "right",
              sortable: false,
              render: (r) => (
                <div className="d-inline-flex gap-1">
                  {r.resume_file_name && (
                    <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-2" title="Download Resume" onClick={() => downloadResume(r)}>
                      <Download size={14} />
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary rounded-pill px-2"
                      title="Schedule Interview"
                      onClick={() => {
                        setIntForm((f) => ({ ...f, candidate_id: r.id }));
                        setShowInterviewModal(true);
                      }}
                    >
                      <CalendarPlus size={14} />
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === "interviews" && (
        <DataTable
          loading={loading}
          data={interviews}
          pagination={intPagination}
          onPageChange={setIntPage}
          exportFilename="interviews.csv"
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

      <ModalDialog show={showJobModal} title={editingJob ? `Edit Job — ${editingJob.title}` : "Post Job Opening"} size="md" onClose={() => setShowJobModal(false)}>
        <form onSubmit={saveJob} className="d-flex flex-column gap-3">
          <div><label className="form-label small fw-semibold">Job Title *</label><input required className="form-control form-control-sm" value={jobForm.title} onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })} /></div>
          <div className="row g-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Department</label>
              <select className="form-select form-select-sm" value={jobForm.department_id} onChange={(e) => setJobForm({ ...jobForm, department_id: e.target.value })}>
                <option value="">Any</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="col-3"><label className="form-label small fw-semibold">Openings</label><input type="number" min="1" className="form-control form-control-sm" value={jobForm.openings_count} onChange={(e) => setJobForm({ ...jobForm, openings_count: Number(e.target.value) })} /></div>
            <div className="col-3">
              <label className="form-label small fw-semibold">Status</label>
              <select className="form-select form-select-sm" value={jobForm.status} onChange={(e) => setJobForm({ ...jobForm, status: e.target.value })}>
                <option value="open">Open</option>
                <option value="on_hold">On Hold</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
          <div><label className="form-label small fw-semibold">Salary Range</label><input className="form-control form-control-sm" value={jobForm.salary_range} onChange={(e) => setJobForm({ ...jobForm, salary_range: e.target.value })} placeholder="e.g., ₹12L - ₹20L" /></div>
          <div><label className="form-label small fw-semibold">Description</label><textarea rows={3} className="form-control form-control-sm" value={jobForm.description} onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })} /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowJobModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Saving..." : editingJob ? "Save Job Changes" : "Publish Opening"}</button>
          </div>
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
            <div className="col-6"><label className="form-label small fw-semibold">Phone (10 digits)</label><input type="tel" maxLength={10} placeholder="9845022199" className="form-control form-control-sm" value={candForm.phone} onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })} /></div>
            <div className="col-6"><label className="form-label small fw-semibold">Experience (yrs)</label><input type="number" step="0.5" className="form-control form-control-sm" value={candForm.experience_years} onChange={(e) => setCandForm({ ...candForm, experience_years: e.target.value })} /></div>
          </div>
          <div><label className="form-label small fw-semibold">Resume (PDF/DOC)</label><input type="file" className="form-control form-control-sm" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowCandModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Saving..." : "Add Candidate"}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog show={showInterviewModal} title="Schedule Interview" size="md" onClose={() => setShowInterviewModal(false)}>
        <form onSubmit={scheduleInterview} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Candidate *</label>
            <select required className="form-select form-select-sm" value={intForm.candidate_id} onChange={(e) => setIntForm({ ...intForm, candidate_id: e.target.value })}>
              <option value="">Select Candidate</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.job_title})</option>)}
            </select>
          </div>
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Round</label><input className="form-control form-control-sm" value={intForm.round_name} onChange={(e) => setIntForm({ ...intForm, round_name: e.target.value })} /></div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Mode</label>
              <select className="form-select form-select-sm" value={intForm.mode} onChange={(e) => setIntForm({ ...intForm, mode: e.target.value })}>
                <option value="video">Video Call</option>
                <option value="in_person">In Person</option>
                <option value="phone">Phone</option>
              </select>
            </div>
          </div>
          <div><label className="form-label small fw-semibold">Date &amp; Time *</label><input type="datetime-local" required className="form-control form-control-sm" value={intForm.scheduled_at} onChange={(e) => setIntForm({ ...intForm, scheduled_at: e.target.value })} /></div>
          <div><label className="form-label small fw-semibold">Meeting Link / Location</label><input className="form-control form-control-sm" value={intForm.location_or_link} onChange={(e) => setIntForm({ ...intForm, location_or_link: e.target.value })} placeholder="https://meet.qorolabs.com/..." /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowInterviewModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Scheduling..." : "Schedule Interview"}</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
