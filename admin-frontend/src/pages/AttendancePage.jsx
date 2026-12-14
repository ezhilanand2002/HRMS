import React, { useEffect, useState } from "react";
import { CheckCircle, Clock, LogIn, LogOut, XCircle } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function AttendancePage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState("logs");
  const [todayAtt, setTodayAtt] = useState(null);
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [corrections, setCorrections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const [monthFilter, setMonthFilter] = useState(new Date().getMonth() + 1);
  const [yearFilter, setYearFilter] = useState(new Date().getFullYear());
  const [statusFilter, setStatusFilter] = useState("");
  const [showCorrModal, setShowCorrModal] = useState(false);
  const [corrForm, setCorrForm] = useState({
    attendance_date: new Date().toISOString().slice(0, 10),
    requested_check_in: `${new Date().toISOString().slice(0, 10)}T09:00`,
    requested_check_out: `${new Date().toISOString().slice(0, 10)}T18:00`,
    reason: "",
  });

  const canReview = hasRole("company_admin", "hr_manager", "manager");

  const loadAttendance = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: 20, month: monthFilter, year: yearFilter });
      if (statusFilter) params.append("status", statusFilter);
      const [tRes, lRes, cRes] = await Promise.all([
        api.get("/attendance/today"),
        api.get(`/attendance?${params.toString()}`),
        api.get("/attendance/corrections"),
      ]);
      setTodayAtt(tRes.data.attendance);
      setRecords(lRes.data.items || []);
      setPagination(lRes.data.pagination);
      setCorrections(cRes.data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendance();
  }, [page, monthFilter, yearFilter, statusFilter]);

  const handleCheckIn = async () => {
    try {
      await api.post("/attendance/check-in", { location: "Web Dashboard" });
      showToast("Checked in successfully.");
      loadAttendance();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const handleCheckOut = async () => {
    try {
      await api.post("/attendance/check-out", {});
      showToast("Checked out successfully.");
      loadAttendance();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const submitCorrection = async (e) => {
    e.preventDefault();
    try {
      await api.post("/attendance/corrections", corrForm);
      showToast("Correction request submitted.");
      setShowCorrModal(false);
      loadAttendance();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const reviewCorrection = async (id, action) => {
    try {
      await api.post(`/attendance/corrections/${id}/review`, { action });
      showToast(`Correction ${action}.`);
      loadAttendance();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const columns = [
    { header: "Date", accessor: "attendance_date" },
    { header: "Employee", accessor: "employee_name", render: (r) => <div><div className="fw-semibold">{r.employee_name}</div><div className="text-muted small">{r.department_name}</div></div> },
    { header: "Check In", accessor: "check_in_time", render: (r) => (r.check_in_time ? r.check_in_time.slice(11, 16) : "—") },
    { header: "Check Out", accessor: "check_out_time", render: (r) => (r.check_out_time ? r.check_out_time.slice(11, 16) : "—") },
    { header: "Work Hours", accessor: "work_hours", render: (r) => `${r.work_hours}h` },
    { header: "Late (min)", accessor: "late_minutes" },
    { header: "Overtime (h)", accessor: "overtime_hours" },
    { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
  ];

  const corrColumns = [
    { header: "Date", accessor: "attendance_date" },
    { header: "Employee", accessor: "employee_name" },
    { header: "Requested In", accessor: "requested_check_in", render: (r) => r.requested_check_in?.slice(11, 16) },
    { header: "Requested Out", accessor: "requested_check_out", render: (r) => r.requested_check_out?.slice(11, 16) },
    { header: "Reason", accessor: "reason" },
    { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
    ...(canReview
      ? [
          {
            header: "Actions",
            align: "right",
            sortable: false,
            render: (r) =>
              r.status === "pending" ? (
                <div className="btn-group btn-group-sm">
                  <button type="button" className="btn btn-outline-success" onClick={() => reviewCorrection(r.id, "approved")} title="Approve"><CheckCircle size={14} /></button>
                  <button type="button" className="btn btn-outline-danger" onClick={() => reviewCorrection(r.id, "rejected")} title="Reject"><XCircle size={14} /></button>
                </div>
              ) : (
                <span className="text-muted small">Reviewed</span>
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Time & Shifts"
        title="Attendance Management"
        subtitle={
          todayAtt?.check_in_time
            ? `Today: In ${todayAtt.check_in_time.slice(11, 16)} ${todayAtt.check_out_time ? `• Out ${todayAtt.check_out_time.slice(11, 16)} (${todayAtt.work_hours}h)` : "• Currently clocked in"}`
            : "Monitor daily check-ins, working hours, overtime, and correction requests."
        }
        actions={
          <div className="d-flex flex-wrap gap-2">
            {user?.employee_id && !todayAtt?.check_in_time && (
              <button type="button" className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3" onClick={handleCheckIn}>
                <LogIn size={15} /> Check In
              </button>
            )}
            {user?.employee_id && todayAtt?.check_in_time && !todayAtt?.check_out_time && (
              <button type="button" className="btn btn-warning btn-sm d-flex align-items-center gap-1 px-3" onClick={handleCheckOut}>
                <LogOut size={15} /> Check Out
              </button>
            )}
            {user?.employee_id && (
              <button type="button" className="btn btn-light btn-sm" onClick={() => setShowCorrModal(true)}>
                <Clock size={14} className="me-1" /> Request Correction
              </button>
            )}
          </div>
        }
      />

      <ul className="nav nav-pills gap-2">
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "logs" ? "active" : ""}`} onClick={() => setTab("logs")}>Attendance Logs</button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "corrections" ? "active" : ""}`} onClick={() => setTab("corrections")}>
            Corrections ({corrections.filter((c) => c.status === "pending").length})
          </button>
        </li>
      </ul>

      {tab === "logs" ? (
        <DataTable
          columns={columns}
          data={records}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          exportFilename="attendance_logs.csv"
          toolbarExtras={
            <>
              <select className="form-select form-select-sm" style={{ width: 110 }} value={monthFilter} onChange={(e) => setMonthFilter(Number(e.target.value))}>
                {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
              <select className="form-select form-select-sm" style={{ width: 95 }} value={yearFilter} onChange={(e) => setYearFilter(Number(e.target.value))}>
                {[2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <select className="form-select form-select-sm" style={{ width: 130 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Status</option>
                <option value="present">Present</option>
                <option value="half_day">Half Day</option>
                <option value="absent">Absent</option>
              </select>
            </>
          }
        />
      ) : (
        <DataTable columns={corrColumns} data={corrections} loading={loading} exportFilename="attendance_corrections.csv" />
      )}

      <ModalDialog show={showCorrModal} title="Request Attendance Correction" size="md" onClose={() => setShowCorrModal(false)}>
        <form onSubmit={submitCorrection} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Date</label>
            <input type="date" required className="form-control form-control-sm" value={corrForm.attendance_date} onChange={(e) => setCorrForm({ ...corrForm, attendance_date: e.target.value })} />
          </div>
          <div className="row g-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Check-In</label>
              <input type="datetime-local" required className="form-control form-control-sm" value={corrForm.requested_check_in} onChange={(e) => setCorrForm({ ...corrForm, requested_check_in: e.target.value })} />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Check-Out</label>
              <input type="datetime-local" required className="form-control form-control-sm" value={corrForm.requested_check_out} onChange={(e) => setCorrForm({ ...corrForm, requested_check_out: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="form-label small fw-semibold">Reason *</label>
            <textarea required rows={3} className="form-control form-control-sm" value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowCorrModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm">Submit Request</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
