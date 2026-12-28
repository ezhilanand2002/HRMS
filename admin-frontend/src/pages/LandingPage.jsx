import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Award,
  Bell,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FileText,
  HelpCircle,
  IndianRupee,
  Laptop,
  Layers,
  Lock,
  Mail,
  MapPin,
  Menu,
  Moon,
  Receipt,
  Shield,
  ShieldCheck,
  Smartphone,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

// Configurable contact email for Request/Book Demo links (swap cleanly here anytime)
export const DEMO_CONTACT_EMAIL = "hr@qorolabs.com";
const DEMO_MAILTO = `mailto:${DEMO_CONTACT_EMAIL}?subject=${encodeURIComponent("QoroLabs HRMS — Demo Request")}&body=${encodeURIComponent("Hello QoroLabs Team,\n\nI would like to schedule a walkthrough of QoroLabs HRMS for our organization.\n\nCompany Name:\nTeam Size:\nPreferred Time:\n")}`;

const HERO_HIGHLIGHTS = [
  { label: "HR Modules", value: "15+ Core", sub: "Unified Hire-to-Retire", cls: "hrms-pastel-mint", color: "#059669", icon: Layers },
  { label: "Access Control", value: "5 Roles", sub: "Backend RBAC Enforced", cls: "hrms-pastel-sky", color: "#0284c7", icon: ShieldCheck },
  { label: "India Localization", value: "INR + IST", sub: "Decimal Payroll & Shifts", cls: "hrms-pastel-amber", color: "#b45309", icon: IndianRupee },
  { label: "Platforms", value: "Web + App", sub: "React Web & Expo Mobile", cls: "hrms-pastel-lilac", color: "#A30AD6", icon: Smartphone },
];

