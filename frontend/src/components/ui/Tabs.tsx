import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

export interface TabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  count?: number;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
  ariaLabel?: string;
}

export function Tabs({
  items,
  value,
  onChange,
  className,
  ariaLabel = "Tabs",
}: TabsProps) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex shrink-0 items-stretch gap-0 overflow-x-auto border-b border-line",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={active}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            className={cn(
              "-mb-px inline-flex h-9 shrink-0 items-center gap-1.5 border-b px-3 text-xs font-medium transition-colors",
              active
                ? "border-accent text-ink"
                : "border-transparent text-muted hover:border-line-strong hover:text-ink",
              item.disabled && "cursor-not-allowed opacity-40",
            )}
          >
            {item.icon ? <span className="text-faint">{item.icon}</span> : null}
            {item.label}
            {item.count !== undefined ? (
              <span
                className={cn(
                  "ml-0.5 inline-flex h-4 min-w-4 items-center justify-center border px-1 font-mono text-3xs",
                  active
                    ? "border-accent/30 bg-accent/10 text-accent"
                    : "border-line bg-raised text-faint",
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
