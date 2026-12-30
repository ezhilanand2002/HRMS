import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Lock, Mail, Moon, Quote, ShieldCheck, Sun } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { getLandingRouteForUser, useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { ModalDialog } from "../components/ModalDialog";

export default function LoginPage() {
  const { user, login, theme, toggleTheme } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(true);

  const [showForgot, setShowForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetSubmitting, setResetSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(getLandingRouteForUser(user), { replace: true });
    }
  }, [user, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: {
      email: localStorage.getItem("qorolabs_saved_email") || "",
      password: "",
    },
  });

  const onSubmit = async (values) => {
    const cleanEmail = (values.email || "").trim();
    if (!cleanEmail) {
      setErrorMsg("Work email is required.");
      return;
    }
    if (!values.password || !values.password.trim()) {
      setErrorMsg("Password cannot be blank or spaces only.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      if (rememberEmail) {
        localStorage.setItem("qorolabs_saved_email", cleanEmail);
      } else {
        localStorage.removeItem("qorolabs_saved_email");
      }
      const res = await login(cleanEmail, values.password);
      showToast("Welcome back to QoroLabs HRMS!");
      navigate(getLandingRouteForUser(res?.user), { replace: true });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Invalid email or password."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    const cleanedEmail = resetEmail.trim();
    if (resetStep === 1 && !cleanedEmail) {
      showToast("Please enter a valid work email.", "error");
      return;
    }
    if (resetStep === 2 && (!resetToken.trim() || newPassword.length < 8 || !newPassword.trim())) {
      showToast("Reset token and an 8+ character password are required.", "error");
      return;
    }
    setResetSubmitting(true);
    try {
      if (resetStep === 1) {
        const { data } = await api.post("/auth/forgot-password", { email: cleanedEmail });
        if (data.dev_reset_token) {
          setResetToken(data.dev_reset_token);
        }
        showToast("Reset instructions issued. Enter your reset token and new password.");
        setResetStep(2);
      } else {
        await api.post("/auth/reset-password", { token: resetToken.trim(), new_password: newPassword });
        showToast("Password reset successfully! You can sign in now.");
        setShowForgot(false);
        setResetStep(1);
        setResetToken("");
        setNewPassword("");
      }
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleKeyCheck = (e) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  return (
    <div className="min-vh-100 d-flex flex-column justify-content-center p-3 p-md-4 hrms-landing-hero" style={{ backgroundColor: "var(--bg-app)" }}>
      <div className="mx-auto mb-3 d-flex align-items-center justify-content-between" style={{ maxWidth: 960, width: "100%" }}>
        <Link to="/" className="btn btn-outline-secondary btn-sm px-3 d-inline-flex align-items-center gap-1">
          <ArrowLeft size={14} /> Back to QoroLabs Home
        </Link>
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm rounded-circle p-2 d-flex align-items-center justify-content-center"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
        >
          {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
        </button>
      </div>

      <div className="row g-0 shadow-lg rounded-4 overflow-hidden mx-auto border" style={{ maxWidth: 960, width: "100%", backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)" }}>
        <div
          className="col-lg-5 text-white p-4 p-md-5 d-flex flex-column justify-content-between"
          style={{ background: "var(--hero-gradient)" }}
        >
          <div>
            <div className="d-flex align-items-center gap-2 mb-4">
              <div className="rounded-3 p-2 d-inline-flex" style={{ background: "linear-gradient(135deg, #2B59FF 0%, #3B82F6 100%)" }}>
                <ShieldCheck size={22} />
              </div>
              <span className="fs-5 fw-bold hrms-heading text-white">QoroLabs HRMS</span>
            </div>
            <div className="mb-3">
              <span className="hrms-pill-amber">HIRE-TO-RETIRE WORKSPACE</span>
            </div>
            <h2 className="fw-bold mb-3 text-white">Empowering People. Elevating Workplaces.</h2>
            <p className="small lh-base" style={{ color: "rgba(255, 255, 255, 0.85)" }}>
              At QoroLabs Technologies, we build people-first enterprise software that brings clarity to attendance, leave, payroll, and talent growth—so teams can focus on meaningful work.
            </p>
          </div>
          <div
            className="mt-4 p-3 rounded-4 border border-white border-opacity-25"
            style={{ backgroundColor: "rgba(255, 255, 255, 0.1)" }}
          >
            <Quote size={18} className="mb-2" style={{ color: "#E6ECFF" }} />
            <p className="small fst-italic mb-2 lh-base" style={{ color: "rgba(255, 255, 255, 0.94)" }}>
              "Great organizations aren't built by processes alone — they thrive when every person feels valued, trusted, and empowered to do their best work."
            </p>
            <div className="fw-semibold" style={{ fontSize: "0.78rem", color: "#E6ECFF" }}>
              — QoroLabs Technologies • People &amp; Culture
            </div>
          </div>
        </div>

        <div className="col-lg-7 p-4 p-md-5 d-flex flex-column justify-content-between" style={{ backgroundColor: "var(--bg-surface)" }}>
          <div>
            <div className="mb-2">
              <span className="text-uppercase fw-bold small text-brand">Enterprise Portal</span>
            </div>
            <h4 className="fw-bold mb-1">Sign In to Workspace</h4>
            <p className="text-muted small mb-4">
              Enter your work email and password. Your role and workspace permissions are detected automatically.
            </p>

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
                    autoComplete="email"
                    className={`form-control ${errors.email ? "is-invalid" : ""}`}
                    placeholder="name@qorolabs.com"
                    {...register("email", {
                      required: "Work email is required.",
                      validate: (v) => Boolean(v && v.trim()) || "Work email cannot be spaces only.",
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
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className={`form-control ${errors.password ? "is-invalid" : ""}`}
                    placeholder="Enter password"
                    onKeyUp={handleKeyCheck}
                    onKeyDown={handleKeyCheck}
                    {...register("password", {
                      required: "Password is required.",
                      validate: (v) => Boolean(v && v.trim()) || "Password cannot be spaces only.",
                    })}
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary d-inline-flex align-items-center justify-content-center"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                  {errors.password && <div className="invalid-feedback">{errors.password.message}</div>}
                </div>
                {capsLockOn && (
                  <div className="text-warning small mt-1 fw-medium" style={{ fontSize: "0.78rem" }}>
                    Caps Lock is turned on.
                  </div>
                )}
              </div>

              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="form-check">
                  <input
                    id="remember-workspace"
                    type="checkbox"
                    className="form-check-input"
                    checked={rememberEmail}
                    onChange={(e) => setRememberEmail(e.target.checked)}
                  />
                  <label className="form-check-label small text-muted" htmlFor="remember-workspace">
                    Remember work email on this device
                  </label>
                </div>
              </div>

              <button type="submit" className="btn btn-primary w-100 py-2 fw-semibold" disabled={submitting}>
                {submitting ? "Signing in..." : "Sign In to Dashboard"}
              </button>
            </form>
          </div>

          <div className="mt-4 pt-3 border-top d-flex align-items-center justify-content-end text-muted" style={{ fontSize: "0.78rem" }}>
            <span>QoroLabs Technologies Pvt. Ltd.</span>
          </div>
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
                <div className="input-group">
                  <input
                    type={showResetPassword ? "text" : "password"}
                    required
                    minLength={8}
                    className="form-control"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setShowResetPassword((p) => !p)}
                    aria-label={showResetPassword ? "Hide new password" : "Show new password"}
                  >
                    {showResetPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            </>
          )}
          <button type="submit" className="btn btn-primary w-100 btn-sm" disabled={resetSubmitting}>
            {resetSubmitting ? "Processing..." : resetStep === 1 ? "Request Reset Token" : "Update Password"}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
