import React, { useEffect, useState } from "react";
import { CheckCircle, Eye, Play, Plus } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function PayrollPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState("runs");
  const [runs, setRuns] = useState([]);
  const [salaries, setSalaries] = useState([]);
  const [components, setComponents] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  const [genMonth, setGenMonth] = useState(new Date().getMonth() + 1);
  const [genYear, setGenYear] = useState(new Date().getFullYear());
  const [selectedRun, setSelectedRun] = useState(null);
  const [runItems, setRunItems] = useState([]);

  const [showSalModal, setShowSalModal] = useState(false);
  const [salForm, setSalForm] = useState({ employee_id: "", basic_salary: "", effective_from: new Date().toISOString().slice(0, 10), revision_reason: "Salary structure revision" });

  const loadPayroll = async () => {
    setLoading(true);
    try {
      const [rRes, sRes, cRes, eRes] = await Promise.all([
        api.get("/payroll/runs"),
        api.get("/payroll/salaries"),
        api.get("/payroll/components"),
        api.get("/employees?per_page=100"),
      ]);
      setRuns(rRes.data.items || []);
      setSalaries(sRes.data.items || []);
      setComponents(cRes.data.items || []);
      setEmployees(eRes.data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayroll();
  }, []);

  const handleGenerate = async () => {
    try {
      const { data } = await api.post("/payroll/runs/generate", { month: Number(genMonth), year: Number(genYear) });
      showToast(`Payroll generated for ${genYear}-${String(genMonth).padStart(2, "0")}.`);
      setSelectedRun(data.payroll_run);
      setRunItems(data.items || []);
      loadPayroll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const inspectRun = async (run) => {
    try {
      const { data } = await api.get(`/payroll/runs/${run.id}`);
      setSelectedRun(data.payroll_run);
      setRunItems(data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const transitionRun = async (runId, status) => {
    try {
      await api.post(`/payroll/runs/${runId}/status`, { status });
      showToast(`Payroll marked as ${status}.`);
      setSelectedRun(null);
      loadPayroll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const assignSalary = async (e) => {
    e.preventDefault();
    try {
      const compInputs = components.filter((c) => c.is_active).map((c) => ({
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
        revision_reason: salForm.revision_reason,
        components: compInputs,
      });
      showToast("Salary structure updated.");
      setShowSalModal(false);
      loadPayroll();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Compensation & Finance"
        title="Payroll Management"
        subtitle="Manage configurable salary structures, run monthly payroll, approve payouts, and publish payslips."
        actions={
          <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1" onClick={() => setShowSalModal(true)}>
            <Plus size={14} /> Set Salary
          </button>
        }
      >
        <div className="hrms-segmented-bar" style={{ maxWidth: 460 }}>
          <div style={{ minWidth: 110 }}>
            <select className="form-select form-select-sm" value={genMonth} onChange={(e) => setGenMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Month {String(i + 1).padStart(2, "0")}</option>)}
            </select>
          </div>
          <div className="hrms-segmented-divider" />
          <div style={{ minWidth: 95 }}>
            <select className="form-select form-select-sm" value={genYear} onChange={(e) => setGenYear(Number(e.target.value))}>
              {[2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <button type="button" className="btn btn-primary btn-sm ms-auto px-3 d-flex align-items-center gap-1" onClick={handleGenerate}>
            <Play size={14} /> Run Payroll
          </button>
        </div>
      </PageHeader>

      <ul className="nav nav-pills gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "runs" ? "active" : ""}`} onClick={() => setTab("runs")}>Payroll Runs</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "salaries" ? "active" : ""}`} onClick={() => setTab("salaries")}>Salary Structures</button></li>
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "components" ? "active" : ""}`} onClick={() => setTab("components")}>Salary Components</button></li>
      </ul>

      {tab === "runs" && (
        <DataTable
          loading={loading}
          data={runs}
          exportFilename="payroll_runs.csv"
          columns={[
            { header: "Run Code", accessor: "run_code", render: (r) => <span className="fw-semibold text-brand">{r.run_code}</span> },
            { header: "Period", accessor: "month", render: (r) => `${String(r.month).padStart(2, "0")}/${r.year}` },
            { header: "Employees", accessor: "total_employees" },
            { header: "Gross Pay", accessor: "total_gross", render: (r) => `₹${r.total_gross.toLocaleString("en-IN")}` },
            { header: "Deductions", accessor: "total_deductions", render: (r) => `₹${r.total_deductions.toLocaleString("en-IN")}` },
            { header: "Net Pay", accessor: "total_net", render: (r) => <span className="fw-bold text-success">₹{r.total_net.toLocaleString("en-IN")}</span> },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
            {
              header: "Actions",
              align: "right",
              sortable: false,
              render: (r) => (
                <div className="btn-group btn-group-sm">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => inspectRun(r)} title="Preview Items"><Eye size={14} /></button>
                  {(r.status === "draft" || r.status === "reviewed") && (
                    <button type="button" className="btn btn-outline-success" onClick={() => transitionRun(r.id, "approved")} title="Approve & Publish Payslips">
                      <CheckCircle size={14} />
                    </button>
                  )}
                  {r.status === "approved" && (
                    <button type="button" className="btn btn-outline-primary" onClick={() => transitionRun(r.id, "paid")}>Mark Paid</button>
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
          exportFilename="salary_structures.csv"
          columns={[
            { header: "Code", accessor: "employee_code", render: (r) => <span className="fw-semibold text-brand">{r.employee_code}</span> },
            { header: "Employee", accessor: "employee_name" },
            { header: "Department", accessor: "department_name" },
            { header: "Basic", accessor: "basic_salary", render: (r) => `₹${r.basic_salary.toLocaleString("en-IN")}` },
            { header: "Gross", accessor: "gross_salary", render: (r) => `₹${r.gross_salary.toLocaleString("en-IN")}` },
            { header: "Net", accessor: "net_salary", render: (r) => <span className="fw-bold">₹{r.net_salary.toLocaleString("en-IN")}</span> },
            { header: "Effective", accessor: "effective_from" },
          ]}
        />
      )}

      {tab === "components" && (
        <DataTable
          loading={loading}
          data={components}
          columns={[
            { header: "Code", accessor: "code", render: (r) => <span className="fw-semibold text-brand">{r.code}</span> },
            { header: "Component", accessor: "name" },
            { header: "Type", accessor: "component_type", render: (r) => <StatusBadge status={r.component_type === "earning" ? "approved" : "rejected"} /> },
            { header: "Calculation", accessor: "calculation_type" },
            { header: "Default Value", accessor: "default_value", render: (r) => (r.calculation_type === "percentage_of_basic" ? `${r.default_value}%` : `₹${r.default_value}`) },
          ]}
        />
      )}

      <ModalDialog show={Boolean(selectedRun)} title={`Payroll Preview — ${selectedRun?.run_code}`} size="xl" onClose={() => setSelectedRun(null)}>
        <DataTable
          data={runItems}
          columns={[
            { header: "Emp Code", accessor: "employee_code" },
            { header: "Name", accessor: "employee_name" },
            { header: "Present", accessor: "present_days" },
            { header: "LWP Days", accessor: "unpaid_leave_days" },
            { header: "Basic", accessor: "basic_salary", render: (r) => `₹${r.basic_salary}` },
            { header: "Allowances", accessor: "total_allowances", render: (r) => `₹${r.total_allowances}` },
            { header: "Deductions", accessor: "total_deductions", render: (r) => `₹${r.total_deductions}` },
            { header: "Net Pay", accessor: "net_pay", render: (r) => <span className="fw-bold text-success">₹{r.net_pay}</span> },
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
          <button type="submit" className="btn btn-primary btn-sm">Save Salary Structure</button>
        </form>
      </ModalDialog>
    </div>
  );
}
