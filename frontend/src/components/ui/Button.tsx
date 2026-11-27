import { Loader2 } from "lucide-react";
import { forwardRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "outline";
export type ButtonSize = "xs" | "sm" | "md" | "icon" | "icon-sm";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border border-accent/70 bg-accent text-canvas hover:bg-accent/90 active:bg-accent/80 shadow-[0_0_16px_-6px_rgb(var(--c-accent)/0.7)]",
  secondary:
    "border border-line-strong bg-raised text-ink hover:border-accent/40 hover:bg-overlay active:bg-raised",
  ghost:
    "border border-transparent bg-transparent text-muted hover:bg-raised hover:text-ink",
  danger:
    "border border-danger/40 bg-danger/10 text-danger hover:border-danger/70 hover:bg-danger/20",
  outline:
    "border border-line bg-transparent text-muted hover:border-line-strong hover:text-ink",
};

const SIZES: Record<ButtonSize, string> = {
  xs: "h-6 gap-1 px-1.5 text-2xs",
  sm: "h-7 gap-1.5 px-2.5 text-xs",
  md: "h-8 gap-2 px-3 text-xs",
  icon: "size-8 justify-center",
  "icon-sm": "size-7 justify-center",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant = "secondary",
      size = "sm",
      loading = false,
      icon,
      iconRight,
      children,
      disabled,
      type = "button",
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "inline-flex select-none items-center whitespace-nowrap font-medium transition-colors duration-100",
          "disabled:cursor-not-allowed disabled:opacity-45",
          VARIANTS[variant],
          SIZES[size],
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
        ) : (
          icon
        )}
        {children}
        {iconRight}
      </button>
    );
  },
);
