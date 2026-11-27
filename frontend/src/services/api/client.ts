import axios from "axios";
import { logEntry } from "@/store/console";
import { getApiBaseUrl } from "@/store/settings";

declare module "axios" {
  interface AxiosRequestConfig {
    /** Suppress transport-level console logging (used by background polls). */
    silent?: boolean;
    /** Human-readable action label for console rows. */
    requestLabel?: string;
  }
}

interface RequestMeta {
  startedAt: number;
  method: string;
  path: string;
  silent: boolean;
  label: string;
}

const requestMeta = new WeakMap<object, RequestMeta>();

function pathOf(url: string | undefined, baseURL: string | undefined): string {
  if (!url) return "/";
  try {
    const parsed = new URL(url, baseURL ?? "http://localhost");
    return parsed.pathname + parsed.search;
  } catch {
    return url;
  }
}

export const apiClient = axios.create({
  timeout: 45_000,
  headers: { Accept: "application/json" },
});

apiClient.interceptors.request.use((config) => {
  if (!config.baseURL) config.baseURL = getApiBaseUrl();
  const method = (config.method ?? "get").toUpperCase();
  requestMeta.set(config, {
    startedAt: performance.now(),
    method,
    path: pathOf(config.url, config.baseURL),
    silent: config.silent ?? false,
    label: config.requestLabel ?? "API request",
  });
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    const meta = requestMeta.get(response.config);
    if (meta && !meta.silent) {
      logEntry({
        level: "request",
        message: `${meta.label} · ${meta.method} ${meta.path}`,
        method: meta.method,
        url: meta.path,
        status: response.status,
        durationMs: performance.now() - meta.startedAt,
      });
    }
    return response;
  },
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const meta = requestMeta.get(error.config ?? {});
      const status = error.response?.status;
      if (meta && !meta.silent) {
        logEntry({
          level: "error",
          message: `${meta.label} failed · ${meta.method} ${meta.path}${
            status ? ` · HTTP ${status}` : " · no response"
          }`,
          method: meta.method,
          url: meta.path,
          status,
          durationMs: performance.now() - meta.startedAt,
          detail: error.message,
        });
      }
    }
    return Promise.reject(error);
  },
);
