import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Density = "comfortable" | "compact";

const ENV_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ||
  "http://127.0.0.1:8000";

/** Remove trailing slashes so endpoint paths join predictably. */
export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.replace(/\/+$/, "");
}

/** True when the value is an absolute http(s) URL. */
export function isValidBaseUrl(raw: string): boolean {
  const value = normalizeBaseUrl(raw);
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const DEFAULT_API_BASE_URL = normalizeBaseUrl(ENV_BASE_URL);
export const DEFAULT_RESULTS_PAGE_SIZE = 32;

interface SettingsState {
  apiBaseUrl: string;
  density: Density;
  reduceMotion: boolean;
  autoScrollConsole: boolean;
  resultsPageSize: number;
  setApiBaseUrl: (url: string) => void;
  setDensity: (density: Density) => void;
  setReduceMotion: (value: boolean) => void;
  setAutoScrollConsole: (value: boolean) => void;
  setResultsPageSize: (value: number) => void;
  resetSettings: () => void;
}

const DEFAULTS = {
  apiBaseUrl: DEFAULT_API_BASE_URL,
  density: "comfortable" as Density,
  reduceMotion: false,
  autoScrollConsole: true,
  resultsPageSize: DEFAULT_RESULTS_PAGE_SIZE,
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      setApiBaseUrl: (url) =>
        set({ apiBaseUrl: normalizeBaseUrl(url) || DEFAULT_API_BASE_URL }),
      setDensity: (density) => set({ density }),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      setAutoScrollConsole: (autoScrollConsole) => set({ autoScrollConsole }),
      setResultsPageSize: (value) =>
        set({ resultsPageSize: Math.min(256, Math.max(8, Math.round(value))) }),
      resetSettings: () => set({ ...DEFAULTS }),
    }),
    {
      name: "qls.settings.v1",
      version: 1,
      partialize: (state) => ({
        apiBaseUrl: state.apiBaseUrl,
        density: state.density,
        reduceMotion: state.reduceMotion,
        autoScrollConsole: state.autoScrollConsole,
        resultsPageSize: state.resultsPageSize,
      }),
    },
  ),
);

/** Read the current base URL outside React (used by the Axios interceptor). */
export function getApiBaseUrl(): string {
  return useSettingsStore.getState().apiBaseUrl;
}
