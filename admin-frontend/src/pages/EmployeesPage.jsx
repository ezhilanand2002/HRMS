import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, Edit3, LayoutGrid, List, Plus, Search, UserX } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function EmployeesPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState("cards"); // 'cards' ("Our Employees" grid) or 'table'
  const [employees, setEmployees] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get("search") || "");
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

  useEffect(() => {
    Promise.all([api.get("/departments"), api.get("/designations"), api.get("/branches")])
      .then(([d1, d2, d3]) => {
        setDepartments(d1.data.items || []);
        setDesignations(d2.data.items || []);
        setBranches(d3.data.items || []);
      })
      .catch(() => {});
  }, []);

  const loadEmployees = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: perPage });
      if (search) params.append("search", search);
      if (deptFilter) params.append("department_id", deptFilter);
      if (statusFilter) params.append("status", statusFilter);
      const { data } = await api.get(`/employees?${params.toString()}`);
      setEmployees(data.items || []);
      setPagination(data.pagination);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmployees();
  }, [page, perPage, search, deptFilter, statusFilter]);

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
    setSaving(true);
    try {
      const payload = {
        ...values,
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
      await api.delete(`/employees/${deactivateTarget.id}`);
      showToast(`${deactivateTarget.full_name} deactivated.`);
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
    { header: "Department", accessor: "department_name" },
    { header: "Designation", accessor: "designation_title" },
    { header: "Branch", accessor: "branch_name" },
    { header: "Joining Date", accessor: "joining_date" },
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
              <button type="button" className="btn btn-outline-danger" title="Deactivate" onClick={() => setDeactivateTarget(r)}>
                <UserX size={14} />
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
              <button type="button" className={`btn ${viewMode === "cards" ? "btn-primary" : "btn-light"}`} onClick={() => setViewMode("cards")} title="Card Grid View">
                <LayoutGrid size={15} />
              </button>
              <button type="button" className={`btn ${viewMode === "table" ? "btn-primary" : "btn-light"}`} onClick={() => setViewMode("table")} title="Table View">
                <List size={15} />
              </button>
            </div>
            {canWrite && (
              <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1" onClick={openCreateModal}>
                <Plus size={16} /> Add Employee
              </button>
            )}
          </div>
        }
      >
        <div className="hrms-segmented-bar">
          <div className="d-flex align-items-center px-2 flex-grow-1">
            <Search size={15} className="text-muted me-2" />
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Search name, email, or EMP code..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ minWidth: 165 }}>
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
          <div style={{ minWidth: 140 }}>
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
          <button type="button" className="btn btn-primary btn-sm px-3" onClick={loadEmployees}>
            Search
          </button>
        </div>
      </PageHeader>

      {viewMode === "cards" ? (
        <div className="row g-3">
          {loading ? (
            <div className="col-12 text-center py-5 text-muted">Loading employees...</div>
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
                    <div className="hrms-avatar-circle mx-auto mb-3">
                      {emp.first_name[0]}{emp.last_name[0]}
                    </div>
                    <h6 className="fw-bold mb-0">{emp.full_name}</h6>
                    <div className="text-brand small fw-semibold mb-1">{emp.designation_title || "Team Member"}</div>
                    <div className="text-muted small mb-2">{emp.department_name || "General"} • {emp.branch_name || "HQ"}</div>
                    <div className="text-muted text-truncate" style={{ fontSize: "0.76rem" }}>{emp.email}</div>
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
                        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setDeactivateTarget(emp)} title="Deactivate">
                          <UserX size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))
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
          searchPlaceholder="Search name, email, or EMP code..."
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
        <form onSubmit={handleSubmit(onSubmit)} className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">First Name *</label>
            <input className={`form-control form-control-sm ${errors.first_name ? "is-invalid" : ""}`} {...register("first_name", { required: "First name is required" })} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Last Name *</label>
            <input className={`form-control form-control-sm ${errors.last_name ? "is-invalid" : ""}`} {...register("last_name", { required: "Last name is required" })} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Work Email *</label>
            <input type="email" className={`form-control form-control-sm ${errors.email ? "is-invalid" : ""}`} {...register("email", { required: "Valid email is required" })} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Phone</label>
            <input className="form-control form-control-sm" {...register("phone")} />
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
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowFormModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? "Saving..." : "Save Employee"}</button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        show={Boolean(deactivateTarget)}
        title="Deactivate Employee"
        message={`Are you sure you want to deactivate ${deactivateTarget?.full_name} (${deactivateTarget?.employee_code})? Their user login will also be disabled.`}
        confirmText="Deactivate"
        onConfirm={handleDeactivate}
        onCancel={() => setDeactivateTarget(null)}
        loading={saving}
      />
    </div>
  );
}
