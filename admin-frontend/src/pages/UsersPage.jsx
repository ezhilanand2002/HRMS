import React, { useCallback, useEffect, useRef, useState } from "react";
import { Edit2, Lock, Plus, ShieldCheck, Unlock, UserCheck, UserX } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState("accounts");
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [unlinkedEmployees, setUnlinkedEmployees] = useState([]);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [pagination, setPagination] = useState({ page: 1, per_page: 20, total: 0, pages: 1, has_next: false, has_prev: false });

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "employee",
    department_id: "",
    designation_id: "",
    employee_id: "",
    is_active: true,
    is_locked: false,
  });

  const abortRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    Promise.all([
      api.get("/roles"),
      api.get("/departments?per_page=100"),
      api.get("/designations?per_page=100"),
      api.get("/employees?per_page=200"),
    ])
      .then(([rRes, dRes, desRes, eRes]) => {
        setRoles(rRes.data.roles || []);
        setPermissions(rRes.data.permissions || []);
        setDepartments(dRes.data.items || []);
        setDesignations(desRes.data.items || []);
        setUnlinkedEmployees((eRes.data.items || []).filter((emp) => !emp.user_id));
      })
      .catch(() => {});
  }, []);

  const loadUsers = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: perPage });
      if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());
      if (roleFilter) params.append("role", roleFilter);
      if (statusFilter) params.append("status", statusFilter);
      if (deptFilter) params.append("department_id", deptFilter);
      const { data } = await api.get(`/users?${params.toString()}`, { signal: ctrl.signal });
      setUsers(data.items || []);
      setPagination(data.pagination || { page: 1, per_page: perPage, total: 0, pages: 1, has_next: false, has_prev: false });
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, perPage, debouncedSearch, roleFilter, statusFilter, deptFilter, showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreate = () => {
    setEditingUser(null);
    setForm({
      full_name: "",
      email: "",
      password: "",
      role: "employee",
      department_id: "",
      designation_id: "",
      employee_id: "",
      is_active: true,
      is_locked: false,
    });
    setShowModal(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setForm({
      full_name: u.full_name || "",
      email: u.email || "",
      password: "",
      role: u.primary_role || "employee",
      department_id: u.department_id || "",
      designation_id: u.designation_id || "",
      employee_id: u.employee_id || "",
      is_active: Boolean(u.is_active),
      is_locked: Boolean(u.is_locked),
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const cleanedName = form.full_name.trim();
    const cleanedEmail = form.email.trim();
    if (cleanedName.length < 2) {
      showToast("Full name must be at least 2 non-space characters.", "error");
      return;
    }
    if (!editingUser && (!cleanedEmail || !form.password || !form.password.trim() || form.password.length < 8)) {
      showToast("Valid email and an 8+ character password are required.", "error");
      return;
    }
    setSubmitting(true);
    try {
      if (editingUser) {
        const payload = {
          full_name: cleanedName,
          roles: [form.role],
          is_active: form.is_active,
          is_locked: form.is_locked,
          department_id: form.department_id ? Number(form.department_id) : null,
          designation_id: form.designation_id ? Number(form.designation_id) : null,
        };
        if (form.password) {
          if (form.password.length < 8 || !form.password.trim()) {
            showToast("New password must be at least 8 non-space characters.", "error");
            setSubmitting(false);
            return;
          }
          payload.password = form.password;
        }
        await api.put(`/users/${editingUser.id}`, payload);
        showToast("User account updated.");
      } else {
        await api.post("/users", {
          full_name: cleanedName,
          email: cleanedEmail,
          password: form.password,
          roles: [form.role],
          is_active: form.is_active,
          employee_id: form.employee_id ? Number(form.employee_id) : undefined,
          department_id: form.department_id ? Number(form.department_id) : undefined,
          designation_id: form.designation_id ? Number(form.designation_id) : undefined,
        });
        showToast("User account created.");
      }
      setShowModal(false);
      loadUsers();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const executeStatusChange = async () => {
    if (!confirmTarget) return;
    setSubmitting(true);
    try {
      const { userObj, field, value } = confirmTarget;
      await api.put(`/users/${userObj.id}`, { [field]: value });
      showToast(`User ${field === "is_active" ? (value ? "activated" : "deactivated") : (value ? "locked" : "unlocked")}.`);
      setConfirmTarget(null);
      loadUsers();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Access Control & Security"
        title="User Management"
        subtitle="Manage employee accounts, role assignments, departments, designations, and account status."
        actions={
          <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={openCreate}>
            <Plus size={14} /> Add User Account
          </button>
        }
      />

      <ul className="nav nav-pills gap-2">
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "accounts" ? "active" : ""}`} onClick={() => setTab("accounts")}>
            User Accounts ({pagination.total})
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "roles" ? "active" : ""}`} onClick={() => setTab("roles")}>
            Roles &amp; Permissions ({roles.length})
          </button>
        </li>
      </ul>

      {tab === "accounts" && (
        <DataTable
          loading={loading}
          data={users}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search by name, email, or Emp ID..."
          pagination={pagination}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPerPage(sz);
            setPage(1);
          }}
          exportFilename="users_export.csv"
          toolbarExtras={
            <div className="d-flex flex-wrap gap-2">
              <select
                className="form-select form-select-sm"
                style={{ width: 150 }}
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by role"
              >
                <option value="">All Roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.name}>{r.display_name}</option>
                ))}
              </select>
              <select
                className="form-select form-select-sm"
                style={{ width: 155 }}
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by department"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <select
                className="form-select form-select-sm"
                style={{ width: 130 }}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by status"
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="locked">Locked</option>
              </select>
            </div>
          }
          columns={[
            {
              header: "User",
              accessor: "full_name",
              render: (u) => (
                <div>
                  <div className="fw-semibold">{u.full_name}</div>
                  <div className="small text-muted">{u.email}</div>
                </div>
              ),
            },
            { header: "Emp Code", accessor: "employee_code", render: (u) => u.employee_code || "—" },
            {
              header: "Department / Role",
              accessor: "department_name",
              render: (u) => (
                <div className="small">
                  <div>{u.department_name || "—"}</div>
                  <div className="text-muted">{u.designation_title || "—"}</div>
                </div>
              ),
            },
            {
              header: "System Role",
              accessor: "primary_role",
              render: (u) => (
                <span className="badge bg-primary-subtle text-primary text-capitalize px-2 py-1">
                  {(u.primary_role || "employee").replace(/_/g, " ")}
                </span>
              ),
            },
            {
              header: "Status",
              accessor: "is_active",
              render: (u) => (
                <div className="d-flex flex-wrap gap-1">
                  <StatusBadge status={u.is_active ? "active" : "inactive"} />
                  {u.is_locked && <StatusBadge status="locked" />}
                </div>
              ),
            },
            {
              header: "Actions",
              align: "right",
              sortable: false,
              render: (u) => {
                const isSelf = currentUser?.id === u.id;
                return (
                  <div className="btn-group btn-group-sm">
                    <button type="button" className="btn btn-outline-secondary" onClick={() => openEdit(u)} title="Edit user, role & department">
                      <Edit2 size={14} />
                    </button>
                    {!isSelf && (
                      <>
                        <button
                          type="button"
                          className={`btn ${u.is_active ? "btn-outline-danger" : "btn-outline-success"}`}
                          title={u.is_active ? "Deactivate account" : "Activate account"}
                          onClick={() =>
                            setConfirmTarget({
                              userObj: u,
                              field: "is_active",
                              value: !u.is_active,
                              title: u.is_active ? "Deactivate User Account" : "Activate User Account",
                              message: u.is_active
                                ? `Deactivate ${u.full_name}? Their active sessions will be revoked immediately.`
                                : `Activate ${u.full_name}? They will be able to sign in again.`,
                              variant: u.is_active ? "danger" : "success",
                            })
                          }
                        >
                          {u.is_active ? <UserX size={14} /> : <UserCheck size={14} />}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline-warning"
                          title={u.is_locked ? "Unlock account" : "Lock account"}
                          onClick={() =>
                            setConfirmTarget({
                              userObj: u,
                              field: "is_locked",
                              value: !u.is_locked,
                              title: u.is_locked ? "Unlock User Account" : "Lock User Account",
                              message: u.is_locked
                                ? `Unlock ${u.full_name}'s account?`
                                : `Lock ${u.full_name}'s account immediately?`,
                              variant: "warning",
                            })
                          }
                        >
                          {u.is_locked ? <Unlock size={14} /> : <Lock size={14} />}
                        </button>
                      </>
                    )}
                  </div>
                );
              },
            },
          ]}
        />
      )}

      {tab === "roles" && (
        <div className="row g-3">
          {roles.map((r) => (
            <div key={r.id} className="col-md-6">
              <div className="hrms-card p-3 h-100">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <div className="d-flex align-items-center gap-2">
                    <div className="hrms-icon-box hrms-pastel-lilac text-brand" style={{ width: 34, height: 34 }}>
                      <ShieldCheck size={17} />
                    </div>
                    <h6 className="fw-bold mb-0">{r.display_name}</h6>
                  </div>
                  <span className="badge rounded-pill hrms-badge-lilac px-3 py-1">{r.name}</span>
                </div>
                <p className="small text-muted mb-2">{r.description || "System RBAC role"}</p>
                <div className="d-flex flex-wrap gap-1">
                  {(r.permissions || []).length === 0 ? (
                    <span className="small text-muted">Enforced via API role guards</span>
                  ) : (
                    r.permissions.map((p) => (
                      <span key={p} className="badge rounded-pill bg-light text-dark border" style={{ fontSize: "0.7rem" }}>
                        {p}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          ))}
          {permissions.length > 0 && (
            <div className="col-12">
              <div className="hrms-card p-3">
                <h6 className="fw-bold mb-2">Registered Permission Catalog ({permissions.length})</h6>
                <div className="d-flex flex-wrap gap-1">
                  {permissions.map((p) => (
                    <span key={p.id} className="badge rounded-pill hrms-badge-lilac" style={{ fontSize: "0.72rem" }}>
                      {p.module}: {p.code}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <ModalDialog show={showModal} title={editingUser ? `Manage User — ${editingUser.full_name}` : "Create User Account"} onClose={() => setShowModal(false)}>
        <form onSubmit={handleSave} className="row g-3">
          {!editingUser && unlinkedEmployees.length > 0 && (
            <div className="col-12">
              <label className="form-label small fw-semibold">Link Existing Employee Profile (Optional — avoids duplicate employee records)</label>
              <select
                className="form-select"
                value={form.employee_id}
                onChange={(e) => {
                  const eid = e.target.value;
                  const emp = unlinkedEmployees.find((x) => String(x.id) === eid);
                  setForm((f) => ({
                    ...f,
                    employee_id: eid,
                    full_name: emp ? emp.full_name : f.full_name,
                    email: emp ? emp.email : f.email,
                    department_id: emp?.department_id || f.department_id,
                    designation_id: emp?.designation_id || f.designation_id,
                  }));
                }}
              >
                <option value="">Create standalone user account</option>
                {unlinkedEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employee_code} — {emp.full_name} ({emp.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="col-md-6">
            <label className="form-label small fw-semibold">Full Name *</label>
            <input
              type="text"
              required
              className="form-control"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Work Email *</label>
            <input
              type="email"
              required
              disabled={Boolean(editingUser)}
              className="form-control"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">System Role *</label>
            <select className="form-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {roles.map((r) => (
                <option key={r.id} value={r.name}>{r.display_name}</option>
              ))}
            </select>
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">{editingUser ? "Reset Password (Optional)" : "Temporary Password *"}</label>
            <input
              type="password"
              required={!editingUser}
              minLength={8}
              className="form-control"
              placeholder={editingUser ? "Leave blank to keep unchanged" : "Min 8 characters"}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          {(editingUser?.employee_id || form.employee_id) && (
            <>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Department</label>
                <select className="form-select" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
                  <option value="">Unassigned</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Designation</label>
                <select className="form-select" value={form.designation_id} onChange={(e) => setForm({ ...form, designation_id: e.target.value })}>
                  <option value="">Unassigned</option>
                  {designations.map((d) => (
                    <option key={d.id} value={d.id}>{d.title}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div className="col-12 d-flex justify-content-end gap-2 mt-3">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowModal(false)} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
              {submitting ? "Saving..." : editingUser ? "Save Changes" : "Create Account"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        show={Boolean(confirmTarget)}
        title={confirmTarget?.title}
        message={confirmTarget?.message}
        variant={confirmTarget?.variant || "danger"}
        loading={submitting}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={executeStatusChange}
      />
    </div>
  );
}