const PREVIEW_TABS = {
  dashboard: {
    label: "Workforce Dashboard",
    eyebrow: "WORKFORCE COMMAND CENTER",
    title: "Real-Time Workforce, Attendance & Payroll Analytics",
    stats: [
      { label: "Active Employees", value: "8 Staff", bg: "hrms-pastel-mint" },
      { label: "Workforce Roster", value: "5 Departments", bg: "hrms-pastel-sky" },
      { label: "Sample Nov Payroll Net", value: "₹7,04,400", bg: "hrms-pastel-amber" },
      { label: "Open Requisitions", value: "2 Openings", bg: "hrms-pastel-lilac" },
    ],
    rows: [
      { col1: "EMP-0001 • Anand Sharma", col2: "Engineering • CTO", badge: "ACTIVE" },
      { col1: "EMP-0002 • Priya Nair", col2: "Human Resources • HR Manager", badge: "ACTIVE" },
      { col1: "EMP-0003 • Rohan Kulkarni", col2: "Engineering • Engineering Manager", badge: "ACTIVE" },
      { col1: "EMP-0004 • Kavita Iyer", col2: "Finance & Payroll • Finance Lead", badge: "ACTIVE" },
    ],
  },
  attendance: {
    label: "IST Attendance & Shifts",
    eyebrow: "TIME & ATTENDANCE",
    title: "Configurable Shifts, Late Grace, Overtime & Absent Tracking",
    stats: [
      { label: "Shift Hours", value: "09:00 – 18:00 IST", bg: "hrms-pastel-sky" },
      { label: "Late Grace", value: "15 Minutes", bg: "hrms-pastel-amber" },
      { label: "Overtime Threshold", value: "480 Minutes", bg: "hrms-pastel-mint" },
      { label: "Work Week", value: "Mon – Fri", bg: "hrms-pastel-lilac" },
    ],
    rows: [
      { col1: "Anand Sharma • Bengaluru HQ", col2: "Check-in 09:02 IST • Check-out 18:15 IST", badge: "PRESENT" },
      { col1: "Arjun Verma • Hybrid", col2: "Shift Regularization Requested", badge: "PENDING" },
      { col1: "Night Support Rotation", col2: "Cross-midnight Check-out Calculation Supported", badge: "ACTIVE" },
      { col1: "Dec 25 • Year End Holiday", col2: "Excluded from Absentee Calculations", badge: "APPROVED" },
    ],
  },
  payroll: {
    label: "INR Payroll & Payslips",
    eyebrow: "DECIMAL PAYROLL ENGINE",
    title: "Configurable Earnings, Deductions, Approvals & Itemized Payslips",
    stats: [
      { label: "Sample Run Code", value: "PR-2026-11", bg: "hrms-pastel-lilac" },
      { label: "Total Gross Pay", value: "₹7,29,600", bg: "hrms-pastel-mint" },
      { label: "Total Deductions", value: "₹25,200", bg: "hrms-pastel-amber" },
      { label: "Net Payable", value: "₹7,04,400", bg: "hrms-pastel-sky" },
    ],
    rows: [
      { col1: "PS-202611-EMP-0001 • Anand Sharma", col2: "Basic + Allowances − Deductions", badge: "PAID" },
      { col1: "PS-202611-EMP-0002 • Priya Nair", col2: "Itemized Earnings & LWP Synced", badge: "PAID" },
      { col1: "PS-202611-EMP-0004 • Kavita Iyer", col2: "Admin & Finance Parity Verified", badge: "PAID" },
      { col1: "PS-202611-EMP-0005 • Arjun Verma", col2: "Published to Web & Mobile Payslips", badge: "PAID" },
    ],
  },
  leave: {
    label: "Leave & Holidays",
    eyebrow: "LEAVE & HOLIDAY CALENDAR",
    title: "Balances, Overlap Prevention, Multi-Level Approvals & Holidays",
    stats: [
      { label: "Annual Leave", value: "18 Days/Yr", bg: "hrms-pastel-mint" },
      { label: "Sick Leave", value: "10 Days/Yr", bg: "hrms-pastel-amber" },
      { label: "Casual Leave", value: "6 Days/Yr", bg: "hrms-pastel-sky" },
      { label: "Holiday Sync", value: "Web + Mobile", bg: "hrms-pastel-lilac" },
    ],
    rows: [
      { col1: "Arjun Verma • Casual Leave", col2: "2 Days • Pending Manager Approval", badge: "PENDING" },
      { col1: "Sneha Reddy • Sick Leave", col2: "1 Day • Approved & Balance Updated", badge: "APPROVED" },
      { col1: "New Year Day / Founder's Day", col2: "Company Holiday Calendar Visible to All Staff", badge: "ACTIVE" },
      { col1: "Finance Read-Only Leave View", col2: "LWP Visibility Without Admin Overreach", badge: "NORMAL" },
    ],
  },
};

