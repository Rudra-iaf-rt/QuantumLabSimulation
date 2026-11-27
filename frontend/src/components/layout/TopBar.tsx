import {
  Activity,
  Atom,
  BookOpen,
  ChevronDown,
  CircleUserRound,
  ExternalLink,
  FolderKanban,
  Menu,
  PanelRight,
  Plus,
  RefreshCw,
  Server,
  WifiOff,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ConnectionState } from "@/hooks/useBackend";
import { useConnection } from "@/hooks/useBackend";
import { useCircuitStore } from "@/store/circuit";
import { useSettingsStore } from "@/store/settings";
import { useUiStore } from "@/store/ui";
import { cn } from "@/utils/cn";
import { formatDuration, formatTimestamp } from "@/utils/format";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { StatusDot } from "@/components/ui/StatusDot";
import { Tooltip } from "@/components/ui/Tooltip";

const STATUS_LABEL: Record<ConnectionState["status"], string> = {
  online: "LINK ONLINE",
  offline: "LINK OFFLINE",
  checking: "LINK CHECKING",
};

const STATUS_TONE: Record<
  ConnectionState["status"],
  "success" | "danger" | "warning"
> = {
  online: "success",
  offline: "danger",
  checking: "warning",
};

function hostOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

function ConnectionDialog({
  open,
  onClose,
  connection,
}: {
  open: boolean;
  onClose: () => void;
  connection: ConnectionState;
}) {
  const baseUrl = useSettingsStore((state) => state.apiBaseUrl);
  const health = connection.health;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Backend link"
      eyebrow="FastAPI connection"
      icon={<Server className="size-4" />}
      description="Live values reported by the simulator service. No cached or simulated status is shown."
      size="md"
      footer={
        <>
          <a
            href={`${baseUrl}/docs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-7 items-center gap-1.5 border border-line px-2.5 text-xs text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            Open API docs <ExternalLink className="size-3" />
          </a>
          <Button
            size="sm"
            variant="secondary"
            loading={connection.isRefreshing}
            onClick={connection.refresh}
            icon={<RefreshCw className="size-3" />}
          >
            Retry link
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between border border-line bg-canvas/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <StatusDot
              tone={STATUS_TONE[connection.status]}
              pulse={connection.status === "checking"}
            />
            <span className="font-mono text-xs text-ink">
              {STATUS_LABEL[connection.status]}
            </span>
          </div>
          <span className="font-mono text-2xs text-faint">
            {connection.latencyMs === null
              ? "—"
              : formatDuration(connection.latencyMs)}
          </span>
        </div>

        <dl className="grid grid-cols-[8.5rem_1fr] border border-line text-xs">
          {[
            ["Base URL", baseUrl],
            ["Service", health?.service ?? "—"],
            ["Version", health?.version ?? "—"],
            ["Python", health?.python_version ?? "—"],
            ["NumPy", health?.numpy_version ?? "—"],
            [
              "Max qubits",
              health ? String(health.max_qubits) : "—",
            ],
            [
              "Max operations",
              health ? String(health.max_operations) : "—",
            ],
            [
              "Max shots",
              health ? health.max_shots.toLocaleString("en-US") : "—",
            ],
            ["Last check", formatTimestamp(connection.lastCheckedAt)],
          ].map(([label, value], index) => (
            <div key={label} className="contents">
              <dt
                className={cn(
                  "border-line bg-raised/30 px-2.5 py-1.5 font-mono text-3xs uppercase tracking-[0.08em] text-faint",
                  index !== 0 && "border-t",
                )}
              >
                {label}
              </dt>
              <dd
                className={cn(
                  "truncate border-line px-2.5 py-1.5 font-mono text-2xs text-ink",
                  index !== 0 && "border-t",
                )}
                title={value}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>

        {connection.root ? (
          <div>
            <div className="eyebrow mb-1">Advertised endpoints</div>
            <div className="flex flex-wrap gap-1">
              {connection.root.endpoints.map((endpoint) => (
                <span
                  key={endpoint}
                  className="border border-line bg-raised px-1.5 py-0.5 font-mono text-3xs text-muted"
                >
                  {endpoint}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {connection.error ? (
          <div className="border border-danger/40 bg-danger/10 px-3 py-2">
            <div className="flex items-center gap-1.5 text-2xs font-medium text-danger">
              <WifiOff className="size-3" />
              {connection.error.isNetworkError
                ? "Connection refused"
                : "Backend error"}
            </div>
            <p className="mt-1 text-2xs leading-4 text-muted">
              {connection.error.message}
            </p>
          </div>
        ) : null}

        {connection.gates ? (
          <div className="flex items-center justify-between border border-line bg-canvas/50 px-3 py-1.5 text-2xs text-faint">
            <span>
              Gate catalogue:{" "}
              <span className="font-mono text-ink">
                {connection.gates.count} gates
              </span>
            </span>
            <span className="font-mono">
              {connection.gates.gates.map((gate) => gate.name).join(" · ")}
            </span>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

function ProjectSwitcher() {
  const navigate = useNavigate();
  const circuits = useCircuitStore((state) => state.circuits);
  const activeId = useCircuitStore((state) => state.activeCircuitId);
  const setActive = useCircuitStore((state) => state.setActiveCircuit);
  const createBlank = useCircuitStore((state) => state.createBlankCircuit);
  const list = useMemo(
    () =>
      Object.values(circuits).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    [circuits],
  );
  const active = circuits[activeId] ?? list[0];

  return (
    <div className="flex min-w-0 items-center gap-1">
      <FolderKanban className="hidden size-3.5 shrink-0 text-faint sm:block" />
      <div className="relative min-w-0">
        <select
          aria-label="Active project circuit"
          value={active?.id ?? ""}
          onChange={(event) => setActive(event.target.value)}
          className="h-7 w-[8.5rem] cursor-pointer appearance-none border border-line bg-raised pl-2 pr-6 text-2xs text-ink transition-colors hover:border-line-strong focus:border-accent/60 focus:outline-none sm:w-[11rem]"
        >
          {list.map((circuit) => (
            <option key={circuit.id} value={circuit.id}>
              {circuit.name} · {circuit.numQubits}q
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 size-3 -translate-y-1/2 text-faint" />
      </div>
      <Tooltip content="Create a new 2-qubit circuit">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="New circuit"
          onClick={() => {
            createBlank(2);
            navigate("/circuit");
          }}
          icon={<Plus className="size-3.5" />}
        />
      </Tooltip>
    </div>
  );
}

export function TopBar() {
  const connection = useConnection();
  const [connectionOpen, setConnectionOpen] = useState(false);
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
  const inspectorOpen = useUiStore((state) => state.inspectorOpen);
  const toggleInspector = useUiStore((state) => state.toggleInspector);
  const baseUrl = useSettingsStore((state) => state.apiBaseUrl);
  const mode = import.meta.env.MODE;
  const host = hostOf(baseUrl);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          aria-label="Open navigation"
          onClick={() => setMobileNavOpen(true)}
          icon={<Menu className="size-4" />}
        />
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2 text-ink"
          aria-label="Quantum Lab Simulator home"
        >
          <span className="relative flex size-7 shrink-0 items-center justify-center border border-accent/40 bg-accent/10">
            <Atom className="size-4 text-accent" />
            <span className="absolute -right-px -top-px size-1 bg-accent" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-xs font-semibold uppercase tracking-[0.14em]">
              Quantum Lab
            </span>
            <span className="hidden truncate font-mono text-3xs uppercase tracking-[0.12em] text-faint sm:block">
              State-vector workstation
            </span>
          </span>
        </Link>
        <span className="mx-1 hidden h-6 w-px bg-line md:block" />
        <div className="hidden md:block">
          <ProjectSwitcher />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setConnectionOpen(true)}
          className="inline-flex h-7 items-center gap-1.5 border border-line bg-raised px-2 text-2xs transition-colors hover:border-line-strong"
          aria-label={`Backend status: ${STATUS_LABEL[connection.status]}`}
        >
          <StatusDot
            tone={STATUS_TONE[connection.status]}
            pulse={connection.status === "checking"}
          />
          <span className="hidden font-mono uppercase tracking-[0.08em] text-muted sm:inline">
            {STATUS_LABEL[connection.status]}
          </span>
          {connection.latencyMs !== null ? (
            <span className="font-mono text-3xs text-faint">
              {connection.latencyMs < 10
                ? `${connection.latencyMs.toFixed(1)}ms`
                : `${Math.round(connection.latencyMs)}ms`}
            </span>
          ) : null}
        </button>

        <Tooltip content={`Backend host · ${host}`}>
          <span className="hidden h-7 items-center gap-1 border border-line bg-canvas px-2 font-mono text-3xs uppercase tracking-[0.08em] text-faint lg:inline-flex">
            <Activity className="size-3" />
            {mode === "development" ? "DEV" : mode.toUpperCase()}
            <span className="max-w-28 truncate text-muted">{host}</span>
          </span>
        </Tooltip>

        <span className="mx-0.5 hidden h-6 w-px bg-line sm:block" />

        <Tooltip content={inspectorOpen ? "Hide inspector" : "Show inspector"}>
          <button
            type="button"
            aria-label="Toggle inspector"
            aria-pressed={inspectorOpen}
            onClick={toggleInspector}
            className={cn(
              "hidden size-7 items-center justify-center transition-colors hover:bg-raised xl:inline-flex",
              inspectorOpen ? "text-accent" : "text-faint hover:text-ink",
            )}
          >
            <PanelRight className="size-3.5" />
          </button>
        </Tooltip>

        <Tooltip content="Documentation">
          <Link
            to="/docs"
            aria-label="Documentation"
            className="inline-flex size-7 items-center justify-center text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <BookOpen className="size-3.5" />
          </Link>
        </Tooltip>
        <Tooltip content="Local operator settings">
          <Link
            to="/settings"
            className="inline-flex h-7 items-center gap-1.5 border border-transparent px-1.5 text-muted transition-colors hover:border-line hover:bg-raised hover:text-ink"
            aria-label="Settings"
          >
            <CircleUserRound className="size-4" />
            <span className="hidden text-2xs uppercase tracking-[0.08em] xl:inline">
              Local
            </span>
          </Link>
        </Tooltip>
      </div>

      <ConnectionDialog
        open={connectionOpen}
        onClose={() => setConnectionOpen(false)}
        connection={connection}
      />
    </header>
  );
}
