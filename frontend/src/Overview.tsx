import { useEffect, useState } from "react";
import { LineChart } from "@mui/x-charts/LineChart";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Info } from "lucide-react";
import { Button } from "./components/ui/button";
import { CaseActions } from "./components/ui/CaseActions";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./components/ui/Collapsible";
import { MetricStrip } from "./components/ui/MetricStrip";
import { PageHeader } from "./components/ui/PageHeader";
import { SegmentedControl } from "./components/ui/SegmentedControl";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { Tabs, TabsList, TabsPanel, TabsTab } from "./components/ui/Tabs";
import { Tooltip } from "./components/ui/Tooltip";
import { UtilMeter } from "./components/ui/UtilMeter";
import { useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCompactPhp, formatCountLabel, formatInt, formatPct, formatPerResident, formatPopulation } from "./lib/format";
import { caseHref, compareHref, exploreHref, navigate, useLocationState } from "./lib/router";
import type { ExploreResponse, ExploreRow, PrioritizationBasis } from "./lib/types";
import "./overview.css";

type Basis = "gap_php" | "gap_ari" | "gap_per_resident";

const bases: { id: Basis; label: string; sort: PrioritizationBasis; description: string }[] = [
  {
    id: "gap_php",
    label: "Largest reported gap",
    sort: "Program gap (PHP)",
    description: "Total program budget minus reported spending. Ranks LGUs with the largest unspent peso amounts.",
  },
  {
    id: "gap_ari",
    label: "Gap / ARI (%)",
    sort: "Gap / ARI (%)",
    description: "Unspent budget as a percentage of Annual Regular Income (ARI). Shows how large the gap is relative to the LGU's own regular revenue.",
  },
  {
    id: "gap_per_resident",
    label: "Gap per resident (2024 pop.)",
    sort: "Gap per resident (PHP)",
    description: "Reported unspent budget divided by the 2024 PSA population. Helps compare large and small LGUs fairly (not a per-person entitlement).",
  },
];

interface Report {
  year: number;
  years: number[];
  threshold: number;
  baseline: number;
  assessable: number;
  unable: number;
  gap: number | null;
  scenario: number;
  scenario_gap: number | null;
  rates?: { flagged_of_assessable_pct: number | null; unable_of_observed_pct: number | null };
  top_cases_by_basis?: Partial<Record<Basis, ExploreRow[]>>;
  regions: { region: string; assessable: number; meets: number; share: number | null }[];
  sharp_declines_count?: number;
  sharp_declines_gap?: number;
  sharp_declines_top?: (ExploreRow & { "Drop (pp)": number })[];
  spelling_splits?: {
    kind?: "region_transfer" | "spelling_variant";
    earlier_region?: string;
    latest_region?: string;
    province: string;
    lgu_type: string;
    earlier_name: string;
    latest_name: string;
    earlier_case_id: string;
    latest_case_id: string;
    earlier_pct: number | null;
    latest_pct: number | null;
    both_below_50: boolean;
  }[];
  trend: { year: number; period: string; meets: number; assessable: number; unable: number; gap: number }[];
  changes: Pick<ExploreRow, "case_id" | "LGU NAME" | "PROVINCE" | "Earlier %" | "Latest %">[];
}

interface ContinuityResponse {
  year: number;
  period: string;
  exact_assessable: number;
  exact_meets: number;
  exact_unable: number;
  recovered_pairs_count: number;
  recovered_meets_count: number;
  continuity_assessable: number;
  continuity_meets: number;
  note: string;
  recovered_items: {
    psgc: string;
    kind: string;
    earlier_region: string;
    latest_region: string;
    province: string;
    earlier_name: string;
    latest_name: string;
    lgu_type: string;
    earlier_case_id: string;
    latest_case_id: string;
    earlier_pct: number | null;
    latest_pct: number | null;
    latest_gap_php: number;
    meets_rule: boolean;
  }[];
}

const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
const cutoffs = [40, 50, 60];
const period = (year: number) => `FY${year - 1}–FY${year}`;
const share = (count: number, total: number) => total > 0 ? count / total * 100 : null;

function useOverview(year: number, threshold: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.overview(year, threshold),
    queryFn: ({ signal }) => fetchJson<Report>(`/api/overview?year=${year}&threshold=${threshold}`, signal),
    enabled,
  }, queryClient);
}

