import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api"
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("cb_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function resolveUploadUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const base = api.defaults.baseURL || "/api";
  if (/^https?:\/\//i.test(base)) {
    try { return new URL(path, new URL(base).origin).toString(); } catch { return path; }
  }
  return path;
}

export default api;
