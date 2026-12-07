import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, RotateCcw } from "lucide-react";
import { AnimatedNumber } from "./components/ui/AnimatedNumber";
import { Button } from "./components/ui/button";
import { MetricStrip } from "./components/ui/MetricStrip";
import { PageHeader } from "./components/ui/PageHeader";
import { RangeSlider } from "./components/ui/RangeSlider";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { AuthorityTag } from "./components/ui/StatusBadge";
import { Tabs, TabsList, TabsPanel, TabsTab } from "./components/ui/Tabs";
import { Tooltip } from "./components/ui/Tooltip";
import { UtilMeter } from "./components/ui/UtilMeter";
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
import { caseHref, exploreHref, infrastructureHref } from "./lib/router";
import type { PrioritizationBasis } from "./lib/types";
import "./simulator.css";

type BasisId = "gap_php" | "gap_ari" | "gap_per_resident";
type RecoveryScope = "top_n" | "all_flagged";
type SimTab = "capacity" | "recovery" | "dpwh";

const VALID_BASES = new Set<BasisId>(["gap_php", "gap_ari", "gap_per_resident"]);
const VALID_SCOPES = new Set<RecoveryScope>(["top_n", "all_flagged"]);
const VALID_TABS = new Set<SimTab>(["capacity", "recovery", "dpwh"]);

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
    },
  };
}

interface SimParams {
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
};

const BASIS_TO_SORT: Record<BasisId, PrioritizationBasis> = {
  gap_php: "Program gap (PHP)",
  gap_ari: "Gap / ARI (%)",
  gap_per_resident: "Gap per resident (PHP)",
};

