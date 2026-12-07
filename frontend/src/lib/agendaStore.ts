import { useSyncExternalStore } from "react";
import type { StructuredPrompt } from "./types";

const AGENDA_STORAGE_KEY = "suri_pondo_hearing_agenda_v1";
const COMPARE_STORAGE_KEY = "suri_pondo_compare_v1";

export interface AgendaCaseItem {
  caseId: string;
  year: number;
  lguName: string;
  province: string;
  region: string;
  lguType: string;
  result: string;
  earlierPct: number | null;
  latestPct: number | null;
  programGapPhp: number | null;
  gapAriPct: number | null;
  gapPerResidentPhp: number | null;
  population: number | null;
  populationYear: number | null;
  statutoryFlags: string[];
  summaryFinding: string;
  selectedQuestionIds: string[];
  customQuestions: string[];
  selectedRequestIds: string[];
  customRequests: string[];
  notes: string;
  recommendedQuestions?: StructuredPrompt[];
  recommendedRequests?: StructuredPrompt[];
  sources?: string[];
  deferred?: boolean;
  addedAt: string;
}

export interface InfrastructureAgendaItem {
  contractId: string;
  fiscalYear: number;
  projectDescription: string;
  location: string;
  implementingOffice: string;
  signal: string;
  contractCostPhp: number | null;
  maxVarianceDays: number | null;
  awardRatioPct: number | null;
  thresholdDays?: number;
  selectedQuestionIds: string[];
  customQuestions: string[];
  selectedRequestIds: string[];
  customRequests: string[];
  notes: string;
  recommendedQuestions?: StructuredPrompt[];
  recommendedRequests?: StructuredPrompt[];
  sources?: string[];
  deferred?: boolean;
  addedAt: string;
}

export interface HearingAgendaState {
  meetingTitle: string;
  chairOffice: string;
  meetingDate: string;
  preparedBy: string;
  openingNote: string;
  localCases: AgendaCaseItem[];
  nationalContracts: InfrastructureAgendaItem[];
  compareIds: string[];
}

function defaultState(): HearingAgendaState {
  return {
    meetingTitle: "Pre-Budget LDRRMF Utilization & Documentary Review Hearing",
    chairOffice: "Local Disaster Risk Reduction and Management Council (LDRRMC) Secretariat",
    meetingDate: "",
    preparedBy: "",
    openingNote:
      "Screening flags indicate low reported expenditure or filing exceptions requiring documentary verification. They do not establish legal noncompliance or misuse of funds.",
    localCases: [],
    nationalContracts: [],
    compareIds: [],
  };
}

type AgendaSaveStatus = "idle" | "saved" | "unsaved";
let saveStatus: AgendaSaveStatus = "idle";

function loadInitialState(): HearingAgendaState {
  const base = defaultState();
  try {
    const raw = window.localStorage.getItem(AGENDA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HearingAgendaState>;
      if (typeof parsed.meetingTitle === "string") base.meetingTitle = parsed.meetingTitle;
      if (typeof parsed.chairOffice === "string") base.chairOffice = parsed.chairOffice;
      if (typeof parsed.meetingDate === "string") base.meetingDate = parsed.meetingDate;
      if (typeof parsed.preparedBy === "string") base.preparedBy = parsed.preparedBy;
      if (typeof parsed.openingNote === "string") base.openingNote = parsed.openingNote;
      if (Array.isArray(parsed.localCases)) base.localCases = parsed.localCases;
      if (Array.isArray(parsed.nationalContracts)) base.nationalContracts = parsed.nationalContracts;
      saveStatus = "saved";
    }
  } catch {
    // Ignore storage read errors in restricted contexts.
  }
  try {
    const rawCmp = window.sessionStorage.getItem(COMPARE_STORAGE_KEY);
    if (rawCmp) {
      const parsedCmp = JSON.parse(rawCmp);
      if (Array.isArray(parsedCmp)) {
        base.compareIds = parsedCmp.filter((x): x is string => typeof x === "string").slice(0, 4);
      }
    }
  } catch {
    // Ignore sessionStorage errors.
  }
  return base;
}

let state: HearingAgendaState =
  typeof window !== "undefined" ? loadInitialState() : defaultState();

const listeners = new Set<() => void>();

function persistAndNotify() {
  try {
    const { compareIds: _cmp, ...agendaOnly } = state;
    window.localStorage.setItem(AGENDA_STORAGE_KEY, JSON.stringify(agendaOnly));
    saveStatus = "saved";
  } catch {
    saveStatus = "unsaved";
  }
  persistCompareAndNotify();
}

function persistCompareAndNotify() {
  try {
    window.sessionStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(state.compareIds));
  } catch {
    // Storage may be restricted.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): HearingAgendaState {
  return state;
}

