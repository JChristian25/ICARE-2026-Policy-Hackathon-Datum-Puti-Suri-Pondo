import { useSyncExternalStore } from "react";
import type {
  BudgetStageRecord,
  SourceCitation,
  TaggedAmount,
  VerificationTier,
} from "./nationalBudgetTypes";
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

export interface NationalBudgetAgendaItem {
  caseId: string;
  scopedKey: string;
  fiscalYear: number;
  projectTitle: string;
  departmentCode: string;
  departmentName: string;
  agencyCode: string;
  agencyName: string;
  programCode: string;
  headlineSignal: string;
  empoweredOffice: string;
  earliestPublicDate: string | null;
  verificationTier: VerificationTier;
  proposedAmount: TaggedAmount;
  enactedAmount: TaggedAmount;
  allotmentAmount: TaggedAmount;
  paymentAmount: TaggedAmount;
  stages: BudgetStageRecord[];
  sources: string[];
  sourceCitations?: SourceCitation[];
  selectedQuestionIds: string[];
  customQuestions: string[];
  selectedRequestIds: string[];
  customRequests: string[];
  notes: string;
  recommendedQuestions?: StructuredPrompt[];
  recommendedRequests?: StructuredPrompt[];
  deferred?: boolean;
  addedAt: string;
}

export interface HearingAgendaState {
  schemaVersion: 2;
  meetingTitle: string;
  chairOffice: string;
  meetingDate: string;
  preparedBy: string;
  openingNote: string;
  localCases: AgendaCaseItem[];
  nationalContracts: InfrastructureAgendaItem[];
  nationalBudgetCases: NationalBudgetAgendaItem[];
  compareIds: string[];
}

type AgendaMetadata = Pick<
  HearingAgendaState,
  "meetingTitle" | "chairOffice" | "meetingDate" | "preparedBy" | "openingNote"
>;

type AgendaEditorField = "selectedQuestionIds" | "customQuestions" | "selectedRequestIds" | "customRequests" | "notes";

type NationalBudgetCaseInput = Omit<NationalBudgetAgendaItem, "addedAt" | AgendaEditorField> &
  Partial<Pick<NationalBudgetAgendaItem, AgendaEditorField>>;

type PacketImportResult = {
  kind: "editable" | "projection_only";
  localAdded: number;
  nationalAdded: number;
  budgetAdded: number;
  projectionDocument?: Record<string, unknown>;
  warnings: string[];
};

