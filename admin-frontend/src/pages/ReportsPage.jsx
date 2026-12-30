import React, { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable from "../components/DataTable";
import PageHeader from "../components/PageHeader";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function ReportsPage() {
  const { hasRole, theme } = useAuth();
  const { showToast } = useToast();
  const nowYear = new Date().getFullYear();

  const [reportType, setReportType] = useState("department");
  const [departments, setDepartments] = useState([]);
  const [deptId, setDeptId] = useState("");
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(nowYear);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const isDark = theme === "dark";
  const gridStroke = isDark ? "#334155" : "#e4e7ec";
  const axisTickColor = isDark ? "#cbd5e1" : "#475467";
  const barPrimary = isDark ? "#38bdf8" : "#0f2c3f";

  useEffect(() => {
    api.get("/departments?per_page=100").then((r) => setDepartments(r.data.items || [])).catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ type: reportType, month, year, page, per_page: 25 });
      if (deptId) params.append("department_id", deptId);
      const { data } = await api.get(`/reports/summary?${params.toString()}`);
      setItems(data.items || []);
      setPagination(data.pagination || null);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
      setItems([]);
      setPagination(null);
    } finally {
      setLoading(false);
    }
  }, [reportType, deptId, month, year, page, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const reportTabs = [
    { id: "department", label: "Department" },
    { id: "employee", label: "Employee" },
    { id: "attendance", label: "Attendance" },
    { id: "leave", label: "Leave" },
    { id: "performance", label: "Performance" },
    { id: "recruitment", label: "Recruitment" },
  ];
  if (hasRole("company_admin", "payroll_finance")) {
    reportTabs.push({ id: "payroll", label: "Payroll" });
  }

  const columnsByType = {
    department: [
      { header: "Code", accessor: "code" },
      { header: "Department", accessor: "name" },
      { header: "Active Employees", accessor: "active_employees" },
      { header: "Total Employees", accessor: "total_employees" },
    ],
    employee: [
      { header: "Code", accessor: "employee_code" },
      { header: "Name", accessor: "full_name" },
      { header: "Department", accessor: "department_name" },
      { header: "Designation", accessor: "designation_title" },
      { header: "Status", accessor: "employment_status" },
    ],
    attendance: [
      { header: "Department", accessor: "department" },
      {
        header: "Month",
        accessor: "month",
        render: (r) => (typeof r.month === "number" ? MONTH_NAMES[(r.month || 1) - 1] : r.month || r.month_name),
        exportValue: (r) => (typeof r.month === "number" ? MONTH_NAMES[(r.month || 1) - 1] : r.month || r.month_name),
      },
      { header: "Year", accessor: "year" },
      { header: "Present Days", accessor: "present" },
      { header: "Late Logs", accessor: "late" },
      { header: "Absent Days", accessor: "absent" },
      { header: "On Leave", accessor: "on_leave" },
    ],
    leave: [
      { header: "Department", accessor: "department" },
      { header: "Requests", accessor: "requests" },
      { header: "Approved", accessor: "approved" },
      { header: "Approved Days", accessor: "approved_days" },
      { header: "Pending", accessor: "pending" },
      { header: "Rejected", accessor: "rejected" },
    ],
    performance: [
      { header: "Employee", accessor: "employee_name" },
      { header: "Department", accessor: "department_name" },
      { header: "Cycle", accessor: "cycle_name" },
      { header: "Final Rating", accessor: "final_rating" },
      { header: "Status", accessor: "status" },
    ],
    recruitment: [
      { header: "Job Title", accessor: "title" },
      { header: "Department", accessor: "department_name" },
      { header: "Openings", accessor: "openings_count" },
      { header: "Candidates", accessor: "candidate_count" },
      { header: "Status", accessor: "status" },
    ],
    payroll: [
      { header: "Run Code", accessor: "run_code" },
      { header: "Month", accessor: "month_name", render: (r) => r.month_name || MONTH_NAMES[(r.month || 1) - 1] },
      { header: "Year", accessor: "year" },
      { header: "Employees", accessor: "total_employees" },
      { header: "Total Gross (₹)", accessor: "total_gross", render: (r) => `₹${Number(r.total_gross || 0).toLocaleString("en-IN")}` },
      { header: "Total Net (₹)", accessor: "total_net", render: (r) => `₹${Number(r.total_net || 0).toLocaleString("en-IN")}` },
      { header: "Status", accessor: "status" },
    ],
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Business Intelligence"
        title="Reports & Analytics"
        subtitle={`Analytical report for ${MONTH_NAMES[month - 1]} ${year} with chart visualizations and CSV export.`}
      >
        <div className="hrms-segmented-bar" style={{ maxWidth: 560 }}>
          <div className="flex-grow-1" style={{ minWidth: 150 }}>
            <select
              className="form-select form-select-sm"
              value={deptId}
              onChange={(e) => {
                setDeptId(e.target.value);
                setPage(1);
              }}
              aria-label="Filter report by department"
            >
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="hrms-segmented-divider" />
          <div style={{ minWidth: 130 }}>
            <select
              className="form-select form-select-sm"
              value={month}
              onChange={(e) => {
                setMonth(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Filter report by month"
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
              value={year}
              onChange={(e) => {
                setYear(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Filter report by year"
            >
              {[nowYear - 1, nowYear, nowYear + 1].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <button type="button" className="btn btn-primary btn-sm px-3" disabled={loading} onClick={loadReport}>
            {loading ? "Loading..." : "Generate"}
          </button>
        </div>
      </PageHeader>

      <ul className="nav nav-pills flex-wrap gap-2">
        {reportTabs.map((t) => (
          <li className="nav-item" key={t.id}>
            <button
              type="button"
              className={`nav-link btn-sm ${reportType === t.id ? "active" : ""}`}
              onClick={() => {
                setReportType(t.id);
                setPage(1);
              }}
            >
              {t.label} Report
            </button>
          </li>
        ))}
      </ul>

      {items.length > 0 && (reportType === "department" || reportType === "attendance" || reportType === "leave") && (
        <div className="hrms-card p-3">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={items}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey={reportType === "department" ? "name" : "department"} tick={{ fontSize: 12, fill: axisTickColor }} />
              <YAxis tick={{ fontSize: 12, fill: axisTickColor }} />
              <Tooltip />
              <Legend />
              {reportType === "department" && <Bar dataKey="active_employees" name="Active Staff" fill="#2B59FF" radius={[4, 4, 0, 0]} />}
              {reportType === "attendance" && (
                <>
                  <Bar dataKey="present" name="Present Days" fill={barPrimary} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="absent" name="Absent Days" fill="#64748B" radius={[4, 4, 0, 0]} />
                </>
              )}
              {reportType === "leave" && <Bar dataKey="approved_days" name="Approved Days" fill="#10b981" radius={[4, 4, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <DataTable
        loading={loading}
        data={items}
        columns={columnsByType[reportType]}
        pagination={pagination}
        onPageChange={setPage}
        exportFilename={`${reportType}_${MONTH_NAMES[month - 1]}_${year}_report.csv`}
      />
    </div>
  );
}
