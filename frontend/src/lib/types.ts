export type PrioritizationBasis =
  | "Program gap (PHP)"
  | "Gap / ARI (%)"
  | "Gap per resident (PHP)";

export interface PopulationContext {
  status: "available" | "unavailable";
  population: number | null;
  reference_year: number | null;
  vintage_match: "same_year" | "cross_vintage" | "unavailable";
  psgc: string | null;
  psgc_name: string | null;
  income_class: string | null;
  city_class: string | null;
  gap_per_resident_php: number | null;
  app_per_resident_php: number | null;
  exp_per_resident_php: number | null;
  caveat: string;
  source: {
    label: string;
    url: string;
    snapshot: string;
  } | null;
}

export interface ProcurementAward {
  reference_id: string | null;
  contract_no: string | null;
  title: string;
  procuring_entity: string;
  award_date: string | null;
  fiscal_year: number | null;
  award_amount_php: number | null;
  category: string | null;
  business_category: string | null;
  infra_type: string | null;
  awardee_name: string | null;
  source_url: string | null;
  match_strength: "verified_direct" | "related_context" | "ambiguous_or_general";
  relevance_reason: string;
  funding_source_status: string;
}

export interface ProcurementContext {
  status: "pilot_available" | "outside_pilot" | "no_records";
  agency_slug: string | null;
  agency_name: string | null;
  coverage_note: string;
  summary: {
    total_entity_awards: number;
    direct_count: number;
    direct_total_php: number | null;
    related_count: number;
    related_total_php: number | null;
    categories: {
      category: string;
      count: number;
      total_php: number | null;
    }[];
  } | null;
  awards: ProcurementAward[];
  documentary_questions: string[];
  caveats: string[];
  source: {
    label: string;
    url: string;
    retrieved_date: string;
  } | null;
}

export interface HazardContext {
  status: "available" | "unavailable";
  note: string;
  indicator_label?: string | null;
  value?: number | null;
  unit?: string | null;
  exposure_tier?: string | null;
  lgu_area_km2?: number | null;
  noah_portal_url?: string | null;
  flood_100yr?: {
    covered: boolean;
    high_pct: number | null;
    med_pct: number | null;
    low_pct: number | null;
    high_med_pct: number | null;
    any_pct: number | null;
    high_km2?: number | null;
    med_km2?: number | null;
    low_km2?: number | null;
  } | null;
  storm_surge_ssa4?: {
    covered: boolean;
    high_pct: number | null;
    med_pct: number | null;
    low_pct: number | null;
    any_pct: number | null;
  } | null;
  source?: {
    label: string;
    url: string;
  } | null;
}

export interface ContractHazardSiting {
  status: "available" | "unavailable";
  siting_class: string;
  flood_100yr_covered?: boolean;
  flood_100yr_exact_level?: number | null;
  flood_100yr_buf250_level?: number | null;
  flood_100yr_buf500_level?: number | null;
  nearest_flood_m?: number | null;
  nearest_high_flood_m?: number | null;
  storm_surge_ssa4_exact_level?: number | null;
  storm_surge_ssa4_buf250_level?: number | null;
  note: string;
  source?: {
    label: string;
    url: string;
  } | null;
  noah_portal_url?: string | null;
}

export interface StructuredPrompt {
  id: string;
  category: string;
  text: string;
  rationale?: string;
  authority?: string;
}

export interface ExploreRow {
  case_id: string;
  "LGU NAME": string;
  PROVINCE: string;
  REGION: string;
  "LGU TYPE": string;
  Period?: string;
  Result: string;
  Reason: string;
  "Earlier %": number | null;
  "Latest %": number | null;
  "Program appropriation (PHP)"?: number | null;
  "Program expenditure (PHP)"?: number | null;
  "Program gap (PHP)": number | null;
  "Gap / ARI (%)": number | null;
  "ARI availability"?: string | null;
  "Statutory flags": string | null;
  psgc?: string | null;
  boundary_id?: string | null;
  population?: number | null;
  population_year?: number | null;
  population_vintage?: "same_year" | "cross_vintage" | "unavailable" | null;
  income_class?: string | null;
  city_class?: string | null;
  triage_tier?: string;
  "Program gap per resident (PHP)"?: number | null;
  "Appropriation per resident (PHP)"?: number | null;
  "Expenditure per resident (PHP)"?: number | null;
  has_procurement_pilot?: boolean;
  procurement_related_count?: number | null;
  hazard_flood_high_med_pct?: number | null;
  hazard_flood_high_pct?: number | null;
  hazard_flood_any_pct?: number | null;
  hazard_storm_surge_pct?: number | null;
  hazard_exposure_tier?: string | null;
  scenario_meets?: boolean | null;
}

export interface ExploreResponse {
  years: number[];
  year: number;
  threshold: number;
  years_required: number;
  is_scenario: boolean;
  screening_rule: {
    threshold_pct: number;
    operator: string;
    years_required: number;
  };
  scope: {
    year: number;
    region: string;
    province: string;
    lgu_type: string;
  };
  rates: {
    flagged_of_assessable_pct: number | null;
    unable_of_observed_pct: number | null;
  };
  counts: {
    assessable: number;
    meets: number;
    outside: number;
    unable: number;
  };
  baseline_counts?: {
    assessable: number;
    meets: number;
    outside: number;
    unable: number;
  };
  population: number;
  decline_count: number;
  options: {
    years: number[];
    regions: string[];
    provinces: string[];
    types: string[];
  };
  page: number;
  page_size: number;
  total: number;
  matched_rows: number;
  rows: ExploreRow[];
  supplemental_coverage?: {
    population_matched_in_scope: number;
    population_total_in_scope: number;
    population_reference_year: number | null;
    procurement_pilot_lgus_in_scope: number;
    hazard_matched_in_scope?: number;
    hazard_status: "available" | "unavailable";
    hazard_note: string;
  };
}

