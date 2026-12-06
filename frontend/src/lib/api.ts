import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail =
      typeof (body as { detail?: unknown }).detail === "string"
        ? (body as { detail: string }).detail
        : `Request failed (${response.status}).`;
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}

export const queryKeys = {
  overview: (year: number, threshold: number) => ["overview", year, threshold] as const,
  explore: (query: string) => ["explore", query] as const,
  exploreMap: (query: string) => ["explore-map", query] as const,
  compare: (ids: string[]) => ["compare", ...ids] as const,
  brief: (id: string) => ["brief", id] as const,
  floodList: (query: string) => ["flood-contracts", query] as const,
  floodDossier: (contractId: string, thresholdDays: number) =>
    ["flood-dossier", contractId, thresholdDays] as const,
  budgetFlow: (query: string) => ["budget-flow", query] as const,
  budgetFlowMap: (query: string) => ["budget-flow-map", query] as const,
  budgetFlowDetail: (id: string) => ["budget-flow-detail", id] as const,
  simulator: (query: string) => ["simulator", query] as const,
  registry: () => ["registry"] as const,
  coverage: () => ["coverage"] as const,
  source: (query: string) => ["source", query] as const,
};
