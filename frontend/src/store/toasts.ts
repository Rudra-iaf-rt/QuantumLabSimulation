import { create } from "zustand";
import type { ToastMessage } from "@/types/domain";
import { createId } from "@/utils/id";

const AUTO_DISMISS_MS = 5200;
const MAX_TOASTS = 4;

interface ToastState {
  toasts: ToastMessage[];
  push: (toast: Omit<ToastMessage, "id">) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  push: (toast) => {
    const id = createId("toast");
    set((state) => ({
      toasts: [...state.toasts, { ...toast, id }].slice(-MAX_TOASTS),
    }));
    window.setTimeout(() => {
      get().dismiss(id);
    }, AUTO_DISMISS_MS);
    return id;
  },
  dismiss: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  clear: () => set({ toasts: [] }),
}));

/** Non-hook helper for API and store workflows. */
export function toast(input: Omit<ToastMessage, "id">): void {
  useToastStore.getState().push(input);
}
