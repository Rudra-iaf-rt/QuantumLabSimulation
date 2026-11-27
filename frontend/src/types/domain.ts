import type {
  BasisStateProbability,
  CircuitDefinition,
  GateInfo,
  GateOperation,
  NoiseConfig,
} from "@/types/api";

export interface CircuitOperation {
  id: string;
  gate: string;
  qubits: number[];
  params: number[];
}

export interface CircuitDraft {
  id: string;
  name: string;
  numQubits: number;
  operations: CircuitOperation[];
  createdAt: string;
  updatedAt: string;
}

export type SimulationKind = "execute" | "measure" | "step";

export interface RunRecord {
  id: string;
  kind: SimulationKind;
  circuitName: string;
  numQubits: number;
  operations: number;
  status: "success" | "error";
  durationMs: number;
  at: string;
  message?: string;
}

export type LogLevel =
  | "info"
  | "success"
  | "warning"
  | "error"
  | "request"
  | "validation";

export interface LogEntry {
  id: string;
  at: string;
  level: LogLevel;
  message: string;
  detail?: string;
  method?: string;
  url?: string;
  status?: number;
  durationMs?: number;
}

export interface RunConfig {
  shots: number;
  seed: string;
  includeIntermediate: boolean;
  noiseEnabled: boolean;
  noiseModel: NoiseConfig["model"];
  noiseProbability: number;
  noiseApplyTo: NonNullable<NoiseConfig["apply_to"]>;
  readoutError: number;
}

export interface ToastMessage {
  id: string;
  level: "info" | "success" | "warning" | "error";
  title: string;
  message?: string;
}

export interface ValidationIssue {
  path: string;
  message: string;
  severity: "error" | "warning";
}

/**
 * Client-normalised circuit definition.
 *
 * The generated OpenAPI schema marks `operations`, `qubits` and `params` as
 * optional because the backend supplies defaults. Every definition the
 * workstation parses or builds is normalised to these required collections
 * before it reaches validation or execution.
 */
export interface NormalizedGateOperation {
  gate: string;
  qubits: number[];
  params: number[];
}

export interface NormalizedCircuitDefinition {
  name?: string;
  num_qubits: number;
  operations: NormalizedGateOperation[];
}

export type ResultTab = "distribution" | "state" | "measurement" | "trace";

export interface Timed<T> {
  data: T;
  latencyMs: number;
}

export type { BasisStateProbability, CircuitDefinition, GateInfo, GateOperation };
