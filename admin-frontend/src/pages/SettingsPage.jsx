import React, { useCallback, useEffect, useState } from "react";
import { Edit3, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

const PHONE_RE = /^\d{10}$/;

export default function SettingsPage() {
  const navigate = useNavigate();
  const { hasRole, setCompany } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("company");
  const [form, setForm] = useState({});
  const [holidays, setHolidays] = useState([]);
  const [holidaysPagination, setHolidaysPagination] = useState(null);
  const [holidayPage, setHolidayPage] = useState(1);
  const [users, setUsers] = useState([]);
  const [usersPagination, setUsersPagination] = useState(null);
  const [userPage, setUserPage] = useState(1);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditPagination, setAuditPagination] = useState(null);
  const [auditPage, setAuditPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const [holidayForm, setHolidayForm] = useState({ name: "", holiday_date: "", holiday_type: "public" });
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [deleteHolidayTarget, setDeleteHolidayTarget] = useState(null);

  const isAdmin = hasRole("company_admin");

  const loadSettings = useCallback(async () => {
    try {
      const [{ data }, hRes] = await Promise.all([
        api.get("/settings"),
        api.get(`/settings/holidays?page=${holidayPage}&per_page=25`),
      ]);
      setForm(data.company || {});
      setHolidays(hRes.data.items || []);
      setHolidaysPagination(hRes.data.pagination || null);

      if (isAdmin) {
        const [uRes, aRes] = await Promise.all([
          api.get(`/users?page=${userPage}&per_page=20`),
          api.get(`/settings/audit-logs?page=${auditPage}&per_page=25`),
        ]);
        setUsers(uRes.data.items || []);
        setUsersPagination(uRes.data.pagination || null);
        setAuditLogs(aRes.data.items || []);
        setAuditPagination(aRes.data.pagination || null);
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    }
  }, [holidayPage, userPage, auditPage, isAdmin, showToast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const saveSettings = async (e) => {
    e.preventDefault();
    const cleaned = { ...form };
    if (isAdmin) {
      cleaned.name = (cleaned.name || "").trim();
      if (cleaned.name.length < 2) {
        showToast("Company name cannot be blank or spaces only.", "error");
        return;
      }
      if (cleaned.phone && !PHONE_RE.test(String(cleaned.phone).trim())) {
        showToast("Company phone must be exactly 10 digits.", "error");
        return;
      }
      if (cleaned.phone) cleaned.phone = String(cleaned.phone).trim();
    }
    setBusy(true);
    try {
      const { data } = await api.put("/settings", cleaned);
      setCompany(data.company);
      setForm(data.company || {});
      showToast("Company & attendance settings saved.");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const addHoliday = async (e) => {
    e.preventDefault();
    const name = (holidayForm.name || "").trim();
    if (name.length < 2) {
      showToast("Holiday name cannot be blank or spaces only.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/settings/holidays", { ...holidayForm, name });
      showToast("Holiday added.");
      setHolidayForm({ name: "", holiday_date: "", holiday_type: "public" });
      loadSettings();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const saveHolidayEdit = async (e) => {
    e.preventDefault();
    if (!editingHoliday) return;
    const name = (editingHoliday.name || "").trim();
    if (name.length < 2) {
      showToast("Holiday name cannot be blank or spaces only.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.put(`/settings/holidays/${editingHoliday.id}`, {
        name,
        holiday_date: editingHoliday.holiday_date,
        holiday_type: editingHoliday.holiday_type,
      });
      showToast("Holiday updated.");
      setEditingHoliday(null);
      loadSettings();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteHoliday = async () => {
    if (!deleteHolidayTarget) return;
    setBusy(true);
    try {
      await api.delete(`/settings/holidays/${deleteHolidayTarget.id}`);
      showToast("Holiday removed.");
      setDeleteHolidayTarget(null);
      loadSettings();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const updateUserRole = async (userId, newRole) => {
    setBusy(true);
    try {
      await api.put(`/users/${userId}`, { roles: [newRole] });
      showToast("User role updated.");
      loadSettings();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Administration & Governance"
        title="Company Settings & Access Control"
        subtitle="Configure company profile, work week rules, holiday calendars, user roles, and security audit logs."
        actions={
          isAdmin && (
            <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1" onClick={() => navigate("/users")}>
              <ExternalLink size={14} /> Open User Management
            </button>
          )
        }
      />

      <ul className="nav nav-pills flex-wrap gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "company" ? "active" : ""}`} onClick={() => setTab("company")}>Company & Attendance Rules</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "holidays" ? "active" : ""}`} onClick={() => setTab("holidays")}>Company Holidays</button></li>
        {isAdmin && <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "users" ? "active" : ""}`} onClick={() => setTab("users")}>Users & Roles</button></li>}
        {isAdmin && <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "audit" ? "active" : ""}`} onClick={() => setTab("audit")}>Audit Logs</button></li>}
      </ul>

      {tab === "company" && (
        <form onSubmit={saveSettings} className="hrms-card p-4 row g-3">
          {isAdmin && (
            <>
              <div className="col-md-5"><label className="form-label small fw-semibold">Company Name *</label><input required className="form-control form-control-sm" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="col-md-3"><label className="form-label small fw-semibold">Phone (10 digits)</label><input maxLength={10} className="form-control form-control-sm" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="col-md-2"><label className="form-label small fw-semibold">Currency</label><input className="form-control form-control-sm" value={form.currency || "INR"} onChange={(e) => setForm({ ...form, currency: e.target.value })} /></div>
              <div className="col-md-2"><label className="form-label small fw-semibold">Timezone</label><input className="form-control form-control-sm" value={form.timezone || "Asia/Kolkata"} onChange={(e) => setForm({ ...form, timezone: e.target.value })} /></div>
            </>
          )}
          <div className="col-md-3"><label className="form-label small fw-semibold">Work Start Time</label><input className="form-control form-control-sm" value={form.work_start_time || "09:00"} onChange={(e) => setForm({ ...form, work_start_time: e.target.value })} /></div>
          <div className="col-md-3"><label className="form-label small fw-semibold">Work End Time</label><input className="form-control form-control-sm" value={form.work_end_time || "18:00"} onChange={(e) => setForm({ ...form, work_end_time: e.target.value })} /></div>
          <div className="col-md-3"><label className="form-label small fw-semibold">Late Grace (min)</label><input type="number" min="0" className="form-control form-control-sm" value={form.late_grace_minutes ?? 15} onChange={(e) => setForm({ ...form, late_grace_minutes: Number(e.target.value) })} /></div>
          <div className="col-md-3"><label className="form-label small fw-semibold">Overtime Threshold (min)</label><input type="number" min="0" className="form-control form-control-sm" value={form.overtime_threshold_minutes ?? 480} onChange={(e) => setForm({ ...form, overtime_threshold_minutes: Number(e.target.value) })} /></div>
          <div className="col-12">
            <button type="submit" className="btn btn-primary btn-sm px-4" disabled={busy}>
              {busy ? "Saving..." : "Save Configuration"}
            </button>
          </div>
        </form>
      )}

      {tab === "holidays" && (
        <div className="hrms-card p-3 d-flex flex-column gap-3">
          <form onSubmit={addHoliday} className="row g-2 align-items-end">
            <div className="col-md-4"><label className="form-label small fw-semibold">Holiday Name *</label><input required className="form-control form-control-sm" value={holidayForm.name} onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })} /></div>
            <div className="col-md-3"><label className="form-label small fw-semibold">Date *</label><input type="date" required className="form-control form-control-sm" value={holidayForm.holiday_date} onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })} /></div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Type</label>
              <select className="form-select form-select-sm" value={holidayForm.holiday_type} onChange={(e) => setHolidayForm({ ...holidayForm, holiday_type: e.target.value })}>
                <option value="public">Public</option>
                <option value="company">Company</option>
                <option value="optional">Optional</option>
              </select>
            </div>
            <div className="col-md-2"><button type="submit" className="btn btn-primary btn-sm w-100" disabled={busy}><Plus size={14} /> Add</button></div>
          </form>
          <DataTable
            data={holidays}
            pagination={holidaysPagination}
            onPageChange={setHolidayPage}
            exportFilename="company_holidays.csv"
            columns={[
              { header: "Date", accessor: "holiday_date" },
              { header: "Holiday", accessor: "name" },
              { header: "Type", accessor: "holiday_type", render: (r) => <span className="text-capitalize">{r.holiday_type}</span> },
              {
                header: "Actions",
                align: "right",
                sortable: false,
                render: (r) => (
                  <div className="d-inline-flex gap-1">
                    <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-2" disabled={busy} onClick={() => setEditingHoliday({ ...r })} title="Edit Holiday">
                      <Edit3 size={14} />
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-danger rounded-pill px-2" disabled={busy} onClick={() => setDeleteHolidayTarget(r)} title="Delete Holiday">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {tab === "users" && isAdmin && (
        <DataTable
          data={users}
          pagination={usersPagination}
          onPageChange={setUserPage}
          exportFilename="users_roles.csv"
          columns={[
            { header: "Name", accessor: "full_name" },
            { header: "Email", accessor: "email" },
            { header: "Status", accessor: "is_active", render: (r) => <StatusBadge status={r.is_active ? "active" : "inactive"} /> },
            {
              header: "Role",
              sortable: false,
              render: (r) => (
                <select className="form-select form-select-sm" style={{ width: 170 }} disabled={busy} value={r.primary_role} onChange={(e) => updateUserRole(r.id, e.target.value)}>
                  <option value="company_admin">Company Admin</option>
                  <option value="hr_manager">HR Manager</option>
                  <option value="manager">Manager / Team Lead</option>
                  <option value="payroll_finance">Payroll / Finance</option>
                  <option value="employee">Employee</option>
                </select>
              ),
            },
          ]}
        />
      )}

      {tab === "audit" && isAdmin && (
        <DataTable
          data={auditLogs}
          pagination={auditPagination}
          onPageChange={setAuditPage}
          exportFilename="audit_logs.csv"
          columns={[
            { header: "Timestamp", accessor: "created_at", render: (r) => r.created_at?.replace("T", " ").slice(0, 19) },
            { header: "User", accessor: "user_name" },
            { header: "Module", accessor: "module" },
            { header: "Action", accessor: "action" },
            { header: "Entity", accessor: "entity_type" },
          ]}
        />
      )}

      <ModalDialog show={Boolean(editingHoliday)} title="Edit Holiday" size="sm" onClose={() => setEditingHoliday(null)}>
        {editingHoliday && (
          <form onSubmit={saveHolidayEdit} className="d-flex flex-column gap-3">
            <div><label className="form-label small fw-semibold">Holiday Name *</label><input required className="form-control form-control-sm" value={editingHoliday.name} onChange={(e) => setEditingHoliday({ ...editingHoliday, name: e.target.value })} /></div>
            <div><label className="form-label small fw-semibold">Date *</label><input type="date" required className="form-control form-control-sm" value={editingHoliday.holiday_date} onChange={(e) => setEditingHoliday({ ...editingHoliday, holiday_date: e.target.value })} /></div>
            <div>
              <label className="form-label small fw-semibold">Type</label>
              <select className="form-select form-select-sm" value={editingHoliday.holiday_type} onChange={(e) => setEditingHoliday({ ...editingHoliday, holiday_type: e.target.value })}>
                <option value="public">Public</option>
                <option value="company">Company</option>
                <option value="optional">Optional</option>
              </select>
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setEditingHoliday(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving..." : "Save Holiday"}</button>
            </div>
          </form>
        )}
      </ModalDialog>

      <ConfirmModal
        show={Boolean(deleteHolidayTarget)}
        title="Delete Holiday"
        message={`Remove "${deleteHolidayTarget?.name}" (${deleteHolidayTarget?.holiday_date}) from the company holiday calendar?`}
        confirmText="Delete"
        loading={busy}
        onCancel={() => setDeleteHolidayTarget(null)}
        onConfirm={confirmDeleteHoliday}
      />
    </div>
  );
}
