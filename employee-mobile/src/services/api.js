import axios from "axios";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

// Configure EXPO_PUBLIC_API_URL in .env or defaults for local dev / Android emulator
const DEFAULT_BASE =
  Platform.OS === "android" ? "http://10.0.2.2:5000/api" : "http://localhost:5000/api";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_BASE;

export async function getToken() {
  if (Platform.OS === "web") {
    return window.localStorage.getItem("hrms_mobile_token");
  }
  return await SecureStore.getItemAsync("hrms_mobile_token");
}

export async function saveToken(token) {
  if (Platform.OS === "web") {
    window.localStorage.setItem("hrms_mobile_token", token);
    return;
  }
  await SecureStore.setItemAsync("hrms_mobile_token", token);
}

export async function deleteToken() {
  if (Platform.OS === "web") {
    window.localStorage.removeItem("hrms_mobile_token");
    return;
  }
  await SecureStore.deleteItemAsync("hrms_mobile_token");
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

export function extractError(err, fallback = "Request failed") {
  return err?.response?.data?.error || err?.message || fallback;
}

export default api;
