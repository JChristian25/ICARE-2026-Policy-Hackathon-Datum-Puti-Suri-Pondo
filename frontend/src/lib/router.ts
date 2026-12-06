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
    sessionStorage.setItem(AGENDA_KEY, "/agenda" + search);
  } catch {
    // Ignore storage unavailability in private contexts.
  }
}

export function lastAgendaHref(): string {
  try {
    return sessionStorage.getItem(AGENDA_KEY) || "/agenda";
  } catch {
    return "/agenda";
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
    return sessionStorage.getItem(FLOOD_KEY) || "/flood-contracts";
  } catch {
    return "/flood-contracts";
  }
}

export function navigate(href: string, replace = false) {
  const target = new URL(href, window.location.origin);
  const previousPath = window.location.pathname;
  const nextUrl = target.pathname + target.search + target.hash;
  if (target.pathname === "/agenda") {
    rememberAgenda(target.search);
  } else if (target.pathname === "/flood-contracts") {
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
    target.pathname === "/brief" ||
    (target.pathname === "/flood-contracts" &&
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
      if (next.pathname === "/agenda") {
        rememberAgenda(next.search);
      } else if (next.pathname === "/flood-contracts") {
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
