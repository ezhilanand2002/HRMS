import React, { useEffect, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function LeavePage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("requests");
  const [balances, setBalances] = useState([]);
  const [types, setTypes] = useState([]);
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [showApply, setShowApply] = useState(false);
  const [applyForm, setApplyForm] = useState({ leave_type_id: "", start_date: "", end_date: "", is_half_day: false, reason: "" });
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [typeForm, setTypeForm] = useState({ name: "", code: "", default_days_per_year: 12, is_paid: true, allow_carry_forward: false });

  const canApprove = hasRole("company_admin", "hr_manager", "manager");
  const canManageTypes = hasRole("company_admin", "hr_manager");

  const loadLeaveData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: 20 });
      if (statusFilter) params.append("status", statusFilter);
      const [tRes, bRes, rRes] = await Promise.all([
        api.get("/leave/types"),
        api.get("/leave/balances"),
        api.get(`/leave/requests?${params.toString()}`),
      ]);
      const lt = tRes.data.items || [];
      setTypes(lt);
      if (lt.length && !applyForm.leave_type_id) {
        setApplyForm((f) => ({ ...f, leave_type_id: lt[0].id }));
      }
      setBalances(bRes.data.items || []);
      setRequests(rRes.data.items || []);
      setPagination(rRes.data.pagination);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaveData();
  }, [page, statusFilter]);

  const handleApply = async (e) => {
    e.preventDefault();
    try {
      await api.post("/leave/requests", { ...applyForm, leave_type_id: Number(applyForm.leave_type_id) });
      showToast("Leave request submitted.");
      setShowApply(false);
      loadLeaveData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const handleAction = async (id, action) => {
    try {
      await api.post(`/leave/requests/${id}/action`, { action });
      showToast(`Leave request ${action}.`);
      loadLeaveData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const handleCreateType = async (e) => {
    e.preventDefault();
    try {
      await api.post("/leave/types", typeForm);
      showToast("Leave type created.");
      setShowTypeModal(false);
      loadLeaveData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const reqColumns = [
    { header: "Employee", accessor: "employee_name", render: (r) => <div><div className="fw-semibold">{r.employee_name}</div><div className="text-muted small">{r.department_name}</div></div> },
    { header: "Leave Type", accessor: "leave_type_name", render: (r) => <span className="badge bg-light text-dark border">{r.leave_type_name}</span> },
    { header: "Dates", accessor: "start_date", render: (r) => `${r.start_date} → ${r.end_date}` },
    { header: "Days", accessor: "total_days" },
    { header: "Reason", accessor: "reason" },
    { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
    {
      header: "Actions",
      align: "right",
      sortable: false,
      render: (r) =>
        r.status === "pending" ? (
          <div className="btn-group btn-group-sm">
            {canApprove && (
              <>
                <button type="button" className="btn btn-outline-success" title="Approve" onClick={() => handleAction(r.id, "approved")}><Check size={14} /></button>
                <button type="button" className="btn btn-outline-danger" title="Reject" onClick={() => handleAction(r.id, "rejected")}><X size={14} /></button>
              </>
            )}
            {r.employee_id === user?.employee_id && (
              <button type="button" className="btn btn-outline-secondary" onClick={() => handleAction(r.id, "cancelled")}>Cancel</button>
            )}
          </div>
        ) : (
          <span className="text-muted small">—</span>
        ),
    },
  ];

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Time Off & Policies"
        title="Leave Management"
        subtitle="Apply for time off, review remaining allowances, and process team leave approvals."
        actions={
          <div className="d-flex gap-2">
            {canManageTypes && (
              <button type="button" className="btn btn-light btn-sm" onClick={() => setShowTypeModal(true)}>
                + Leave Type
              </button>
            )}
            {user?.employee_id && (
              <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowApply(true)}>
                <Plus size={16} /> Apply Leave
              </button>
            )}
          </div>
        }
      />

      {user?.employee_id && balances.length > 0 && (
        <div className="row g-3">
          {balances.map((b) => (
            <div key={b.id} className="col-sm-6 col-lg-3">
              <div className="hrms-card p-3">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="fw-semibold small">{b.leave_type_name}</span>
                  <span className="badge rounded-pill" style={{ backgroundColor: b.color || "#ff4757" }}>{b.leave_type_code}</span>
                </div>
                <div className="fs-4 fw-bold">{b.remaining_days} <span className="fs-6 fw-normal text-muted">/ {b.total_allowance} days</span></div>
                <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>
                  Used: {b.used_days} • Pending: {b.pending_days}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ul className="nav nav-pills gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "requests" ? "active" : ""}`} onClick={() => setTab("requests")}>Leave Requests</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "types" ? "active" : ""}`} onClick={() => setTab("types")}>Leave Types & Policies</button></li>
      </ul>

      {tab === "requests" ? (
        <DataTable
          columns={reqColumns}
          data={requests}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          exportFilename="leave_requests.csv"
          toolbarExtras={
            <select className="form-select form-select-sm" style={{ width: 145 }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
              <option value="">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          }
        />
      ) : (
        <DataTable
          columns={[
            { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
            { header: "Leave Type", accessor: "name" },
            { header: "Days / Year", accessor: "default_days_per_year" },
            { header: "Paid", accessor: "is_paid", render: (r) => (r.is_paid ? "Paid" : "Unpaid") },
            { header: "Carry Forward", accessor: "allow_carry_forward", render: (r) => (r.allow_carry_forward ? `Up to ${r.max_carry_forward_days}d` : "No") },
            { header: "Accrual", accessor: "accrual_frequency" },
          ]}
          data={types}
          loading={loading}
        />
      )}

      <ModalDialog show={showApply} title="Apply for Leave" size="md" onClose={() => setShowApply(false)}>
        <form onSubmit={handleApply} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Leave Type *</label>
            <select required className="form-select form-select-sm" value={applyForm.leave_type_id} onChange={(e) => setApplyForm({ ...applyForm, leave_type_id: e.target.value })}>
              {types.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.is_paid ? "Paid" : "Unpaid"})</option>)}
            </select>
          </div>
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Start Date *</label><input type="date" required className="form-control form-control-sm" value={applyForm.start_date} onChange={(e) => setApplyForm({ ...applyForm, start_date: e.target.value })} /></div>
            <div className="col-6"><label className="form-label small fw-semibold">End Date *</label><input type="date" required className="form-control form-control-sm" value={applyForm.end_date} onChange={(e) => setApplyForm({ ...applyForm, end_date: e.target.value })} /></div>
          </div>
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="halfDayCheck" checked={applyForm.is_half_day} onChange={(e) => setApplyForm({ ...applyForm, is_half_day: e.target.checked })} />
            <label className="form-check-label small" htmlFor="halfDayCheck">Half-day leave</label>
          </div>
          <div>
            <label className="form-label small fw-semibold">Reason *</label>
            <textarea required rows={3} className="form-control form-control-sm" value={applyForm.reason} onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })} />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowApply(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm">Submit Request</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog show={showTypeModal} title="Create Leave Type" size="sm" onClose={() => setShowTypeModal(false)}>
        <form onSubmit={handleCreateType} className="d-flex flex-column gap-3">
          <div><label className="form-label small fw-semibold">Name *</label><input required className="form-control form-control-sm" value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} /></div>
          <div><label className="form-label small fw-semibold">Code *</label><input required className="form-control form-control-sm" value={typeForm.code} onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value })} /></div>
          <div><label className="form-label small fw-semibold">Default Days/Year</label><input type="number" className="form-control form-control-sm" value={typeForm.default_days_per_year} onChange={(e) => setTypeForm({ ...typeForm, default_days_per_year: Number(e.target.value) })} /></div>
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="paidCheck" checked={typeForm.is_paid} onChange={(e) => setTypeForm({ ...typeForm, is_paid: e.target.checked })} />
            <label className="form-check-label small" htmlFor="paidCheck">Paid Leave</label>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Save Leave Type</button>
        </form>
      </ModalDialog>
    </div>
  );
}
