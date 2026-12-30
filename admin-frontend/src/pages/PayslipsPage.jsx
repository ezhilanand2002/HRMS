import React, { useCallback, useEffect, useState } from "react";
import { Eye, Printer } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import DataTable from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function PayslipsPage() {
  const { showToast } = useToast();
  const [slips, setSlips] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const loadPayslips = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/payslips?page=${page}&per_page=20`);
      setSlips(res.data.items || []);
      setPagination(res.data.pagination || null);
    } catch (err) {
      const msg = getErrorMessage(err);
      if (msg) showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [page, showToast]);

  useEffect(() => {
    loadPayslips();
  }, [loadPayslips]);

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Earnings & Tax Statements"
        title="Monthly Payslips"
        subtitle="Inspect, verify, and print itemized monthly salary statements."
      />

      <div className="row g-3">
        <div className="col-sm-4">
          <div className="hrms-card hrms-pastel-sky p-3 h-100">
            <div className="text-muted small fw-semibold">Published Payslips</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{pagination?.total ?? slips.length}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>Available in your scope</div>
          </div>
        </div>
        <div className="col-sm-4">
          <div className="hrms-card hrms-pastel-lilac p-3 h-100">
            <div className="text-muted small fw-semibold">Latest Pay Period</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">{slips[0] ? `${MONTH_NAMES[(slips[0].month || 1) - 1]} ${slips[0].year}` : "—"}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>{slips[0]?.payslip_number || "No statement issued yet"}</div>
          </div>
        </div>
        <div className="col-sm-4">
          <div className="hrms-card hrms-pastel-mint p-3 h-100">
            <div className="text-muted small fw-semibold">Latest Net Pay</div>
            <div className="fs-4 fw-bold hrms-heading mt-1">₹{Number(slips[0]?.net_pay || 0).toLocaleString("en-IN")}</div>
            <div className="text-muted mt-1" style={{ fontSize: "0.75rem" }}>{slips[0]?.employee_name || "Itemized INR statement"}</div>
          </div>
        </div>
      </div>

      <DataTable
        loading={loading}
        data={slips}
        pagination={pagination}
        onPageChange={setPage}
        exportFilename="payslips.csv"
        columns={[
          { header: "Payslip #", accessor: "payslip_number", render: (r) => <span className="fw-semibold text-brand">{r.payslip_number}</span> },
          { header: "Employee", accessor: "employee_name" },
          {
            header: "Period",
            accessor: "month",
            render: (r) => `${MONTH_NAMES[(r.month || 1) - 1]} ${r.year}`,
            exportValue: (r) => `${MONTH_NAMES[(r.month || 1) - 1]} ${r.year}`,
          },
          { header: "Gross Pay", accessor: "gross_pay", render: (r) => `₹${Number(r.gross_pay || 0).toLocaleString("en-IN")}` },
          { header: "Deductions", accessor: "total_deductions", render: (r) => `₹${Number(r.total_deductions || 0).toLocaleString("en-IN")}` },
          { header: "Net Pay", accessor: "net_pay", render: (r) => <span className="fw-bold text-success">₹{Number(r.net_pay || 0).toLocaleString("en-IN")}</span> },
          {
            header: "Actions",
            align: "right",
            sortable: false,
            render: (r) => (
              <button type="button" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1" onClick={() => setSelected(r)}>
                <Eye size={14} /> View
              </button>
            ),
          },
        ]}
      />

      <ModalDialog show={Boolean(selected)} title={`Payslip ${selected?.payslip_number || ""}`} size="lg" onClose={() => setSelected(null)}>
        {selected && (
          <div className="d-flex flex-column gap-3">
            <div className="hrms-card hrms-pastel-sky p-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <h5 className="fw-bold mb-0">{selected.snapshot_data?.company_name || "QoroLabs Technologies"}</h5>
                <div className="small text-muted">Period: {MONTH_NAMES[(selected.month || 1) - 1]} {selected.year}</div>
              </div>
              <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill d-flex align-items-center gap-1 px-3" onClick={() => window.print()}>
                <Printer size={14} /> Print
              </button>
            </div>
            <div className="row small px-1">
              <div className="col-6"><strong>Employee:</strong> {selected.employee_name} ({selected.employee_code})</div>
              <div className="col-6"><strong>Department:</strong> {selected.department_name || "—"}</div>
            </div>
            <div className="row g-3">
              <div className="col-md-6">
                <div className="hrms-card p-3 h-100">
                  <h6 className="fw-semibold text-success small text-uppercase">Earnings</h6>
                  <ul className="list-group list-group-flush small">
                    {(selected.snapshot_data?.earnings || []).map((e, i) => (
                      <li key={i} className="list-group-item bg-transparent d-flex justify-content-between px-0">
                        <span>{e.name}</span><span>₹{Number(e.amount).toLocaleString("en-IN")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="col-md-6">
                <div className="hrms-card p-3 h-100">
                  <h6 className="fw-semibold text-danger small text-uppercase">Deductions</h6>
                  <ul className="list-group list-group-flush small">
                    {(selected.snapshot_data?.deductions || []).length === 0 ? (
                      <li className="list-group-item bg-transparent px-0 text-muted">No deductions</li>
                    ) : (
                      selected.snapshot_data.deductions.map((d, i) => (
                        <li key={i} className="list-group-item bg-transparent d-flex justify-content-between px-0">
                          <span>{d.name}</span><span>₹{Number(d.amount).toLocaleString("en-IN")}</span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>
            </div>
            <div className="hrms-card hrms-pastel-mint p-3 d-flex justify-content-between align-items-center">
              <span className="fw-semibold">Net Salary Payable</span>
              <span className="fs-5 fw-bold text-success hrms-heading">₹{Number(selected.net_pay || 0).toLocaleString("en-IN")}</span>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
