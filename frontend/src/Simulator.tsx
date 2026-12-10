import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import gsap from "gsap";
import useMediaQuery from "@mui/material/useMediaQuery";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
import { useDrawingArea, useXScale, useYScale } from "@mui/x-charts/hooks";
import { keepPreviousData, useMutation, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { ArrowRight, HelpCircle, RotateCcw } from "lucide-react";
import { actionToast } from "./components/ui/ActionToast";
import { AnimatedNumber } from "./components/ui/AnimatedNumber";
import { BudgetEvidenceTable } from "./components/ui/BudgetEvidenceTable";
import { Button } from "./components/ui/button";
import { EvidenceDrawer } from "./components/ui/EvidenceDrawer";
import { MetricStrip } from "./components/ui/MetricStrip";
import { PageHeader } from "./components/ui/PageHeader";
import { RangeSlider } from "./components/ui/RangeSlider";
import { SegmentedControl } from "./components/ui/SegmentedControl";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { AuthorityTag } from "./components/ui/StatusBadge";
import { Tabs, TabsList, TabsPanel, TabsTab } from "./components/ui/Tabs";
import { Tooltip } from "./components/ui/Tooltip";
import { UtilMeter } from "./components/ui/UtilMeter";
import { agendaStore } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import {
  formatCompactPhp,
  formatCountLabel,
  formatInt,
  formatPct,
  formatPerResident,
  formatPhp,
  formatPopulation,
} from "./lib/format";
import type {
  MissingEvidenceItem,
  NationalBudgetCaseDetail,
  RailComponentResult,
  RailSimulatorResponse,
  SourceCitation,
} from "./lib/nationalBudgetTypes";
import { caseHref, exploreHref, hearingAgendaHref, infrastructureHref, nationalBudgetCaseHref, navigate } from "./lib/router";
import type { PrioritizationBasis } from "./lib/types";
import "./simulator.css";

type BasisId = "gap_php" | "gap_ari" | "gap_per_resident";
type RecoveryScope = "top_n" | "all_flagged";
type SimTab = "capacity" | "recovery" | "dpwh" | "rail";
type RailPolicy = RailSimulatorResponse["policy"];

const VALID_BASES = new Set<BasisId>(["gap_php", "gap_ari", "gap_per_resident"]);
const VALID_SCOPES = new Set<RecoveryScope>(["top_n", "all_flagged"]);
const VALID_TABS = new Set<SimTab>(["capacity", "recovery", "dpwh", "rail"]);
const RAIL_POLICY_LABELS: Record<RailPolicy, string> = {
  materiality: "Financial Materiality",
  gop_reserve: "Reserve 1 GOP Counterpart Slot",
};
const RAIL_POLICIES: RailPolicy[] = ["materiality", "gop_reserve"];
const AUDIT_BASELINE = "published two-year, 50% rule in this assessable cohort";
const DPWH_BASELINE = "90-day schedule cutoff and 1.5× IQR price screen in this scope";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const BASIS_COLORS: Record<BasisId, string> = {
  gap_php: "var(--ink-primary)",
  gap_ari: "var(--warn-bar)",
  gap_per_resident: "var(--ok-bar)",
};

function parseIntClamped(raw: string | null, min: number, max: number, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

function parseFloatClamped(raw: string | null, min: number, max: number, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

function parseInitialSimulatorState(): { params: SimParams; tab: SimTab } {
  const qs = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const basisRaw = qs.get("basis") as BasisId | null;
  const scopeRaw = qs.get("recovery_scope") as RecoveryScope | null;
  const tabRaw = qs.get("tab") as SimTab | null;
  const yearsReqRaw = Number(qs.get("years_required"));

  return {
    tab: tabRaw && VALID_TABS.has(tabRaw) ? tabRaw : "capacity",
    params: {
      year: parseIntClamped(qs.get("year"), 2019, 2025, DEFAULT_PARAMS.year),
      threshold: parseIntClamped(qs.get("threshold"), 10, 90, DEFAULT_PARAMS.threshold),
      years_required: yearsReqRaw === 1 || yearsReqRaw === 2 ? yearsReqRaw : DEFAULT_PARAMS.years_required,
      basis: basisRaw && VALID_BASES.has(basisRaw) ? basisRaw : DEFAULT_PARAMS.basis,
      capacity: parseIntClamped(qs.get("capacity"), 5, 200, DEFAULT_PARAMS.capacity),
      target_utilization: parseIntClamped(qs.get("target_utilization"), 20, 95, DEFAULT_PARAMS.target_utilization),
      recovery_scope: scopeRaw && VALID_SCOPES.has(scopeRaw) ? scopeRaw : DEFAULT_PARAMS.recovery_scope,
      region: qs.get("region")?.trim() ?? DEFAULT_PARAMS.region,
      threshold_days: parseIntClamped(qs.get("threshold_days"), 15, 365, DEFAULT_PARAMS.threshold_days),
      price_iqr_mult: parseFloatClamped(qs.get("price_iqr_mult"), 0.5, 3.0, DEFAULT_PARAMS.price_iqr_mult),
      fc_region: qs.get("fc_region")?.trim() ?? DEFAULT_PARAMS.fc_region,
      rail_slots: parseIntClamped(qs.get("rail_slots"), 1, 4, DEFAULT_PARAMS.rail_slots),
      rail_policy: qs.get("rail_policy") === "gop_reserve" ? "gop_reserve" : DEFAULT_PARAMS.rail_policy,
    },
  };
}

interface FilingSimParams {
  year: number;
  threshold: number;
  years_required: 1 | 2;
  basis: BasisId;
  capacity: number;
  target_utilization: number;
  recovery_scope: RecoveryScope;
  region: string;
  threshold_days: number;
  price_iqr_mult: number;
  fc_region: string;
}

interface SimParams extends FilingSimParams {
  rail_slots: number;
  rail_policy: RailPolicy;
}

const DEFAULT_PARAMS: SimParams = {
  year: 2024,
  threshold: 50,
  years_required: 2,
  basis: "gap_php",
  capacity: 25,
  target_utilization: 60,
  recovery_scope: "top_n",
  region: "",
  threshold_days: 90,
  price_iqr_mult: 1.5,
  fc_region: "",
  rail_slots: 2,
  rail_policy: "materiality",
};

const BASIS_TO_SORT: Record<BasisId, PrioritizationBasis> = {
  gap_php: "Program gap (PHP)",
  gap_ari: "Gap / ARI (%)",
  gap_per_resident: "Gap per resident (PHP)",
};

interface SimulatorResponse {
  params: FilingSimParams;
  years: number[];
  regions: string[];
  audit_capacity: {
    assessable_count: number;
    baseline_count: number;
    flagged_count: number;
    single_year_recovered_count?: number;
    flagged_gap_php: number;
    flagged_population: number;
    flagged_population_raw?: number;
    double_counted_population?: number;
    triage_summary?: Record<string, number>;
    basis_comparison: {
      basis: BasisId;
      label: string;
      reviewed: number;
      gap_covered_php: number;
      gap_coverage_pct: number;
      population_covered: number;
      population_covered_raw?: number;
      population_overlap_removed?: number;
      population_coverage_pct: number;
    }[];
    coverage_curve: {
      n: number;
      gap_php: number;
      gap_ari: number;
      gap_per_resident: number;
    }[];
    top_queue: {
      rank: number;
      case_id: string;
      REGION: string;
      PROVINCE: string;
      "LGU NAME": string;
      "LGU TYPE": string;
      "Earlier %": number | null;
      "Latest %": number | null;
      "Program gap (PHP)": number | null;
      "Gap / ARI (%)": number | null;
      "Program gap per resident (PHP)": number | null;
      population: number | null;
      "Program appropriation (PHP)": number | null;
      "Program expenditure (PHP)": number | null;
      unlocked_php: number;
    }[];
  };
  utilization_recovery: {
    scope: RecoveryScope;
    target_utilization: number;
    lgus_in_scope: number;
    lgus_lifted: number;
    current_spent_php: number;
    projected_spent_php: number;
    unlocked_php: number;
    current_gap_php: number;
    remaining_gap_php: number;
    avg_lift_pp: number;
    regions: {
      region: string;
      lgus: number;
      current_gap_php: number;
      unlocked_php: number;
    }[];
  };
  dpwh_simulation: {
    threshold_days: number;
    price_iqr_mult: number;
    region: string;
    regions: string[];
    summary: {
      total_contracts: number;
      flagged_any: number;
      schedule_flagged: number;
      price_flagged: number;
      flagged_both: number;
      above_abc_count?: number;
      total_flagged_cost: number;
      total_portfolio_cost: number;
      flagged_cost_share_pct: number;
    };
    baseline_summary: {
      total_contracts: number;
      flagged_any: number;
      schedule_flagged: number;
      price_flagged: number;
      flagged_both: number;
      total_flagged_cost: number;
      total_portfolio_cost: number;
      flagged_cost_share_pct: number;
    };
    curve: {
      days: number;
      schedule_flagged: number;
      flagged_any: number;
      total_flagged_cost: number;
    }[];
    top_contracts: {
      contract_id: string;
      implementing_office: string | null;
      region: string | null;
      typeof_work: string | null;
      contract_cost: number | null;
      max_variance_days: number | null;
      award_to_abc: number | null;
      custom_fence: number | null;
      schedule_review: boolean;
      price_review: boolean;
    }[];
  };
}

function buildQuery(params: FilingSimParams): string {
  const qs = new URLSearchParams({
    year: String(params.year),
    threshold: String(params.threshold),
    years_required: String(params.years_required),
    basis: params.basis,
    capacity: String(params.capacity),
    target_utilization: String(params.target_utilization),
    recovery_scope: params.recovery_scope,
    threshold_days: String(params.threshold_days),
    price_iqr_mult: String(params.price_iqr_mult),
  });
  if (params.region) qs.set("region", params.region);
  if (params.fc_region) qs.set("fc_region", params.fc_region);
  return qs.toString();
}

function signedDelta(value: number, formatter: (n: number) => string): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatter(Math.abs(value))}`;
}

function formatSignedPp(value: number): string {
  return signedDelta(value, (n) => `${n.toFixed(2)} pp`);
}

export default function Simulator() {
  const [initial] = useState(parseInitialSimulatorState);
  const [{ draft, committed }, setParams] = useState({ draft: initial.params, committed: initial.params });
  const [activeTab, setActiveTab] = useState<SimTab>(initial.tab);

  // Debounce slider updates slightly so rapid dragging stays smooth without spamming API.
  useEffect(() => {
    if (draft === committed) return;
    const id = window.setTimeout(() => {
      setParams((current) => current.draft === draft ? { draft, committed: draft } : current);
    }, 120);
    return () => window.clearTimeout(id);
  }, [draft, committed]);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (activeTab !== "capacity") qs.set("tab", activeTab);
    if (committed.year !== DEFAULT_PARAMS.year) qs.set("year", String(committed.year));
    if (committed.threshold !== DEFAULT_PARAMS.threshold) qs.set("threshold", String(committed.threshold));
    if (committed.years_required !== DEFAULT_PARAMS.years_required) qs.set("years_required", String(committed.years_required));
    if (committed.basis !== DEFAULT_PARAMS.basis) qs.set("basis", committed.basis);
    if (committed.capacity !== DEFAULT_PARAMS.capacity) qs.set("capacity", String(committed.capacity));
    if (committed.target_utilization !== DEFAULT_PARAMS.target_utilization) qs.set("target_utilization", String(committed.target_utilization));
    if (committed.recovery_scope !== DEFAULT_PARAMS.recovery_scope) qs.set("recovery_scope", committed.recovery_scope);
    if (committed.region) qs.set("region", committed.region);
    if (committed.threshold_days !== DEFAULT_PARAMS.threshold_days) qs.set("threshold_days", String(committed.threshold_days));
    if (committed.price_iqr_mult !== DEFAULT_PARAMS.price_iqr_mult) qs.set("price_iqr_mult", String(committed.price_iqr_mult));
    if (committed.fc_region) qs.set("fc_region", committed.fc_region);
    if (committed.rail_slots !== DEFAULT_PARAMS.rail_slots) qs.set("rail_slots", String(committed.rail_slots));
    if (committed.rail_policy !== DEFAULT_PARAMS.rail_policy) qs.set("rail_policy", committed.rail_policy);
    const nextUrl = qs.size ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (nextUrl !== window.location.pathname + window.location.search) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }, [committed, activeTab]);

  const queryStr = buildQuery(committed);
  const query = useQuery(
    {
      queryKey: queryKeys.simulator(queryStr),
      queryFn: ({ signal }) =>
        fetchJson<SimulatorResponse>(`/api/simulator?${queryStr}`, signal),
      placeholderData: keepPreviousData,
      enabled: activeTab !== "rail",
    },
    queryClient,
  );

  const railQuery = useQuery(
    {
      queryKey: queryKeys.railSimulator(committed.rail_slots, committed.rail_policy),
      queryFn: ({ signal }) => fetchJson<RailSimulatorResponse>(
        `/api/national-budget/rail-simulator?slots=${committed.rail_slots}&policy=${committed.rail_policy}`,
        signal,
      ),
      placeholderData: keepPreviousData,
      enabled: activeTab === "rail",
    },
    queryClient,
  );
  const activeQuery = activeTab === "rail" ? railQuery : query;
  const data = query.data;
  const applied = data?.params;
  const activeBasis = data?.audit_capacity.basis_comparison.find(({ basis }) => basis === applied?.basis);
  const populationOverlap = activeBasis?.population_overlap_removed ?? 0;
  const isDefault = (Object.keys(DEFAULT_PARAMS) as (keyof SimParams)[]).every(
    (key) => draft[key] === DEFAULT_PARAMS[key],
  );
  const patch = (next: Partial<SimParams>, immediate = false) => {
    setParams((current) => {
      const updated = { ...current.draft, ...next };
      return { draft: updated, committed: immediate ? updated : current.committed };
    });
  };

  const resetIconRef = useRef<SVGSVGElement>(null);

  const resetAll = () => {
    setParams({ draft: DEFAULT_PARAMS, committed: DEFAULT_PARAMS });
    if (
      resetIconRef.current &&
      typeof window !== "undefined" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      gsap.fromTo(
        resetIconRef.current,
        { rotation: 180 },
        { rotation: 0, duration: 0.36, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
      );
    }
  };

  return (
    <div className="simulator">
      <PageHeader
        title="Policy Simulator"
        subtitle="Model LGU hearing capacity, utilization targets, DPWH screening cutoffs, and FY2026 rail hearing slots."
        actions={
          <>
            {activeTab !== "rail" && (
              <label className="field">
                Review period
                <select
                  value={draft.year}
                  onChange={(e) => patch({ year: Number(e.target.value) }, true)}
                >
                  {(data?.years ?? [2019, 2020, 2021, 2022, 2023, 2024, 2025]).map((y) => (
                    <option key={y} value={y}>{`FY${y - 1}–FY${y}`}</option>
                  ))}
                </select>
              </label>
            )}
            <Button variant="outline" disabled={isDefault} onClick={resetAll}>
              <RotateCcw ref={resetIconRef} size={14} aria-hidden="true" /> Reset parameters
            </Button>
          </>
        }
      />

      <Tabs className="sim-modules" value={activeTab} onValueChange={(value) => { if (VALID_TABS.has(value as SimTab)) setActiveTab(value as SimTab); }}>
          <div className="sim-toolbar">
            <TabsList className="segmented-tabs" aria-label="Simulation modules">
              <Tooltip content="Compare the reported gap and deduplicated population represented by modeled hearing queues.">
                <TabsTab value="capacity">Audit Capacity &amp; Coverage</TabsTab>
              </Tooltip>
              <Tooltip content="Estimate the additional expenditure implied by a hypothetical utilization target">
                <TabsTab value="recovery">Utilization What-If</TabsTab>
              </Tooltip>
              <Tooltip content="Test stricter or looser DPWH schedule variance day cutoffs and Tukey price-outlier multipliers.">
                <TabsTab value="dpwh">DPWH Flood-Control Cutoffs</TabsTab>
              </Tooltip>
              <TabsTab value="rail">FY2026 Rail Hearing Slots</TabsTab>
            </TabsList>
            <span
              className="sim-live-pill"
              data-fetching={activeQuery.isFetching ? "true" : undefined}
              role="status"
              aria-live="polite"
            >
              <span className="sim-live-dot" aria-hidden="true" />
              {activeQuery.isFetching ? "Updating scenario…" : "Scenario results from reported filings"}
            </span>
          </div>

          {activeTab !== "rail" && query.isPending && !data && <LoadingState label="Initializing policy simulator models…" />}
          {activeTab !== "rail" && query.isError && (
            <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
          )}

          {data && applied && <>
          {/* ----------------------------------------------------------------
             TAB 1: Audit Capacity & Coverage Simulator
             ---------------------------------------------------------------- */}
          <TabsPanel value="capacity" className="sim-tab-panel">
            <div className="sim-question-banner" role="note">
              <HelpCircle size={16} aria-hidden="true" />
              <div>
                <strong>If the cutoff or hearing slots change, which LGUs make the shortlist?</strong>
                <span>{formatInt(data.audit_capacity.flagged_count)} LGUs reported spending below {applied.threshold}% {applied.years_required === 1 ? `in FY${applied.year}` : "in both fiscal years"}.</span>
              </div>
            </div>
            <MetricStrip
              label="Simulated LDRRMF audit cohort summary"
              metrics={[
                {
                  label: "LGUs matching the simulated rule",
                  value: <AnimatedNumber value={data.audit_capacity.flagged_count} formatter={formatInt} />,
                  detail: `${signedDelta(
                    data.audit_capacity.flagged_count - data.audit_capacity.baseline_count, formatInt,
                  )} vs ${AUDIT_BASELINE}`,
                },
                {
                  label: "Reported gap represented in modeled queue",
                  value: (
                    <AnimatedNumber
                      value={activeBasis?.gap_coverage_pct}
                      formatter={formatPct}
                    />
                  ),
                  detail: `${formatCompactPhp(activeBasis?.gap_covered_php)} of ${formatCompactPhp(data.audit_capacity.flagged_gap_php)} across matching LGUs`,
                },
                {
                  label: "Deduplicated population of selected LGUs",
                  value: (
                    <AnimatedNumber
                      value={activeBasis?.population_coverage_pct}
                      formatter={formatPct}
                    />
                  ),
                  detail: (
                    <span className="sim-metric-lines">
                      <span>{formatPopulation(activeBasis?.population_covered, 2024)}</span>
                      <span>Share of matching LGUs’ deduplicated population</span>
                      {populationOverlap > 0 && <span>{formatInt(populationOverlap)} overlapping residents counted once</span>}
                    </span>
                  ),
                },
                {
                  label: "Reported gap across matching LGUs",
                  value: <AnimatedNumber value={data.audit_capacity.flagged_gap_php} formatter={formatCompactPhp} />,
                  detail:
                    applied.years_required === 1 && (data.audit_capacity.single_year_recovered_count ?? 0) > 0
                      ? `1-year rule · <${applied.threshold}% (+${formatInt(data.audit_capacity.single_year_recovered_count)} usable latest-year filings)`
                      : `${applied.years_required}-year rule · <${applied.threshold}% spent`,
                },
              ]}
            />

            <div className="sim-workspace">
              <aside className="surface sim-controls" aria-label="Audit capacity controls">
                <div className="sim-control-head">
                  <h2>Audit parameters</h2>
                  <AuthorityTag>Local LDRRMF</AuthorityTag>
                </div>

                <div className="sim-param">
                  <div className="sim-param-top">
                    <label htmlFor="sim-capacity">Hearing capacity (LGUs)</label>
                    <span className="sim-param-value">Top {draft.capacity}</span>
                  </div>
                  <RangeSlider
                    id="sim-capacity"
                    className="sim-range"
                    min={5}
                    max={200}
                    step={5}
                    value={draft.capacity}
                    aria-valuetext={`Top ${draft.capacity} LGUs`}
                    onChange={(e) => patch({ capacity: Number(e.target.value) })}
                  />
                  <div className="sim-presets" role="group" aria-label="Capacity presets">
                    {[10, 25, 50, 100].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={draft.capacity === n}
                        onClick={() => patch({ capacity: n }, true)}
                      >
                        {n} LGUs
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sim-param">
                  <div className="sim-param-top">
                    <label htmlFor="sim-threshold">Spending cutoff</label>
                    <span className="sim-param-value">&lt;{draft.threshold}%</span>
                  </div>
                  <RangeSlider
                    id="sim-threshold"
                    className="sim-range"
                    min={10}
                    max={90}
                    step={5}
                    value={draft.threshold}
                    aria-valuetext={`Below ${draft.threshold}%`}
                    onChange={(e) => patch({ threshold: Number(e.target.value) })}
                  />
                  <div className="sim-presets" role="group" aria-label="Spending cutoff presets">
                    {[40, 50, 60, 75].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        aria-pressed={draft.threshold === pct}
                        onClick={() => patch({ threshold: pct }, true)}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sim-param">
                  <span className="sim-param-label">Persistence rule</span>
                  <div className="sim-presets" role="group" aria-label="Persistence rule">
                    <button
                      type="button"
                      aria-pressed={draft.years_required === 2}
                      onClick={() => patch({ years_required: 2 }, true)}
                    >
                      2 consecutive years
                    </button>
                    <button
                      type="button"
                      aria-pressed={draft.years_required === 1}
                      onClick={() => patch({ years_required: 1 }, true)}
                    >
                      Latest year only
                    </button>
                  </div>
                </div>

                <label className="field sim-param">
                  Region scope
                  <select
                    value={draft.region}
                    onChange={(e) => patch({ region: e.target.value }, true)}
                  >
                    <option value="">All regions</option>
                    {data.regions.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </label>

                <div className="sim-actions-row">
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={exploreHref({
                        year: applied.year,
                        threshold: applied.threshold,
                        years_required: applied.years_required === 1 ? 1 : undefined,
                        sort: BASIS_TO_SORT[applied.basis],
                        region: applied.region || undefined,
                      })}
                    >
                      Open in Priority Explorer <ArrowRight size={14} aria-hidden="true" />
                    </a>
                  </Button>
                </div>
              </aside>

              <div className="sim-main">
                <div className="sim-comparison-grid" role="group" aria-label="Prioritization rule comparison">
                  {data.audit_capacity.basis_comparison.map((item) => (
                    <button
                      key={item.basis}
                      type="button"
                      className="sim-basis-card"
                      data-basis={item.basis}
                      aria-pressed={draft.basis === item.basis}
                      onClick={() => patch({ basis: item.basis }, true)}
                    >
                      <div className="sim-basis-top">
                        <span className="sim-basis-title">{item.label}</span>
                        <span className="sim-basis-tag">{item.reviewed} selected</span>
                      </div>
                      <strong className="sim-basis-stat">
                        <AnimatedNumber value={item.gap_coverage_pct} formatter={formatPct} /> gap
                      </strong>
                      <span className="sim-basis-sub">
                        <AnimatedNumber value={item.gap_covered_php} formatter={formatCompactPhp} /> ·{" "}
                        <AnimatedNumber value={item.population_coverage_pct} formatter={formatPct} /> residents
                        {(item.population_overlap_removed ?? 0) > 0 ? " (deduped)" : ""}
                      </span>
                    </button>
                  ))}
                </div>

                <AuditCoverageChart data={data.audit_capacity} capacity={applied.capacity} activeBasis={applied.basis} />

                <section className="surface" aria-label="Simulated hearing queue preview">
                  <div className="sim-actions-row" style={{ marginBottom: 10 }}>
                    <div>
                      <h3 style={{ margin: 0 }}>
                        Simulated review queue (showing top {data.audit_capacity.top_queue.length} of{" "}
                        {formatInt(data.audit_capacity.flagged_count)})
                      </h3>
                      <p className="sim-chart-note">
                        Selected for review by {activeBasis?.label} under &lt;{applied.threshold}% ({applied.years_required}-year rule)
                      </p>
                    </div>
                  </div>
                  {data.audit_capacity.top_queue.length ? (
                    <div className="sim-table-wrap table-wrap" tabIndex={0}>
                      <table className="sim-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>LGU</th>
                            <th>Utilization</th>
                            <th className="numeric">Reported program gap</th>
                            <th className="numeric">Gap / ARI</th>
                            <th className="numeric">Per resident</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.audit_capacity.top_queue.map((row) => (
                            <tr key={row.case_id}>
                              <td className="numeric">{row.rank}</td>
                              <td>
                                <a href={caseHref(row.case_id)}>
                                  <strong>{row["LGU NAME"]}</strong>
                                </a>
                                <small>
                                  {row.PROVINCE} · {row.REGION}
                                </small>
                              </td>
                              <td>
                                <span>
                                  {formatPct(row["Earlier %"])} → {formatPct(row["Latest %"])}
                                </span>
                                <UtilMeter pct={row["Latest %"]} cutoff={applied.threshold} />
                              </td>
                              <td className="numeric">{formatCompactPhp(row["Program gap (PHP)"])}</td>
                              <td className="numeric">{formatPct(row["Gap / ARI (%)"], 2)}</td>
                              <td className="numeric">
                                {formatPerResident(row["Program gap per resident (PHP)"])}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <EmptyState message="No LGUs match the active cutoff and region scope." />
                  )}
                </section>
              </div>
            </div>
          </TabsPanel>

          {/* ----------------------------------------------------------------
             TAB 2: Utilization What-If
             ---------------------------------------------------------------- */}
          <TabsPanel value="recovery" className="sim-tab-panel">
            <div className="sim-question-banner" role="note">
              <HelpCircle size={16} aria-hidden="true" />
              <div>
                <strong>What does reported municipal and provincial spending look like if flagged LGUs reach a higher share of appropriation?</strong>
                <span>Models {formatCountLabel(data.utilization_recovery.lgus_lifted, "LGU")} lifted to {data.utilization_recovery.target_utilization}% reported utilization.</span>
              </div>
            </div>
            <MetricStrip
              label="Utilization recovery simulation summary"
              metrics={[
                {
                  label: "Modeled additional expenditure",
                  value: <AnimatedNumber value={data.utilization_recovery.unlocked_php} formatter={formatCompactPhp} />,
                  detail: `Assumes ${formatCountLabel(data.utilization_recovery.lgus_lifted, "LGU")} ${data.utilization_recovery.lgus_lifted === 1 ? "reaches" : "reach"} ${data.utilization_recovery.target_utilization}% of reported appropriation`,
                },
                {
                  label: "Scenario expenditure",
                  value: <AnimatedNumber value={data.utilization_recovery.projected_spent_php} formatter={formatCompactPhp} />,
                  detail: `Reported expenditure · ${formatCompactPhp(data.utilization_recovery.current_spent_php)}`,
                },
                {
                  label: "Modeled gap after scenario",
                  value: <AnimatedNumber value={data.utilization_recovery.remaining_gap_php} formatter={formatCompactPhp} />,
                  detail: `Reported gap · ${formatCompactPhp(data.utilization_recovery.current_gap_php)}`,
                },
                {
                  label: "Mean modeled increase among LGUs with a positive increase",
                  value: (
                    <AnimatedNumber
                      value={data.utilization_recovery.avg_lift_pp}
                      formatter={formatSignedPp}
                    />
                  ),
                  detail:
                    data.utilization_recovery.scope === "top_n"
                      ? `${formatCountLabel(data.utilization_recovery.lgus_in_scope, "LGU")} selected for review`
                      : "All LGUs matching the simulated rule",
                },
              ]}
            />

            <p className="sim-chart-note">
              Additional expenditure implied by this target equals{" "}
              <code>max(0, reported appropriation × {data.utilization_recovery.target_utilization}% − reported expenditure)</code>{" "}
              per LGU in scope. Cash and trust-fund balances require ledger evidence.
            </p>

            <div className="sim-workspace">
              <aside className="surface sim-controls" aria-label="Utilization scenario controls">
                <div className="sim-control-head">
                  <h2>Scenario target</h2>
                  <AuthorityTag>What-If Model</AuthorityTag>
                </div>

                <div className="sim-param">
                  <div className="sim-param-top">
                    <label htmlFor="sim-target-util">Target spending rate</label>
                    <span className="sim-param-value">{draft.target_utilization}%</span>
                  </div>
                  <RangeSlider
                    id="sim-target-util"
                    className="sim-range"
                    min={20}
                    max={95}
                    step={5}
                    value={draft.target_utilization}
                    aria-valuetext={`${draft.target_utilization}%`}
                    onChange={(e) => patch({ target_utilization: Number(e.target.value) })}
                  />
                  <div className="sim-presets" role="group" aria-label="Target utilization presets">
                    {[50, 65, 75, 85].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        aria-pressed={draft.target_utilization === pct}
                        onClick={() => patch({ target_utilization: pct }, true)}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sim-param">
                  <span className="sim-param-label">Scenario scope</span>
                  <div className="sim-presets" role="group" aria-label="Utilization scenario scope">
                    <button
                      type="button"
                      aria-pressed={draft.recovery_scope === "top_n"}
                      onClick={() => patch({ recovery_scope: "top_n" }, true)}
                    >
                      Selected for review
                    </button>
                    <button
                      type="button"
                      aria-pressed={draft.recovery_scope === "all_flagged"}
                      onClick={() => patch({ recovery_scope: "all_flagged" }, true)}
                    >
                      All matching LGUs
                    </button>
                  </div>
                </div>
              </aside>

              <div className="sim-main">
                <RegionalExpenditureChart data={data.utilization_recovery} />

                <section className="surface" aria-label="Regional expenditure by scenario">
                  <h3 style={{ marginBottom: 10 }}>Regional expenditure by scenario</h3>
                  {data.utilization_recovery.regions.length ? (
                    <div className="sim-table-wrap table-wrap" tabIndex={0}>
                      <table className="sim-table">
                        <thead>
                          <tr>
                            <th>Region</th>
                            <th className="numeric">LGUs in scope</th>
                            <th className="numeric">Reported appropriation less reported expenditure</th>
                            <th className="numeric">Modeled additional expenditure</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.utilization_recovery.regions.map((r) => (
                            <tr key={r.region}>
                              <td><strong>{r.region}</strong></td>
                              <td className="numeric">{formatInt(r.lgus)}</td>
                              <td className="numeric">{formatCompactPhp(r.current_gap_php)}</td>
                              <td className="numeric">
                                <strong>{formatCompactPhp(r.unlocked_php)}</strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <EmptyState message="No LGUs in this scenario scope." />
                  )}
                </section>
              </div>
            </div>
          </TabsPanel>

          {/* ----------------------------------------------------------------
             TAB 3: DPWH Schedule & Price Cutoff Simulator
             ---------------------------------------------------------------- */}
          <TabsPanel value="dpwh" className="sim-tab-panel">
            <div className="sim-question-banner" role="note">
              <HelpCircle size={16} aria-hidden="true" />
              <div>
                <strong>Under different delay and award-variation cutoffs, which flood-control contracts enter review?</strong>
                <span>{formatInt(data.dpwh_simulation.summary.flagged_any)} contracts match under &gt;{data.dpwh_simulation.threshold_days} days delay or Q3 + {data.dpwh_simulation.price_iqr_mult}× IQR price screen.</span>
              </div>
            </div>
            <MetricStrip
              label="Simulated DPWH flood-control screening totals"
              metrics={[
                {
                  label: "Matches under simulated cutoffs",
                  value: <AnimatedNumber value={data.dpwh_simulation.summary.flagged_any} formatter={formatInt} />,
                  detail: `${signedDelta(
                    data.dpwh_simulation.summary.flagged_any -
                      data.dpwh_simulation.baseline_summary.flagged_any,
                    formatInt,
                  )} vs ${DPWH_BASELINE}`,
                },
                {
                  label: "Schedule screen matches",
                  value: <AnimatedNumber value={data.dpwh_simulation.summary.schedule_flagged} formatter={formatInt} />,
                  detail: `>${data.dpwh_simulation.threshold_days} days past original target`,
                },
                {
                  label: "Price screen matches",
                  value: <AnimatedNumber value={data.dpwh_simulation.summary.price_flagged} formatter={formatInt} />,
                  detail: (
                    <span className="sim-metric-lines">
                      <span>Price screen: award/ABC ≥ peer fence (Q3 + {data.dpwh_simulation.price_iqr_mult}× IQR)</span>
                      <span>Above ABC across scoped contracts: {formatInt(data.dpwh_simulation.summary.above_abc_count)}</span>
                    </span>
                  ),
                },
                {
                  label: "Recorded award value of contracts matching the simulated cutoffs",
                  value: <AnimatedNumber value={data.dpwh_simulation.summary.total_flagged_cost} formatter={formatCompactPhp} />,
                  detail: `${formatPct(data.dpwh_simulation.summary.flagged_cost_share_pct)} of ${formatCompactPhp(
                    data.dpwh_simulation.summary.total_portfolio_cost,
                  )} in recorded awards across scoped contracts`,
                },
              ]}
            />

            <div className="sim-workspace">
              <aside className="surface sim-controls" aria-label="DPWH cutoff controls">
                <div className="sim-control-head">
                  <h2>DPWH thresholds</h2>
                  <AuthorityTag authority="national">National DPWH</AuthorityTag>
                </div>

                <div className="sim-param">
                  <div className="sim-param-top">
                    <label htmlFor="sim-dpwh-days">Schedule variance cutoff</label>
                    <span className="sim-param-value">&gt;{draft.threshold_days} days</span>
                  </div>
                  <RangeSlider
                    id="sim-dpwh-days"
                    className="sim-range"
                    min={15}
                    max={365}
                    step={5}
                    value={draft.threshold_days}
                    aria-valuetext={`More than ${draft.threshold_days} days`}
                    onChange={(e) => patch({ threshold_days: Number(e.target.value) })}
                  />
                  <div className="sim-presets" role="group" aria-label="Schedule variance presets">
                    {[30, 60, 90, 180].map((d) => (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={draft.threshold_days === d}
                        onClick={() => patch({ threshold_days: d }, true)}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sim-param">
                  <div className="sim-param-top">
                    <label htmlFor="sim-iqr-mult">Tukey IQR multiplier</label>
                    <span className="sim-param-value">{draft.price_iqr_mult}× IQR</span>
                  </div>
                  <RangeSlider
                    id="sim-iqr-mult"
                    className="sim-range"
                    min={0.5}
                    max={3.0}
                    step={0.25}
                    value={draft.price_iqr_mult}
                    aria-valuetext={`${draft.price_iqr_mult} times IQR`}
                    onChange={(e) => patch({ price_iqr_mult: Number(e.target.value) })}
                  />
                  <div className="sim-presets" role="group" aria-label="Tukey IQR presets">
                    {[1.0, 1.5, 2.0].map((k) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={Math.abs(draft.price_iqr_mult - k) < 0.01}
                        onClick={() => patch({ price_iqr_mult: k }, true)}
                      >
                        {k}× IQR
                      </button>
                    ))}
                  </div>
                </div>

                <label className="field sim-param">
                  DPWH region
                  <select
                    value={draft.fc_region}
                    onChange={(e) => patch({ fc_region: e.target.value }, true)}
                  >
                    <option value="">All regions</option>
                    {data.dpwh_simulation.regions.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </label>

                <div className="sim-actions-row">
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={infrastructureHref({
                        threshold_days: data.dpwh_simulation.threshold_days,
                        region: data.dpwh_simulation.region || undefined,
                      })}
                    >
                      Open in DPWH Flood Control Review <ArrowRight size={14} aria-hidden="true" />
                    </a>
                  </Button>
                </div>
              </aside>

              <div className="sim-main">
                <ContractCutoffChart data={data.dpwh_simulation} />

                <section className="surface" aria-label="Highest recorded awards among matches">
                  <h3 style={{ marginBottom: 10 }}>Highest recorded awards among matches</h3>
                  {data.dpwh_simulation.top_contracts.length ? (
                    <div className="sim-table-wrap table-wrap" tabIndex={0}>
                      <table className="sim-table">
                        <thead>
                          <tr>
                            <th>Contract</th>
                            <th>Work type &amp; office</th>
                            <th>Signal</th>
                            <th className="numeric">Completion variance vs original target</th>
                            <th className="numeric">Award / ABC</th>
                            <th className="numeric">Recorded award amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.dpwh_simulation.top_contracts.map((c) => (
                            <tr key={c.contract_id}>
                              <td>
                                <a
                                  href={infrastructureHref({
                                    contract: c.contract_id,
                                    threshold_days: data.dpwh_simulation.threshold_days,
                                  })}
                                >
                                  <strong>{c.contract_id}</strong>
                                </a>
                                <small>{c.region ?? "—"}</small>
                              </td>
                              <td>
                                <span>{c.typeof_work ?? "Unspecified"}</span>
                                <small>{c.implementing_office ?? "Unavailable"}</small>
                              </td>
                              <td>
                                <span
                                  className={
                                    c.schedule_review && c.price_review
                                      ? "badge badge-danger"
                                      : "badge badge-warn"
                                  }
                                >
                                  {c.schedule_review && c.price_review
                                    ? "Schedule & Price"
                                    : c.schedule_review
                                      ? "Schedule variance"
                                      : "Price outlier"}
                                </span>
                              </td>
                              <td className="numeric">
                                {c.max_variance_days != null
                                  ? `${c.max_variance_days > 0 ? "+" : ""}${formatInt(c.max_variance_days)}d`
                                  : "—"}
                              </td>
                              <td className="numeric">
                                {c.award_to_abc != null
                                  ? formatPct(c.award_to_abc * 100, 2)
                                  : "—"}
                              </td>
                              <td className="numeric">{formatCompactPhp(c.contract_cost)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <EmptyState message="No contracts match the simulated DPWH thresholds." />
                  )}
                </section>
              </div>
            </div>
          </TabsPanel>
          </>}

          <TabsPanel value="rail" className="sim-tab-panel">
            <div className="sim-question-banner sim-rail-question-banner" role="note">
              <HelpCircle size={16} aria-hidden="true" />
              <div>
                <strong>With limited hearing slots, which DOTr rail lines carry the largest enacted appropriation or GOP reserve priority?</strong>
                <span>Compares materiality vs. GOP counterpart reserve across four enacted FY2024 rail lines.</span>
              </div>
            </div>
            <RailSimulator
              query={railQuery}
              slots={draft.rail_slots}
              policy={draft.rail_policy}
              onSlotsChange={(slots, immediate) => patch({ rail_slots: slots }, immediate)}
              onPolicyChange={(policy) => patch({ rail_policy: policy }, true)}
            />
          </TabsPanel>
      </Tabs>
    </div>
  );
}

function AppliedScenarioPoint({ x, y, color }: { x: number; y: number; color: string }) {
  const plot = useDrawingArea();
  const xScale = useXScale<"linear">();
  const yScale = useYScale<"linear">();
  const pointX = xScale(x);
  const pointY = yScale(y);

  return (
    <g className="sim-applied-point" aria-hidden="true" pointerEvents="none">
      <line
        className="sim-plot-guide"
        y1={plot.top}
        y2={plot.top + plot.height}
        style={{ transform: `translateX(${pointX}px)` }}
      />
      <g className="sim-plot-dot" style={{ transform: `translate(${pointX}px, ${pointY}px)` }}>
        <circle r={7} fill="var(--bg-surface)" stroke={color} strokeWidth={1.5} />
        <circle r={3.5} fill={color} />
      </g>
    </g>
  );
}

function AuditCoverageChart({ data, capacity, activeBasis }: {
  data: SimulatorResponse["audit_capacity"];
  capacity: number;
  activeBasis: BasisId;
}) {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const curve = data.coverage_curve;
  const applied = data.basis_comparison.find(({ basis }) => basis === activeBasis);

  return (
    <section className="surface sim-chart-card" aria-label="Share of reported gap represented by queue size" data-chart-motion="native">
      <div className="sim-chart-head">
        <div>
          <h3>Share of reported gap represented by queue size</h3>
          <p className="sim-chart-note">The dot marks the applied ranking rule and slot count.</p>
        </div>
        {applied && (
          <div className="sim-chart-reading" data-series={activeBasis}>
            <strong><AnimatedNumber value={applied.gap_coverage_pct} formatter={formatPct} /></strong>
            <span>at {formatCountLabel(capacity, "slot")}</span>
          </div>
        )}
      </div>
      <ul className="sim-chart-legend" aria-label="Ranking rules">
        {data.basis_comparison.map(({ basis, label }) => <li key={basis} data-series={basis}>{label}</li>)}
      </ul>
      <LineChart
        title="Share of reported gap covered by hearing slots"
        desc={`Lines connect modeled samples for three ranking rules. The applied scenario uses ${applied?.label ?? activeBasis} at ${formatCountLabel(capacity, "slot")}.`}
        height={260}
        skipAnimation={reduced}
        hideLegend
        grid={{ horizontal: true }}
        margin={{ left: 3, right: 18, top: 13, bottom: 4 }}
        xAxis={[{
          scaleType: "linear",
          data: curve.map(({ n }) => n),
          min: 5,
          max: 200,
          tickInterval: [5, 50, 100, 150, 200],
          valueFormatter: (value: number, context) => context.location === "tick" ? `${value}` : formatCountLabel(value, "slot"),
        }]}
        yAxis={[{ min: 0, max: 100, tickInterval: [0, 25, 50, 75, 100], width: 44, valueFormatter: (value: number) => formatPct(value, 0) }]}
        series={data.basis_comparison.map(({ basis, label }) => ({
          id: basis,
          label,
          data: curve.map((sample) => sample[basis]),
          color: BASIS_COLORS[basis],
          area: basis === activeBasis,
          showMark: false,
          curve: "linear",
          valueFormatter: (value) => formatPct(value),
        }))}
      >
        {applied && <AppliedScenarioPoint x={capacity} y={applied.gap_coverage_pct} color={BASIS_COLORS[activeBasis]} />}
      </LineChart>
      <p className="sim-chart-axis-label">Available hearing slots</p>
    </section>
  );
}

function RegionalExpenditureChart({ data }: { data: SimulatorResponse["utilization_recovery"] }) {
  const regions = data.regions.slice(0, 8);
  const largest = Math.max(0, ...regions.map((region) => region.unlocked_php));

  return (
    <section className="surface sim-chart-card" aria-label="Modeled additional expenditure by region">
      <div className="sim-chart-head">
        <div>
          <h3>Modeled additional expenditure by region</h3>
          <p className="sim-chart-note">
            {data.regions.length > regions.length && `Top ${regions.length} of ${data.regions.length} regions · `}
            {data.target_utilization}% utilization target
          </p>
        </div>
      </div>
      {regions.length ? (
        <ol className="sim-regional-plot">
          {regions.map((region) => (
            <li key={region.region}>
              <span>{region.region}</span>
              <strong title={formatPhp(region.unlocked_php)}>
                <AnimatedNumber value={region.unlocked_php} formatter={formatCompactPhp} />
              </strong>
              <span className="sim-regional-track" aria-hidden="true">
                <span style={{ "--sim-bar-scale": largest ? region.unlocked_php / largest : 0 } as CSSProperties} />
              </span>
            </li>
          ))}
        </ol>
      ) : <EmptyState message="No regional results for this scenario." />}
    </section>
  );
}

function ContractCutoffChart({ data }: { data: SimulatorResponse["dpwh_simulation"] }) {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const series = [
    { id: "any", color: "var(--ink-primary)", label: "Schedule or price matches", values: data.curve.map(({ flagged_any }) => flagged_any) },
    { id: "schedule", color: "var(--warn-bar)", label: "Schedule matches", values: data.curve.map(({ schedule_flagged }) => schedule_flagged) },
  ];

  return (
    <section className="surface sim-chart-card" aria-label="Schedule threshold sensitivity curve" data-chart-motion="native">
      <div className="sim-chart-head">
        <div>
          <h3>Contract matches by schedule cutoff</h3>
          <p className="sim-chart-note">Price fence fixed at Q3 + {data.price_iqr_mult}× IQR</p>
        </div>
        <div className="sim-chart-reading">
          <strong><AnimatedNumber value={data.summary.flagged_any} formatter={formatInt} /></strong>
          <span>matches at {formatCountLabel(data.threshold_days, "day")}</span>
        </div>
      </div>
      <ul className="sim-chart-legend" aria-label="Chart legend">
        {series.map(({ id, label }) => <li key={id} data-series={id}>{label}</li>)}
      </ul>
      <LineChart
        title="Schedule and price matches by schedule cutoff"
        desc="Lines connect modeled samples. The dot marks the combined schedule or price count at the applied cutoff."
        height={245}
        skipAnimation={reduced}
        hideLegend
        grid={{ horizontal: true }}
        margin={{ left: 3, right: 18, top: 13, bottom: 4 }}
        xAxis={[{
          scaleType: "linear",
          data: data.curve.map(({ days }) => days),
          min: 15,
          max: 365,
          tickInterval: [15, 90, 180, 270, 365],
          valueFormatter: (value: number, context) => context.location === "tick" ? `${value}` : formatCountLabel(value, "day"),
        }]}
        yAxis={[{ min: 0, width: 46, tickNumber: 4, valueFormatter: (value: number) => formatInt(value) }]}
        series={series.map(({ id, color, label, values }) => ({
          id, color, label, data: values, area: id === "any", showMark: false, curve: "linear", valueFormatter: (value) => formatInt(value),
        }))}
      >
        <AppliedScenarioPoint x={data.threshold_days} y={data.summary.flagged_any} color={series[0].color} />
      </LineChart>
      <p className="sim-chart-axis-label">Schedule variance cutoff (days)</p>
    </section>
  );
}

function CompactPeso({ value }: { value: number }) {
  return <span title={formatPhp(value)}>{formatCompactPhp(value)}</span>;
}

function dedupeCaseCitations(record: NationalBudgetCaseDetail): SourceCitation[] {
  const sourceMap = new Map<string, SourceCitation>();
  for (const item of [...record.stages, ...record.legal_events]) {
    for (const source of item.citations) {
      const key = JSON.stringify([
        source.url, source.document_title, source.issuer, source.fiscal_year, source.section,
        source.page_or_table, source.document_date, source.first_verified_public_date,
        source.as_of_date, source.retrieved_at, source.verification_tier,
      ]);
      sourceMap.set(key, source);
    }
  }
  return [...sourceMap.values()];
}

const CHANGE_BADGES: Record<RailComponentResult["agenda_change"], string> = {
  Added: "badge-ok",
  Deferred: "badge-warn",
  Retained: "badge-info",
  Excluded: "badge-neutral",
};

function RailSimulator({
  query,
  slots,
  policy,
  onSlotsChange,
  onPolicyChange,
}: {
  query: UseQueryResult<RailSimulatorResponse>;
  slots: number;
  policy: RailPolicy;
  onSlotsChange: (slots: number, immediate?: boolean) => void;
  onPolicyChange: (policy: RailPolicy) => void;
}) {
  const data = query.data;
  const isNarrow = useMediaQuery("(max-width: 900px)");
  const [evidenceId, setEvidenceId] = useState<string>();
  const [draftAgenda, setDraftAgenda] = useState<RailSimulatorResponse | null>(null);
  const evidenceButton = useRef<HTMLButtonElement>(null);
  const evidenceHeading = useRef<HTMLHeadingElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const draftHeading = useRef<HTMLHeadingElement>(null);
  const returnToReview = useRef(false);

  const evidence = data?.components.find((component) => component.component_id === evidenceId);
  const hasEvidence = evidence != null;
  const reviewing = draftAgenda != null;

  useLayoutEffect(() => {
    if (hasEvidence) evidenceHeading.current?.focus();
  }, [hasEvidence, evidenceId]);

  useLayoutEffect(() => {
    if (reviewing) {
      draftHeading.current?.focus();
    } else if (returnToReview.current) {
      reviewButton.current?.focus();
      returnToReview.current = false;
    }
  }, [reviewing]);

  const ranked = [...(data?.components ?? [])].sort((a, b) =>
    b.gaa_php - a.gaa_php || a.component_id.localeCompare(b.component_id, "en"),
  );
  const materiality = data?.sensitivity.find((row) => row.slots === data.slots)?.materiality;
  const counterpartCount = ranked.filter(
    (component) => component.funding_class === "gop_counterpart" && data?.selected_ids.includes(component.component_id),
  ).length;
  const changes = (["Added", "Deferred"] as const).flatMap((change) =>
    ranked.filter(({ agenda_change }) => agenda_change === change)
      .map(({ label }) => `${label} ${change.toLowerCase()}`),
  );
  const selectionSummary = changes.length ? `${changes.join(", ")}. ` : "";
  const canReview = data != null && data.slots === slots && data.policy === policy;

  return (
    <>
      <div className="sim-rail-scenario" hidden={reviewing}>
        <section className="surface sim-controls sim-rail-controls" aria-labelledby="rail-controls-title">
          <div className="sim-rail-controls-head">
            <div>
              <h2 id="rail-controls-title">Hearing parameters</h2>
              <p className="sim-chart-note">Compare two ways to allocate hearing questions across four enacted DOTr rail lines.</p>
            </div>
            <Button
              ref={reviewButton}
              variant="outline"
              disabled={!canReview}
              onClick={() => {
                if (!data) return;
                returnToReview.current = true;
                setDraftAgenda(data);
              }}
            >
              Review draft agenda
            </Button>
          </div>
          <div className="sim-rail-parameters">
            <div className="sim-param">
              <span className="sim-param-label" id="rail-policy-label">Selection rule</span>
              <SegmentedControl className="sim-rail-policy" activeKey={policy} role="group" aria-labelledby="rail-policy-label">
                {RAIL_POLICIES.map((option) => (
                  <button key={option} type="button" aria-pressed={policy === option} onClick={() => onPolicyChange(option)}>
                    {RAIL_POLICY_LABELS[option]}
                  </button>
                ))}
              </SegmentedControl>
            </div>
            <div className="sim-param">
              <div className="sim-param-top">
                <label htmlFor="sim-rail-slots">Hearing slots</label>
                <span className="sim-param-value">{formatCountLabel(slots, "slot")}</span>
              </div>
              <RangeSlider
                id="sim-rail-slots"
                className="sim-range"
                min={1}
                max={4}
                step={1}
                value={slots}
                aria-valuetext={formatCountLabel(slots, "slot")}
                onChange={(event) => onSlotsChange(event.target.valueAsNumber)}
              />
              <div className="sim-presets" role="group" aria-label="Hearing slot presets">
                {[1, 2, 4].map((count) => (
                  <button key={count} type="button" aria-pressed={slots === count} onClick={() => onSlotsChange(count, true)}>
                    {formatCountLabel(count, "slot")}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {data && `${formatCountLabel(data.slots, "slot")} under ${RAIL_POLICY_LABELS[data.policy]}. ${selectionSummary}${formatPct(data.coverage_pct, 2)} of four enacted DOTr lines represented.`}
        </div>
        {query.isPending && <LoadingState label="Loading FY2026 rail hearing scenario…" />}
        {query.isError && <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />}

        {data && (
          <>
            <MetricStrip
              label="FY2026 rail hearing scenario summary"
              metrics={[
                {
                  label: "Enacted pesos represented on modeled agenda",
                  value: <AnimatedNumber value={data.selected_php} formatter={formatCompactPhp} />,
                  detail: formatPhp(data.selected_php),
                },
                {
                  label: "Agenda coverage of four enacted lines",
                  value: <AnimatedNumber value={data.coverage_pct} formatter={(n) => formatPct(n, 2)} />,
                  detail: `Of ${formatPhp(data.denominator_php)} in the FY${data.fiscal_year} GAA`,
                },
                {
                  label: "Counterpart questions selected",
                  value: <AnimatedNumber value={counterpartCount} formatter={formatInt} />,
                  detail: `${formatCountLabel(data.slots, "slot")} · ${RAIL_POLICY_LABELS[data.policy]}`,
                },
                {
                  label: "Change in scope vs financial materiality",
                  value: materiality
                    ? <AnimatedNumber value={data.selected_php - materiality.selected_php} formatter={(n) => signedDelta(n, formatCompactPhp)} />
                    : "Unavailable",
                  detail: materiality
                    ? `${signedDelta(data.selected_php - materiality.selected_php, formatPhp)} · ${formatSignedPp(data.coverage_pct - materiality.coverage_pct)} at the same slot count`
                    : undefined,
                },
              ]}
            />

            <RailSensitivity data={data} />

            <section className="surface sim-rail-section" aria-labelledby="rail-agenda-heading">
              <h2 id="rail-agenda-heading">Modeled agenda and financial rank</h2>
              <p className="sim-chart-note">
                {data.caveat} Agenda changes are relative to Financial Materiality at the same slot count.
              </p>
              <div className="sim-table-wrap table-wrap" role="region" tabIndex={0} aria-label="FY2026 rail hearing agenda components">
                <table className="sim-table sim-rail-table" aria-labelledby="rail-agenda-heading">
                  <thead>
                    <tr>
                      <th scope="col">Component and FPAP</th>
                      <th scope="col" className="numeric">NEP</th>
                      <th scope="col" className="numeric">House</th>
                      <th scope="col" className="numeric">Senate</th>
                      <th scope="col" className="numeric">GAA</th>
                      <th scope="col">GAA rows and funding</th>
                      <th scope="col">Rank</th>
                      <th scope="col">Selection</th>
                      <th scope="col">Records</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map((component, index) => {
                      const slotIndex = data.selected_ids.indexOf(component.component_id);
                      const inspecting = evidenceId === component.component_id;
                      return (
                        <tr key={component.component_id}>
                          <th scope="row">
                            <strong>{component.label}</strong>
                            <small>FPAP {component.program_code}</small>
                          </th>
                          <td className="numeric"><CompactPeso value={component.nep_php} /></td>
                          <td className="numeric"><CompactPeso value={component.house_php} /></td>
                          <td className="numeric"><CompactPeso value={component.senate_php} /></td>
                          <td className="numeric"><strong><CompactPeso value={component.gaa_php} /></strong></td>
                          <td>
                            <span>{component.gaa_row_ids.join(", ")}</span>
                            {component.gaa_breakdown.map((line) => (
                              <small key={line.gaa_row_id} title={formatPhp(line.amount_php)}>
                                {line.label} · {formatCompactPhp(line.amount_php)} · {line.gaa_row_id}
                              </small>
                            ))}
                          </td>
                          <td>{index + 1}</td>
                          <td>
                            <span className={`badge ${CHANGE_BADGES[component.agenda_change]}`}>{component.agenda_change}</span>
                            <small>{slotIndex >= 0 ? `Slot ${slotIndex + 1}` : "Outside agenda"}</small>
                          </td>
                          <td>
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Inspect evidence for ${component.label}`}
                              aria-expanded={inspecting}
                              aria-controls={inspecting ? "rail-component-evidence" : undefined}
                              onClick={(event) => {
                                evidenceButton.current = event.currentTarget;
                                if (inspecting) evidenceHeading.current?.focus();
                                else setEvidenceId(component.component_id);
                              }}
                            >
                              Inspect evidence
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {evidence && !isNarrow && (
              <RailComponentEvidence
                key={evidence.component_id}
                component={evidence}
                data={data}
                headingRef={evidenceHeading}
                onBack={() => {
                  setEvidenceId(undefined);
                  evidenceButton.current?.focus();
                }}
              />
            )}

            <EvidenceDrawer
              open={Boolean(evidence && isNarrow)}
              onOpenChange={(open) => {
                if (!open) {
                  setEvidenceId(undefined);
                  evidenceButton.current?.focus();
                }
              }}
              title={evidence ? `Component evidence · ${evidence.label}` : "Component evidence"}
              subtitle={evidence ? `FPAP ${evidence.program_code} · Enacted ${formatPhp(evidence.gaa_php)}` : undefined}
              maxWidth="640px"
            >
              {evidence && (
                <RailComponentEvidence
                  key={evidence.component_id}
                  component={evidence}
                  data={data}
                  headingRef={evidenceHeading}
                  inDrawer
                  onBack={() => {
                    setEvidenceId(undefined);
                    evidenceButton.current?.focus();
                  }}
                />
              )}
            </EvidenceDrawer>

          </>
        )}
      </div>

      {draftAgenda && (
        <RailDraftAgenda data={draftAgenda} headingRef={draftHeading} onEdit={() => setDraftAgenda(null)} />
      )}
    </>
  );
}

