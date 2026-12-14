import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { Lock, Mail, ShieldCheck } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { ModalDialog } from "../components/ModalDialog";

const DEMO_ACCOUNTS = [
  { label: "Company Admin", email: "admin@qorolabs.com", pass: "Admin@123" },
  { label: "HR Manager", email: "hr@qorolabs.com", pass: "HrManager@123" },
  { label: "Team Lead", email: "manager@qorolabs.com", pass: "Manager@123" },
  { label: "Payroll / Finance", email: "payroll@qorolabs.com", pass: "Payroll@123" },
  { label: "Employee", email: "employee@qorolabs.com", pass: "Employee@123" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetStep, setResetStep] = useState(1);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm();

  const onSubmit = async (values) => {
    setSubmitting(true);
    setErrorMsg("");
    try {
      await login(values.email, values.password);
      showToast("Welcome back to QoroLabs HRMS!");
      navigate("/dashboard");
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Invalid email or password."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    try {
      if (resetStep === 1) {
        const { data } = await api.post("/auth/forgot-password", { email: resetEmail });
        if (data.dev_reset_token) {
          setResetToken(data.dev_reset_token);
        }
        showToast("Reset token generated. Enter your new password.");
        setResetStep(2);
      } else {
        await api.post("/auth/reset-password", { token: resetToken, new_password: newPassword });
        showToast("Password reset successfully! You can sign in now.");
        setShowForgot(false);
        setResetStep(1);
      }
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  return (
    <div
      className="min-vh-100 d-flex align-items-center justify-content-center p-3"
      style={{ background: "linear-gradient(125deg, #0b2231 0%, #12394d 52%, #1b283b 100%)" }}
    >
      <div className="row g-0 shadow-lg rounded-4 overflow-hidden bg-body" style={{ maxWidth: 960, width: "100%" }}>
        <div
          className="col-lg-5 text-white p-4 p-md-5 d-flex flex-column justify-content-between"
          style={{ background: "linear-gradient(155deg, #0f2c3f 0%, #163b4d 65%, #ff4757 175%)" }}
        >
          <div>
            <div className="d-flex align-items-center gap-2 mb-4">
              <div className="rounded-2 bg-brand p-2 d-inline-flex">
                <ShieldCheck size={22} />
              </div>
              <span className="fs-5 fw-bold">QoroLabs HRMS</span>
            </div>
            <h2 className="fw-bold mb-3">Starting from your Dream Team</h2>
            <p className="opacity-75 small">
              High-performance Enterprise People, Attendance, Leave, Performance, Recruitment & Payroll Platform backed by MySQL 8.x.
            </p>
          </div>
          <div className="mt-4">
            <div className="small fw-semibold text-uppercase opacity-75 mb-2">Quick Demo Role Login</div>
            <div className="d-flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="btn btn-sm btn-light text-dark fw-semibold"
                  onClick={() => {
                    setValue("email", acc.email);
                    setValue("password", acc.pass);
                  }}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="col-lg-7 p-4 p-md-5">
          <div className="text-uppercase fw-bold small text-brand mb-1">Enterprise Portal</div>
          <h4 className="fw-bold mb-1">Sign In to Workspace</h4>
          <p className="text-muted small mb-4">Enter your company credentials to access your role-based dashboard.</p>

          {errorMsg && (
            <div className="alert alert-danger py-2 small" role="alert">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="login-email">
                Work Email
              </label>
              <div className="input-group">
                <span className="input-group-text">
                  <Mail size={16} />
                </span>
                <input
                  id="login-email"
                  type="email"
                  className={`form-control ${errors.email ? "is-invalid" : ""}`}
                  placeholder="name@qorolabs.com"
                  {...register("email", {
                    required: "Work email is required.",
                    pattern: { value: /^\S+@\S+\.\S+$/, message: "Enter a valid email address." },
                  })}
                />
                {errors.email && <div className="invalid-feedback">{errors.email.message}</div>}
              </div>
            </div>

            <div className="mb-3">
              <div className="d-flex justify-content-between align-items-center">
                <label className="form-label small fw-semibold" htmlFor="login-password">
                  Password
                </label>
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none text-brand"
                  onClick={() => setShowForgot(true)}
                >
                  Forgot password?
                </button>
              </div>
              <div className="input-group">
                <span className="input-group-text">
                  <Lock size={16} />
                </span>
                <input
                  id="login-password"
                  type="password"
                  className={`form-control ${errors.password ? "is-invalid" : ""}`}
                  placeholder="Enter password"
                  {...register("password", { required: "Password is required." })}
                />
                {errors.password && <div className="invalid-feedback">{errors.password.message}</div>}
              </div>
            </div>

            <button type="submit" className="btn btn-primary w-100 py-2 fw-semibold" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign In to Dashboard"}
            </button>
          </form>
        </div>
      </div>

      <ModalDialog show={showForgot} title="Reset Password" size="sm" onClose={() => setShowForgot(false)}>
        <form onSubmit={handleForgotSubmit}>
          {resetStep === 1 ? (
            <div className="mb-3">
              <label className="form-label small fw-semibold">Registered Email</label>
              <input
                type="email"
                required
                className="form-control"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="employee@qorolabs.com"
              />
            </div>
          ) : (
            <>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Reset Token</label>
                <input type="text" required className="form-control" value={resetToken} onChange={(e) => setResetToken(e.target.value)} />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">New Password (min 8 chars)</label>
                <input type="password" required minLength={8} className="form-control" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
            </>
          )}
          <button type="submit" className="btn btn-primary w-100 btn-sm">
            {resetStep === 1 ? "Request Reset Token" : "Update Password"}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
