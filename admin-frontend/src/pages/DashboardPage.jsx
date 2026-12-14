import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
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

const CHART_COLORS = ["#ff4757", "#0f2c3f", "#10b981", "#f59e0b", "#6366f1", "#0ea5e9"];

export default function DashboardPage() {
  const { hasRole } = useAuth();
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
  const [teamPreview, setTeamPreview] = useState([]);
  const [jobsPreview, setJobsPreview] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/departments").then((res) => setDepartments(res.data.items || [])).catch(() => {});
    api.get("/employees?per_page=3").then((res) => setTeamPreview(res.data.items || [])).catch(() => {});
    if (hasRole("company_admin", "hr_manager", "manager")) {
      api.get("/recruitment/jobs?per_page=3").then((res) => setJobsPreview(res.data.items || [])).catch(() => {});
    }
  }, []);

  const loadDashboard = async () => {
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
  };

  useEffect(() => {
    loadDashboard();
  }, [filters]);

  const summary = data?.summary || {};
  const charts = data?.charts || {};

  const kpiCards = [
    { label: "Total Employees", value: summary.total_employees ?? 0, icon: Users, color: "#0f2c3f", path: "/employees" },
    { label: "Active Employees", value: summary.active_employees ?? 0, icon: UserCheck, color: "#10b981", path: "/employees?status=active" },
    { label: "Present Today", value: summary.present_today ?? 0, icon: Clock, color: "#0ea5e9", path: "/attendance" },
    { label: "On Leave Today", value: summary.on_leave_today ?? 0, icon: CalendarOff, color: "#f59e0b", path: "/leave" },
    { label: "Absent Today", value: summary.absent_today ?? 0, icon: UserMinus, color: "#ff4757", path: "/attendance" },
    { label: "Pending Leave Approvals", value: summary.pending_leave_approvals ?? 0, icon: Clock, color: "#6366f1", path: "/leave?status=pending" },
  ];

  if (hasRole("company_admin", "payroll_finance")) {
    kpiCards.push({
      label: "Monthly Payroll Net",
      value: `₹${Number(summary.monthly_payroll || 0).toLocaleString("en-IN")}`,
      icon: CreditCard,
      color: "#059669",
      path: "/payroll",
    });
  }

  return (
    <div className="d-flex flex-column gap-4">
      {/* HR Crew Signature Dark Hero Banner + Segmented White Filter Bar */}
      <PageHeader
        eyebrow="Workforce Command Center"
        title="Starting from your Dream Team"
        subtitle="Live workforce metrics, attendance trends, leave approvals, payroll insights, and talent pipeline."
      >
        <div className="hrms-segmented-bar">
          <div className="d-flex align-items-center px-2 flex-grow-1" style={{ minWidth: 130 }}>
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
          <div style={{ minWidth: 110 }}>
            <select
              className="form-select form-select-sm"
              value={filters.month}
              onChange={(e) => setFilters((f) => ({ ...f, month: Number(e.target.value) }))}
              aria-label="Filter by month"
            >
              {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, idx) => (
                <option key={m} value={idx + 1}>{m}</option>
              ))}
            </select>
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ minWidth: 90 }}>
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
          <div style={{ minWidth: 130 }}>
            <select
              className="form-select form-select-sm"
              value={filters.attendance_status}
              onChange={(e) => setFilters((f) => ({ ...f, attendance_status: e.target.value }))}
              aria-label="Filter attendance status"
            >
              <option value="">All Attendance</option>
              <option value="present">Present</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
            </select>
          </div>
          <div className="hrms-segmented-divider d-none d-md-block" />
          <div style={{ minWidth: 120 }}>
            <select
              className="form-select form-select-sm"
              value={filters.leave_status}
              onChange={(e) => setFilters((f) => ({ ...f, leave_status: e.target.value }))}
              aria-label="Filter leave status"
            >
              <option value="">All Leaves</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <button type="button" className="btn btn-primary btn-sm px-3 ms-auto" onClick={loadDashboard}>
            Refresh
          </button>
        </div>
      </PageHeader>

      {error && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center py-2">
          <span className="small">{error}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={loadDashboard}>Retry</button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="row g-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="col-12 col-sm-6 col-xl-3">
              <div className="hrms-kpi-card h-100 d-flex align-items-center justify-content-between" onClick={() => navigate(card.path)}>
                <div>
                  <div className="text-muted small fw-semibold mb-1">{card.label}</div>
                  <div className="fs-4 fw-bold">{loading ? "..." : card.value}</div>
                </div>
                <div className="hrms-icon-box" style={{ backgroundColor: `${card.color}18`, color: card.color }}>
                  <Icon size={20} />
                </div>
              </div>
            </div>
          );
        })}

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="hrms-kpi-card h-100" onClick={() => navigate("/employees")}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="text-muted small fw-semibold">Upcoming Birthdays</span>
              <Cake size={18} className="text-brand" />
            </div>
            {(summary.upcoming_birthdays || []).length === 0 ? (
              <div className="small text-muted">None in next 30 days</div>
            ) : (
              summary.upcoming_birthdays.slice(0, 2).map((b) => (
                <div key={b.employee_id} className="small fw-medium text-truncate">
                  {b.name} <span className="text-muted">({b.date})</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <div className="hrms-kpi-card h-100" onClick={() => navigate("/employees")}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="text-muted small fw-semibold">Work Anniversaries</span>
              <Award size={18} className="text-warning" />
            </div>
            {(summary.upcoming_anniversaries || []).length === 0 ? (
              <div className="small text-muted">None in next 30 days</div>
            ) : (
              summary.upcoming_anniversaries.slice(0, 2).map((a) => (
                <div key={a.employee_id} className="small fw-medium text-truncate">
                  {a.name} <span className="text-muted">({a.years} yr)</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Interactive Recharts Grid */}
      <div className="row g-3">
        <div className="col-lg-8">
          <ChartCard title="1. Monthly Attendance Trend" loading={loading} empty={(charts.attendance_trend || []).length === 0}>
            <ResponsiveContainer width="100%" height={270}>
              <LineChart data={charts.attendance_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" />
                <XAxis dataKey="date" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="present" name="Present" stroke="#0f2c3f" strokeWidth={2.5} />
                <Line type="monotone" dataKey="late" name="Late" stroke="#f59e0b" strokeWidth={2} />
                <Line type="monotone" dataKey="absent" name="Absent" stroke="#ff4757" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="col-lg-4">
          <ChartCard title="2. Department Distribution" loading={loading} empty={(charts.department_distribution || []).length === 0}>
            <ResponsiveContainer width="100%" height={270}>
              <PieChart>
                <Pie data={charts.department_distribution || []} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                  {(charts.department_distribution || []).map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="col-lg-6">
          <ChartCard title="3. Leave Statistics (Days)" loading={loading} empty={(charts.leave_statistics || []).length === 0}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={charts.leave_statistics || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" />
                <XAxis dataKey="name" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="approved" name="Approved" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejected" name="Rejected" fill="#ff4757" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="col-lg-6">
          <ChartCard
            title="4. Payroll Overview"
            loading={loading}
            empty={!hasRole("company_admin", "payroll_finance") || (charts.payroll_overview || []).length === 0}
            emptyText={hasRole("company_admin", "payroll_finance") ? "No payroll runs for this year." : "Restricted to Payroll & Admin roles."}
          >
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={charts.payroll_overview || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" />
                <XAxis dataKey="period" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="gross" name="Gross Pay" stroke="#0f2c3f" fill="#0f2c3f33" />
                <Area type="monotone" dataKey="net" name="Net Pay" stroke="#ff4757" fill="#ff475733" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="col-lg-6">
          <ChartCard title="5. Employee Performance (Avg Rating)" loading={loading} empty={(charts.performance_summary || []).length === 0}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={charts.performance_summary || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" />
                <XAxis dataKey="department" fontSize={12} />
                <YAxis domain={[0, 5]} fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="avg_rating" name="Avg Rating (out of 5)" fill="#ff4757" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="col-lg-6">
          <ChartCard title="6. Employee Growth" loading={loading} empty={(charts.employee_growth || []).length === 0}>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={charts.employee_growth || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="headcount" name="Total Headcount" stroke="#0f2c3f" strokeWidth={2.5} />
                <Line type="monotone" dataKey="new_hires" name="New Hires" stroke="#10b981" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>

      {/* Template-inspired "Featured Jobs" & "Our Employees" Quick Showcase */}
      {(jobsPreview.length > 0 || teamPreview.length > 0) && (
        <div className="row g-3">
          {jobsPreview.length > 0 && (
            <div className="col-lg-6">
              <div className="hrms-card p-3 h-100">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="fw-bold mb-0">Featured Openings</h6>
                  <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => navigate("/recruitment")}>View All</button>
                </div>
                <div className="d-flex flex-column gap-2">
                  {jobsPreview.map((j) => (
                    <div key={j.id} className="hrms-job-row">
                      <div className="d-flex align-items-center gap-3">
                        <div className="hrms-icon-box bg-danger bg-opacity-10 text-brand">
                          <Briefcase size={18} />
                        </div>
                        <div>
                          <div className="fw-semibold small">{j.title}</div>
                          <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                            {j.department_name || "General"} • {j.salary_range || "Competitive"}
                          </div>
                        </div>
                      </div>
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => navigate("/recruitment")}>
                        Review ({j.candidate_count})
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {teamPreview.length > 0 && (
            <div className={jobsPreview.length > 0 ? "col-lg-6" : "col-12"}>
              <div className="hrms-card p-3 h-100">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="fw-bold mb-0">Our Employees</h6>
                  <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => navigate("/employees")}>Directory</button>
                </div>
                <div className="row g-2">
                  {teamPreview.map((emp) => (
                    <div key={emp.id} className="col-sm-4">
                      <div className="hrms-profile-card h-100 p-3" style={{ cursor: "pointer" }} onClick={() => navigate(`/employees/${emp.id}`)}>
                        <div className="hrms-avatar-circle mx-auto mb-2" style={{ width: 52, height: 52, fontSize: "1rem" }}>
                          {emp.first_name[0]}{emp.last_name[0]}
                        </div>
                        <div className="fw-bold small text-truncate">{emp.full_name}</div>
                        <div className="text-muted text-truncate" style={{ fontSize: "0.72rem" }}>{emp.designation_title || "Staff"}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChartCard({ title, loading, empty, emptyText = "No data available for selected filters.", children }) {
  return (
    <div className="hrms-card p-3 h-100">
      <div className="fw-bold small mb-3">{title}</div>
      {loading ? (
        <div className="d-flex align-items-center justify-content-center" style={{ height: 260 }}>
          <div className="spinner-border text-primary spinner-border-sm me-2" />
          <span className="small text-muted">Loading chart...</span>
        </div>
      ) : empty ? (
        <div className="d-flex align-items-center justify-content-center text-muted small" style={{ height: 260 }}>
          {emptyText}
        </div>
      ) : (
        children
      )}
    </div>
  );
}
