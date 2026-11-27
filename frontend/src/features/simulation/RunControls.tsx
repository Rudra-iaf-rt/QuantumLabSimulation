import {
  ArrowRight,
  CircleStop,
  Play,
  RotateCcw,
  Ruler,
  StepBack,
  StepForward,
  Timer,
  Waves,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import type { NoiseApplyTo, NoiseModel } from "@/types/api";
import type { CircuitDraft } from "@/types/domain";
import { useSimulationRunner } from "./useSimulationRunner";
import { useGateCatalogueQuery } from "@/hooks/useBackend";
import {
  seedIsValid,
  useSimulationStore,
} from "@/store/simulation";
import { logEntry } from "@/store/console";
import { toast } from "@/store/toasts";
import {
  MAX_OPERATIONS,
  MAX_SEED,
  MAX_SHOTS,
  hasBlockingIssues,
  validateCircuit,
} from "@/utils/circuit";
import { cn } from "@/utils/cn";
import {
  formatDuration,
  formatInteger,
  formatPercent,
} from "@/utils/format";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, NumberStepper, Select, TextInput, Toggle } from "@/components/ui/Field";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/Panel";
import { StatusDot } from "@/components/ui/StatusDot";
import { Tooltip } from "@/components/ui/Tooltip";
import { Kbd } from "@/components/ui/Misc";

export interface RunControlsProps {
  draft: CircuitDraft;
  online: boolean;
  onViewResults: () => void;
}

const NOISE_MODELS: Array<{ value: NoiseModel; label: string }> = [
  { value: "depolarizing", label: "Depolarizing" },
  { value: "bit_flip", label: "Bit flip" },
  { value: "phase_flip", label: "Phase flip" },
  { value: "amplitude_damping", label: "Amplitude damping" },
];

