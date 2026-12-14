import React, { useEffect, useState } from "react";
import { Plus, Edit3 } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function OrganizationPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState("departments");
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});

  const loadAll = async () => {
    setLoading(true);
    try {
      const [d1, d2, d3] = await Promise.all([api.get("/departments"), api.get("/designations"), api.get("/branches")]);
      setDepartments(d1.data.items || []);
      setDesignations(d2.data.items || []);
      setBranches(d3.data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openModal = (item = null) => {
    setEditing(item);
    if (tab === "departments") {
      setForm(item ? { name: item.name, code: item.code, description: item.description || "" } : { name: "", code: "", description: "" });
    } else if (tab === "designations") {
      setForm(item ? { title: item.title, code: item.code, department_id: item.department_id || "", level: item.level || "" } : { title: "", code: "", department_id: "", level: "" });
    } else {
      setForm(item ? { name: item.name, code: item.code, city: item.city || "", country: item.country || "", is_headquarters: item.is_headquarters } : { name: "", code: "", city: "", country: "", is_headquarters: false });
    }
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const endpoint = `/${tab}`;
      const payload = { ...form };
      if (tab === "designations" && payload.department_id === "") payload.department_id = null;
      if (editing) {
        await api.put(`${endpoint}/${editing.id}`, payload);
        showToast("Updated successfully.");
      } else {
        await api.post(endpoint, payload);
        showToast("Created successfully.");
      }
      setShowModal(false);
      loadAll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const columnsMap = {
    departments: [
      { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
      { header: "Department Name", accessor: "name" },
      { header: "Active Staff", accessor: "employee_count" },
      { header: "Status", accessor: "is_active", render: (r) => <StatusBadge status={r.is_active ? "active" : "inactive"} /> },
      { header: "Actions", align: "right", sortable: false, render: (r) => <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openModal(r)}><Edit3 size={14} /></button> },
    ],
    designations: [
      { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
      { header: "Title", accessor: "title" },
      { header: "Department", accessor: "department_name" },
      { header: "Level", accessor: "level" },
      { header: "Status", accessor: "is_active", render: (r) => <StatusBadge status={r.is_active ? "active" : "inactive"} /> },
      { header: "Actions", align: "right", sortable: false, render: (r) => <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openModal(r)}><Edit3 size={14} /></button> },
    ],
    branches: [
      { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
      { header: "Branch Name", accessor: "name" },
      { header: "City", accessor: "city" },
      { header: "Country", accessor: "country" },
      { header: "HQ", accessor: "is_headquarters", render: (r) => (r.is_headquarters ? "Yes" : "No") },
      { header: "Actions", align: "right", sortable: false, render: (r) => <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openModal(r)}><Edit3 size={14} /></button> },
    ],
  };

  const activeData = tab === "departments" ? departments : tab === "designations" ? designations : branches;

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Company Hierarchy"
        title="Organization Structure"
        subtitle="Configure departments, job designations, and company branch offices."
        actions={
          <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={() => openModal(null)}>
            <Plus size={16} /> Add {tab.slice(0, -1)}
          </button>
        }
      />

      <ul className="nav nav-pills gap-2">
        {["departments", "designations", "branches"].map((t) => (
          <li className="nav-item" key={t}>
            <button type="button" className={`nav-link btn-sm text-capitalize ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>
              {t}
            </button>
          </li>
        ))}
      </ul>

      <DataTable columns={columnsMap[tab]} data={activeData} loading={loading} exportFilename={`${tab}.csv`} />

      <ModalDialog show={showModal} title={`${editing ? "Edit" : "Create"} ${tab.slice(0, -1)}`} size="md" onClose={() => setShowModal(false)}>
        <form onSubmit={handleSave} className="d-flex flex-column gap-3">
          {tab === "departments" && (
            <>
              <div><label className="form-label small fw-semibold">Name *</label><input required className="form-control form-control-sm" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><label className="form-label small fw-semibold">Code *</label><input required className="form-control form-control-sm" value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div><label className="form-label small fw-semibold">Description</label><textarea className="form-control form-control-sm" value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            </>
          )}
          {tab === "designations" && (
            <>
              <div><label className="form-label small fw-semibold">Title *</label><input required className="form-control form-control-sm" value={form.title || ""} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div><label className="form-label small fw-semibold">Code *</label><input required className="form-control form-control-sm" value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div>
                <label className="form-label small fw-semibold">Department</label>
                <select className="form-select form-select-sm" value={form.department_id || ""} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
                  <option value="">Any Department</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div><label className="form-label small fw-semibold">Level</label><input className="form-control form-control-sm" value={form.level || ""} onChange={(e) => setForm({ ...form, level: e.target.value })} placeholder="e.g., Senior, Manager" /></div>
            </>
          )}
          {tab === "branches" && (
            <>
              <div><label className="form-label small fw-semibold">Branch Name *</label><input required className="form-control form-control-sm" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><label className="form-label small fw-semibold">Code *</label><input required className="form-control form-control-sm" value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div className="row g-2">
                <div className="col-6"><label className="form-label small fw-semibold">City</label><input className="form-control form-control-sm" value={form.city || ""} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
                <div className="col-6"><label className="form-label small fw-semibold">Country</label><input className="form-control form-control-sm" value={form.country || ""} onChange={(e) => setForm({ ...form, country: e.target.value })} /></div>
              </div>
              <div className="form-check">
                <input className="form-check-input" type="checkbox" id="hqCheck" checked={Boolean(form.is_headquarters)} onChange={(e) => setForm({ ...form, is_headquarters: e.target.checked })} />
                <label className="form-check-label small" htmlFor="hqCheck">Headquarters</label>
              </div>
            </>
          )}
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm">Save</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
