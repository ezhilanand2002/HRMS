import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("hrms_access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes("/auth/login")) {
      localStorage.removeItem("hrms_access_token");
      localStorage.removeItem("hrms_user");
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  if (err?.response?.data?.error) {
    const details = err.response.data.details;
    if (details && typeof details === "object") {
      const firstKey = Object.keys(details)[0];
      const msg = Array.isArray(details[firstKey]) ? details[firstKey][0] : details[firstKey];
      return `${err.response.data.error} ${msg}`;
    }
    return err.response.data.error;
  }
  if (!err?.response) {
    return `Cannot reach backend (${API_BASE_URL}). Verify the backend server is running and CORS/MySQL are configured.`;
  }
  return err?.message || fallback;
}

export default api;