export default function Overview() {
  const { search } = useLocationState();
  const requestedYear = Number(new URLSearchParams(search).get("year"));
  const year = years.includes(requestedYear) ? requestedYear : 2024;
  const report = useOverview(year, 50);
  const data = report.data;
  const [basis, setBasis] = useState(bases[0]);
  const { compareIds } = useHearingAgenda();

  useEffect(() => {
    try {
      sessionStorage.setItem("suri:year", String(year));
    } catch {
      // Ignore storage unavailability.
    }
  }, [year]);

  const ranked = data?.top_cases_by_basis?.[basis.id];
  const fallbackParams = new URLSearchParams({ year: String(year), sort: basis.sort, result: "Meets review rule" });
  const fallback = useQuery({
    queryKey: queryKeys.explore(fallbackParams.toString()),
    queryFn: ({ signal }) => fetchJson<ExploreResponse>("/api/agenda?" + fallbackParams, signal),
    enabled: Boolean(data) && ranked === undefined && basis.id !== "gap_per_resident",
  }, queryClient);
  const leads = ranked ?? fallback.data?.rows;

  return (
    <div className="overview">
      <PageHeader
        title="Decision Overview"
        subtitle={<strong>Where to focus the next policy review</strong>}
        actions={
          <>
            <label className="field">
              Review period
              <select value={year} onChange={(event) => navigate(`/?year=${event.target.value}`)}>
                {(data?.years ?? years).map((value) => <option key={value} value={value}>{period(value)}</option>)}
              </select>
            </label>
            <Button asChild><a href={exploreHref({ year })}>Open Priority Explorer <ArrowRight aria-hidden="true" /></a></Button>
          </>
        }
      />
      {report.isPending && <LoadingState label="Loading the published screening baseline…" />}
      {report.isError && <ErrorState message={report.error.message} onRetry={() => void report.refetch()} />}
      {data && (
        <>
          <MetricStrip label={`Published screening baseline for ${period(year)}`} metrics={[
            { label: "Recurring review cases", value: formatInt(data.baseline), detail: `Below 50% spent in both years (${formatPct(data.rates?.flagged_of_assessable_pct ?? share(data.baseline, data.assessable))} of assessable)` },
            { label: "Reported program gap", value: formatCompactPhp(data.gap), detail: "Budget allocated minus reported spending. Cash balance requires separate check." },
            { label: "Assessable LGUs", value: formatInt(data.assessable), detail: "LGUs with two usable years of financial filings" },
            { label: "Unable to assess", value: formatInt(data.unable), detail: `Missing or incomplete filings (${formatPct(data.rates?.unable_of_observed_pct ?? share(data.unable, data.assessable + data.unable))} of observed)` },
          ]} />
          <section className="overview-section" aria-labelledby="priority-leads">
            <div className="overview-section-heading">
              <div>
                <h2 id="priority-leads">Priority leads</h2>
                <p className="muted">Focus the next review on LGUs that reported spending less than half (50%) of their program budget in both years.</p>
              </div>
              {compareIds.length > 1 && (
                <Button asChild variant="outline" size="sm" className="brief-no-print">
                  <a href={compareHref(compareIds)}>Compare selected ({compareIds.length})</a>
                </Button>
              )}
            </div>
            <SegmentedControl activeKey={basis.id} className="brief-no-print" role="group" aria-label="Prioritization basis">
              {bases.map((item) => (
                <Tooltip key={item.id} content={item.description}>
                  <button
                    type="button"
                    aria-pressed={basis.id === item.id}
                    onClick={() => setBasis(item)}
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    {item.label}
                    <Info size={13} aria-hidden="true" style={{ opacity: 0.65 }} />
                  </button>
                </Tooltip>
              ))}
            </SegmentedControl>
            <p className="overview-note">{basis.description}</p>
            {leads ? (
              leads.length ? (
                <ol className="overview-leads">
                  {leads.slice(0, 5).map((row, index) => (
                    <li key={row.case_id}>
                      <div className="lead-head">
                        <span className="lead-rank" aria-label={`Rank ${index + 1}`}>{index + 1}</span>
                        <div className="lead-jurisdiction">
                          <strong>{row["LGU NAME"]}</strong>
                          <small>{row.PROVINCE} · {row["LGU TYPE"]}</small>
                        </div>
                      </div>
                      <div className="lead-utilization">
                        <span aria-label="Earlier to latest utilization">
                          {formatPct(row["Earlier %"])} → {formatPct(row["Latest %"])}
                        </span>
                        <UtilMeter pct={row["Latest %"]} />
                      </div>
                      <div className="lead-gap">
                        <small>Reported gap</small>
                        <strong>{formatCompactPhp(row["Program gap (PHP)"])}</strong>
                      </div>
                      {basis.id === "gap_per_resident" ? (
                        <div className="lead-norm">
                          <strong>{formatPerResident(row["Program gap per resident (PHP)"])}</strong>
                          <small>{formatPopulation(row.population, row.population_year)}{row.population_vintage === "same_year" ? " · Same-year" : row.population_vintage === "cross_vintage" ? " · Cross-vintage" : ""}</small>
                        </div>
                      ) : (
                        <div className="lead-norm">
                          <Tooltip content="Reported unspent budget as a percentage of the LGU's Annual Regular Income (ARI).">
                            <button type="button" className="metric-info-trigger">
                              Gap vs. regular income
                            </button>
                          </Tooltip>
                          <strong>{formatPct(row["Gap / ARI (%)"], 2)}</strong>
                        </div>
                      )}
                      <CaseActions id={row.case_id} name={row["LGU NAME"]} showCompare />
                    </li>
                  ))}
                </ol>
              ) : <EmptyState message="No recurring cases have evidence for this basis in the selected period." />
            ) : basis.id === "gap_per_resident" ? (
              <EmptyState message="The overview response does not include population-normalized rankings." />
            ) : fallback.isError ? (
              <ErrorState message={fallback.error.message} onRetry={() => void fallback.refetch()} />
            ) : <LoadingState compact label="Loading priority leads…" />}
            {leads && leads.length > 0 && (
              <a className="overview-more brief-no-print" href={exploreHref({ year, sort: basis.sort })}>See the full ranking <ArrowRight size={14} aria-hidden="true" /></a>
            )}
          </section>

          <div className="overview-bottom">
            <RegionalConcentration data={data} />
            <EvidenceSignals data={data} />
          </div>
        </>
      )}
    </div>
  );
}

