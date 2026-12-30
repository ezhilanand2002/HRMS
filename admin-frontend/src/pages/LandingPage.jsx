import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  IndianRupee,
  Layers,
  Mail,
  Menu,
  Moon,
  Phone,
  Send,
  Shield,
  ShieldCheck,
  Smartphone,
  Sun,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api, { getErrorMessage } from "../services/api";
import { ModalDialog } from "../components/ModalDialog";

// Configurable contact email for demo & sales inquiries
export const DEMO_CONTACT_EMAIL = "sales@qorolabs.com";
const DEMO_MAILTO = `mailto:${DEMO_CONTACT_EMAIL}?subject=${encodeURIComponent("QoroLabs HRMS — Demo Request")}`;
const PHONE_PATTERN = /^\d{10}$/;

const HERO_HIGHLIGHTS = [
  { label: "HR Modules", value: "15+ Core", sub: "Unified Hire-to-Retire", cls: "hrms-pastel-mint", color: "#059669", icon: Layers },
  { label: "Access Control", value: "5 Roles", sub: "Backend RBAC Enforced", cls: "hrms-pastel-sky", color: "#0284c7", icon: ShieldCheck },
  { label: "India Localization", value: "INR + IST", sub: "Decimal Payroll & Shifts", cls: "hrms-pastel-amber", color: "#2B59FF", icon: IndianRupee },
  { label: "Platforms", value: "Web + App", sub: "React Web & Expo Mobile", cls: "hrms-pastel-lilac", color: "#2B59FF", icon: Smartphone },
];

const ROLE_WORKSPACES = {
  company_admin: {
    label: "Company Admin",
    summary: "Complete tenant governance across company rules, organization hierarchy, user accounts, and analytics.",
    capabilities: [
      "Manage company profile, work week, shift timings, and holiday calendars",
      "Create and manage users, roles, permissions, and account activation in /users",
      "Full visibility across employees, payroll, recruitment, assets, and audit logs",
      "Identical authoritative Decimal payroll metrics shared with Payroll Finance",
    ],
  },
  hr_manager: {
    label: "HR Manager",
    summary: "Run end-to-end hiring, employee records, attendance exceptions, leave policies, and onboarding.",
    capabilities: [
      "Onboard employees, manage documents, departments, designations, and checklists",
      "Approve attendance regularizations, manage leave types, and configure holidays",
      "Post jobs, track job-specific candidate applicants, schedule interviews, and review assets",
      "Publish company announcements and resolve employee HR helpdesk requests",
    ],
  },
  manager: {
    label: "Manager / Team Lead",
    summary: "Empower team leads to supervise direct reports without exposing unauthorized payroll or admin controls.",
    capabilities: [
      "Monitor assigned team roster, attendance logs, and Absent Today visibility",
      "Approve or reject team leave requests with instant balance synchronization",
      "Conduct structured performance evaluations and track goal progress",
      "Collaborate on team recruitment interviews and onboarding progress",
    ],
  },
  payroll_finance: {
    label: "Payroll / Finance",
    summary: "Dedicated compensation workspace landing directly on Payroll with LWP-aware leave visibility.",
    capabilities: [
      "Manage salary components, assign/revise structures, and generate monthly payroll runs",
      "Preview line-item calculations, approve runs, mark paid, and publish INR payslips",
      "Read-only company leave visibility to verify approved LWP days before payout",
      "Review and reimburse employee expense claims with uploaded receipt downloads",
    ],
  },
  employee: {
    label: "Employee Self-Service",
    summary: "Fast self-service across web and React Native mobile app scoped strictly to personal records.",
    capabilities: [
      "Punch check-in/out from web or mobile and submit attendance correction requests",
      "View real-time leave balances, Company Holidays calendar, and apply for leave",
      "Download itemized INR payslips and track personal KPIs & review feedback",
      "Submit expense claims, HR requests, and update personal phone/photo details",
    ],
  },
};