const NOISE_TARGETS: Array<{ value: NoiseApplyTo; label: string }> = [
  { value: "all", label: "All gates" },
  { value: "single_qubit", label: "Single-qubit gates" },
  { value: "two_qubit", label: "Two-qubit gates" },
];

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest(".monaco-editor")) return true;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function RunControls({ draft, online, onViewResults }: RunControlsProps) {
  const gatesQuery = useGateCatalogueQuery();
  const gates = gatesQuery.data?.data.gates ?? [];
  const config = useSimulationStore((state) => state.config);
  const setConfig = useSimulationStore((state) => state.setConfig);
  const result = useSimulationStore((state) => state.result);
  const error = useSimulationStore((state) => state.error);
  const clearError = useSimulationStore((state) => state.clearError);
  const resetSession = useSimulationStore((state) => state.resetSession);
  const stepIndex = useSimulationStore((state) => state.stepIndex);
  const setStepIndex = useSimulationStore((state) => state.setStepIndex);
  const runner = useSimulationRunner();

  const issues = validateCircuit(draft, gates);
  const blocking = issues.filter((issue) => issue.severity === "error");
  const warnings = issues.filter((issue) => issue.severity === "warning");
  const blocked = !online || gates.length === 0 || hasBlockingIssues(issues);
  const busy = runner.isRunning !== null;
  const seedValid = seedIsValid(config.seed);
  const operations = draft.operations.length;
  const step = Math.min(stepIndex, operations);

  useEffect(() => {
    if (stepIndex > operations) setStepIndex(operations);
  }, [operations, stepIndex, setStepIndex]);

  const execute = useCallback(async () => {
    await runner.run("execute");
  }, [runner]);

  const measure = useCallback(async () => {
    await runner.run("measure");
  }, [runner]);

  const stepTo = useCallback(
    async (target: number) => {
      await runner.run("step", { step: target });
    },
    [runner],
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key !== "Enter") return;
      if (isTextEntry(event.target)) return;
      if (blocked || busy || !seedValid) return;
      event.preventDefault();
      if (event.shiftKey) void measure();
      else void execute();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [blocked, busy, seedValid, execute, measure]);

  const reset = () => {
    resetSession();
    logEntry({
      level: "info",
      message: "Execution session reset",
      detail: "Result, error and step position cleared. Circuit unchanged.",
    });
    toast({
      level: "info",
      title: "Session reset",
      message: "Circuit operations were kept; execution state was cleared.",
    });
  };

  const blockedReason = !online
    ? "Backend link offline"
    : gates.length === 0
      ? "Gate catalogue unavailable"
      : blocking[0]?.message;

  const topProbability = useMemo(() => {
    if (!result) return null;
    if (result.execute) {
      return result.execute.final_state.probabilities[0] ?? null;
    }
    if (result.step) return result.step.state.probabilities[0] ?? null;
    if (result.measure) return result.measure.probabilities[0] ?? null;
    return null;
  }, [result]);

  const canStepForward = step < operations;
  const canStepBack = step > 0;

  return (
    <Panel className="shrink-0 border-x-0 border-b-0">
      <PanelHeader
        title="Simulation control"
        eyebrow="POST /api/circuit/{execute,measure,step}"
        icon={<Play className="size-3.5" />}
        actions={
          <>
            <span className="hidden items-center gap-1 font-mono text-3xs text-faint sm:inline-flex">
              <Kbd>Ctrl</Kbd>+<Kbd>↵</Kbd> run
            </span>
            <Button
              variant="ghost"
              size="xs"
              disabled={!result}
              onClick={onViewResults}
              icon={<ArrowRight className="size-3" />}
            >
              Results
            </Button>
          </>
        }
      />
      <PanelBody className="space-y-2 p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Tooltip
            content={
              blocked
                ? `Run disabled: ${blockedReason}`
                : "Execute the full circuit (Ctrl+Enter)"
            }
          >
            <Button
              variant="primary"
              size="sm"
              disabled={blocked || busy || !seedValid}
              loading={runner.isRunning === "execute"}
              onClick={() => void execute()}
              icon={<Play className="size-3.5" />}
            >
              Run
            </Button>
          </Tooltip>
          <Tooltip
            content={
              blocked
                ? `Measure disabled: ${blockedReason}`
                : `Sample ${formatInteger(config.shots)} shots (Ctrl+Shift+Enter)`
            }
          >
            <Button
              variant="secondary"
              size="sm"
              disabled={blocked || busy || !seedValid}
              loading={runner.isRunning === "measure"}
              onClick={() => void measure()}
              icon={<Ruler className="size-3.5" />}
            >
              Measure
            </Button>
          </Tooltip>

          <span className="mx-1 h-5 w-px bg-line" />

          <div className="flex items-stretch border border-line bg-canvas/50">
            <Tooltip content="Step back one operation">
              <button
                type="button"
                aria-label="Step back"
                disabled={!online || busy || !canStepBack || !seedValid}
                onClick={() => void stepTo(step - 1)}
                className="flex w-7 items-center justify-center border-r border-line text-faint transition-colors hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
              >
                <StepBack className="size-3.5" />
              </button>
            </Tooltip>
            <span className="flex min-w-16 items-center justify-center gap-1 px-1.5 font-mono text-3xs text-muted">
              step
              <span className="text-ink">{step}</span>
              <span className="text-faint">/{operations}</span>
            </span>
            <Tooltip content="Apply the next operation">
              <button
                type="button"
                aria-label="Step forward"
                disabled={
                  !online || busy || !canStepForward || !seedValid
                }
                onClick={() => void stepTo(step + 1)}
                className="flex w-7 items-center justify-center border-l border-line text-faint transition-colors hover:bg-raised hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
              >
                <StepForward className="size-3.5" />
              </button>
            </Tooltip>
          </div>

          <Tooltip content="Clear the last result and step position">
            <Button
              variant="ghost"
              size="sm"
              onClick={reset}
              disabled={busy}
              icon={<RotateCcw className="size-3.5" />}
            >
              Reset
            </Button>
          </Tooltip>

          {runner.isRunning ? (
            <Button
              variant="danger"
              size="sm"
              onClick={runner.cancel}
              icon={<CircleStop className="size-3.5" />}
            >
              Cancel
            </Button>
          ) : null}

          <div className="ml-auto flex flex-wrap items-center gap-1.5 font-mono text-3xs text-faint">
            <Badge tone={online ? "success" : "danger"} mono>
              {online ? "online" : "offline"}
            </Badge>
            <span>{formatInteger(config.shots)} shots</span>
            <span>·</span>
            <span>seed {config.seed.trim() || "random"}</span>
            <span>·</span>
            <span>{config.noiseEnabled ? config.noiseModel : "ideal"}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-line pt-2 sm:grid-cols-4 xl:grid-cols-8">
          <Field label="Shots" htmlFor="run-shots">
            <NumberStepper
              id="run-shots"
              ariaLabel="Measurement shots"
              value={config.shots}
              min={1}
              max={MAX_SHOTS}
              step={100}
              onChange={(shots) => setConfig({ shots })}
            />
          </Field>
          <Field
            label="Seed"
            htmlFor="run-seed"
            error={
              seedValid
                ? undefined
                : `0 … ${MAX_SEED} or empty for random`
            }
          >
            <TextInput
              id="run-seed"
              value={config.seed}
              inputMode="numeric"
              placeholder="random"
              spellCheck={false}
              aria-invalid={!seedValid || undefined}
              onChange={(event) => setConfig({ seed: event.target.value })}
              className={cn(
                "h-8",
                !seedValid && "border-danger/70 focus:border-danger",
              )}
            />
          </Field>
          <div className="flex items-end pb-1">
            <Toggle
              checked={config.includeIntermediate}
              onChange={(includeIntermediate) =>
                setConfig({ includeIntermediate })
              }
              label="Intermediate states"
              description="Execute only"
            />
          </div>
          <div className="flex items-end pb-1">
            <Toggle
              checked={config.noiseEnabled}
              onChange={(noiseEnabled) => setConfig({ noiseEnabled })}
              label="Noise model"
              description="Stochastic channel"
            />
          </div>

          {config.noiseEnabled ? (
            <>
              <Field label="Noise type" htmlFor="noise-model">
                <Select
                  id="noise-model"
                  value={config.noiseModel}
                  onChange={(event) =>
                    setConfig({ noiseModel: event.target.value as NoiseModel })
                  }
                  className="h-8"
                >
                  {NOISE_MODELS.map((model) => (
                    <option key={model.value} value={model.value}>
                      {model.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Apply to" htmlFor="noise-target">
                <Select
                  id="noise-target"
                  value={config.noiseApplyTo}
                  onChange={(event) =>
                    setConfig({
                      noiseApplyTo: event.target.value as NoiseApplyTo,
                    })
                  }
                  className="h-8"
                >
                  {NOISE_TARGETS.map((target) => (
                    <option key={target.value} value={target.value}>
                      {target.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Error probability"
                htmlFor="noise-probability"
                hint={`${formatPercent(config.noiseProbability, 2)} per gate/qubit`}
              >
                <TextInput
                  id="noise-probability"
                  type="number"
                  min={0}
                  max={1}
                  step={0.01}
                  value={config.noiseProbability}
                  onChange={(event) =>
                    setConfig({ noiseProbability: Number(event.target.value) })
                  }
                  className="h-8"
                />
              </Field>
              <Field
                label="Readout error"
                htmlFor="readout-error"
                hint="Measure only · 0 … 0.5"
              >
                <TextInput
                  id="readout-error"
                  type="number"
                  min={0}
                  max={0.5}
                  step={0.01}
                  value={config.readoutError}
                  onChange={(event) =>
                    setConfig({ readoutError: Number(event.target.value) })
                  }
                  className="h-8"
                />
              </Field>
            </>
          ) : (
            <div className="col-span-2 flex items-center gap-2 border border-line/60 bg-canvas/30 px-2 py-1 text-2xs text-faint sm:col-span-4 xl:col-span-4">
              <Waves className="size-3" />
              Ideal execution. Enable the noise model to configure state noise
              and readout error.
            </div>
          )}
        </div>

        {!online ? (
          <div className="border border-danger/30 bg-danger/5 px-2 py-1.5 text-2xs text-danger">
            Backend offline. Simulation actions are disabled until GET
            /api/health succeeds.
          </div>
        ) : blocking.length > 0 ? (
          <div className="border border-danger/30 bg-danger/5 px-2 py-1.5 text-2xs text-danger">
            <span className="font-mono uppercase">blocked</span> ·{" "}
            {blocking[0]?.message}
            {blocking.length > 1 ? ` (+${blocking.length - 1} more)` : ""}
          </div>
        ) : warnings.length > 0 ? (
          <div className="border border-warning/30 bg-warning/5 px-2 py-1.5 text-2xs text-warning">
            {warnings[0]?.message}
          </div>
        ) : null}

        {!seedValid ? (
          <div className="border border-danger/30 bg-danger/5 px-2 py-1.5 text-2xs text-danger">
            Seed must be an integer in 0 … {MAX_SEED}, or empty for a random
            seed. Runs are disabled until corrected.
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start justify-between gap-2 border border-danger/40 bg-danger/10 px-2 py-1.5">
            <div className="min-w-0">
              <div className="font-mono text-2xs text-danger">
                {error.status ? `HTTP ${error.status} · ` : ""}
                {error.errorType}
              </div>
              <p className="mt-0.5 text-2xs leading-4 text-muted">
                {error.message}
              </p>
              {error.details.length > 0 ? (
                <p className="mt-0.5 font-mono text-3xs leading-4 text-danger/80">
                  {error.details[0]}
                  {error.details.length > 1
                    ? ` (+${error.details.length - 1})`
                    : ""}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={clearError}
              className="text-faint hover:text-ink"
            >
              <X className="size-3" />
            </button>
          </div>
        ) : result ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border border-accent/25 bg-accent/[0.04] px-2 py-1.5 text-2xs">
            <span className="flex items-center gap-1.5">
              <StatusDot tone="accent" />
              <Badge tone="accent" mono>
                {result.kind}
              </Badge>
            </span>
            <span className="font-mono text-3xs text-faint">
              {result.context.circuitName} · {result.context.numQubits}q ·{" "}
              {result.context.operationCount} ops
            </span>
            <span className="flex items-center gap-1 font-mono text-3xs text-faint">
              <Timer className="size-3" />
              {formatDuration(result.latencyMs)}
            </span>
            {topProbability ? (
              <span className="font-mono text-3xs text-muted">
                peak |{topProbability.state}⟩ ·{" "}
                <span className="text-accent">
                  {formatPercent(topProbability.probability, 2)}
                </span>
              </span>
            ) : null}
            {result.measure ? (
              <span className="font-mono text-3xs text-muted">
                {formatInteger(result.measure.shots)} shots · most frequent{" "}
                {result.measure.most_frequent ?? "—"}
              </span>
            ) : null}
            {result.step ? (
              <span className="font-mono text-3xs text-muted">
                step {result.step.step}/{result.context.operationCount}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onViewResults}
              className="ml-auto inline-flex items-center gap-1 text-2xs text-accent hover:underline"
            >
              Inspect <ArrowRight className="size-3" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between border border-line bg-canvas/30 px-2 py-1.5 font-mono text-3xs text-faint">
            <span>
              ready · {operations}/{MAX_OPERATIONS} operations ·{" "}
              {draft.numQubits} qubits
            </span>
            <Link to="/docs" className="text-accent hover:underline">
              API contract
            </Link>
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}
