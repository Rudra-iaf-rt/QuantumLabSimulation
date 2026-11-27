import {
  BarChart3,
  BookOpen,
  Braces,
  ChevronsLeft,
  ChevronsRight,
  CircuitBoard,
  FlaskConical,
  LayoutDashboard,
  Settings,
  X,
} from "lucide-react";
import { useEffect } from "react";
import { NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { useConnection } from "@/hooks/useBackend";
import { useUiStore } from "@/store/ui";
import { cn } from "@/utils/cn";
import { formatInteger } from "@/utils/format";
import { StatusDot } from "@/components/ui/StatusDot";
import { Tooltip } from "@/components/ui/Tooltip";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/circuit", label: "Circuit Workspace", icon: CircuitBoard },
  { to: "/editor", label: "Code Editor", icon: Braces },
  { to: "/results", label: "Simulation Results", icon: BarChart3 },
  { to: "/algorithms", label: "Algorithms", icon: FlaskConical },
  { to: "/docs", label: "Documentation", icon: BookOpen },
  { to: "/settings", label: "Settings", icon: Settings },
];

function SidebarContent({
  collapsed,
  mobile = false,
}: {
  collapsed: boolean;
  mobile?: boolean;
}) {
  const connection = useConnection();
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const health = connection.health;

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      {mobile ? (
        <div className="flex h-12 items-center justify-between border-b border-line px-3">
          <span className="font-mono text-3xs uppercase tracking-[0.16em] text-faint">
            Navigation
          </span>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
            className="inline-flex size-7 items-center justify-center text-muted hover:bg-raised hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <nav
        aria-label="Primary"
        className={cn(
          "scroll-area min-h-0 flex-1 space-y-0.5 py-2",
          collapsed ? "px-1.5" : "px-2",
        )}
      >
        {!collapsed ? (
          <div className="eyebrow px-1.5 pb-1.5">Workstation</div>
        ) : null}
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const link = (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => {
                if (mobile) setMobileNavOpen(false);
              }}
              className={({ isActive }) =>
                cn(
                  "group flex h-8 items-center gap-2 border-l-2 border-transparent pr-2 text-xs transition-colors",
                  collapsed ? "justify-center px-0" : "pl-2",
                  isActive
                    ? "border-accent bg-accent/[0.07] text-ink"
                    : "text-muted hover:bg-raised/70 hover:text-ink",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      "size-3.5 shrink-0",
                      isActive
                        ? "text-accent"
                        : "text-faint group-hover:text-muted",
                    )}
                  />
                  {!collapsed ? (
                    <span className="truncate">{item.label}</span>
                  ) : null}
                </>
              )}
            </NavLink>
          );
          return collapsed ? (
            <Tooltip key={item.to} content={item.label} side="bottom">
              {link}
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>

      <div
        className={cn(
          "shrink-0 border-t border-line px-2 py-2",
          collapsed && "px-1.5",
        )}
      >
        {collapsed ? (
          <Tooltip content={`Backend ${connection.status}`} side="top">
            <div className="flex justify-center py-1">
              <StatusDot
                tone={
                  connection.status === "online"
                    ? "success"
                    : connection.status === "offline"
                      ? "danger"
                      : "warning"
                }
                pulse={connection.status === "checking"}
                label={`Backend ${connection.status}`}
              />
            </div>
          </Tooltip>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono text-3xs uppercase tracking-[0.08em] text-faint">
                <StatusDot
                  tone={
                    connection.status === "online"
                      ? "success"
                      : connection.status === "offline"
                        ? "danger"
                        : "warning"
                  }
                  pulse={connection.status === "checking"}
                />
                Backend
              </span>
              <span className="font-mono text-3xs text-muted">
                {health ? `v${health.version}` : connection.status}
              </span>
            </div>
            <div className="font-mono text-3xs text-faint">
              {health
                ? `${health.max_qubits} qubits · ${formatInteger(
                    health.max_operations,
                  )} ops · ${formatInteger(health.max_shots)} shots`
                : "Capabilities unavailable"}
            </div>
          </div>
        )}
      </div>

      {!mobile ? (
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-8 shrink-0 items-center justify-center gap-1.5 border-t border-line text-faint transition-colors hover:bg-raised hover:text-ink"
        >
          {collapsed ? (
            <ChevronsRight className="size-3.5" />
          ) : (
            <>
              <ChevronsLeft className="size-3.5" />
              <span className="font-mono text-3xs uppercase tracking-[0.1em]">
                Collapse
              </span>
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}

export function Sidebar() {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const mobileOpen = useUiStore((state) => state.mobileNavOpen);
  const setMobileOpen = useUiStore((state) => state.setMobileNavOpen);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, setMobileOpen]);

  return (
    <>
      <aside
        className={cn(
          "hidden shrink-0 border-r border-line transition-[width] duration-150 lg:block",
          collapsed ? "w-12" : "w-[13.5rem]",
        )}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[60] flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="absolute inset-0 bg-black/65 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-64 border-r border-line-strong shadow-float animate-fade-in">
            <SidebarContent collapsed={false} mobile />
          </div>
        </div>
      ) : null}
    </>
  );
}
