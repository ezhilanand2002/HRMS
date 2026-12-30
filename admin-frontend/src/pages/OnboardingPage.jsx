import React, { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Plus, UserMinus } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ConfirmModal, ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function OnboardingPage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("onboarding");
  const [tasks, setTasks] = useState([]);
  const [tasksPagination, setTasksPagination] = useState(null);
  const [offboarding, setOffboarding] = useState([]);
  const [offboardingPagination, setOffboardingPagination] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskForm, setTaskForm] = useState({ employee_id: "", task_title: "", category: "documentation", due_date: "" });

  const [showExitModal, setShowExitModal] = useState(false);
  const [exitForm, setExitForm] = useState({ employee_id: "", exit_type: "resignation", resignation_date: "", last_working_day: "", reason: "" });
  const [completeExitTarget, setCompleteExitTarget] = useState(null);

  const canManage = hasRole("company_admin", "hr_manager");

  useEffect(() => {
    if (canManage) {
      api.get("/employees?per_page=100").then((r) => setEmployees(r.data.items || [])).catch(() => {});
    }
  }, [canManage]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const reqs = [api.get(`/onboarding/checklists?page=${tab === "onboarding" ? page : 1}&per_page=20`)];
      if (canManage) {
        reqs.push(api.get(`/onboarding/offboarding?page=${tab === "offboarding" ? page : 1}&per_page=20`));
      }
      const [tRes, oRes] = await Promise.all(reqs);
      setTasks(tRes.data.items || []);
      setTasksPagination(tRes.data.pagination || null);
      if (oRes) {
        setOffboarding(oRes.data.items || []);
        setOffboardingPagination(oRes.data.pagination || null);
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [tab, page, canManage, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const createTask = async (e) => {
    e.preventDefault();
    const title = (taskForm.task_title || "").trim();
    if (!taskForm.employee_id || title.length < 2) {
      showToast("Employee and non-blank task title are required.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/onboarding/checklists", { ...taskForm, task_title: title, employee_id: Number(taskForm.employee_id) });
      showToast("Onboarding task added.");
      setShowTaskModal(false);
      setTaskForm({ employee_id: "", task_title: "", category: "documentation", due_date: "" });
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const markComplete = async (id) => {
    setBusy(true);
    try {
      await api.put(`/onboarding/checklists/${id}`, { status: "completed" });
      showToast("Task marked completed.");
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const initiateOffboarding = async (e) => {
    e.preventDefault();
    if (!exitForm.employee_id || !exitForm.resignation_date || !exitForm.last_working_day) {
      showToast("Employee, resignation date, and last working day are required.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/onboarding/offboarding", {
        ...exitForm,
        employee_id: Number(exitForm.employee_id),
        reason: (exitForm.reason || "").trim(),
      });
      showToast("Offboarding initiated.");
      setShowExitModal(false);
      setExitForm({ employee_id: "", exit_type: "resignation", resignation_date: "", last_working_day: "", reason: "" });
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmCompleteExit = async () => {
    if (!completeExitTarget) return;
    setBusy(true);
    try {
      await api.put(`/onboarding/offboarding/${completeExitTarget.id}`, {
        status: "completed",
        asset_clearance_done: true,
        finance_clearance_done: true,
        hr_clearance_done: true,
      });
      showToast("Offboarding completed and user access revoked.");
      setCompleteExitTarget(null);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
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
            <div className="d-flex gap-2 flex-wrap">
              <button type="button" className="btn btn-accent-purple btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowExitModal(true)}>
                <UserMinus size={16} /> Initiate Exit
              </button>
              <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowTaskModal(true)}>
                <Plus size={16} /> Add Onboarding Task
              </button>
            </div>
          )
        }
      />

      <ul className="nav nav-pills flex-wrap gap-2">
        <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "onboarding" ? "active" : ""}`} onClick={() => { setTab("onboarding"); setPage(1); }}>Onboarding Checklists</button></li>
        {canManage && <li className="nav-item"><button type="button" className={`nav-link btn-sm ${tab === "offboarding" ? "active" : ""}`} onClick={() => { setTab("offboarding"); setPage(1); }}>Offboarding & Exit</button></li>}
      </ul>

      {tab === "onboarding" ? (
        <DataTable
          loading={loading}
          data={tasks}
          pagination={tasksPagination}
          onPageChange={setPage}
          exportFilename="onboarding_checklists.csv"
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
              render: (r) =>
                r.status !== "completed" && (canManage || r.employee_id === user?.employee_id) ? (
                  <button type="button" className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1" disabled={busy} onClick={() => markComplete(r.id)}>
                    <Check size={14} /> Complete
                  </button>
                ) : (
                  <span className="text-muted small">{r.status === "completed" ? "Done" : "—"}</span>
                ),
            },
          ]}
        />
      ) : (
        <DataTable
          loading={loading}
          data={offboarding}
          pagination={offboardingPagination}
          onPageChange={setPage}
          exportFilename="offboarding_records.csv"
          columns={[
            { header: "Employee", accessor: "employee_name" },
            { header: "Type", accessor: "exit_type" },
            { header: "Resignation Date", accessor: "resignation_date" },
            { header: "Last Working Day", accessor: "last_working_day" },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
            {
              header: "Action",
              align: "right",
              sortable: false,
              render: (r) =>
                canManage && r.status !== "completed" ? (
                  <button type="button" className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1" disabled={busy} onClick={() => setCompleteExitTarget(r)}>
                    <CheckCircle2 size={14} /> Complete Exit
                  </button>
                ) : (
                  "—"
                ),
            },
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
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowTaskModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Adding..." : "Add Task"}</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog show={showExitModal} title="Initiate Employee Offboarding" size="md" onClose={() => setShowExitModal(false)}>
        <form onSubmit={initiateOffboarding} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Employee *</label>
            <select required className="form-select form-select-sm" value={exitForm.employee_id} onChange={(e) => setExitForm({ ...exitForm, employee_id: e.target.value })}>
              <option value="">Select Employee</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>)}
            </select>
          </div>
          <div className="row g-2">
            <div className="col-4">
              <label className="form-label small fw-semibold">Exit Type</label>
              <select className="form-select form-select-sm" value={exitForm.exit_type} onChange={(e) => setExitForm({ ...exitForm, exit_type: e.target.value })}>
                <option value="resignation">Resignation</option>
                <option value="termination">Termination</option>
                <option value="retirement">Retirement</option>
              </select>
            </div>
            <div className="col-4"><label className="form-label small fw-semibold">Resignation Date *</label><input type="date" required className="form-control form-control-sm" value={exitForm.resignation_date} onChange={(e) => setExitForm({ ...exitForm, resignation_date: e.target.value })} /></div>
            <div className="col-4"><label className="form-label small fw-semibold">Last Working Day *</label><input type="date" required className="form-control form-control-sm" value={exitForm.last_working_day} onChange={(e) => setExitForm({ ...exitForm, last_working_day: e.target.value })} /></div>
          </div>
          <div><label className="form-label small fw-semibold">Reason</label><textarea rows={2} className="form-control form-control-sm" value={exitForm.reason} onChange={(e) => setExitForm({ ...exitForm, reason: e.target.value })} /></div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowExitModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm px-3" disabled={busy}>{busy ? "Saving..." : "Initiate Offboarding"}</button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmModal
        show={Boolean(completeExitTarget)}
        title="Complete Employee Offboarding"
        message={`Finalize clearance for ${completeExitTarget?.employee_name}? This updates employment status and revokes login access.`}
        confirmText="Complete Exit"
        variant="danger"
        loading={busy}
        onCancel={() => setCompleteExitTarget(null)}
        onConfirm={confirmCompleteExit}
      />
    </div>
  );
}
