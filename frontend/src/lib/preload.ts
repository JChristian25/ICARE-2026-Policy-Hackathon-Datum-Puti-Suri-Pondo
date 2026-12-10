import { fetchJson, infrastructureQuery, queryClient, queryKeys } from "./api";
import { isFloodReview } from "./router";

export interface PreloadProgress {
  loaded: number;
  total: number;
  ratio: number;
  essentialRatio: number;
  essentialDone: boolean;
  label: string;
  done: boolean;
}

interface PreloadTask {
  id: string;
  label: string;
  essential?: boolean;
  run: () => Promise<unknown>;
}

const BACKGROUND_WARM_IDS = new Set([
  "overview-2024",
  "agenda-2024",
  "flood-contracts",
]);

function essentialIdsForPath(pathname: string, params: URLSearchParams): Set<string> {
  const ids = new Set<string>(["fonts"]);
  if (pathname === "/decision-overview") {
    ids.add("national-budget-cases");
  } else if (pathname === "/explore" || pathname === "/agenda") {
    ids.add("agenda-2024");
  } else if (isFloodReview(pathname, params)) {
    ids.add("flood-contracts");
  } else if (pathname === "/infrastructure" && !params.has("contract")) {
    ids.add("public-infrastructure");
  } else if (pathname === "/simulator") {
    ids.add("simulator-default");
  } else if (pathname === "/fiscal-context" || pathname === "/budget-flow") {
    ids.add("budget-flow");
  } else if (pathname === "/data-methods" || pathname === "/coverage") {
    ids.add("coverage");
  } else if (pathname === "/sources") {
    ids.add("registry");
  }
  return ids;
}

function buildTasks(): PreloadTask[] {
  const params =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const pathname =
    typeof window !== "undefined" ? window.location.pathname : "/";
  const essentialIds = essentialIdsForPath(pathname, params);
  const catalogQuery = infrastructureQuery(params.toString());

  const tasks: PreloadTask[] = [
    {
      id: "national-budget-cases",
      label: "Loading documented national budget cases…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.nationalBudgetList(""),
          queryFn: ({ signal }) => fetchJson("/api/national-budget/cases", signal),
        }),
    },
    {
      id: "overview-2024",
      label: "Loading LDRRMF screening baseline…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.overview(2024, 50),
          queryFn: ({ signal }) =>
            fetchJson("/api/overview?year=2024&threshold=50", signal),
        }),
    },
    {
      id: "agenda-2024",
      label: "Loading LGU priority rankings…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.explore("year=2024"),
          queryFn: ({ signal }) => fetchJson("/api/agenda?year=2024", signal),
        }),
    },
    {
      id: "budget-flow",
      label: "Loading DBM fiscal allotment records…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.budgetFlow(""),
          queryFn: ({ signal }) => fetchJson("/api/budget-flow?", signal),
        }),
    },
    {
      id: "coverage",
      label: "Loading multi-period coverage matrix…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.coverage(),
          queryFn: ({ signal }) => fetchJson("/api/coverage", signal),
        }),
    },
    {
      id: "registry",
      label: "Loading supplemental source registry…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.registry(),
          queryFn: ({ signal }) => fetchJson("/api/registry", signal),
        }),
    },
    {
      id: "fonts",
      label: "Preparing workspace typography…",
      run: () =>
        typeof document !== "undefined" && "fonts" in document
          ? document.fonts.ready.catch(() => undefined)
          : Promise.resolve(),
    },
    {
      id: "public-infrastructure",
      label: "Loading public infrastructure records…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.infrastructure(catalogQuery),
          queryFn: ({ signal }) => fetchJson(`/api/infrastructure?${catalogQuery}`, signal),
        }),
    },
    {
      id: "flood-contracts",
      label: "Loading DPWH flood-control contracts…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.floodList(""),
          queryFn: ({ signal }) => fetchJson("/api/flood-contracts?", signal),
        }),
    },
    {
      id: "simulator-default",
      label: "Preparing policy simulator models…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.simulator(
            "year=2024&threshold=50&years_required=2&basis=gap_php&capacity=25&target_utilization=60&recovery_scope=top_n&threshold_days=90&price_iqr_mult=1.5",
          ),
          queryFn: ({ signal }) =>
            fetchJson(
              "/api/simulator?year=2024&threshold=50&years_required=2&basis=gap_php&capacity=25&target_utilization=60&recovery_scope=top_n&threshold_days=90&price_iqr_mult=1.5",
              signal,
            ),
        }),
    },
  ];

  const tagged = tasks
    .map((task) => ({
      ...task,
      essential: essentialIds.has(task.id),
    }))
    .filter((task) => task.essential || BACKGROUND_WARM_IDS.has(task.id));
  return [
    ...tagged.filter((task) => task.essential),
    ...tagged.filter((task) => !task.essential),
  ];
}

type Listener = (state: PreloadProgress) => void;

let preloadStarted = false;
let currentState: PreloadProgress = {
  loaded: 0,
  total: 1,
  ratio: 0,
  essentialRatio: 0,
  essentialDone: false,
  label: "Initializing TATAG-PONDO datasets…",
  done: false,
};
const listeners = new Set<Listener>();