const MODULES_LIST = [
  { title: "Employee Directory", desc: "Centralized profiles, documents, custom photos, department & reporting hierarchy.", icon: Users, tag: "Core" },
  { title: "Organization Setup", desc: "Configure departments, designations, work branches, shifts, and holiday calendars.", icon: Building2, tag: "Core" },
  { title: "User & Role Governance", desc: "Dedicated Admin account management, role permissions, lock/deactivate & token revocation.", icon: ShieldCheck, tag: "Security" },
  { title: "Attendance & Corrections", desc: "Web & mobile punch-in/out in IST, grace/OT calculation, absent tracking & regularization.", icon: CalendarCheck, tag: "Time" },
  { title: "Leave & Holiday Sync", desc: "Leave policies, balance accruals, optional-reason requests, overlap guards & holiday sync.", icon: CalendarDays, tag: "Time" },
  { title: "Performance & KPIs", desc: "Appraisal cycles, weighted OKRs/KPIs, progress updates, self-assessments & manager reviews.", icon: Award, tag: "Talent" },
  { title: "Payroll Processing", desc: "Configurable components, salary revisions, preview runs, approvals & Decimal arithmetic.", icon: CreditCard, tag: "Finance" },
  { title: "Digital Payslips", desc: "Published monthly statements in INR with itemized earnings, deductions & print view.", icon: FileText, tag: "Finance" },
  { title: "Recruitment Pipeline", desc: "Job postings, candidate profiles, job-filtered applicants, resumes & interview scheduling.", icon: Briefcase, tag: "Talent" },
  { title: "Onboarding & Exit", desc: "Joining checklists, IT/document tracking, resignation records & exit clearance revocation.", icon: UserCheck, tag: "Lifecycle" },
  { title: "Company Assets", desc: "Track laptops, monitors & hardware inventory, employee assignments, returns & history.", icon: Laptop, tag: "Operations" },
  { title: "Expense Claims", desc: "Receipt uploads, category limits, finance/HR approvals, rejections & reimbursement logs.", icon: Receipt, tag: "Finance" },
  { title: "HR Helpdesk & News", desc: "Full-text employee helpdesk tickets, resolution workflow & priority announcements.", icon: HelpCircle, tag: "Support" },
  { title: "Reports & Analytics", desc: "Interactive Recharts trends and 7 exportable CSV modules with full month/year filters.", icon: Activity, tag: "Insights" },
  { title: "Notifications & Alerts", desc: "Real-time notifications for leave actions, payroll approvals, announcements & tickets.", icon: Bell, tag: "Engagement" },
];

