import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { GatesResponse, HealthResponse, RootResponse } from "@/types/api";
import type { ApiError } from "@/services/api/errors";
import { toApiError } from "@/services/api/errors";
import { fetchGates, fetchHealth, fetchRoot } from "@/services/api/endpoints";
import { useSettingsStore } from "@/store/settings";

const HEALTH_INTERVAL_MS = 15_000;

export function useApiBaseUrl(): string {
  return useSettingsStore((state) => state.apiBaseUrl);
}

export function useHealthQuery() {
  const baseUrl = useApiBaseUrl();
  return useQuery({
    queryKey: ["health", baseUrl],
    queryFn: ({ signal }) =>
      fetchHealth({ signal, silent: true, label: "Health poll" }),
    refetchInterval: HEALTH_INTERVAL_MS,
    staleTime: 5_000,
    retry: 1,
  });
}

export function useRootQuery() {
  const baseUrl = useApiBaseUrl();
  return useQuery({
    queryKey: ["root", baseUrl],
    queryFn: ({ signal }) => fetchRoot({ signal, silent: true }),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useGateCatalogueQuery() {
  const baseUrl = useApiBaseUrl();
  return useQuery({
    queryKey: ["gates", baseUrl],
    queryFn: ({ signal }) => fetchGates({ signal, silent: true }),
    staleTime: 5 * 60_000,
    retry: 2,
  });
}

export type ConnectionStatus = "online" | "offline" | "checking";

export interface ConnectionState {
  status: ConnectionStatus;
  health: HealthResponse | null;
  root: RootResponse | null;
  gates: GatesResponse | null;
  latencyMs: number | null;
  lastCheckedAt: number | null;
  error: ApiError | null;
  isRefreshing: boolean;
  refresh: () => void;
}

/** Single source of truth for connection indicators across the shell. */
export function useConnection(): ConnectionState {
  const healthQuery = useHealthQuery();
  const rootQuery = useRootQuery();
  const gatesQuery = useGateCatalogueQuery();

  const error = useMemo(() => {
    if (healthQuery.error) return toApiError(healthQuery.error);
    if (gatesQuery.error) return toApiError(gatesQuery.error);
    if (rootQuery.error) return toApiError(rootQuery.error);
    return null;
  }, [healthQuery.error, gatesQuery.error, rootQuery.error]);

  const status: ConnectionStatus = healthQuery.isPending
    ? "checking"
    : healthQuery.isError
      ? "offline"
      : healthQuery.data
        ? "online"
        : "checking";

  return {
    status,
    health: healthQuery.data?.data ?? null,
    root: rootQuery.data?.data ?? null,
    gates: gatesQuery.data?.data ?? null,
    latencyMs: healthQuery.data?.latencyMs ?? null,
    lastCheckedAt: healthQuery.dataUpdatedAt || null,
    error,
    isRefreshing: healthQuery.isFetching,
    refresh: () => {
      void healthQuery.refetch();
      void gatesQuery.refetch();
      void rootQuery.refetch();
    },
  };
}
