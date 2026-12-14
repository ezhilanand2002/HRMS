import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Building2, Calendar, Download, FileText, Mail, MapPin, Phone, Trash2, Upload } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { StatusBadge } from "../components/DataTable";

export default function EmployeeProfilePage() {
  const { id } = useParams();
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [emp, setEmp] = useState(null);
  const [docs, setDocs] = useState([]);
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);

  const [docTitle, setDocTitle] = useState("");
  const [docType, setDocType] = useState("id_proof");
  const [docFile, setDocFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/employees/${id}`);
      setEmp(data.employee);
      try {
        const dRes = await api.get(`/employees/${id}/documents`);
        setDocs(dRes.data.items || []);
      } catch {
        setDocs([]);
      }
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!docFile) return showToast("Please choose a file.", "warning");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", docTitle || docFile.name);
      fd.append("document_type", docType);
      fd.append("file", docFile);
      await api.post(`/employees/${id}/documents`, fd);
      showToast("Document uploaded.");
      setDocTitle("");
      setDocFile(null);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc) => {
    try {
      const res = await api.get(`/employees/documents/${doc.id}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const handleDeleteDoc = async (docId) => {
    try {
      await api.delete(`/employees/documents/${docId}`);
      showToast("Document deleted.");
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  if (loading) return <div className="p-5 text-center text-muted">Loading employee profile...</div>;
  if (!emp) return <div className="alert alert-warning">Employee profile unavailable.</div>;

  return (
    <div className="d-flex flex-column gap-4">
      {/* Template-matched Profile Cover Banner with Overlapping Circular Avatar */}
      <div className="hrms-card overflow-hidden">
        <div className="hrms-hero-banner rounded-0 p-4 pb-5">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <div className="text-uppercase fw-bold small" style={{ color: "#ff8590" }}>Employee Profile</div>
              <h3 className="fw-bold text-white mb-0">{emp.full_name}</h3>
              <div className="small opacity-75">{emp.designation_title || "Staff"} • {emp.department_name || "General"}</div>
            </div>
            <StatusBadge status={emp.employment_status} />
          </div>
        </div>
        <div className="px-4 pb-3 d-flex flex-wrap align-items-end justify-content-between gap-3" style={{ marginTop: -36 }}>
          <div className="d-flex align-items-end gap-3 position-relative" style={{ zIndex: 2 }}>
            <div className="hrms-avatar-circle" style={{ width: 84, height: 84, fontSize: "1.6rem" }}>
              {emp.first_name[0]}{emp.last_name[0]}
            </div>
            <div className="pb-1">
              <div className="fw-bold">{emp.employee_code}</div>
              <div className="text-muted small">{emp.work_location || "Office"} • {emp.branch_name || "HQ"}</div>
            </div>
          </div>
          <ul className="nav nav-pills gap-2">
            <li className="nav-item">
              <button type="button" className={`nav-link btn-sm ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
                Profile & Employment
              </button>
            </li>
            <li className="nav-item">
              <button type="button" className={`nav-link btn-sm ${tab === "documents" ? "active" : ""}`} onClick={() => setTab("documents")}>
                Documents ({docs.length})
              </button>
            </li>
          </ul>
        </div>
      </div>

      {tab === "overview" && (
        <div className="row g-3">
          {/* Left Main Column (About & Employment Timeline) */}
          <div className="col-lg-8">
            <div className="hrms-card p-4 h-100 d-flex flex-column gap-4">
              <div>
                <h6 className="fw-bold text-brand text-uppercase small mb-2">Employment Overview</h6>
                <div className="row g-3 small">
                  <div className="col-sm-6"><span className="text-muted d-block">Department</span><strong>{emp.department_name || "—"}</strong></div>
                  <div className="col-sm-6"><span className="text-muted d-block">Designation</span><strong>{emp.designation_title || "—"}</strong></div>
                  <div className="col-sm-6"><span className="text-muted d-block">Reporting Manager</span><strong>{emp.reporting_manager_name || "—"}</strong></div>
                  <div className="col-sm-6"><span className="text-muted d-block">Employment Type</span><strong className="text-capitalize">{(emp.employment_type || "").replace("_", " ")}</strong></div>
                  <div className="col-sm-6"><span className="text-muted d-block">Joining Date</span><strong>{emp.joining_date || "—"}</strong></div>
                  <div className="col-sm-6"><span className="text-muted d-block">Emergency Contact</span><strong>{emp.emergency_contact_name ? `${emp.emergency_contact_name} (${emp.emergency_contact_phone})` : "—"}</strong></div>
                </div>
              </div>
              {emp.bank_account_number && (
                <div className="border-top pt-3">
                  <h6 className="fw-bold text-brand text-uppercase small mb-2">Payroll & Banking</h6>
                  <div className="row g-2 small">
                    <div className="col-sm-6"><span className="text-muted d-block">Bank Name</span><strong>{emp.bank_name}</strong></div>
                    <div className="col-sm-6"><span className="text-muted d-block">Account Number</span><strong>{emp.bank_account_number}</strong></div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar Card (matches template Contact / Quick Info box) */}
          <div className="col-lg-4">
            <div className="hrms-card p-4 h-100">
              <h6 className="fw-bold text-brand text-uppercase small mb-3">Contact Details</h6>
              <div className="d-flex flex-column gap-3 small">
                <div className="d-flex align-items-center gap-2"><Mail size={16} className="text-brand" /><span>{emp.email}</span></div>
                <div className="d-flex align-items-center gap-2"><Phone size={16} className="text-brand" /><span>{emp.phone || "—"}</span></div>
                <div className="d-flex align-items-center gap-2"><Building2 size={16} className="text-brand" /><span>{emp.branch_name || "Headquarters"}</span></div>
                <div className="d-flex align-items-center gap-2"><MapPin size={16} className="text-brand" /><span>{[emp.address, emp.city, emp.country].filter(Boolean).join(", ") || "—"}</span></div>
                <div className="d-flex align-items-center gap-2"><Calendar size={16} className="text-brand" /><span>DOB: {emp.date_of_birth || "—"}</span></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "documents" && (
        <div className="hrms-card p-4 d-flex flex-column gap-3">
          <form onSubmit={handleUpload} className="row g-2 align-items-end border-bottom pb-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Document Title</label>
              <input className="form-control form-control-sm" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="e.g., Passport / Offer Letter" />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Type</label>
              <select className="form-select form-select-sm" value={docType} onChange={(e) => setDocType(e.target.value)}>
                <option value="id_proof">ID Proof</option>
                <option value="offer_letter">Offer Letter</option>
                <option value="tax_doc">Tax Document</option>
                <option value="certificate">Certificate</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">File (PDF, PNG, JPG, DOC)</label>
              <input type="file" className="form-control form-control-sm" onChange={(e) => setDocFile(e.target.files?.[0] || null)} />
            </div>
            <div className="col-md-2">
              <button type="submit" className="btn btn-primary btn-sm w-100 d-flex align-items-center justify-content-center gap-1" disabled={uploading}>
                <Upload size={14} /> {uploading ? "Uploading..." : "Upload"}
              </button>
            </div>
          </form>

          {docs.length === 0 ? (
            <div className="text-muted small py-3 text-center">No documents uploaded yet.</div>
          ) : (
            <div className="list-group list-group-flush">
              {docs.map((d) => (
                <div key={d.id} className="list-group-item d-flex justify-content-between align-items-center px-0">
                  <div className="d-flex align-items-center gap-2">
                    <FileText size={18} className="text-brand" />
                    <div>
                      <div className="fw-semibold small">{d.title}</div>
                      <div className="text-muted" style={{ fontSize: "0.75rem" }}>{d.file_name} • {d.document_type}</div>
                    </div>
                  </div>
                  <div className="btn-group btn-group-sm">
                    <button type="button" className="btn btn-outline-primary" onClick={() => handleDownload(d)}><Download size={14} /></button>
                    {hasRole("company_admin", "hr_manager") && (
                      <button type="button" className="btn btn-outline-danger" onClick={() => handleDeleteDoc(d.id)}><Trash2 size={14} /></button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