export function useHearingAgenda(): HearingAgendaState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function getSaveStatus() {
  return saveStatus;
}

export function useAgendaSaveStatus(): AgendaSaveStatus {
  return useSyncExternalStore(subscribe, getSaveStatus, getSaveStatus);
}

export const agendaStore = {
  getState: getSnapshot,
  retrySave: persistAndNotify,

  updateMetadata(
    patch: Partial<
      Pick<
        HearingAgendaState,
        "meetingTitle" | "chairOffice" | "meetingDate" | "preparedBy" | "openingNote"
      >
    >,
  ) {
    state = { ...state, ...patch };
    persistAndNotify();
  },

  addLocalCase(item: Omit<AgendaCaseItem, "addedAt" | "selectedQuestionIds" | "customQuestions" | "selectedRequestIds" | "customRequests" | "notes"> & Partial<Pick<AgendaCaseItem, "selectedQuestionIds" | "customQuestions" | "selectedRequestIds" | "customRequests" | "notes">>) {
    if (state.localCases.some((c) => c.caseId === item.caseId)) {
      return false;
    }
    const nextItem: AgendaCaseItem = {
      ...item,
      selectedQuestionIds: item.selectedQuestionIds ?? [],
      customQuestions: item.customQuestions ?? [],
      selectedRequestIds: item.selectedRequestIds ?? [],
      customRequests: item.customRequests ?? [],
      notes: item.notes ?? "",
      addedAt: new Date().toISOString(),
    };
    state = { ...state, localCases: [...state.localCases, nextItem] };
    persistAndNotify();
    return true;
  },

  removeLocalCase(caseId: string) {
    state = {
      ...state,
      localCases: state.localCases.filter((c) => c.caseId !== caseId),
    };
    persistAndNotify();
  },

  restoreLocalCase(item: AgendaCaseItem, index: number) {
    if (state.localCases.some((entry) => entry.caseId === item.caseId)) return;
    const localCases = [...state.localCases];
    localCases.splice(index, 0, item);
    state = { ...state, localCases };
    persistAndNotify();
  },

  toggleDeferLocalCase(caseId: string) {
    state = {
      ...state,
      localCases: state.localCases.map((c) =>
        c.caseId === caseId ? { ...c, deferred: !c.deferred } : c,
      ),
    };
    persistAndNotify();
  },

  moveLocalCase(fromIndex: number, toIndex: number) {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= state.localCases.length ||
      toIndex >= state.localCases.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const next = [...state.localCases];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    state = { ...state, localCases: next };
    persistAndNotify();
  },

  updateLocalCase(caseId: string, patch: Partial<AgendaCaseItem>) {
    state = {
      ...state,
      localCases: state.localCases.map((c) =>
        c.caseId === caseId ? { ...c, ...patch } : c,
      ),
    };
    persistAndNotify();
  },

  toggleLocalQuestion(caseId: string, questionId: string) {
    const existing = state.localCases.find((c) => c.caseId === caseId);
    if (!existing) return;
    const has = existing.selectedQuestionIds.includes(questionId);
    this.updateLocalCase(caseId, {
      selectedQuestionIds: has
        ? existing.selectedQuestionIds.filter((id) => id !== questionId)
        : [...existing.selectedQuestionIds, questionId],
    });
  },

  toggleLocalRequest(caseId: string, requestId: string) {
    const existing = state.localCases.find((c) => c.caseId === caseId);
    if (!existing) return;
    const has = existing.selectedRequestIds.includes(requestId);
    this.updateLocalCase(caseId, {
      selectedRequestIds: has
        ? existing.selectedRequestIds.filter((id) => id !== requestId)
        : [...existing.selectedRequestIds, requestId],
    });
  },

  addNationalContract(
    item: Omit<
      InfrastructureAgendaItem,
      | "addedAt"
      | "selectedQuestionIds"
      | "customQuestions"
      | "selectedRequestIds"
      | "customRequests"
      | "notes"
    > &
      Partial<
        Pick<
          InfrastructureAgendaItem,
          | "selectedQuestionIds"
          | "customQuestions"
          | "selectedRequestIds"
          | "customRequests"
          | "notes"
        >
      >,
  ) {
    if (state.nationalContracts.some((c) => c.contractId === item.contractId)) {
      return false;
    }
    const nextItem: InfrastructureAgendaItem = {
      ...item,
      selectedQuestionIds: item.selectedQuestionIds ?? [],
      customQuestions: item.customQuestions ?? [],
      selectedRequestIds: item.selectedRequestIds ?? [],
      customRequests: item.customRequests ?? [],
      notes: item.notes ?? "",
      addedAt: new Date().toISOString(),
    };
    state = { ...state, nationalContracts: [...state.nationalContracts, nextItem] };
    persistAndNotify();
    return true;
  },

  removeNationalContract(contractId: string) {
    state = {
      ...state,
      nationalContracts: state.nationalContracts.filter(
        (c) => c.contractId !== contractId,
      ),
    };
    persistAndNotify();
  },

  restoreNationalContract(item: InfrastructureAgendaItem, index: number) {
    if (state.nationalContracts.some((entry) => entry.contractId === item.contractId)) return;
    const nationalContracts = [...state.nationalContracts];
    nationalContracts.splice(index, 0, item);
    state = { ...state, nationalContracts };
    persistAndNotify();
  },

  toggleDeferNationalContract(contractId: string) {
    state = {
      ...state,
      nationalContracts: state.nationalContracts.map((c) =>
        c.contractId === contractId ? { ...c, deferred: !c.deferred } : c,
      ),
    };
    persistAndNotify();
  },

  moveNationalContract(fromIndex: number, toIndex: number) {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= state.nationalContracts.length ||
      toIndex >= state.nationalContracts.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const next = [...state.nationalContracts];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    state = { ...state, nationalContracts: next };
    persistAndNotify();
  },

  updateNationalContract(
    contractId: string,
    patch: Partial<InfrastructureAgendaItem>,
  ) {
    state = {
      ...state,
      nationalContracts: state.nationalContracts.map((c) =>
        c.contractId === contractId ? { ...c, ...patch } : c,
      ),
    };
    persistAndNotify();
  },

  clearLocalCases() {
    state = { ...state, localCases: [] };
    persistAndNotify();
  },

  clearNationalContracts() {
    state = { ...state, nationalContracts: [] };
    persistAndNotify();
  },

  toggleCompare(caseId: string): { added: boolean; limitReached: boolean } {
    if (state.compareIds.includes(caseId)) {
      state = {
        ...state,
        compareIds: state.compareIds.filter((id) => id !== caseId),
      };
      persistCompareAndNotify();
      return { added: false, limitReached: false };
    }
    if (state.compareIds.length >= 4) {
      return { added: false, limitReached: true };
    }
    state = { ...state, compareIds: [...state.compareIds, caseId] };
    persistCompareAndNotify();
    return { added: true, limitReached: false };
  },

  setCompareIds(ids: string[]) {
    const unique = Array.from(new Set(ids)).slice(0, 4);
    state = { ...state, compareIds: unique };
    persistCompareAndNotify();
  },

  clearCompare() {
    state = { ...state, compareIds: [] };
    persistCompareAndNotify();
  },

  importPacket(rawJson: string): { localAdded: number; nationalAdded: number } {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const existingLocalIds = new Set(state.localCases.map((c) => c.caseId));
    const existingNationalIds = new Set(state.nationalContracts.map((c) => c.contractId));
    const newLocal: AgendaCaseItem[] = [];
    const newNational: InfrastructureAgendaItem[] = [];

    if (Array.isArray(parsed.localCases)) {
      for (const item of parsed.localCases as AgendaCaseItem[]) {
        if (item && typeof item.caseId === "string" && !existingLocalIds.has(item.caseId)) {
          existingLocalIds.add(item.caseId);
          newLocal.push(item);
        }
      }
    }
    if (Array.isArray(parsed.nationalContracts)) {
      for (const item of parsed.nationalContracts as InfrastructureAgendaItem[]) {
        if (item && typeof item.contractId === "string" && !existingNationalIds.has(item.contractId)) {
          existingNationalIds.add(item.contractId);
          newNational.push(item);
        }
      }
    }

    const patch: Partial<HearingAgendaState> = {};
    if (typeof parsed.meetingTitle === "string" && parsed.meetingTitle.trim()) {
      patch.meetingTitle = parsed.meetingTitle;
    }
    if (typeof parsed.chairOffice === "string" && parsed.chairOffice.trim()) {
      patch.chairOffice = parsed.chairOffice;
    }
    if (typeof parsed.meetingDate === "string") {
      patch.meetingDate = parsed.meetingDate;
    }
    if (typeof parsed.preparedBy === "string") {
      patch.preparedBy = parsed.preparedBy;
    }
    if (typeof parsed.openingNote === "string") {
      patch.openingNote = parsed.openingNote;
    }

    state = {
      ...state,
      ...patch,
      localCases: [...state.localCases, ...newLocal],
      nationalContracts: [...state.nationalContracts, ...newNational],
    };
    persistAndNotify();
    return { localAdded: newLocal.length, nationalAdded: newNational.length };
  },
};
