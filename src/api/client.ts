import axios, { AxiosError } from "axios";

export const TOKEN_KEY = "ocean_harness_token";
export const UNAUTHORIZED_EVENT = "ocean-harness-unauthorized";
export const FORBIDDEN_EVENT = "ocean-harness-forbidden";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || "/api",
  timeout: 60000,
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const url = error.config?.url || "";
    if (error.response?.status === 401 && !url.includes("/auth/login")) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    if (error.response?.status === 403 && !url.includes("/auth/login")) {
      window.dispatchEvent(new Event(FORBIDDEN_EVENT));
    }
    return Promise.reject(error);
  },
);

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) return detail.map((item) => item?.msg || "").join("；");
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return String(error);
}

export default client;
