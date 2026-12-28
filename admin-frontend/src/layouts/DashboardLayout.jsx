import React, { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Award,
  Bell,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  Check,
  CreditCard,
  FileText,
  HelpCircle,
  Laptop,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
} from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

const NAV_GROUPS = [
  {
    label: "Core",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["company_admin", "hr_manager", "manager", "payroll_finance", "employee"] },
      { to: "/employees", label: "Employees", icon: Users, roles: ["company_admin", "hr_manager", "manager", "payroll_finance"] },
      { to: "/organization", label: "Organization", icon: Building2, roles: ["company_admin", "hr_manager"] },
    ],
  },
  {
    label: "Time & Talent",
    items: [
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: ["company_admin", "hr_manager", "manager", "payroll_finance", "employee"] },
      { to: "/leave", label: "Leave Management", icon: CalendarDays, roles: ["company_admin", "hr_manager", "manager", "payroll_finance", "employee"] },
      { to: "/performance", label: "Performance", icon: Award, roles: ["company_admin", "hr_manager", "manager", "employee"] },
      { to: "/recruitment", label: "Recruitment", icon: Briefcase, roles: ["company_admin", "hr_manager", "manager"] },
      { to: "/onboarding", label: "Onboarding & Exit", icon: UserCheck, roles: ["company_admin", "hr_manager", "manager", "employee"] },
    ],
  },
  {
    label: "Finance & Ops",
    items: [
      { to: "/payroll", label: "Payroll", icon: CreditCard, roles: ["company_admin", "payroll_finance"] },
      { to: "/payslips", label: "Payslips", icon: FileText, roles: ["company_admin", "payroll_finance", "employee"] },
      { to: "/expenses", label: "Expenses", icon: Receipt, roles: ["company_admin", "hr_manager", "payroll_finance", "employee"] },
      { to: "/assets", label: "Assets", icon: Laptop, roles: ["company_admin", "hr_manager", "manager", "employee"] },
      { to: "/hr-requests", label: "HR Requests & News", icon: HelpCircle, roles: ["company_admin", "hr_manager", "manager", "payroll_finance", "employee"] },
    ],
  },
  {
    label: "Insights & Admin",
    items: [
      { to: "/reports", label: "Reports & Analytics", icon: Activity, roles: ["company_admin", "hr_manager", "manager", "payroll_finance"] },
      { to: "/users", label: "User Management", icon: ShieldCheck, roles: ["company_admin"] },
      { to: "/settings", label: "Company Settings", icon: Settings, roles: ["company_admin", "hr_manager"] },
    ],
  },
];

