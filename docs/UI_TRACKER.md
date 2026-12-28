# QoroLabs HRMS — greytHR-Inspired UI & Landing Redesign Tracker

**Branch:** `feat/ui-greyt-redesign` (created from `main` at `04c5610`)  
**Target Environment:** Local React Web (`http://localhost:5173`) + Local Flask/MySQL (`localhost / qorolabs_hrms`)  
**Backend Constraint Verified:** `0` Flask, API, database, migration, auth, or `.env` files modified.

| Phase | Scope | Status | Files Changed | Verification & Evidence |
|---|---|---|---|---|
| **Phase 1** | Complete Audit (all web pages, 39 modals, shared components, 16 mobile screens, 5 roles + Phase 2–9 plan) | **Done** | None (read-only audit) | Full inventory presented and approved (`"proceed"`). |
| **Phase 2** | Design System (shared tokens `#A30AD6`, `#2E0854`, amber pills, pastel cards, Poppins/Inter typography, pill buttons, tables, badges, tabs, modals, toasts, pagination, loading & empty states, Light & Dark contrast) | **Done** | `admin-frontend/index.html`, `src/styles/tokens.js`, `src/styles/theme.css`, `src/components/PageHeader.jsx`, `src/components/DataTable.jsx`, `src/components/ModalDialog.jsx`, `src/context/ToastContext.jsx` | Vitest `5/5` passed, `vite build` exited `0`, browser verified Light & Dark modes (`Dashboard`, `Employees`, `Recruitment`, open `ModalDialog`, empty state, toast, `390x844` mobile) with `0` console errors & `0` authenticated API errors; CSS polish for `PageHeader .btn-light`, `.table-responsive`, and Dark Mode badge contrast applied and re-verified by final Phase 2 build. |
| **Phase 3** | Public Landing Page at `"/"` (14+ greytHR-inspired sections using QoroLabs branding, real capabilities only, `mailto:` demo requests) | **Done** | `admin-frontend/src/pages/LandingPage.jsx`, `admin-frontend/src/App.jsx`, `admin-frontend/src/styles/theme.css`, `admin-frontend/src/__tests__/AdminDashboard.test.jsx` | Vitest `6/6` passed (`13.62s`), `vite build` exited `0` (`15.39s`), `0` backend changes; browser verified at `1366x768` & `390x844` in Light & Dark modes (`0` console errors, `0` HTTP `>=400` API errors), interactive preview/role switcher/FAQ verified, plus logged-in `/` -> `/payroll` redirect & sign-out return to `/`. |
| **Phase 4** | Login (`/login`) & App Layout (`DashboardLayout.jsx` sidebar, topbar, search, profile menu, role landing redirects) | **Pending** | — | Planned |
| **Phase 5** | Dashboards & Employees (`DashboardPage`, `EmployeesPage`, `UsersPage`, `OrganizationPage`, `EmployeeProfilePage`) | **Pending** | — | Planned |
| **Phase 6** | Operations (`AttendancePage`, `LeavePage`, `RecruitmentPage`) | **Pending** | — | Planned |
| **Phase 7** | Finance & Support (`PayrollPage`, `PayslipsPage`, `ExpensesPage`, `AssetsPage`, `HRRequestsPage`, `OnboardingPage`, `ReportsPage`, `SettingsPage`) | **Pending** | — | Planned |
| **Phase 8** | Employee Mobile App (`employee-mobile/src/components/UI.js` + all 16 existing screens) | **Pending** | — | Planned |
| **Phase 9** | Final End-to-End QA (all pages, all 5 roles, Light/Dark, responsive widths, 0 console errors, 0 backend changes) | **Pending** | — | Planned |
