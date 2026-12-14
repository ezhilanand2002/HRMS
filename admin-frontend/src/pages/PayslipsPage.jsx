import React, { useEffect, useState } from "react";
import { Eye, Printer } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import DataTable from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import PageHeader from "../components/PageHeader";

export default function PayslipsPage() {
  const { showToast } = useToast();
  const [slips, setSlips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api.get("/payslips")
      .then((res) => setSlips(res.data.items || []))
      .catch((err) => showToast(getErrorMessage(err), "error"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="d-flex flex-column gap-4">
      <PageHeader
        eyebrow="Earnings & Tax Statements"
        title="Monthly Payslips"
        subtitle="Inspect, verify, and print itemized monthly salary statements."
      />

      <DataTable
        loading={loading}
        data={slips}
        exportFilename="payslips.csv"
        columns={[
          { header: "Payslip #", accessor: "payslip_number", render: (r) => <span className="fw-semibold text-brand">{r.payslip_number}</span> },
          { header: "Employee", accessor: "employee_name" },
          { header: "Period", accessor: "month", render: (r) => `${String(r.month).padStart(2, "0")}/${r.year}` },
          { header: "Gross Pay", accessor: "gross_pay", render: (r) => `₹${r.gross_pay.toLocaleString("en-IN")}` },
          { header: "Deductions", accessor: "total_deductions", render: (r) => `₹${r.total_deductions.toLocaleString("en-IN")}` },
          { header: "Net Pay", accessor: "net_pay", render: (r) => <span className="fw-bold text-success">₹{r.net_pay.toLocaleString("en-IN")}</span> },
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
            <div className="d-flex justify-content-between border-bottom pb-2">
              <div>
                <h5 className="fw-bold mb-0">{selected.snapshot_data?.company_name || "QoroLabs Technologies"}</h5>
                <div className="small text-muted">Period: {String(selected.month).padStart(2, "0")}/{selected.year}</div>
              </div>
              <button type="button" className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1" onClick={() => window.print()}>
                <Printer size={14} /> Print
              </button>
            </div>
            <div className="row small">
              <div className="col-6"><strong>Employee:</strong> {selected.employee_name} ({selected.employee_code})</div>
              <div className="col-6"><strong>Department:</strong> {selected.department_name || "—"}</div>
            </div>
            <div className="row g-3">
              <div className="col-md-6">
                <h6 className="fw-semibold text-success small text-uppercase">Earnings</h6>
                <ul className="list-group list-group-flush small">
                  {(selected.snapshot_data?.earnings || []).map((e, i) => (
                    <li key={i} className="list-group-item d-flex justify-content-between px-0">
                      <span>{e.name}</span><span>₹{Number(e.amount).toLocaleString("en-IN")}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="col-md-6">
                <h6 className="fw-semibold text-danger small text-uppercase">Deductions</h6>
                <ul className="list-group list-group-flush small">
                  {(selected.snapshot_data?.deductions || []).length === 0 ? (
                    <li className="list-group-item px-0 text-muted">No deductions</li>
                  ) : (
                    selected.snapshot_data.deductions.map((d, i) => (
                      <li key={i} className="list-group-item d-flex justify-content-between px-0">
                        <span>{d.name}</span><span>₹{Number(d.amount).toLocaleString("en-IN")}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
            <div className="p-3 rounded-3 bg-success bg-opacity-10 d-flex justify-content-between align-items-center">
              <span className="fw-semibold">Net Salary Payable</span>
              <span className="fs-5 fw-bold text-success">₹{selected.net_pay.toLocaleString("en-IN")}</span>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
