export type ProcurementScope = "local" | "national";
export type WarningStage = "pre_award" | "award";

export interface WarningRecord {
  label: string;
  reference: string;
  source_title: string;
  source_url: string | null;
  amount_php: number | null;
  amount_label: string | null;
  record_date: string | null;
  status: string;
  scope: string | null;
}

export interface WarningCase {
  case_id: string;
  title: string;
  entity: string;
  sector: string;
  fund: string | null;
  fiscal_year: number;
  authority_scope: ProcurementScope;
  stage: WarningStage;
  decision_date: string | null;
  snapshot_date: string | null;
  historical: boolean;
  signal: string;
  review_note: string | null;
  evidence_status: "needs_records" | "documented";
  review_office: string;
  question: string;
  requests: string[];
  records: WarningRecord[];
}

export interface WarningResponse {
  items: WarningCase[];
  total: number;
  page: number;
  page_size: number;
  entities: string[];
  funds: string[];
  coverage: Array<{
    source: string;
    status: "available" | "unavailable";
    case_count: number;
    snapshot_date: string | null;
  }>;
}

export const stageLabels: Record<WarningStage, string> = {
  pre_award: "Before award",
  award: "Award recorded",
};

export const evidenceLabels = {
  needs_records: "Needs records",
  documented: "Documented match",
};

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export function warningDate(value: string | null, fallback = "Date unavailable"): string {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? dateFormat.format(timestamp) : fallback;
}

export function evidenceHref(value: string | null): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    // An unavailable source link can still be represented by its title and reference.
  }
}

export function procurementPacketHref(scope: ProcurementScope, caseId?: string): string {
  const params = new URLSearchParams({ packet: "procurement", scope });
  if (caseId) params.set("case", caseId);
  return `/hearing-agenda?${params}`;
}
