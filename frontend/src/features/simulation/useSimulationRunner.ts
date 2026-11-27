import axios from "axios";
import { useCallback, useRef, useState } from "react";
import type {
  ExecuteResponse,
  MeasureResponse,
  NoiseConfig,
  StepResponse,
} from "@/types/api";
import type {
  CircuitDraft,
  RunConfig,
  SimulationKind,
} from "@/types/domain";
import type { StoredResult } from "@/store/simulation";
import { useGateCatalogueQuery } from "@/hooks/useBackend";
import {
  ApiError,
  executeCircuit,
  measureCircuit,
  stepCircuit,
  toApiError,
} from "@/services/api";
import { useCircuitStore } from "@/store/circuit";
import { logEntry } from "@/store/console";
import {
  parseSeed,
  sanitizeRunConfig,
  seedIsValid,
  useSimulationStore,
} from "@/store/simulation";
import { toast } from "@/store/toasts";
import {
  hasBlockingIssues,
  toCircuitDefinition,
  validateCircuit,
} from "@/utils/circuit";
import { formatDuration, formatInteger } from "@/utils/format";
import { createId } from "@/utils/id";

export interface RunOptions {
  /** Override the active circuit (used by algorithms and the JSON editor). */
  draft?: CircuitDraft;
  /** Per-run overrides of the persisted configuration. */
  config?: Partial<RunConfig>;
  /** Explicit step target for kind === "step". */
  step?: number;
}

export interface SimulationRunner {
  run: (kind: SimulationKind, options?: RunOptions) => Promise<StoredResult | null>;
  isRunning: SimulationKind | null;
  cancel: () => void;
}

function buildNoise(config: RunConfig): NoiseConfig | null {
  if (!config.noiseEnabled) return null;
  return {
    model: config.noiseModel,
    probability: config.noiseProbability,
    apply_to: config.noiseApplyTo,
    readout_error: config.readoutError,
  };
}

