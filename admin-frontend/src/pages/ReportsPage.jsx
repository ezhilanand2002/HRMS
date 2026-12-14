import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DataTable from "../components/DataTable";
import PageHeader from "../components/PageHeader";

export default function ReportsPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [reportType, setReportType] = useState("department");
  const [departments, setDepartments] = useState([]);
  const [deptId, setDeptId] = useState("");
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/departments").then((r) => setDepartments(r.data.items || [])).catch(() => {});
  }, []);

  const loadReport = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ type: reportType, month, year });
      if (deptId) params.append("department_id", deptId);
      const { data } = await api.get(`/reports/summary?${params.toString()}`);
      setItems(data.items || []);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [reportType, deptId, month, year]);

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
      { header: "Present Logs", accessor: "present" },
      { header: "Late Logs", accessor: "late" },
      { header: "Absent Logs", accessor: "absent" },
      { header: "Total Work Hours", accessor: "total_hours" },
    ],
    leave: [
      { header: "Department", accessor: "department" },
      { header: "Requests", accessor: "requests" },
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
      { header: "Month", accessor: "month" },
      { header: "Employees", accessor: "total_employees" },
      { header: "Total Gross", accessor: "total_gross" },
      { header: "Total Net", accessor: "total_net" },
      { header: "Status", accessor: "status" },
    ],
  };

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Business Intelligence"
        title="Reports & Analytics"
        subtitle="Filterable cross-module analytical summaries with chart visualizations and CSV export."
      >
        <div className="hrms-segmented-bar" style={{ maxWidth: 520 }}>
          <div className="flex-grow-1" style={{ minWidth: 150 }}>
            <select className="form-select form-select-sm" value={deptId} onChange={(e) => setDeptId(e.target.value)}>
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="hrms-segmented-divider" />
          <div style={{ minWidth: 100 }}>
            <select className="form-select form-select-sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Month {String(i + 1).padStart(2, "0")}</option>)}
            </select>
          </div>
          <div className="hrms-segmented-divider" />
          <div style={{ minWidth: 90 }}>
            <select className="form-select form-select-sm" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {[2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <button type="button" className="btn btn-primary btn-sm px-3" onClick={loadReport}>Generate</button>
        </div>
      </PageHeader>

      <ul className="nav nav-pills gap-2">
        {reportTabs.map((t) => (
          <li className="nav-item" key={t.id}>
            <button type="button" className={`nav-link btn-sm ${reportType === t.id ? "active" : ""}`} onClick={() => setReportType(t.id)}>
              {t.label} Report
            </button>
          </li>
        ))}
      </ul>

      {items.length > 0 && (reportType === "department" || reportType === "attendance" || reportType === "leave") && (
        <div className="hrms-card p-3">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={items}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" />
              <XAxis dataKey={reportType === "department" ? "name" : "department"} fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip />
              <Legend />
              {reportType === "department" && <Bar dataKey="active_employees" name="Active Staff" fill="#ff4757" radius={[4, 4, 0, 0]} />}
              {reportType === "attendance" && <Bar dataKey="total_hours" name="Total Hours" fill="#0f2c3f" radius={[4, 4, 0, 0]} />}
              {reportType === "leave" && <Bar dataKey="approved_days" name="Approved Days" fill="#10b981" radius={[4, 4, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <DataTable loading={loading} data={items} columns={columnsByType[reportType]} exportFilename={`${reportType}_report.csv`} />
    </div>
  );
}
