import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";

export function Panel({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <section className={cn("panel flex min-h-0 flex-col", className)} {...props}>
      {children}
    </section>
  );
}

export interface PanelHeaderProps {
  title: ReactNode;
  eyebrow?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PanelHeader({
  title,
  eyebrow,
  subtitle,
  icon,
  actions,
  className,
}: PanelHeaderProps) {
  return (
    <header className={cn("panel-header shrink-0", className)}>
      <div className="flex min-w-0 items-center gap-2">
        {icon ? <span className="text-faint">{icon}</span> : null}
        <div className="min-w-0">
          {eyebrow ? <div className="eyebrow leading-none">{eyebrow}</div> : null}
          <h2 className="truncate text-xs font-semibold tracking-tight text-ink">
            {title}
          </h2>
          {subtitle ? (
            <p className="truncate text-2xs text-faint">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
      ) : null}
    </header>
  );
}

export function PanelBody({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("min-h-0 flex-1", className)} {...props}>
      {children}
    </div>
  );
}

export function PanelFooter({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <footer
      className={cn(
        "flex shrink-0 items-center justify-between gap-2 border-t border-line bg-raised/30 px-3 py-1.5",
        className,
      )}
      {...props}
    >
      {children}
    </footer>
  );
}
