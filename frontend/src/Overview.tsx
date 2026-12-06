import { useEffect, useState } from "react";
import { LineChart } from "@mui/x-charts/LineChart";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Button } from "./components/ui/button";
import { CaseActions } from "./components/ui/CaseActions";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./components/ui/Collapsible";
import { MetricStrip } from "./components/ui/MetricStrip";
import { PageHeader } from "./components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { Tabs, TabsList, TabsPanel, TabsTab } from "./components/ui/Tabs";
import { UtilMeter } from "./components/ui/UtilMeter";
import { useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCompactPhp, formatInt, formatPct, formatPerResident, formatPopulation } from "./lib/format";
import { caseHref, compareHref, exploreHref, navigate, useLocationState } from "./lib/router";
import type { ExploreResponse, ExploreRow, PrioritizationBasis } from "./lib/types";
import "./overview.css";

type Basis = "gap_php" | "gap_ari" | "gap_per_resident";

const bases: { id: Basis; label: string; sort: PrioritizationBasis }[] = [
  { id: "gap_php", label: "Largest reported gap", sort: "Program gap (PHP)" },
  { id: "gap_ari", label: "Gap / ARI (%)", sort: "Gap / ARI (%)" },
  { id: "gap_per_resident", label: "Gap per resident (2024 pop.)", sort: "Gap per resident (PHP)" },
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
        subtitle={<strong>Where should we focus the next policy review?</strong>}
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
            { label: "Recurring review cases", value: formatInt(data.baseline), detail: `${formatPct(data.rates?.flagged_of_assessable_pct ?? share(data.baseline, data.assessable))} of assessable` },
            { label: "Reported program gap", value: formatCompactPhp(data.gap), detail: "Appropriation less reported spending. The cash balance requires separate verification." },
            { label: "Assessable LGUs", value: formatInt(data.assessable), detail: "Two usable years of filings" },
            { label: "Unable to assess", value: formatInt(data.unable), detail: `${formatPct(data.rates?.unable_of_observed_pct ?? share(data.unable, data.assessable + data.unable))} of observed` },
          ]} />
          <section className="overview-section" aria-labelledby="priority-leads">
            <div className="overview-section-heading">
              <div>
                <h2 id="priority-leads">Priority leads</h2>
                <p className="muted">Focus the next review on jurisdictions reporting program utilization below 50% in both years.</p>
              </div>
              {compareIds.length > 1 && (
                <Button asChild variant="outline" size="sm" className="brief-no-print">
                  <a href={compareHref(compareIds)}>Compare selected ({compareIds.length})</a>
                </Button>
              )}
            </div>
            <div className="segmented-control brief-no-print" role="group" aria-label="Prioritization basis">
              {bases.map((item) => (
                <button key={item.id} type="button" aria-pressed={basis.id === item.id} onClick={() => setBasis(item)}>
                  {item.label}
                </button>
              ))}
            </div>
            {basis.id === "gap_per_resident" && <p className="overview-note">Uses the 2024 PSA population for every fiscal period. This measure conveys scale and carries no per-person entitlement.</p>}
            {leads ? (
              leads.length ? (
                <ol className="overview-leads">
                  {leads.slice(0, 5).map((row, index) => (
                    <li key={row.case_id}>
                      <span className="lead-rank" aria-label={`Rank ${index + 1}`}>{index + 1}</span>
                      <div className="lead-jurisdiction">
                        <strong>{row["LGU NAME"]}</strong>
                        <small>{row.PROVINCE} · {row["LGU TYPE"]}</small>
                      </div>
                      <div className="lead-utilization">
                        <span aria-label="Earlier to latest utilization">
                          {formatPct(row["Earlier %"])} → {formatPct(row["Latest %"])}
                        </span>
                        <UtilMeter pct={row["Latest %"]} />
                      </div>
                      <div>
                        <small>Reported gap</small>
                        <strong>{formatCompactPhp(row["Program gap (PHP)"])}</strong>
                      </div>
                      {basis.id === "gap_per_resident" ? (
                        <div>
                          <strong>{formatPerResident(row["Program gap per resident (PHP)"])}</strong>
                          <small>{formatPopulation(row.population, row.population_year)}{row.population_vintage === "same_year" ? " · Same-year" : row.population_vintage === "cross_vintage" ? " · Cross-vintage" : ""}</small>
                        </div>
                      ) : (
                        <div>
                          <small>Gap / ARI</small>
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
      <h2 id="overview-signals">Exploratory thresholds and signals</h2>
      <p className="overview-note">Screening flags prompt documentary review. A legal finding requires separate evidence.</p>
      <Tabs defaultValue="sensitivity">
        <TabsList aria-label="Exploratory signals">
          <TabsTab value="sensitivity">Sensitivity (40% / 50% / 60%)</TabsTab>
          <TabsTab value="declines">Fell below 50%</TabsTab>
          <TabsTab value="splits">Identity splits</TabsTab>
          <TabsTab value="trend">Multi-year trend</TabsTab>
        </TabsList>
        <TabsPanel value="sensitivity"><Sensitivity data={data} /></TabsPanel>
        <TabsPanel value="declines">
          <p className="overview-note">
            {formatInt(data.sharp_declines_count)} LGUs fell from at least 50% to below 50% in FY{data.year}.
            Reported program gap: {formatCompactPhp(data.sharp_declines_gap)}.
          </p>
          <ul className="overview-signals-list">
            {data.sharp_declines_top?.map((row) => (
              <li key={row.case_id}>
                <a href={caseHref(row.case_id)}>{row["LGU NAME"]}</a>
                <span>{row.PROVINCE} · {formatPct(row["Earlier %"])} → {formatPct(row["Latest %"])}</span>
              </li>
            ))}
          </ul>
          <a className="overview-more brief-no-print" href={exploreHref({ year: data.year, decline: true })}>Explore this cohort <ArrowRight size={14} aria-hidden="true" /></a>
        </TabsPanel>
        <TabsPanel value="splits">
          <p className="overview-note">Check changes in names or regional assignments against the original filings before treating records as one jurisdiction.</p>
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
          ) : <EmptyState message="No identity splits are reported for this period." />}
        </TabsPanel>
        <TabsPanel value="trend"><MultiYearTrend trend={data.trend} /></TabsPanel>
      </Tabs>
    </section>
  );
}

function Sensitivity({ data }: { data: Report }) {
  const [cutoff, setCutoff] = useState(50);
  const query = useOverview(data.year, cutoff, cutoff !== 50);
  const scenario = cutoff === 50 ? data : query.data;
  return (
    <>
      <p className="overview-note">Each scenario tests both fiscal years. The published cutoff stays at 50%.</p>
      <div className="segmented-control brief-no-print" role="group" aria-label="Sensitivity cutoff">
        {cutoffs.map((value) => (
          <button type="button" key={value} aria-pressed={cutoff === value} onClick={() => setCutoff(value)}>{value}%</button>
        ))}
      </div>
      {scenario ? (
        <>
          <p className="overview-scenario-count">
            <strong>{formatInt(scenario.scenario)} LGUs</strong> below {cutoff}% in both years · {formatCompactPhp(scenario.scenario_gap)} reported program gap
          </p>
          {cutoff !== 50 && (
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button variant="outline" size="sm">{formatInt(scenario.changes.length)} cases change cohort</Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="overview-signals-list overview-identity-list">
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
          <a className="overview-more brief-no-print" href={exploreHref({ year: data.year, threshold: cutoff })}>Explore this cutoff <ArrowRight size={14} aria-hidden="true" /></a>
        </>
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : <LoadingState compact label="Calculating scenario…" />}
    </>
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
          color: "#164E63",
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
