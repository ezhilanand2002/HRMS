import React, { createContext, useContext, useEffect, useState } from "react";
import api, { deleteToken, getToken, saveToken } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [employee, setEmployee] = useState(null);
  const [company, setCompany] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  const loadSession = async () => {
    try {
      const token = await getToken();
      if (!token) {
        setBootstrapping(false);
        return;
      }
      const { data } = await api.get("/auth/me");
      setUser(data.user);
      setEmployee(data.employee);
      setCompany(data.company);
    } catch {
      await deleteToken();
      setUser(null);
      setEmployee(null);
      setCompany(null);
    } finally {
      setBootstrapping(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    await saveToken(data.access_token);
    const me = await api.get("/auth/me");
    setUser(me.data.user);
    setEmployee(me.data.employee);
    setCompany(me.data.company);
    return me.data;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // ignore
    } finally {
      await deleteToken();
      setUser(null);
      setEmployee(null);
      setCompany(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, employee, company, bootstrapping, login, logout, refreshSession: loadSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
