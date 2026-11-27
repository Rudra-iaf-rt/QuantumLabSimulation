import {
  Activity,
  CircleAlert,
  CircleCheck,
  Database,
  Gauge,
  HardDrive,
  Keyboard,
  MonitorCog,
  RefreshCw,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Trash2,
  Wifi,
} from "lucide-react";
import { useState } from "react";
import type { HealthResponse } from "@/types/api";
import type { Timed } from "@/types/domain";
import { useConnection } from "@/hooks/useBackend";
import { probeHealth, toApiError } from "@/services/api";
import { useSettingsStore } from "@/store/settings";
import { useCircuitStore } from "@/store/circuit";
import { useSimulationStore } from "@/store/simulation";
import { logEntry, useConsoleStore } from "@/store/console";
import { toast } from "@/store/toasts";
import { cn } from "@/utils/cn";
import { formatDuration, formatInteger } from "@/utils/format";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, NumberStepper, Select, TextInput, Toggle } from "@/components/ui/Field";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/Panel";
import { Stat, StatGrid } from "@/components/ui/Stat";
import { StatusDot } from "@/components/ui/StatusDot";
import { Kbd } from "@/components/ui/Misc";
import { PageHeader } from "@/components/layout/PageHeader";

type ProbeState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; result: Timed<HealthResponse> }
  | { status: "error"; message: string; details: string[] };

const SHORTCUTS: Array<{ keys: string[]; action: string; scope: string }> = [
  { keys: ["Ctrl", "Enter"], action: "Execute the active circuit", scope: "Workspace" },
  { keys: ["Ctrl", "Shift", "Enter"], action: "Measure the active circuit", scope: "Workspace" },
  { keys: ["Esc"], action: "Close dialog or disarm placement", scope: "Global" },
  { keys: ["Tab"], action: "Move focus between controls", scope: "Global" },
];

