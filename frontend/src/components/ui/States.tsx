import { CircleAlert, Inbox, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { Button } from "./Button";

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center",
        compact ? "px-4 py-6" : "px-6 py-12",
        className,
      )}
    >
      <span className="flex size-8 items-center justify-center border border-line bg-raised text-faint">
        {icon ?? <Inbox className="size-4" />}
      </span>
      <div>
        <p className="text-xs font-medium text-ink">{title}</p>
        {description ? (
          <p className="mx-auto mt-1 max-w-sm text-2xs leading-4 text-faint">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  details?: string[];
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
  compact?: boolean;
}

export function ErrorState({
  title = "Request failed",
  message,
  details = [],
  onRetry,
  retryLabel = "Retry",
  className,
  compact = false,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-2 text-center",
        compact ? "px-4 py-5" : "px-6 py-10",
        className,
      )}
    >
      <span className="flex size-8 items-center justify-center border border-danger/40 bg-danger/10 text-danger">
        <CircleAlert className="size-4" />
      </span>
      <div>
        <p className="text-xs font-medium text-ink">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-2xs leading-4 text-muted">
          {message}
        </p>
        {details.length > 0 ? (
          <ul className="mx-auto mt-2 max-w-md space-y-0.5 text-left font-mono text-3xs leading-4 text-danger/90">
            {details.slice(0, 5).map((detail, index) => (
              <li key={index} className="break-words">
                · {detail}
              </li>
            ))}
            {details.length > 5 ? (
              <li>· {details.length - 5} more issue(s)</li>
            ) : null}
          </ul>
        ) : null}
      </div>
      {onRetry ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={onRetry}
          icon={<RefreshCw className="size-3" />}
        >
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function LoadingState({
  label = "Loading…",
  rows = 3,
  className,
}: {
  label?: string;
  rows?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("space-y-2 p-3", className)}
    >
      <div className="flex items-center gap-2 text-2xs text-faint">
        <span className="size-1.5 animate-status-pulse bg-accent" />
        {label}
      </div>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="h-5 animate-pulse border border-line/60 bg-raised/50"
          style={{ width: `${100 - index * 12}%` }}
        />
      ))}
    </div>
  );
}
