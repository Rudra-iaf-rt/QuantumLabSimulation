import type { AxiosRequestConfig, AxiosResponse } from "axios";
import type {
  ExecuteRequest,
  ExecuteResponse,
  GatesResponse,
  HealthResponse,
  MeasureRequest,
  MeasureResponse,
  RootResponse,
  StepRequest,
  StepResponse,
} from "@/types/api";
import type { Timed } from "@/types/domain";
import { apiClient } from "./client";

export interface CallOptions {
  signal?: AbortSignal;
  /** Suppress transport logging for background polling. */
  silent?: boolean;
  label?: string;
  baseURL?: string;
  timeout?: number;
}

function toConfig(options: CallOptions = {}): AxiosRequestConfig {
  return {
    signal: options.signal,
    silent: options.silent,
    requestLabel: options.label,
    baseURL: options.baseURL,
    timeout: options.timeout,
  };
}

async function timed<T>(
  request: () => Promise<AxiosResponse<T>>,
): Promise<Timed<T>> {
  const startedAt = performance.now();
  const response = await request();
  return { data: response.data, latencyMs: performance.now() - startedAt };
}

/** GET / — service discovery. */
export function fetchRoot(options: CallOptions = {}): Promise<Timed<RootResponse>> {
  return timed(() =>
    apiClient.get<RootResponse>("/", toConfig({ label: "Service discovery", ...options })),
  );
}

/** GET /api/health — liveness and capability limits. */
export function fetchHealth(
  options: CallOptions = {},
): Promise<Timed<HealthResponse>> {
  return timed(() =>
    apiClient.get<HealthResponse>(
      "/api/health",
      toConfig({ label: "Health check", ...options }),
    ),
  );
}

/** GET /api/gates — the authoritative gate catalogue. */
export function fetchGates(
  options: CallOptions = {},
): Promise<Timed<GatesResponse>> {
  return timed(() =>
    apiClient.get<GatesResponse>(
      "/api/gates",
      toConfig({ label: "Gate catalogue", ...options }),
    ),
  );
}

/** POST /api/circuit/execute — final state (optionally per gate). */
export function executeCircuit(
  payload: ExecuteRequest,
  options: CallOptions = {},
): Promise<Timed<ExecuteResponse>> {
  return timed(() =>
    apiClient.post<ExecuteResponse>(
      "/api/circuit/execute",
      payload,
      toConfig({ label: "Circuit execution", ...options }),
    ),
  );
}

/** POST /api/circuit/measure — sampled counts plus the ideal distribution. */
export function measureCircuit(
  payload: MeasureRequest,
  options: CallOptions = {},
): Promise<Timed<MeasureResponse>> {
  return timed(() =>
    apiClient.post<MeasureResponse>(
      "/api/circuit/measure",
      payload,
      toConfig({ label: "Circuit measurement", ...options }),
    ),
  );
}

/** POST /api/circuit/step — state after a prefix of the operation list. */
export function stepCircuit(
  payload: StepRequest,
  options: CallOptions = {},
): Promise<Timed<StepResponse>> {
  return timed(() =>
    apiClient.post<StepResponse>(
      "/api/circuit/step",
      payload,
      toConfig({ label: "Circuit step", ...options }),
    ),
  );
}

/** Probe an arbitrary base URL without changing the saved setting. */
export function probeHealth(baseUrl: string, timeout = 8000): Promise<Timed<HealthResponse>> {
  return fetchHealth({
    baseURL: baseUrl,
    timeout,
    label: "Connection probe",
  });
}