export function SettingsPage() {
  const settings = useSettingsStore();
  const connection = useConnection();
  const circuits = useCircuitStore((state) => state.circuits);
  const history = useSimulationStore((state) => state.history);
  const clearHistory = useSimulationStore((state) => state.clearHistory);
  const consoleEntries = useConsoleStore((state) => state.entries);
  const clearConsole = useConsoleStore((state) => state.clear);
  const [baseUrlDraft, setBaseUrlDraft] = useState(settings.apiBaseUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [probe, setProbe] = useState<ProbeState>({ status: "idle" });
  const [confirmReset, setConfirmReset] = useState(false);

  const saveAndProbe = async () => {
    const trimmed = baseUrlDraft.trim();
    if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) {
      setUrlError("Enter an absolute http:// or https:// URL.");
      return;
    }
    setUrlError(null);
    const normalized = trimmed.replace(/\/+$/, "");
    settings.setApiBaseUrl(normalized);
    setBaseUrlDraft(normalized);
    setProbe({ status: "loading" });
    logEntry({
      level: "info",
      message: "Connection target changed",
      detail: normalized,
    });
    try {
      const result = await probeHealth(normalized);
      setProbe({ status: "success", result });
      toast({
        level: "success",
        title: "Backend reachable",
        message: `${result.data.service} · v${result.data.version} · ${formatDuration(result.latencyMs)}`,
      });
    } catch (error) {
      const apiError = toApiError(error);
      setProbe({
        status: "error",
        message: apiError.message,
        details: apiError.details,
      });
      toast({
        level: "error",
        title: "Probe failed",
        message: apiError.message,
      });
    }
  };

  const resetLocalData = () => {
    for (const key of [
      "qls.settings.v1",
      "qls.circuits.v1",
      "qls.simulation.v1",
      "qls.ui.v1",
    ]) {
      window.localStorage.removeItem(key);
    }
    setConfirmReset(false);
    window.location.reload();
  };

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <PageHeader
        eyebrow="Settings / local workstation"
        title="Configuration"
        description="Connection target, interface density and local storage controls. Backend capabilities are always read live; the settings here only affect this browser."
        meta={
          <>
            <Badge
              tone={
                connection.status === "online"
                  ? "success"
                  : connection.status === "offline"
                    ? "danger"
                    : "warning"
              }
              mono
            >
              backend {connection.status}
            </Badge>
            <Badge tone="neutral" mono>
              {import.meta.env.MODE}
            </Badge>
          </>
        }
      />

      <StatGrid columns={4}>
        <Stat
          label="Backend"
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
          label="Circuits"
          value={Object.keys(circuits).length}
          icon={<Database className="size-3.5" />}
          hint="persisted in this browser"
        />
        <Stat
          label="Run history"
          value={history.length}
          icon={<HardDrive className="size-3.5" />}
          hint="client-observed requests"
        />
        <Stat
          label="Console rows"
          value={consoleEntries.length}
          icon={<SlidersHorizontal className="size-3.5" />}
          hint="capped at 250 entries"
        />
      </StatGrid>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-3">
          <Panel>
            <PanelHeader
              title="Backend connection"
              eyebrow="API base URL"
              icon={<Server className="size-3.5" />}
              actions={
                <span className="flex items-center gap-1.5 font-mono text-3xs text-faint">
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
                  {connection.status}
                </span>
              }
            />
            <PanelBody className="space-y-3 p-3">
              <Field
                label="Base URL"
                htmlFor="settings-base-url"
                error={urlError ?? undefined}
                hint="Used for every API request. Background health and gate polls restart after saving."
              >
                <div className="flex flex-col gap-1.5 sm:flex-row">
                  <TextInput
                    id="settings-base-url"
                    value={baseUrlDraft}
                    spellCheck={false}
                    onChange={(event) => {
                      setBaseUrlDraft(event.target.value);
                      setUrlError(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void saveAndProbe();
                    }}
                    className={cn(urlError && "border-danger/70")}
                    aria-invalid={urlError ? true : undefined}
                  />
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={probe.status === "loading"}
                      onClick={() => void saveAndProbe()}
                      icon={<Wifi className="size-3.5" />}
                    >
                      Save & probe
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setBaseUrlDraft(settings.apiBaseUrl);
                        setUrlError(null);
                        setProbe({ status: "idle" });
                      }}
                      icon={<RotateCcw className="size-3.5" />}
                    >
                      Revert
                    </Button>
                  </div>
                </div>
              </Field>

              {probe.status === "success" ? (
                <div className="border border-success/30 bg-success/5 px-3 py-2">
                  <div className="flex items-center gap-1.5 text-2xs font-medium text-success">
                    <CircleCheck className="size-3.5" />
                    Probe succeeded · {probe.result.data.service} v
                    {probe.result.data.version}
                  </div>
                  <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-3xs text-muted sm:grid-cols-3">
                    <div>
                      latency{" "}
                      <span className="text-ink">
                        {formatDuration(probe.result.latencyMs)}
                      </span>
                    </div>
                    <div>
                      max qubits{" "}
                      <span className="text-ink">
                        {probe.result.data.max_qubits}
                      </span>
                    </div>
                    <div>
                      max shots{" "}
                      <span className="text-ink">
                        {formatInteger(probe.result.data.max_shots)}
                      </span>
                    </div>
                  </dl>
                </div>
              ) : probe.status === "error" ? (
                <div className="border border-danger/40 bg-danger/10 px-3 py-2">
                  <div className="flex items-center gap-1.5 text-2xs font-medium text-danger">
                    <CircleAlert className="size-3.5" />
                    Probe failed
                  </div>
                  <p className="mt-1 text-2xs leading-4 text-muted">
                    {probe.message}
                  </p>
                  {probe.details.length > 0 ? (
                    <p className="mt-1 font-mono text-3xs text-danger/80">
                      {probe.details[0]}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="text-2xs leading-4 text-faint">
                  Saving the URL persists it locally and probes{" "}
                  <span className="font-mono">/api/health</span> before the
                  background polls restart. A failed probe does not fabricate an
                  online state.
                </p>
              )}

              <dl className="grid grid-cols-[8rem_1fr] border border-line text-2xs">
                {[
                  ["Saved URL", settings.apiBaseUrl],
                  ["Service", connection.health?.service ?? "—"],
                  ["Version", connection.health?.version ?? "—"],
                  ["Python", connection.health?.python_version ?? "—"],
                  ["NumPy", connection.health?.numpy_version ?? "—"],
                  ["Docs", connection.root?.docs_url ?? "—"],
                ].map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="border-t border-line bg-raised/30 px-2 py-1 font-mono text-3xs uppercase tracking-[0.06em] text-faint first:border-t-0">
                      {label}
                    </dt>
                    <dd
                      className="truncate border-t border-line px-2 py-1 font-mono text-3xs text-ink first:border-t-0"
                      title={value}
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Interface"
              eyebrow="Presentation preferences"
              icon={<MonitorCog className="size-3.5" />}
            />
            <PanelBody className="space-y-3 p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Table density"
                  htmlFor="settings-density"
                  hint="Compact reduces row padding in all data tables."
                >
                  <Select
                    id="settings-density"
                    value={settings.density}
                    onChange={(event) =>
                      settings.setDensity(
                        event.target.value as "comfortable" | "compact",
                      )
                    }
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </Select>
                </Field>
                <Field
                  label="Results page size"
                  htmlFor="settings-page-size"
                  hint="Rows per page in the state-vector table (8–256)."
                >
                  <NumberStepper
                    id="settings-page-size"
                    ariaLabel="Results page size"
                    value={settings.resultsPageSize}
                    min={8}
                    max={256}
                    step={8}
                    onChange={settings.setResultsPageSize}
                  />
                </Field>
              </div>

              <div className="space-y-2.5 border-t border-line pt-3">
                <Toggle
                  checked={settings.reduceMotion}
                  onChange={settings.setReduceMotion}
                  label="Reduce motion"
                  description="Disable pulsing status dots and interface transitions."
                />
                <Toggle
                  checked={settings.autoScrollConsole}
                  onChange={settings.setAutoScrollConsole}
                  label="Auto-scroll execution console"
                  description="Follow new transport, validation and simulation messages."
                />
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-line pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    settings.resetSettings();
                    setBaseUrlDraft(useSettingsStore.getState().apiBaseUrl);
                    toast({
                      level: "info",
                      title: "Settings reset",
                      message: "Connection and presentation preferences restored.",
                    });
                  }}
                  icon={<RotateCcw className="size-3.5" />}
                >
                  Reset preferences
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    clearConsole();
                    toast({ level: "info", title: "Console cleared" });
                  }}
                  disabled={consoleEntries.length === 0}
                  icon={<Trash2 className="size-3.5" />}
                >
                  Clear console
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    clearHistory();
                    toast({ level: "info", title: "Run history cleared" });
                  }}
                  disabled={history.length === 0}
                  icon={<Trash2 className="size-3.5" />}
                >
                  Clear run history
                </Button>
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Keyboard shortcuts"
              eyebrow="Active bindings"
              icon={<Keyboard className="size-3.5" />}
            />
            <PanelBody>
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-48">Keys</th>
                    <th>Action</th>
                    <th className="w-28">Scope</th>
                  </tr>
                </thead>
                <tbody>
                  {SHORTCUTS.map((shortcut) => (
                    <tr key={shortcut.action}>
                      <td>
                        <span className="flex flex-wrap items-center gap-1">
                          {shortcut.keys.map((key) => (
                            <Kbd key={key}>{key}</Kbd>
                          ))}
                        </span>
                      </td>
                      <td className="text-2xs text-muted">{shortcut.action}</td>
                      <td className="font-mono text-3xs text-faint">
                        {shortcut.scope}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </PanelBody>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <PanelHeader
              title="Local storage"
              eyebrow="Browser persistence"
              icon={<Database className="size-3.5" />}
            />
            <PanelBody className="space-y-2 p-3">
              {[
                { key: "qls.circuits.v1", value: `${Object.keys(circuits).length} circuits` },
                { key: "qls.settings.v1", value: "connection + UI" },
                { key: "qls.simulation.v1", value: `${history.length} runs` },
                { key: "qls.ui.v1", value: "layout preferences" },
              ].map((entry) => (
                <div
                  key={entry.key}
                  className="flex items-center justify-between gap-2 border border-line bg-canvas/40 px-2 py-1"
                >
                  <span className="font-mono text-3xs text-muted">{entry.key}</span>
                  <span className="font-mono text-3xs text-faint">{entry.value}</span>
                </div>
              ))}
              <p className="pt-1 text-2xs leading-4 text-faint">
                Results are not persisted. Reloading clears the current state
                vector, measurement and trace, but keeps circuits and settings.
              </p>
              <Button
                variant="danger"
                size="sm"
                className="mt-1 w-full justify-center"
                onClick={() => setConfirmReset(true)}
                icon={<Trash2 className="size-3.5" />}
              >
                Reset all local data
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Capabilities"
              eyebrow="Live backend limits"
              icon={<Gauge className="size-3.5" />}
            />
            <PanelBody className="space-y-2 p-3">
              {connection.health ? (
                <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 font-mono text-2xs">
                  {[
                    ["max qubits", String(connection.health.max_qubits)],
                    [
                      "max operations",
                      formatInteger(connection.health.max_operations),
                    ],
                    ["max shots", formatInteger(connection.health.max_shots)],
                    ["gates", String(connection.gates?.count ?? 0)],
                  ].map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-faint">{label}</dt>
                      <dd className="text-right text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-2xs text-faint">
                  Capabilities unavailable while the backend is offline.
                </p>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-center"
                loading={connection.isRefreshing}
                onClick={connection.refresh}
                icon={<RefreshCw className="size-3.5" />}
              >
                Refresh capabilities
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="About"
              eyebrow="Client build"
              icon={<CircleCheck className="size-3.5" />}
            />
            <PanelBody className="space-y-1.5 p-3 font-mono text-3xs text-faint">
              <div className="flex justify-between gap-2">
                <span>client</span>
                <span className="text-muted">quantum-lab-simulator-frontend</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>version</span>
                <span className="text-muted">1.0.0</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>mode</span>
                <span className="text-muted">{import.meta.env.MODE}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>backend</span>
                <span className="text-muted">
                  {connection.health ? `v${connection.health.version}` : "—"}
                </span>
              </div>
              <p className="border-t border-line pt-2 leading-4">
                State-vector simulator workstation. OpenQASM is not implemented;
                circuits use the native JSON contract.
              </p>
            </PanelBody>
          </Panel>
        </div>
      </div>

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset all local data?"
        eyebrow="Destructive action"
        icon={<Trash2 className="size-4" />}
        description="Every locally persisted circuit, setting and run record is removed, then the workstation reloads. The backend is stateless and is not modified."
        size="sm"
        footer={
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmReset(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={resetLocalData}
              icon={<Trash2 className="size-3.5" />}
            >
              Erase and reload
            </Button>
          </>
        }
      >
        <p className="text-xs leading-5 text-muted">
          This removes {Object.keys(circuits).length} circuit(s),{" "}
          {history.length} run record(s) and all interface preferences from this
          browser.
        </p>
      </Dialog>
    </div>
  );
}
