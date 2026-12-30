import React, { useCallback, useEffect, useState } from "react";
import { Edit3, History, Plus, RotateCcw, UserPlus } from "lucide-react";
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
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [form, setForm] = useState({ asset_tag: "", name: "", category: "laptop", brand: "", model: "", serial_number: "", purchase_cost: "" });
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignEmpId, setAssignEmpId] = useState("");
  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);

  const canManage = hasRole("company_admin", "hr_manager");

  useEffect(() => {
    if (canManage) {
      api.get("/employees?per_page=100").then((r) => setEmployees(r.data.items || [])).catch(() => {});
    }
  }, [canManage]);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: 20 });
      if (search.trim()) params.append("search", search.trim());
      const aRes = await api.get(`/assets?${params.toString()}`);
      setAssets(aRes.data.items || []);
      setPagination(aRes.data.pagination || null);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, search, showToast]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const openAssetModal = (asset = null) => {
    setEditingAsset(asset);
    setForm(
      asset
        ? {
            asset_tag: asset.asset_tag || "",
            name: asset.name || "",
            category: asset.category || "laptop",
            brand: asset.brand || "",
            model: asset.model || "",
            serial_number: asset.serial_number || "",
            purchase_cost: asset.purchase_cost ? String(asset.purchase_cost) : "",
          }
        : { asset_tag: "", name: "", category: "laptop", brand: "", model: "", serial_number: "", purchase_cost: "" }
    );
    setShowModal(true);
  };

  const saveAsset = async (e) => {
    e.preventDefault();
    const tag = (form.asset_tag || "").trim().toUpperCase();
    const name = (form.name || "").trim();
    if (tag.length < 2 || name.length < 2) {
      showToast("Asset tag and asset name cannot be blank or spaces only.", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...form,
        asset_tag: tag,
        name,
        brand: (form.brand || "").trim(),
        model: (form.model || "").trim(),
        serial_number: (form.serial_number || "").trim(),
        purchase_cost: form.purchase_cost ? Number(form.purchase_cost) : null,
      };
      if (editingAsset) {
        await api.put(`/assets/${editingAsset.id}`, payload);
        showToast("Asset updated.");
      } else {
        await api.post("/assets", payload);
        showToast("Asset registered.");
      }
      setShowModal(false);
      loadAssets();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignEmpId) return;
    setBusy(true);
    try {
      await api.post(`/assets/${assignTarget.id}/assign`, { employee_id: Number(assignEmpId) });
      showToast("Asset assigned.");
      setAssignTarget(null);
      setAssignEmpId("");
      loadAssets();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleReturn = async (assetId) => {
    setBusy(true);
    try {
      await api.post(`/assets/${assetId}/return`, { return_condition: "good" });
      showToast("Asset marked as returned.");
      loadAssets();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const openHistory = async (asset) => {
    setHistoryTarget(asset);
    setHistoryRows([]);
    try {
      const { data } = await api.get(`/assets/${asset.id}/history`);
      setHistoryRows(data.items || []);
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
            <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={() => openAssetModal(null)}>
              <Plus size={16} /> Add Asset
            </button>
          )
        }
      >
        <div className="hrms-segmented-bar" style={{ maxWidth: 320 }}>
          <div className="flex-grow-1">
            <input
              type="search"
              className="form-control form-control-sm"
              placeholder="Search asset tag or name..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </PageHeader>

      <DataTable
        loading={loading}
        data={assets}
        pagination={pagination}
        onPageChange={setPage}
        exportFilename="company_assets.csv"
        columns={[
          { header: "Tag", accessor: "asset_tag", render: (r) => <span className="fw-semibold text-brand">{r.asset_tag}</span> },
          { header: "Asset Name", accessor: "name", render: (r) => <div><div className="fw-semibold">{r.name}</div><div className="text-muted small">{r.brand} {r.model}</div></div> },
          { header: "Category", accessor: "category" },
          { header: "Assigned To", accessor: "assigned_to_name", render: (r) => r.assigned_to_name || "—" },
          { header: "Condition", accessor: "condition_status" },
          { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          ...(canManage
            ? [
                {
                  header: "Actions",
                  align: "right",
                  sortable: false,
                  render: (r) => (
                    <div className="d-inline-flex gap-1">
                      <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-2" disabled={busy} onClick={() => openAssetModal(r)} title="Edit Asset">
                        <Edit3 size={14} />
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-2" disabled={busy} onClick={() => openHistory(r)} title="Assignment History">
                        <History size={14} />
                      </button>
                      {r.status === "available" ? (
                        <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-2 d-inline-flex align-items-center gap-1" disabled={busy} onClick={() => { setAssignTarget(r); setAssignEmpId(""); }}>
                          <UserPlus size={14} /> Assign
                        </button>
                      ) : r.status === "assigned" ? (
                        <button type="button" className="btn btn-sm btn-outline-warning rounded-pill px-2 d-inline-flex align-items-center gap-1" disabled={busy} onClick={() => handleReturn(r.id)}>
                          <RotateCcw size={14} /> Return
                        </button>
                      ) : null}
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />

      <ModalDialog show={showModal} title={editingAsset ? "Edit Asset" : "Add New Asset"} size="md" onClose={() => setShowModal(false)}>
        <form onSubmit={saveAsset} className="d-flex flex-column gap-3">
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Asset Tag *</label><input required disabled={Boolean(editingAsset)} className="form-control form-control-sm" value={form.asset_tag} onChange={(e) => setForm({ ...form, asset_tag: e.target.value })} placeholder="AST-LP-009" /></div>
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
            <div className="col-4"><label className="form-label small fw-semibold">Cost (₹)</label><input type="number" min="0" className="form-control form-control-sm" value={form.purchase_cost} onChange={(e) => setForm({ ...form, purchase_cost: e.target.value })} /></div>
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Saving..." : editingAsset ? "Save Changes" : "Save Asset"}</button>
          </div>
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
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setAssignTarget(null)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Assigning..." : "Confirm Assignment"}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog show={Boolean(historyTarget)} title={`Assignment History — ${historyTarget?.asset_tag || ""}`} size="md" onClose={() => setHistoryTarget(null)}>
        <DataTable
          data={historyRows}
          columns={[
            { header: "Employee", accessor: "employee_name" },
            { header: "Assigned At", accessor: "assigned_at", render: (r) => r.assigned_at?.slice(0, 10) || "—" },
            { header: "Returned At", accessor: "returned_at", render: (r) => r.returned_at?.slice(0, 10) || "—" },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </ModalDialog>
    </div>
  );
}
