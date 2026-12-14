import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import PageHeader from "../components/PageHeader";

export default function SettingsPage() {
  const { hasRole, setCompany } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("company");
  const [form, setForm] = useState({});
  const [holidays, setHolidays] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [holidayForm, setHolidayForm] = useState({ name: "", holiday_date: "", holiday_type: "public" });

  const isAdmin = hasRole("company_admin");

  const loadSettings = async () => {
    try {
      const { data } = await api.get("/settings");
      setForm(data.company || {});
      setHolidays(data.holidays || []);
      if (isAdmin) {
        const [uRes, aRes] = await Promise.all([api.get("/users?per_page=100"), api.get("/settings/audit-logs?per_page=50")]);
        setUsers(uRes.data.items || []);
        setAuditLogs(aRes.data.items || []);
      }
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const saveSettings = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put("/settings", form);
      setCompany(data.company);
      showToast("Company & attendance settings saved.");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const addHoliday = async (e) => {
    e.preventDefault();
    try {
      await api.post("/settings/holidays", holidayForm);
      showToast("Holiday added.");
      setHolidayForm({ name: "", holiday_date: "", holiday_type: "public" });
      loadSettings();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const deleteHoliday = async (id) => {
    try {
      await api.delete(`/settings/holidays/${id}`);
      showToast("Holiday removed.");
      loadSettings();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const updateUserRole = async (userId, newRole) => {
    try {
      await api.put(`/users/${userId}`, { roles: [newRole] });
      showToast("User role updated.");
      loadSettings();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Administration & Governance"
        title="Company Settings & Access Control"
        subtitle="Configure company profile, work week rules, holiday calendars, user roles, and security audit logs."
      />

      <ul className="nav nav-pills gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "company" ? "active" : ""}`} onClick={() => setTab("company")}>Company & Attendance Rules</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "holidays" ? "active" : ""}`} onClick={() => setTab("holidays")}>Company Holidays</button></li>
        {isAdmin && <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "users" ? "active" : ""}`} onClick={() => setTab("users")}>Users & Roles</button></li>}
        {isAdmin && <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "audit" ? "active" : ""}`} onClick={() => setTab("audit")}>Audit Logs</button></li>}
      </ul>

      {tab === "company" && (
        <form onSubmit={saveSettings} className="hrms-card p-4 row g-3">
          {isAdmin && (
            <>
              <div className="col-md-6"><label className="form-label small fw-semibold">Company Name</label><input className="form-control form-control-sm" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="col-md-3"><label className="form-label small fw-semibold">Currency</label><input className="form-control form-control-sm" value={form.currency || "INR"} onChange={(e) => setForm({ ...form, currency: e.target.value })} /></div>
              <div className="col-md-3"><label className="form-label small fw-semibold">Timezone</label><input className="form-control form-control-sm" value={form.timezone || ""} onChange={(e) => setForm({ ...form, timezone: e.target.value })} /></div>
            </>
          )}
          <div className="col-md-3"><label className="form-label small fw-semibold">Work Start Time</label><input className="form-control form-control-sm" value={form.work_start_time || "09:00"} onChange={(e) => setForm({ ...form, work_start_time: e.target.value })} /></div>
          <div className="col-md-3"><label className="form-label small fw-semibold">Work End Time</label><input className="form-control form-control-sm" value={form.work_end_time || "18:00"} onChange={(e) => setForm({ ...form, work_end_time: e.target.value })} /></div>
          <div className="col-md-3"><label className="form-label small fw-semibold">Late Grace (min)</label><input type="number" className="form-control form-control-sm" value={form.late_grace_minutes ?? 15} onChange={(e) => setForm({ ...form, late_grace_minutes: Number(e.target.value) })} /></div>
          <div className="col-md-3"><label className="form-label small fw-semibold">Overtime Threshold (min)</label><input type="number" className="form-control form-control-sm" value={form.overtime_threshold_minutes ?? 480} onChange={(e) => setForm({ ...form, overtime_threshold_minutes: Number(e.target.value) })} /></div>
          <div className="col-12">
            <button type="submit" className="btn btn-primary btn-sm px-4">Save Configuration</button>
          </div>
        </form>
      )}

      {tab === "holidays" && (
        <div className="hrms-card p-3 d-flex flex-column gap-3">
          <form onSubmit={addHoliday} className="row g-2 align-items-end">
            <div className="col-md-4"><label className="form-label small fw-semibold">Holiday Name</label><input required className="form-control form-control-sm" value={holidayForm.name} onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })} /></div>
            <div className="col-md-3"><label className="form-label small fw-semibold">Date</label><input type="date" required className="form-control form-control-sm" value={holidayForm.holiday_date} onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })} /></div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Type</label>
              <select className="form-select form-select-sm" value={holidayForm.holiday_type} onChange={(e) => setHolidayForm({ ...holidayForm, holiday_type: e.target.value })}>
                <option value="public">Public</option>
                <option value="company">Company</option>
              </select>
            </div>
            <div className="col-md-2"><button type="submit" className="btn btn-primary btn-sm w-100"><Plus size={14} /> Add</button></div>
          </form>
          <DataTable
            data={holidays}
            columns={[
              { header: "Date", accessor: "holiday_date" },
              { header: "Holiday", accessor: "name" },
              { header: "Type", accessor: "holiday_type" },
              { header: "Action", align: "right", sortable: false, render: (r) => <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => deleteHoliday(r.id)}><Trash2 size={14} /></button> },
            ]}
          />
        </div>
      )}

      {tab === "users" && isAdmin && (
        <DataTable
          data={users}
          columns={[
            { header: "Name", accessor: "full_name" },
            { header: "Email", accessor: "email" },
            { header: "Status", accessor: "is_active", render: (r) => <StatusBadge status={r.is_active ? "active" : "inactive"} /> },
            {
              header: "Role",
              sortable: false,
              render: (r) => (
                <select className="form-select form-select-sm" style={{ width: 170 }} value={r.primary_role} onChange={(e) => updateUserRole(r.id, e.target.value)}>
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
    </div>
  );
}
