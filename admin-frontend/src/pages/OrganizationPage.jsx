import React, { useCallback, useEffect, useState } from "react";
import { Edit3, Plus, Power } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

const PHONE_RE = /^\d{10}$/;

export default function OrganizationPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("departments");
  const [departments, setDepartments] = useState([]);
  const [allDepartments, setAllDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [branches, setBranches] = useState([]);
  const [summaryCounts, setSummaryCounts] = useState({ departments: 0, designations: 0, branches: 0 });
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [toggleTarget, setToggleTarget] = useState(null);

  const canManageHR = hasRole("company_admin", "hr_manager");
  const isAdmin = hasRole("company_admin");

  const loadCounts = useCallback(async () => {
    try {
      const [dRes, gRes, bRes] = await Promise.all([
        api.get("/departments?per_page=100"),
        api.get("/designations?per_page=1"),
        api.get("/branches?per_page=1"),
      ]);
      setAllDepartments(dRes.data.items || []);
      setSummaryCounts({
        departments: dRes.data.pagination?.total ?? (dRes.data.items || []).length,
        designations: gRes.data.pagination?.total ?? (gRes.data.items || []).length,
        branches: bRes.data.pagination?.total ?? (bRes.data.items || []).length,
      });
    } catch {
      // keep existing counts
    }
  }, []);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  const loadCurrentTab = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: 20 });
      if (search.trim()) params.append("search", search.trim());
      const { data } = await api.get(`/${tab}?${params.toString()}`);
      if (tab === "departments") setDepartments(data.items || []);
      else if (tab === "designations") setDesignations(data.items || []);
      else setBranches(data.items || []);
      setPagination(data.pagination || null);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [tab, page, search, showToast]);

  useEffect(() => {
    loadCurrentTab();
  }, [loadCurrentTab]);

  const openModal = (item = null) => {
    setEditing(item);
    if (tab === "departments") {
      setForm(item ? { name: item.name, code: item.code, description: item.description || "" } : { name: "", code: "", description: "" });
    } else if (tab === "designations") {
      setForm(item ? { title: item.title, code: item.code, department_id: item.department_id || "", level: item.level || "" } : { title: "", code: "", department_id: "", level: "" });
    } else {
      setForm(
        item
          ? { name: item.name, code: item.code, city: item.city || "", country: item.country || "India", phone: item.phone || "", is_headquarters: item.is_headquarters }
          : { name: "", code: "", city: "", country: "India", phone: "", is_headquarters: false }
      );
    }
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = { ...form };
    if (tab === "departments") {
      payload.name = (payload.name || "").trim();
      payload.code = (payload.code || "").trim().toUpperCase();
      payload.description = (payload.description || "").trim();
      if (payload.name.length < 2 || payload.code.length < 2) {
        showToast("Department name and code must be at least 2 non-space characters.", "error");
        return;
      }
    } else if (tab === "designations") {
      payload.title = (payload.title || "").trim();
      payload.code = (payload.code || "").trim().toUpperCase();
      payload.level = (payload.level || "").trim();
      if (payload.title.length < 2 || payload.code.length < 2) {
        showToast("Designation title and code must be at least 2 non-space characters.", "error");
        return;
      }
      if (payload.department_id === "") payload.department_id = null;
    } else {
      payload.name = (payload.name || "").trim();
      payload.code = (payload.code || "").trim().toUpperCase();
      payload.city = (payload.city || "").trim();
      payload.country = (payload.country || "").trim();
      payload.phone = (payload.phone || "").trim();
      if (payload.name.length < 2 || payload.code.length < 2) {
        showToast("Branch name and code must be at least 2 non-space characters.", "error");
        return;
      }
      if (payload.phone && !PHONE_RE.test(payload.phone)) {
        showToast("Branch phone number must be exactly 10 digits.", "error");
        return;
      }
    }

    setBusy(true);
    try {
      const endpoint = `/${tab}`;
      if (editing) {
        await api.put(`${endpoint}/${editing.id}`, payload);
        showToast("Updated successfully.");
      } else {
        await api.post(endpoint, payload);
        showToast("Created successfully.");
      }
      setShowModal(false);
      loadCurrentTab();
      loadCounts();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmToggleStatus = async () => {
    if (!toggleTarget) return;
    setBusy(true);
    try {
      if (toggleTarget.is_active) {
        await api.delete(`/${tab}/${toggleTarget.id}`);
        showToast("Deactivated successfully.");
      } else {
        await api.put(`/${tab}/${toggleTarget.id}`, { is_active: true });
        showToast("Reactivated successfully.");
      }
      setToggleTarget(null);
      loadCurrentTab();
      loadCounts();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const canModifyTab = tab === "branches" ? isAdmin : canManageHR;

  const renderActions = (r) => (
    <div className="btn-group btn-group-sm">
      {canModifyTab && (
        <button type="button" className="btn btn-outline-primary" disabled={busy} onClick={() => openModal(r)} title="Edit">
          <Edit3 size={14} />
        </button>
      )}
      {isAdmin && (
        <button
          type="button"
          className={`btn btn-outline-${r.is_active !== false ? "danger" : "success"}`}
          disabled={busy}
          onClick={() => setToggleTarget(r)}
          title={r.is_active !== false ? "Deactivate" : "Reactivate"}
        >
          <Power size={14} />
        </button>
      )}
    </div>
  );

  const columnsMap = {
    departments: [
      { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
      { header: "Department Name", accessor: "name" },
      { header: "Active Staff", accessor: "employee_count" },
      { header: "Status", accessor: "is_active", render: (r) => <StatusBadge status={r.is_active ? "active" : "inactive"} /> },
      ...(canManageHR || isAdmin ? [{ header: "Actions", align: "right", sortable: false, render: renderActions }] : []),
    ],
    designations: [
      { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
      { header: "Title", accessor: "title" },
      { header: "Department", accessor: "department_name" },
      { header: "Level", accessor: "level" },
      { header: "Status", accessor: "is_active", render: (r) => <StatusBadge status={r.is_active ? "active" : "inactive"} /> },
      ...(canManageHR || isAdmin ? [{ header: "Actions", align: "right", sortable: false, render: renderActions }] : []),
    ],
    branches: [
      { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
      { header: "Branch Name", accessor: "name" },
      { header: "City", accessor: "city" },
      { header: "Country", accessor: "country" },
      { header: "Phone", accessor: "phone", render: (r) => r.phone || "—" },
      { header: "HQ", accessor: "is_headquarters", render: (r) => (r.is_headquarters ? "Yes" : "No") },
      { header: "Status", accessor: "is_active", render: (r) => <StatusBadge status={r.is_active !== false ? "active" : "inactive"} /> },
      ...(isAdmin ? [{ header: "Actions", align: "right", sortable: false, render: renderActions }] : []),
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
          canModifyTab && (
            <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={() => openModal(null)}>
              <Plus size={16} /> Add {tab.slice(0, -1)}
            </button>
          )
        }
      />

      <div className="row g-3">
        {[
          { key: "departments", label: "Departments", pastel: "hrms-pastel-lilac" },
          { key: "designations", label: "Designations", pastel: "hrms-pastel-sky" },
          { key: "branches", label: "Branches", pastel: "hrms-pastel-mint" },
        ].map((card) => (
          <div className="col-4" key={card.key}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setTab(card.key);
                setSearch("");
                setPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setTab(card.key);
                  setSearch("");
                  setPage(1);
                }
              }}
              className={`hrms-kpi-card ${card.pastel}`}
            >
              <div className="small text-secondary fw-medium">{card.label}</div>
              <div className="fs-4 fw-bold hrms-heading">{summaryCounts[card.key]}</div>
            </div>
          </div>
        ))}
      </div>

      <ul className="nav nav-pills gap-2">
        {["departments", "designations", "branches"].map((t) => (
          <li className="nav-item" key={t}>
            <button
              type="button"
              className={`nav-link btn-sm text-capitalize ${tab === t ? "active" : ""}`}
              onClick={() => {
                setTab(t);
                setSearch("");
                setPage(1);
              }}
            >
              {t}
            </button>
          </li>
        ))}
      </ul>

      <DataTable
        columns={columnsMap[tab]}
        data={activeData}
        loading={loading}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder={`Search ${tab}...`}
        pagination={pagination}
        onPageChange={setPage}
        exportFilename={`${tab}.csv`}
      />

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
                  {allDepartments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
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
              <div>
                <label className="form-label small fw-semibold">Phone (10 digits)</label>
                <input className="form-control form-control-sm" maxLength={10} placeholder="8041238900" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="form-check">
                <input className="form-check-input" type="checkbox" id="hqCheck" checked={Boolean(form.is_headquarters)} onChange={(e) => setForm({ ...form, is_headquarters: e.target.checked })} />
                <label className="form-check-label small" htmlFor="hqCheck">Headquarters</label>
              </div>
            </>
          )}
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving..." : "Save"}</button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        show={Boolean(toggleTarget)}
        title={`${toggleTarget?.is_active !== false ? "Deactivate" : "Reactivate"} ${tab.slice(0, -1)}`}
        message={`Are you sure you want to ${toggleTarget?.is_active !== false ? "deactivate" : "reactivate"} "${toggleTarget?.name || toggleTarget?.title}"?`}
        confirmText={toggleTarget?.is_active !== false ? "Deactivate" : "Reactivate"}
        variant={toggleTarget?.is_active !== false ? "danger" : "success"}
        loading={busy}
        onCancel={() => setToggleTarget(null)}
        onConfirm={confirmToggleStatus}
      />
    </div>
  );
}