interface SimulatorResponse {
  params: SimParams;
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

function buildQuery(params: SimParams): string {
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
  if (value === 0) return "Matches baseline";
  const sign = value > 0 ? "+" : "−";
  return `${sign}${formatter(Math.abs(value))} vs baseline`;
}

export default function Simulator() {
  const [initial] = useState(parseInitialSimulatorState);
  const [draft, setDraft] = useState<SimParams>(initial.params);
  const [committed, setCommitted] = useState<SimParams>(initial.params);
  const [activeTab, setActiveTab] = useState<SimTab>(initial.tab);

  // Debounce slider updates slightly so rapid dragging stays smooth without spamming API.
  useEffect(() => {
    const id = window.setTimeout(() => setCommitted(draft), 120);
    return () => window.clearTimeout(id);
  }, [draft]);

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
    const nextUrl = qs.size ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (nextUrl !== window.location.pathname + window.location.search) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }, [committed, activeTab]);

  const queryStr = useMemo(() => buildQuery(committed), [committed]);
  const query = useQuery(
    {
      queryKey: queryKeys.simulator(queryStr),
      queryFn: ({ signal }) =>
        fetchJson<SimulatorResponse>(`/api/simulator?${queryStr}`, signal),
      placeholderData: keepPreviousData,
    },
    queryClient,
  );

  const data = query.data;
  const isDefault = (Object.keys(DEFAULT_PARAMS) as (keyof SimParams)[]).every(
    (key) => draft[key] === DEFAULT_PARAMS[key],
  );
  const patch = (next: Partial<SimParams>, immediate = false) => {
    setDraft((prev) => {
      const updated = { ...prev, ...next };
      if (immediate) setCommitted(updated);
      return updated;
    });
  };

  const resetIconRef = useRef<SVGSVGElement>(null);

  const resetAll = () => {
    setDraft(DEFAULT_PARAMS);
    setCommitted(DEFAULT_PARAMS);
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
        subtitle="Model hearing capacity, utilization recovery scenarios, and DPWH screening cutoffs against observed filings."
        actions={
          <>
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
            <Button variant="outline" disabled={isDefault} onClick={resetAll}>
              <RotateCcw ref={resetIconRef} size={14} aria-hidden="true" /> Reset parameters
            </Button>
          </>
        }
      />

      {query.isPending && !data && <LoadingState label="Initializing policy simulator models…" />}
      {query.isError && !data && (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      )}

      {data && (
        <Tabs value={activeTab} onValueChange={(value) => { if (VALID_TABS.has(value as SimTab)) setActiveTab(value as SimTab); }}>
          <div className="sim-toolbar">
            <TabsList className="segmented-tabs" aria-label="Simulation modules">
              <Tooltip content="Simulate how many LGUs a hearing cycle can audit and compare gap and population coverage across ranking rules.">
                <TabsTab value="capacity">Audit Capacity &amp; Coverage</TabsTab>
              </Tooltip>
              <Tooltip content="Estimate how much unspent disaster funding is mobilized when flagged LGUs reach a target spending rate.">
                <TabsTab value="recovery">Utilization Recovery What-If</TabsTab>
              </Tooltip>
              <Tooltip content="Test stricter or looser DPWH schedule variance day cutoffs and Tukey price-outlier multipliers.">
                <TabsTab value="dpwh">DPWH Flood-Control Cutoffs</TabsTab>
              </Tooltip>
            </TabsList>
            <span
              className="sim-live-pill"
              data-fetching={query.isFetching ? "true" : undefined}
              role="status"
              aria-live="polite"
            >
              <span className="sim-live-dot" aria-hidden="true" />
              {query.isFetching ? "Updating scenario…" : "Observed snapshot · Read-only model"}
            </span>
          </div>

          {/* ----------------------------------------------------------------
             TAB 1: Audit Capacity & Coverage Simulator
             ---------------------------------------------------------------- */}
          <TabsPanel value="capacity" className="sim-tab-panel">
            <MetricStrip
              label="Simulated LDRRMF audit cohort summary"
              metrics={[
                {
                  label: "Flagged LGUs in rule",
                  value: <AnimatedNumber value={data.audit_capacity.flagged_count} formatter={formatInt} />,
                  detail: signedDelta(
                    data.audit_capacity.flagged_count - data.audit_capacity.baseline_count,
                    formatInt,
                  ),
                },
                {
                  label: `Top-${draft.capacity} gap covered`,
                  value: (
                    <AnimatedNumber
                      value={
                        data.audit_capacity.basis_comparison.find((b) => b.basis === draft.basis)
                          ?.gap_coverage_pct
                      }
                      formatter={formatPct}
                    />
                  ),
                  detail: `${formatCompactPhp(
                    data.audit_capacity.basis_comparison.find((b) => b.basis === draft.basis)
                      ?.gap_covered_php,
                  )} of ${formatCompactPhp(data.audit_capacity.flagged_gap_php)}`,
                },
                {
                  label: `Top-${draft.capacity} population`,
                  value: (
                    <AnimatedNumber
                      value={
                        data.audit_capacity.basis_comparison.find((b) => b.basis === draft.basis)
                          ?.population_coverage_pct
                      }
                      formatter={formatPct}
                    />
                  ),
                  detail: (() => {
                    const activeBasis = data.audit_capacity.basis_comparison.find(
                      (b) => b.basis === draft.basis,
                    );
                    const baseText = formatPopulation(activeBasis?.population_covered, 2024);
                    const overlap = activeBasis?.population_overlap_removed ?? 0;
                    return overlap > 0
                      ? `${baseText} (deduped −${formatInt(overlap)})`
                      : baseText;
                  })(),
                },
                {
                  label: "Total flagged gap",
                  value: <AnimatedNumber value={data.audit_capacity.flagged_gap_php} formatter={formatCompactPhp} />,
                  detail:
                    draft.years_required === 1 && (data.audit_capacity.single_year_recovered_count ?? 0) > 0
                      ? `1-yr rule · <${draft.threshold}% (+${formatInt(data.audit_capacity.single_year_recovered_count)} single-yr filings)`
                      : `${draft.years_required}-year rule · <${draft.threshold}% spent`,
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
                        year: draft.year,
                        threshold: draft.threshold,
                        sort: BASIS_TO_SORT[draft.basis],
                        region: draft.region || undefined,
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
                      aria-pressed={draft.basis === item.basis}
                      onClick={() => patch({ basis: item.basis }, true)}
                    >
                      <div className="sim-basis-top">
                        <span className="sim-basis-title">{item.label}</span>
                        <span className="sim-basis-tag">Top {item.reviewed}</span>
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

                <section className="surface sim-chart-card" aria-label="Marginal gap coverage curve">
                  <div className="sim-chart-head">
                    <h3>Marginal unspent gap coverage by audit capacity</h3>
                    <span className="sim-chart-note">
                      Share of total flagged gap captured as Top-N reviewed LGUs increases
                    </span>
                  </div>
                  <LineChart
                    height={250}
                    skipAnimation
                    grid={{ horizontal: true }}
                    margin={{ left: 8, right: 20, top: 16, bottom: 26 }}
                    xAxis={[
                      {
                        scaleType: "point",
                        data: data.audit_capacity.coverage_curve.map((pt) => pt.n),
                        valueFormatter: (v: number) => `Top ${v}`,
                      },
                    ]}
                    yAxis={[
                      {
                        min: 0,
                        max: 100,
                        valueFormatter: (v: number) => `${v}%`,
                        width: 48,
                      },
                    ]}
                    series={[
                      {
                        label: "Largest gap (PHP)",
                        data: data.audit_capacity.coverage_curve.map((pt) => pt.gap_php),
                        color: "#18181b",
                        valueFormatter: (v) => formatPct(v),
                      },
                      {
                        label: "Gap / ARI (%)",
                        data: data.audit_capacity.coverage_curve.map((pt) => pt.gap_ari),
                        color: "#7c4a15",
                        valueFormatter: (v) => formatPct(v),
                      },
                      {
                        label: "Gap per resident",
                        data: data.audit_capacity.coverage_curve.map(
                          (pt) => pt.gap_per_resident,
                        ),
                        color: "#2f6853",
                        valueFormatter: (v) => formatPct(v),
                      },
                    ]}
                  />
                </section>

                <section className="surface" aria-label="Simulated hearing queue preview">
                  <div className="sim-actions-row" style={{ marginBottom: 10 }}>
                    <div>
                      <h3 style={{ margin: 0 }}>
                        Simulated review queue (showing top {data.audit_capacity.top_queue.length} of{" "}
                        {formatInt(data.audit_capacity.flagged_count)})
                      </h3>
                      <p className="sim-chart-note">
                        Ranked by {BASIS_TO_SORT[draft.basis]} under &lt;{draft.threshold}% ({draft.years_required}-yr)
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
                            <th className="numeric">Program gap</th>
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
                                <UtilMeter pct={row["Latest %"]} cutoff={draft.threshold} />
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
             TAB 2: Utilization Recovery "What-If"
             ---------------------------------------------------------------- */}
          <TabsPanel value="recovery" className="sim-tab-panel">
            <MetricStrip
              label="Utilization recovery simulation summary"
              metrics={[
                {
                  label: "Funds unlocked",
                  value: <AnimatedNumber value={data.utilization_recovery.unlocked_php} formatter={formatCompactPhp} />,
                  detail: `If ${formatCountLabel(data.utilization_recovery.lgus_lifted, "LGU")} reach ${draft.target_utilization}%`,
                },
                {
                  label: "Projected spending",
                  value: <AnimatedNumber value={data.utilization_recovery.projected_spent_php} formatter={formatCompactPhp} />,
                  detail: `Up from ${formatCompactPhp(data.utilization_recovery.current_spent_php)}`,
                },
                {
                  label: "Remaining program gap",
                  value: <AnimatedNumber value={data.utilization_recovery.remaining_gap_php} formatter={formatCompactPhp} />,
                  detail: `Down from ${formatCompactPhp(data.utilization_recovery.current_gap_php)}`,
                },
                {
                  label: "Average utilization lift",
                  value: (
                    <AnimatedNumber
                      value={data.utilization_recovery.avg_lift_pp}
                      formatter={(n) => `+${n.toFixed(1)} pp`}
                    />
                  ),
                  detail:
                    draft.recovery_scope === "top_n"
                      ? `Top ${draft.capacity} reviewed LGUs`
                      : "All flagged LGUs in rule",
                },
              ]}
            />

            <div className="sim-workspace">
              <aside className="surface sim-controls" aria-label="Utilization recovery controls">
                <div className="sim-control-head">
                  <h2>Recovery targets</h2>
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
                  <span className="sim-param-label">Intervention scope</span>
                  <div className="sim-presets" role="group" aria-label="Recovery scope">
                    <button
                      type="button"
                      aria-pressed={draft.recovery_scope === "top_n"}
                      onClick={() => patch({ recovery_scope: "top_n" }, true)}
                    >
                      Top {draft.capacity} reviewed
                    </button>
                    <button
                      type="button"
                      aria-pressed={draft.recovery_scope === "all_flagged"}
                      onClick={() => patch({ recovery_scope: "all_flagged" }, true)}
                    >
                      All {formatInt(data.audit_capacity.flagged_count)} flagged
                    </button>
                  </div>
                </div>

                <p className="sim-chart-note">
                  Each LGU below {draft.target_utilization}% contributes{" "}
                  <code>max(0, appropriation × {draft.target_utilization}% − expenditure)</code>{" "}
                  in modeled paper-appropriation lift. Cash availability and obligated trust-fund balances require ledger reconciliation.
                </p>
              </aside>

              <div className="sim-main">
                <section className="surface sim-chart-card" aria-label="Regional funds unlocked chart">
                  <div className="sim-chart-head">
                    <h3>Simulated disaster funds unlocked by region</h3>
                    <span className="sim-chart-note">
                      Top regions ranked by incremental pesos mobilized at {draft.target_utilization}% utilization
                    </span>
                  </div>
                  {data.utilization_recovery.regions.length ? (
                    <BarChart
                      height={Math.max(220, Math.min(8, data.utilization_recovery.regions.length) * 34 + 44)}
                      layout="horizontal"
                      skipAnimation
                      hideLegend
                      borderRadius={4}
                      grid={{ vertical: true }}
                      margin={{ left: 10, right: 24, top: 10, bottom: 24 }}
                      yAxis={[
                        {
                          scaleType: "band",
                          data: data.utilization_recovery.regions
                            .slice(0, 8)
                            .map((r) => r.region),
                          width: 128,
                        },
                      ]}
                      xAxis={[
                        {
                          min: 0,
                          valueFormatter: (v: number | null) =>
                            v == null ? "" : formatCompactPhp(v),
                        },
                      ]}
                      series={[
                        {
                          data: data.utilization_recovery.regions
                            .slice(0, 8)
                            .map((r) => r.unlocked_php),
                          color: "#18181b",
                          valueFormatter: (v) => formatPhp(v),
                        },
                      ]}
                    />
                  ) : (
                    <EmptyState message="No regional recovery data for this scope." />
                  )}
                </section>

                <section className="surface" aria-label="Regional recovery table">
                  <h3 style={{ marginBottom: 10 }}>Regional mobilization breakdown</h3>
                  {data.utilization_recovery.regions.length ? (
                    <div className="sim-table-wrap table-wrap" tabIndex={0}>
                      <table className="sim-table">
                        <thead>
                          <tr>
                            <th>Region</th>
                            <th className="numeric">LGUs in scope</th>
                            <th className="numeric">Current unspent gap</th>
                            <th className="numeric">Simulated unlocked</th>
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
                    <EmptyState message="No LGUs in this recovery scope." />
                  )}
                </section>
              </div>
            </div>
          </TabsPanel>

          {/* ----------------------------------------------------------------
             TAB 3: DPWH Schedule & Price Cutoff Simulator
             ---------------------------------------------------------------- */}
          <TabsPanel value="dpwh" className="sim-tab-panel">
            <MetricStrip
              label="Simulated DPWH flood-control screening totals"
              metrics={[
                {
                  label: "Flagged contracts",
                  value: <AnimatedNumber value={data.dpwh_simulation.summary.flagged_any} formatter={formatInt} />,
                  detail: signedDelta(
                    data.dpwh_simulation.summary.flagged_any -
                      data.dpwh_simulation.baseline_summary.flagged_any,
                    formatInt,
                  ),
                },
                {
                  label: "Schedule variance flags",
                  value: <AnimatedNumber value={data.dpwh_simulation.summary.schedule_flagged} formatter={formatInt} />,
                  detail: `>${draft.threshold_days} days past original target`,
                },
                {
                  label: "Price outlier flags",
                  value: <AnimatedNumber value={data.dpwh_simulation.summary.price_flagged} formatter={formatInt} />,
                  detail:
                    data.dpwh_simulation.summary.above_abc_count != null
                      ? `≥ Q3 + ${draft.price_iqr_mult}×IQR (${formatInt(data.dpwh_simulation.summary.above_abc_count)} >100% ABC)`
                      : `Award/ABC ≥ Q3 + ${draft.price_iqr_mult}×IQR`,
                },
                {
                  label: "Flagged contract exposure",
                  value: <AnimatedNumber value={data.dpwh_simulation.summary.total_flagged_cost} formatter={formatCompactPhp} />,
                  detail: `${formatPct(data.dpwh_simulation.summary.flagged_cost_share_pct)} of ${formatCompactPhp(
                    data.dpwh_simulation.summary.total_portfolio_cost,
                  )}`,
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
                    <label htmlFor="sim-dpwh-days">Schedule delay cutoff</label>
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
                  <div className="sim-presets" role="group" aria-label="Schedule delay presets">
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
                        threshold_days: draft.threshold_days,
                        region: draft.fc_region || undefined,
                      })}
                    >
                      Open in Infrastructure Review <ArrowRight size={14} aria-hidden="true" />
                    </a>
                  </Button>
                </div>
              </aside>

              <div className="sim-main">
                <section className="surface sim-chart-card" aria-label="Schedule threshold sensitivity curve">
                  <div className="sim-chart-head">
                    <h3>Flagged contracts across delay cutoffs (15d–365d)</h3>
                    <span className="sim-chart-note">
                      Holding price fence at Q3 + {draft.price_iqr_mult}×IQR
                    </span>
                  </div>
                  <BarChart
                    height={235}
                    skipAnimation
                    borderRadius={4}
                    grid={{ horizontal: true }}
                    margin={{ left: 10, right: 18, top: 14, bottom: 26 }}
                    xAxis={[
                      {
                        scaleType: "band",
                        data: data.dpwh_simulation.curve.map((pt) => `${pt.days}d`),
                      },
                    ]}
                    yAxis={[{ min: 0, width: 48 }]}
                    series={[
                      {
                        label: "Schedule flags",
                        data: data.dpwh_simulation.curve.map((pt) => pt.schedule_flagged),
                        color: "#18181b",
                      },
                      {
                        label: "Any flag (schedule or price)",
                        data: data.dpwh_simulation.curve.map((pt) => pt.flagged_any),
                        color: "#9a6324",
                      },
                    ]}
                  />
                </section>

                <section className="surface" aria-label="Highest-value flagged contracts">
                  <h3 style={{ marginBottom: 10 }}>Highest-value flagged contracts under simulated cutoffs</h3>
                  {data.dpwh_simulation.top_contracts.length ? (
                    <div className="sim-table-wrap table-wrap" tabIndex={0}>
                      <table className="sim-table">
                        <thead>
                          <tr>
                            <th>Contract</th>
                            <th>Work type &amp; office</th>
                            <th>Signal</th>
                            <th className="numeric">Delay</th>
                            <th className="numeric">Award / ABC</th>
                            <th className="numeric">Contract cost</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.dpwh_simulation.top_contracts.map((c) => (
                            <tr key={c.contract_id}>
                              <td>
                                <a
                                  href={infrastructureHref({
                                    contract: c.contract_id,
                                    threshold_days: draft.threshold_days,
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
        </Tabs>
      )}
    </div>
  );
}
