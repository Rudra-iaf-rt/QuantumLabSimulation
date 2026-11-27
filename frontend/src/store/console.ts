import { create } from "zustand";
import type { LogLevel } from "@/types/domain";
import { createId } from "@/utils/id";

export const MAX_LOG_ENTRIES = 250;

export interface LogInput {
  level: LogLevel;
  message: string;
  detail?: string;
  method?: string;
  url?: string;
  status?: number;
  durationMs?: number;
}

interface ConsoleState {
  entries: import("@/types/domain").LogEntry[];
  append: (input: LogInput) => void;
  clear: () => void;
}

export const useConsoleStore = create<ConsoleState>()((set) => ({
  entries: [],
  append: (input) =>
    set((state) => {
      const entry = {
        id: createId("log"),
        at: new Date().toISOString(),
        ...input,
      };
      const entries = [...state.entries, entry];
      return {
        entries:
          entries.length > MAX_LOG_ENTRIES
            ? entries.slice(entries.length - MAX_LOG_ENTRIES)
            : entries,
      };
    }),
  clear: () => set({ entries: [] }),
}));

/** Non-hook helper for the transport layer and non-React workflows. */
export function logEntry(input: LogInput): void {
  useConsoleStore.getState().append(input);
}
