import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import DashboardLayout from "./layouts/DashboardLayout";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import EmployeesPage from "./pages/EmployeesPage";
import EmployeeProfilePage from "./pages/EmployeeProfilePage";
import OrganizationPage from "./pages/OrganizationPage";
import AttendancePage from "./pages/AttendancePage";
import LeavePage from "./pages/LeavePage";
import PerformancePage from "./pages/PerformancePage";
import PayrollPage from "./pages/PayrollPage";
import PayslipsPage from "./pages/PayslipsPage";
import RecruitmentPage from "./pages/RecruitmentPage";
import OnboardingPage from "./pages/OnboardingPage";
import AssetsPage from "./pages/AssetsPage";
import ExpensesPage from "./pages/ExpensesPage";
import HRRequestsPage from "./pages/HRRequestsPage";
import ReportsPage from "./pages/ReportsPage";
import SettingsPage from "./pages/SettingsPage";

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
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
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
              <Route path="settings" element={<ProtectedRoute roles={["company_admin", "hr_manager"]}><SettingsPage /></ProtectedRoute>} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
