import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "../pages/LoginPage";
import LandingPage, { DEMO_CONTACT_EMAIL } from "../pages/LandingPage";
import DataTable from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import DashboardPage from "../pages/DashboardPage";
import ReportsPage from "../pages/ReportsPage";
import { ToastProvider } from "../context/ToastContext";
import * as AuthCtx from "../context/AuthContext";
import api from "../services/api";

vi.mock("../services/api", async () => {
  const actual = await vi.importActual("../services/api");
  return {
    ...actual,
    default: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    },
  };
});

describe("Admin Frontend Components & Integration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("renders LoginPage without category tabs, validates inputs, and redirects by role (#1)", async () => {
    const loginMock = vi.fn().mockResolvedValue({ user: { primary_role: "payroll_finance", roles: ["payroll_finance"] } });
    vi.spyOn(AuthCtx, "useAuth").mockReturnValue({
      user: null,
      login: loginMock,
      logout: vi.fn(),
      theme: "light",
      toggleTheme: vi.fn(),
      hasRole: () => false,
    });

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/payroll" element={<div>Payroll Workspace Landing</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    );

    expect(screen.queryByRole("tab")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sign In to Dashboard/i }));
    await waitFor(() => {
      expect(screen.getByText(/Work email is required/i)).toBeInTheDocument();
      expect(screen.getByText(/Password is required/i)).toBeInTheDocument();
    });

    const emailInput = screen.getByLabelText("Work Email");
    const pwdInput = screen.getByLabelText("Password");
    expect(pwdInput).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: /Show password/i }));
    expect(pwdInput).toHaveAttribute("type", "text");

    fireEvent.change(emailInput, { target: { value: "  payroll@qorolabs.com  " } });
    fireEvent.change(pwdInput, { target: { value: "Payroll@123" } });
    fireEvent.click(screen.getByRole("button", { name: /Sign In to Dashboard/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith("payroll@qorolabs.com", "Payroll@123");
      expect(screen.getByText("Payroll Workspace Landing")).toBeInTheDocument();
    });
  });

  it("filters, sorts, and paginates DataTable rows cleanly (#34)", () => {
    const rows = [
      { id: 1, employee_code: "EMP-0001", full_name: "Anand Sharma", employment_status: "active" },
      { id: 2, employee_code: "EMP-0002", full_name: "Priya Nair", employment_status: "probation" },
    ];
    const onPageChange = vi.fn();
    render(
      <DataTable
        columns={[
          { header: "Code", accessor: "employee_code" },
          { header: "Name", accessor: "full_name" },
        ]}
        data={rows}
        pagination={{ page: 1, per_page: 2, total: 6, pages: 3, has_next: true, has_prev: false }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText("Anand Sharma")).toBeInTheDocument();
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "2" }));
    expect(onPageChange).toHaveBeenCalledWith(2);

    fireEvent.change(screen.getByPlaceholderText("Search..."), { target: { value: "Priya" } });
    expect(screen.queryByText("Anand Sharma")).not.toBeInTheDocument();
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();
  });

  it("opens and closes ModalDialog properly", () => {
    const onClose = vi.fn();
    render(
      <ModalDialog show={true} title="Test Modal" onClose={onClose}>
        <p>Modal content body</p>
      </ModalDialog>
    );
    expect(screen.getByText("Test Modal")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("loads DashboardPage KPIs and responds to department filter and Absent Today click (#18)", async () => {
    vi.spyOn(AuthCtx, "useAuth").mockReturnValue({
      user: { full_name: "Anand Sharma", roles: ["company_admin"] },
      theme: "light",
      hasRole: () => true,
    });

    api.get.mockImplementation((url) => {
      if (url.startsWith("/departments")) {
        return Promise.resolve({ data: { items: [{ id: 1, name: "Engineering" }] } });
      }
      if (url.startsWith("/attendance/absent")) {
        return Promise.resolve({
          data: {
            items: [{ employee_id: 2, employee_code: "EMP-0002", employee_name: "Priya Nair", department_name: "Engineering", status: "absent", reason: "No check-in" }],
            pagination: { page: 1, per_page: 20, total: 1, pages: 1, has_next: false, has_prev: false },
          },
        });
      }
      return Promise.resolve({
        data: {
          summary: {
            total_employees: 8,
            active_employees: 8,
            present_today: 6,
            on_leave_today: 1,
            absent_today: 1,
            pending_leave_approvals: 2,
            leave_counts: { all: 4, pending: 2, approved: 2, rejected: 0 },
            monthly_payroll: 55000,
            upcoming_birthdays: [],
            upcoming_anniversaries: [],
            today: "2026-12-28",
          },
          charts: {
            attendance_trend: [{ date: "01 Dec", present: 6, late: 1, absent: 0 }],
            department_distribution: [{ name: "Engineering", value: 4 }],
            leave_statistics: [{ name: "Annual Leave", approved: 2, pending: 2, rejected: 0 }],
            payroll_overview: [{ period: "Nov 2026", gross: 60000, net: 55000 }],
            performance_summary: [{ department: "Engineering", avg_rating: 4.4 }],
            employee_growth: [{ month: "Dec", headcount: 8, new_hires: 1 }],
          },
        },
      });
    });

    render(
      <ToastProvider>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Total Employees")).toBeInTheDocument();
      expect(screen.getByText("₹55,000")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Filter by department"), { target: { value: "1" } });
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining("department_id=1"));
    });

    fireEvent.click(screen.getByText("Absent Today"));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining("/attendance/absent"));
      expect(screen.getByText("Priya Nair")).toBeInTheDocument();
    });
  });

  it("displays full month names January-December on ReportsPage (#30)", async () => {
    vi.spyOn(AuthCtx, "useAuth").mockReturnValue({
      user: { full_name: "Anand Sharma", roles: ["company_admin"] },
      theme: "light",
      hasRole: () => true,
    });

    api.get.mockImplementation((url) => {
      if (url.startsWith("/departments")) {
        return Promise.resolve({ data: { items: [{ id: 1, name: "Engineering" }] } });
      }
      return Promise.resolve({
        data: {
          items: [{ id: 1, run_code: "PR-2026-11", month: 11, month_name: "November", year: 2026, total_employees: 8, total_gross: 500000, total_net: 460000, status: "paid" }],
          pagination: { page: 1, per_page: 25, total: 1, pages: 1, has_next: false, has_prev: false },
        },
      });
    });

    render(
      <ToastProvider>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </ToastProvider>
    );

    const monthSelect = screen.getByLabelText("Filter report by month");
    expect(monthSelect).toHaveTextContent("January");
    expect(monthSelect).toHaveTextContent("December");

    fireEvent.click(screen.getByRole("button", { name: /Payroll Report/i }));
    await waitFor(() => {
      expect(screen.getByText("PR-2026-11")).toBeInTheDocument();
    });
  });

  it("renders LandingPage sections, opens Book a Demo modal, and submits request to backend", async () => {
    vi.spyOn(AuthCtx, "useAuth").mockReturnValue({
      user: null,
      theme: "light",
      toggleTheme: vi.fn(),
      hasRole: () => false,
    });
    api.post.mockResolvedValueOnce({
      data: {
        message: "Demo request (#1) saved for sales@qorolabs.com. Our team will contact you shortly.",
        email_dispatched: false,
        demo_request: { id: 1, recipient_email: "sales@qorolabs.com" },
      },
    });

    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.queryByText("HIRE-TO-RETIRE")).not.toBeInTheDocument();
    expect(DEMO_CONTACT_EMAIL).toBe("sales@qorolabs.com");
    expect(screen.getByText("+91 99940 41819")).toBeInTheDocument();
    expect(screen.getByText(/Durgakalani, Sembakkam, Chennai/i)).toBeInTheDocument();
    expect(screen.getByText(/Seetharaman Salai, Salem, TN 636009/i)).toBeInTheDocument();

    expect(screen.queryByText(/Interactive Sample Preview/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/15 Connected/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Connected Employee Lifecycle/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Without QoroLabs vs\./i)).not.toBeInTheDocument();
    expect(screen.queryByText(/SECURITY ARCHITECTURE/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Book a Demo/i }));
    expect(screen.getByText("Book a QoroLabs HRMS Demo")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name \*/i), { target: { value: "Karthik Raja" } });
    fireEvent.change(screen.getByLabelText(/Work Email \*/i), { target: { value: "karthik@acme.in" } });
    fireEvent.change(screen.getByLabelText(/Company Name \*/i), { target: { value: "Acme India" } });
    fireEvent.change(screen.getByLabelText(/Phone \(10 digits\)/i), { target: { value: "9876543210" } });
    fireEvent.click(screen.getByRole("button", { name: /Send Demo Request/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/public/demo-requests",
        expect.objectContaining({
          full_name: "Karthik Raja",
          email: "karthik@acme.in",
          company_name: "Acme India",
          phone: "9876543210",
          source_button: "Hero Book a Demo",
        })
      );
      expect(screen.getByText(/Demo Request Submitted \(#1\)/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Done/i }));
    fireEvent.click(screen.getByRole("button", { name: /Payroll \/ Finance/i }));
    expect(screen.getByRole("link", { name: /Sign In as Payroll \/ Finance/i })).toHaveAttribute("href", "/login");
  });
});