const FAQ_ITEMS = [
  {
    q: "How does QoroLabs HRMS isolate data between different companies?",
    a: "Every tenant-owned table carries a company_id scope enforced exclusively on the Flask backend via authenticated JWT claims and tenant_query helpers. One organization can never read or modify another company's employees, payroll, leave, or documents.",
  },
  {
    q: "Can employees access their attendance, leave, and payslips on mobile?",
    a: "Yes. QoroLabs includes a React Native (Expo) Employee Mobile Application connected to the same Flask REST API, featuring Check-In/Check-Out, Attendance History, Leave Balances, Apply Leave, Company Holidays, INR Payslips, HR Requests, Performance Feedback, and Profile Management.",
  },
  {
    q: "Are shift timings, grace periods, and holidays configurable?",
    a: "Yes. Company Admins and HR Managers can configure work-week days, shift start/end times, late grace minutes, overtime thresholds, company timezone (such as Asia/Kolkata IST), and branch-aware holiday calendars directly in Company Settings.",
  },
  {
    q: "How are payroll calculations and payslip totals handled?",
    a: "Payroll runs use server-side Python Decimal arithmetic across salary components, basic pay, allowances, deductions, overtime, and unpaid leave days. Once approved and marked paid, itemized INR payslips are published consistently for both Admin and Payroll Finance.",
  },
  {
    q: "Can we deploy QoroLabs HRMS using standard MySQL, Python, and React tooling?",
    a: "Yes. The platform runs on React (Vite) for Web, React Native (Expo) for Mobile, Python Flask + SQLAlchemy + Alembic migrations for APIs, and MySQL 8.x as the relational database.",
  },
  {
    q: "How do I request a live walkthrough or sandbox demo?",
    a: `Click any "Request Demo" or "Book a Demo" button on this page to submit your company details — our backend stores your inquiry and notifies ${DEMO_CONTACT_EMAIL} right away.`,
  },
];

const INITIAL_DEMO_FORM = {
  full_name: "",
  email: "",
  company_name: "",
  phone: "",
  team_size: "26-100",
  preferred_date: "",
  notes: "",
};

