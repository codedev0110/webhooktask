import axios from "axios";

const baseURL = import.meta.env.VITE_API_BASE_URL ?? "";

export const SESSION_KEY = "ems_session";

export const http = axios.create({
  baseURL,
  timeout: 60_000,
});

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(SESSION_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function apiUrl(path: string): string {
  return `${baseURL}${path.startsWith("/") ? path : `/${path}`}`;
}