export function useSimulationRunner(): SimulationRunner {
  const activeCircuit = useCircuitStore(
    (state) => state.circuits[state.activeCircuitId],
  );
  const gatesQuery = useGateCatalogueQuery();
  const [running, setRunning] = useState<SimulationKind | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(null);
  }, []);

  const run = useCallback(
    async (
      kind: SimulationKind,
      options: RunOptions = {},
    ): Promise<StoredResult | null> => {
      if (abortRef.current) {
        toast({
          level: "warning",
          title: "Simulation already running",
          message: "Cancel the active request before starting another.",
        });
        return null;
      }

      const draft = options.draft ?? activeCircuit;
      if (!draft) {
        toast({
          level: "error",
          title: "No active circuit",
          message: "Create or select a circuit before running the simulator.",
        });
        return null;
      }

      const gates = gatesQuery.data?.data.gates ?? [];
      if (gates.length === 0) {
        toast({
          level: "error",
          title: "Gate catalogue unavailable",
          message:
            "The simulator API did not return a gate catalogue. Check the backend connection and retry.",
        });
        return null;
      }

      const baseConfig = useSimulationStore.getState().config;
      const config = sanitizeRunConfig({ ...baseConfig, ...options.config });
      const issues = validateCircuit(draft, gates);

      if (!seedIsValid(config.seed)) {
        const message = `Seed must be an integer between 0 and ${2 ** 32 - 1}, or empty for random.`;
        const error = new ApiError({
          message,
          errorType: "client_validation",
          details: [message],
        });
        useSimulationStore.getState().setError(error);
        logEntry({ level: "validation", message: "Run blocked", detail: message });
        toast({ level: "error", title: "Invalid seed", message });
        return null;
      }

      if (hasBlockingIssues(issues)) {
        const errors = issues.filter((issue) => issue.severity === "error");
        const error = new ApiError({
          message: `Circuit validation failed with ${errors.length} error${
            errors.length === 1 ? "" : "s"
          }.`,
          errorType: "circuit_validation",
          details: errors.map((issue) => `${issue.path}: ${issue.message}`),
        });
        useSimulationStore.getState().setError(error);
        errors.slice(0, 6).forEach((issue) => {
          logEntry({
            level: "validation",
            message: `${issue.path} · ${issue.message}`,
          });
        });
        toast({
          level: "error",
          title: "Circuit validation failed",
          message: errors[0]?.message ?? "Fix the highlighted issues and retry.",
        });
        return null;
      }

      const definition = toCircuitDefinition(draft);
      const seed = parseSeed(config.seed);
      const noise = buildNoise(config);
      const stepTarget =
        kind === "step"
          ? Math.min(
              draft.operations.length,
              Math.max(
                0,
                Math.round(options.step ?? useSimulationStore.getState().stepIndex),
              ),
            )
          : undefined;

      const controller = new AbortController();
      abortRef.current = controller;
      setRunning(kind);
      useSimulationStore.getState().clearError();

      const startedAt = performance.now();
      try {
        let stored: StoredResult;

        if (kind === "execute") {
          const result = await executeCircuit(
            {
              circuit: definition,
              include_intermediate: config.includeIntermediate,
              seed,
              noise,
            },
            { signal: controller.signal, label: "Execute circuit" },
          );
          const response: ExecuteResponse = result.data;
          stored = {
            kind,
            at: new Date().toISOString(),
            latencyMs: result.latencyMs,
            context: {
              circuitId: draft.id,
              circuitName: draft.name,
              numQubits: draft.numQubits,
              operationCount: draft.operations.length,
            },
            request: {
              seed,
              noise,
              includeIntermediate: config.includeIntermediate,
            },
            execute: response,
          };
          logEntry({
            level: "success",
            message: `State vector ready · ${response.num_qubits} qubits · ${response.operations_applied} operations`,
            detail: `norm ${response.final_state.norm.toFixed(6)} · engine ${response.execution_time_ms.toFixed(3)} ms · ${
              response.final_state.probabilities.length
            } non-zero basis states${response.noise_applied ? " · noise applied" : ""}`,
            durationMs: result.latencyMs,
          });
          toast({
            level: "success",
            title: "Execution complete",
            message: `${response.num_qubits} qubits · ${response.operations_applied} operations · ${formatDuration(result.latencyMs)}`,
          });
        } else if (kind === "measure") {
          const result = await measureCircuit(
            {
              circuit: definition,
              shots: config.shots,
              seed,
              noise,
            },
            { signal: controller.signal, label: "Measure circuit" },
          );
          const response: MeasureResponse = result.data;
          stored = {
            kind,
            at: new Date().toISOString(),
            latencyMs: result.latencyMs,
            context: {
              circuitId: draft.id,
              circuitName: draft.name,
              numQubits: draft.numQubits,
              operationCount: draft.operations.length,
            },
            request: { shots: response.shots, seed, noise },
            measure: response,
          };
          logEntry({
            level: "success",
            message: `Measurement complete · ${formatInteger(response.shots)} shots · most frequent ${response.most_frequent ?? "—"}`,
            detail: `ideal states ${response.probabilities.length} · observed states ${Object.keys(response.counts).length} · readout error ${(response.readout_error * 100).toFixed(2)}%${response.noise_applied ? " · state noise applied" : ""}`,
            durationMs: result.latencyMs,
          });
          toast({
            level: "success",
            title: "Measurement complete",
            message: `${formatInteger(response.shots)} shots · ${response.most_frequent ?? "—"} most frequent`,
          });
        } else {
          const step = stepTarget ?? 0;
          const result = await stepCircuit(
            { circuit: definition, step, seed, noise },
            { signal: controller.signal, label: `Step ${step}` },
          );
          const response: StepResponse = result.data;
          stored = {
            kind,
            at: new Date().toISOString(),
            latencyMs: result.latencyMs,
            context: {
              circuitId: draft.id,
              circuitName: draft.name,
              numQubits: draft.numQubits,
              operationCount: draft.operations.length,
            },
            request: { seed, noise, step: response.step },
            step: response,
          };
          useSimulationStore.getState().setStepIndex(response.step);
          logEntry({
            level: "success",
            message: `Step ${response.step}/${draft.operations.length} · ${
              response.applied_operation
                ? `${response.applied_operation.gate} on ${(response.applied_operation.qubits ?? []).join(", ")}`
                : "initial state"
            }`,
            detail: `next ${response.next_operation?.gate ?? "end of circuit"} · engine ${result.latencyMs.toFixed(3)} ms`,
            durationMs: result.latencyMs,
          });
        }

        useSimulationStore.getState().setResult(stored);
        useSimulationStore.getState().recordRun({
          id: createId("run"),
          kind,
          circuitName: draft.name,
          numQubits: draft.numQubits,
          operations: draft.operations.length,
          status: "success",
          durationMs: stored.latencyMs,
          at: stored.at,
        });
        return stored;
      } catch (error) {
        if (axios.isCancel(error)) {
          logEntry({
            level: "info",
            message: `Request cancelled · ${kind}`,
            durationMs: performance.now() - startedAt,
          });
          return null;
        }
        const apiError = toApiError(error);
        useSimulationStore.getState().setError(apiError);
        useSimulationStore.getState().recordRun({
          id: createId("run"),
          kind,
          circuitName: draft.name,
          numQubits: draft.numQubits,
          operations: draft.operations.length,
          status: "error",
          durationMs: performance.now() - startedAt,
          at: new Date().toISOString(),
          message: apiError.message,
        });
        logEntry({
          level: "error",
          message: `${kind} failed · ${apiError.message}`,
          detail: apiError.details.join("\n") || undefined,
          status: apiError.status ?? undefined,
        });
        toast({
          level: "error",
          title: `${kind === "execute" ? "Execution" : kind === "measure" ? "Measurement" : "Step"} failed`,
          message: apiError.message,
        });
        return null;
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setRunning(null);
        }
      }
    },
    [activeCircuit, gatesQuery.data],
  );

  return { run, isRunning: running, cancel };
}