function RegionalConcentration({ data }: { data: Report }) {
  const [expanded, setExpanded] = useState(false);
  const maximum = Math.max(1, ...data.regions.map((region) => region.share ?? 0));
  return (
    <section className="overview-section" aria-labelledby="regional-concentration">
      <h2 id="regional-concentration">Regional review concentration</h2>
      <p className="overview-note">Share of assessable LGUs meeting the published rule.</p>
      {data.regions.length === 0 && <EmptyState message="No regional counts are available for this period." />}
      <ol className="overview-regions">
        {(expanded ? data.regions : data.regions.slice(0, 8)).map((region) => (
          <li key={region.region}>
            <a href={exploreHref({ year: data.year, region: region.region })}>
              <span>{region.region}<small>{formatInt(region.meets)} of {formatInt(region.assessable)} LGUs</small></span>
              <span className="region-track" aria-hidden="true"><span style={{ width: `${100 * (region.share ?? 0) / maximum}%` }} /></span>
              <strong>{formatPct(region.share)}</strong>
            </a>
          </li>
        ))}
      </ol>
      {data.regions.length > 8 && (
        <Button variant="outline" size="sm" className="brief-no-print" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
          {expanded ? "Show top 8 regions" : "Show all regions"}
        </Button>
      )}
    </section>
  );
}

