import {
  ArrowRight,
  Check,
  CircleAlert,
  Copy,
  FlaskConical,
  Layers,
  Play,
  Ruler,
  Search,
  Sigma,
  Sparkles,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { GateInfo } from "@/types/api";
import type { AlgorithmPreset } from "@/data/presets";
import { ALGORITHM_PRESETS, presetDefinition, presetOperations } from "@/data/presets";
import { useConnection, useGateCatalogueQuery } from "@/hooks/useBackend";
import { useSimulationRunner } from "@/features/simulation/useSimulationRunner";
import { useCircuitStore } from "@/store/circuit";
import { logEntry } from "@/store/console";
import { toast } from "@/store/toasts";
import {
  circuitDepth,
  createCircuitDraft,
  definitionToOperations,
  findGate,
  hasBlockingIssues,
  validateCircuit,
} from "@/utils/circuit";
import { formatNumber } from "@/utils/format";
import { cn } from "@/utils/cn";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/Panel";
import { TextInput } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";

const CATEGORY_LABEL: Record<AlgorithmPreset["category"], string> = {
  entanglement: "Entanglement",
  interference: "Interference",
  oracle: "Oracle",
  search: "Search",
  rotation: "Rotation",
};

const CATEGORIES: Array<AlgorithmPreset["category"] | "all"> = [
  "all",
  "entanglement",
  "interference",
  "oracle",
  "search",
  "rotation",
];

function gateLabel(gate: string, gates: GateInfo[]): GateInfo | undefined {
  return findGate(gate, gates);
}

function PresetCard({
  preset,
  active,
  onSelect,
}: {
  preset: AlgorithmPreset;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "w-full border px-3 py-2.5 text-left transition-colors",
        active
          ? "border-accent/50 bg-accent/[0.06]"
          : "border-line bg-surface hover:border-line-strong hover:bg-raised/50",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <FlaskConical
              className={cn(
                "size-3.5 shrink-0",
                active ? "text-accent" : "text-faint",
              )}
            />
            <span className="truncate text-xs font-medium text-ink">
              {preset.name}
            </span>
          </div>
          <p className="mt-1 text-2xs leading-4 text-faint">{preset.summary}</p>
        </div>
        <Badge tone={active ? "accent" : "neutral"} mono>
          {preset.numQubits}q
        </Badge>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <span className="font-mono text-3xs uppercase tracking-[0.08em] text-faint">
          {CATEGORY_LABEL[preset.category]}
        </span>
        {preset.tags.slice(1).map((tag) => (
          <span
            key={tag}
            className="border border-line bg-canvas/60 px-1 font-mono text-3xs text-muted"
          >
            {tag}
          </span>
        ))}
      </div>
    </button>
  );
}

export function AlgorithmsPage() {
  const navigate = useNavigate();
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(ALGORITHM_PRESETS[0]?.id ?? "");
  const createCircuit = useCircuitStore((state) => state.createCircuit);
  const gatesQuery = useGateCatalogueQuery();
  const connection = useConnection();
  const runner = useSimulationRunner();

  const gates = useMemo(
    () => gatesQuery.data?.data.gates ?? [],
    [gatesQuery.data],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return ALGORITHM_PRESETS.filter((preset) => {
      if (category !== "all" && preset.category !== category) return false;
      if (!needle) return true;
      return (
        preset.name.toLowerCase().includes(needle) ||
        preset.summary.toLowerCase().includes(needle) ||
        preset.tags.some((tag) => tag.toLowerCase().includes(needle))
      );
    });
  }, [category, search]);

  const selected =
    ALGORITHM_PRESETS.find((preset) => preset.id === selectedId) ??
    filtered[0] ??
    ALGORITHM_PRESETS[0];

  const draft = useMemo(
    () =>
      selected
        ? createCircuitDraft({
            name: selected.name,
            numQubits: selected.numQubits,
            operations: definitionToOperations(presetDefinition(selected)),
          })
        : null,
    [selected],
  );

  const issues = useMemo(
    () => (draft ? validateCircuit(draft, gates) : []),
    [draft, gates],
  );
  const blocked =
    !selected ||
    gates.length === 0 ||
    hasBlockingIssues(issues) ||
    connection.status !== "online";
  const depth = draft ? circuitDepth(draft) : 0;

  const load = () => {
    if (!selected) return;
    createCircuit({
      name: selected.name,
      numQubits: selected.numQubits,
      operations: presetOperations(selected),
    });
    toast({
      level: "success",
      title: "Preset loaded",
      message: `${selected.name} is now the active circuit.`,
    });
    logEntry({
      level: "info",
      message: `Algorithm preset loaded · ${selected.name}`,
      detail: `${selected.numQubits} qubits · ${selected.operations.length} operations`,
    });
    navigate("/circuit");
  };

  const run = async (kind: "execute" | "measure") => {
    if (!draft) return;
    const stored = await runner.run(kind, { draft });
    if (stored) navigate("/results");
  };

  const copyJson = async () => {
    if (!selected) return;
    const text = JSON.stringify(presetDefinition(selected), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      toast({
        level: "success",
        title: "Definition copied",
        message: "The preset JSON is on the clipboard.",
      });
    } catch {
      toast({
        level: "warning",
        title: "Clipboard unavailable",
        message: "Copy the definition from the JSON editor instead.",
      });
    }
  };

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <PageHeader
        eyebrow="Algorithms / verified circuit presets"
        title="Algorithm library"
        description="Each preset is a concrete circuit definition validated against the live gate catalogue before it can run. Load one into the workspace, execute it here, or copy its JSON contract."
        meta={
          <>
            <Badge tone="neutral" mono>
              {ALGORITHM_PRESETS.length} presets
            </Badge>
            <Badge tone="neutral" mono>
              {gates.length} live gates
            </Badge>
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
          </>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="space-y-2">
          <Panel>
            <PanelBody className="space-y-2 p-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
                <TextInput
                  aria-label="Search algorithm presets"
                  placeholder="Search name, tag or description…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="pl-7"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(item)}
                    className={cn(
                      "border px-1.5 py-0.5 font-mono text-3xs uppercase tracking-[0.06em] transition-colors",
                      category === item
                        ? "border-accent/50 bg-accent/10 text-accent"
                        : "border-line bg-canvas/40 text-faint hover:border-line-strong hover:text-muted",
                    )}
                  >
                    {item === "all" ? "all" : CATEGORY_LABEL[item]}
                  </button>
                ))}
              </div>
            </PanelBody>
          </Panel>

          <div className="scroll-area max-h-[calc(100dvh-16rem)] space-y-1.5 pr-0.5">
            {filtered.length === 0 ? (
              <EmptyState
                compact
                title="No presets match"
                description="Clear the search or choose another category."
              />
            ) : (
              filtered.map((preset) => (
                <PresetCard
                  key={preset.id}
                  preset={preset}
                  active={preset.id === selected?.id}
                  onSelect={() => setSelectedId(preset.id)}
                />
              ))
            )}
          </div>
        </div>

        {selected ? (
          <div className="space-y-3">
            <Panel>
              <PanelHeader
                title={selected.name}
                eyebrow={CATEGORY_LABEL[selected.category]}
                icon={<Sparkles className="size-3.5" />}
                actions={
                  <>
                    <Badge tone="neutral" mono>
                      {selected.numQubits} qubits
                    </Badge>
                    <Badge tone="neutral" mono>
                      {selected.operations.length} ops
                    </Badge>
                    <Badge tone="neutral" mono>
                      depth {depth}
                    </Badge>
                    <Badge tone={blocked ? "danger" : "success"} mono>
                      {blocked ? "blocked" : "ready"}
                    </Badge>
                  </>
                }
              />
              <PanelBody className="space-y-3 p-3">
                <p className="text-xs leading-5 text-muted">{selected.detail}</p>

                <div className="border border-line bg-canvas/40 p-2.5">
                  <div className="flex items-center gap-1.5">
                    <Sigma className="size-3 text-accent" />
                    <span className="eyebrow">Expected outcome</span>
                  </div>
                  <p className="mt-1 text-2xs leading-4 text-muted">
                    {selected.expectation}
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="eyebrow">Operation sequence</span>
                    <span className="font-mono text-3xs text-faint">
                      applied in list order
                    </span>
                  </div>
                  <div className="scroll-area max-h-64 overflow-x-auto border border-line">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th className="w-12 text-right">#</th>
                          <th className="w-20">Gate</th>
                          <th className="w-28">Qubits</th>
                          <th className="w-28">Params (rad)</th>
                          <th>Role</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.operations.map((operation, index) => {
                          const info = gateLabel(operation.gate, gates);
                          const controlled =
                            operation.gate === "CNOT" || operation.gate === "CZ";
                          return (
                            <tr key={`${operation.gate}-${index}`}>
                              <td className="text-right font-mono text-3xs text-faint">
                                {index + 1}
                              </td>
                              <td className="font-mono text-2xs text-ink">
                                {operation.gate}
                              </td>
                              <td className="font-mono text-3xs text-muted">
                                {operation.qubits
                                  .map((qubit, position) =>
                                    controlled
                                      ? `${position === 0 ? "ctrl" : "tgt"} q${qubit}`
                                      : `q${qubit}`,
                                  )
                                  .join(" · ")}
                              </td>
                              <td className="font-mono text-3xs text-warning/90">
                                {operation.params && operation.params.length > 0
                                  ? operation.params
                                      .map((value) => formatNumber(value, 5))
                                      .join(", ")
                                  : "—"}
                              </td>
                              <td className="text-2xs text-faint">
                                {info?.description ?? "Unknown gate"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {issues.length > 0 ? (
                  <ul className="space-y-1">
                    {issues.map((issue, index) => (
                      <li
                        key={`${issue.path}-${index}`}
                        className={cn(
                          "border px-2 py-1 text-2xs",
                          issue.severity === "error"
                            ? "border-danger/30 bg-danger/5 text-danger"
                            : "border-warning/30 bg-warning/5 text-warning",
                        )}
                      >
                        {issue.path}: {issue.message}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex items-center gap-1.5 border border-success/20 bg-success/5 px-2 py-1.5 text-2xs text-success">
                    <Check className="size-3" /> Validated against the live gate
                    catalogue and backend limits.
                  </p>
                )}

                {connection.status !== "online" ? (
                  <p className="flex items-center gap-1.5 border border-danger/30 bg-danger/5 px-2 py-1.5 text-2xs text-danger">
                    <CircleAlert className="size-3" /> Backend offline. Execution
                    is disabled until /api/health responds.
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={blocked || runner.isRunning !== null}
                    loading={runner.isRunning === "execute"}
                    onClick={() => void run("execute")}
                    icon={<Play className="size-3.5" />}
                  >
                    Execute
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={blocked || runner.isRunning !== null}
                    loading={runner.isRunning === "measure"}
                    onClick={() => void run("measure")}
                    icon={<Ruler className="size-3.5" />}
                  >
                    Measure
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={load}
                    icon={<Upload className="size-3.5" />}
                  >
                    Load into workspace
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void copyJson()}
                    icon={<Copy className="size-3.5" />}
                  >
                    Copy JSON
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate("/editor")}
                    icon={<ArrowRight className="size-3.5" />}
                  >
                    Open editor
                  </Button>
                </div>
              </PanelBody>
            </Panel>

            <div className="grid gap-3 md:grid-cols-2">
              <Panel>
                <PanelHeader
                  title="Register layout"
                  eyebrow="Little-endian index"
                  icon={<Layers className="size-3.5" />}
                />
                <PanelBody className="space-y-1.5 p-3">
                  {Array.from(
                    { length: selected.numQubits },
                    (_, qubit) => selected.numQubits - 1 - qubit,
                  ).map((qubit) => {
                    const operations = selected.operations.filter((operation) =>
                      operation.qubits.includes(qubit),
                    ).length;
                    return (
                      <div
                        key={qubit}
                        className="flex items-center gap-2 border border-line bg-canvas/40 px-2 py-1"
                      >
                        <span className="w-7 font-mono text-2xs text-accent">
                          q{qubit}
                        </span>
                        <span className="flex-1 font-mono text-3xs text-faint">
                          bit weight {2 ** qubit} · label position{" "}
                          {selected.numQubits - qubit} from left
                        </span>
                        <span className="font-mono text-3xs text-muted">
                          {operations} op{operations === 1 ? "" : "s"}
                        </span>
                      </div>
                    );
                  })}
                  <p className="pt-1 text-2xs leading-4 text-faint">
                    Controlled gates use the first qubit entry as control and the
                    second as target. Measurement labels print the most
                    significant qubit first.
                  </p>
                </PanelBody>
              </Panel>

              <Panel>
                <PanelHeader
                  title="Run notes"
                  eyebrow="Backend behaviour"
                  icon={<FlaskConical className="size-3.5" />}
                />
                <PanelBody className="space-y-2 p-3 text-2xs leading-4 text-muted">
                  <p>
                    Execute returns the exact state vector. Measure samples the
                    circuit using the workspace run configuration (shots, seed,
                    noise).
                  </p>
                  <p>
                    Presets are executed against a temporary draft; the active
                    circuit is only replaced when you choose “Load into
                    workspace”.
                  </p>
                  <p className="border-t border-line pt-2 text-faint">
                    OpenQASM is not implemented. Presets are expressed directly
                    in the simulator's native JSON contract.
                  </p>
                </PanelBody>
              </Panel>
            </div>
          </div>
        ) : (
          <Panel>
            <PanelBody>
              <EmptyState
                title="Select a preset"
                description="Choose an algorithm from the library to inspect its operations and expected outcome."
              />
            </PanelBody>
          </Panel>
        )}
      </div>
    </div>
  );
}
