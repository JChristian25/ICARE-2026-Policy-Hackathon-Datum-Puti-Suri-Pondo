import { useEffect, useState } from "react";

const LOCATION_EVENT = "suri:location";
const AGENDA_KEY = "suri:lastAgenda";
const FLOOD_KEY = "suri:lastFloodDocket";
const AGENDA_SELECTION_KEY = "suri:agendaSelection";
const FLOOD_SELECTION_KEY = "suri:floodSelection";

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
    sessionStorage.setItem(FLOOD_KEY, "/infrastructure" + search);
  } catch {
    // Ignore storage unavailability in private contexts.
  }
}

export function lastFloodDocketHref(): string {
  try {
    return sessionStorage.getItem(FLOOD_KEY) || "/infrastructure";
  } catch {
    return "/infrastructure";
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
    if (v !== undefined && v !== "") sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `/infrastructure?${qs}` : "/infrastructure";
}

export function contractHref(contractId: string, thresholdDays = 90): string {
  return infrastructureHref({ contract: contractId, threshold_days: thresholdDays === 90 ? undefined : thresholdDays });
}

export function hearingAgendaHref(authority: "local" | "national" = "local"): string {
  return authority === "national" ? "/hearing-agenda?packet=national" : "/hearing-agenda";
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

export function navigate(href: string, replace = false) {
  const target = new URL(href, window.location.origin);
  const previousPath = window.location.pathname;
  const nextUrl = target.pathname + target.search + target.hash;
  if (target.pathname === "/explore" || target.pathname === "/agenda") {
    rememberAgenda(target.search);
  } else if (
    target.pathname === "/infrastructure" ||
    target.pathname === "/flood-contracts"
  ) {
    rememberFloodDocket(target.search);
  }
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
    const sync = () => {
      const next = readLocation();
      if (next.pathname === "/explore" || next.pathname === "/agenda") {
        rememberAgenda(next.search);
      } else if (
        next.pathname === "/infrastructure" ||
        next.pathname === "/flood-contracts"
      ) {
        rememberFloodDocket(next.search);
      }
      setLoc(next);
    };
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
