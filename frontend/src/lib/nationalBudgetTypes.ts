import type { StructuredPrompt } from "./types";

export type VerificationTier =
  | "primary_record_verified"
  | "primary_listing_verified"
  | "derived_lead";

export interface TaggedAmount {
  status: "documented" | "modeled" | "unknown" | "not_applicable";
  centavos: number | null;
  display_override?: string | null;
  reason?: string | null;
  unit_note?: string | null;
}

export interface SourceCitation {
  issuer: string;
  document_title: string;
  fiscal_year: number;
  section: string;
  page_or_table: string;
  url: string;
  document_date: string | null;
  first_verified_public_date: string | null;
  as_of_date: string | null;
  retrieved_at: string;
  verification_tier: VerificationTier;
}

export interface BudgetStageRecord {
  stage_id: string;
  stage_order: number;
  stage_label: string;
  fiscal_year: number;
  funding_class: string;
  scope_type: "project_specific" | "shared_pool" | "multi_project_order" | "agency_level" | "unresolved";
  scope_note: string;
  amount: TaggedAmount;
  document_date: string | null;
  first_verified_public_date: string | null;
  instrument_ref: string | null;
  empowered_office: string;
  what_it_proves: string;
  what_remains_unknown: string | null;
  verification_tier: VerificationTier;
  citations: SourceCitation[];
}

export interface NationalBudgetLineKey {
  appropriation_fy: number;
  department_code: string;
  agency_code: string;
  operating_unit_code: string | null;
  program_code_system: string;
  program_code: string;
  fund_code: string | null;
  appropriation_type: "programmed" | "unprogrammed" | "mixed" | "unresolved";
  scoped_key: string;
}

export interface LegalEventRecord {
  event_id: string;
  event_date: string;
  case_title: string;
  docket_numbers: string[];
  status: string;
  summary: string;
  relevance_to_case: string;
  citations: SourceCitation[];
}

export interface MissingEvidenceItem {
  id: string;
  title: string;
  custodian_office: string;
  legal_basis: string;
  why_needed: string;
}

export interface NationalBudgetRequestPrompt extends StructuredPrompt {
  rationale: string;
  authority: string;
  custodian: string;
  legal_basis: string;
}

export interface NationalBudgetCaseSummary {
  case_id: string;
  fiscal_year: number;
  project_title: string;
  department_code: string;
  department_name: string;
  agency_code: string;
  agency_name: string;
  operating_unit_code: string | null;
  operating_unit_name: string | null;
  program_code_system: string;
  program_code: string;
  scoped_key: string;
  headline_signal: string;
  shift_category: string;
  earliest_public_date: string | null;
  earliest_public_note: string;
  empowered_office: string;
  proposed_amount: TaggedAmount;
  enacted_programmed_amount: TaggedAmount;
  verified_allotment_amount: TaggedAmount;
  payment_evidence_amount: TaggedAmount;
  verification_tier: VerificationTier;
  related_case_ids: string[];
  tags: string[];
}

export interface NationalBudgetCaseDetail extends NationalBudgetCaseSummary {
  summary_finding: string;
  caveat: string;
  line_keys: NationalBudgetLineKey[];
  stages: BudgetStageRecord[];
  legal_events: LegalEventRecord[];
  identity_warnings: string[];
  structured_questions: NationalBudgetRequestPrompt[];
  structured_requests: NationalBudgetRequestPrompt[];
  missing_evidence: MissingEvidenceItem[];
}

export interface NationalBudgetCasesResponse {
  snapshot_version: string;
  snapshot_sha256: string;
  discovery_available: boolean;
  count: number;
  cases: NationalBudgetCaseSummary[];
  stress_fixture_available: boolean;
}

interface DiscoverBudgetIdentity {
  scoped_key: string;
  fiscal_year: number;
  department_code: string;
  department_name: string;
  agency_code: string;
  agency_name: string;
  program_code: string;
  description: string;
  verification_tier: "derived_lead";
  curated_case_id: string | null;
}

interface DiscoverBudgetComparison {
  nep_php: number | null;
  gaa_programmed_php: number | null;
  delta_php: number | null;
  delta_pct: number | null;
  nep_records: number | null;
  gaa_line_items: number | null;
}

export interface DiscoverBudgetRow extends DiscoverBudgetIdentity, DiscoverBudgetComparison {
  gaa_leaf_php: number | null;
  rollup_warning: string | null;
}

export interface DiscoverBudgetResponse {
  available: boolean;
  unavailable_reason: string | null;
  fiscal_year: number;
  available_years: number[];
  departments: { code: string; name: string }[];
  total: number;
  page: number;
  page_size: number;
  caveat: string;
  rows: DiscoverBudgetRow[];
}

export interface DiscoverBudgetDetailResponse extends DiscoverBudgetIdentity {
  comparison: DiscoverBudgetComparison | null;
  gaa_leaf_rows: {
    gaa_row_id: number;
    fund_code: string | null;
    fund_sub_category: string | null;
    operating_unit: string | null;
    region: string | null;
    expense_class: string | null;
    object_description: string | null;
    amount_php: number;
  }[];
  structural_zero_count: number;
  total_leaf_php: number;
  caveat: string;
}

export interface RailComponentResult {
  component_id: string;
  label: string;
  funding_class: "loan_proceeds" | "gop_counterpart";
  program_code: string;
  nep_php: number;
  house_php: number;
  senate_php: number;
  gaa_php: number;
  gaa_row_ids: number[];
  gaa_breakdown: { fund_code: string; label: string; amount_php: number; gaa_row_id: number }[];
  curated_case_id: string;
  stages: BudgetStageRecord[];
  agenda_change: "Added" | "Deferred" | "Retained" | "Excluded";
}

interface RailSelection {
  selected_ids: string[];
  selected_php: number;
  coverage_pct: number;
}

export interface RailSensitivityRow {
  slots: number;
  materiality: RailSelection;
  gop_reserve: RailSelection;
}

export interface RailSimulatorResponse extends RailSelection {
  fiscal_year: number;
  slots: number;
  policy: "materiality" | "gop_reserve";
  denominator_php: number;
  components: RailComponentResult[];
  sensitivity: RailSensitivityRow[];
  unprogrammed_context: BudgetStageRecord[];
  missing_evidence: MissingEvidenceItem[];
  caveat: string;
}