export default function LandingPage() {
  const { theme, toggleTheme } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [activeRole, setActiveRole] = useState("company_admin");
  const [openFaq, setOpenFaq] = useState(0);

  const [showDemoModal, setShowDemoModal] = useState(false);
  const [demoSource, setDemoSource] = useState("Book a Demo");
  const [demoForm, setDemoForm] = useState(INITIAL_DEMO_FORM);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState("");
  const [demoResult, setDemoResult] = useState(null);

  const roleData = ROLE_WORKSPACES[activeRole];

  const openDemoModal = (source = "Book a Demo") => {
    setMobileMenuOpen(false);
    setOpenDropdown(null);
    setDemoSource(source);
    setDemoError("");
    setDemoResult(null);
    setShowDemoModal(true);
  };

  const closeDemoModal = () => {
    if (demoBusy) return;
    setShowDemoModal(false);
  };

  const submitDemoRequest = async (e) => {
    e.preventDefault();
    setDemoError("");
    const full_name = demoForm.full_name.trim();
    const email = demoForm.email.trim();
    const company_name = demoForm.company_name.trim();
    const phone = demoForm.phone.trim();

    if (full_name.length < 2 || company_name.length < 2 || !email) {
      setDemoError("Full name, work email, and company name are required.");
      return;
    }
    if (phone && !PHONE_PATTERN.test(phone)) {
      setDemoError("Phone number must be exactly 10 digits (0-9 only).");
      return;
    }

    setDemoBusy(true);
    try {
      const res = await api.post("/public/demo-requests", {
        full_name,
        email,
        company_name,
        phone: phone || null,
        team_size: demoForm.team_size || null,
        preferred_date: demoForm.preferred_date || null,
        notes: demoForm.notes.trim() || null,
        source_button: demoSource,
      });
      setDemoResult(res.data);
      setDemoForm(INITIAL_DEMO_FORM);
    } catch (err) {
      setDemoError(getErrorMessage(err, "Unable to submit demo request right now. Please try again."));
    } finally {
      setDemoBusy(false);
    }
  };

  const scrollToSection = (id) => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="hrms-landing-page">
      {/* Sticky Top Header */}
      <header className="hrms-landing-nav">
        <div className="hrms-landing-container py-3 d-flex align-items-center justify-content-between gap-3">
          <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none">
            <div
              className="rounded-3 d-inline-flex align-items-center justify-content-center text-white fw-bold"
              style={{ width: 36, height: 36, background: "linear-gradient(135deg, #2B59FF 0%, #3B82F6 100%)" }}
            >
              <ShieldCheck size={20} />
            </div>
            <span className="fs-5 fw-bold hrms-heading" style={{ color: "var(--text-primary)" }}>
              Qoro<span className="text-brand">Labs</span>
              <span className="ms-1 small fw-semibold text-muted">HRMS</span>
            </span>
          </Link>

          {/* Desktop Menus */}
          <nav className="d-none d-lg-flex align-items-center gap-4 position-relative" aria-label="Landing Navigation">
            <button
              type="button"
              className="btn btn-link text-decoration-none p-0 fw-medium"
              style={{ color: "var(--text-primary)", fontSize: "0.95rem" }}
              onClick={() => scrollToSection("why-qorolabs")}
            >
              Why QoroLabs
            </button>

            <div className="position-relative">
              <button
                type="button"
                className="btn btn-link text-decoration-none p-0 fw-medium d-inline-flex align-items-center gap-1"
                style={{ color: "var(--text-primary)", fontSize: "0.95rem" }}
                onClick={() => setOpenDropdown(openDropdown === "solutions" ? null : "solutions")}
              >
                Roles <ChevronDown size={15} />
              </button>
              {openDropdown === "solutions" && (
                <div className="dropdown-menu show shadow-lg p-2 mt-2" style={{ minWidth: 215 }}>
                  {Object.entries(ROLE_WORKSPACES).map(([key, val]) => (
                    <button
                      key={key}
                      type="button"
                      className="dropdown-item rounded-2 py-2"
                      onClick={() => {
                        setActiveRole(key);
                        scrollToSection("roles");
                      }}
                    >
                      {val.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button type="button" className="btn btn-link text-decoration-none p-0 fw-medium" style={{ color: "var(--text-primary)", fontSize: "0.95rem" }} onClick={() => scrollToSection("mobile")}>
              Mobile App
            </button>
            <button type="button" className="btn btn-link text-decoration-none p-0 fw-medium" style={{ color: "var(--text-primary)", fontSize: "0.95rem" }} onClick={() => scrollToSection("faq")}>
              FAQ
            </button>
          </nav>

          {/* Header Actions */}
          <div className="d-none d-lg-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm rounded-circle p-2 d-flex align-items-center justify-content-center"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <Link to="/login" className="btn btn-outline-primary btn-sm px-3 py-2">
              Sign In
            </Link>
            <button type="button" className="btn btn-primary btn-sm px-4 py-2" onClick={() => openDemoModal("Header Request Demo")}>
              Request Demo
            </button>
          </div>

          {/* Mobile Hamburger */}
          <div className="d-flex d-lg-none align-items-center gap-2">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm rounded-circle p-2"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm rounded-3 p-2"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle landing menu"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="d-lg-none border-top px-3 py-3 d-flex flex-column gap-2" style={{ backgroundColor: "var(--bg-surface)" }}>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("why-qorolabs")}>Why QoroLabs</button>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("roles")}>Role Portals</button>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("mobile")}>Mobile App</button>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("faq")}>FAQ</button>
            <div className="d-flex gap-2 pt-2">
              <Link to="/login" className="btn btn-outline-primary btn-sm flex-grow-1 py-2">Sign In</Link>
              <button type="button" className="btn btn-primary btn-sm flex-grow-1 py-2" onClick={() => openDemoModal("Mobile Menu Request Demo")}>Request Demo</button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="hero" className="hrms-landing-hero">
        <div className="hrms-landing-container text-center">
          <div className="mb-3">
            <span className="hrms-pill-amber">HIRE-TO-RETIRE</span>
          </div>

          <h1 className="hrms-landing-h1 mx-auto mb-3" style={{ maxWidth: 860 }}>
            Full-Suite <span className="text-brand">HRMS</span> That Empowers People &amp;{" "}
            <span className="text-brand">Automates</span> Operations.
          </h1>

          <p className="text-secondary mx-auto mb-4 lh-base" style={{ maxWidth: 700, fontSize: "1.06rem" }}>
            Recruit, onboard, track IST attendance, manage leave &amp; holidays, evaluate performance,
            and run Decimal-accurate INR payroll — unified for admins, HR teams, managers, finance, and employees.
          </p>

          {/* 4 Pastel Capability Highlight Cards */}
          <div className="row g-3 justify-content-center mx-auto mb-4" style={{ maxWidth: 940 }}>
            {HERO_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="col-6 col-md-3">
                  <div className={`hrms-landing-pastel-card h-100 d-flex align-items-center gap-3 text-start ${item.cls}`}>
                    <div className="hrms-icon-box bg-white shadow-sm" style={{ color: item.color }}>
                      <Icon size={20} />
                    </div>
                    <div>
                      <div className="fw-bold hrms-heading" style={{ fontSize: "1.1rem", color: "var(--text-primary)" }}>{item.value}</div>
                      <div className="small fw-semibold" style={{ color: "var(--text-secondary)", fontSize: "0.78rem" }}>{item.label}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Primary & Secondary Pill CTAs */}
          <div className="d-flex flex-wrap justify-content-center gap-3 mb-2">
            <Link to="/login" className="btn btn-primary px-4 py-2 d-inline-flex align-items-center gap-2" style={{ fontSize: "0.98rem" }}>
              Sign In to Workspace <ArrowRight size={16} />
            </Link>
            <button type="button" className="btn btn-outline-primary px-4 py-2 d-inline-flex align-items-center gap-2" style={{ fontSize: "0.98rem" }} onClick={() => openDemoModal("Hero Book a Demo")}>
              <Mail size={16} /> Book a Demo
            </button>
          </div>
        </div>
      </section>

      {/* Why QoroLabs */}
      <section id="why-qorolabs" className="hrms-landing-section hrms-landing-section-alt">
        <div className="hrms-landing-container">
          <div className="text-center mb-5">
            <span className="hrms-pill-amber mb-2">WHY QOROLABS HRMS</span>
            <h2 className="fw-bold mb-2">Built for <span className="text-brand">Clarity, Accuracy</span> &amp; Real Work</h2>
            <p className="text-secondary mx-auto mb-0" style={{ maxWidth: 640 }}>
              Every chart, balance, and payroll total is computed from one authoritative MySQL database — zero mismatched spreadsheets.
            </p>
          </div>
          <div className="row g-3">
            {[
              { title: "Single Source of Truth", desc: "Dashboard KPIs, Absent Today modal, leave totals, and payroll runs read from shared backend calculation services.", icon: Activity, bg: "hrms-pastel-lilac", color: "#2B59FF" },
              { title: "India-Ready Localization", desc: "Designed for ₹ INR payslips, 10-digit Indian contact numbers, IST shift windows, and company holiday calendars.", icon: IndianRupee, bg: "hrms-pastel-mint", color: "#059669" },
              { title: "Configurable Policies", desc: "Adjust shift timings, grace periods, overtime thresholds, leave accrual rules, and custom salary components.", icon: Layers, bg: "hrms-pastel-sky", color: "#0284c7" },
              { title: "Multi-Company Isolation", desc: "Strict backend company_id enforcement prevents cross-organization data visibility across every endpoint.", icon: Shield, bg: "hrms-pastel-amber", color: "#2B59FF" },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="col-md-6 col-lg-3">
                  <div className="hrms-card p-4 h-100">
                    <div className={`hrms-icon-box mb-3 ${card.bg}`} style={{ color: card.color }}>
                      <Icon size={20} />
                    </div>
                    <h5 className="fw-bold mb-2">{card.title}</h5>
                    <p className="small text-secondary mb-0 lh-base">{card.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Built for Every Role */}
      <section id="roles" className="hrms-landing-section">
        <div className="hrms-landing-container">
          <div className="text-center mb-4">
            <span className="hrms-pill-amber mb-2">ROLE-BASED WORKSPACES</span>
            <h2 className="fw-bold mb-2">Built for <span className="text-brand">Every Role</span> in Your Organization</h2>
            <p className="text-secondary mx-auto mb-0" style={{ maxWidth: 640 }}>
              Select a role to see the exact backend-authorized permissions and workflows unlocked automatically on login.
            </p>
          </div>

          <ul className="nav nav-pills justify-content-center gap-2 mb-4">
            {Object.entries(ROLE_WORKSPACES).map(([key, item]) => (
              <li className="nav-item" key={key}>
                <button
                  type="button"
                  className={`nav-link btn-sm ${activeRole === key ? "active" : ""}`}
                  onClick={() => setActiveRole(key)}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>

          <div className="hrms-card p-4 p-md-5 mx-auto" style={{ maxWidth: 880 }}>
            <div className="row g-4 align-items-center">
              <div className="col-md-5">
                <span className="badge rounded-pill hrms-badge-lilac px-3 py-1 mb-2">RBAC Authorized</span>
                <h3 className="fw-bold mb-2">{roleData.label}</h3>
                <p className="small text-secondary mb-3 lh-base">{roleData.summary}</p>
                <Link to="/login" className="btn btn-primary btn-sm px-4 py-2 d-inline-flex align-items-center gap-1">
                  Sign In as {roleData.label} <ArrowRight size={14} />
                </Link>
              </div>
              <div className="col-md-7">
                <div className="d-flex flex-column gap-2">
                  {roleData.capabilities.map((cap) => (
                    <div key={cap} className="p-3 rounded-3 hrms-pastel-lilac d-flex align-items-start gap-2">
                      <CheckCircle2 size={17} className="text-brand flex-shrink-0 mt-1" />
                      <span className="small fw-medium" style={{ color: "var(--text-primary)" }}>{cap}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile App Spotlight */}
      <section id="mobile" className="hrms-landing-section hrms-landing-section-alt">
        <div className="hrms-landing-container">
          <div className="row g-4 align-items-center">
            <div className="col-lg-6">
              <span className="hrms-pill-amber mb-2">EMPLOYEE MOBILE APP</span>
              <h2 className="fw-bold mb-3">
                Self-Service On the Go with <span className="text-brand">React Native + Expo</span>
              </h2>
              <p className="text-secondary mb-4 lh-base">
                Give employees fast mobile access to everyday HR services using the exact same authenticated Flask APIs and strict permission boundaries.
              </p>
              <div className="row g-2 mb-4">
                {[
                  "One-tap Shift Check-In & Check-Out (IST)",
                  "Attendance History & Late Tracking",
                  "Leave Balances, Apply Leave & Company Holidays",
                  "Itemized INR Monthly Payslips",
                  "Performance Goals & Appraisal Feedback",
                  "HR Requests, Profile Edits & Notifications",
                ].map((feat) => (
                  <div key={feat} className="col-sm-6">
                    <div className="d-flex align-items-center gap-2 small fw-medium" style={{ color: "var(--text-primary)" }}>
                      <Check size={16} className="text-brand flex-shrink-0" />
                      <span>{feat}</span>
                    </div>
                  </div>
                ))}
              </div>
              <button type="button" className="btn btn-primary px-4 py-2 d-inline-flex align-items-center gap-2" onClick={() => openDemoModal("Mobile App Walkthrough")}>
                Request Mobile App Walkthrough <ArrowRight size={15} />
              </button>
            </div>
            <div className="col-lg-6">
              <div className="mx-auto p-3 rounded-4 shadow-lg" style={{ maxWidth: 340, backgroundColor: "#0F172A", color: "#ffffff" }}>
                <div className="rounded-4 p-3" style={{ backgroundColor: "var(--bg-surface-solid)", color: "var(--text-primary)" }}>
                  <div className="p-3 rounded-3 mb-3 text-white" style={{ background: "linear-gradient(135deg, #1E3A8A, #2B59FF)" }}>
                    <div className="small opacity-75">QoroLabs HRMS</div>
                    <div className="fw-bold fs-5">Hello, Arjun!</div>
                    <div className="small opacity-75">EMP-0005 • Senior Software Engineer</div>
                  </div>
                  <div className="p-3 rounded-3 border mb-3" style={{ borderColor: "var(--border-color)" }}>
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="fw-bold small">Today&apos;s Attendance</span>
                      <span className="badge rounded-pill bg-success-subtle text-success">PRESENT</span>
                    </div>
                    <div className="small text-muted mb-2">Check-In: 09:04 IST • Active Shift</div>
                    <div className="btn btn-primary btn-sm w-100 disabled">Check Out Now</div>
                  </div>
                  <div className="row g-2 small text-center">
                    <div className="col-6">
                      <div className="p-2 rounded-3 hrms-pastel-mint fw-semibold">Leave Balance</div>
                    </div>
                    <div className="col-6">
                      <div className="p-2 rounded-3 hrms-pastel-amber fw-semibold">Company Holidays</div>
                    </div>
                    <div className="col-6">
                      <div className="p-2 rounded-3 hrms-pastel-sky fw-semibold">My Payslips (₹)</div>
                    </div>
                    <div className="col-6">
                      <div className="p-2 rounded-3 hrms-pastel-lilac fw-semibold">HR Requests</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="hrms-landing-section">
        <div className="hrms-landing-container" style={{ maxWidth: 860 }}>
          <div className="text-center mb-5">
            <span className="hrms-pill-amber mb-2">FAQ</span>
            <h2 className="fw-bold mb-2">Frequently Asked <span className="text-brand">Questions</span></h2>
          </div>
          <div className="d-flex flex-column gap-2">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="hrms-card overflow-hidden">
                  <button
                    type="button"
                    className="btn w-100 text-start p-3 px-4 d-flex align-items-center justify-content-between gap-3 rounded-0 border-0"
                    style={{ color: "var(--text-primary)", backgroundColor: "transparent" }}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    aria-expanded={isOpen}
                  >
                    <span className="fw-bold hrms-heading" style={{ fontSize: "0.98rem" }}>{item.q}</span>
                    {isOpen ? <ChevronUp size={18} className="text-brand flex-shrink-0" /> : <ChevronDown size={18} className="text-muted flex-shrink-0" />}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3 pt-1 small text-secondary lh-base border-top">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final Banner */}
      <section className="pb-5">
        <div className="hrms-landing-container">
          <div className="hrms-hero-banner p-4 p-md-5 text-center">
            <span className="hrms-pill-amber mb-3">GET STARTED</span>
            <h2 className="fw-bold text-white mb-2">Ready to Run People &amp; Payroll with QoroLabs HRMS?</h2>
            <p className="mb-4 mx-auto" style={{ maxWidth: 620, color: "rgba(255, 255, 255, 0.86)" }}>
              Explore the workspace with your company credentials or request a guided product walkthrough for your HR and leadership team.
            </p>
            <div className="d-flex flex-wrap justify-content-center gap-3">
              <button type="button" className="btn btn-light px-4 py-2 d-inline-flex align-items-center gap-2" onClick={() => openDemoModal("Bottom Banner Request Demo")}>
                <Mail size={16} /> Request Demo
              </button>
              <Link to="/login" className="btn btn-primary px-4 py-2 d-inline-flex align-items-center gap-2">
                Sign In Now <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Column Footer */}
      <footer className="hrms-landing-footer">
        <div className="hrms-landing-container">
          <div className="row g-4 pb-4 border-bottom">
            <div className="col-6 col-md-4 col-lg">
              <h6 className="fw-bold mb-3">HR &amp; Payroll Workflows</h6>
              <ul className="list-unstyled d-flex flex-column gap-2">
                <li><Link to="/login">Employee Directory</Link></li>
                <li><Link to="/login">IST Attendance Tracking</Link></li>
                <li><Link to="/login">Leave &amp; Holiday Calendar</Link></li>
                <li><Link to="/login">INR Payroll &amp; Payslips</Link></li>
                <li><Link to="/login">Performance Appraisals</Link></li>
              </ul>
            </div>
            <div className="col-6 col-md-4 col-lg">
              <h6 className="fw-bold mb-3">Built for Every Role</h6>
              <ul className="list-unstyled d-flex flex-column gap-2">
                <li><a href="#roles" onClick={(e) => { e.preventDefault(); setActiveRole("company_admin"); scrollToSection("roles"); }}>Company Admin</a></li>
                <li><a href="#roles" onClick={(e) => { e.preventDefault(); setActiveRole("hr_manager"); scrollToSection("roles"); }}>HR Manager</a></li>
                <li><a href="#roles" onClick={(e) => { e.preventDefault(); setActiveRole("manager"); scrollToSection("roles"); }}>Manager / Team Lead</a></li>
                <li><a href="#roles" onClick={(e) => { e.preventDefault(); setActiveRole("payroll_finance"); scrollToSection("roles"); }}>Payroll / Finance</a></li>
                <li><a href="#roles" onClick={(e) => { e.preventDefault(); setActiveRole("employee"); scrollToSection("roles"); }}>Employee Portal</a></li>
              </ul>
            </div>
            <div className="col-6 col-md-4 col-lg">
              <h6 className="fw-bold mb-3">Access &amp; Mobile</h6>
              <ul className="list-unstyled d-flex flex-column gap-2">
                <li><Link to="/login">Workspace Sign In</Link></li>
                <li><a href="#why-qorolabs" onClick={(e) => { e.preventDefault(); scrollToSection("why-qorolabs"); }}>Why QoroLabs</a></li>
                <li><a href="#mobile" onClick={(e) => { e.preventDefault(); scrollToSection("mobile"); }}>Expo Mobile App</a></li>
                <li><a href="#faq" onClick={(e) => { e.preventDefault(); scrollToSection("faq"); }}>Questions &amp; Answers</a></li>
                <li><button type="button" className="btn btn-link p-0 text-decoration-none fw-normal" style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }} onClick={() => openDemoModal("Footer Request Guided Demo")}>Request Guided Demo</button></li>
              </ul>
            </div>
            <div className="col-12 col-md-8 col-lg-4">
              <h6 className="fw-bold mb-3">Get in Touch</h6>
              <div className="d-flex flex-column gap-2 small text-secondary">
                <div className="d-flex align-items-center gap-2">
                  <Mail size={15} className="text-brand flex-shrink-0" />
                  <a href={DEMO_MAILTO} className="fw-medium">{DEMO_CONTACT_EMAIL}</a>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <Phone size={15} className="text-brand flex-shrink-0" />
                  <a href="tel:+919994041819" className="fw-medium">+91 99940 41819</a>
                </div>
                <div className="hrms-card p-2 px-3 mt-1 d-flex align-items-start gap-2">
                  <span className="badge hrms-badge-lilac rounded-3 p-2 d-inline-flex align-items-center justify-content-center flex-shrink-0">
                    <Building2 size={14} className="text-brand" />
                  </span>
                  <div>
                    <div className="fw-bold text-brand" style={{ fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                      REGISTERED ADDRESS
                    </div>
                    <div style={{ color: "var(--text-primary)", fontSize: "0.82rem" }}>
                      Durgakalani, Sembakkam, Chennai
                    </div>
                  </div>
                </div>
                <div className="hrms-card p-2 px-3 d-flex align-items-start gap-2">
                  <span className="badge hrms-badge-lilac rounded-3 p-2 d-inline-flex align-items-center justify-content-center flex-shrink-0">
                    <Code2 size={14} className="text-brand" />
                  </span>
                  <div>
                    <div className="fw-bold text-brand" style={{ fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                      DEVELOPMENT ADDRESS
                    </div>
                    <div style={{ color: "var(--text-primary)", fontSize: "0.82rem" }}>
                      No. 167/80, Rathinasamy Puram, Seetharaman Salai, Salem, TN 636009
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 d-flex flex-wrap align-items-center justify-content-between gap-2 small text-muted">
            <div className="d-flex align-items-center gap-2">
              <span className="fw-bold hrms-heading" style={{ color: "var(--text-primary)" }}>
                Qoro<span className="text-brand">Labs</span> HRMS
              </span>
              <span>•</span>
              <span>© {new Date().getFullYear()} QoroLabs Technologies Pvt. Ltd.</span>
            </div>
            <div>Enterprise People, Attendance &amp; INR Payroll Platform</div>
          </div>
        </div>
      </footer>

      <ModalDialog show={showDemoModal} title="Book a QoroLabs HRMS Demo" size="md" onClose={closeDemoModal}>
        {demoResult ? (
          <div className="d-flex flex-column gap-3 py-2">
            <div className="hrms-pastel-mint p-3 rounded-4 d-flex align-items-start gap-3">
              <CheckCircle2 size={22} className="text-success flex-shrink-0 mt-1" />
              <div>
                <div className="fw-bold hrms-heading" style={{ color: "var(--text-primary)" }}>
                  Demo Request Submitted (#{demoResult.demo_request?.id})
                </div>
                <p className="small mb-1 mt-1" style={{ color: "var(--text-secondary)" }}>
                  {demoResult.message}
                </p>
                <div className="small fw-semibold text-brand">
                  Recipient: {demoResult.demo_request?.recipient_email || DEMO_CONTACT_EMAIL}
                </div>
              </div>
            </div>
            <div className="d-flex justify-content-end">
              <button type="button" className="btn btn-primary btn-sm px-4" onClick={closeDemoModal}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submitDemoRequest} className="d-flex flex-column gap-3">
            <p className="small text-secondary mb-0">
              Share your organization details and our backend will log your request and send a demo notification to{" "}
              <span className="fw-semibold text-brand">{DEMO_CONTACT_EMAIL}</span>.
            </p>
            {demoError && (
              <div className="alert alert-danger py-2 small mb-0" role="alert">
                {demoError}
              </div>
            )}
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label small fw-semibold" htmlFor="demoFullName">Full Name *</label>
                <input
                  id="demoFullName"
                  type="text"
                  required
                  placeholder="Anand Sharma"
                  className="form-control form-control-sm"
                  value={demoForm.full_name}
                  onChange={(e) => setDemoForm({ ...demoForm, full_name: e.target.value })}
                />
              </div>
              <div className="col-sm-6">
                <label className="form-label small fw-semibold" htmlFor="demoWorkEmail">Work Email *</label>
                <input
                  id="demoWorkEmail"
                  type="email"
                  required
                  placeholder="name@company.com"
                  className="form-control form-control-sm"
                  value={demoForm.email}
                  onChange={(e) => setDemoForm({ ...demoForm, email: e.target.value })}
                />
              </div>
            </div>
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label small fw-semibold" htmlFor="demoCompanyName">Company Name *</label>
                <input
                  id="demoCompanyName"
                  type="text"
                  required
                  placeholder="QoroLabs Technologies"
                  className="form-control form-control-sm"
                  value={demoForm.company_name}
                  onChange={(e) => setDemoForm({ ...demoForm, company_name: e.target.value })}
                />
              </div>
              <div className="col-sm-6">
                <label className="form-label small fw-semibold" htmlFor="demoPhone">Phone (10 digits)</label>
                <input
                  id="demoPhone"
                  type="tel"
                  maxLength={10}
                  placeholder="9994041819"
                  className="form-control form-control-sm"
                  value={demoForm.phone}
                  onChange={(e) => setDemoForm({ ...demoForm, phone: e.target.value })}
                />
              </div>
            </div>
            <div className="row g-2">
              <div className="col-sm-6">
                <label className="form-label small fw-semibold" htmlFor="demoTeamSize">Team Size</label>
                <select
                  id="demoTeamSize"
                  className="form-select form-select-sm"
                  value={demoForm.team_size}
                  onChange={(e) => setDemoForm({ ...demoForm, team_size: e.target.value })}
                >
                  <option value="1-25">1–25 employees</option>
                  <option value="26-100">26–100 employees</option>
                  <option value="101-500">101–500 employees</option>
                  <option value="500+">500+ employees</option>
                </select>
              </div>
              <div className="col-sm-6">
                <label className="form-label small fw-semibold" htmlFor="demoPreferredDate">Preferred Date</label>
                <input
                  id="demoPreferredDate"
                  type="date"
                  className="form-control form-control-sm"
                  value={demoForm.preferred_date}
                  onChange={(e) => setDemoForm({ ...demoForm, preferred_date: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="form-label small fw-semibold" htmlFor="demoNotes">Notes / Focus Areas</label>
              <textarea
                id="demoNotes"
                rows={2}
                placeholder="Attendance, Leave, INR Payroll, or Employee Mobile App..."
                className="form-control form-control-sm"
                value={demoForm.notes}
                onChange={(e) => setDemoForm({ ...demoForm, notes: e.target.value })}
              />
            </div>
            <div className="d-flex justify-content-end gap-2 pt-1">
              <button type="button" className="btn btn-outline-secondary btn-sm px-3" onClick={closeDemoModal} disabled={demoBusy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm px-4 d-inline-flex align-items-center gap-1" disabled={demoBusy}>
                <Send size={14} /> {demoBusy ? "Sending Request..." : "Send Demo Request"}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
