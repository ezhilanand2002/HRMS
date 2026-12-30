import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import {
  Award,
  Briefcase,
  Cake,
  CalendarOff,
  Clock,
  CreditCard,
  Search,
  UserCheck,
  UserMinus,
  Users,
} from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/PageHeader";
import DataTable, { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import { HRMS_THEME } from "../styles/tokens";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function DashboardPage() {
  const { hasRole, theme } = useAuth();
  const navigate = useNavigate();
  const now = new Date();
  const [filters, setFilters] = useState({
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    department_id: "",
    attendance_status: "",
    leave_status: "",
  });
  const [departments, setDepartments] = useState([]);
  const [data, setData] = useState(null);
  const [jobsPreview, setJobsPreview] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Absent Today Drilldown Modal (#18)
  const [showAbsentModal, setShowAbsentModal] = useState(false);
  const [absentRows, setAbsentRows] = useState([]);
  const [absentSearch, setAbsentSearch] = useState("");
  const [absentPage, setAbsentPage] = useState(1);
  const [absentPagination, setAbsentPagination] = useState({ page: 1, per_page: 10, total: 0, pages: 1, has_next: false, has_prev: false });
  const [absentLoading, setAbsentLoading] = useState(false);

  const isDark = theme === "dark";
  const palette = isDark ? HRMS_THEME.darkChartColors : HRMS_THEME.chartColors;
  const gridStroke = isDark ? "#253451" : "#E2ECFF";
  const axisTickColor = isDark ? "#CBD5E1" : "#475569";
  const primarySeriesStroke = isDark ? "#60A5FA" : "#2B59FF";

  useEffect(() => {
    api.get("/departments?per_page=100").then((res) => setDepartments(res.data.items || [])).catch(() => {});
    if (hasRole("company_admin", "hr_manager", "manager")) {
      api.get("/recruitment/jobs?per_page=3").then((res) => setJobsPreview(res.data.items || [])).catch(() => {});
    }
  }, [hasRole]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== "" && v !== null) params.append(k, v);
      });
      const res = await api.get(`/reports/dashboard?${params.toString()}`);
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load dashboard analytics."));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const loadAbsentToday = useCallback(async (pageNum = 1, qText = absentSearch) => {
    setAbsentLoading(true);
    try {
      const params = new URLSearchParams({ page: pageNum, per_page: 10 });
      if (filters.department_id) params.append("department_id", filters.department_id);
      if (qText.trim()) params.append("search", qText.trim());
      const res = await api.get(`/attendance/absent?${params.toString()}`);
      setAbsentRows(res.data.items || []);
      setAbsentPagination(res.data.pagination || { page: 1, per_page: 10, total: 0, pages: 1, has_next: false, has_prev: false });
    } catch {
      setAbsentRows([]);
    } finally {
      setAbsentLoading(false);
    }
  }, [filters.department_id, absentSearch]);

  useEffect(() => {
    if (showAbsentModal) {
      loadAbsentToday(absentPage, absentSearch);
    }
  }, [showAbsentModal, absentPage, absentSearch, loadAbsentToday]);

  const summary = data?.summary || {};
  const charts = data?.charts || {};
  const leaveCounts = summary.leave_counts || {};
  const deptDist = charts.department_distribution || [];
  const totalDeptHeadcount = deptDist.reduce((acc, d) => acc + (d.value || 0), 0);

  const kpiCards = [
    { label: "Total Employees", value: summary.total_employees ?? 0, icon: Users, color: "#0284c7", pastel: "hrms-pastel-sky", onClick: () => navigate("/employees") },
    { label: "Active Employees", value: summary.active_employees ?? 0, icon: UserCheck, color: "#059669", pastel: "hrms-pastel-mint", onClick: () => navigate("/employees?status=active") },
    { label: "Present Today", value: summary.present_today ?? 0, icon: Clock, color: "#2B59FF", pastel: "hrms-pastel-lilac", onClick: () => navigate("/attendance?status=present") },
    { label: "On Leave Today", value: summary.on_leave_today ?? 0, icon: CalendarOff, color: "#0EA5E9", pastel: "hrms-pastel-amber", onClick: () => navigate(`/leave?year=${filters.year}&status=approved`) },
    {
      label: "Absent Today",
      value: summary.absent_today ?? 0,
      icon: UserMinus,
      color: "#dc2626",
      pastel: "hrms-pastel-amber",
      onClick: () => {
        setAbsentPage(1);
        setShowAbsentModal(true);
      },
    },
    {
      label: "Pending Leave Approvals",
      value: summary.pending_leave_approvals ?? 0,
      icon: Clock,
      color: "#0F172A",
      pastel: "hrms-pastel-lilac",
      onClick: () => navigate(`/leave?year=${filters.year}&status=pending`),
    },
  ];

  if (hasRole("company_admin", "payroll_finance")) {
    kpiCards.push({
      label: "Monthly Payroll Net",
      value: `₹${Number(summary.monthly_payroll || 0).toLocaleString("en-IN")}`,
      icon: CreditCard,
      color: "#059669",
      pastel: "hrms-pastel-mint",
      onClick: () => navigate("/payroll"),
    });
  }

  return (
    <div className="d-flex flex-column gap-3">
      <PageHeader
        eyebrow="Workforce Command Center"
        title="Starting from your Dream Team"
        subtitle={`Live metrics for ${MONTH_NAMES[filters.month - 1]} ${filters.year} — attendance, leave, payroll, and talent pipeline.`}
      >
        <div className="hrms-segmented-bar">
          <div className="d-flex align-items-center px-2" style={{ flex: "1 1 140px", minWidth: 120 }}>
            <Search size={15} className="text-muted me-2 flex-shrink-0" />
            <select
              className="form-select form-select-sm"
              value={filters.department_id}
              onChange={(e) => setFilters((f) => ({ ...f, department_id: e.target.value }))}
              aria-label="Filter by department"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ flex: "1 1 115px", minWidth: 105 }}>
            <select
              className="form-select form-select-sm"
              value={filters.month}
              onChange={(e) => setFilters((f) => ({ ...f, month: Number(e.target.value) }))}
              aria-label="Filter by month"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>{m}</option>
              ))}
            </select>
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ flex: "0 1 85px", minWidth: 78 }}>
            <select
              className="form-select form-select-sm"
              value={filters.year}
              onChange={(e) => setFilters((f) => ({ ...f, year: Number(e.target.value) }))}
              aria-label="Filter by year"
            >
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ flex: "1 1 115px", minWidth: 105 }}>
            <select
              className="form-select form-select-sm"
              value={filters.attendance_status}
              onChange={(e) => setFilters((f) => ({ ...f, attendance_status: e.target.value }))}
              aria-label="Attendance status filter"
            >
              <option value="">All Attendance</option>
              <option value="present">Present</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
            </select>
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ flex: "1 1 110px", minWidth: 100 }}>
            <select
              className="form-select form-select-sm"
              value={filters.leave_status}
              onChange={(e) => setFilters((f) => ({ ...f, leave_status: e.target.value }))}
              aria-label="Leave status filter"
            >
              <option value="">All Leaves</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm px-3 ms-auto"
            onClick={() => setFilters({ month: now.getMonth() + 1, year: now.getFullYear(), department_id: "", attendance_status: "", leave_status: "" })}
          >
            Reset
          </button>
        </div>
      </PageHeader>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {/* Summary KPI Cards */}
      <div className="row g-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="col-6 col-md-4 col-xl">
              <div
                className="hrms-kpi-card h-100"
                onClick={card.onClick}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && card.onClick()}
              >
                <div className="d-flex justify-content-between align-items-start mb-2">
                  <div className={`hrms-icon-box ${card.pastel}`} style={{ color: isDark ? "#f8fafc" : card.color }}>
                    <Icon size={18} />
                  </div>
                </div>
                <div className="fs-4 fw-bold hrms-heading">{loading ? "..." : card.value}</div>
                <div className="small text-muted fw-medium">{card.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Upcoming Celebrations & Year Leave Parity Row */}
      <div className="row g-3">
        <div className="col-md-6 col-xl-4">
          <div className="hrms-card p-3 h-100">
            <div className="d-flex align-items-center gap-2 mb-2">
              <Cake size={17} className="text-brand" />
              <span className="fw-semibold small">Upcoming Birthdays (30 days)</span>
            </div>
            {(summary.upcoming_birthdays || []).length === 0 ? (
              <div className="small text-muted">No birthdays in the next 30 days.</div>
            ) : (
              summary.upcoming_birthdays.map((b) => (
                <div key={b.employee_id} className="d-flex justify-content-between small py-1 border-bottom">
                  <span className="fw-medium">{b.name}</span>
                  <span className="text-muted">{b.date}</span>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="col-md-6 col-xl-4">
          <div className="hrms-card p-3 h-100">
            <div className="d-flex align-items-center gap-2 mb-2">
              <Award size={17} className="text-success" />
              <span className="fw-semibold small">Upcoming Work Anniversaries</span>
            </div>
            {(summary.upcoming_anniversaries || []).length === 0 ? (
              <div className="small text-muted">No work anniversaries in the next 30 days.</div>
            ) : (
              summary.upcoming_anniversaries.map((a) => (
                <div key={a.employee_id} className="d-flex justify-content-between small py-1 border-bottom">
                  <span className="fw-medium">{a.name} ({a.years}y)</span>
                  <span className="text-muted">{a.date}</span>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="col-12 col-xl-4">
          <div className="hrms-card p-3 h-100 d-flex flex-column justify-content-between">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="fw-semibold small hrms-heading">Leave Requests ({filters.year})</span>
              <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none text-brand fw-semibold" onClick={() => navigate(`/leave?year=${filters.year}`)}>
                View List
              </button>
            </div>
            <div className="d-flex gap-2 flex-wrap">
              <button type="button" className="btn btn-outline-warning btn-sm flex-fill" onClick={() => navigate(`/leave?year=${filters.year}&status=pending`)}>
                Pending: <strong>{leaveCounts.pending ?? 0}</strong>
              </button>
              <button type="button" className="btn btn-outline-success btn-sm flex-fill" onClick={() => navigate(`/leave?year=${filters.year}&status=approved`)}>
                Approved: <strong>{leaveCounts.approved ?? 0}</strong>
              </button>
              <button type="button" className="btn btn-outline-danger btn-sm flex-fill" onClick={() => navigate(`/leave?year=${filters.year}&status=rejected`)}>
                Rejected: <strong>{leaveCounts.rejected ?? 0}</strong>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Consolidated 4 Non-Redundant Charts (2x2 Grid, #6 & #9) */}
      <div className="row g-3">
        <div className="col-lg-6">
          <ChartCard title={`Monthly Attendance Trend (${MONTH_NAMES[filters.month - 1]} ${filters.year})`} loading={loading} empty={!charts.attendance_trend?.length}>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={charts.attendance_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: axisTickColor }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisTickColor }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="present" name="Present" stroke={primarySeriesStroke} strokeWidth={2.4} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="late" name="Late" stroke="#f59e0b" strokeWidth={2} />
                <Line type="monotone" dataKey="absent" name="Absent" stroke="#e11d48" strokeWidth={2.2} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="col-lg-6">
          <ChartCard title="Department Distribution" loading={loading} empty={!deptDist.length}>
            <div className="row align-items-center g-2" style={{ minHeight: 260 }}>
              <div className="col-sm-6" style={{ height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={deptDist}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                      label={false}
                      labelLine={false}
                    >
                      {deptDist.map((_, idx) => (
                        <Cell key={idx} fill={palette[idx % palette.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val, name) => [`${val} employees`, name]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="col-sm-6" style={{ maxHeight: 235, overflowY: "auto" }}>
                <div className="d-flex flex-column gap-2 pe-1">
                  {deptDist.map((item, idx) => {
                    const pct = totalDeptHeadcount > 0 ? Math.round((item.value / totalDeptHeadcount) * 100) : 0;
                    return (
                      <div key={item.code || item.name} className="d-flex align-items-center justify-content-between gap-2 small">
                        <div className="d-flex align-items-center gap-2 min-w-0">
                          <span
                            className="rounded-circle flex-shrink-0"
                            style={{ width: 10, height: 10, backgroundColor: palette[idx % palette.length] }}
                          />
                          <span className="text-truncate" title={item.name} style={{ maxWidth: 165 }}>
                            {item.name}
                          </span>
                        </div>
                        <span className="fw-semibold flex-shrink-0">
                          {item.value} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </ChartCard>
        </div>

        <div className="col-lg-6">
          <ChartCard title={`Leave Statistics (Days — ${filters.year})`} loading={loading} empty={!charts.leave_statistics?.length}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={charts.leave_statistics || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisTickColor }} />
                <YAxis tick={{ fontSize: 11, fill: axisTickColor }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="approved" name="Approved" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                <Bar dataKey="rejected" name="Rejected" fill="#e11d48" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {hasRole("company_admin", "payroll_finance") ? (
          <div className="col-lg-6">
            <ChartCard title={`Payroll Overview (${filters.year})`} loading={loading} empty={!charts.payroll_overview?.length}>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={charts.payroll_overview || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: axisTickColor }} />
                  <YAxis tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip formatter={(val) => `₹${Number(val || 0).toLocaleString("en-IN")}`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area type="monotone" dataKey="gross" name="Gross Pay (₹)" stroke={primarySeriesStroke} fill={primarySeriesStroke} fillOpacity={0.14} />
                  <Area type="monotone" dataKey="net" name="Net Pay (₹)" stroke="#10b981" fill="#10b981" fillOpacity={0.22} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        ) : (
          <div className="col-lg-6">
            <ChartCard title={`Employee Performance (${filters.year})`} loading={loading} empty={!charts.performance_summary?.length}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={charts.performance_summary || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="department" tick={{ fontSize: 11, fill: axisTickColor }} />
                  <YAxis domain={[0, 5]} tick={{ fontSize: 11, fill: axisTickColor }} />
                  <Tooltip />
                  <Bar dataKey="avg_rating" name="Avg Rating" fill={primarySeriesStroke} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        )}
      </div>

      {/* Featured Open Jobs Preview (Employee Card "Our Employees" removed per #5; full directory lives in Employees module) */}
      {hasRole("company_admin", "hr_manager", "manager") && (
        <div className="hrms-card p-3">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div className="d-flex align-items-center gap-2">
              <Briefcase size={18} className="text-brand" />
              <h6 className="fw-bold mb-0">Featured Job Openings</h6>
            </div>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => navigate("/recruitment")}>
              View All
            </button>
          </div>
          {jobsPreview.length === 0 ? (
            <div className="text-muted small py-2">No active job postings.</div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {jobsPreview.map((job) => (
                <div key={job.id} className="hrms-job-row">
                  <div>
                    <div className="fw-semibold">{job.title}</div>
                    <div className="small text-muted">
                      {job.department_name || "General"} • {job.branch_name || "HQ"} • {job.openings_count} opening(s)
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm px-3"
                    onClick={() => navigate(`/recruitment?job_id=${job.id}`)}
                  >
                    View Applicants ({job.candidate_count ?? job.applicant_count ?? 0})
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Absent Today Modal (#18) */}
      <ModalDialog show={showAbsentModal} title={`Absent Today (${summary.today || "Today"} — ${absentPagination.total})`} size="lg" onClose={() => setShowAbsentModal(false)}>
        <DataTable
          loading={absentLoading}
          data={absentRows}
          searchValue={absentSearch}
          onSearchChange={(val) => {
            setAbsentSearch(val);
            setAbsentPage(1);
          }}
          searchPlaceholder="Search absent employees..."
          pagination={absentPagination}
          onPageChange={setAbsentPage}
          emptyMessage="Zero absent employees today."
          columns={[
            { header: "Emp Code", accessor: "employee_code", render: (r) => <span className="fw-semibold text-brand">{r.employee_code}</span> },
            { header: "Name", accessor: "employee_name", render: (r) => <span className="fw-semibold">{r.employee_name}</span> },
            { header: "Department", accessor: "department_name" },
            { header: "Status", accessor: "status", render: (r) => <StatusBadge status={r.status} /> },
            { header: "Reason", accessor: "reason" },
          ]}
        />
      </ModalDialog>
    </div>
  );
}

function ChartCard({ title, loading, empty, children }) {
  return (
    <div className="hrms-card p-3 h-100">
      <div className="fw-bold small mb-3">{title}</div>
      {loading ? (
        <div className="d-flex align-items-center justify-content-center text-muted small" style={{ height: 260 }}>
          <div className="spinner-border spinner-border-sm text-primary me-2" /> Loading chart...
        </div>
      ) : empty ? (
        <div className="d-flex align-items-center justify-content-center text-muted small" style={{ height: 260 }}>
          No data available for the selected filters.
        </div>
      ) : (
        children
      )}
    </div>
  );
}