function EvidenceSignals({ data }: { data: Report }) {
  return (
    <section className="overview-section overview-signals" aria-labelledby="overview-signals">
      <div className="overview-signals-head">
        <div>
          <h2 id="overview-signals">Thresholds &amp; review signals</h2>
          <p className="overview-note">Screening flags highlight where to verify records; they are not findings of fault.</p>
        </div>
      </div>
      <div className="surface overview-signals-card">
        <Tabs defaultValue="sensitivity">
          <TabsList className="overview-segmented" aria-label="Exploratory signals">
            <Tooltip content="Compare how many LGUs fall below 40%, 50%, or 60% budget spent in both years.">
              <TabsTab value="sensitivity">Spending cutoffs</TabsTab>
            </Tooltip>
            <Tooltip content="LGUs that spent at least 50% previously but dropped below 50% this year.">
              <TabsTab value="declines">Fell below 50%</TabsTab>
            </Tooltip>
            <Tooltip content="LGUs whose name or region changed across filings—verify before merging.">
              <TabsTab value="splits">Identity splits</TabsTab>
            </Tooltip>
            <Tooltip content="Historical share of LGUs spending below 50% across review periods.">
              <TabsTab value="trend">Multi-year trend</TabsTab>
            </Tooltip>
          </TabsList>
          <TabsPanel value="sensitivity"><Sensitivity data={data} /></TabsPanel>
          <TabsPanel value="declines">
            <div className="overview-signal-banner">
              <div>
                <strong>{formatCountLabel(data.sharp_declines_count, "LGU")}</strong>
                <span>LGUs fell from at least 50% to below 50% in FY{data.year}</span>
              </div>
              <div className="overview-signal-stat">
                <small>Reported program gap</small>
                <strong>{formatCompactPhp(data.sharp_declines_gap)}</strong>
              </div>
            </div>
            <ul className="overview-signals-list">
              {data.sharp_declines_top?.map((row) => (
                <li key={row.case_id}>
                  <a href={caseHref(row.case_id)}>{row["LGU NAME"]}</a>
                  <span>{row.PROVINCE} · {formatPct(row["Earlier %"])} → {formatPct(row["Latest %"])}</span>
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" size="sm" className="brief-no-print" style={{ marginTop: 10 }}>
              <a href={exploreHref({ year: data.year, decline: true })}>
                Explore newly dropped LGUs <ArrowRight size={14} aria-hidden="true" />
              </a>
            </Button>
          </TabsPanel>
          <TabsPanel value="splits">
            <p className="overview-note">Verify LGU name or regional changes against original filings before treating records as one jurisdiction.</p>
            {data.spelling_splits?.length ? (
              <ul className="overview-signals-list overview-identity-list">
                {data.spelling_splits.map((split) => (
                  <li key={split.earlier_case_id + split.latest_case_id}>
                    <div>
                      <a href={caseHref(split.earlier_case_id)}>{split.earlier_name}</a>
                      {" → "}
                      <a href={caseHref(split.latest_case_id)}>{split.latest_name}</a>
                    </div>
                    <span>
                      {split.province} · {split.lgu_type} · {formatPct(split.earlier_pct)} → {formatPct(split.latest_pct)}
                      {split.kind === "region_transfer" && ` · ${split.earlier_region} → ${split.latest_region}`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState message="No name or region changes reported for this period." />}
            <ContinuityPreview year={data.year} />
          </TabsPanel>
          <TabsPanel value="trend"><MultiYearTrend trend={data.trend} /></TabsPanel>
        </Tabs>
      </div>
    </section>
  );
}

function ContinuityPreview({ year }: { year: number }) {
  const { data } = useQuery({
    queryKey: ["continuity", year, 50],
    queryFn: ({ signal }) => fetchJson<ContinuityResponse>(`/api/continuity?year=${year}&threshold=50`, signal),
  }, queryClient);

  if (!data || data.recovered_pairs_count === 0) return null;
  return (
    <div className="overview-continuity-box" style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--border-subtle)" }}>
      <p className="overview-note" style={{ marginBottom: 4 }}>
        <strong>Temporal PSGC Continuity Preview:</strong> Linking unambiguous 10-digit PSGCs recovers{" "}
        <strong>{formatInt(data.recovered_pairs_count)}</strong> split LGU{data.recovered_pairs_count === 1 ? "" : "s"}{" "}
        ({formatInt(data.recovered_meets_count)} below 50% in both years; continuity cohort{" "}
        {formatInt(data.continuity_assessable)} assessable / {formatInt(data.continuity_meets)} flagged).
      </p>
    </div>
  );
}

const cutoffMeta: Record<number, { tag: string; hint: string }> = {
  40: { tag: "Strict", hint: "Severe underspending (<40%)" },
  50: { tag: "Published rule", hint: "Official baseline (<50%)" },
  60: { tag: "Broad", hint: "Wider watch list (<60%)" },
};

function Sensitivity({ data }: { data: Report }) {
  const [cutoff, setCutoff] = useState(50);
  const query40 = useOverview(data.year, 40, true);
  const query60 = useOverview(data.year, 60, true);
  const scenarioByCutoff: Record<number, { data?: Report; isError?: boolean; error?: Error | null; refetch?: () => unknown }> = {
    40: query40,
    50: { data },
    60: query60,
  };
  const active = scenarioByCutoff[cutoff];
  const scenario = active?.data;

  return (
    <div className="overview-cutoff-panel">
      <div className="overview-cutoff-header">
        <p className="overview-note" style={{ margin: 0 }}>Compare how many LGUs fall below each spending threshold in both years.</p>
      </div>
      <div className="overview-cutoff-grid" role="group" aria-label="Sensitivity cutoff">
        {cutoffs.map((value) => {
          const item = scenarioByCutoff[value]?.data;
          const selected = cutoff === value;
          const meta = cutoffMeta[value];
          return (
            <button
              key={value}
              type="button"
              className="overview-cutoff-tile"
              aria-pressed={selected}
              onClick={() => setCutoff(value)}
            >
              <div className="overview-cutoff-top">
                <span className="overview-cutoff-pct">&lt;{value}% spent</span>
                <span className="overview-cutoff-tag">{meta.tag}</span>
              </div>
              <strong className="overview-cutoff-count">
                {item ? formatCountLabel(item.scenario, "LGU") : "Loading…"}
              </strong>
              <span className="overview-cutoff-gap">
                {item ? `${formatCompactPhp(item.scenario_gap)} gap` : meta.hint}
              </span>
            </button>
          );
        })}
      </div>

      {scenario ? (
        <div className="overview-cutoff-footer">
          <div className="overview-cutoff-summary">
            <strong>{formatCountLabel(scenario.scenario, "LGU")}</strong> below {cutoff}% in both years ·{" "}
            <span>{formatCompactPhp(scenario.scenario_gap)} reported program gap</span>
          </div>
          <div className="overview-cutoff-actions">
            {cutoff !== 50 && (
              <Collapsible>
                <CollapsibleTrigger asChild>
                  <Button variant="outline" size="sm">
                    {formatCountLabel(scenario.changes.length, "case")} {scenario.changes.length === 1 ? "changes" : "change"} cohort
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <ul className="overview-signals-list overview-identity-list" style={{ marginTop: 10 }}>
                    {scenario.changes.map((row) => (
                      <li key={row.case_id}>
                        <a href={caseHref(row.case_id)}>{row["LGU NAME"]}</a>
                        <span>{row.PROVINCE} · {formatPct(row["Earlier %"])} → {formatPct(row["Latest %"])}</span>
                      </li>
                    ))}
                  </ul>
                </CollapsibleContent>
              </Collapsible>
            )}
            <Button asChild size="sm" variant="outline" className="brief-no-print">
              <a href={exploreHref({ year: data.year, threshold: cutoff })}>
                Explore &lt;{cutoff}% cohort <ArrowRight size={14} aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>
      ) : active?.isError ? (
        <ErrorState message={active.error?.message ?? "Scenario could not be loaded."} onRetry={() => void active.refetch?.()} />
      ) : <LoadingState compact label="Calculating scenario…" />}
    </div>
  );
}

function MultiYearTrend({ trend }: { trend: Report["trend"] }) {
  if (!trend.length) return <EmptyState message="No historical periods are available." />;
  const axis = [years[0] - 1, ...years];
  const points = new Map(trend.map((entry) => [entry.year, entry]));
  return (
    <>
      <p className="overview-note">Reporting year marks the end of each two-year review period.</p>
      <LineChart
        height={225}
        title="Share of assessable LGUs meeting the review rule"
        xAxis={[{ scaleType: "point", data: axis, valueFormatter: (value: number) => `FY${value}`, tickLabelStyle: { fontSize: 10 } }]}
        yAxis={[{ min: 0, valueFormatter: (value: number) => `${value}%`, width: 44 }]}
        series={[{
          label: "Share meeting review rule",
          data: axis.map((year) => {
            const point = points.get(year);
            return point ? share(point.meets, point.assessable) : null;
          }),
          valueFormatter: (value) => formatPct(value),
          color: "#18181B",
        }]}
        grid={{ horizontal: true }}
        margin={{ right: 20 }}
        skipAnimation
      />
      <Collapsible>
        <CollapsibleTrigger asChild><Button variant="outline" size="sm">Trend data</Button></CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="overview-signals-list">
            {trend.map((point) => (
              <li key={point.year}>
                <a href={exploreHref({ year: point.year })}>{point.period}</a>
                <span>{formatInt(point.meets)} of {formatInt(point.assessable)} assessable · {formatPct(share(point.meets, point.assessable))}</span>
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}