const LIFECYCLE_STAGES = [
  { step: "01", title: "Recruit & Interview", desc: "Publish open requisitions, filter job applicants, upload resumes, and schedule rounds." },
  { step: "02", title: "Onboard & Provision", desc: "Assign joining checklists, collect tax/ID documents, and allocate company laptops/assets." },
  { step: "03", title: "Track Time & Leave", desc: "Record daily IST check-ins, manage correction requests, holidays, and leave balances." },
  { step: "04", title: "Appraise & Grow", desc: "Set KPIs per review cycle, capture employee self-assessments, and finalize manager ratings." },
  { step: "05", title: "Run INR Payroll", desc: "Compute gross, allowances, LWP & deductions accurately and publish payslips cleanly." },
  { step: "06", title: "Structured Exit", desc: "Initiate offboarding clearance across HR, assets & finance with automatic access revocation." },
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
    a: `Click any "Request Demo" or "Book a Demo" button on this page to send a pre-filled demo request directly to ${DEMO_CONTACT_EMAIL}, or sign in on /login if you already have workspace credentials.`,
  },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [activePreview, setActivePreview] = useState("dashboard");
  const [activeRole, setActiveRole] = useState("company_admin");
  const [openFaq, setOpenFaq] = useState(0);

  const previewData = PREVIEW_TABS[activePreview];
  const roleData = ROLE_WORKSPACES[activeRole];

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
              style={{ width: 36, height: 36, background: "linear-gradient(135deg, #2E0854 0%, #A30AD6 100%)" }}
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
            <div className="position-relative">
              <button
                type="button"
                className="btn btn-link text-decoration-none p-0 fw-medium d-inline-flex align-items-center gap-1"
                style={{ color: "var(--text-primary)", fontSize: "0.95rem" }}
                onClick={() => setOpenDropdown(openDropdown === "product" ? null : "product")}
              >
                Product <ChevronDown size={15} />
              </button>
              {openDropdown === "product" && (
                <div className="dropdown-menu show shadow-lg p-2 mt-2" style={{ minWidth: 210 }}>
                  <button type="button" className="dropdown-item rounded-2 py-2" onClick={() => scrollToSection("preview")}>Interactive Preview</button>
                  <button type="button" className="dropdown-item rounded-2 py-2" onClick={() => scrollToSection("why-qorolabs")}>Why QoroLabs</button>
                  <button type="button" className="dropdown-item rounded-2 py-2" onClick={() => scrollToSection("lifecycle")}>Hire-to-Retire Lifecycle</button>
                  <button type="button" className="dropdown-item rounded-2 py-2" onClick={() => scrollToSection("comparison")}>Before & After Comparison</button>
                </div>
              )}
            </div>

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

            <button type="button" className="btn btn-link text-decoration-none p-0 fw-medium" style={{ color: "var(--text-primary)", fontSize: "0.95rem" }} onClick={() => scrollToSection("modules")}>
              Modules
            </button>
            <button type="button" className="btn btn-link text-decoration-none p-0 fw-medium" style={{ color: "var(--text-primary)", fontSize: "0.95rem" }} onClick={() => scrollToSection("mobile")}>
              Mobile App
            </button>
            <button type="button" className="btn btn-link text-decoration-none p-0 fw-medium" style={{ color: "var(--text-primary)", fontSize: "0.95rem" }} onClick={() => scrollToSection("security")}>
              Security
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
            <a href={DEMO_MAILTO} className="btn btn-primary btn-sm px-4 py-2">
              Request Demo
            </a>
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
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("preview")}>Product Preview</button>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("modules")}>Modules</button>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("roles")}>Role Portals</button>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("mobile")}>Mobile App</button>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("security")}>Security</button>
            <button type="button" className="btn btn-link text-start text-decoration-none py-1" style={{ color: "var(--text-primary)" }} onClick={() => scrollToSection("faq")}>FAQ</button>
            <div className="d-flex gap-2 pt-2">
              <Link to="/login" className="btn btn-outline-primary btn-sm flex-grow-1 py-2">Sign In</Link>
              <a href={DEMO_MAILTO} className="btn btn-primary btn-sm flex-grow-1 py-2">Request Demo</a>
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
          <div className="d-flex flex-wrap justify-content-center gap-3 mb-5">
            <Link to="/login" className="btn btn-primary px-4 py-2 d-inline-flex align-items-center gap-2" style={{ fontSize: "0.98rem" }}>
              Sign In to Workspace <ArrowRight size={16} />
            </Link>
            <a href={DEMO_MAILTO} className="btn btn-outline-primary px-4 py-2 d-inline-flex align-items-center gap-2" style={{ fontSize: "0.98rem" }}>
              <Mail size={16} /> Book a Demo
            </a>
          </div>

          {/* Floating Callout Pill over Product Preview */}
          <div id="preview" className="mx-auto" style={{ maxWidth: 1020 }}>
            <div
              className="d-inline-flex flex-wrap align-items-center justify-content-center gap-3 px-4 py-2 rounded-pill shadow border mb-4"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)" }}
            >
              <span className="small fw-medium text-secondary">Automate your entire employee lifecycle in one place →</span>
              <button
                type="button"
                className="btn btn-primary btn-sm px-3 py-1"
                onClick={() => scrollToSection("modules")}
              >
                Explore Modules
              </button>
            </div>

            {/* Interactive Product Preview with Demo Data */}
            <div className="hrms-landing-preview-shell text-start">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div className="d-flex flex-wrap gap-2">
                  {Object.entries(PREVIEW_TABS).map(([key, item]) => (
                    <button
                      key={key}
                      type="button"
                      className={`btn btn-sm px-3 ${activePreview === key ? "btn-primary" : "btn-light"}`}
                      onClick={() => setActivePreview(key)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <span className="badge rounded-pill hrms-badge-lilac px-3 py-1">Interactive Sample Preview</span>
              </div>

              <div className="hrms-card p-3 p-md-4">
                <div className="hrms-hero-banner mb-3 p-3 p-md-4">
                  <span className="hrms-pill-amber mb-2">{previewData.eyebrow}</span>
                  <h4 className="fw-bold text-white mb-0">{previewData.title}</h4>
                </div>

                <div className="row g-2 mb-3">
                  {previewData.stats.map((st) => (
                    <div key={st.label} className="col-6 col-md-3">
                      <div className={`p-3 rounded-3 ${st.bg}`}>
                        <div className="small text-secondary fw-medium">{st.label}</div>
                        <div className="fw-bold hrms-heading fs-5" style={{ color: "var(--text-primary)" }}>{st.value}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="border rounded-3 overflow-hidden" style={{ borderColor: "var(--border-color)" }}>
                  {previewData.rows.map((row, idx) => (
                    <div
                      key={row.col1}
                      className={`d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 ${idx > 0 ? "border-top" : ""}`}
                    >
                      <div>
                        <div className="fw-semibold small">{row.col1}</div>
                        <div className="text-muted" style={{ fontSize: "0.78rem" }}>{row.col2}</div>
                      </div>
                      <span className="badge rounded-pill hrms-badge-lilac px-3 py-1">{row.badge}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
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
              { title: "Single Source of Truth", desc: "Dashboard KPIs, Absent Today modal, leave totals, and payroll runs read from shared backend calculation services.", icon: Activity, bg: "hrms-pastel-lilac", color: "#A30AD6" },
              { title: "India-Ready Localization", desc: "Designed for ₹ INR payslips, 10-digit Indian contact numbers, IST shift windows, and company holiday calendars.", icon: IndianRupee, bg: "hrms-pastel-mint", color: "#059669" },
              { title: "Configurable Policies", desc: "Adjust shift timings, grace periods, overtime thresholds, leave accrual rules, and custom salary components.", icon: Layers, bg: "hrms-pastel-sky", color: "#0284c7" },
              { title: "Multi-Company Isolation", desc: "Strict backend company_id enforcement prevents cross-organization data visibility across every endpoint.", icon: Shield, bg: "hrms-pastel-amber", color: "#b45309" },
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

      {/* Modules Grid */}
      <section id="modules" className="hrms-landing-section">
        <div className="hrms-landing-container">
          <div className="text-center mb-5">
            <span className="hrms-pill-amber mb-2">COMPLETE SUITE</span>
            <h2 className="fw-bold mb-2">15 Connected <span className="text-brand">HRMS Modules</span></h2>
            <p className="text-secondary mx-auto mb-0" style={{ maxWidth: 640 }}>
              Everything your People Operations, Finance, and Management teams actually use every day — built and ready to run.
            </p>
          </div>
          <div className="row g-3">
            {MODULES_LIST.map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.title} className="col-md-6 col-lg-4">
                  <div className="hrms-card p-3 h-100 d-flex gap-3 align-items-start">
                    <div className="hrms-icon-box hrms-pastel-lilac text-brand mt-1">
                      <Icon size={18} />
                    </div>
                    <div className="flex-grow-1">
                      <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                        <h6 className="fw-bold mb-0">{mod.title}</h6>
                        <span className="badge rounded-pill hrms-badge-lilac" style={{ fontSize: "0.68rem" }}>{mod.tag}</span>
                      </div>
                      <p className="small text-secondary mb-0 lh-base">{mod.desc}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Employee Lifecycle */}
      <section id="lifecycle" className="hrms-landing-section hrms-landing-section-alt">
        <div className="hrms-landing-container">
          <div className="text-center mb-5">
            <span className="hrms-pill-amber mb-2">HIRE TO RETIRE</span>
            <h2 className="fw-bold mb-2">Connected <span className="text-brand">Employee Lifecycle</span></h2>
            <p className="text-secondary mx-auto mb-0" style={{ maxWidth: 620 }}>
              Guide every team member seamlessly from job application and onboarding through payroll, reviews, and structured offboarding.
            </p>
          </div>
          <div className="row g-3">
            {LIFECYCLE_STAGES.map((item) => (
              <div key={item.step} className="col-md-6 col-lg-4">
                <div className="hrms-card p-4 h-100">
                  <span className="badge rounded-pill px-3 py-1 mb-3 text-white" style={{ backgroundColor: "#2E0854", fontSize: "0.75rem" }}>
                    Stage {item.step}
                  </span>
                  <h5 className="fw-bold mb-2">{item.title}</h5>
                  <p className="small text-secondary mb-0 lh-base">{item.desc}</p>
                </div>
              </div>
            ))}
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
                    <div className="d-flex align-items-center gap-2 small fw-medium">
                      <Check size={16} className="text-brand flex-shrink-0" />
                      <span>{feat}</span>
                    </div>
                  </div>
                ))}
              </div>
              <a href={DEMO_MAILTO} className="btn btn-primary px-4 py-2 d-inline-flex align-items-center gap-2">
                Request Mobile App Walkthrough <ArrowRight size={15} />
              </a>
            </div>
            <div className="col-lg-6">
              <div className="mx-auto p-3 rounded-4 shadow-lg" style={{ maxWidth: 340, backgroundColor: "#2E0854", color: "#ffffff" }}>
                <div className="rounded-4 p-3" style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}>
                  <div className="p-3 rounded-3 mb-3 text-white" style={{ background: "linear-gradient(135deg, #2E0854, #A30AD6)" }}>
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

      {/* Without vs. With Comparison */}
      <section id="comparison" className="hrms-landing-section">
        <div className="hrms-landing-container">
          <div className="text-center mb-5">
            <span className="hrms-pill-amber mb-2">IMPACT COMPARISON</span>
            <h2 className="fw-bold mb-2">Without QoroLabs vs. <span className="text-brand">With QoroLabs</span></h2>
          </div>
          <div className="row g-4 mx-auto" style={{ maxWidth: 980 }}>
            <div className="col-md-6">
              <div className="hrms-card p-4 h-100" style={{ borderColor: "rgba(239, 68, 68, 0.35)" }}>
                <div className="d-flex align-items-center gap-2 mb-3">
                  <span className="badge rounded-pill bg-danger-subtle text-danger px-3 py-1">Manual Chaos</span>
                  <h5 className="fw-bold mb-0">Without QoroLabs HRMS</h5>
                </div>
                <ul className="list-unstyled d-flex flex-column gap-3 mb-0 small text-secondary">
                  {[
                    "Employee records scattered across disconnected spreadsheets and shared folders",
                    "Inconsistent attendance logs vs. absent counts across HR and manager reports",
                    "Payroll net mismatches between Admin summaries and Finance sheets",
                    "Manual email threads for leave approvals, holiday dates, and salary slips",
                    "No strict tenant isolation or audit log tracking for sensitive salary/role changes",
                  ].map((item) => (
                    <li key={item} className="d-flex gap-2 align-items-start">
                      <X size={16} className="text-danger flex-shrink-0 mt-1" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="col-md-6">
              <div className="hrms-card p-4 h-100 hrms-pastel-lilac">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <span className="badge rounded-pill px-3 py-1 text-white" style={{ backgroundColor: "#2E0854" }}>Unified Platform</span>
                  <h5 className="fw-bold mb-0">With QoroLabs HRMS</h5>
                </div>
                <ul className="list-unstyled d-flex flex-column gap-3 mb-0 small">
                  {[
                    "Centralized MySQL employee directory with custom avatars and document storage",
                    "Unified IST shift attendance, automated absence evaluation & regularization",
                    "Single authoritative Decimal payroll service ensuring Admin & Finance parity",
                    "Self-service Web & Mobile portals for leave, holidays, expenses, and INR payslips",
                    "5-role RBAC enforcement, revocable JWT sessions, and immutable audit trails",
                  ].map((item) => (
                    <li key={item} className="d-flex gap-2 align-items-start fw-medium" style={{ color: "var(--text-primary)" }}>
                      <CheckCircle2 size={16} className="text-brand flex-shrink-0 mt-1" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Multi-Tenancy */}
      <section id="security" className="hrms-landing-section hrms-landing-section-alt">
        <div className="hrms-landing-container">
          <div className="text-center mb-5">
            <span className="hrms-pill-amber mb-2">SECURITY ARCHITECTURE</span>
            <h2 className="fw-bold mb-2">Engineered with <span className="text-brand">Strict Backend Protection</span></h2>
            <p className="text-secondary mx-auto mb-0" style={{ maxWidth: 660 }}>
              Authorization, company isolation, and token revocation happen inside Python Flask middleware — never relying on frontend hiding alone.
            </p>
          </div>
          <div className="row g-3">
            {[
              { title: "Revocable JWT Sessions", desc: "Short-lived access tokens + refresh rotation queued via Axios interceptors and persistent MySQL token blocklists.", icon: Lock },
              { title: "pbkdf2:sha256 Hashing", desc: "Salted password hashing with strong key stretching plus account lock and deactivation enforcement.", icon: ShieldCheck },
              { title: "Strict Tenant Isolation", desc: "Authenticated company_id derived exclusively from verified JWT user scope on every query and document download.", icon: Shield },
              { title: "Audit Logs & Validation", desc: "Audit trail across salary revisions, leave approvals, holiday updates, and role changes with strict input/file checks.", icon: FileText },
            ].map((sec) => {
              const Icon = sec.icon;
              return (
                <div key={sec.title} className="col-md-6 col-lg-3">
                  <div className="hrms-card p-4 h-100">
                    <div className="hrms-icon-box mb-3 hrms-pastel-sky" style={{ color: "#2E0854" }}>
                      <Icon size={19} />
                    </div>
                    <h6 className="fw-bold mb-2">{sec.title}</h6>
                    <p className="small text-secondary mb-0 lh-base">{sec.desc}</p>
                  </div>
                </div>
              );
            })}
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
              <a href={DEMO_MAILTO} className="btn btn-light px-4 py-2 d-inline-flex align-items-center gap-2">
                <Mail size={16} /> Request Demo
              </a>
              <Link to="/login" className="btn btn-accent-purple px-4 py-2 d-inline-flex align-items-center gap-2">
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
              <h6 className="fw-bold mb-3">Product</h6>
              <ul className="list-unstyled d-flex flex-column gap-2">
                <li><a href="#preview" onClick={(e) => { e.preventDefault(); scrollToSection("preview"); }}>Product Preview</a></li>
                <li><a href="#modules" onClick={(e) => { e.preventDefault(); scrollToSection("modules"); }}>15 HRMS Modules</a></li>
                <li><a href="#lifecycle" onClick={(e) => { e.preventDefault(); scrollToSection("lifecycle"); }}>Employee Lifecycle</a></li>
                <li><a href="#comparison" onClick={(e) => { e.preventDefault(); scrollToSection("comparison"); }}>Platform Comparison</a></li>
                <li><a href="#security" onClick={(e) => { e.preventDefault(); scrollToSection("security"); }}>Security Architecture</a></li>
              </ul>
            </div>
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
            <div className="col-6 col-md-6 col-lg">
              <h6 className="fw-bold mb-3">Access &amp; Mobile</h6>
              <ul className="list-unstyled d-flex flex-column gap-2">
                <li><Link to="/login">Workspace Sign In</Link></li>
                <li><a href="#mobile" onClick={(e) => { e.preventDefault(); scrollToSection("mobile"); }}>Expo Mobile App</a></li>
                <li><a href="#faq" onClick={(e) => { e.preventDefault(); scrollToSection("faq"); }}>Questions &amp; Answers</a></li>
                <li><a href={DEMO_MAILTO}>Request Guided Demo</a></li>
              </ul>
            </div>
            <div className="col-12 col-md-6 col-lg">
              <h6 className="fw-bold mb-3">QoroLabs Company</h6>
              <div className="d-flex flex-column gap-2 small text-secondary">
                <div className="d-flex align-items-start gap-2">
                  <MapPin size={15} className="text-brand flex-shrink-0 mt-1" />
                  <span>420 Outer Ring Road, Bellandur, Bengaluru, Karnataka, India</span>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <Mail size={15} className="text-brand flex-shrink-0" />
                  <a href={DEMO_MAILTO}>{DEMO_CONTACT_EMAIL}</a>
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
    </div>
  );
}
