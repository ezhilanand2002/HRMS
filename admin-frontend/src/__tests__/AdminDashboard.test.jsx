import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import LoginPage from "../pages/LoginPage";
import DataTable from "../components/DataTable";
import { ModalDialog } from "../components/ModalDialog";
import DashboardPage from "../pages/DashboardPage";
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
  it("validates LoginPage form inputs and shows error messages", async () => {
    vi.spyOn(AuthCtx, "useAuth").mockReturnValue({
      login: vi.fn(),
      user: null,
      hasRole: () => false,
    });

    render(
      <ToastProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign In to Dashboard/i }));
    await waitFor(() => {
      expect(screen.getByText(/Work email is required/i)).toBeInTheDocument();
      expect(screen.getByText(/Password is required/i)).toBeInTheDocument();
    });

    const pwdInput = screen.getByLabelText("Password");
    expect(pwdInput).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: /Show password/i }));
    expect(pwdInput).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("tab", { name: /Payroll/i }));
    expect(screen.getByLabelText("Work Email")).toHaveAttribute("placeholder", "payroll@qorolabs.com");
  });

  it("filters and sorts DataTable rows cleanly", () => {
    const rows = [
      { id: 1, employee_code: "EMP-0001", full_name: "Anand Sharma", employment_status: "active" },
      { id: 2, employee_code: "EMP-0002", full_name: "Priya Nair", employment_status: "probation" },
    ];
    render(
      <DataTable
        columns={[
          { header: "Code", accessor: "employee_code" },
          { header: "Name", accessor: "full_name" },
        ]}
        data={rows}
      />
    );

    expect(screen.getByText("Anand Sharma")).toBeInTheDocument();
    expect(screen.getByText("Priya Nair")).toBeInTheDocument();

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

  it("loads DashboardPage KPIs and responds to department filter", async () => {
    vi.spyOn(AuthCtx, "useAuth").mockReturnValue({
      user: { full_name: "Anand Sharma", roles: ["company_admin"] },
      hasRole: () => true,
    });

    api.get.mockImplementation((url) => {
      if (url.startsWith("/departments")) {
        return Promise.resolve({ data: { items: [{ id: 1, name: "Engineering" }] } });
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
            monthly_payroll: 55000,
            upcoming_birthdays: [],
            upcoming_anniversaries: [],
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
  });
});
