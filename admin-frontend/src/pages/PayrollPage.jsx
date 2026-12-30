import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle, Eye, Play, Plus, Power, Edit3 } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function PayrollPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState("runs");
  const [runs, setRuns] = useState([]);
  const [runsPagination, setRunsPagination] = useState(null);
  const [salaries, setSalaries] = useState([]);
  const [salariesPagination, setSalariesPagination] = useState(null);
  const [components, setComponents] = useState([]);
  const [componentsPagination, setComponentsPagination] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [deptId, setDeptId] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const nowYear = new Date().getFullYear();
  const [genMonth, setGenMonth] = useState(new Date().getMonth() + 1);
  const [genYear, setGenYear] = useState(nowYear);
  const [selectedRun, setSelectedRun] = useState(null);
  const [runItems, setRunItems] = useState([]);

  const [showSalModal, setShowSalModal] = useState(false);
  const [salForm, setSalForm] = useState({
    employee_id: "",
    basic_salary: "",
    effective_from: new Date().toISOString().slice(0, 10),
    revision_reason: "Salary structure revision",
  });

  const [showCompModal, setShowCompModal] = useState(false);
  const [editingComp, setEditingComp] = useState(null);
  const [compForm, setCompForm] = useState({
    name: "",
    code: "",
    component_type: "earning",
    calculation_type: "fixed",
    default_value: "",
    description: "",
  });
  const [toggleCompTarget, setToggleCompTarget] = useState(null);

  useEffect(() => {
    Promise.all([api.get("/employees?per_page=100"), api.get("/departments?per_page=100")])
      .then(([eRes, dRes]) => {
        setEmployees(eRes.data.items || []);
        setDepartments(dRes.data.items || []);
      })
      .catch(() => {});
  }, []);

  const loadPayroll = useCallback(async () => {
    setLoading(true);
    try {
      const runParams = new URLSearchParams({ page, per_page: 20 });
      if (deptId) runParams.append("department_id", deptId);
      const [rRes, sRes, cRes] = await Promise.all([
        api.get(`/payroll/runs?${runParams.toString()}`),
        api.get(`/payroll/salaries?page=${tab === "salaries" ? page : 1}&per_page=20`),
        api.get(`/payroll/components?page=${tab === "components" ? page : 1}&per_page=25`),
      ]);
      setRuns(rRes.data.items || []);
      setRunsPagination(rRes.data.pagination || null);
      setSalaries(sRes.data.items || []);
      setSalariesPagination(sRes.data.pagination || null);
      setComponents(cRes.data.items || []);
      setComponentsPagination(cRes.data.pagination || null);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, deptId, tab, showToast]);

  useEffect(() => {
    loadPayroll();
  }, [loadPayroll]);

  const handleGenerate = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/payroll/runs/generate", { month: Number(genMonth), year: Number(genYear) });
      showToast(`Payroll generated for ${MONTH_NAMES[genMonth - 1]} ${genYear}.`);
      setSelectedRun(data.payroll_run);
      setRunItems(data.items || []);
      loadPayroll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const inspectRun = async (run) => {
    setBusy(true);
    try {
      const { data } = await api.get(`/payroll/runs/${run.id}`);
      setSelectedRun(data.payroll_run);
      setRunItems(data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const transitionRun = async (runId, status) => {
    setBusy(true);
    try {
      await api.post(`/payroll/runs/${runId}/status`, { status });
      showToast(`Payroll marked as ${status}.`);
      setSelectedRun(null);
      loadPayroll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const assignSalary = async (e) => {
    e.preventDefault();
    if (!salForm.employee_id || Number(salForm.basic_salary) <= 0) {
      showToast("Please select an employee and enter a positive basic salary.", "error");
      return;
    }
    const reason = (salForm.revision_reason || "").trim();
    setBusy(true);
    try {
      const compInputs = components
        .filter((c) => c.is_active)
        .map((c) => ({
          component_id: c.id,
          code: c.code,
          name: c.name,
          component_type: c.component_type,
          calculation_type: c.calculation_type,
          value: c.default_value,
        }));
      await api.post("/payroll/salaries", {
        employee_id: Number(salForm.employee_id),
        basic_salary: Number(salForm.basic_salary),
        effective_from: salForm.effective_from,
        revision_reason: reason || "Salary structure revision",
        components: compInputs,
      });
      showToast("Salary structure updated.");
      setShowSalModal(false);
      loadPayroll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const openCompModal = (comp = null) => {
    setEditingComp(comp);
    setCompForm(
      comp
        ? {
            name: comp.name,
            code: comp.code,
            component_type: comp.component_type,
            calculation_type: comp.calculation_type,
            default_value: String(comp.default_value ?? ""),
            description: comp.description || "",
          }
        : {
            name: "",
            code: "",
            component_type: "earning",
            calculation_type: "fixed",
            default_value: "",
            description: "",
          }
    );
    setShowCompModal(true);
  };

  const saveComponent = async (e) => {
    e.preventDefault();
    const name = compForm.name.trim();
    const code = compForm.code.trim().toUpperCase();
    if (name.length < 2 || code.length < 1) {
      showToast("Component name and code cannot be blank or spaces only.", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...compForm,
        name,
        code,
        default_value: Number(compForm.default_value || 0),
        description: compForm.description.trim(),
      };
      if (editingComp) {
        await api.put(`/payroll/components/${editingComp.id}`, payload);
        showToast("Salary component updated.");
      } else {
        await api.post("/payroll/components", payload);
        showToast("Salary component created.");
      }
      setShowCompModal(false);
      loadPayroll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmToggleComponent = async () => {
    if (!toggleCompTarget) return;
    setBusy(true);
    try {
      if (toggleCompTarget.is_active) {
        await api.delete(`/payroll/components/${toggleCompTarget.id}`);
        showToast("Salary component deactivated.");
      } else {
        await api.put(`/payroll/components/${toggleCompTarget.id}`, { is_active: true });
        showToast("Salary component reactivated.");
      }
      setToggleCompTarget(null);
      loadPayroll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Compensation & Finance"
        title="Payroll Management"
        subtitle="Manage configurable salary structures, run monthly payroll, approve payouts, and publish payslips."
        actions={
          <div className="d-flex gap-2 flex-wrap">
            <button type="button" className="btn btn-accent-purple btn-sm d-flex align-items-center gap-1 px-3" onClick={() => openCompModal(null)}>
              <Plus size={14} /> Add Component
            </button>
            <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowSalModal(true)}>
              <Plus size={14} /> Set Salary
            </button>
          </div>
        }
      >
        <div className="hrms-segmented-bar" style={{ maxWidth: 620 }}>
          <div style={{ minWidth: 130 }}>
            <select
              className="form-select form-select-sm"
              value={genMonth}
              onChange={(e) => setGenMonth(Number(e.target.value))}
              aria-label="Payroll generation month"
            >
              {MONTH_NAMES.map((mName, i) => (
                <option key={mName} value={i + 1}>{mName}</option>
              ))}
            </select>
          </div>
          <div className="hrms-segmented-divider" />
          <div style={{ minWidth: 90 }}>
            <select
              className="form-select form-select-sm"
              value={genYear}
              onChange={(e) => setGenYear(Number(e.target.value))}
              aria-label="Payroll generation year"
            >
              {[nowYear - 1, nowYear, nowYear + 1].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="hrms-segmented-divider" />
          <div style={{ minWidth: 140 }}>
            <select
              className="form-select form-select-sm"
              value={deptId}
              onChange={(e) => {
                setDeptId(e.target.value);
                setPage(1);
              }}
              aria-label="Filter payroll totals by department"
            >
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <button type="button" className="btn btn-primary btn-sm ms-auto px-3 d-flex align-items-center gap-1" disabled={busy} onClick={handleGenerate}>
            <Play size={14} /> {busy ? "Running..." : "Run Payroll"}
          </button>
        </div>
      </PageHeader>

      <div className="row g-3">
        <div className="col-sm-4">
          <div className="hrms-kpi-card hrms-pastel-sky h-100" role="button" tabIndex={0} onClick={() => { setTab("runs"); setPage(1); }} onKeyDown={(e) => { if (e.key === "Enter") { setTab("runs"); setPage(1); } }}>
            <div className="text-muted small fw-semibold">Payroll Runs</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{runsPagination?.total ?? runs.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>Monthly cycles &amp; approvals</div>
          </div>
        </div>
        <div className="col-sm-4">
          <div className="hrms-kpi-card hrms-pastel-mint h-100" role="button" tabIndex={0} onClick={() => { setTab("salaries"); setPage(1); }} onKeyDown={(e) => { if (e.key === "Enter") { setTab("salaries"); setPage(1); } }}>
            <div className="text-muted small fw-semibold">Salary Structures</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{salariesPagination?.total ?? salaries.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>Employee compensation records</div>
          </div>
        </div>
        <div className="col-sm-4">
          <div className="hrms-kpi-card hrms-pastel-lilac h-100" role="button" tabIndex={0} onClick={() => { setTab("components"); setPage(1); }} onKeyDown={(e) => { if (e.key === "Enter") { setTab("components"); setPage(1); } }}>
            <div className="text-muted small fw-semibold">Salary Components</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{componentsPagination?.total ?? components.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>Configurable earnings &amp; deductions</div>
          </div>
        </div>
      </div>

      <ul className="nav nav-pills flex-wrap gap-2">
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "runs" ? "active" : ""}`} onClick={() => { setTab("runs"); setPage(1); }}>
            Payroll Runs
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "salaries" ? "active" : ""}`} onClick={() => { setTab("salaries"); setPage(1); }}>
            Salary Structures
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "components" ? "active" : ""}`} onClick={() => { setTab("components"); setPage(1); }}>
            Salary Components
          </button>
        </li>
      </ul>

      {tab === "runs" && (
        <DataTable
          loading={loading}
          data={runs}
          pagination={runsPagination}
          onPageChange={setPage}
          exportFilename="payroll_runs.csv"
          columns={[
            { header: "Run Code", accessor: "run_code", render: (r) => <span className="fw-semibold text-brand">{r.run_code}</span> },
            {
              header: "Period",
              accessor: "month",
              render: (r) => `${MONTH_NAMES[(r.month || 1) - 1]} ${r.year}`,
              exportValue: (r) => `${MONTH_NAMES[(r.month || 1) - 1]} ${r.year}`,
            },
            { header: "Employees", accessor: "total_employees" },
            { header: "Gross Pay", accessor: "total_gross", render: (r) => `₹${Number(r.total_gross || 0).toLocaleString("en-IN")}` },
            { header: "Deductions", accessor: "total_deductions", render: (r) => `₹${Number(r.total_deductions || 0).toLocaleString("en-IN")}` },
            { header: "Net Pay", accessor: "total_net", render: (r) => <span className="fw-bold text-success">₹{Number(r.total_net || 0).toLocaleString("en-IN")}</span> },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
            {
              header: "Actions",
              align: "right",
              sortable: false,
              render: (r) => (
                <div className="d-inline-flex gap-1">
                  <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-2" disabled={busy} onClick={() => inspectRun(r)} title="Preview Items">
                    <Eye size={14} />
                  </button>
                  {(r.status === "draft" || r.status === "reviewed") && (
                    <button type="button" className="btn btn-sm btn-outline-success rounded-pill px-2" disabled={busy} onClick={() => transitionRun(r.id, "approved")} title="Approve & Publish Payslips">
                      <CheckCircle size={14} />
                    </button>
                  )}
                  {r.status === "approved" && (
                    <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-2" disabled={busy} onClick={() => transitionRun(r.id, "paid")}>
                      Mark Paid
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === "salaries" && (
        <DataTable
          loading={loading}
          data={salaries}
          pagination={salariesPagination}
          onPageChange={setPage}
          exportFilename="salary_structures.csv"
          columns={[
            { header: "Code", accessor: "employee_code", render: (r) => <span className="fw-semibold text-brand">{r.employee_code}</span> },
            { header: "Employee", accessor: "employee_name" },
            { header: "Department", accessor: "department_name" },
            { header: "Basic", accessor: "basic_salary", render: (r) => `₹${Number(r.basic_salary || 0).toLocaleString("en-IN")}` },
            { header: "Gross", accessor: "gross_salary", render: (r) => `₹${Number(r.gross_salary || 0).toLocaleString("en-IN")}` },
            { header: "Net", accessor: "net_salary", render: (r) => <span className="fw-bold">₹{Number(r.net_salary || 0).toLocaleString("en-IN")}</span> },
            { header: "Effective", accessor: "effective_from" },
          ]}
        />
      )}

      {tab === "components" && (
        <DataTable
          loading={loading}
          data={components}
          pagination={componentsPagination}
          onPageChange={setPage}
          exportFilename="salary_components.csv"
          columns={[
            { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
            { header: "Component", accessor: "name" },
            { header: "Type", accessor: "component_type", render: (r) => <StatusBadge status={r.component_type === "earning" ? "approved" : "rejected"} /> },
            { header: "Calculation", accessor: "calculation_type" },
            { header: "Default Value", accessor: "default_value", render: (r) => (r.calculation_type === "percentage_of_basic" ? `${r.default_value}%` : `₹${r.default_value}`) },
            { header: "Status", accessor: "is_active", render: (r) => <StatusBadge status={r.is_active ? "active" : "inactive"} /> },
            {
              header: "Actions",
              align: "right",
              sortable: false,
              render: (r) => (
                <div className="d-inline-flex gap-1">
                  <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-2" disabled={busy} onClick={() => openCompModal(r)} title="Edit Component">
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm rounded-pill px-2 btn-outline-${r.is_active ? "danger" : "success"}`}
                    disabled={busy}
                    onClick={() => setToggleCompTarget(r)}
                    title={r.is_active ? "Deactivate Component" : "Reactivate Component"}
                  >
                    <Power size={14} />
                  </button>
                </div>
              ),
            },
          ]}
        />
      )}

      <ModalDialog show={Boolean(selectedRun)} title={`Payroll Preview — ${selectedRun?.run_code} (${MONTH_NAMES[(selectedRun?.month || 1) - 1]} ${selectedRun?.year || ""})`} size="xl" onClose={() => setSelectedRun(null)}>
        <DataTable
          data={runItems}
          columns={[
            { header: "Emp Code", accessor: "employee_code" },
            { header: "Name", accessor: "employee_name" },
            { header: "Present", accessor: "present_days" },
            { header: "LWP Days", accessor: "unpaid_leave_days" },
            { header: "Basic", accessor: "basic_salary", render: (r) => `₹${Number(r.basic_salary || 0).toLocaleString("en-IN")}` },
            { header: "Allowances", accessor: "total_allowances", render: (r) => `₹${Number(r.total_allowances || 0).toLocaleString("en-IN")}` },
            { header: "Deductions", accessor: "total_deductions", render: (r) => `₹${Number(r.total_deductions || 0).toLocaleString("en-IN")}` },
            { header: "Net Pay", accessor: "net_pay", render: (r) => <span className="fw-bold text-success">₹{Number(r.net_pay || 0).toLocaleString("en-IN")}</span> },
          ]}
        />
      </ModalDialog>

      <ModalDialog show={showSalModal} title="Assign / Revise Employee Salary" size="md" onClose={() => setShowSalModal(false)}>
        <form onSubmit={assignSalary} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Employee *</label>
            <select required className="form-select form-select-sm" value={salForm.employee_id} onChange={(e) => setSalForm({ ...salForm, employee_id: e.target.value })}>
              <option value="">Select Employee</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>)}
            </select>
          </div>
          <div className="row g-2">
            <div className="col-6"><label className="form-label small fw-semibold">Basic Salary (₹) *</label><input type="number" required min="1" className="form-control form-control-sm" value={salForm.basic_salary} onChange={(e) => setSalForm({ ...salForm, basic_salary: e.target.value })} /></div>
            <div className="col-6"><label className="form-label small fw-semibold">Effective From *</label><input type="date" required className="form-control form-control-sm" value={salForm.effective_from} onChange={(e) => setSalForm({ ...salForm, effective_from: e.target.value })} /></div>
          </div>
          <div><label className="form-label small fw-semibold">Revision Reason</label><input className="form-control form-control-sm" value={salForm.revision_reason} onChange={(e) => setSalForm({ ...salForm, revision_reason: e.target.value })} /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowSalModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Saving..." : "Save Salary Structure"}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog show={showCompModal} title={`${editingComp ? "Edit" : "Create"} Salary Component`} size="md" onClose={() => setShowCompModal(false)}>
        <form onSubmit={saveComponent} className="d-flex flex-column gap-3">
          <div className="row g-2">
            <div className="col-7">
              <label className="form-label small fw-semibold">Component Name *</label>
              <input required className="form-control form-control-sm" value={compForm.name} onChange={(e) => setCompForm({ ...compForm, name: e.target.value })} placeholder="e.g., Special Allowance" />
            </div>
            <div className="col-5">
              <label className="form-label small fw-semibold">Code *</label>
              <input required disabled={Boolean(editingComp)} className="form-control form-control-sm" value={compForm.code} onChange={(e) => setCompForm({ ...compForm, code: e.target.value })} placeholder="e.g., SPL" />
            </div>
          </div>
          <div className="row g-2">
            <div className="col-4">
              <label className="form-label small fw-semibold">Type *</label>
              <select className="form-select form-select-sm" value={compForm.component_type} onChange={(e) => setCompForm({ ...compForm, component_type: e.target.value })}>
                <option value="earning">Earning</option>
                <option value="deduction">Deduction</option>
              </select>
            </div>
            <div className="col-4">
              <label className="form-label small fw-semibold">Calculation *</label>
              <select className="form-select form-select-sm" value={compForm.calculation_type} onChange={(e) => setCompForm({ ...compForm, calculation_type: e.target.value })}>
                <option value="fixed">Fixed (₹)</option>
                <option value="percentage_of_basic">% of Basic</option>
              </select>
            </div>
            <div className="col-4">
              <label className="form-label small fw-semibold">Default Value *</label>
              <input type="number" step="0.01" min="0" required className="form-control form-control-sm" value={compForm.default_value} onChange={(e) => setCompForm({ ...compForm, default_value: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="form-label small fw-semibold">Description</label>
            <textarea rows={2} className="form-control form-control-sm" value={compForm.description} onChange={(e) => setCompForm({ ...compForm, description: e.target.value })} />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowCompModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving..." : "Save Component"}</button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        show={Boolean(toggleCompTarget)}
        title={`${toggleCompTarget?.is_active ? "Deactivate" : "Reactivate"} Salary Component`}
        message={`Are you sure you want to ${toggleCompTarget?.is_active ? "deactivate" : "reactivate"} "${toggleCompTarget?.name}" (${toggleCompTarget?.code})?`}
        confirmText={toggleCompTarget?.is_active ? "Deactivate" : "Reactivate"}
        variant={toggleCompTarget?.is_active ? "danger" : "success"}
        loading={busy}
        onCancel={() => setToggleCompTarget(null)}
        onConfirm={confirmToggleComponent}
      />
    </div>
  );
}
