import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

let isRefreshing = false;
let refreshSubscribers = [];

function subscribeTokenRefresh(cb) {
  refreshSubscribers.push(cb);
}

function notifyTokenRefresh(err, newToken) {
  refreshSubscribers.forEach((cb) => cb(err, newToken));
  refreshSubscribers = [];
}

export function clearAuthStorage() {
  localStorage.removeItem("hrms_access_token");
  localStorage.removeItem("hrms_refresh_token");
  localStorage.removeItem("hrms_user");
  localStorage.removeItem("hrms_company");
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("hrms_access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    const reqUrl = String(originalRequest.url || "");

    const isAuthEndpoint =
      reqUrl.includes("/auth/login") ||
      reqUrl.includes("/auth/refresh") ||
      reqUrl.includes("/auth/forgot-password") ||
      reqUrl.includes("/auth/reset-password");

    if (status === 401 && !isAuthEndpoint && !originalRequest._retry) {
      const refreshToken = localStorage.getItem("hrms_refresh_token");
      if (!refreshToken) {
        clearAuthStorage();
        window.dispatchEvent(new Event("hrms:session-expired"));
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          subscribeTokenRefresh((refreshErr, newToken) => {
            if (refreshErr || !newToken) {
              reject(refreshErr || error);
              return;
            }
            originalRequest._retry = true;
            originalRequest.headers = {
              ...(originalRequest.headers || {}),
              Authorization: `Bearer ${newToken}`,
            };
            resolve(api(originalRequest));
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshRes = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          {
            timeout: 30000,
            headers: { Authorization: `Bearer ${refreshToken}` },
          }
        );
        const newAccessToken = refreshRes.data?.access_token;
        if (!newAccessToken) {
          throw new Error("Missing access token in refresh response.");
        }
        localStorage.setItem("hrms_access_token", newAccessToken);
        if (refreshRes.data?.user) {
          localStorage.setItem("hrms_user", JSON.stringify(refreshRes.data.user));
        }
        notifyTokenRefresh(null, newAccessToken);
        originalRequest.headers = {
          ...(originalRequest.headers || {}),
          Authorization: `Bearer ${newAccessToken}`,
        };
        return api(originalRequest);
      } catch (refreshErr) {
        notifyTokenRefresh(refreshErr, null);
        clearAuthStorage();
        window.dispatchEvent(new Event("hrms:session-expired"));
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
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
  if (axios.isCancel?.(err) || err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
    return "";
  }
  if (!err?.response) {
    return `Cannot reach backend (${API_BASE_URL}). Verify the backend server is running and CORS/MySQL are configured.`;
  }
  return err?.message || fallback;
}

export default api;
