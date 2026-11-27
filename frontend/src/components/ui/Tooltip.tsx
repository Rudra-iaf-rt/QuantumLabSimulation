import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom";
  className?: string;
}

/** Lightweight CSS tooltip for compact instrument controls. */
export function Tooltip({
  content,
  children,
  side = "top",
  className,
}: TooltipProps) {
  return (
    <span className={cn("group relative inline-flex", className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute left-1/2 z-[70] w-max max-w-64 -translate-x-1/2 border border-line-strong bg-overlay px-2 py-1 text-2xs leading-4 text-ink opacity-0 shadow-float transition-opacity delay-150 duration-100 group-hover:opacity-100 group-focus-within:opacity-100",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
        )}
      >
        {content}
      </span>
    </span>
  );
}
