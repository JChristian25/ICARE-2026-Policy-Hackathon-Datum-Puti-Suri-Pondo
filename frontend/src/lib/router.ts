import { useEffect, useState } from "react";

const LOCATION_EVENT = "suri:location";
const AGENDA_KEY = "suri:lastAgenda";
const FLOOD_KEY = "suri:lastFloodDocket";
const NATIONAL_BUDGET_KEY = "suri:lastNationalBudget";
const AGENDA_SELECTION_KEY = "suri:agendaSelection";
const FLOOD_SELECTION_KEY = "suri:floodSelection";
const NATIONAL_BUDGET_SELECTION_KEY = "suri:nationalBudgetSelection";

function rememberSelection(key: string, id: string | null) {
  try {
    if (id === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, id);
  } catch {
    // Storage may be unavailable in private contexts.
  }
}

function consumeSelection(key: string): string | null {
  try {
    const id = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return id;
  } catch {
    return null;
  }
}

export function rememberAgendaSelection(caseId: string | null) {
  rememberSelection(AGENDA_SELECTION_KEY, caseId);
}

export function consumeAgendaSelection(): string | null {
  return consumeSelection(AGENDA_SELECTION_KEY);
}

export function rememberFloodSelection(contractId: string | null) {
  rememberSelection(FLOOD_SELECTION_KEY, contractId);
}

export function consumeFloodSelection(): string | null {
  return consumeSelection(FLOOD_SELECTION_KEY);
}

export function rememberNationalBudgetSelection(caseId: string | null) {
  rememberSelection(NATIONAL_BUDGET_SELECTION_KEY, caseId);
}

export function consumeNationalBudgetSelection(): string | null {
  return consumeSelection(NATIONAL_BUDGET_SELECTION_KEY);
}

export type LocationState = {
  pathname: string;
  search: string;
  hash: string;
};

function readLocation(): LocationState {
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
  };
}

export function rememberAgenda(search: string) {
  try {
    sessionStorage.setItem(AGENDA_KEY, "/explore" + search);
  } catch {
    // Ignore storage unavailability in private contexts.
  }
}

export function lastAgendaHref(): string {
  try {
    return sessionStorage.getItem(AGENDA_KEY) || "/explore";
  } catch {
    return "/explore";
  }
}

export function rememberFloodDocket(search: string) {
  if (new URLSearchParams(search).has("contract")) return;
  try {
    sessionStorage.setItem(FLOOD_KEY, "/flood-contracts" + search);
  } catch {
    // Ignore storage unavailability in private contexts.
  }
}

export function lastFloodDocketHref(): string {
  try {
    return sessionStorage.getItem(FLOOD_KEY)?.replace(/^\/infrastructure(?=\?|$)/, "/flood-contracts") || "/flood-contracts";
  } catch {
    return "/flood-contracts";
  }
}

export function rememberNationalBudget(search: string) {
  if (new URLSearchParams(search).has("case")) return;
  try {
    sessionStorage.setItem(NATIONAL_BUDGET_KEY, "/national-budget" + search);
  } catch {
    // Ignore storage unavailability in private contexts.
  }
}

export function lastNationalBudgetHref(): string {
  try {
    return sessionStorage.getItem(NATIONAL_BUDGET_KEY) || "/national-budget";
  } catch {
    return "/national-budget";
  }
}

export function exploreHref(params: Record<string, string | number | boolean | undefined> = {}): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "" && v !== false) {
      sp.set(k, v === true ? "1" : String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `/explore?${qs}` : "/explore";
}

export function caseHref(caseId: string): string {
  return `/case?id=${encodeURIComponent(caseId)}`;
}

export function compareHref(caseIds: string[]): string {
  const sp = new URLSearchParams();
  for (const id of caseIds.slice(0, 4)) sp.append("id", id);
  const qs = sp.toString();
  return qs ? `/compare?${qs}` : "/compare";
}

export function infrastructureHref(params: Record<string, string | number | undefined> = {}): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && (v !== "" || k === "catalog")) sp.set(k, String(v));
  }
  const qs = sp.toString();
  const path = sp.has("contract") ? "/infrastructure" : "/flood-contracts";
  return qs ? `${path}?${qs}` : path;
}

