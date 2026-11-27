import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import type { Tone } from "./Badge";

const VALUE_TONES: Record<Tone, string> = {
  neutral: "text-ink",
  accent: "text-accent",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
};

export interface StatProps {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  className?: string;
  mono?: boolean;
}

export function Stat({
  label,
  value,
  unit,
  hint,
  icon,
  tone = "neutral",
  className,
  mono = true,
}: StatProps) {
  return (
    <div className={cn("min-w-0 px-3 py-2.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow truncate">{label}</span>
        {icon ? <span className="text-faint">{icon}</span> : null}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span
          className={cn(
            "truncate text-lg font-semibold leading-6 tracking-tight",
            mono && "font-mono tabular-nums",
            VALUE_TONES[tone],
          )}
        >
          {value}
        </span>
        {unit ? (
          <span className="font-mono text-2xs text-faint">{unit}</span>
        ) : null}
      </div>
      {hint ? (
        <p className="mt-0.5 truncate text-2xs text-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export function StatGrid({
  children,
  className,
  columns = 4,
}: {
  children: ReactNode;
  className?: string;
  columns?: 2 | 3 | 4 | 5;
}) {
  const cols = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 xl:grid-cols-4",
    5: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
  }[columns];
  return (
    <div
      className={cn(
        "grid grid-cols-1 divide-y divide-line border border-line bg-surface sm:divide-x sm:divide-y-0",
        cols,
        className,
      )}
    >
      {children}
    </div>
  );
}
