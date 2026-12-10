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

export class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail =
      typeof (body as { detail?: unknown }).detail === "string"
        ? (body as { detail: string }).detail
        : `Request failed (${response.status}).`;
    throw new HttpError(detail, response.status);
  }
  return response.json() as Promise<T>;
}

export function infrastructureQuery(search: string): string {
  const params = new URLSearchParams(search);
  const page = params.get("record_page");
  params.delete("record_page");
  if (page) params.set("page", page);
  return params.toString();
}

export const queryKeys = {
  overview: (year: number, threshold: number) => ["overview", year, threshold] as const,
  explore: (query: string) => ["explore", query] as const,
  exploreMap: (query: string) => ["explore-map", query] as const,
  compare: (ids: string[]) => ["compare", ...ids] as const,
  brief: (id: string) => ["brief", id] as const,
  infrastructure: (query: string) => ["public-infrastructure", query] as const,
  floodList: (query: string) => ["flood-contracts", query] as const,
  floodDossier: (contractId: string, thresholdDays: number) =>
    ["flood-dossier", contractId, thresholdDays] as const,
  nationalBudgetList: (query: string) => ["national-budget-cases", query] as const,
  nationalBudgetCase: (caseId: string) => ["national-budget-case", caseId] as const,
  nationalBudgetDiscover: (query: string) => ["national-budget-discover", query] as const,
  nationalBudgetDiscoverDetail: (query: string) => ["national-budget-discover-detail", query] as const,
  railSimulator: (slots: number, policy: string) => ["rail-simulator", slots, policy] as const,
  budgetFlow: (query: string) => ["budget-flow", query] as const,
  budgetFlowMap: (query: string) => ["budget-flow-map", query] as const,
  budgetFlowDetail: (id: string) => ["budget-flow-detail", id] as const,
  simulator: (query: string) => ["simulator", query] as const,
  registry: () => ["registry"] as const,
  coverage: () => ["coverage"] as const,
  source: (query: string) => ["source", query] as const,
};
