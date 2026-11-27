import { create } from "zustand";
import { persist } from "zustand/middleware";

export type InspectorSelection =
  | { kind: "none" }
  | { kind: "qubit"; qubit: number }
  | { kind: "operation"; operationId: string };

export type ConsoleSize = "sm" | "md" | "lg";

interface UiState {
  inspector: InspectorSelection;
  setInspector: (selection: InspectorSelection) => void;
  clearInspector: () => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  inspectorOpen: boolean;
  toggleInspector: () => void;
  setInspectorOpen: (open: boolean) => void;
  consoleCollapsed: boolean;
  toggleConsole: () => void;
  consoleSize: ConsoleSize;
  setConsoleSize: (size: ConsoleSize) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      inspector: { kind: "none" },
      setInspector: (inspector) => set({ inspector, inspectorOpen: true }),
      clearInspector: () => set({ inspector: { kind: "none" } }),
      sidebarCollapsed: false,
      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      mobileNavOpen: false,
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      inspectorOpen:
        typeof window === "undefined"
          ? true
          : window.matchMedia("(min-width: 1280px)").matches,
      toggleInspector: () =>
        set((state) => ({ inspectorOpen: !state.inspectorOpen })),
      setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
      consoleCollapsed: false,
      toggleConsole: () =>
        set((state) => ({ consoleCollapsed: !state.consoleCollapsed })),
      consoleSize: "md",
      setConsoleSize: (consoleSize) => set({ consoleSize }),
    }),
    {
      name: "qls.ui.v1",
      version: 1,
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        consoleCollapsed: state.consoleCollapsed,
        consoleSize: state.consoleSize,
      }),
    },
  ),
);
