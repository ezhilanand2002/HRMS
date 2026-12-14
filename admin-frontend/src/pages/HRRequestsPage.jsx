import React, { useEffect, useState } from "react";
import { Megaphone, Plus } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function HRRequestsPage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showReqModal, setShowReqModal] = useState(false);
  const [reqForm, setReqForm] = useState({ category: "general", subject: "", description: "", priority: "normal" });
  const [showAnnModal, setShowAnnModal] = useState(false);
  const [annForm, setAnnForm] = useState({ title: "", content: "", priority: "normal" });

  const canManage = hasRole("company_admin", "hr_manager");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [rRes, aRes] = await Promise.all([api.get("/hr-requests"), api.get("/notifications/announcements")]);
      setRequests(rRes.data.items || []);
      setAnnouncements(aRes.data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const createRequest = async (e) => {
    e.preventDefault();
    try {
      await api.post("/hr-requests", reqForm);
      showToast("HR request submitted.");
      setShowReqModal(false);
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const resolveRequest = async (id, status) => {
    try {
      await api.put(`/hr-requests/${id}`, { status, resolution_note: `Updated to ${status}` });
      showToast(`Request marked ${status}.`);
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const publishAnnouncement = async (e) => {
    e.preventDefault();
    try {
      await api.post("/notifications/announcements", annForm);
      showToast("Announcement published to all employees.");
      setShowAnnModal(false);
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Communications & Support"
        title="HR Helpdesk & Announcements"
        subtitle="Track employee support requests and broadcast company-wide announcements."
        actions={
          <div className="d-flex gap-2">
            {canManage && (
              <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1" onClick={() => setShowAnnModal(true)}>
                <Megaphone size={15} /> Publish Announcement
              </button>
            )}
            {user?.employee_id && (
              <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowReqModal(true)}>
                <Plus size={15} /> New HR Request
              </button>
            )}
          </div>
        }
      />

      <div className="row g-3">
        {announcements.map((a) => (
          <div key={a.id} className="col-md-6">
            <div className="hrms-card p-3 h-100 border-start border-4" style={{ borderLeftColor: "#ff4757" }}>
              <div className="d-flex justify-content-between align-items-center mb-1">
                <span className="fw-bold">{a.title}</span>
                <StatusBadge status={a.priority === "high" || a.priority === "urgent" ? "absent" : "open"} />
              </div>
              <p className="small text-secondary mb-1">{a.content}</p>
              <div className="text-muted" style={{ fontSize: "0.72rem" }}>By {a.author_name || "HR"} • {a.published_at?.slice(0, 10)}</div>
            </div>
          </div>
        ))}
      </div>

      <DataTable
        loading={loading}
        data={requests}
        columns={[
          { header: "Employee", accessor: "employee_name" },
          { header: "Category", accessor: "category" },
          { header: "Subject", accessor: "subject", render: (r) => <span className="fw-semibold">{r.subject}</span> },
          { header: "Priority", accessor: "priority" },
          { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          ...(canManage
            ? [
                {
                  header: "Update",
                  align: "right",
                  sortable: false,
                  render: (r) =>
                    r.status !== "resolved" ? (
                      <button type="button" className="btn btn-sm btn-outline-success" onClick={() => resolveRequest(r.id, "resolved")}>
                        Mark Resolved
                      </button>
                    ) : (
                      <span className="text-muted small">Resolved</span>
                    ),
                },
              ]
            : []),
        ]}
      />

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
          <div><label className="form-label small fw-semibold">Description *</label><textarea required rows={3} className="form-control form-control-sm" value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} /></div>
          <button type="submit" className="btn btn-primary btn-sm">Submit Request</button>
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
          <button type="submit" className="btn btn-primary btn-sm">Publish & Notify All</button>
        </form>
      </ModalDialog>
    </div>
  );
}
