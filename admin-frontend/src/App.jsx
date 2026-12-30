import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, getLandingRouteForUser, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import DashboardLayout from "./layouts/DashboardLayout";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";

const EmployeesPage = lazy(() => import("./pages/EmployeesPage"));
const EmployeeProfilePage = lazy(() => import("./pages/EmployeeProfilePage"));
const OrganizationPage = lazy(() => import("./pages/OrganizationPage"));
const AttendancePage = lazy(() => import("./pages/AttendancePage"));
const LeavePage = lazy(() => import("./pages/LeavePage"));
const PerformancePage = lazy(() => import("./pages/PerformancePage"));
const PayrollPage = lazy(() => import("./pages/PayrollPage"));
const PayslipsPage = lazy(() => import("./pages/PayslipsPage"));
const RecruitmentPage = lazy(() => import("./pages/RecruitmentPage"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
const AssetsPage = lazy(() => import("./pages/AssetsPage"));
const ExpensesPage = lazy(() => import("./pages/ExpensesPage"));
const HRRequestsPage = lazy(() => import("./pages/HRRequestsPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const UsersPage = lazy(() => import("./pages/UsersPage"));

function PageLoader() {
  return (
    <div className="py-5 d-flex align-items-center justify-content-center text-muted small">
      <div className="spinner-border spinner-border-sm text-primary me-2" /> Loading module...
    </div>
  );
}

function HomeEntry() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center text-muted">
        <div className="spinner-border text-primary me-2" /> Loading QoroLabs HRMS...
      </div>
    );
  }
  if (user) {
    return <Navigate to={getLandingRouteForUser(user)} replace />;
  }
  return <LandingPage />;
}

function ProtectedRoute({ roles, children }) {
  const { user, loading, hasRole } = useAuth();
  if (loading) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center text-muted">
        <div className="spinner-border text-primary me-2" /> Loading QoroLabs HRMS...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !hasRole(...roles)) {
    return <Navigate to={getLandingRouteForUser(user)} replace />;
  }
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<HomeEntry />} />
              <Route path="/login" element={<LoginPage />} />
              <Route
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="employees" element={<ProtectedRoute roles={["company_admin", "hr_manager", "manager", "payroll_finance"]}><EmployeesPage /></ProtectedRoute>} />
                <Route path="employees/:id" element={<EmployeeProfilePage />} />
                <Route path="organization" element={<ProtectedRoute roles={["company_admin", "hr_manager"]}><OrganizationPage /></ProtectedRoute>} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="leave" element={<LeavePage />} />
                <Route path="performance" element={<PerformancePage />} />
                <Route path="payroll" element={<ProtectedRoute roles={["company_admin", "payroll_finance"]}><PayrollPage /></ProtectedRoute>} />
                <Route path="payslips" element={<PayslipsPage />} />
                <Route path="recruitment" element={<ProtectedRoute roles={["company_admin", "hr_manager", "manager"]}><RecruitmentPage /></ProtectedRoute>} />
                <Route path="onboarding" element={<OnboardingPage />} />
                <Route path="assets" element={<AssetsPage />} />
                <Route path="expenses" element={<ExpensesPage />} />
                <Route path="hr-requests" element={<HRRequestsPage />} />
                <Route path="reports" element={<ProtectedRoute roles={["company_admin", "hr_manager", "manager", "payroll_finance"]}><ReportsPage /></ProtectedRoute>} />
                <Route path="users" element={<ProtectedRoute roles={["company_admin"]}><UsersPage /></ProtectedRoute>} />
                <Route path="settings" element={<ProtectedRoute roles={["company_admin", "hr_manager"]}><SettingsPage /></ProtectedRoute>} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