// Older flood-review bookmarks used the infrastructure path and these query fields.
export function isFloodReview(path: string, params: URLSearchParams): boolean {
  return path === "/flood-contracts" || (path === "/infrastructure" &&
    ["view", "q", "threshold_days", "region", "office", "year", "status", "typeof_work", "reason", "sort", "page"].some((key) => params.has(key)));
}

export function contractHref(contractId: string, thresholdDays = 90): string {
  return infrastructureHref({ contract: contractId, threshold_days: thresholdDays === 90 ? undefined : thresholdDays });
}

type NationalBudgetParams = Record<string, string | number | boolean | undefined>;

export function nationalBudgetHref(params: NationalBudgetParams = {}): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "" && value !== false) {
      sp.set(key, value === true ? "1" : String(value));
    }
  }
  const query = sp.toString();
  return query ? `/national-budget?${query}` : "/national-budget";
}

export function nationalBudgetCaseHref(caseId: string, params: NationalBudgetParams = {}): string {
  return nationalBudgetHref({ ...params, case: caseId });
}

export function hearingAgendaHref(authority: "local" | "national" | "budget" = "local"): string {
  return authority === "local" ? "/hearing-agenda" : `/hearing-agenda?packet=${authority}`;
}

export function fiscalContextHref(params: Record<string, string | number | undefined> = {}): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `/fiscal-context?${qs}` : "/fiscal-context";
}

export function dataMethodsHref(tab?: "registry" | "coverage" | "methods" | "filings"): string {
  return tab ? `/data-methods?tab=${tab}` : "/data-methods";
}

function rememberListLocation(target: LocationState) {
  if (target.pathname === "/explore" || target.pathname === "/agenda") {
    rememberAgenda(target.search);
  } else if (isFloodReview(target.pathname, new URLSearchParams(target.search))) {
    rememberFloodDocket(target.search);
  } else if (target.pathname === "/national-budget") {
    rememberNationalBudget(target.search);
  }
}

function isNationalBudgetCase(location: LocationState): boolean {
  return location.pathname === "/national-budget" &&
    new URLSearchParams(location.search).has("case");
}

export function navigate(href: string, replace = false) {
  const target = new URL(href, window.location.origin);
  const previousPath = window.location.pathname;
  const nextUrl = target.pathname + target.search + target.hash;
  rememberListLocation(target);
  window.history[replace ? "replaceState" : "pushState"](null, "", nextUrl);
  window.dispatchEvent(new Event(LOCATION_EVENT));

  if (target.hash) {
    requestAnimationFrame(() => {
      const id = decodeURIComponent(target.hash.slice(1));
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  } else if (
    previousPath !== target.pathname ||
    target.pathname === "/case" ||
    target.pathname === "/brief" ||
    isNationalBudgetCase(target) ||
    ((target.pathname === "/infrastructure" ||
      target.pathname === "/flood-contracts") &&
      new URLSearchParams(target.search).has("contract"))
  ) {
    window.scrollTo({ top: 0, behavior: "instant" });
  }
}

export function useLocationState(): LocationState {
  const [loc, setLoc] = useState<LocationState>(readLocation);
  useEffect(() => {
    const sync = (event?: Event) => {
      const next = readLocation();
      rememberListLocation(next);
      if (event?.type === "popstate" && !next.hash && isNationalBudgetCase(next)) {
        requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
      }
      setLoc(next);
    };
    if (window.location.pathname === "/national-budget") sync();
    window.addEventListener("popstate", sync);
    window.addEventListener(LOCATION_EVENT, sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener(LOCATION_EVENT, sync);
    };
  }, []);
  return loc;
}

export function installLinkInterceptor() {
  const handler = (event: MouseEvent) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement)) return;
    if (
      anchor.hasAttribute("download") ||
      (anchor.target && anchor.target !== "_self")
    ) {
      return;
    }
    const url = new URL(anchor.href, window.location.origin);
    if (url.origin !== window.location.origin || url.pathname.startsWith("/api/")) {
      return;
    }
    if (
      url.pathname === window.location.pathname &&
      url.search === window.location.search &&
      url.hash
    ) {
      return;
    }
    event.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  };
  document.addEventListener("click", handler);
  return () => document.removeEventListener("click", handler);
}
