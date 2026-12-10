import { useSyncExternalStore } from "react";
import type { WarningCase } from "./earlyWarnings";

const storageKey = "tatag_pondo_procurement_agenda_v1";
const changeEvent = "tatag:procurement-agenda";

export type Resolution = "pending" | "responded" | "reconciled" | "referred";

export interface ProcurementFollowUp {
  office: string;
  dueDate: string;
  response: string;
  resolution: Resolution;
}

export interface ProcurementDraft {
  item: WarningCase;
  followUp: ProcurementFollowUp;
}

let lastRaw: string | null = null;
let lastDrafts: ProcurementDraft[] = [];

function readDrafts() {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(storageKey);
  } catch {
    return lastDrafts;
  }
  if (lastRaw === raw) return lastDrafts;
  lastRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    lastDrafts = Array.isArray(parsed)
      ? parsed.filter((entry) => typeof entry?.item?.case_id === "string" &&
          Array.isArray(entry?.item?.records) && entry?.followUp)
      : [];
  } catch {
    lastDrafts = [];
  }
  return lastDrafts;
}

function writeDrafts(drafts: ProcurementDraft[]) {
  // Let the caller report a failed save and keep the form available for retry.
  window.localStorage.setItem(storageKey, JSON.stringify(drafts));
  window.dispatchEvent(new Event(changeEvent));
}

function subscribe(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) listener();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(changeEvent, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changeEvent, listener);
  };
}

export function useProcurementDrafts() {
  return useSyncExternalStore(subscribe, readDrafts);
}

export function prepareProcurementDraft(item: WarningCase) {
  const drafts = readDrafts();
  if (drafts.some((draft) => draft.item.case_id === item.case_id)) return;
  writeDrafts([...drafts, {
    item,
    followUp: { office: item.review_office, dueDate: "", response: "", resolution: "pending" },
  }]);
}

export function saveProcurementFollowUp(caseId: string, followUp: ProcurementFollowUp) {
  const drafts = readDrafts();
  if (!drafts.some((draft) => draft.item.case_id === caseId)) {
    throw new Error("This draft is unavailable. Open the case to prepare it again.");
  }
  writeDrafts(drafts.map((draft) => draft.item.case_id === caseId ? { ...draft, followUp } : draft));
}
