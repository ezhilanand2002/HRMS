import React, { createContext, useContext, useEffect, useState } from "react";
import api, {
  deleteToken,
  getRefreshToken,
  getToken,
  saveTokens,
  setSessionExpiredHandler,
} from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [employee, setEmployee] = useState(null);
  const [company, setCompany] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  const clearLocalSession = async () => {
    await deleteToken();
    setUser(null);
    setEmployee(null);
    setCompany(null);
  };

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
      await clearLocalSession();
    } finally {
      setBootstrapping(false);
    }
  };

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      setEmployee(null);
      setCompany(null);
    });
    loadSession();
    return () => setSessionExpiredHandler(null);
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email: email.trim(), password });
    await saveTokens(data.access_token, data.refresh_token);
    if (data.user) {
      setUser(data.user);
      setEmployee(data.employee || null);
      setCompany(data.company || null);
      return data;
    }
    const me = await api.get("/auth/me");
    setUser(me.data.user);
    setEmployee(me.data.employee);
    setCompany(me.data.company);
    return me.data;
  };

  const logout = async () => {
    try {
      const refreshToken = await getRefreshToken();
      await api.post("/auth/logout", { refresh_token: refreshToken });
    } catch {
      // ignore network failure on logout
    } finally {
      await clearLocalSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        employee,
        company,
        setEmployee,
        bootstrapping,
        login,
        logout,
        refreshSession: loadSession,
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
