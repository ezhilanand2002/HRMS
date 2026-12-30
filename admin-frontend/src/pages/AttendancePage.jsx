import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle, Clock, LogIn, LogOut, XCircle } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function AttendancePage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState("logs");
  const [todayAtt, setTodayAtt] = useState(null);
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [corrections, setCorrections] = useState([]);
  const [corrPagination, setCorrPagination] = useState(null);
  const [corrPage, setCorrPage] = useState(1);

  const [absentRows, setAbsentRows] = useState([]);
  const [absentPagination, setAbsentPagination] = useState(null);
  const [absentPage, setAbsentPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [search, setSearch] = useState("");

  const [monthFilter, setMonthFilter] = useState(new Date().getMonth() + 1);
  const [yearFilter, setYearFilter] = useState(new Date().getFullYear());
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [showCorrModal, setShowCorrModal] = useState(false);
  const [corrForm, setCorrForm] = useState({
    attendance_date: new Date().toISOString().slice(0, 10),
    requested_check_in: `${new Date().toISOString().slice(0, 10)}T09:00`,
    requested_check_out: `${new Date().toISOString().slice(0, 10)}T18:00`,
    reason: "",
  });

  const canReview = hasRole("company_admin", "hr_manager", "manager");

  useEffect(() => {
    const spStatus = searchParams.get("status");
    if (spStatus !== null && spStatus !== statusFilter) {
      setStatusFilter(spStatus);
      setPage(1);
    }
  }, [searchParams]);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, per_page: perPage, month: monthFilter, year: yearFilter });
      if (statusFilter) params.append("status", statusFilter);
      if (search.trim()) params.append("search", search.trim());

      const [tRes, lRes, cRes, aRes] = await Promise.all([
        api.get("/attendance/today"),
        api.get(`/attendance?${params.toString()}`),
        api.get(`/attendance/corrections?page=${corrPage}&per_page=${perPage}`),
        api.get(`/attendance/absent?page=${absentPage}&per_page=${perPage}`),
      ]);
      setTodayAtt(tRes.data.attendance);
      setRecords(lRes.data.items || []);
      setPagination(lRes.data.pagination);
      setCorrections(cRes.data.items || []);
      setCorrPagination(cRes.data.pagination);
      setAbsentRows(aRes.data.items || []);
      setAbsentPagination(aRes.data.pagination);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, perPage, monthFilter, yearFilter, statusFilter, search, corrPage, absentPage, showToast]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const handleCheckIn = async () => {
    setBusy(true);
    try {
      await api.post("/attendance/check-in", { location: "Web Dashboard" });
      showToast("Checked in successfully.");
      loadAttendance();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    setBusy(true);
    try {
      await api.post("/attendance/check-out", {});
      showToast("Checked out successfully.");
      loadAttendance();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const submitCorrection = async (e) => {
    e.preventDefault();
    const reason = corrForm.reason.trim();
    if (reason.length < 3) {
      showToast("Reason must be at least 3 non-space characters.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.post("/attendance/corrections", { ...corrForm, reason });
      showToast("Correction request submitted.");
      setShowCorrModal(false);
      setCorrForm((f) => ({ ...f, reason: "" }));
      loadAttendance();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const reviewCorrection = async (id, action) => {
    setBusy(true);
    try {
      await api.post(`/attendance/corrections/${id}/review`, { action });
      showToast(`Correction ${action}.`);
      loadAttendance();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { header: "Date", accessor: "attendance_date" },
    { header: "Employee", accessor: "employee_name", render: (r) => <div><div className="fw-semibold">{r.employee_name}</div><div className="text-muted small">{r.department_name}</div></div> },
    { header: "Check In (IST)", accessor: "check_in_time", render: (r) => (r.check_in_time ? r.check_in_time.slice(11, 16) : "—") },
    { header: "Check Out (IST)", accessor: "check_out_time", render: (r) => (r.check_out_time ? r.check_out_time.slice(11, 16) : "—") },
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
                <div className="d-inline-flex gap-1">
                  <button type="button" className="btn btn-sm btn-outline-success rounded-pill px-2" disabled={busy} onClick={() => reviewCorrection(r.id, "approved")} title="Approve"><CheckCircle size={14} /></button>
                  <button type="button" className="btn btn-sm btn-outline-danger rounded-pill px-2" disabled={busy} onClick={() => reviewCorrection(r.id, "rejected")} title="Reject"><XCircle size={14} /></button>
                </div>
              ) : (
                <span className="text-muted small">Reviewed</span>
              ),
          },
        ]
      : []),
  ];

  const todayCheckIn = todayAtt?.check_in_time ? todayAtt.check_in_time.slice(11, 16) : null;
  const todayCheckOut = todayAtt?.check_out_time ? todayAtt.check_out_time.slice(11, 16) : null;
  const pendingCorrCount = corrections.filter((c) => c.status === "pending").length;

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Time & Shifts (IST)"
        title="Attendance Management"
        subtitle={
          todayCheckIn
            ? `Today: In ${todayCheckIn} ${todayCheckOut ? `• Out ${todayCheckOut} (${todayAtt.work_hours}h)` : "• Currently clocked in"}`
            : "Monitor daily check-ins, working hours, overtime, absent staff, and correction requests."
        }
        actions={
          <div className="d-flex flex-wrap gap-2">
            {user?.employee_id && !todayCheckIn && (
              <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1 px-3" disabled={busy} onClick={handleCheckIn}>
                <LogIn size={15} /> {busy ? "Processing..." : "Check In"}
              </button>
            )}
            {user?.employee_id && todayCheckIn && !todayCheckOut && (
              <button type="button" className="btn btn-warning btn-sm d-flex align-items-center gap-1 px-3 fw-semibold" disabled={busy} onClick={handleCheckOut}>
                <LogOut size={15} /> {busy ? "Processing..." : "Check Out"}
              </button>
            )}
            {user?.employee_id && (
              <button type="button" className="btn btn-accent-purple btn-sm d-flex align-items-center gap-1 px-3" onClick={() => setShowCorrModal(true)}>
                <Clock size={14} /> Request Correction
              </button>
            )}
          </div>
        }
      />

      <div className="row g-3">
        <div className="col-6 col-xl-3">
          <div className="hrms-kpi-card hrms-pastel-mint h-100" role="button" tabIndex={0} onClick={() => setTab("logs")} onKeyDown={(e) => e.key === "Enter" && setTab("logs")}>
            <div className="text-muted small fw-semibold">Today (IST)</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{todayCheckIn || (user?.employee_id ? "Not In" : "Team View")}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>
              {todayCheckOut ? `Out ${todayCheckOut} • ${todayAtt.work_hours}h` : todayCheckIn ? "Currently clocked in" : user?.employee_id ? "Ready to check in" : "Company monitoring"}
            </div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="hrms-kpi-card hrms-pastel-sky h-100" role="button" tabIndex={0} onClick={() => setTab("logs")} onKeyDown={(e) => e.key === "Enter" && setTab("logs")}>
            <div className="text-muted small fw-semibold">Attendance Logs</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{pagination?.total ?? records.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>{MONTH_NAMES[monthFilter - 1]} {yearFilter}</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="hrms-kpi-card hrms-pastel-amber h-100" role="button" tabIndex={0} onClick={() => setTab("absent")} onKeyDown={(e) => e.key === "Enter" && setTab("absent")}>
            <div className="text-muted small fw-semibold">Absent Today</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{absentPagination?.total ?? absentRows.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>Click to view roster</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className="hrms-kpi-card hrms-pastel-lilac h-100" role="button" tabIndex={0} onClick={() => setTab("corrections")} onKeyDown={(e) => e.key === "Enter" && setTab("corrections")}>
            <div className="text-muted small fw-semibold">Pending Corrections</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{pendingCorrCount}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>{corrPagination?.total ?? corrections.length} total requests</div>
          </div>
        </div>
      </div>

      <ul className="nav nav-pills flex-wrap gap-2">
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "logs" ? "active" : ""}`} onClick={() => setTab("logs")}>Attendance Logs</button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "absent" ? "active" : ""}`} onClick={() => setTab("absent")}>
            Absent Today ({absentPagination?.total ?? absentRows.length})
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link btn-sm ${tab === "corrections" ? "active" : ""}`} onClick={() => setTab("corrections")}>
            Corrections ({pendingCorrCount})
          </button>
        </li>
      </ul>

      {tab === "logs" && (
        <DataTable
          columns={columns}
          data={records}
          loading={loading}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search employee or EMP code..."
          pagination={pagination}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPerPage(sz);
            setPage(1);
          }}
          exportFilename="attendance_logs.csv"
          toolbarExtras={
            <div className="d-flex flex-wrap gap-2">
              <select
                className="form-select form-select-sm"
                style={{ width: 130 }}
                aria-label="Filter attendance by month"
                value={monthFilter}
                onChange={(e) => {
                  setMonthFilter(Number(e.target.value));
                  setPage(1);
                }}
              >
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
              <select
                className="form-select form-select-sm"
                style={{ width: 95 }}
                aria-label="Filter attendance by year"
                value={yearFilter}
                onChange={(e) => {
                  setYearFilter(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <select
                className="form-select form-select-sm"
                style={{ width: 130 }}
                aria-label="Filter attendance by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Status</option>
                <option value="present">Present</option>
                <option value="half_day">Half Day</option>
                <option value="absent">Absent</option>
              </select>
            </div>
          }
        />
      )}

      {tab === "absent" && (
        <DataTable
          columns={[
            { header: "Emp Code", accessor: "employee_code", render: (r) => <span className="fw-semibold text-brand">{r.employee_code}</span> },
            { header: "Employee", accessor: "employee_name", render: (r) => <span className="fw-semibold">{r.employee_name}</span> },
            { header: "Department", accessor: "department_name" },
            { header: "Date", accessor: "attendance_date" },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
            { header: "Details", accessor: "reason" },
          ]}
          data={absentRows}
          loading={loading}
          pagination={absentPagination}
          onPageChange={setAbsentPage}
          emptyMessage="Zero absent employees today."
          exportFilename="absent_today.csv"
        />
      )}

      {tab === "corrections" && (
        <DataTable
          columns={corrColumns}
          data={corrections}
          loading={loading}
          pagination={corrPagination}
          onPageChange={setCorrPage}
          exportFilename="attendance_corrections.csv"
        />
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
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowCorrModal(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Submitting..." : "Submit Request"}</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
