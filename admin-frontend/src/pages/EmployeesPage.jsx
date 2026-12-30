import React, { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Edit3, Eye, LayoutGrid, List, Plus, Search, UserCheck, UserX } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AuthAvatar from "../components/AuthAvatar";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

const PHONE_PATTERN = /^\d{10}$/;

export default function EmployeesPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState("cards");
  const [employees, setEmployees] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, per_page: 20, total: 0, pages: 1, has_next: false, has_prev: false });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get("search") || "");
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);

  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [branches, setBranches] = useState([]);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, reset, formState: { errors } } = useForm();
  const canWrite = hasRole("company_admin", "hr_manager");
  const abortRef = useRef(null);

  useEffect(() => {
    const spSearch = searchParams.get("search") || "";
    const spStatus = searchParams.get("status") || "";
    if (spSearch !== search) {
      setSearch(spSearch);
      setDebouncedSearch(spSearch);
      setPage(1);
    }
    if (spStatus && spStatus !== statusFilter) {
      setStatusFilter(spStatus);
      setPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    Promise.all([
      api.get("/departments?per_page=100"),
      api.get("/designations?per_page=100"),
      api.get("/branches?per_page=100"),
    ])
      .then(([d1, d2, d3]) => {
        setDepartments(d1.data.items || []);
        setDesignations(d2.data.items || []);
        setBranches(d3.data.items || []);
      })
      .catch(() => {});
  }, []);

  const loadEmployees = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: perPage });
      if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());
      if (deptFilter) params.append("department_id", deptFilter);
      if (statusFilter) params.append("status", statusFilter);
      const { data } = await api.get(`/employees?${params.toString()}`, { signal: ctrl.signal });
      setEmployees(data.items || []);
      setPagination(data.pagination || { page: 1, per_page: perPage, total: 0, pages: 1, has_next: false, has_prev: false });
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, perPage, debouncedSearch, deptFilter, statusFilter, showToast]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const openCreateModal = () => {
    setEditingEmp(null);
    reset({
      first_name: "",
      last_name: "",
      email: "",
      phone: "",
      department_id: "",
      designation_id: "",
      branch_id: "",
      reporting_manager_id: "",
      joining_date: new Date().toISOString().slice(0, 10),
      employment_type: "full_time",
      employment_status: "active",
      work_location: "Office",
      roles: "employee",
    });
    setShowFormModal(true);
  };

  const openEditModal = (emp) => {
    setEditingEmp(emp);
    reset({
      first_name: emp.first_name,
      last_name: emp.last_name,
      email: emp.email,
      phone: emp.phone || "",
      department_id: emp.department_id || "",
      designation_id: emp.designation_id || "",
      branch_id: emp.branch_id || "",
      reporting_manager_id: emp.reporting_manager_id || "",
      joining_date: emp.joining_date || "",
      employment_type: emp.employment_type,
      employment_status: emp.employment_status,
      work_location: emp.work_location || "Office",
    });
    setShowFormModal(true);
  };

  const onSubmit = async (values) => {
    const first_name = (values.first_name || "").trim();
    const last_name = (values.last_name || "").trim();
    const email = (values.email || "").trim();
    const phone = (values.phone || "").trim();
    if (!first_name || !last_name || !email || !PHONE_PATTERN.test(phone)) {
      showToast("First name, last name, email, and a 10-digit phone number are required.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...values,
        first_name,
        last_name,
        email,
        phone,
        work_location: (values.work_location || "").trim() || "Office",
        department_id: values.department_id ? Number(values.department_id) : null,
        designation_id: values.designation_id ? Number(values.designation_id) : null,
        branch_id: values.branch_id ? Number(values.branch_id) : null,
        reporting_manager_id: values.reporting_manager_id ? Number(values.reporting_manager_id) : null,
      };
      if (editingEmp) {
        delete payload.roles;
        await api.put(`/employees/${editingEmp.id}`, payload);
        showToast("Employee updated successfully.");
      } else {
        payload.roles = [values.roles || "employee"];
        await api.post("/employees", payload);
        showToast("Employee added successfully.");
      }
      setShowFormModal(false);
      loadEmployees();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    setSaving(true);
    try {
      if (deactivateTarget.employment_status === "inactive") {
        await api.put(`/employees/${deactivateTarget.id}`, { employment_status: "active" });
        showToast(`${deactivateTarget.full_name} reactivated.`);
      } else {
        await api.delete(`/employees/${deactivateTarget.id}`);
        showToast(`${deactivateTarget.full_name} deactivated.`);
      }
      setDeactivateTarget(null);
      loadEmployees();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { header: "Employee ID", accessor: "employee_code", render: (r) => <span className="fw-semibold text-brand">{r.employee_code}</span> },
    {
      header: "Name",
      accessor: "full_name",
      render: (r) => (
        <div>
          <div className="fw-semibold">{r.full_name}</div>
          <div className="text-muted small">{r.email}</div>
        </div>
      ),
    },
    { header: "Phone", accessor: "phone" },
    { header: "Department", accessor: "department_name" },
    { header: "Designation", accessor: "designation_title" },
    { header: "Branch", accessor: "branch_name" },
    { header: "Status", accessor: "employment_status", render: (r) => <StatusBadge status={r.employment_status} /> },
    {
      header: "Actions",
      sortable: false,
      align: "right",
      render: (r) => (
        <div className="btn-group btn-group-sm">
          <button type="button" className="btn btn-outline-secondary" title="View Profile" onClick={() => navigate(`/employees/${r.id}`)}>
            <Eye size={14} />
          </button>
          {canWrite && (
            <>
              <button type="button" className="btn btn-outline-primary" title="Edit" onClick={() => openEditModal(r)}>
                <Edit3 size={14} />
              </button>
              <button
                type="button"
                className={`btn ${r.employment_status === "inactive" ? "btn-outline-success" : "btn-outline-danger"}`}
                title={r.employment_status === "inactive" ? "Reactivate" : "Deactivate"}
                onClick={() => setDeactivateTarget(r)}
              >
                {r.employment_status === "inactive" ? <UserCheck size={14} /> : <UserX size={14} />}
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="People Directory"
        title="Our Employees"
        subtitle="Browse team profiles, filter by department or status, and manage staff records."
        actions={
          <div className="d-flex gap-2">
            <div className="btn-group btn-group-sm">
              <button type="button" className={`btn ${viewMode === "cards" ? "btn-accent-purple" : "btn-light"}`} onClick={() => setViewMode("cards")} title="Card Grid View">
                <LayoutGrid size={15} />
              </button>
              <button type="button" className={`btn ${viewMode === "table" ? "btn-accent-purple" : "btn-light"}`} onClick={() => setViewMode("table")} title="Table View">
                <List size={15} />
              </button>
            </div>
            {canWrite && (
              <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={openCreateModal}>
                <Plus size={16} /> Add Employee
              </button>
            )}
          </div>
        }
      >
        <div className="hrms-segmented-bar">
          <div className="d-flex align-items-center px-2" style={{ flex: "1 1 180px", minWidth: 140 }}>
            <Search size={15} className="text-muted me-2 flex-shrink-0" />
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Search name, email, phone, or EMP code..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ flex: "1 1 140px", minWidth: 120 }}>
            <select
              className="form-select form-select-sm"
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ flex: "1 1 125px", minWidth: 110 }}>
            <select
              className="form-select form-select-sm"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="probation">Probation</option>
              <option value="on_leave">On Leave</option>
              <option value="inactive">Inactive</option>
              <option value="resigned">Resigned</option>
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm px-3"
            onClick={() => {
              setDebouncedSearch(search);
              setPage(1);
            }}
          >
            Search
          </button>
        </div>
      </PageHeader>

      {viewMode === "cards" ? (
        <div className="d-flex flex-column gap-3">
          <div className="row g-3">
            {loading ? (
              <div className="col-12 text-center py-5 text-muted">
                <div className="spinner-border spinner-border-sm text-primary me-2" /> Loading employees...
              </div>
            ) : employees.length === 0 ? (
              <div className="col-12 text-center py-5 text-muted">No employees match your filter.</div>
            ) : (
              employees.map((emp) => (
                <div key={emp.id} className="col-sm-6 col-lg-4 col-xl-3">
                  <div className="hrms-profile-card h-100 d-flex flex-column justify-content-between">
                    <div>
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-semibold text-muted">{emp.employee_code}</span>
                        <StatusBadge status={emp.employment_status} />
                      </div>
                      <AuthAvatar
                        employeeId={emp.id}
                        avatarUrl={emp.avatar_url}
                        firstName={emp.first_name}
                        lastName={emp.last_name}
                        size={64}
                        className="mx-auto mb-3"
                      />
                      <h6 className="fw-bold mb-0">{emp.full_name}</h6>
                      <div className="text-brand small fw-semibold mb-1">{emp.designation_title || "Team Member"}</div>
                      <div className="text-muted small mb-2">{emp.department_name || "General"} • {emp.branch_name || "HQ"}</div>
                      <div className="text-muted text-truncate" style={{ fontSize: "0.78rem" }}>{emp.email}</div>
                      {emp.phone && <div className="text-muted" style={{ fontSize: "0.76rem" }}>{emp.phone}</div>}
                    </div>
                    <div className="d-flex justify-content-center gap-2 mt-3 pt-3 border-top">
                      <button type="button" className="btn btn-sm btn-outline-primary flex-grow-1" onClick={() => navigate(`/employees/${emp.id}`)}>
                        View Profile
                      </button>
                      {canWrite && (
                        <>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openEditModal(emp)} title="Edit">
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${emp.employment_status === "inactive" ? "btn-outline-success" : "btn-outline-danger"}`}
                            onClick={() => setDeactivateTarget(emp)}
                            title={emp.employment_status === "inactive" ? "Reactivate" : "Deactivate"}
                          >
                            {emp.employment_status === "inactive" ? <UserCheck size={14} /> : <UserX size={14} />}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          {pagination && (
            <div className="hrms-card p-3 d-flex flex-wrap align-items-center justify-content-between gap-2 small">
              <span className="text-muted">
                Page <strong>{pagination.page}</strong> of <strong>{Math.max(1, pagination.pages || 1)}</strong> ({pagination.total} total)
              </span>
              <div className="btn-group btn-group-sm">
                <button type="button" className="btn btn-outline-secondary" disabled={!pagination.has_prev} onClick={() => setPage(pagination.page - 1)}>
                  Previous
                </button>
                <button type="button" className="btn btn-outline-secondary" disabled={!pagination.has_next} onClick={() => setPage(pagination.page + 1)}>
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={employees}
          loading={loading}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search name, email, phone, or EMP code..."
          pagination={pagination}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPerPage(sz);
            setPage(1);
          }}
          exportFilename="qorolabs_employees.csv"
        />
      )}

      <ModalDialog
        show={showFormModal}
        title={editingEmp ? `Edit Employee (${editingEmp.employee_code})` : "Add New Employee"}
        onClose={() => setShowFormModal(false)}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="row g-3" noValidate>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">First Name *</label>
            <input
              className={`form-control form-control-sm ${errors.first_name ? "is-invalid" : ""}`}
              {...register("first_name", {
                required: "First name is required",
                validate: (v) => Boolean(v && v.trim()) || "First name cannot be spaces only",
              })}
            />
            {errors.first_name && <div className="invalid-feedback">{errors.first_name.message}</div>}
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Last Name *</label>
            <input
              className={`form-control form-control-sm ${errors.last_name ? "is-invalid" : ""}`}
              {...register("last_name", {
                required: "Last name is required",
                validate: (v) => Boolean(v && v.trim()) || "Last name cannot be spaces only",
              })}
            />
            {errors.last_name && <div className="invalid-feedback">{errors.last_name.message}</div>}
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Work Email *</label>
            <input
              type="email"
              className={`form-control form-control-sm ${errors.email ? "is-invalid" : ""}`}
              {...register("email", {
                required: "Valid email is required",
                validate: (v) => Boolean(v && v.trim()) || "Email cannot be spaces only",
              })}
            />
            {errors.email && <div className="invalid-feedback">{errors.email.message}</div>}
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Phone (10 digits) *</label>
            <input
              type="tel"
              maxLength={10}
              placeholder="9845010100"
              className={`form-control form-control-sm ${errors.phone ? "is-invalid" : ""}`}
              {...register("phone", {
                required: "10-digit phone number is required",
                validate: (v) => PHONE_PATTERN.test((v || "").trim()) || "Enter exactly 10 digits (0-9 only).",
              })}
            />
            {errors.phone && <div className="invalid-feedback">{errors.phone.message}</div>}
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Department</label>
            <select className="form-select form-select-sm" {...register("department_id")}>
              <option value="">Select...</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Designation</label>
            <select className="form-select form-select-sm" {...register("designation_id")}>
              <option value="">Select...</option>
              {designations.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Branch</label>
            <select className="form-select form-select-sm" {...register("branch_id")}>
              <option value="">Select...</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Joining Date *</label>
            <input type="date" className="form-control form-control-sm" {...register("joining_date", { required: true })} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Employment Type</label>
            <select className="form-select form-select-sm" {...register("employment_type")}>
              <option value="full_time">Full Time</option>
              <option value="part_time">Part Time</option>
              <option value="contract">Contract</option>
              <option value="intern">Intern</option>
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Status</label>
            <select className="form-select form-select-sm" {...register("employment_status")}>
              <option value="active">Active</option>
              <option value="probation">Probation</option>
              <option value="on_leave">On Leave</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          {!editingEmp && (
            <div className="col-md-6">
              <label className="form-label small fw-semibold">System Role</label>
              <select className="form-select form-select-sm" {...register("roles")}>
                <option value="employee">Employee</option>
                <option value="manager">Manager / Team Lead</option>
                <option value="hr_manager">HR Manager</option>
                <option value="payroll_finance">Payroll / Finance</option>
                <option value="company_admin">Company Admin</option>
              </select>
            </div>
          )}
          <div className="col-12 d-flex justify-content-end gap-2 mt-3">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowFormModal(false)} disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? "Saving..." : "Save Employee"}</button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        show={Boolean(deactivateTarget)}
        title={deactivateTarget?.employment_status === "inactive" ? "Reactivate Employee" : "Deactivate Employee"}
        message={
          deactivateTarget?.employment_status === "inactive"
            ? `Reactivate ${deactivateTarget?.full_name} (${deactivateTarget?.employee_code})? Their account will be re-enabled.`
            : `Are you sure you want to deactivate ${deactivateTarget?.full_name} (${deactivateTarget?.employee_code})? Their user login will also be disabled.`
        }
        confirmText={deactivateTarget?.employment_status === "inactive" ? "Reactivate" : "Deactivate"}
        variant={deactivateTarget?.employment_status === "inactive" ? "success" : "danger"}
        onConfirm={handleDeactivate}
        onCancel={() => setDeactivateTarget(null)}
        loading={saving}
      />
    </div>
  );
}
