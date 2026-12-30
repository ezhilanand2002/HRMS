import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Calendar, Check, Plus, X } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function LeavePage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const nowYear = new Date().getFullYear();

  const [tab, setTab] = useState("requests");
  const [balances, setBalances] = useState([]);
  const [types, setTypes] = useState([]);
  const [typesPagination, setTypesPagination] = useState(null);
  const [typesPage, setTypesPage] = useState(1);

  const [holidays, setHolidays] = useState([]);
  const [holPagination, setHolPagination] = useState(null);
  const [holPage, setHolPage] = useState(1);

  const [requests, setRequests] = useState([]);
  const [reqSummary, setReqSummary] = useState({ pending: 0, approved: 0, rejected: 0, total: 0 });
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [yearFilter, setYearFilter] = useState(searchParams.get("year") ? Number(searchParams.get("year")) : nowYear);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);

  const [showApply, setShowApply] = useState(false);
  const [applyForm, setApplyForm] = useState({ leave_type_id: "", start_date: "", end_date: "", is_half_day: false, reason: "" });
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [typeForm, setTypeForm] = useState({ name: "", code: "", default_days_per_year: 12, is_paid: true, allow_carry_forward: false });

  const canApprove = hasRole("company_admin", "hr_manager", "manager");
  const canManageTypes = hasRole("company_admin", "hr_manager");
  const isPayrollFinance = hasRole("payroll_finance") && !canApprove;

  useEffect(() => {
    const spStatus = searchParams.get("status");
    const spYear = searchParams.get("year");
    const spTab = searchParams.get("tab");
    if (spStatus !== null && spStatus !== statusFilter) {
      setStatusFilter(spStatus);
      setPage(1);
    }
    if (spYear && Number(spYear) !== yearFilter) {
      setYearFilter(Number(spYear));
      setPage(1);
    }
    if (spTab && ["requests", "types", "holidays"].includes(spTab)) {
      setTab(spTab);
    }
  }, [searchParams]);

  const loadLeaveData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: perPage, year: yearFilter });
      if (statusFilter) params.append("status", statusFilter);
      if (search.trim()) params.append("search", search.trim());

      const [tRes, bRes, rRes, hRes] = await Promise.all([
        api.get(`/leave/types?page=${typesPage}&per_page=20`),
        api.get(`/leave/balances?year=${yearFilter}`),
        api.get(`/leave/requests?${params.toString()}`),
        api.get(`/settings/holidays?year=${yearFilter}&page=${holPage}&per_page=50`),
      ]);
      const lt = tRes.data.items || [];
      setTypes(lt);
      setTypesPagination(tRes.data.pagination);
      if (lt.length && !applyForm.leave_type_id) {
        setApplyForm((f) => ({ ...f, leave_type_id: lt[0].id }));
      }
      setBalances(bRes.data.items || []);
      setRequests(rRes.data.items || []);
      setPagination(rRes.data.pagination);
      if (rRes.data.summary) setReqSummary(rRes.data.summary);
      setHolidays(hRes.data.items || []);
      setHolPagination(hRes.data.pagination);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, perPage, statusFilter, yearFilter, search, typesPage, holPage, showToast]);

  useEffect(() => {
    loadLeaveData();
  }, [loadLeaveData]);

  const handleApply = async (e) => {
    e.preventDefault();
    if (!applyForm.leave_type_id || !applyForm.start_date || !applyForm.end_date) {
      showToast("Leave type, start date, and end date are required.", "error");
      return;
    }
    if (applyForm.end_date < applyForm.start_date) {
      showToast("End date cannot be earlier than start date.", "error");
      return;
    }
    if (applyForm.is_half_day && applyForm.start_date !== applyForm.end_date) {
      showToast("Half-day leave must use the same start and end date.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/leave/requests", {
        ...applyForm,
        leave_type_id: Number(applyForm.leave_type_id),
        reason: (applyForm.reason || "").trim(),
      });
      showToast("Leave request submitted.");
      setShowApply(false);
      setApplyForm((f) => ({ ...f, start_date: "", end_date: "", is_half_day: false, reason: "" }));
      loadLeaveData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (id, action) => {
    setBusy(true);
    try {
      await api.post(`/leave/requests/${id}/action`, { action });
      showToast(`Leave request ${action}.`);
      loadLeaveData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateType = async (e) => {
    e.preventDefault();
    const name = typeForm.name.trim();
    const code = typeForm.code.trim();
    if (name.length < 2 || !code) {
      showToast("Leave type name and code cannot be blank or spaces only.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/leave/types", { ...typeForm, name, code });
      showToast("Leave type created.");
      setShowTypeModal(false);
      setTypeForm({ name: "", code: "", default_days_per_year: 12, is_paid: true, allow_carry_forward: false });
      loadLeaveData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const pastelClasses = ["hrms-pastel-lilac", "hrms-pastel-mint", "hrms-pastel-sky", "hrms-pastel-amber"];

  const toggleStatusPill = (status) => {
    setTab("requests");
    setStatusFilter((prev) => (prev === status ? "" : status));
    setPage(1);
  };

  const reqColumns = [
    { header: "Employee", accessor: "employee_name", render: (r) => <div><div className="fw-semibold">{r.employee_name}</div><div className="text-muted small">{r.department_name}</div></div> },
    { header: "Leave Type", accessor: "leave_type_name", render: (r) => <span className="badge hrms-badge-lilac rounded-pill px-3 py-1">{r.leave_type_name}</span> },
    { header: "Dates", accessor: "start_date", render: (r) => `${r.start_date} → ${r.end_date}` },
    { header: "Days", accessor: "total_days" },
    { header: "Reason", accessor: "reason", render: (r) => r.reason || <span className="text-muted">—</span> },
    { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
    {
      header: "Actions",
      align: "right",
      sortable: false,
      render: (r) =>
        r.status === "pending" ? (
          <div className="d-inline-flex gap-1">
            {canApprove && (
              <>
                <button type="button" className="btn btn-sm btn-outline-success rounded-pill px-2" title="Approve" disabled={busy} onClick={() => handleAction(r.id, "approved")}><Check size={14} /></button>
                <button type="button" className="btn btn-sm btn-outline-danger rounded-pill px-2" title="Reject" disabled={busy} onClick={() => handleAction(r.id, "rejected")}><X size={14} /></button>
              </>
            )}
            {r.employee_id === user?.employee_id && (
              <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-2" disabled={busy} onClick={() => handleAction(r.id, "cancelled")}>Cancel</button>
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
        eyebrow="Time Off & Holidays"
        title="Leave Management"
        subtitle={
          isPayrollFinance
            ? "Apply for personal leave, view approved & unpaid leave (LWP) records for payroll reconciliation, and view company holidays."
            : "Apply for time off, review remaining allowances, check company holidays, and process team leave approvals."
        }
        actions={
          <div className="d-flex flex-wrap gap-2">
            {canManageTypes && (
              <button type="button" className="btn btn-accent-purple btn-sm px-3" onClick={() => setShowTypeModal(true)}>
                + Leave Type
              </button>
            )}
            {user?.employee_id && (
              <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowApply(true)}>
                <Plus size={16} /> Apply Leave
              </button>
            )}
          </div>
        }
      />

      {user?.employee_id && balances.length > 0 && (
        <div className="row g-3">
          {balances.map((b, idx) => {
            const total = Math.max(Number(b.total_allowance) || 0, 1);
            const consumedPct = Math.min(100, Math.round(((Number(b.used_days || 0) + Number(b.pending_days || 0)) / total) * 100));
            return (
              <div key={b.id} className="col-sm-6 col-lg-3">
                <div className={`hrms-card ${pastelClasses[idx % pastelClasses.length]} p-3 h-100`}>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="fw-semibold small">{b.leave_type_name}</span>
                    <span className="badge rounded-pill text-white" style={{ backgroundColor: b.color || "#2B59FF" }}>{b.leave_type_code}</span>
                  </div>
                  <div className="fs-4 fw-bold hrms-heading">{b.remaining_days} <span className="fs-6 fw-normal text-muted">/ {b.total_allowance} days</span></div>
                  <div className="progress mt-2" style={{ height: 5 }}>
                    <div className="progress-bar" role="progressbar" style={{ width: `${consumedPct}%`, backgroundColor: b.color || "#2B59FF" }} aria-valuenow={consumedPct} aria-valuemin={0} aria-valuemax={100} />
                  </div>
                  <div className="text-muted mt-2" style={{ fontSize: "0.75rem" }}>
                    Used: {b.used_days} • Pending: {b.pending_days}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Parity summary strip matching Dashboard counts */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <ul className="nav nav-pills flex-wrap gap-2">
          <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "requests" ? "active" : ""}`} onClick={() => setTab("requests")}>Leave Requests ({reqSummary.total})</button></li>
          <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "types" ? "active" : ""}`} onClick={() => setTab("types")}>Leave Types &amp; Policies</button></li>
          <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "holidays" ? "active" : ""}`} onClick={() => setTab("holidays")}><Calendar size={14} className="me-1" />Company Holidays ({holidays.length})</button></li>
        </ul>
        <div className="d-flex flex-wrap gap-2 small">
          <button type="button" className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold bg-warning-subtle text-warning border ${statusFilter === "pending" ? "border-warning" : "border-transparent"}`} onClick={() => toggleStatusPill("pending")}>
            Pending: {reqSummary.pending}
          </button>
          <button type="button" className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold bg-success-subtle text-success border ${statusFilter === "approved" ? "border-success" : "border-transparent"}`} onClick={() => toggleStatusPill("approved")}>
            Approved: {reqSummary.approved}
          </button>
          <button type="button" className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold bg-danger-subtle text-danger border ${statusFilter === "rejected" ? "border-danger" : "border-transparent"}`} onClick={() => toggleStatusPill("rejected")}>
            Rejected: {reqSummary.rejected}
          </button>
        </div>
      </div>

      {tab === "requests" && (
        <DataTable
          columns={reqColumns}
          data={requests}
          loading={loading}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search employee or EMP code..."
          pagination={pagination}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPerPage(sz);
            setPage(1);
          }}
          exportFilename="leave_requests.csv"
          toolbarExtras={
            <div className="d-flex flex-wrap gap-2">
              <select
                className="form-select form-select-sm"
                style={{ width: 95 }}
                value={yearFilter}
                onChange={(e) => {
                  setYearFilter(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Filter leave by year"
              >
                {[nowYear - 1, nowYear, nowYear + 1].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <select
                className="form-select form-select-sm"
                style={{ width: 145 }}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter leave by status"
              >
                <option value="">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          }
        />
      )}

      {tab === "types" && (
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
          pagination={typesPagination}
          onPageChange={setTypesPage}
        />
      )}

      {tab === "holidays" && (
        <DataTable
          columns={[
            { header: "Date", accessor: "holiday_date", render: (r) => <span className="fw-semibold text-brand">{r.holiday_date}</span> },
            { header: "Holiday Name", accessor: "name", render: (r) => <span className="fw-semibold">{r.name}</span> },
            { header: "Type", accessor: "holiday_type", render: (r) => <StatusBadge status={r.holiday_type} /> },
            { header: "Scope", accessor: "is_optional", render: (r) => (r.is_optional ? "Optional" : "Mandatory") },
            { header: "Description", accessor: "description" },
          ]}
          data={holidays}
          loading={loading}
          pagination={holPagination}
          onPageChange={setHolPage}
          emptyMessage={`No company holidays configured for ${yearFilter}.`}
          toolbarExtras={
            <select
              className="form-select form-select-sm"
              style={{ width: 95 }}
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(Number(e.target.value));
                setHolPage(1);
              }}
            >
              {[nowYear - 1, nowYear, nowYear + 1].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          }
          exportFilename={`holidays_${yearFilter}.csv`}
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
            <label className="form-check-label small" htmlFor="halfDayCheck">Half-day leave (optional)</label>
          </div>
          <div>
            <label className="form-label small fw-semibold">Reason (Optional)</label>
            <textarea rows={3} placeholder="Optional notes for your manager" className="form-control form-control-sm" value={applyForm.reason} onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })} />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowApply(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Submitting..." : "Submit Request"}</button>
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
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowTypeModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Saving..." : "Save Leave Type"}</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
