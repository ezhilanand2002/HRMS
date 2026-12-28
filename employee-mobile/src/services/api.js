import axios from "axios";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

// Configure EXPO_PUBLIC_API_URL in .env or defaults for local dev / Android emulator
const DEFAULT_BASE =
  Platform.OS === "android" ? "http://10.0.2.2:5000/api" : "http://localhost:5000/api";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_BASE;

const ACCESS_KEY = "hrms_mobile_token";
const REFRESH_KEY = "hrms_mobile_refresh_token";

async function readKey(key) {
  if (Platform.OS === "web") {
    return window.localStorage.getItem(key);
  }
  return await SecureStore.getItemAsync(key);
}

async function writeKey(key, val) {
  if (Platform.OS === "web") {
    window.localStorage.setItem(key, val);
    return;
  }
  await SecureStore.setItemAsync(key, val);
}

async function removeKey(key) {
  if (Platform.OS === "web") {
    window.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const getToken = () => readKey(ACCESS_KEY);
export const saveToken = (token) => writeKey(ACCESS_KEY, token);
export const getRefreshToken = () => readKey(REFRESH_KEY);
export const saveRefreshToken = (token) => writeKey(REFRESH_KEY, token);

export async function saveTokens(accessToken, refreshToken) {
  if (accessToken) await saveToken(accessToken);
  if (refreshToken) await saveRefreshToken(refreshToken);
}

export async function deleteToken() {
  await removeKey(ACCESS_KEY);
  await removeKey(REFRESH_KEY);
}

let sessionExpiredHandler = null;
export function setSessionExpiredHandler(fn) {
  sessionExpiredHandler = fn;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let pendingQueue = [];

function flushQueue(err, newToken = null) {
  pendingQueue.forEach((p) => {
    if (err) p.reject(err);
    else p.resolve(newToken);
  });
  pendingQueue = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config;
    const status = error?.response?.status;
    const url = original?.url || "";

    if (
      status !== 401 ||
      !original ||
      original._retry ||
      url.includes("/auth/login") ||
      url.includes("/auth/refresh") ||
      url.includes("/auth/logout")
    ) {
      return Promise.reject(error);
    }

    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      await deleteToken();
      if (sessionExpiredHandler) sessionExpiredHandler();
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        pendingQueue.push({ resolve, reject });
      }).then((newToken) => {
        original._retry = true;
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      });
    }

    original._retry = true;
    isRefreshing = true;

    try {
      const { data } = await axios.post(
        `${API_BASE_URL}/auth/refresh`,
        {},
        {
          headers: { Authorization: `Bearer ${refreshToken}` },
          timeout: 15000,
        }
      );
      const newAccess = data.access_token;
      await saveToken(newAccess);
      flushQueue(null, newAccess);
      original.headers.Authorization = `Bearer ${newAccess}`;
      return api(original);
    } catch (refreshErr) {
      flushQueue(refreshErr, null);
      await deleteToken();
      if (sessionExpiredHandler) sessionExpiredHandler();
      return Promise.reject(refreshErr);
    } finally {
      isRefreshing = false;
    }
  }
);

export function extractError(err, fallback = "Request failed") {
  return err?.response?.data?.error || err?.message || fallback;
}

export default api;
