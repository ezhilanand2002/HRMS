import React, { useCallback, useEffect, useState } from "react";
import { Eye, Megaphone, Plus, Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function HRRequestsPage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showReqModal, setShowReqModal] = useState(false);
  const [reqForm, setReqForm] = useState({ category: "general", subject: "", description: "", priority: "normal" });
  const [showAnnModal, setShowAnnModal] = useState(false);
  const [annForm, setAnnForm] = useState({ title: "", content: "", priority: "normal" });
  const [viewReq, setViewReq] = useState(null);
  const [deleteAnnTarget, setDeleteAnnTarget] = useState(null);

  const canManage = hasRole("company_admin", "hr_manager");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: 20 });
      if (statusFilter) params.append("status", statusFilter);
      if (search.trim()) params.append("search", search.trim());
      const [rRes, aRes] = await Promise.all([
        api.get(`/hr-requests?${params.toString()}`),
        api.get("/notifications/announcements?per_page=20"),
      ]);
      setRequests(rRes.data.items || []);
      setPagination(rRes.data.pagination);
      setAnnouncements(aRes.data.items || []);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const createRequest = async (e) => {
    e.preventDefault();
    const subject = reqForm.subject.trim();
    const description = reqForm.description.trim();
    if (subject.length < 2 || description.length < 2) {
      showToast("Subject and description cannot be blank or spaces only.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/hr-requests", { ...reqForm, subject, description });
      showToast("HR request submitted.");
      setShowReqModal(false);
      setReqForm({ category: "general", subject: "", description: "", priority: "normal" });
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const resolveRequest = async (id, status) => {
    setBusy(true);
    try {
      await api.put(`/hr-requests/${id}`, { status, resolution_note: `Updated to ${status}` });
      showToast(`Request marked ${status.replace("_", " ")}.`);
      setViewReq(null);
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const publishAnnouncement = async (e) => {
    e.preventDefault();
    const title = annForm.title.trim();
    const content = annForm.content.trim();
    if (title.length < 2 || content.length < 2) {
      showToast("Announcement title and message cannot be blank or spaces only.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/notifications/announcements", { ...annForm, title, content });
      showToast("Announcement published to all employees.");
      setShowAnnModal(false);
      setAnnForm({ title: "", content: "", priority: "normal" });
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const archiveAnnouncement = async () => {
    if (!deleteAnnTarget) return;
    setBusy(true);
    try {
      await api.delete(`/notifications/announcements/${deleteAnnTarget.id}`);
      showToast("Announcement archived.");
      setDeleteAnnTarget(null);
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Communications & Support"
        title="HR Helpdesk & Announcements"
        subtitle="Track employee support requests and broadcast company-wide announcements."
        actions={
          <div className="d-flex gap-2 flex-wrap">
            {canManage && (
              <button type="button" className="btn btn-accent-purple btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowAnnModal(true)}>
                <Megaphone size={15} /> Publish Announcement
              </button>
            )}
            {user?.employee_id && (
              <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowReqModal(true)}>
                <Plus size={15} /> New HR Request
              </button>
            )}
          </div>
        }
      />

      {announcements.length === 0 ? (
        <div className="hrms-card p-3 small text-muted text-center">No active company announcements.</div>
      ) : (
        <div className="row g-3">
          {announcements.map((a) => (
            <div key={a.id} className="col-md-6">
              <div className="hrms-card p-3 h-100" style={{ borderLeft: "4px solid #2B59FF" }}>
                <div className="d-flex justify-content-between align-items-center gap-2 mb-1">
                  <span className="fw-bold">{a.title}</span>
                  <div className="d-flex align-items-center gap-2">
                    <StatusBadge status={a.priority || "normal"} />
                    {canManage && (
                      <button type="button" className="btn btn-sm btn-outline-danger py-0 px-1" title="Archive announcement" onClick={() => setDeleteAnnTarget(a)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <p className="small text-secondary mb-1" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{a.content}</p>
                <div className="text-muted" style={{ fontSize: "0.75rem" }}>By {a.author_name || "HR"} • {a.published_at?.slice(0, 10)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <DataTable
        loading={loading}
        data={requests}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search subject or description..."
        pagination={pagination}
        onPageChange={setPage}
        exportFilename="hr_requests.csv"
        toolbarExtras={
          <select
            className="form-select form-select-sm"
            style={{ width: 145 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Status</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        }
        columns={[
          { header: "Employee", accessor: "employee_name" },
          { header: "Category", accessor: "category" },
          { header: "Subject", accessor: "subject", render: (r) => <span className="fw-semibold">{r.subject}</span> },
          {
            header: "Description",
            accessor: "description",
            render: (r) => (
              <div style={{ maxWidth: 320, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }} className="small">
                {r.description || "—"}
              </div>
            ),
          },
          { header: "Priority", accessor: "priority", render: (r) => <StatusBadge status={r.priority} /> },
          { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          {
            header: "Actions",
            align: "right",
            sortable: false,
            render: (r) => (
              <div className="d-inline-flex gap-1">
                <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-2" title="View Full Description" onClick={() => setViewReq(r)}>
                  <Eye size={14} />
                </button>
                {canManage && r.status !== "resolved" && (
                  <button type="button" className="btn btn-sm btn-outline-success rounded-pill px-2" disabled={busy} onClick={() => resolveRequest(r.id, "resolved")}>
                    Resolve
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      <ModalDialog show={Boolean(viewReq)} title={viewReq?.subject || "HR Request Details"} size="md" onClose={() => setViewReq(null)}>
        {viewReq && (
          <div className="d-flex flex-column gap-3 small">
            <div className="d-flex justify-content-between flex-wrap gap-2">
              <span><strong>Employee:</strong> {viewReq.employee_name}</span>
              <div className="d-flex gap-2">
                <StatusBadge status={viewReq.priority} />
                <StatusBadge status={viewReq.status} />
              </div>
            </div>
            <div>
              <div className="text-muted fw-semibold mb-1">Full Description</div>
              <div className="p-3 rounded border" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {viewReq.description || "No description stored."}
              </div>
            </div>
            {viewReq.resolution_note && (
              <div>
                <div className="text-muted fw-semibold mb-1">Resolution Note</div>
                <div className="p-2 rounded border" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {viewReq.resolution_note}
                </div>
              </div>
            )}
            {canManage && viewReq.status !== "resolved" && (
              <div className="d-flex justify-content-end gap-2">
                {viewReq.status === "open" && (
                  <button type="button" className="btn btn-outline-info btn-sm" disabled={busy} onClick={() => resolveRequest(viewReq.id, "in_progress")}>
                    Mark In Progress
                  </button>
                )}
                <button type="button" className="btn btn-success btn-sm" disabled={busy} onClick={() => resolveRequest(viewReq.id, "resolved")}>
                  Mark Resolved
                </button>
              </div>
            )}
          </div>
        )}
      </ModalDialog>

      <ModalDialog show={showReqModal} title="Submit HR Request" size="md" onClose={() => setShowReqModal(false)}>
        <form onSubmit={createRequest} className="d-flex flex-column gap-3">
          <div className="row g-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Category</label>
              <select className="form-select form-select-sm" value={reqForm.category} onChange={(e) => setReqForm({ ...reqForm, category: e.target.value })}>
                <option value="certificate">Employment Certificate</option>
                <option value="payroll_query">Payroll Query</option>
                <option value="document_update">Document Update</option>
                <option value="it_support">IT Support</option>
                <option value="general">General</option>
              </select>
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Priority</label>
              <select className="form-select form-select-sm" value={reqForm.priority} onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value })}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div><label className="form-label small fw-semibold">Subject *</label><input required className="form-control form-control-sm" value={reqForm.subject} onChange={(e) => setReqForm({ ...reqForm, subject: e.target.value })} /></div>
          <div><label className="form-label small fw-semibold">Description *</label><textarea required rows={4} className="form-control form-control-sm" value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowReqModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Submitting..." : "Submit Request"}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog show={showAnnModal} title="Publish Company Announcement" size="md" onClose={() => setShowAnnModal(false)}>
        <form onSubmit={publishAnnouncement} className="d-flex flex-column gap-3">
          <div><label className="form-label small fw-semibold">Title *</label><input required className="form-control form-control-sm" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} /></div>
          <div>
            <label className="form-label small fw-semibold">Priority</label>
            <select className="form-select form-select-sm" value={annForm.priority} onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div><label className="form-label small fw-semibold">Message *</label><textarea required rows={4} className="form-control form-control-sm" value={annForm.content} onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })} /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowAnnModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Publishing..." : "Publish & Notify All"}</button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        show={Boolean(deleteAnnTarget)}
        title="Archive Announcement"
        message={`Archive "${deleteAnnTarget?.title}"?`}
        confirmText="Archive"
        loading={busy}
        onCancel={() => setDeleteAnnTarget(null)}
        onConfirm={archiveAnnouncement}
      />
    </div>
  );
}
