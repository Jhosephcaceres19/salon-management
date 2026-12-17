import axios from "axios";
import type { InternalAxiosRequestConfig } from "axios";

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "/api/v1",
  timeout: 10_000,
});
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("salon_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
let refreshing: Promise<string | null> | null = null;
api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || error.response?.status !== 401)
      return Promise.reject(error);
    const original = error.config as RetriableConfig | undefined;
    const refreshToken = localStorage.getItem("salon_refresh");
    if (
      !original ||
      original._retried ||
      !refreshToken ||
      original.url?.includes("/auth/")
    ) {
      localStorage.removeItem("salon_token");
      if (original?.url?.includes("/auth/refresh"))
        localStorage.removeItem("salon_refresh");
      return Promise.reject(error);
    }
    original._retried = true;
    refreshing ??= axios
      .post(
        `${api.defaults.baseURL}/auth/refresh`,
        { refreshToken },
        { timeout: 10_000 },
      )
      .then((response) => {
        const data = response.data.data as {
          accessToken: string;
          refreshToken: string;
        };
        localStorage.setItem("salon_token", data.accessToken);
        localStorage.setItem("salon_refresh", data.refreshToken);
        return data.accessToken;
      })
      .catch(() => {
        localStorage.removeItem("salon_token");
        localStorage.removeItem("salon_refresh");
        return null;
      })
      .finally(() => {
        refreshing = null;
      });
    const accessToken = await refreshing;
    if (!accessToken) return Promise.reject(error);
    original.headers.Authorization = `Bearer ${accessToken}`;
    return api(original);
  },
);
export type ApiResponse<T> = { success: true; data: T };
