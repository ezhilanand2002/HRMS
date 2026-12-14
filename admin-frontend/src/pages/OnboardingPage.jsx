import React, { useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function OnboardingPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("onboarding");
  const [tasks, setTasks] = useState([]);
  const [offboarding, setOffboarding] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskForm, setTaskForm] = useState({ employee_id: "", task_title: "", category: "documentation", due_date: "" });

  const canManage = hasRole("company_admin", "hr_manager");

  const loadData = async () => {
    setLoading(true);
    try {
      const reqs = [api.get("/onboarding/checklists")];
      if (canManage) {
        reqs.push(api.get("/onboarding/offboarding"), api.get("/employees?per_page=100"));
      }
      const [tRes, oRes, eRes] = await Promise.all(reqs);
      setTasks(tRes.data.items || []);
      if (oRes) setOffboarding(oRes.data.items || []);
      if (eRes) setEmployees(eRes.data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const createTask = async (e) => {
    e.preventDefault();
    try {
      await api.post("/onboarding/checklists", { ...taskForm, employee_id: Number(taskForm.employee_id) });
      showToast("Onboarding task added.");
      setShowTaskModal(false);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const markComplete = async (id) => {
    try {
      await api.put(`/onboarding/checklists/${id}`, { status: "completed" });
      showToast("Task marked completed.");
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Lifecycle Management"
        title="Onboarding & Offboarding"
        subtitle="Manage new-hire checklists, document collection, and employee exit clearances."
        actions={
          canManage && (
            <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowTaskModal(true)}>
              <Plus size={16} /> Add Onboarding Task
            </button>
          )
        }
      />

      <ul className="nav nav-pills gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "onboarding" ? "active" : ""}`} onClick={() => setTab("onboarding")}>Onboarding Checklists</button></li>
        {canManage && <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "offboarding" ? "active" : ""}`} onClick={() => setTab("offboarding")}>Offboarding & Exit</button></li>}
      </ul>

      {tab === "onboarding" ? (
        <DataTable
          loading={loading}
          data={tasks}
          columns={[
            { header: "Employee", accessor: "employee_name" },
            { header: "Task", accessor: "task_title", render: (r) => <span className="fw-semibold">{r.task_title}</span> },
            { header: "Category", accessor: "category" },
            { header: "Due Date", accessor: "due_date" },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
            {
              header: "Action",
              align: "right",
              sortable: false,
              render: (r) => r.status !== "completed" ? (
                <button type="button" className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1" onClick={() => markComplete(r.id)}><Check size={14} /> Complete</button>
              ) : <span className="text-muted small">Done</span>,
            },
          ]}
        />
      ) : (
        <DataTable
          loading={loading}
          data={offboarding}
          columns={[
            { header: "Employee", accessor: "employee_name" },
            { header: "Type", accessor: "exit_type" },
            { header: "Resignation Date", accessor: "resignation_date" },
            { header: "Last Working Day", accessor: "last_working_day" },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      )}

      <ModalDialog show={showTaskModal} title="New Onboarding Checklist Item" size="md" onClose={() => setShowTaskModal(false)}>
        <form onSubmit={createTask} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Employee *</label>
            <select required className="form-select form-select-sm" value={taskForm.employee_id} onChange={(e) => setTaskForm({ ...taskForm, employee_id: e.target.value })}>
              <option value="">Select Employee</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>)}
            </select>
          </div>
          <div><label className="form-label small fw-semibold">Task Title *</label><input required className="form-control form-control-sm" value={taskForm.task_title} onChange={(e) => setTaskForm({ ...taskForm, task_title: e.target.value })} /></div>
          <div className="row g-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Category</label>
              <select className="form-select form-select-sm" value={taskForm.category} onChange={(e) => setTaskForm({ ...taskForm, category: e.target.value })}>
                <option value="documentation">Documentation</option>
                <option value="it_setup">IT Setup</option>
                <option value="orientation">Orientation</option>
                <option value="asset_handover">Asset Handover</option>
              </select>
            </div>
            <div className="col-6"><label className="form-label small fw-semibold">Due Date</label><input type="date" className="form-control form-control-sm" value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} /></div>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Add Task</button>
        </form>
      </ModalDialog>
    </div>
  );
}
