import React, { useEffect, useState } from "react";
import { Plus, RotateCcw, UserPlus } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function AssetsPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [assets, setAssets] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ asset_tag: "", name: "", category: "laptop", brand: "", model: "", serial_number: "", purchase_cost: "" });
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignEmpId, setAssignEmpId] = useState("");

  const canManage = hasRole("company_admin", "hr_manager");

  const loadAssets = async () => {
    setLoading(true);
    try {
      const reqs = [api.get("/assets")];
      if (canManage) reqs.push(api.get("/employees?per_page=100"));
      const [aRes, eRes] = await Promise.all(reqs);
      setAssets(aRes.data.items || []);
      if (eRes) setEmployees(eRes.data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssets();
  }, []);

  const createAsset = async (e) => {
    e.preventDefault();
    try {
      await api.post("/assets", { ...form, purchase_cost: form.purchase_cost ? Number(form.purchase_cost) : null });
      showToast("Asset registered.");
      setShowModal(false);
      loadAssets();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/assets/${assignTarget.id}/assign`, { employee_id: Number(assignEmpId) });
      showToast("Asset assigned.");
      setAssignTarget(null);
      loadAssets();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const handleReturn = async (assetId) => {
    try {
      await api.post(`/assets/${assetId}/return`, { return_condition: "good" });
      showToast("Asset marked as returned.");
      loadAssets();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Hardware & Inventory"
        title="Company Assets"
        subtitle="Track laptops, monitors, employee assignments, and asset returns."
        actions={
          canManage && (
            <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowModal(true)}>
              <Plus size={16} /> Add Asset
            </button>
          )
        }
      />

      <DataTable
        loading={loading}
        data={assets}
        exportFilename="company_assets.csv"
        columns={[
          { header: "Tag", accessor: "asset_tag", render: (r) => <span className="fw-semibold text-brand">{r.asset_tag}</span> },
          { header: "Asset Name", accessor: "name", render: (r) => <div><div className="fw-semibold">{r.name}</div><div className="text-muted small">{r.brand} {r.model}</div></div> },
          { header: "Category", accessor: "category" },
          { header: "Assigned To", accessor: "assigned_to_name" },
          { header: "Condition", accessor: "condition_status" },
          { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          ...(canManage
            ? [
                {
                  header: "Actions",
                  align: "right",
                  sortable: false,
                  render: (r) =>
                    r.status === "available" ? (
                      <button type="button" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1" onClick={() => setAssignTarget(r)}>
                        <UserPlus size={14} /> Assign
                      </button>
                    ) : r.status === "assigned" ? (
                      <button type="button" className="btn btn-sm btn-outline-warning d-inline-flex align-items-center gap-1" onClick={() => handleReturn(r.id)}>
                        <RotateCcw size={14} /> Return
                      </button>
                    ) : (
                      "—"
                    ),
                },
              ]
            : []),
        ]}
      />

      <ModalDialog show={showModal} title="Add New Asset" size="md" onClose={() => setShowModal(false)}>
        <form onSubmit={createAsset} className="d-flex flex-column gap-3">
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Asset Tag *</label><input required className="form-control form-control-sm" value={form.asset_tag} onChange={(e) => setForm({ ...form, asset_tag: e.target.value })} placeholder="AST-LP-009" /></div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Category</label>
              <select className="form-select form-select-sm" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="laptop">Laptop</option>
                <option value="monitor">Monitor</option>
                <option value="phone">Phone</option>
                <option value="access_card">Access Card</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div><label className="form-label small fw-semibold">Asset Name *</label><input required className="form-control form-control-sm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="row g-2">
            <div className="col-4"><label className="form-label small fw-semibold">Brand</label><input className="form-control form-control-sm" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></div>
            <div className="col-4"><label className="form-label small fw-semibold">Serial #</label><input className="form-control form-control-sm" value={form.serial_number} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} /></div>
            <div className="col-4"><label className="form-label small fw-semibold">Cost (₹)</label><input type="number" className="form-control form-control-sm" value={form.purchase_cost} onChange={(e) => setForm({ ...form, purchase_cost: e.target.value })} /></div>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Save Asset</button>
        </form>
      </ModalDialog>

      <ModalDialog show={Boolean(assignTarget)} title={`Assign ${assignTarget?.name}`} size="sm" onClose={() => setAssignTarget(null)}>
        <form onSubmit={handleAssign} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Employee *</label>
            <select required className="form-select form-select-sm" value={assignEmpId} onChange={(e) => setAssignEmpId(e.target.value)}>
              <option value="">Select Employee</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Confirm Assignment</button>
        </form>
      </ModalDialog>
    </div>
  );
}
