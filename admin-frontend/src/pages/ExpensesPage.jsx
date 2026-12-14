import React, { useEffect, useState } from "react";
import { Check, IndianRupee, Plus, X } from "lucide-react";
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
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ category_id: "", title: "", expense_date: new Date().toISOString().slice(0, 10), amount: "", description: "" });
  const [receipt, setReceipt] = useState(null);

  const canApprove = hasRole("company_admin", "hr_manager", "payroll_finance");

  const loadExpenses = async () => {
    setLoading(true);
    try {
      const [eRes, cRes] = await Promise.all([api.get("/expenses"), api.get("/expenses/categories")]);
      setExpenses(eRes.data.items || []);
      const cats = cRes.data.items || [];
      setCategories(cats);
      if (cats.length && !form.category_id) setForm((f) => ({ ...f, category_id: cats[0].id }));
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
  }, []);

  const submitExpense = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (receipt) fd.append("receipt", receipt);
      await api.post("/expenses", fd);
      showToast("Expense claim submitted.");
      setShowModal(false);
      setReceipt(null);
      loadExpenses();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const handleAction = async (id, action) => {
    try {
      await api.post(`/expenses/${id}/action`, { action });
      showToast(`Expense marked as ${action}.`);
      loadExpenses();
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
            <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowModal(true)}>
              <Plus size={16} /> Submit Expense
            </button>
          )
        }
      />

      <DataTable
        loading={loading}
        data={expenses}
        exportFilename="expenses.csv"
        columns={[
          { header: "Date", accessor: "expense_date" },
          { header: "Employee", accessor: "employee_name" },
          { header: "Title", accessor: "title", render: (r) => <span className="fw-semibold">{r.title}</span> },
          { header: "Category", accessor: "category_name" },
          { header: "Amount", accessor: "amount", render: (r) => <span className="fw-bold">₹{r.amount.toLocaleString("en-IN")}</span> },
          { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          ...(canApprove
            ? [
                {
                  header: "Actions",
                  align: "right",
                  sortable: false,
                  render: (r) =>
                    r.status === "pending" ? (
                      <div className="btn-group btn-group-sm">
                        <button type="button" className="btn btn-outline-success" onClick={() => handleAction(r.id, "approved")} title="Approve"><Check size={14} /></button>
                        <button type="button" className="btn btn-outline-danger" onClick={() => handleAction(r.id, "rejected")} title="Reject"><X size={14} /></button>
                      </div>
                    ) : r.status === "approved" ? (
                      <button type="button" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1" onClick={() => handleAction(r.id, "reimbursed")}>
                        <IndianRupee size={13} /> Reimburse
                      </button>
                    ) : (
                      "—"
                    ),
                },
              ]
            : []),
        ]}
      />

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
          <div><label className="form-label small fw-semibold">Receipt (PDF/JPG/PNG)</label><input type="file" className="form-control form-control-sm" onChange={(e) => setReceipt(e.target.files?.[0] || null)} /></div>
          <button type="submit" className="btn btn-primary btn-sm">Submit Claim</button>
        </form>
      </ModalDialog>
    </div>
  );
}
