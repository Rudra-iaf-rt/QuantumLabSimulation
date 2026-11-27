import {
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Terminal,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LogEntry, LogLevel } from "@/types/domain";
import { useConsoleStore } from "@/store/console";
import { useSettingsStore } from "@/store/settings";
import { useUiStore } from "@/store/ui";
import { cn } from "@/utils/cn";
import { formatClock, formatDuration } from "@/utils/format";
import { Tooltip } from "@/components/ui/Tooltip";

const LEVEL_STYLES: Record<LogLevel, string> = {
  info: "text-muted",
  success: "text-success",
  warning: "text-warning",
  error: "text-danger",
  request: "text-accent",
  validation: "text-info",
};

const LEVEL_LABEL: Record<LogLevel, string> = {
  info: "INFO",
  success: "OK",
  warning: "WARN",
  error: "ERR",
  request: "HTTP",
  validation: "VALID",
};

type ConsoleFilter = "all" | "requests" | "errors" | "validation";

function matchesFilter(entry: LogEntry, filter: ConsoleFilter): boolean {
  if (filter === "all") return true;
  if (filter === "requests") return entry.level === "request";
  if (filter === "errors") return entry.level === "error";
  return entry.level === "validation";
}

function LogRow({ entry }: { entry: LogEntry }) {
  return (
    <div className="group border-b border-line/50 px-3 py-1 hover:bg-raised/40">
      <div className="flex items-start gap-2">
        <span className="w-[4.5rem] shrink-0 font-mono text-3xs leading-4 text-faint">
          {formatClock(entry.at)}
        </span>
        <span
          className={cn(
            "w-11 shrink-0 font-mono text-3xs font-medium leading-4",
            LEVEL_STYLES[entry.level],
          )}
        >
          {LEVEL_LABEL[entry.level]}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 break-words text-2xs leading-4 text-ink/90">
              {entry.message}
            </span>
            <span className="shrink-0 font-mono text-3xs text-faint">
              {entry.status ? `HTTP ${entry.status}` : ""}
              {entry.status && entry.durationMs !== undefined ? " · " : ""}
              {entry.durationMs !== undefined
                ? formatDuration(entry.durationMs)
                : ""}
            </span>
          </div>
          {entry.detail ? (
            <p className="whitespace-pre-wrap break-words font-mono text-3xs leading-4 text-faint">
              {entry.detail}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ConsoleDock() {
  const entries = useConsoleStore((state) => state.entries);
  const clear = useConsoleStore((state) => state.clear);
  const collapsed = useUiStore((state) => state.consoleCollapsed);
  const toggle = useUiStore((state) => state.toggleConsole);
  const size = useUiStore((state) => state.consoleSize);
  const setSize = useUiStore((state) => state.setConsoleSize);
  const autoScroll = useSettingsStore((state) => state.autoScrollConsole);
  const setAutoScroll = useSettingsStore((state) => state.setAutoScrollConsole);
  const [filter, setFilter] = useState<ConsoleFilter>("all");
  const scrollRef = useRef<HTMLDivElement>(null);

  const counts = useMemo(
    () => ({
      all: entries.length,
      requests: entries.filter((entry) => entry.level === "request").length,
      errors: entries.filter((entry) => entry.level === "error").length,
      validation: entries.filter((entry) => entry.level === "validation")
        .length,
    }),
    [entries],
  );

  const visible = useMemo(
    () => entries.filter((entry) => matchesFilter(entry, filter)),
    [entries, filter],
  );

  useEffect(() => {
    if (!autoScroll || collapsed) return;
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [visible.length, autoScroll, collapsed, filter]);

  const heightClass = collapsed
    ? "h-8"
    : size === "sm"
      ? "h-[8.5rem]"
      : size === "lg"
        ? "h-[18rem]"
        : "h-[12rem]";

  const filters: Array<{ id: ConsoleFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "requests", label: "Requests", count: counts.requests },
    { id: "errors", label: "Errors", count: counts.errors },
    { id: "validation", label: "Validation", count: counts.validation },
  ];

  return (
    <section
      aria-label="Execution console"
      className={cn(
        "flex shrink-0 flex-col border-t border-line bg-canvas/95 transition-[height] duration-150",
        heightClass,
      )}
    >
      <header className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Expand console" : "Collapse console"}
            className="inline-flex size-5 items-center justify-center text-faint transition-colors hover:text-ink"
          >
            {collapsed ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </button>
          <Terminal className="size-3.5 text-faint" />
          <span className="text-2xs font-semibold uppercase tracking-[0.1em] text-muted">
            Execution console
          </span>
          {counts.errors > 0 ? (
            <span className="border border-danger/30 bg-danger/10 px-1 font-mono text-3xs text-danger">
              {counts.errors} ERR
            </span>
          ) : null}
        </div>

        <div className="flex min-w-0 items-center gap-1">
          <div
            role="tablist"
            aria-label="Console filters"
            className="hidden items-center gap-0.5 sm:flex"
          >
            {filters.map((item) => (
              <button
                key={item.id}
                role="tab"
                aria-selected={filter === item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={cn(
                  "inline-flex h-6 items-center gap-1 border px-1.5 font-mono text-3xs transition-colors",
                  filter === item.id
                    ? "border-accent/40 bg-accent/10 text-accent"
                    : "border-transparent text-faint hover:bg-raised hover:text-muted",
                )}
              >
                {item.label}
                <span className="opacity-70">{item.count}</span>
              </button>
            ))}
          </div>
          <span className="mx-1 hidden h-4 w-px bg-line sm:block" />
          <Tooltip content={autoScroll ? "Auto-scroll on" : "Auto-scroll off"}>
            <button
              type="button"
              aria-label="Toggle console auto-scroll"
              aria-pressed={autoScroll}
              onClick={() => setAutoScroll(!autoScroll)}
              className={cn(
                "inline-flex size-6 items-center justify-center transition-colors",
                autoScroll
                  ? "text-accent hover:bg-raised"
                  : "text-faint hover:bg-raised hover:text-ink",
              )}
            >
              <ArrowDownToLine className="size-3.5" />
            </button>
          </Tooltip>
          <Tooltip content="Cycle console height">
            <button
              type="button"
              aria-label="Cycle console height"
              onClick={() =>
                setSize(size === "sm" ? "md" : size === "md" ? "lg" : "sm")
              }
              className="inline-flex size-6 items-center justify-center text-faint transition-colors hover:bg-raised hover:text-ink"
            >
              {size === "lg" ? (
                <Minimize2 className="size-3.5" />
              ) : (
                <Maximize2 className="size-3.5" />
              )}
            </button>
          </Tooltip>
          <Tooltip content="Clear console">
            <button
              type="button"
              aria-label="Clear console"
              disabled={entries.length === 0}
              onClick={clear}
              className="inline-flex size-6 items-center justify-center text-faint transition-colors hover:bg-raised hover:text-danger disabled:opacity-30"
            >
              <Trash2 className="size-3.5" />
            </button>
          </Tooltip>
        </div>
      </header>

      {!collapsed ? (
        <div
          ref={scrollRef}
          className="scroll-area min-h-0 flex-1 overflow-y-auto"
          aria-live="polite"
        >
          {visible.length === 0 ? (
            <div className="flex h-full min-h-16 items-center justify-center px-4 text-center font-mono text-2xs text-faint">
              {entries.length === 0
                ? "Transport, validation and simulation messages appear here."
                : "No entries match this filter."}
            </div>
          ) : (
            visible.map((entry) => <LogRow key={entry.id} entry={entry} />)
          )}
        </div>
      ) : null}
    </section>
  );
}