function defaultState(): HearingAgendaState {
  return {
    schemaVersion: 2,
    meetingTitle: "Pre-Budget LDRRMF Utilization & Documentary Review Hearing",
    chairOffice: "Local Disaster Risk Reduction and Management Council (LDRRMC) Secretariat",
    meetingDate: "",
    preparedBy: "",
    openingNote:
      "Screening flags indicate low reported expenditure or filing exceptions requiring documentary verification. They do not establish legal noncompliance or misuse of funds.",
    localCases: [],
    nationalContracts: [],
    nationalBudgetCases: [],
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
      if (Array.isArray(parsed.nationalBudgetCases)) base.nationalBudgetCases = parsed.nationalBudgetCases;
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

function budgetCaseKey(item: Pick<NationalBudgetAgendaItem, "caseId" | "scopedKey">): string {
  return item.scopedKey || item.caseId;
}

function findNationalBudgetCase(id: string): NationalBudgetAgendaItem | undefined {
  const exact = state.nationalBudgetCases.find((item) => budgetCaseKey(item) === id);
  if (exact) return exact;
  const matches = state.nationalBudgetCases.filter((item) => item.caseId === id);
  return matches.length === 1 ? matches[0] : undefined;
}

function setNationalBudgetCases(nationalBudgetCases: NationalBudgetAgendaItem[]) {
  state = { ...state, nationalBudgetCases };
  persistAndNotify();
}

function toggledPromptIds(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type FieldCheck = (value: unknown) => boolean;

const isString: FieldCheck = (value) => typeof value === "string";
const isId: FieldCheck = (value) => typeof value === "string" && value.trim().length > 0;
const isNumber: FieldCheck = (value) => typeof value === "number" && Number.isFinite(value);
const isInteger: FieldCheck = (value) => typeof value === "number" && Number.isSafeInteger(value);
const isBoolean: FieldCheck = (value) => typeof value === "boolean";
const optional = (check: FieldCheck): FieldCheck => (value) => value === undefined || check(value);
const nullable = (check: FieldCheck): FieldCheck => (value) => value === null || check(value);
const arrayOf = (check: FieldCheck): FieldCheck =>
  (value) => Array.isArray(value) && value.every(check);
const oneOf = (...choices: string[]): FieldCheck =>
  (value) => typeof value === "string" && choices.includes(value);
const objectWith = <T>(fields: { [K in keyof T]-?: FieldCheck }) =>
  (value: unknown): value is T => isRecord(value) &&
    Object.entries<FieldCheck>(fields).every(([key, check]) => check(value[key]));

const isVerificationTier = oneOf("primary_record_verified", "primary_listing_verified", "derived_lead");
const isPrompt = objectWith<StructuredPrompt>({
  id: isId,
  category: isString,
  text: isString,
  rationale: optional(isString),
  authority: optional(isString),
});
const isAmount = objectWith<TaggedAmount>({
  status: oneOf("documented", "modeled", "unknown", "not_applicable"),
  centavos: nullable(isInteger),
  display_override: optional(nullable(isString)),
  reason: optional(nullable(isString)),
  unit_note: optional(nullable(isString)),
});
const isCitation = objectWith<SourceCitation>({
  issuer: isString,
  document_title: isString,
  fiscal_year: isInteger,
  section: isString,
  page_or_table: isString,
  url: isString,
  document_date: nullable(isString),
  first_verified_public_date: nullable(isString),
  as_of_date: nullable(isString),
  retrieved_at: isString,
  verification_tier: isVerificationTier,
});
const isStage = objectWith<BudgetStageRecord>({
  stage_id: isId,
  stage_order: isInteger,
  stage_label: isString,
  fiscal_year: isInteger,
  funding_class: isString,
  scope_type: oneOf("project_specific", "shared_pool", "multi_project_order", "agency_level", "unresolved"),
  scope_note: isString,
  amount: isAmount,
  document_date: nullable(isString),
  first_verified_public_date: nullable(isString),
  instrument_ref: nullable(isString),
  empowered_office: isString,
  what_it_proves: isString,
  what_remains_unknown: nullable(isString),
  verification_tier: isVerificationTier,
  citations: arrayOf(isCitation),
});

const editorFields = {
  selectedQuestionIds: arrayOf(isString),
  customQuestions: arrayOf(isString),
  selectedRequestIds: arrayOf(isString),
  customRequests: arrayOf(isString),
  notes: isString,
  recommendedQuestions: optional(arrayOf(isPrompt)),
  recommendedRequests: optional(arrayOf(isPrompt)),
  deferred: optional(isBoolean),
  addedAt: isString,
};
const isLocalCase = objectWith<AgendaCaseItem>({
  ...editorFields,
  caseId: isId,
  year: isInteger,
  lguName: isString,
  province: isString,
  region: isString,
  lguType: isString,
  result: isString,
  earlierPct: nullable(isNumber),
  latestPct: nullable(isNumber),
  programGapPhp: nullable(isNumber),
  gapAriPct: nullable(isNumber),
  gapPerResidentPhp: nullable(isNumber),
  population: nullable(isNumber),
  populationYear: nullable(isInteger),
  statutoryFlags: arrayOf(isString),
  summaryFinding: isString,
  sources: optional(arrayOf(isString)),
});
const isNationalContract = objectWith<InfrastructureAgendaItem>({
  ...editorFields,
  contractId: isId,
  fiscalYear: isInteger,
  projectDescription: isString,
  location: isString,
  implementingOffice: isString,
  signal: isString,
  contractCostPhp: nullable(isNumber),
  maxVarianceDays: nullable(isNumber),
  awardRatioPct: nullable(isNumber),
  thresholdDays: optional(isNumber),
  sources: optional(arrayOf(isString)),
});
type ImportedBudgetCase = Omit<NationalBudgetAgendaItem, "scopedKey"> &
  { scopedKey?: string };
const isNationalBudgetCase = objectWith<ImportedBudgetCase>({
  ...editorFields,
  caseId: isId,
  scopedKey: optional(isString),
  fiscalYear: isInteger,
  projectTitle: isString,
  departmentCode: isString,
  departmentName: isString,
  agencyCode: isString,
  agencyName: isString,
  programCode: isString,
  headlineSignal: isString,
  empoweredOffice: isString,
  earliestPublicDate: nullable(isString),
  verificationTier: isVerificationTier,
  proposedAmount: isAmount,
  enactedAmount: isAmount,
  allotmentAmount: isAmount,
  paymentAmount: isAmount,
  stages: arrayOf(isStage),
  sources: arrayOf(isString),
  sourceCitations: optional(arrayOf(isCitation)),
});

const metadataFields = ["meetingTitle", "chairOffice", "meetingDate", "preparedBy", "openingNote"] as const;

function packetMetadata(packet: Record<string, unknown>): Partial<AgendaMetadata> {
  const patch: Partial<AgendaMetadata> = {};
  for (const key of metadataFields) {
    const value = packet[key];
    if (value === undefined) continue;
    if (typeof value !== "string") throw new Error(`Packet field "${key}" must be a string.`);
    if (packet.schemaVersion !== 2 && (key === "meetingTitle" || key === "chairOffice") && !value.trim()) continue;
    patch[key] = value;
  }
  return patch;
}

function packetEntries<T>(
  value: unknown,
  field: string,
  check: (item: unknown) => item is T,
  required: boolean,
): T[] {
  if (value === undefined && !required) return [];
  if (!Array.isArray(value)) throw new Error(`Packet field "${field}" must be an array.`);
  return value.map((item, index) => {
    if (!check(item)) throw new Error(`Packet field "${field}" has an invalid item at position ${index + 1}.`);
    return item;
  });
}

function newPacketEntries<T>(current: T[], imported: T[], key: (item: T) => string): T[] {
  const seen = new Set(current.map(key));
  return imported.filter((item) => {
    const id = key(item);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function useAgendaSaveStatus(): AgendaSaveStatus {
  return useSyncExternalStore(subscribe, getSaveStatus, getSaveStatus);
}

export const agendaStore = {
  getState: getSnapshot,
  retrySave: persistAndNotify,

  updateMetadata(patch: Partial<AgendaMetadata>) {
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

  addNationalBudgetCase(item: NationalBudgetCaseInput) {
    if (state.nationalBudgetCases.some((entry) => budgetCaseKey(entry) === budgetCaseKey(item))) {
      return false;
    }
    const nextItem: NationalBudgetAgendaItem = {
      ...item,
      selectedQuestionIds: item.selectedQuestionIds ?? [],
      customQuestions: item.customQuestions ?? [],
      selectedRequestIds: item.selectedRequestIds ?? [],
      customRequests: item.customRequests ?? [],
      notes: item.notes ?? "",
      addedAt: new Date().toISOString(),
    };
    setNationalBudgetCases([...state.nationalBudgetCases, nextItem]);
    return true;
  },

  removeNationalBudgetCase(id: string) {
    const item = findNationalBudgetCase(id);
    if (!item) return;
    setNationalBudgetCases(state.nationalBudgetCases.filter((entry) => entry !== item));
  },

  restoreNationalBudgetCase(item: NationalBudgetAgendaItem, index: number) {
    if (state.nationalBudgetCases.some((entry) => budgetCaseKey(entry) === budgetCaseKey(item))) return;
    const cases = [...state.nationalBudgetCases];
    cases.splice(index, 0, item);
    setNationalBudgetCases(cases);
  },

  toggleDeferNationalBudgetCase(id: string) {
    const item = findNationalBudgetCase(id);
    if (item) this.updateNationalBudgetCase(budgetCaseKey(item), { deferred: !item.deferred });
  },

  moveNationalBudgetCase(fromIndex: number, toIndex: number) {
    const { nationalBudgetCases } = state;
    if (
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= nationalBudgetCases.length ||
      toIndex >= nationalBudgetCases.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const cases = [...nationalBudgetCases];
    const [moved] = cases.splice(fromIndex, 1);
    cases.splice(toIndex, 0, moved);
    setNationalBudgetCases(cases);
  },

  updateNationalBudgetCase(id: string, patch: Partial<NationalBudgetAgendaItem>) {
    const item = findNationalBudgetCase(id);
    if (!item) return;
    const next = { ...item, ...patch };
    if (state.nationalBudgetCases.some((entry) => entry !== item && budgetCaseKey(entry) === budgetCaseKey(next))) {
      return;
    }
    setNationalBudgetCases(state.nationalBudgetCases.map((entry) => entry === item ? next : entry));
  },

  toggleNationalBudgetQuestion(id: string, questionId: string) {
    const item = findNationalBudgetCase(id);
    if (item) {
      this.updateNationalBudgetCase(budgetCaseKey(item), {
        selectedQuestionIds: toggledPromptIds(item.selectedQuestionIds, questionId),
      });
    }
  },

  toggleNationalBudgetRequest(id: string, requestId: string) {
    const item = findNationalBudgetCase(id);
    if (item) {
      this.updateNationalBudgetCase(budgetCaseKey(item), {
        selectedRequestIds: toggledPromptIds(item.selectedRequestIds, requestId),
      });
    }
  },

  clearNationalBudgetCases() {
    setNationalBudgetCases([]);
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

  exportEditablePacket(printableProjection?: unknown) {
    const { meetingTitle, chairOffice, meetingDate, preparedBy, openingNote,
      localCases, nationalContracts, nationalBudgetCases } = state;
    return {
      schemaVersion: 2 as const,
      format: "tatag-pondo-editable-packet" as const,
      exportedAt: new Date().toISOString(),
      meetingTitle,
      chairOffice,
      meetingDate,
      preparedBy,
      openingNote,
      localCases,
      nationalContracts,
      nationalBudgetCases,
      ...(printableProjection ? { printableProjection } : {}),
    };
  },

  importPacket(rawJson: string): PacketImportResult {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error("The packet contains invalid JSON.");
    }
    if (!isRecord(parsed)) throw new Error("The packet must be a JSON object.");

    const { schemaVersion, format, localCases, nationalContracts, nationalBudgetCases } = parsed;
    const editable = schemaVersion !== undefined || format === "tatag-pondo-editable-packet" ||
      localCases !== undefined || nationalContracts !== undefined || nationalBudgetCases !== undefined;
    if (!editable) {
      if (typeof parsed.authority === "string" && Array.isArray(parsed.cases)) {
        return {
          kind: "projection_only",
          localAdded: 0,
          nationalAdded: 0,
          budgetAdded: 0,
          projectionDocument: parsed,
          warnings: ["Legacy summary-only packet detected. Showing read-only preview because editor state (deferred flags and prompt IDs) is not included in summary exports."],
        };
      }
      throw new Error("The packet must contain editable case arrays or a summary with an authority and cases array.");
    }
    if (schemaVersion !== undefined && schemaVersion !== 1 && schemaVersion !== 2) {
      throw new Error("The packet uses an unsupported schema version.");
    }
    const v2 = schemaVersion === 2;
    if (!v2 && (nationalBudgetCases !== undefined || format === "tatag-pondo-editable-packet")) {
      throw new Error("The packet must specify schemaVersion 2 for national budget cases or editable-packet format.");
    }
    if (!v2 && localCases === undefined && nationalContracts === undefined) {
      throw new Error('The editable packet must contain a "localCases" or "nationalContracts" array.');
    }
    if (v2 && format !== undefined && format !== "tatag-pondo-editable-packet") {
      throw new Error('Packet field "format" must be "tatag-pondo-editable-packet" for schema version 2.');
    }
    if (v2 && parsed.exportedAt !== undefined && typeof parsed.exportedAt !== "string") {
      throw new Error('Packet field "exportedAt" must be a string.');
    }

    const patch = packetMetadata(parsed);
    const importedLocal = packetEntries(localCases, "localCases", isLocalCase, v2);
    const importedNational = packetEntries(nationalContracts, "nationalContracts", isNationalContract, v2);
    const importedBudget = packetEntries(nationalBudgetCases, "nationalBudgetCases", isNationalBudgetCase, v2)
      .map((item) => ({ ...item, scopedKey: item.scopedKey ?? "" }));
    const newLocal = newPacketEntries(state.localCases, importedLocal, (item) => item.caseId);
    const newNational = newPacketEntries(state.nationalContracts, importedNational, (item) => item.contractId);
    const newBudget = newPacketEntries(state.nationalBudgetCases, importedBudget, budgetCaseKey);

    state = {
      ...state,
      ...patch,
      localCases: [...state.localCases, ...newLocal],
      nationalContracts: [...state.nationalContracts, ...newNational],
      nationalBudgetCases: [...state.nationalBudgetCases, ...newBudget],
    };
    persistAndNotify();
    return {
      kind: "editable",
      localAdded: newLocal.length,
      nationalAdded: newNational.length,
      budgetAdded: newBudget.length,
      warnings: [],
    };
  },
};