function AppliedRailSlots({ slots }: { slots: number }) {
  const plot = useDrawingArea();
  const scale = useXScale<"band">();
  const position = scale(slots);
  if (position == null) return null;

  return (
    <g className="sim-rail-slot-outline" aria-hidden="true" pointerEvents="none" style={{ transform: `translateX(${position}px)` }}>
      <rect y={plot.top} width={scale.bandwidth()} height={plot.height} rx={4} />
    </g>
  );
}

function RailSensitivity({ data }: { data: RailSimulatorResponse }) {
  const reducedMotion = useMediaQuery(REDUCED_MOTION);

  return (
    <section className="surface sim-rail-section sim-chart-card" aria-labelledby="rail-sensitivity-heading" data-chart-motion="native">
      <div className="sim-chart-head">
        <div>
          <h2 id="rail-sensitivity-heading">Agenda coverage by slot count</h2>
          <p className="sim-chart-note">{RAIL_POLICY_LABELS[data.policy]} · {formatCountLabel(data.slots, "slot")} applied</p>
        </div>
        <div className="sim-chart-reading" data-series={data.policy}>
          <strong><AnimatedNumber value={data.coverage_pct} formatter={(value) => formatPct(value, 2)} /></strong>
          <span>of enacted total</span>
        </div>
      </div>
      <div className="sim-rail-sensitivity">
        <div className="sim-rail-plot">
          <ul className="sim-rail-legend" aria-label="Chart legend">
            {RAIL_POLICIES.map((policy) => <li key={policy} data-policy={policy}>{RAIL_POLICY_LABELS[policy]}</li>)}
          </ul>
          <BarChart
            title="Share of enacted DOTr rail appropriations represented by each selection rule"
            desc="Paired bars compare Financial Materiality and Reserve 1 GOP Counterpart Slot for one through four slots. Exact values appear in the sensitivity table."
            height={235}
            skipAnimation={reducedMotion}
            hideLegend
            borderRadius={4}
            grid={{ horizontal: true }}
            margin={{ left: 3, right: 12, top: 13, bottom: 4 }}
            xAxis={[{ scaleType: "band", data: data.sensitivity.map((row) => row.slots) }]}
            yAxis={[{ min: 0, max: 100, width: 44, tickInterval: [0, 25, 50, 75, 100], valueFormatter: (n: number) => formatPct(n, 0) }]}
            series={RAIL_POLICIES.map((policy) => ({
              id: policy,
              label: RAIL_POLICY_LABELS[policy],
              color: policy === "materiality" ? "var(--ink-primary)" : "var(--warn-bar)",
              data: data.sensitivity.map((row) => row[policy].coverage_pct),
              valueFormatter: (n) => formatPct(n, 2),
            }))}
          >
            <AppliedRailSlots slots={data.slots} />
          </BarChart>
          <p className="sim-chart-axis-label">Available hearing slots</p>
        </div>
        <div className="sim-table-wrap table-wrap" role="region" tabIndex={0} aria-label="Exact rail agenda sensitivity">
          <table className="sim-table sim-rail-table">
            <caption className="sr-only">Exact rail agenda sensitivity by slot count</caption>
            <thead>
              <tr>
                <th scope="col">Slots</th>
                <th scope="col">{RAIL_POLICY_LABELS.materiality}</th>
                <th scope="col">{RAIL_POLICY_LABELS.gop_reserve}</th>
                <th scope="col">Coverage change vs materiality</th>
              </tr>
            </thead>
            <tbody>
              {data.sensitivity.map((row) => (
                <tr key={row.slots} className={row.slots === data.slots ? "sim-rail-applied-row" : undefined}>
                  <th scope="row">
                    {row.slots}
                    {row.slots === data.slots && <small>Applied</small>}
                  </th>
                  {RAIL_POLICIES.map((policy) => (
                    <td key={policy} className="numeric">
                      <CompactPeso value={row[policy].selected_php} />
                      <small>{formatPct(row[policy].coverage_pct, 2)}</small>
                    </td>
                  ))}
                  <td className="numeric">{formatSignedPp(row.gop_reserve.coverage_pct - row.materiality.coverage_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function RailComponentEvidence({
  component,
  data,
  headingRef,
  inDrawer = false,
  onBack,
}: {
  component: RailComponentResult;
  data: RailSimulatorResponse;
  headingRef: Ref<HTMLHeadingElement>;
  inDrawer?: boolean;
  onBack: () => void;
}) {
  const caseId = component.curated_case_id;
  const addCase = useMutation({
    mutationFn: async () => {
      const record = await queryClient.fetchQuery({
        queryKey: queryKeys.nationalBudgetCase(caseId),
        queryFn: ({ signal }) =>
          fetchJson<NationalBudgetCaseDetail>(`/api/national-budget/cases/${encodeURIComponent(caseId)}`, signal),
      });
      const sourceCitations = dedupeCaseCitations(record);
      return agendaStore.addNationalBudgetCase({
        caseId: record.case_id,
        scopedKey: record.scoped_key,
        fiscalYear: record.fiscal_year,
        projectTitle: record.project_title,
        departmentCode: record.department_code,
        departmentName: record.department_name,
        agencyCode: record.agency_code,
        agencyName: record.agency_name,
        programCode: record.program_code,
        headlineSignal: record.headline_signal,
        empoweredOffice: record.empowered_office,
        earliestPublicDate: record.earliest_public_date,
        verificationTier: record.verification_tier,
        proposedAmount: record.proposed_amount,
        enactedAmount: record.enacted_programmed_amount,
        allotmentAmount: record.verified_allotment_amount,
        paymentAmount: record.payment_evidence_amount,
        stages: record.stages,
        sources: [...new Set(sourceCitations.map(({ url }) => url).filter(Boolean))],
        sourceCitations,
        recommendedQuestions: record.structured_questions,
        recommendedRequests: record.structured_requests,
      });
    },
    onSuccess: (added) => actionToast.show({
      message: added ? "Budget case added to Hearing Agenda." : "Budget case is already in Hearing Agenda.",
      tone: added ? "ok" : "default",
      action: { label: "View Hearing Agenda", onClick: () => navigate(hearingAgendaHref("budget")) },
    }),
  }, queryClient);

  const content = (
    <>
      {!inDrawer && (
        <div className="sim-actions-row">
          <h2 ref={headingRef} tabIndex={-1} id="rail-evidence-heading">Component evidence · {component.label}</h2>
          <Button variant="outline" size="sm" onClick={onBack}>Back to hearing scenario</Button>
        </div>
      )}
      <BudgetEvidenceTable stages={component.stages} caption={`${component.label} budget stages`} />
      <BudgetEvidenceTable stages={data.unprogrammed_context} caption="Unprogrammed context" />
      <RailMissingEvidence evidence={data.missing_evidence} detailed />
      <div className="sim-actions-row">
        <Button asChild variant="outline">
          <a href={nationalBudgetCaseHref(caseId)}>Open full Case Brief <ArrowRight size={14} aria-hidden="true" /></a>
        </Button>
        <Button onClick={() => addCase.mutate()} disabled={addCase.isPending}>
          {addCase.isPending ? "Adding budget case…" : "Add to Hearing Agenda"}
        </Button>
      </div>
      {addCase.isError && <p role="alert">Could not add the budget case. {addCase.error.message}</p>}
    </>
  );

  if (inDrawer) {
    return <div className="sim-rail-drawer-body">{content}</div>;
  }

  return (
    <section className="surface sim-rail-section" id="rail-component-evidence" aria-labelledby="rail-evidence-heading">
      {content}
    </section>
  );
}

function RailMissingEvidence({ evidence, detailed = false }: { evidence: MissingEvidenceItem[]; detailed?: boolean }) {
  const Heading = detailed ? "h3" : "h2";

  return (
    <section className="sim-rail-records">
      <Heading>Missing evidence</Heading>
      {evidence.length ? (
        <ul>
          {evidence.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <span>{item.custodian_office}</span>
              {detailed && <><span>{item.legal_basis}</span><span>{item.why_needed}</span></>}
            </li>
          ))}
        </ul>
      ) : <p>No missing records listed for this scenario.</p>}
    </section>
  );
}

function RailDraftAgenda({
  data,
  headingRef,
  onEdit,
}: {
  data: RailSimulatorResponse;
  headingRef: Ref<HTMLHeadingElement>;
  onEdit: () => void;
}) {
  const selected = data.selected_ids
    .map((id) => data.components.find((component) => component.component_id === id))
    .filter((component) => component != null);
  const citations = new Map(
    selected.flatMap((component) => component.stages).flatMap((stage) =>
      stage.citations.map((citation) => [
        JSON.stringify([citation.document_title, citation.page_or_table, citation.url]), citation,
      ] as const),
    ),
  );

  return (
    <article className="surface sim-rail-print-draft" aria-labelledby="rail-draft-heading">
      <header>
        <div className="sim-actions-row">
          <p className="sim-chart-note">Congressional Budget Oversight · DOTr</p>
          <div className="sim-actions-row brief-no-print">
            <Button variant="outline" onClick={onEdit}>Edit scenario</Button>
            <Button onClick={() => window.print()}>Print A4 PDF</Button>
          </div>
        </div>
        <h1 id="rail-draft-heading" ref={headingRef} tabIndex={-1}>Draft FY{data.fiscal_year} rail hearing agenda</h1>
        <p>{RAIL_POLICY_LABELS[data.policy]} · {formatCountLabel(data.slots, "slot")}</p>
        <p><strong>{formatPhp(data.selected_php)}</strong> represented · {formatPct(data.coverage_pct, 2)} of {formatPhp(data.denominator_php)} across four enacted DOTr lines</p>
        <dl className="sim-rail-draft-strip">
          <div><dt>Hearing slots</dt><dd>{formatCountLabel(data.slots, "slot")}</dd></div>
          <div><dt>Enacted total represented</dt><dd>{formatPhp(data.selected_php)}</dd></div>
          <div><dt>Missing records listed</dt><dd>{formatInt(data.missing_evidence.length)}</dd></div>
        </dl>
      </header>
      <section>
        <h2>Selected components</h2>
        <div className="sim-table-wrap table-wrap" role="region" tabIndex={0} aria-label="Selected rail components">
          <table className="sim-table sim-rail-table">
            <thead>
              <tr>
                <th scope="col">Slot</th>
                <th scope="col">Component and FPAP</th>
                <th scope="col">GAA rows</th>
                <th scope="col" className="numeric">Enacted appropriation</th>
              </tr>
            </thead>
            <tbody>
              {selected.map((component, index) => (
                <tr key={component.component_id}>
                  <td>{index + 1}</td>
                  <th scope="row">{component.label}<small>FPAP {component.program_code}</small></th>
                  <td>{component.gaa_row_ids.join(", ")}</td>
                  <td className="numeric">{formatPhp(component.gaa_php)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="sim-rail-records">
        <h2>Source citations</h2>
        <ul>
          {[...citations].map(([key, citation]) => {
            const title = [citation.document_title, citation.page_or_table].filter(Boolean).join(" · ");
            return (
              <li key={key}>
                {/^https?:\/\//i.test(citation.url) ? (
                  <>
                    <a href={citation.url} target="_blank" rel="noreferrer">{title}</a>
                    <span className="sim-rail-print-url">{citation.url}</span>
                  </>
                ) : title}
              </li>
            );
          })}
        </ul>
      </section>
      <RailMissingEvidence evidence={data.missing_evidence} />
      <p className="sim-chart-note">{data.caveat} A hearing selection establishes the draft’s scope. Evidence of allotment, obligation, cash authority, or payment requires the corresponding records.</p>
    </article>
  );
}
