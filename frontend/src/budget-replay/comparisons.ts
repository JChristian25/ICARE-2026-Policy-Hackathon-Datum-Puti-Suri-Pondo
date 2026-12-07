export interface ReplaySnapshot {
  id: string;
  label: string;
  status: string;
  amount: number | null;
  denominator: number;
  source: { label: string; url: string };
  locator?: string;
  recordUrl?: string;
}

export interface ReplayComparison {
  id: string;
  entity: string;
  series: "nta" | "release";
  before: ReplaySnapshot;
  after: ReplaySnapshot;
  question: string;
}

export const replayHref = "/fiscal-context?view=replay";
export const replayAgendaHref = "/hearing-agenda?packet=replay";
const storagePrefix = "tatag:budget-replay-comparison:v1:";

const money = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", notation: "compact", maximumFractionDigits: 2,
});

export function formatAmount(amount: number | null, compact = false): string {
  return amount === null ? "No record" : (compact ? compactMoney : money).format(amount);
}

export function formatChange(before: number | null, after: number | null): string {
  if (before === null || after === null) return "No comparable amount";
  const change = after - before;
  return (change > 0 ? "+" : change < 0 ? "−" : "") + formatAmount(Math.abs(change));
}

function isSnapshot(value: unknown): value is ReplaySnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<ReplaySnapshot>;
  return typeof snapshot.id === "string" && typeof snapshot.label === "string" && typeof snapshot.status === "string"
    && (snapshot.amount === null || Number.isSafeInteger(snapshot.amount))
    && typeof snapshot.denominator === "number" && snapshot.denominator > 0
    && typeof snapshot.source?.label === "string"
    && typeof snapshot.source.url === "string" && snapshot.source.url.startsWith("https://www.dbm.gov.ph/")
    && (snapshot.locator === undefined || typeof snapshot.locator === "string")
    && (snapshot.recordUrl === undefined || (typeof snapshot.recordUrl === "string"
      && snapshot.recordUrl.startsWith("https://api.compass.gov.ph/")));
}

function isComparison(value: unknown): value is ReplayComparison {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<ReplayComparison>;
  return typeof entry.id === "string" && typeof entry.entity === "string" && typeof entry.question === "string"
    && (entry.series === "nta" || entry.series === "release")
    && isSnapshot(entry.before) && isSnapshot(entry.after);
}

function readComparison(key: string): ReplayComparison | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const entry: unknown = JSON.parse(raw);
  if (!isComparison(entry)) throw new Error("Saved comparison could not be read in this browser.");
  return entry;
}

export function readComparisons(): ReplayComparison[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(storagePrefix))
    .map(readComparison)
    .filter((entry) => entry !== null)
    .sort((first, second) =>
      first.entity.localeCompare(second.entity, "en-PH") || second.after.id.localeCompare(first.after.id));
}

export function saveComparison(comparison: ReplayComparison, preserveQuestion = false) {
  const key = storagePrefix + comparison.id;
  const existing = preserveQuestion ? readComparison(key) : null;
  const saved = existing ? { ...comparison, question: existing.question } : comparison;
  localStorage.setItem(key, JSON.stringify(saved));
}
