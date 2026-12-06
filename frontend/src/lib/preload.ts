import { fetchJson, queryClient, queryKeys } from "./api";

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

const VALID_YEARS = new Set([2019, 2020, 2021, 2022, 2023, 2024, 2025]);

function essentialIdsForPath(pathname: string, activeYear: number): Set<string> {
  const ids = new Set<string>(["fonts"]);
  if (pathname === "/" || pathname === "") {
    ids.add(`overview-${activeYear}`);
  } else if (pathname === "/explore" || pathname === "/agenda") {
    ids.add("agenda-2024");
  } else if (pathname === "/infrastructure" || pathname === "/flood-contracts") {
    ids.add("flood-contracts");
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
  const requestedYear = Number(params.get("year"));
  const activeYear = VALID_YEARS.has(requestedYear) ? requestedYear : 2024;
  const essentialIds = essentialIdsForPath(pathname, activeYear);

  const tasks: PreloadTask[] = [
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
      id: "explore-map",
      label: "Loading LGU boundary geometries…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.exploreMap("year=2024&lgu_type=Province"),
          queryFn: ({ signal }) =>
            fetchJson("/api/explore/map?year=2024&lgu_type=Province", signal),
        }),
    },
    {
      id: "budget-flow-map",
      label: "Loading fiscal reconciliation map…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.budgetFlowMap(""),
          queryFn: ({ signal }) => fetchJson("/api/budget-flow/map?", signal),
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
      id: "flood-regions-map",
      label: "Loading regional infrastructure map…",
      run: () =>
        queryClient.prefetchQuery({
          queryKey: ["flood-regions-map", "threshold_days=90"],
          queryFn: ({ signal }) =>
            fetchJson(
              "/api/flood-contracts/regions-map?threshold_days=90",
              signal,
            ),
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

  if (activeYear !== 2024) {
    tasks.unshift({
      id: `overview-${activeYear}`,
      label: `Loading FY${activeYear - 1}–FY${activeYear} overview…`,
      run: () =>
        queryClient.prefetchQuery({
          queryKey: queryKeys.overview(activeYear, 50),
          queryFn: ({ signal }) =>
            fetchJson(`/api/overview?year=${activeYear}&threshold=50`, signal),
        }),
    });
  }

  const tagged = tasks.map((task) => ({
    ...task,
    essential: essentialIds.has(task.id),
  }));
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
 * Prefetch all core TATAG-PONDO datasets once per page load and notify subscribers
 * as essential route tasks and background datasets finish settling.
 */
export function startDatasetPreload(): PreloadProgress {
  if (preloadStarted) return currentState;
  preloadStarted = true;

  const tasks = buildTasks();
  const total = tasks.length;
  const essentialTotal = tasks.filter((task) => task.essential).length;
  let loaded = 0;
  let essentialLoaded = 0;

  emit({
    loaded: 0,
    total,
    ratio: 0,
    essentialRatio: essentialTotal === 0 ? 1 : 0,
    essentialDone: essentialTotal === 0,
    label: tasks[0]?.label ?? "Loading datasets…",
    done: false,
  });

  const pending = new Set(tasks.map((task) => task.id));
  const queue = [...tasks];
  const workerCount = Math.min(2, queue.length);

  const runWorker = async () => {
    while (queue.length > 0) {
      const task = queue.shift();
      if (!task) break;
      try {
        await task.run();
      } catch {
        // Individual dataset failures are handled by each view's ErrorState/refetch.
      } finally {
        loaded += 1;
        if (task.essential) essentialLoaded += 1;
        pending.delete(task.id);
        const nextEssential = tasks.find(
          (candidate) => candidate.essential && pending.has(candidate.id),
        );
        const nextPending =
          nextEssential ?? tasks.find((candidate) => pending.has(candidate.id));
        const done = loaded >= total;
        const essentialDone = essentialLoaded >= essentialTotal;
        emit({
          loaded,
          total,
          ratio: total > 0 ? loaded / total : 1,
          essentialRatio:
            essentialTotal > 0 ? essentialLoaded / essentialTotal : 1,
          essentialDone,
          label: done
            ? "All datasets ready"
            : essentialDone
              ? "Workspace ready · warming background data…"
              : nextPending?.label ?? "Finalizing datasets…",
          done,
        });
      }
    }
  };

  void Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  return currentState;
}

export function subscribePreload(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}
