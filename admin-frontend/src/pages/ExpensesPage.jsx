import React, { useCallback, useEffect, useState } from "react";
import { Check, Download, Eye, IndianRupee, Plus, X } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function ExpensesPage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [expenses, setExpenses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ category_id: "", title: "", expense_date: new Date().toISOString().slice(0, 10), amount: "", description: "" });
  const [receipt, setReceipt] = useState(null);
  const [viewExpense, setViewExpense] = useState(null);

  const canApprove = hasRole("company_admin", "hr_manager", "payroll_finance");

  useEffect(() => {
    api
      .get("/expenses/categories")
      .then((cRes) => {
        const cats = cRes.data.items || [];
        setCategories(cats);
        if (cats.length) setForm((f) => (f.category_id ? f : { ...f, category_id: cats[0].id }));
      })
      .catch(() => {});
  }, []);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: 20 });
      if (statusFilter) params.append("status", statusFilter);
      if (search.trim()) params.append("search", search.trim());
      const eRes = await api.get(`/expenses?${params.toString()}`);
      setExpenses(eRes.data.items || []);
      setPagination(eRes.data.pagination || null);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, showToast]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const submitExpense = async (e) => {
    e.preventDefault();
    const title = (form.title || "").trim();
    if (title.length < 2 || Number(form.amount) <= 0) {
      showToast("Expense title (min 2 chars) and a positive amount are required.", "error");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries({ ...form, title, description: (form.description || "").trim() }).forEach(([k, v]) => fd.append(k, v));
      if (receipt) fd.append("receipt", receipt);
      await api.post("/expenses", fd);
      showToast("Expense claim submitted.");
      setShowModal(false);
      setReceipt(null);
      setForm((f) => ({ ...f, title: "", amount: "", description: "" }));
      loadExpenses();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (id, action) => {
    setBusy(true);
    try {
      await api.post(`/expenses/${id}/action`, { action });
      showToast(`Expense marked as ${action}.`);
      setViewExpense(null);
      loadExpenses();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const downloadReceipt = async (exp) => {
    try {
      const res = await api.get(`/expenses/${exp.id}/receipt`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = exp.receipt_file_name || `receipt_${exp.id}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Claims & Reimbursements"
        title="Expense Management"
        subtitle="Submit expense claims with receipts, review approvals, and track reimbursements."
        actions={
          user?.employee_id && (
            <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowModal(true)}>
              <Plus size={16} /> Submit Expense
            </button>
          )
        }
      >
        <div className="hrms-segmented-bar" style={{ maxWidth: 480 }}>
          <div className="flex-grow-1" style={{ minWidth: 160 }}>
            <input
              type="search"
              className="form-control form-control-sm"
              placeholder="Search expense or employee..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="hrms-segmented-divider" />
          <div style={{ minWidth: 145 }}>
            <select
              className="form-select form-select-sm"
              aria-label="Filter expenses by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="reimbursed">Reimbursed</option>
            </select>
          </div>
        </div>
      </PageHeader>

      <DataTable
        loading={loading}
        data={expenses}
        pagination={pagination}
        onPageChange={setPage}
        exportFilename="expenses.csv"
        columns={[
          { header: "Date", accessor: "expense_date" },
          { header: "Employee", accessor: "employee_name" },
          { header: "Title", accessor: "title", render: (r) => <span className="fw-semibold">{r.title}</span> },
          { header: "Category", accessor: "category_name" },
          { header: "Amount", accessor: "amount", render: (r) => <span className="fw-bold">₹{Number(r.amount || 0).toLocaleString("en-IN")}</span> },
          { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          {
            header: "Actions",
            align: "right",
            sortable: false,
            render: (r) => (
              <div className="d-inline-flex gap-1">
                <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-2" onClick={() => setViewExpense(r)} title="View Details">
                  <Eye size={14} />
                </button>
                {r.receipt_file_name && (
                  <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-2" onClick={() => downloadReceipt(r)} title="Download Receipt">
                    <Download size={14} />
                  </button>
                )}
                {canApprove && r.status === "pending" && (
                  <>
                    <button type="button" className="btn btn-sm btn-outline-success rounded-pill px-2" disabled={busy} onClick={() => handleAction(r.id, "approved")} title="Approve"><Check size={14} /></button>
                    <button type="button" className="btn btn-sm btn-outline-danger rounded-pill px-2" disabled={busy} onClick={() => handleAction(r.id, "rejected")} title="Reject"><X size={14} /></button>
                  </>
                )}
                {canApprove && r.status === "approved" && (
                  <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-2 d-inline-flex align-items-center gap-1" disabled={busy} onClick={() => handleAction(r.id, "reimbursed")}>
                    <IndianRupee size={13} /> Reimburse
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      <ModalDialog show={Boolean(viewExpense)} title={viewExpense?.title || "Expense Claim"} size="md" onClose={() => setViewExpense(null)}>
        {viewExpense && (
          <div className="d-flex flex-column gap-3">
            <div className="d-flex justify-content-between align-items-center">
              <div className="small text-muted">{viewExpense.employee_name} • {viewExpense.expense_date}</div>
              <StatusBadge status={viewExpense.status} />
            </div>
            <div className="hrms-card hrms-pastel-sky p-3 d-flex justify-content-between align-items-center">
              <span className="fw-medium">{viewExpense.category_name}</span>
              <strong className="fs-5 hrms-heading">₹{Number(viewExpense.amount || 0).toLocaleString("en-IN")}</strong>
            </div>
            <div>
              <div className="small text-muted fw-semibold mb-1">Description</div>
              <div className="p-2 rounded border small" style={{ whiteSpace: "pre-wrap" }}>{viewExpense.description || "No description provided."}</div>
            </div>
            {viewExpense.receipt_file_name && (
              <button type="button" className="btn btn-outline-primary btn-sm align-self-start d-flex align-items-center gap-1" onClick={() => downloadReceipt(viewExpense)}>
                <Download size={14} /> Download Receipt ({viewExpense.receipt_file_name})
              </button>
            )}
          </div>
        )}
      </ModalDialog>

      <ModalDialog show={showModal} title="Submit Expense Claim" size="md" onClose={() => setShowModal(false)}>
        <form onSubmit={submitExpense} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Category *</label>
            <select required className="form-select form-select-sm" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div><label className="form-label small fw-semibold">Title *</label><input required className="form-control form-control-sm" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Date *</label><input type="date" required className="form-control form-control-sm" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></div>
            <div className="col-6"><label className="form-label small fw-semibold">Amount (₹) *</label><input type="number" step="0.01" min="0.01" required className="form-control form-control-sm" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
          </div>
          <div><label className="form-label small fw-semibold">Description</label><textarea rows={2} className="form-control form-control-sm" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div><label className="form-label small fw-semibold">Receipt (PDF/JPG/PNG)</label><input type="file" accept=".pdf,.png,.jpg,.jpeg" className="form-control form-control-sm" onChange={(e) => setReceipt(e.target.files?.[0] || null)} /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Submitting..." : "Submit Claim"}</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
