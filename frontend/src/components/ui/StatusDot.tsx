import { cn } from "@/utils/cn";
import type { Tone } from "./Badge";

const DOT_TONES: Record<Tone, string> = {
  neutral: "bg-faint",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
};

export interface StatusDotProps {
  tone?: Tone;
  pulse?: boolean;
  className?: string;
  label?: string;
}

export function StatusDot({
  tone = "neutral",
  pulse = false,
  className,
  label,
}: StatusDotProps) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      className={cn(
        "status-dot shrink-0",
        DOT_TONES[tone],
        pulse && "animate-status-pulse",
        className,
      )}
    />
  );
}