function emit(next: PreloadProgress) {
  currentState = next;
  for (const listener of listeners) {
    listener(currentState);
  }
}

/**
 * Prefetch core TATAG-PONDO datasets in two phases: active-route essential
 * data first, then lightweight sequential background warm-up after an idle
 * pause (cancelled immediately on client navigation so live clicks never wait).
 */
export function startDatasetPreload(): PreloadProgress {
  if (preloadStarted) return currentState;
  preloadStarted = true;

  const tasks = buildTasks();
  const essentialTasks = tasks.filter((task) => task.essential);
  const backgroundTasks = tasks.filter((task) => !task.essential);
  const total = tasks.length;
  const essentialTotal = essentialTasks.length;
  let loaded = 0;
  let essentialLoaded = 0;

  emit({
    loaded: 0,
    total,
    ratio: total > 0 ? 0 : 1,
    essentialRatio: essentialTotal === 0 ? 1 : 0,
    essentialDone: essentialTotal === 0,
    label: essentialTasks[0]?.label ?? tasks[0]?.label ?? "Loading datasets…",
    done: total === 0,
  });

  const pending = new Set(tasks.map((task) => task.id));
  let backgroundCancelled = false;

  const bootAbort =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const markBootNavigation = () => {
    backgroundCancelled = true;
    bootAbort?.abort();
  };
  if (typeof window !== "undefined") {
    const opts = bootAbort
      ? { once: true, signal: bootAbort.signal }
      : { once: true };
    window.addEventListener("suri:location", markBootNavigation, opts);
    window.addEventListener("popstate", markBootNavigation, opts);
  }

  const runPhases = async () => {
    await Promise.all(
      essentialTasks.map(async (task) => {
        try {
          await task.run();
        } catch {
          // Individual dataset failures are handled by each view's ErrorState/refetch.
        } finally {
          loaded += 1;
          essentialLoaded += 1;
          pending.delete(task.id);
          const nextEssential = essentialTasks.find((candidate) =>
            pending.has(candidate.id),
          );
          const essentialDone = essentialLoaded >= essentialTotal;
          const done =
            essentialDone && (backgroundTasks.length === 0 || backgroundCancelled);
          emit({
            loaded,
            total,
            ratio: total > 0 ? loaded / total : 1,
            essentialRatio:
              essentialTotal > 0 ? essentialLoaded / essentialTotal : 1,
            essentialDone,
            label: done
              ? "Workspace ready"
              : essentialDone
                ? "Workspace ready · warming background data…"
                : nextEssential?.label ?? "Finalizing datasets…",
            done,
          });
        }
      }),
    );

    bootAbort?.abort();
    if (typeof window !== "undefined") {
      window.removeEventListener("suri:location", markBootNavigation);
      window.removeEventListener("popstate", markBootNavigation);
    }

    if (backgroundTasks.length === 0 || backgroundCancelled) {
      if (!currentState.done) {
        emit({
          ...currentState,
          essentialRatio: 1,
          essentialDone: true,
          label: "Workspace ready",
          done: true,
        });
      }
      return;
    }

    let idleTimer: number | undefined;
    const bgAbort =
      typeof AbortController !== "undefined" ? new AbortController() : null;

    const cancelBackground = () => {
      if (backgroundCancelled) return;
      backgroundCancelled = true;
      if (idleTimer !== undefined && typeof window !== "undefined") {
        window.clearTimeout(idleTimer);
        idleTimer = undefined;
      }
      bgAbort?.abort();
      emit({
        ...currentState,
        essentialRatio: 1,
        essentialDone: true,
        label: "Workspace ready",
        done: true,
      });
    };

    if (typeof window !== "undefined") {
      const opts = bgAbort
        ? { once: true, signal: bgAbort.signal }
        : { once: true };
      window.addEventListener("suri:location", cancelBackground, opts);
      window.addEventListener("popstate", cancelBackground, opts);
    }

    const runBackgroundSequentially = async () => {
      idleTimer = undefined;
      try {
        for (const task of backgroundTasks) {
          if (backgroundCancelled) break;
          try {
            await task.run();
          } catch {
            // Individual dataset failures are handled by each view's ErrorState/refetch.
          } finally {
            loaded += 1;
            pending.delete(task.id);
            if (!backgroundCancelled) {
              const done = loaded >= total;
              emit({
                loaded,
                total,
                ratio: total > 0 ? loaded / total : 1,
                essentialRatio: 1,
                essentialDone: true,
                label: done
                  ? "All datasets ready"
                  : "Workspace ready · warming background data…",
                done,
              });
            }
          }
        }
      } finally {
        bgAbort?.abort();
        if (typeof window !== "undefined") {
          window.removeEventListener("suri:location", cancelBackground);
          window.removeEventListener("popstate", cancelBackground);
        }
      }
    };

    if (typeof window !== "undefined") {
      idleTimer = window.setTimeout(() => {
        void runBackgroundSequentially();
      }, 2000);
    } else {
      void runBackgroundSequentially();
    }
  };

  void runPhases();

  return currentState;
}

export function subscribePreload(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}