export interface ExploreMapProperties {
  case_id: string;
  boundary_id: string;
  psgc: string | null;
  name: string;
  province: string;
  region: string;
  lgu_type: string;
  result: string;
  scenario_meets?: boolean | null;
  decline?: boolean;
  earlier_pct: number | null;
  latest_pct: number | null;
  program_gap_php: number | null;
  gap_ari_pct: number | null;
  gap_per_resident_php: number | null;
  population: number | null;
  population_year: number | null;
  population_vintage: "same_year" | "cross_vintage" | "unavailable";
  has_procurement_pilot: boolean;
  hazard_flood_high_med_pct?: number | null;
  hazard_flood_high_pct?: number | null;
  hazard_flood_any_pct?: number | null;
  hazard_storm_surge_pct?: number | null;
  hazard_exposure_tier?: string | null;
}

export interface ExploreMapResponse {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    id: string;
    geometry: GeoJSON.Geometry;
    properties: ExploreMapProperties;
  }[];
  year: number;
  threshold: number;
  years_required: number;
  lgu_type: string;
  layer: string;
  mapped_count: number;
  unmapped_count: number;
  unmapped_lgus: {
    case_id: string;
    name: string;
    province: string;
    region: string;
    lgu_type: string;
    result: string;
    scenario_meets?: boolean | null;
    decline?: boolean;
    program_gap_php: number | null;
  }[];
  layer_meta: {
    source: string;
    reference_year: string;
    hazard_status: "available" | "unavailable";
    hazard_note: string;
    hazard_source?: string | null;
  };
}

export interface FiscalComposition {
  fiscal_year: number;
  status: "available" | "missing" | "invalid_denominator" | "ambiguous";
  reason: string | null;
  match_method: "exact" | "lgu_key" | null;
  ari_php: number | null;
  transfer_label: string;
  transfer_php: number | null;
  local_revenue_php: number | null;
  other_shares_php?: number | null;
  interest_php?: number | null;
  transfer_share_pct: number | null;
  local_revenue_share_pct: number | null;
  share_basis?: string;
  preliminary: boolean;
  source: {
    dataset: string;
    file: string;
    sheet: string;
    fiscal_year: number;
  } | null;
}

export interface HistoryPoint {
  fiscal_year: number;
  program_utilization_pct: number | null;
  status?: string;
  reason: string | null;
  above_100_pct: boolean;
  preliminary: boolean;
}

export interface CompareItem {
  case_id: string;
  year: number;
  lgu_name: string;
  province: string;
  region: string;
  lgu_type: string;
  result: string;
  reason: string;
  earlier_pct: number | null;
  latest_pct: number | null;
  program_appropriation_php: number | null;
  program_expenditure_php: number | null;
  program_gap_php: number | null;
  ari_php: number | null;
  gap_ari_pct: number | null;
  statutory_flags: string[];
  summary_finding: string;
  short_question: string;
  population_context: PopulationContext;
  fiscal_composition: FiscalComposition;
  history_series: HistoryPoint[];
  procurement_context: ProcurementContext;
  hazard_context: HazardContext;
  rank_positions: {
    gap_php_rank: number | null;
    gap_php_total: number;
    gap_ari_rank: number | null;
    gap_ari_total: number;
    gap_per_resident_rank: number | null;
    gap_per_resident_total: number;
  };
  sources: string[];
  structured_questions: StructuredPrompt[];
  structured_requests: StructuredPrompt[];
}

export interface CompareResponse {
  items: CompareItem[];
  compatibility_notes: string[];
  year_span: string;
  mixed_types: boolean;
  mixed_years: boolean;
}

export interface CrossSourceContext {
  status: "matched" | "unmatched" | "ambiguous";
  snapshot_date: string | null;
  latest_status: string | null;
  latest_progress_pct: number | null;
  latest_budget_php: number | null;
  source_url: string | null;
  note: string;
}

export interface RegistryDataset {
  id: string;
  dataset_name: string;
  category: "primary" | "supplemental" | "deferred";
  original_agency: string;
  intermediary: string | null;
  source_url: string;
  reference_year: string;
  retrieval_date: string;
  snapshot_version: string;
  license_and_attribution: string;
  sha256: string | null;
  fields_used: string[];
  join_methodology: string;
  match_coverage: string;
  known_limitations: string[];
  reason_for_integration: string;
  required_disclosure_or_approval: string;
  status: "integrated" | "pilot" | "bundled" | "deferred";
}

export interface RegistryResponse {
  primary_datasets: RegistryDataset[];
  supplemental_datasets: RegistryDataset[];
  join_summary: Record<string, unknown>;
  formulas: {
    name: string;
    formula: string;
    note: string;
  }[];
  reproducibility: {
    acquisition_command: string;
    build_command: string;
    offline_ready: boolean;
  };
  organizer_disclosures: {
    required_for_hackathon: boolean;
    note: string;
    items: {
      dataset: string;
      status: string;
      action_needed: string;
    }[];
  };
}
