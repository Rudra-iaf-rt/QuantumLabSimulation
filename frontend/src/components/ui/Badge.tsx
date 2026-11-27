import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

const TONES: Record<Tone, string> = {
  neutral: "border-line-strong bg-raised text-muted",
  accent: "border-accent/30 bg-accent/10 text-accent",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  danger: "border-danger/30 bg-danger/10 text-danger",
  info: "border-info/30 bg-info/10 text-info",
};

export interface BadgeProps {
  tone?: Tone;
  children: ReactNode;
  className?: string;
  mono?: boolean;
}

export function Badge({
  tone = "neutral",
  children,
  className,
  mono = false,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 border px-1.5 text-3xs font-medium uppercase tracking-[0.08em]",
        mono && "font-mono",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