export default function DashboardLayout() {
  const { user, company, logout, hasRole, theme, toggleTheme } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");

  const fetchNotifications = useCallback(async () => {
    try {
      const { data } = await api.get("/notifications?per_page=8");
      setNotifications(data.items || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // ignore transient polling failure
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markAllRead = async () => {
    try {
      await api.post("/notifications/read-all");
      fetchNotifications();
    } catch {
      // ignore
    }
  };

  const handleQuickSearch = (e) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    navigate(`/employees?search=${encodeURIComponent(quickSearch.trim())}`);
    setQuickSearch("");
  };

  const segments = location.pathname.split("/").filter(Boolean);

  return (
    <div className="hrms-shell">
      {mobileOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 bg-dark bg-opacity-50 d-lg-none"
          style={{ zIndex: 1035 }}
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`hrms-sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="hrms-sidebar-brand">
          <div className="d-flex align-items-center gap-2 overflow-hidden">
            <div
              className="rounded-3 text-white fw-bold d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 34, height: 34, background: "linear-gradient(135deg, #A30AD6 0%, #6D28D9 100%)" }}
            >
              {(company?.name || "Q")[0]}
            </div>
            {!collapsed && (
              <div className="text-truncate">
                <div className="fw-bold text-white small text-truncate hrms-heading">{company?.name || "QoroLabs HRMS"}</div>
                <div style={{ fontSize: "0.68rem", color: "#fde68a", fontWeight: 600 }}>
                  HR Suite
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-sm text-light opacity-75 d-none d-lg-inline-flex p-1 border-0"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        <nav className="hrms-nav-scroll" aria-label="Main navigation" tabIndex={0}>
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => hasRole(...item.roles));
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label}>
                {!collapsed && <div className="hrms-nav-group-label">{group.label}</div>}
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) => `hrms-nav-link ${isActive ? "active" : ""}`}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon size={17} className="flex-shrink-0" />
                      {!collapsed && <span className="text-truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="p-2 border-top border-white border-opacity-10">
          <button
            type="button"
            className="hrms-nav-link w-100 border-0 bg-transparent"
            style={{ color: "#fda4af" }}
            onClick={async () => {
              await logout();
              navigate("/login");
            }}
          >
            <LogOut size={17} className="flex-shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      <div className={`hrms-main ${collapsed ? "collapsed" : ""}`}>
        <header className="hrms-topbar">
          <div className="d-flex align-items-center gap-3">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm d-lg-none"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            {hasRole("company_admin", "hr_manager", "manager", "payroll_finance") && (
              <form onSubmit={handleQuickSearch} className="d-none d-md-flex input-group input-group-sm rounded-pill border overflow-hidden" style={{ width: 255, borderColor: "var(--border-color)" }}>
                <span className="input-group-text bg-transparent border-0 ps-3">
                  <Search size={14} className="text-muted" />
                </span>
                <input
                  type="text"
                  className="form-control border-0 bg-transparent shadow-none"
                  placeholder="Search employees..."
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                />
              </form>
            )}
            <div className="d-none d-xl-flex align-items-center gap-3 small fw-medium ms-2">
              <NavLink to="/dashboard" className={({ isActive }) => `text-decoration-none ${isActive ? "text-brand fw-semibold" : "text-secondary"}`}>Home</NavLink>
              {hasRole("company_admin", "hr_manager", "manager") && (
                <NavLink to="/recruitment" className={({ isActive }) => `text-decoration-none ${isActive ? "text-brand fw-semibold" : "text-secondary"}`}>Job Openings</NavLink>
              )}
              <NavLink to="/leave" className={({ isActive }) => `text-decoration-none ${isActive ? "text-brand fw-semibold" : "text-secondary"}`}>Leave</NavLink>
              <NavLink to="/hr-requests" className={({ isActive }) => `text-decoration-none ${isActive ? "text-brand fw-semibold" : "text-secondary"}`}>Helpdesk</NavLink>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2 position-relative">
            {hasRole("company_admin", "hr_manager") && (
              <button
                type="button"
                className="btn btn-primary btn-sm d-none d-sm-inline-flex align-items-center gap-1 px-3"
                onClick={() => navigate("/recruitment?action=post-job")}
              >
                <Plus size={14} /> Job Post
              </button>
            )}

            <button
              type="button"
              className="btn btn-outline-secondary btn-sm rounded-circle p-2 d-flex align-items-center justify-content-center"
              onClick={toggleTheme}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <div className="position-relative">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm rounded-circle p-2 position-relative d-flex align-items-center justify-content-center"
                onClick={() => {
                  const next = !showNotifMenu;
                  setShowNotifMenu(next);
                  setShowUserMenu(false);
                  if (next) fetchNotifications();
                }}
                aria-label="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill text-white" style={{ fontSize: "0.65rem", backgroundColor: "#A30AD6" }}>
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifMenu && (
                <div className="dropdown-menu dropdown-menu-end show shadow-lg p-0 mt-2 overflow-hidden" style={{ width: 320, right: 0, left: "auto" }}>
                  <div className="p-2 px-3 border-bottom d-flex justify-content-between align-items-center">
                    <span className="fw-semibold small hrms-heading">Notifications</span>
                    <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none text-brand" onClick={markAllRead}>
                      <Check size={13} /> Mark all read
                    </button>
                  </div>
                  <div style={{ maxHeight: 300, overflowY: "auto" }}>
                    {notifications.length === 0 ? (
                      <div className="p-3 text-center text-muted small">No notifications yet.</div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`p-2 px-3 border-bottom small ${n.is_read ? "opacity-75" : "hrms-pastel-lilac"}`}>
                          <div className="fw-semibold">{n.title}</div>
                          <div className="text-muted" style={{ fontSize: "0.78rem" }}>{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="position-relative">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-2 rounded-pill px-2 py-1"
                onClick={() => {
                  setShowUserMenu((s) => !s);
                  setShowNotifMenu(false);
                }}
              >
                <span
                  className="badge rounded-circle text-white p-2"
                  style={{ width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #2E0854, #A30AD6)" }}
                >
                  {(user?.full_name || "U")[0]}
                </span>
                <span className="d-none d-sm-inline text-start">
                  <span className="d-block fw-semibold" style={{ fontSize: "0.78rem", lineHeight: 1.1 }}>
                    {user?.full_name}
                  </span>
                  <span className="d-block text-muted text-capitalize" style={{ fontSize: "0.68rem" }}>
                    {(user?.primary_role || "employee").replace(/_/g, " ")}
                  </span>
                </span>
              </button>

              {showUserMenu && (
                <div className="dropdown-menu dropdown-menu-end show shadow-lg mt-2" style={{ right: 0, left: "auto", minWidth: 200 }}>
                  <div className="px-3 py-2 border-bottom small">
                    <div className="fw-semibold">{user?.full_name}</div>
                    <div className="text-muted text-truncate">{user?.email}</div>
                  </div>
                  {user?.employee_id && (
                    <button
                      type="button"
                      className="dropdown-item small"
                      onClick={() => {
                        setShowUserMenu(false);
                        navigate(`/employees/${user.employee_id}`);
                      }}
                    >
                      My Profile
                    </button>
                  )}
                  <button
                    type="button"
                    className="dropdown-item small text-danger"
                    onClick={async () => {
                      await logout();
                      navigate("/login");
                    }}
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="hrms-content">
          <nav aria-label="breadcrumb" className="mb-3">
            <ol className="breadcrumb mb-0 small">
              <li className="breadcrumb-item">
                <span className="text-muted">QoroLabs HRMS</span>
              </li>
              {segments.map((seg, i) => (
                <li key={i} className="breadcrumb-item active text-capitalize fw-semibold text-brand">
                  {seg.replace(/-/g, " ")}
                </li>
              ))}
            </ol>
          </nav>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
