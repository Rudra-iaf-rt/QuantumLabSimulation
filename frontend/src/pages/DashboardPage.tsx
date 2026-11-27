import {
  Activity,
  ArrowUpRight,
  Atom,
  BarChart3,
  BookOpen,
  Braces,
  CircuitBoard,
  Clock,
  Cpu,
  ExternalLink,
  FlaskConical,
  Gauge,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Server,
  Sigma,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { GateInfo } from "@/types/api";
import { useConnection, useGateCatalogueQuery } from "@/hooks/useBackend";
import { useSimulationRunner } from "@/features/simulation/useSimulationRunner";
import { useCircuitStore } from "@/store/circuit";
import { useSimulationStore } from "@/store/simulation";
import { useSettingsStore } from "@/store/settings";
import {
  circuitDepth,
  gateGroup,
  hasBlockingIssues,
  validateCircuit,
} from "@/utils/circuit";
import { cn } from "@/utils/cn";
import {
  formatDuration,
  formatInteger,
  formatNumber,
  formatPercent,
  formatRelative,
  formatTimestamp,
} from "@/utils/format";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/Panel";
import { Stat, StatGrid } from "@/components/ui/Stat";
import { StatusDot } from "@/components/ui/StatusDot";
import { Tooltip } from "@/components/ui/Tooltip";
import { PageHeader } from "@/components/layout/PageHeader";

const GROUP_LABEL = {
  single: "Single-qubit",
  rotation: "Parametric rotations",
  two: "Two-qubit",
} as const;

function GateChip({ gate }: { gate: GateInfo }) {
  const navigate = useNavigate();
  return (
    <Tooltip
      content={
        <span>
          <span className="font-mono text-accent">{gate.name}</span> ·{" "}
          {gate.num_qubits}q
          {gate.num_params > 0
            ? ` · ${gate.param_names.join(", ") || "θ"}`
            : " · fixed"}
          <span className="mt-1 block text-faint">{gate.description}</span>
        </span>
      }
    >
      <button
        type="button"
        onClick={() => navigate(`/circuit?gate=${encodeURIComponent(gate.name)}`)}
        className="inline-flex h-6 items-center gap-1 border border-line bg-raised px-1.5 font-mono text-2xs text-ink transition-colors hover:border-accent/50 hover:bg-accent/10 hover:text-accent"
      >
        {gate.name}
        {gate.num_params > 0 ? (
          <span className="text-3xs text-warning">θ</span>
        ) : null}
      </button>
    </Tooltip>
  );
}

function GateCataloguePanel() {
  const query = useGateCatalogueQuery();
  const gates = useMemo(() => query.data?.data.gates ?? [], [query.data]);
  const groups = useMemo(
    () => ({
      single: gates.filter((gate) => gateGroup(gate) === "single"),
      rotation: gates.filter((gate) => gateGroup(gate) === "rotation"),
      two: gates.filter((gate) => gateGroup(gate) === "two"),
    }),
    [gates],
  );

  return (
    <Panel>
      <PanelHeader
        title="Gate catalogue"
        eyebrow="GET /api/gates"
        icon={<Layers className="size-3.5" />}
        actions={
          <Badge tone="accent" mono>
            {query.data ? `${query.data.data.count} gates` : "—"}
          </Badge>
        }
      />
      <PanelBody>
        {query.isPending ? (
          <LoadingState label="Fetching gate metadata" rows={4} />
        ) : query.isError ? (
          <ErrorState
            compact
            title="Gate catalogue unavailable"
            message="The simulator did not return its gate catalogue. Check the backend link."
            onRetry={() => void query.refetch()}
          />
        ) : (
          <div className="space-y-3 p-3">
            {(Object.keys(groups) as Array<keyof typeof groups>).map((key) => (
              <div key={key}>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="eyebrow">{GROUP_LABEL[key]}</span>
                  <span className="font-mono text-3xs text-faint">
                    {groups[key].length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {groups[key].map((gate) => (
                    <GateChip key={gate.name} gate={gate} />
                  ))}
                </div>
              </div>
            ))}
            <p className="border-t border-line pt-2 text-2xs leading-4 text-faint">
              Select a gate to open the circuit workspace with that gate armed.
              Fixed matrices and arity come directly from the backend.
            </p>
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}

function EnvironmentPanel() {
  const connection = useConnection();
  const baseUrl = useSettingsStore((state) => state.apiBaseUrl);
  const health = connection.health;
  const mode = import.meta.env.MODE;

  return (
    <Panel>
      <PanelHeader
        title="Simulator environment"
        eyebrow="FastAPI · NumPy state vector"
        icon={<Server className="size-3.5" />}
        actions={
          <>
            <Badge tone={mode === "development" ? "warning" : "neutral"} mono>
              {mode}
            </Badge>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh backend environment"
              loading={connection.isRefreshing}
              onClick={connection.refresh}
              icon={<RefreshCw className="size-3.5" />}
            />
          </>
        }
      />
      <PanelBody>
        {connection.status === "offline" && !health ? (
          <ErrorState
            compact
            title="Backend link offline"
            message={
              connection.error?.message ??
              "The simulator API is not reachable at the configured base URL."
            }
            details={[baseUrl]}
            onRetry={connection.refresh}
          />
        ) : connection.status === "checking" && !health ? (
          <LoadingState label="Probing simulator capabilities" rows={3} />
        ) : health ? (
          <div>
            <dl className="grid grid-cols-1 text-xs sm:grid-cols-2">
              {[
                ["Service", health.service],
                ["Version", health.version],
                ["Python", health.python_version],
                ["NumPy", health.numpy_version],
                ["Max qubits", String(health.max_qubits)],
                ["Max operations", formatInteger(health.max_operations)],
                ["Max shots", formatInteger(health.max_shots)],
                ["Base URL", baseUrl],
              ].map(([label, value], index) => (
                <div
                  key={label}
                  className={cn(
                    "flex items-center justify-between gap-3 border-line px-3 py-1.5",
                    index >= 2 && "border-t",
                    "sm:odd:border-r",
                  )}
                >
                  <dt className="font-mono text-3xs uppercase tracking-[0.08em] text-faint">
                    {label}
                  </dt>
                  <dd
                    className="truncate font-mono text-2xs text-ink"
                    title={value}
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-raised/20 px-3 py-2">
              <span className="flex items-center gap-1.5 font-mono text-3xs text-faint">
                <StatusDot
                  tone={connection.status === "online" ? "success" : "danger"}
                />
                {connection.status === "online"
                  ? "health endpoint responding"
                  : "health endpoint degraded"}
                {connection.latencyMs !== null
                  ? ` · ${formatDuration(connection.latencyMs)}`
                  : ""}
              </span>
              <a
                href={`${baseUrl}/docs`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-2xs text-accent hover:underline"
              >
                FastAPI docs <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

function RecentCircuitsPanel() {
  const navigate = useNavigate();
  const circuits = useCircuitStore((state) => state.circuits);
  const activeId = useCircuitStore((state) => state.activeCircuitId);
  const setActive = useCircuitStore((state) => state.setActiveCircuit);
  const duplicate = useCircuitStore((state) => state.duplicateActive);
  const createBlank = useCircuitStore((state) => state.createBlankCircuit);
  const list = useMemo(
    () =>
      Object.values(circuits)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 6),
    [circuits],
  );

  return (
    <Panel>
      <PanelHeader
        title="Circuit inventory"
        eyebrow="Persisted locally"
        icon={<CircuitBoard className="size-3.5" />}
        actions={
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              createBlank(2);
              navigate("/circuit");
            }}
            icon={<Plus className="size-3" />}
          >
            New
          </Button>
        }
      />
      <PanelBody>
        {list.length === 0 ? (
          <EmptyState
            compact
            title="No circuits"
            description="Create a circuit to begin building operations."
          />
        ) : (
          <div className="scroll-area overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Circuit</th>
                  <th className="w-14 text-right">Qubits</th>
                  <th className="w-14 text-right">Ops</th>
                  <th className="w-14 text-right">Depth</th>
                  <th className="w-28">Updated</th>
                  <th className="w-24 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((circuit) => (
                  <tr
                    key={circuit.id}
                    className={cn(
                      circuit.id === activeId && "bg-accent/[0.045]",
                    )}
                  >
                    <td>
                      <button
                        type="button"
                        onClick={() => {
                          setActive(circuit.id);
                          navigate("/circuit");
                        }}
                        className="flex items-center gap-1.5 text-left text-xs text-ink hover:text-accent"
                      >
                        {circuit.id === activeId ? (
                          <StatusDot tone="accent" />
                        ) : (
                          <span className="size-1.5" />
                        )}
                        <span className="truncate">{circuit.name}</span>
                      </button>
                    </td>
                    <td className="text-right font-mono text-2xs text-muted">
                      {circuit.numQubits}
                    </td>
                    <td className="text-right font-mono text-2xs text-muted">
                      {circuit.operations.length}
                    </td>
                    <td className="text-right font-mono text-2xs text-muted">
                      {circuitDepth(circuit)}
                    </td>
                    <td className="font-mono text-3xs text-faint">
                      {formatRelative(circuit.updatedAt)}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <Tooltip content="Open in circuit workspace">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Open ${circuit.name}`}
                            onClick={() => {
                              setActive(circuit.id);
                              navigate("/circuit");
                            }}
                            icon={<ArrowUpRight className="size-3.5" />}
                          />
                        </Tooltip>
                        <Tooltip content="Duplicate active circuit">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Duplicate active circuit"
                            disabled={circuit.id !== activeId}
                            onClick={() => duplicate()}
                            icon={<Layers className="size-3.5" />}
                          />
                        </Tooltip>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}

function HistoryPanel() {
  const history = useSimulationStore((state) => state.history);
  const clearHistory = useSimulationStore((state) => state.clearHistory);
  const circuits = useCircuitStore((state) => state.circuits);
  const setActive = useCircuitStore((state) => state.setActiveCircuit);
  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const stats = useMemo(() => {
    const total = history.length;
    const successes = history.filter((run) => run.status === "success").length;
    const durations = history
      .filter((run) => run.status === "success")
      .map((run) => run.durationMs);
    const average =
      durations.length > 0
        ? durations.reduce((sum, value) => sum + value, 0) / durations.length
        : null;
    return {
      total,
      successes,
      rate: total > 0 ? successes / total : null,
      average,
    };
  }, [history]);

  return (
    <Panel>
      <PanelHeader
        title="Simulation history"
        eyebrow="Client-observed runs"
        icon={<Clock className="size-3.5" />}
        actions={
          <Button
            variant="ghost"
            size="xs"
            disabled={history.length === 0}
            onClick={() => setConfirmOpen(true)}
            icon={<Trash2 className="size-3" />}
          >
            Clear
          </Button>
        }
      />
      <PanelBody>
        <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
          {[
            ["Runs", String(stats.total)],
            [
              "Success",
              stats.rate === null ? "—" : formatPercent(stats.rate, 0),
            ],
            [
              "Avg round-trip",
              stats.average === null ? "—" : formatDuration(stats.average),
            ],
          ].map(([label, value]) => (
            <div key={label} className="px-3 py-2">
              <div className="eyebrow">{label}</div>
              <div className="font-mono text-sm text-ink">{value}</div>
            </div>
          ))}
        </div>
        {history.length === 0 ? (
          <EmptyState
            compact
            title="No simulations recorded"
            description="Run, measure or step a circuit to populate real execution history. Nothing is fabricated."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigate("/circuit")}
                icon={<Play className="size-3" />}
              >
                Open workspace
              </Button>
            }
          />
        ) : (
          <div className="scroll-area max-h-72 overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Kind</th>
                  <th>Circuit</th>
                  <th className="w-12 text-right">Q</th>
                  <th className="w-12 text-right">Ops</th>
                  <th className="w-20">Status</th>
                  <th className="w-20 text-right">Latency</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {history.map((run) => (
                  <tr key={run.id}>
                    <td className="whitespace-nowrap font-mono text-3xs text-faint">
                      {formatTimestamp(run.at)}
                    </td>
                    <td>
                      <Badge
                        tone={
                          run.kind === "measure"
                            ? "info"
                            : run.kind === "step"
                              ? "warning"
                              : "accent"
                        }
                        mono
                      >
                        {run.kind}
                      </Badge>
                    </td>
                    <td className="max-w-40 truncate text-xs text-ink">
                      {run.circuitName}
                    </td>
                    <td className="text-right font-mono text-3xs text-muted">
                      {run.numQubits}
                    </td>
                    <td className="text-right font-mono text-3xs text-muted">
                      {run.operations}
                    </td>
                    <td>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 font-mono text-3xs uppercase",
                          run.status === "success"
                            ? "text-success"
                            : "text-danger",
                        )}
                        title={run.message}
                      >
                        <StatusDot
                          tone={run.status === "success" ? "success" : "danger"}
                        />
                        {run.status}
                      </span>
                    </td>
                    <td className="text-right font-mono text-3xs text-muted">
                      {formatDuration(run.durationMs)}
                    </td>
                    <td>
                      <Tooltip content="Open this circuit">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Open ${run.circuitName}`}
                          onClick={() => {
                            const match = Object.values(circuits).find(
                              (circuit) => circuit.name === run.circuitName,
                            );
                            if (match) setActive(match.id);
                            navigate("/circuit");
                          }}
                          icon={<ArrowUpRight className="size-3" />}
                        />
                      </Tooltip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelBody>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Clear simulation history?"
        description="This removes locally stored run metadata. Simulation results on the backend are not affected."
        icon={<Trash2 className="size-4" />}
        size="sm"
        footer={
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                clearHistory();
                setConfirmOpen(false);
              }}
            >
              Clear history
            </Button>
          </>
        }
      >
        <p className="text-xs text-muted">
          {history.length} recorded run{history.length === 1 ? "" : "s"} will be
          removed from this browser.
        </p>
      </Dialog>
    </Panel>
  );
}

function QuickActionsPanel() {
  const navigate = useNavigate();
  const result = useSimulationStore((state) => state.result);
  const baseUrl = useSettingsStore((state) => state.apiBaseUrl);
  const actions = [
    {
      label: "Circuit workspace",
      hint: "Build and place gates",
      icon: CircuitBoard,
      onClick: () => navigate("/circuit"),
    },
    {
      label: "JSON editor",
      hint: "Author circuit definitions",
      icon: Braces,
      onClick: () => navigate("/editor"),
    },
    {
      label: "Algorithms",
      hint: "Load verified presets",
      icon: FlaskConical,
      onClick: () => navigate("/algorithms"),
    },
    {
      label: result ? "Last results" : "Results",
      hint: result ? `${result.kind} · ${result.context.circuitName}` : "No run yet",
      icon: BarChart3,
      onClick: () => navigate("/results"),
    },
  ];

  return (
    <Panel>
      <PanelHeader
        title="Quick actions"
        eyebrow="Workstation"
        icon={<Gauge className="size-3.5" />}
      />
      <PanelBody className="grid grid-cols-1 gap-1.5 p-3">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className="flex items-center gap-2 border border-line bg-canvas/40 px-2 py-1.5 text-left transition-colors hover:border-accent/40 hover:bg-accent/[0.04]"
            >
              <Icon className="size-3.5 text-faint" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-ink">{action.label}</span>
                <span className="block truncate font-mono text-3xs text-faint">
                  {action.hint}
                </span>
              </span>
              <ArrowUpRight className="size-3 text-faint" />
            </button>
          );
        })}
        <a
          href={`${baseUrl}/docs`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 border border-line bg-canvas/40 px-2 py-1.5 text-left transition-colors hover:border-accent/40 hover:bg-accent/[0.04]"
        >
          <BookOpen className="size-3.5 text-faint" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-ink">OpenAPI reference</span>
            <span className="block truncate font-mono text-3xs text-faint">
              {baseUrl}/docs
            </span>
          </span>
          <ExternalLink className="size-3 text-faint" />
        </a>
      </PanelBody>
    </Panel>
  );
}

function RuntimeNotesPanel() {
  return (
    <Panel>
      <PanelHeader
        title="Runtime notes"
        eyebrow="Conventions"
        icon={<Sigma className="size-3.5" />}
      />
      <PanelBody className="space-y-2.5 p-3 text-2xs leading-4 text-muted">
        <div>
          <span className="eyebrow">Basis order</span>
          <p className="mt-0.5">
            State index is little-endian (qubit 0 = LSB); bit strings print the
            most significant qubit first.
          </p>
        </div>
        <div>
          <span className="eyebrow">Controlled gates</span>
          <p className="mt-0.5">
            <span className="font-mono text-ink">CNOT</span> /{" "}
            <span className="font-mono text-ink">CZ</span>:{" "}
            <span className="text-ink">qubits[0] is the control</span>, qubits[1]
            the target.
          </p>
        </div>
        <div>
          <span className="eyebrow">Noise</span>
          <p className="mt-0.5">
            Readout error applies only to measurement. State noise applies after
            gates; each shot is a fresh trajectory.
          </p>
        </div>
        <div className="border-t border-line pt-2">
          <span className="eyebrow">Scope</span>
          <p className="mt-0.5">
            OpenQASM import is not implemented in this phase. Circuit JSON maps
            directly to the FastAPI contract.
          </p>
          <Link
            to="/docs"
            className="mt-1 inline-flex items-center gap-1 text-accent hover:underline"
          >
            Read documentation <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </PanelBody>
    </Panel>
  );
}

export function DashboardPage() {
  const connection = useConnection();
  const gatesQuery = useGateCatalogueQuery();
  const navigate = useNavigate();
  const draft = useCircuitStore(
    (state) => state.circuits[state.activeCircuitId],
  );
  const createBlank = useCircuitStore((state) => state.createBlankCircuit);
  const runner = useSimulationRunner();

  const gates = useMemo(
    () => connection.gates?.gates ?? [],
    [connection.gates],
  );
  const issues = draft ? validateCircuit(draft, gates) : [];
  const blocked =
    !draft ||
    !connection.gates ||
    connection.status !== "online" ||
    hasBlockingIssues(issues);
  const blockingReason = !draft
    ? "No active circuit"
    : !connection.gates
      ? "Gate catalogue unavailable"
      : connection.status !== "online"
        ? "Backend offline"
        : issues.find((issue) => issue.severity === "error")?.message;

  const gateCounts = useMemo(() => {
    const counts = { single: 0, rotation: 0, two: 0 };
    for (const gate of gates) counts[gateGroup(gate)] += 1;
    return counts;
  }, [gates]);

  const runActive = async () => {
    const result = await runner.run("execute");
    if (result) navigate("/results");
  };

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <PageHeader
        eyebrow="Quantum Lab / Operations"
        title="Simulator dashboard"
        description="Live telemetry from the FastAPI state-vector engine, the authoritative gate catalogue and locally persisted workstation activity. No simulated status values are displayed."
        meta={
          <>
            {draft ? (
              <Badge tone="neutral" mono>
                {draft.name} · {draft.numQubits}q
              </Badge>
            ) : null}
            <Badge
              tone={hasBlockingIssues(issues) ? "danger" : "success"}
              mono
            >
              {hasBlockingIssues(issues) ? "circuit blocked" : "circuit ready"}
            </Badge>
            <Badge tone="neutral" mono>
              {gatesQuery.data?.data.count ?? 0} gates live
            </Badge>
          </>
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                createBlank(2);
                navigate("/circuit");
              }}
              icon={<Plus className="size-3.5" />}
            >
              New circuit
            </Button>
            <Tooltip
              content={
                blocked
                  ? `Cannot run: ${blockingReason ?? "requirements not met"}`
                  : "Execute the active circuit and open results"
              }
            >
              <Button
                variant="primary"
                size="sm"
                disabled={blocked || runner.isRunning !== null}
                loading={runner.isRunning === "execute"}
                onClick={() => void runActive()}
                icon={<Play className="size-3.5" />}
              >
                Run active circuit
              </Button>
            </Tooltip>
          </>
        }
      />

      <StatGrid columns={4}>
        <Stat
          label="Backend link"
          value={
            connection.status === "online"
              ? "ONLINE"
              : connection.status === "offline"
                ? "OFFLINE"
                : "CHECKING"
          }
          tone={
            connection.status === "online"
              ? "success"
              : connection.status === "offline"
                ? "danger"
                : "warning"
          }
          icon={<Activity className="size-3.5" />}
          hint={
            connection.latencyMs !== null
              ? `${formatDuration(connection.latencyMs)} health round-trip`
              : "GET /api/health"
          }
        />
        <Stat
          label="Engine"
          value={connection.health ? `v${connection.health.version}` : "—"}
          icon={<Cpu className="size-3.5" />}
          hint={
            connection.health
              ? `Python ${connection.health.python_version} · NumPy ${connection.health.numpy_version}`
              : "Capabilities unavailable"
          }
        />
        <Stat
          label="Gate library"
          value={connection.gates?.count ?? "—"}
          unit="gates"
          icon={<Layers className="size-3.5" />}
          hint={`${gateCounts.single} fixed · ${gateCounts.rotation} parametric · ${gateCounts.two} two-qubit`}
        />
        <Stat
          label="Register ceiling"
          value={connection.health?.max_qubits ?? "—"}
          unit="qubits"
          icon={<Atom className="size-3.5" />}
          hint={
            connection.health
              ? `${formatInteger(connection.health.max_operations)} ops · ${formatInteger(connection.health.max_shots)} shots`
              : "GET /api/health"
          }
        />
      </StatGrid>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-3">
          <EnvironmentPanel />
          <RecentCircuitsPanel />
          <HistoryPanel />
        </div>
        <div className="space-y-3">
          <GateCataloguePanel />
          <QuickActionsPanel />
          <RuntimeNotesPanel />
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 font-mono text-3xs text-faint">
        <span>
          {connection.health
            ? `${connection.health.service} · ${connection.health.max_qubits}q limit`
            : "Backend capabilities unavailable"}
        </span>
        <span>
          {formatNumber(
            connection.gates?.count ? connection.gates.count : 0,
            0,
          )}{" "}
          gates · {formatInteger(connection.health?.max_operations ?? 0)}{" "}
          operations · {formatInteger(connection.health?.max_shots ?? 0)} shots
        </span>
      </footer>
    </div>
  );
}
