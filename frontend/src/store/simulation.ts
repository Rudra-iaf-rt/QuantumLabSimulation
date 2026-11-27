import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  ExecuteResponse,
  MeasureResponse,
  NoiseConfig,
  StepResponse,
} from "@/types/api";
import type { RunConfig, RunRecord, SimulationKind } from "@/types/domain";
import type { ApiError } from "@/services/api/errors";
import { MAX_SEED, MAX_SHOTS, MIN_SHOTS } from "@/utils/circuit";

export interface ResultContext {
  circuitId: string;
  circuitName: string;
  numQubits: number;
  operationCount: number;
}

export interface ResultRequestMeta {
  shots?: number;
  seed: number | null;
  noise: NoiseConfig | null;
  includeIntermediate?: boolean;
  step?: number;
}

export interface StoredResult {
  kind: SimulationKind;
  at: string;
  latencyMs: number;
  context: ResultContext;
  request: ResultRequestMeta;
  execute?: ExecuteResponse;
  measure?: MeasureResponse;
  step?: StepResponse;
}

export const DEFAULT_RUN_CONFIG: RunConfig = {
  shots: 1024,
  seed: "",
  includeIntermediate: false,
  noiseEnabled: false,
  noiseModel: "depolarizing",
  noiseProbability: 0.01,
  noiseApplyTo: "all",
  readoutError: 0,
};

export function clampProbability(value: number, max = 1): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, value));
}

/** Parse the optional seed field; returns null for "random". */
export function parseSeed(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < 0 || value > MAX_SEED) return null;
  return value;
}

export function seedIsValid(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return parseSeed(trimmed) !== null;
}

export function sanitizeRunConfig(config: RunConfig): RunConfig {
  return {
    ...config,
    shots: Math.min(MAX_SHOTS, Math.max(MIN_SHOTS, Math.round(config.shots))),
    seed: config.seed.trim(),
    noiseProbability: clampProbability(config.noiseProbability),
    readoutError: clampProbability(config.readoutError, 0.5),
  };
}

interface SimulationState {
  config: RunConfig;
  result: StoredResult | null;
  error: ApiError | null;
  stepIndex: number;
  history: RunRecord[];
  setConfig: (patch: Partial<RunConfig>) => void;
  resetConfig: () => void;
  setResult: (result: StoredResult) => void;
  setError: (error: ApiError) => void;
  clearError: () => void;
  clearResult: () => void;
  setStepIndex: (step: number) => void;
  recordRun: (record: RunRecord) => void;
  clearHistory: () => void;
  resetSession: () => void;
}

const MAX_HISTORY = 50;

export const useSimulationStore = create<SimulationState>()(
  persist(
    (set) => ({
      config: { ...DEFAULT_RUN_CONFIG },
      result: null,
      error: null,
      stepIndex: 0,
      history: [],

      setConfig: (patch) =>
        set((state) => ({ config: sanitizeRunConfig({ ...state.config, ...patch }) })),
      resetConfig: () => set({ config: { ...DEFAULT_RUN_CONFIG } }),
      setResult: (result) => set({ result, error: null }),
      setError: (error) => set({ error }),
      clearError: () => set({ error: null }),
      clearResult: () => set({ result: null, error: null, stepIndex: 0 }),
      setStepIndex: (step) => set({ stepIndex: Math.max(0, Math.round(step)) }),
      recordRun: (record) =>
        set((state) => ({
          history: [record, ...state.history].slice(0, MAX_HISTORY),
        })),
      clearHistory: () => set({ history: [] }),
      resetSession: () =>
        set({ result: null, error: null, stepIndex: 0 }),
    }),
    {
      name: "qls.simulation.v1",
      version: 1,
      partialize: (state) => ({
        config: state.config,
        history: state.history,
      }),
      merge: (persisted, current) => {
        const incoming = persisted as
          | { config?: Partial<RunConfig>; history?: RunRecord[] }
          | undefined;
        return {
          ...current,
          config: sanitizeRunConfig({
            ...DEFAULT_RUN_CONFIG,
            ...(incoming?.config ?? {}),
          }),
          history: incoming?.history ?? [],
        };
      },
    },
  ),
);
