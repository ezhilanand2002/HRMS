import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Building2, Calendar, Camera, Download, Edit3, FileText, Mail, MapPin, Phone, Trash2, Upload } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AuthAvatar from "../components/AuthAvatar";
import { StatusBadge } from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";

const PHONE_PATTERN = /^\d{10}$/;

export default function EmployeeProfilePage() {
  const { id } = useParams();
  const { user, hasRole, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const [emp, setEmp] = useState(null);
  const [docs, setDocs] = useState([]);
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);

  const [docTitle, setDocTitle] = useState("");
  const [docType, setDocType] = useState("id_proof");
  const [docFile, setDocFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef(null);

  const [showEditModal, setShowEditModal] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    phone: "",
    personal_email: "",
    address: "",
    city: "",
    state: "",
    country: "",
    marital_status: "",
    blood_group: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    emergency_contact_relation: "",
  });

  const isHrAdmin = hasRole("company_admin", "hr_manager");
  const isSelf = Boolean(user?.employee_id && Number(user.employee_id) === Number(id));
  const canEditPersonal = isSelf || isHrAdmin;

  const loadData = useCallback(async () => {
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
  }, [id, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openEditProfile = () => {
    if (!emp) return;
    setProfileForm({
      phone: emp.phone || "",
      personal_email: emp.personal_email || "",
      address: emp.address || "",
      city: emp.city || "",
      state: emp.state || "",
      country: emp.country || "",
      marital_status: emp.marital_status || "",
      blood_group: emp.blood_group || "",
      emergency_contact_name: emp.emergency_contact_name || "",
      emergency_contact_phone: emp.emergency_contact_phone || "",
      emergency_contact_relation: emp.emergency_contact_relation || "",
    });
    setShowEditModal(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const phone = profileForm.phone.trim();
    const emergPhone = profileForm.emergency_contact_phone.trim();
    if (!PHONE_PATTERN.test(phone)) {
      showToast("Phone number must be exactly 10 digits (0-9 only).", "error");
      return;
    }
    if (emergPhone && !PHONE_PATTERN.test(emergPhone)) {
      showToast("Emergency contact phone must be exactly 10 digits (0-9 only).", "error");
      return;
    }
    setSavingProfile(true);
    try {
      const payload = {
        phone,
        personal_email: profileForm.personal_email.trim() || null,
        address: profileForm.address.trim() || null,
        city: profileForm.city.trim() || null,
        state: profileForm.state.trim() || null,
        country: profileForm.country.trim() || null,
        marital_status: profileForm.marital_status.trim() || null,
        blood_group: profileForm.blood_group.trim() || null,
        emergency_contact_name: profileForm.emergency_contact_name.trim() || null,
        emergency_contact_phone: emergPhone || null,
        emergency_contact_relation: profileForm.emergency_contact_relation.trim() || null,
      };
      const { data } = await api.put(`/employees/${id}`, payload);
      setEmp(data.employee);
      setShowEditModal(false);
      showToast("Profile updated successfully.");
      if (isSelf) refreshProfile();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      showToast("Profile picture must be PNG, JPG, or WEBP.", "error");
      return;
    }
    if (file.size > 1024 * 1024) {
      showToast("Profile picture must be 1 MB or smaller.", "error");
      return;
    }
    setAvatarBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { data } = await api.post(`/employees/${id}/avatar`, fd);
      setEmp(data.employee);
      showToast("Profile picture updated.");
      if (isSelf) refreshProfile();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    try {
      const { data } = await api.delete(`/employees/${id}/avatar`);
      setEmp(data.employee);
      showToast("Profile picture removed.");
      if (isSelf) refreshProfile();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!docFile) return showToast("Please choose a file.", "warning");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", docTitle.trim() || docFile.name);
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

  if (loading) {
    return (
      <div className="p-5 text-center text-muted">
        <div className="spinner-border spinner-border-sm text-primary me-2" /> Loading employee profile...
      </div>
    );
  }
  if (!emp) return <div className="alert alert-warning">Employee profile unavailable.</div>;

  return (
    <div className="d-flex flex-column gap-4">
      <div className="hrms-card overflow-hidden">
        <div className="hrms-hero-banner rounded-0 p-4 pb-5">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 position-relative" style={{ zIndex: 1 }}>
            <div>
              <span className="hrms-pill-amber mb-2">EMPLOYEE PROFILE</span>
              <h3 className="fw-bold text-white mb-0">{emp.full_name}</h3>
              <div className="small" style={{ color: "rgba(255,255,255,0.85)" }}>{emp.designation_title || "Staff"} • {emp.department_name || "General"}</div>
            </div>
            <div className="d-flex align-items-center gap-2">
              <StatusBadge status={emp.employment_status} />
              {canEditPersonal && (
                <button type="button" className="btn btn-light btn-sm d-flex align-items-center gap-1" onClick={openEditProfile}>
                  <Edit3 size={14} /> Edit Profile
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="px-4 pb-3 pt-2 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-start gap-3 position-relative" style={{ zIndex: 2 }}>
            <div style={{ marginTop: -42 }}>
              <AuthAvatar employeeId={emp.id} avatarUrl={emp.avatar_url} firstName={emp.first_name} lastName={emp.last_name} size={84} />
            </div>
            <div>
              <div className="fw-bold">{emp.employee_code}</div>
              <div className="text-muted small">{emp.work_location || "Office"} • {emp.branch_name || "HQ"}</div>
              {canEditPersonal && (
                <div className="d-flex gap-2 mt-1">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="d-none"
                    onChange={handleAvatarChange}
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm py-0 px-2 d-inline-flex align-items-center gap-1"
                    style={{ fontSize: "0.75rem" }}
                    disabled={avatarBusy}
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    <Camera size={12} /> {emp.avatar_url ? "Change Photo" : "Upload Photo"}
                  </button>
                  {emp.avatar_url && (
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm py-0 px-2"
                      style={{ fontSize: "0.75rem" }}
                      disabled={avatarBusy}
                      onClick={handleRemoveAvatar}
                    >
                      Remove
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <ul className="nav nav-pills gap-2">
            <li className="nav-item">
              <button type="button" className={`nav-link btn-sm ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
                Profile &amp; Employment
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
                  <div className="col-sm-6"><span className="text-muted d-block">Marital Status / Blood Group</span><strong>{[emp.marital_status, emp.blood_group].filter(Boolean).join(" • ") || "—"}</strong></div>
                  <div className="col-sm-12">
                    <span className="text-muted d-block">Emergency Contact</span>
                    <strong>
                      {emp.emergency_contact_name
                        ? `${emp.emergency_contact_name}${emp.emergency_contact_relation ? ` (${emp.emergency_contact_relation})` : ""} — ${emp.emergency_contact_phone || "—"}`
                        : "—"}
                    </strong>
                  </div>
                </div>
              </div>
              {emp.bank_account_number && (
                <div className="border-top pt-3">
                  <h6 className="fw-bold text-brand text-uppercase small mb-2">Payroll &amp; Banking</h6>
                  <div className="row g-2 small">
                    <div className="col-sm-6"><span className="text-muted d-block">Bank Name</span><strong>{emp.bank_name}</strong></div>
                    <div className="col-sm-6"><span className="text-muted d-block">Account Number</span><strong>{emp.bank_account_number}</strong></div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="col-lg-4">
            <div className="hrms-card p-4 h-100">
              <h6 className="fw-bold text-brand text-uppercase small mb-3">Contact Details</h6>
              <div className="d-flex flex-column gap-3 small">
                <div className="d-flex align-items-center gap-2"><Mail size={16} className="text-brand flex-shrink-0" /><span>{emp.email}</span></div>
                {emp.personal_email && <div className="d-flex align-items-center gap-2"><Mail size={16} className="text-muted flex-shrink-0" /><span>Personal: {emp.personal_email}</span></div>}
                <div className="d-flex align-items-center gap-2"><Phone size={16} className="text-brand flex-shrink-0" /><span>{emp.phone || "—"}</span></div>
                <div className="d-flex align-items-center gap-2"><Building2 size={16} className="text-brand flex-shrink-0" /><span>{emp.branch_name || "Headquarters"}</span></div>
                <div className="d-flex align-items-center gap-2"><MapPin size={16} className="text-brand flex-shrink-0" /><span>{[emp.address, emp.city, emp.state, emp.country].filter(Boolean).join(", ") || "—"}</span></div>
                <div className="d-flex align-items-center gap-2"><Calendar size={16} className="text-brand flex-shrink-0" /><span>DOB: {emp.date_of_birth || "—"}</span></div>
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
                    <button type="button" className="btn btn-outline-primary" onClick={() => handleDownload(d)} title="Download document"><Download size={14} /></button>
                    {isHrAdmin && (
                      <button type="button" className="btn btn-outline-danger" onClick={() => handleDeleteDoc(d.id)} title="Delete document"><Trash2 size={14} /></button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ModalDialog show={showEditModal} title="Edit Personal Details" onClose={() => setShowEditModal(false)}>
        <form onSubmit={handleSaveProfile} className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Phone Number (10 digits) *</label>
            <input
              type="tel"
              required
              maxLength={10}
              className="form-control form-control-sm"
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              placeholder="9845010100"
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Personal Email</label>
            <input
              type="email"
              className="form-control form-control-sm"
              value={profileForm.personal_email}
              onChange={(e) => setProfileForm({ ...profileForm, personal_email: e.target.value })}
            />
          </div>
          <div className="col-12">
            <label className="form-label small fw-semibold">Address</label>
            <input
              className="form-control form-control-sm"
              value={profileForm.address}
              onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">City</label>
            <input className="form-control form-control-sm" value={profileForm.city} onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">State</label>
            <input className="form-control form-control-sm" value={profileForm.state} onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Country</label>
            <input className="form-control form-control-sm" value={profileForm.country} onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Marital Status</label>
            <select className="form-select form-select-sm" value={profileForm.marital_status} onChange={(e) => setProfileForm({ ...profileForm, marital_status: e.target.value })}>
              <option value="">Select...</option>
              <option value="Single">Single</option>
              <option value="Married">Married</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Blood Group</label>
            <input className="form-control form-control-sm" placeholder="e.g., O+" value={profileForm.blood_group} onChange={(e) => setProfileForm({ ...profileForm, blood_group: e.target.value })} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Emergency Contact Name</label>
            <input className="form-control form-control-sm" value={profileForm.emergency_contact_name} onChange={(e) => setProfileForm({ ...profileForm, emergency_contact_name: e.target.value })} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Emergency Phone (10 digits)</label>
            <input
              type="tel"
              maxLength={10}
              className="form-control form-control-sm"
              value={profileForm.emergency_contact_phone}
              onChange={(e) => setProfileForm({ ...profileForm, emergency_contact_phone: e.target.value })}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Relation</label>
            <input className="form-control form-control-sm" value={profileForm.emergency_contact_relation} onChange={(e) => setProfileForm({ ...profileForm, emergency_contact_relation: e.target.value })} />
          </div>
          <div className="col-12 d-flex justify-content-end gap-2 mt-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowEditModal(false)} disabled={savingProfile}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingProfile}>{savingProfile ? "Saving..." : "Save Profile"}</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
