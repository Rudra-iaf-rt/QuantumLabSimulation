import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import type { ToastMessage } from "@/types/domain";
import { useToastStore } from "@/store/toasts";
import { cn } from "@/utils/cn";

const ICONS = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  error: CircleAlert,
};

const STYLES = {
  info: "border-info/40 bg-info/10 text-info",
  success: "border-success/40 bg-success/10 text-success",
  warning: "border-warning/40 bg-warning/10 text-warning",
  error: "border-danger/40 bg-danger/10 text-danger",
};

function Toast({ toast }: { toast: ToastMessage }) {
  const dismiss = useToastStore((state) => state.dismiss);
  const Icon = ICONS[toast.level];
  return (
    <div
      role={toast.level === "error" ? "alert" : "status"}
      className={cn(
        "pointer-events-auto flex items-start gap-2 border bg-surface px-3 py-2 shadow-float animate-toast-in",
        STYLES[toast.level],
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-ink">{toast.title}</p>
        {toast.message ? (
          <p className="mt-0.5 break-words text-2xs leading-4 text-muted">
            {toast.message}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => dismiss(toast.id)}
        className="mt-0.5 text-faint transition-colors hover:text-ink"
      >
        <X className="size-3" />
      </button>
    </div>
  );
}

export function ToastHost() {
  const toasts = useToastStore((state) => state.toasts);
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-3 top-14 z-[75] flex w-[19rem] flex-col gap-2"
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
