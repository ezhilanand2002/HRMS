import React, { createContext, useContext, useEffect, useState } from "react";
import api, { clearAuthStorage } from "../services/api";

const AuthContext = createContext(null);

export function getLandingRouteForUser(user) {
  if (!user) return "/login";
  const roles = user.roles || [];
  if (roles.includes("company_admin") || roles.includes("hr_manager") || roles.includes("manager")) {
    return "/dashboard";
  }
  if (roles.includes("payroll_finance")) {
    return "/payroll";
  }
  return "/dashboard";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem("hrms_user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [company, setCompany] = useState(() => {
    try {
      const raw = localStorage.getItem("hrms_company");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("hrms_access_token")));
  const [theme, setTheme] = useState(() => localStorage.getItem("hrms_theme") || "light");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-bs-theme", theme);
    localStorage.setItem("hrms_theme", theme);
  }, [theme]);

  useEffect(() => {
    const onExpired = () => {
      clearAuthStorage();
      setUser(null);
      setCompany(null);
    };
    window.addEventListener("hrms:session-expired", onExpired);
    return () => window.removeEventListener("hrms:session-expired", onExpired);
  }, []);

  const toggleTheme = () => setTheme((prev) => (prev === "light" ? "dark" : "light"));

  const refreshProfile = async () => {
    const token = localStorage.getItem("hrms_access_token");
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data.user);
      setCompany(data.company);
      localStorage.setItem("hrms_user", JSON.stringify(data.user));
      localStorage.setItem("hrms_company", JSON.stringify(data.company));
    } catch {
      clearAuthStorage();
      setUser(null);
      setCompany(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProfile();
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email: String(email || "").trim(), password });
    localStorage.setItem("hrms_access_token", data.access_token);
    if (data.refresh_token) {
      localStorage.setItem("hrms_refresh_token", data.refresh_token);
    }
    localStorage.setItem("hrms_user", JSON.stringify(data.user));
    localStorage.setItem("hrms_company", JSON.stringify(data.company));
    setUser(data.user);
    setCompany(data.company);
    return data;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem("hrms_refresh_token");
    try {
      await api.post("/auth/logout", { refresh_token: refreshToken });
    } catch {
      // ignore network error on logout
    } finally {
      clearAuthStorage();
      setUser(null);
      setCompany(null);
    }
  };

  const hasRole = (...roles) => {
    if (!user?.roles) return false;
    return roles.some((r) => user.roles.includes(r));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        company,
        setCompany,
        loading,
        theme,
        toggleTheme,
        login,
        logout,
        refreshProfile,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
