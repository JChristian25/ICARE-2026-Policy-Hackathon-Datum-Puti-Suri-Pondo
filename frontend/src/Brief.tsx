import { useEffect, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { useQuery } from "@tanstack/react-query";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
import { PieChart } from "@mui/x-charts/PieChart";
import {
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  FileCheck2,
  Files,
  GitCompareArrows,
  Info,
  MessageSquareQuote,
  Mountain,
  Printer,
  ReceiptText,
  Search,
  ShieldAlert,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { actionToast } from "./components/ui/ActionToast";
import { Button } from "./components/ui/button";
import { BriefProjectCrossCheck } from "./BriefProjectCrossCheck";
import { BriefTimeline } from "./BriefTimeline";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { PageHeader } from "./components/ui/PageHeader";
import { AuthorityTag, ScreeningBadge, UnavailableTag } from "./components/ui/StatusBadge";
import { SourceCitationPill } from "./components/ui/SourceCitationPill";
import { Tooltip } from "./components/ui/Tooltip";
import { UtilMeter } from "./components/ui/UtilMeter";
import { agendaStore, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCountLabel, formatInt, formatPerResident, formatPct, formatPhp } from "./lib/format";
import { findLguProjectCrossCheck } from "./lib/lguProjectCrossCheck";
import { caseHref, compareHref, hearingAgendaHref, lastAgendaHref } from "./lib/router";
import type { FiscalComposition, HazardContext, HistoryPoint, PopulationContext, ProcurementContext, StructuredPrompt } from "./lib/types";
import "./brief.css";

type Cell = string | number | null;
type Row = Record<string, Cell>;
type SpellingMatch = {
  kind?: "region_transfer" | "spelling_variant";
  region: string;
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
  latest_gap: number | null;
  both_below_50: boolean;
};
type TriageMeta = {
  position: number;
  total_flagged: number;
  prev_id: string | null;
  next_id: string | null;
};
export interface LguCaseBrief {
  row: Row;
  year: number;
  spelling_match?: SpellingMatch | null;
  stf_reversion_note?: string;
  statutory_flags?: string[];
  figures: Row[];
  sources: string[];
  income_sources?: string[];
  notes: string[];
  question: string;
  summary_finding: string;
  short_question: string;
  checks: string[];
  fiscal_composition: FiscalComposition;
  history_series: HistoryPoint[];
  history: Row[];
  triage: TriageMeta | null;
  population_context?: PopulationContext;
  procurement_context?: ProcurementContext;
  hazard_context?: HazardContext;
  data_quality_signals?: {
    exact_100_expenditure: boolean;
    ldrrmf_ari_pct: number | null;
  };
  structured_questions?: StructuredPrompt[];
  structured_requests?: StructuredPrompt[];
}

const meets = "Meets review rule";
const fiscalColumns = [
  "FY",
  "Component",
  "Appropriated",
  "Reported spent",
  "Utilization",
  "Gap",
];
const number = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 });
function numericValue(value: Cell | undefined): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function DataTable({
  rows,
  columns,
  label,
  highlightProgram = false,
  allocationShare,
}: {
  rows: Row[];
  columns: string[];
  label: string;
  highlightProgram?: boolean;
  allocationShare?: { year: number; pct: number };
}) {
  return (
    <div
      className="brief-table-scroll"
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table aria-label={label}>
        <thead>
          <tr>
            {columns.map((col, idx) => (
              <th
                key={col}
                scope="col"
                className={
                  highlightProgram
                    ? idx >= 2
                      ? "numeric"
                      : undefined
                    : col !== "FY" &&
                        rows.some((r) => typeof r[col] === "number")
                      ? "numeric"
                      : undefined
                }
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const comp = String(row["Component"] ?? "");
            const rowClass = highlightProgram
              ? comp.startsWith("70%")
                ? "brief-row-program"
                : comp === "TOTAL"
                  ? "brief-row-total"
                  : undefined
              : undefined;
            return (
              <tr key={i} className={rowClass}>
                {columns.map((col, idx) => {
                  const value = row[col];
                  const numericCol = highlightProgram
                    ? idx >= 2
                    : typeof value === "number" && col !== "FY";
                  return (
                    <td
                      key={col}
                      className={numericCol ? "numeric" : undefined}
                    >
                      {typeof value === "number" && col !== "FY"
                        ? number.format(value)
                        : (value ?? "N/A")}
                      {allocationShare && row.FY === allocationShare.year && comp === "TOTAL" && col === "Appropriated" && (
                        <small className="block muted">({formatPct(allocationShare.pct, 2)} of actual ARI)</small>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FiscalCompositionPanel({ composition }: { composition: FiscalComposition }) {
  const {
    status, reason, fiscal_year, preliminary, source, match_method, ari_php,
    transfer_label, transfer_php, transfer_share_pct, local_revenue_php,
    local_revenue_share_pct,
  } = composition;
  const measures = [
    { label: transfer_label, amount: transfer_php, share: transfer_share_pct },
    { label: "Locally Sourced Revenue", amount: local_revenue_php, share: local_revenue_share_pct },
  ];

  return (
    <section className="brief-context-panel">
      <h3>ARI Fiscal Composition</h3>
      <p className="brief-rule">
        FY{fiscal_year} BLGF annual regular income{preliminary ? " · Preliminary" : ""}
        {match_method && ` · ${match_method === "exact" ? "Exact LGU match" : "Normalized LGU key match"}`}
      </p>
      {status === "available" ? (
        <>
          {reason && <p>{reason}</p>}
          <p><strong>Total ARI</strong> {formatPhp(ari_php)}</p>
          {measures.every(({ share }) => share != null) && (
            <div className="brief-ari-bar" aria-hidden="true">
              {measures.map(({ label, share }) => (
                <span key={label} style={{ width: `${Math.max(0, Math.min(100, share ?? 0))}%` }} />
              ))}
            </div>
          )}
          <dl className="brief-ari-composition">
            {measures.map(({ label, amount, share }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {share == null ? <UnavailableTag /> : <strong>{share.toFixed(2)}%</strong>}
                  {amount != null && <span>{formatPhp(amount)}</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p>Shares use total ARI as the denominator. Income composition provides fiscal context and does not explain program spending or determine the screening result.</p>
        </>
      ) : (
        <p><UnavailableTag>ARI composition unavailable</UnavailableTag> {reason}</p>
      )}
      {source && (
        <div style={{ marginTop: 10 }}>
          <SourceCitationPill
            label={`Source: ${source.dataset} FY${source.fiscal_year}`}
            content={`${source.dataset} · FY${source.fiscal_year} · ${source.file} · sheet ${source.sheet}`}
          />
        </div>
      )}
    </section>
  );
}

const historyCap = 120;
const historyPercent = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function FilingHistory({ series, rows, id }: { series: HistoryPoint[]; rows: Row[]; id: string }) {
  const values = series.map((point) => point.program_utilization_pct);
  const plotted = values.map((value) => value === null ? null : Math.min(value, historyCap));
  const outliers = series.flatMap(({ fiscal_year, program_utilization_pct, above_100_pct }) =>
    above_100_pct && program_utilization_pct !== null
      ? [{ fiscalYear: fiscal_year, utilization: program_utilization_pct }]
      : [],
  );
  const excluded = series.filter((point) => point.program_utilization_pct == null);
  const valueFormatter = (_: number | null, { dataIndex }: { dataIndex: number }) => {
    const exact = values[dataIndex];
    return exact == null ? "Unavailable" : `${historyPercent.format(exact)}%`;
  };

  return (
    <section className="brief-history-panel">
      <h2>Program utilization history · FY2018–FY2025</h2>
      <figure className="brief-history-figure">
        <div className="brief-chart-block brief-chart-scroll" role="region" aria-label="Historical utilization chart" tabIndex={0}>
          <div className="brief-history-plot">
            <LineChart
              height={225}
              hideLegend
              grid={{ horizontal: true }}
              skipAnimation
              margin={{ right: 36 }}
              xAxis={[{
                scaleType: "point",
                data: series.map(({ fiscal_year, preliminary }) => `FY${fiscal_year}${preliminary ? "*" : ""}`),
                tickLabelInterval: () => true,
              }]}
              yAxis={[{
                min: 0,
                max: historyCap,
                width: 52,
                tickInterval: [0, 25, 50, 75, 100, historyCap],
                valueFormatter: (v: number) => `${v}%`,
              }]}
              series={[
                {
                  data: plotted,
                  label: "Program utilization",
                  color: "#18181b",
                  area: false,
                  curve: "linear",
                  connectNulls: false,
                  showMark: ({ index }) => !series[index].above_100_pct,
                  valueFormatter: (value, context) => series[context.dataIndex].above_100_pct
                    ? null
                    : valueFormatter(value, context),
                },
                ...(outliers.length ? [{
                  id: "over-100",
                  data: plotted.map((value, index) => series[index].above_100_pct ? value : null),
                  label: "Over 100%",
                  color: "#475569",
                  area: false as const,
                  curve: "linear" as const,
                  connectNulls: false,
                  showMark: true,
                  shape: "diamond" as const,
                  valueFormatter,
                }] : []),
              ]}
            >
              <ChartsReferenceLine y={50} label="50% cutoff" labelAlign="start"
                lineStyle={{ stroke: "#b45309", strokeDasharray: "4 4" }}
              />
            </LineChart>
          </div>
        </div>
        <figcaption style={{ marginTop: 8 }}>
          <SourceCitationPill
            label="* FY2025 preliminary · coverage notes"
            content={
              excluded.length
                ? `* FY2025 preliminary. Breaks indicate excluded years: ${excluded.map(({ fiscal_year, reason }) => `FY${fiscal_year} (${reason ?? "utilization unavailable"})`).join(", ")}.`
                : "* FY2025 preliminary. All eight years have usable program utilization figures."
            }
          />
        </figcaption>
      </figure>
      {outliers.length > 0 && (
        <aside className="brief-outlier-note" aria-labelledby="brief-outlier-title">
          <h3 id="brief-outlier-title">Outlier reconciliation</h3>
          <ul>
            {outliers.map(({ fiscalYear, utilization }) => (
              <li key={fiscalYear}>FY{fiscalYear} · {historyPercent.format(utilization)}%</li>
            ))}
          </ul>
          <p>Slate markers denote utilization over 100%. Values above 120% sit at the chart ceiling. Under RA 7160 §305(a), reconcile reported spending with current appropriations, supplemental appropriations and prior-year Special Trust Fund disbursements.</p>
        </aside>
      )}
      <details className="brief-history-details">
        <summary>Full LGU filing history</summary>
        {rows.length > 0 && (
          <DataTable rows={rows} columns={Object.keys(rows[0])} label="LGU filing history" />
        )}
      </details>
      <a download href={"/api/history.csv?" + new URLSearchParams({ id })}>Export LGU history CSV</a>
    </section>
  );
}

function PopulationPanel({ population, year }: { population?: PopulationContext; year: number }) {
  const metrics = [
    { label: "Gap per resident", value: population?.gap_per_resident_php },
    { label: "Appropriation per resident", value: population?.app_per_resident_php },
    { label: "Expenditure per resident", value: population?.exp_per_resident_php },
  ];
  return (
    <section className="brief-context-panel">
      <h3>Population Context</h3>
      {population?.status === "available" ? (
        <>
          <p><strong>{formatInt(population.population)}</strong> residents · PSA {population.reference_year ?? 2024}</p>
          {population.vintage_match !== "unavailable" && (
            <span className="badge badge-neutral">
              {population.vintage_match === "same_year"
                ? `Same-year (${population.reference_year ?? 2024})`
                : `Cross-vintage (FY${year} financial vs ${population.reference_year ?? 2024} PSA)`}
            </span>
          )}
          <dl className="brief-population-metrics">
            {metrics.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{formatPerResident(value)}</dd></div>)}
          </dl>
          <div style={{ marginTop: 10 }}>
            <SourceCitationPill
              label="Methodology note"
              content="Not a household entitlement, benefit, or loss estimate."
            />
          </div>
        </>
      ) : (
        <>
          <UnavailableTag>Population context unavailable</UnavailableTag>
          <p>{population?.caveat || "A verified PSA 2024 population match is unavailable for this filing. Per-resident estimates require a verified match."}</p>
        </>
      )}
    </section>
  );
}

const awardMatchLabels = {
  verified_direct: "Verified direct",
  related_context: "Related context",
  ambiguous_or_general: "Ambiguous or general",
};

function ProcurementPanel({ context }: { context?: ProcurementContext }) {
  const [search, setSearch] = useState("");
  const [match, setMatch] = useState("");
  const [category, setCategory] = useState("");
  const available = context?.status === "pilot_available";
  const summary = context?.summary;
  const needle = search.trim().toLowerCase();
  const categories = Array.from(new Set(context?.awards.flatMap((award) => award.category ? [award.category] : []) ?? [])).sort();
  const awards = context?.awards.filter((award) =>
    (!match || award.match_strength === match) &&
    (!category || award.category === category) &&
    [award.title, award.procuring_entity, award.reference_id, award.awardee_name, award.category]
      .some((value) => value?.toLowerCase().includes(needle)),
  ) ?? [];
  return (
    <section className="brief-procurement-panel">
      <h2>Procurement Context (PhilGEPS Pilot)</h2>
      <p>{context?.coverage_note || "This filing has no PhilGEPS pilot coverage information."}</p>
      {!available && (
        <p><UnavailableTag>{context?.status === "no_records" ? "No records returned by the pilot" : "Pilot coverage unavailable"}</UnavailableTag>{" "}
          Procurement activity may exist beyond this extract.</p>
      )}
      {available && summary && (
        <>
          <dl className="brief-procurement-metrics">
            <div><dt>Published entity awards</dt><dd>{formatInt(summary.total_entity_awards)}</dd></div>
            <div><dt>Direct DRRM awards</dt><dd>{formatInt(summary.direct_count)} · {formatPhp(summary.direct_total_php)}</dd></div>
            <div><dt>Related awards</dt><dd>{formatInt(summary.related_count)} · {formatPhp(summary.related_total_php)}</dd></div>
          </dl>
          {summary.categories.length > 0 && (
            <details className="brief-history-details">
              <summary>Award category breakdown</summary>
              <ul className="brief-evidence-notes">
                {summary.categories.map(({ category: name, count, total_php }) => (
                  <li key={name}>{name} · {formatCountLabel(count, "award")} · {formatPhp(total_php)}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {available && (
        <>
          <div style={{ marginBottom: 10 }}>
            <SourceCitationPill
              label="Reconciliation note"
              content="Award ≠ payment, expenditure or delivery. Verify each through its respective records. The pilot provides no reconciliation ratio to BLGF filings."
            />
          </div>
          <div className="brief-procurement-toolbar">
            <label>Search awards<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <label>Match strength<select value={match} onChange={(event) => setMatch(event.target.value)}>
              <option value="">All matches</option>
              {Object.entries(awardMatchLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {categories.map((name) => <option key={name} value={name}>{name}</option>)}
            </select></label>
          </div>
          {awards.length ? (
            <div className="brief-table-scroll" role="region" aria-label="PhilGEPS awards" tabIndex={0}>
              <table className="brief-awards-table" aria-label="PhilGEPS awards">
                <thead><tr>
                  {["Award title", "Procuring entity", "Award date", "Awarded amount", "Reference ID", "Match strength", "Why relevant", "Funding-source status"]
                    .map((label) => <th key={label} scope="col">{label}</th>)}
                </tr></thead>
                <tbody>
                  {awards.map((award, index) => (
                    <tr key={`${award.reference_id ?? award.title}:${index}`}>
                      <th scope="row">{award.title}</th>
                      <td>{award.procuring_entity}</td>
                      <td>{award.award_date ?? "Unavailable"}</td>
                      <td className="numeric">{formatPhp(award.award_amount_php)}</td>
                      <td>{award.source_url ? <a href={award.source_url}>{award.reference_id ?? "View source"}</a> : award.reference_id ?? "Unavailable"}</td>
                      <td><span className={`badge ${award.match_strength === "verified_direct" ? "badge-ok" : "badge-neutral"}`}>{awardMatchLabels[award.match_strength]}</span></td>
                      <td>{award.relevance_reason}</td>
                      <td>{award.funding_source_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p role="status">No pilot awards match the selected filters.</p>}
          {!!context?.documentary_questions.length && (
            <><h3>Documentary questions</h3><ul className="brief-evidence-notes">
              {context.documentary_questions.map((question) => <li key={question}>{question}</li>)}
            </ul></>
          )}
          {context?.caveats.map((caveat) => <p key={caveat} className="brief-rule">{caveat}</p>)}
        </>
      )}
    </section>
  );
}

function SourceProvenance({ brief }: { brief: LguCaseBrief }) {
  const filings = [...new Set([...brief.sources, ...(brief.income_sources ?? [])])];
  const population = brief.population_context?.source;
  const procurement = brief.procurement_context?.source;
  const hazard = brief.hazard_context;
  return (
    <div className="brief-source-panel">
      <div className="brief-source-grid">
        <article className="brief-source-filings">
          <header>
            <h3><Files size={18} aria-hidden="true" /> BLGF fiscal filings</h3>
            <p>BLGF LIFT &amp; eSRE · ICARE 2026 Open Data Repository (UP-NCPAG GRIT Labs)</p>
          </header>
          {filings.length ? (
            <ul role="list">
              {filings.map((source) => {
                const separator = source.indexOf(" · ");
                return (
                  <li key={source}>
                    {separator === -1 ? source : <>
                      <strong>{source.slice(0, separator)}</strong>
                      <span>{source.slice(separator + 3)}</span>
                    </>}
                  </li>
                );
              })}
            </ul>
          ) : <p className="brief-source-empty">No BLGF workbook citations are included for this case.</p>}
        </article>
        <div className="brief-source-context">
          <section>
            <Users size={18} aria-hidden="true" />
            <div>
              <h3>PSA population</h3>
              {population ? <>
                <a href={population.url}>{population.label} <ArrowUpRight size={14} aria-hidden="true" /></a>
                <p>Snapshot <time dateTime={population.snapshot}>{population.snapshot}</time></p>
              </> : <p>Population source details are unavailable for this filing.</p>}
            </div>
          </section>
          <section>
            <ReceiptText size={18} aria-hidden="true" />
            <div>
              <h3>PhilGEPS award notices</h3>
              {procurement ? <>
                <a href={procurement.url}>{procurement.label} <ArrowUpRight size={14} aria-hidden="true" /></a>
                <p>Retrieved <time dateTime={procurement.retrieved_date}>{procurement.retrieved_date}</time></p>
              </> : <p>No PhilGEPS source is attached to this filing.</p>}
            </div>
          </section>
          {hazard && (
            <section>
              <Mountain size={18} aria-hidden="true" />
              <div>
                <h3>Hazard context</h3>
                {hazard.status === "unavailable" && <UnavailableTag>Hazard evidence unavailable</UnavailableTag>}
                {hazard.status === "available" && hazard.flood_100yr?.covered && (
                  <p>
                    100-yr Flood: {formatPct(hazard.flood_100yr.high_med_pct, 1)} High+Med
                    {" "}({formatPct(hazard.flood_100yr.high_pct, 1)} High, {formatPct(hazard.flood_100yr.med_pct, 1)} Med, {formatPct(hazard.flood_100yr.low_pct, 1)} Low)
                    {hazard.storm_surge_ssa4?.covered && hazard.storm_surge_ssa4.any_pct != null
                      ? ` · Storm Surge SSA4: ${formatPct(hazard.storm_surge_ssa4.any_pct, 1)}`
                      : ""}
                  </p>
                )}
                {hazard.status === "available" && !hazard.flood_100yr?.covered && hazard.indicator_label && (
                  <p>{hazard.indicator_label} · {hazard.value == null ? "Unavailable" : `${number.format(hazard.value)} ${hazard.unit ?? ""}`}</p>
                )}
                <p>{hazard.note}</p>
                {hazard.source && <a href={hazard.source.url}>{hazard.source.label} <ArrowUpRight size={14} aria-hidden="true" /></a>}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function IdentityNotice({ match, year }: { match: SpellingMatch; year: number }) {
  const transfer = match.kind === "region_transfer";
  return (
    <aside className="brief-split-callout brief-no-print" aria-label="Identity variant">
      <div className="brief-split-head">
        <strong>{transfer ? "Region reclassification detected" : "Potential spelling-split filing detected"}</strong>
        {match.both_below_50 && <ScreeningBadge result={meets} />}
      </div>
      <p>
        FY{year - 1}{transfer && match.earlier_region && ` (${match.earlier_region})`} lists{" "}
        <a href={caseHref(match.earlier_case_id)}>{match.earlier_name}</a> ({formatPct(match.earlier_pct)}) and FY{year}
        {transfer && match.latest_region && ` (${match.latest_region})`} lists{" "}
        <a href={caseHref(match.latest_case_id)}>{match.latest_name}</a> ({formatPct(match.latest_pct)}) in {match.province} ({match.lgu_type}).
        Confirm the LGU identity using the source workbooks.
      </p>
    </aside>
  );
}

function CaseBrief({ id }: { id: string }) {
  const { data: brief, error, refetch } = useQuery({
    queryKey: queryKeys.brief(id),
    queryFn: ({ signal }) => fetchJson<LguCaseBrief>("/api/brief?" + new URLSearchParams({ id }), signal),
  }, queryClient);
  const { localCases, compareIds } = useHearingAgenda();
  const [copyStatus, setCopyStatus] = useState("");
  const [compareStatus, setCompareStatus] = useState("");
  const [evidenceTab, setEvidenceTab] = useState("history");
  const back = <a href={lastAgendaHref()} className="brief-back"><ArrowLeft size={15} aria-hidden="true" /> Back to Priority Explorer</a>;

  useEffect(() => {
    if (!brief) return;
    document.title = `${String(brief.row["LGU NAME"])} · Case Workspace — TATAG-PONDO`;
  }, [brief]);

  if (error) {
    const permanentNotFound = /could not be found|404/i.test(error.message);
    return (
      <section className="case-brief">
        <div className="brief-tools">{back}</div>
        <ErrorState
          message={error.message}
          onRetry={permanentNotFound ? undefined : () => void refetch()}
          extra={
            <>
              <Button asChild variant="outline" size="sm">
                <a href={lastAgendaHref()}>Back to Priority Explorer</a>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.dispatchEvent(new CustomEvent("tatag:open-search"))}
              >
                <Search size={14} aria-hidden="true" /> Search another LGU
              </Button>
            </>
          }
        />
      </section>
    );
  }
  if (!brief) return <section className="case-brief"><LoadingState label="Loading fiscal brief…" /></section>;

  function jumpToEvidence(tabValue: string) {
    setEvidenceTab(tabValue);
    document.getElementById("brief-evidence-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const {
    row, year, triage, spelling_match, population_context, summary_finding, short_question,
    structured_questions, structured_requests, sources,
  } = brief;
  const lguName = String(row["LGU NAME"]);
  const province = String(row.PROVINCE ?? "Province unavailable");
  const region = String(row.REGION ?? "Region unavailable");
  const lguType = String(row["LGU TYPE"] ?? "LGU type unavailable");
  const period = `FY${year - 1}–FY${year}`;
  const flagged = row.Result === meets;
  const earlierPct = numericValue(row["Earlier %"]);
  const latestPct = numericValue(row["Latest %"]);
  const gapPhp = numericValue(row["Program gap (PHP)"]);
  const gapAri = numericValue(row["Gap / ARI (%)"]);
  const allocationPct = brief.data_quality_signals?.ldrrmf_ari_pct;
  const flags = brief.statutory_flags ?? String(row["Statutory flags"] ?? "").split(";").map((flag) => flag.trim()).filter(Boolean);
  const statutoryNotes = (
    <ul className="brief-evidence-notes">
      {brief.notes.map((note) => <li key={note}>{note}</li>)}
      {brief.stf_reversion_note && <li>{brief.stf_reversion_note}</li>}
      <li>Confirm State of Calamity declaration before QRF drawdown (RA 10121 §21; COA Circ. 2012-002).</li>
    </ul>
  );
  const inAgenda = localCases.some((item) => item.caseId === id);
  const inCompare = compareIds.includes(id);
  const project = findLguProjectCrossCheck(row, year);
  const filingRequests = structured_requests ?? (brief.checks.length
    ? brief.checks.map((text, index) => ({ text, id: `r_filing_${index}`, category: "Filing verification" }))
    : [{ id: "r_aip_wfp", category: "Work plan and filings", text: "Approved AIP, annual work and financial plan, and signed LDRRMF filings with supporting ledgers." }]);
  const records = project ? [...filingRequests, ...project.hearingRequests] : filingRequests;

  function toggleAgenda() {
    if (inAgenda) {
      agendaStore.removeLocalCase(id);
      actionToast.show({ message: `Removed ${lguName} from Hearing Agenda` });
      return;
    }
    agendaStore.addLocalCase({
      caseId: id, year, lguName, province, region, lguType,
      result: String(row.Result ?? "Unable to assess"),
      earlierPct, latestPct, programGapPhp: gapPhp, gapAriPct: gapAri,
      gapPerResidentPhp: population_context?.gap_per_resident_php ?? null,
      population: population_context?.population ?? null,
      populationYear: population_context?.reference_year ?? null,
      statutoryFlags: flags, summaryFinding: summary_finding,
      recommendedQuestions: structured_questions ?? [{ id: "q_work_plan", category: "Work plan", text: short_question }],
      recommendedRequests: records,
      sources,
    });
    actionToast.show({
      message: `Added ${lguName} to Hearing Agenda`,
      tone: "ok",
      action: { label: "Undo", onClick: () => agendaStore.removeLocalCase(id) },
    });
  }

  async function copyHearingPrompt() {
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText([
        `${lguName} · Local LDRRMF · ${period}`, summary_finding, short_question,
      ].join("\n"));
      setCopyStatus("Hearing prompt copied.");
      actionToast.show({ message: "Hearing prompt copied to clipboard", tone: "ok" });
    } catch {
      setCopyStatus("Could not copy. Select the hearing question to copy it manually.");
    }
  }

  return (
    <article className="case-brief lgu-case-brief">
      <div className="brief-tools brief-no-print">
        {back}
        {triage && (
          <nav className="brief-triage-nav" aria-label="Flagged LGUs by program gap">
            <span className="brief-queue-count">Rank {triage.position} of {triage.total_flagged} by program gap</span>
            {triage.prev_id
              ? <Button asChild size="sm" variant="outline"><a href={caseHref(triage.prev_id)} aria-label="Previous flagged LGU"><ChevronLeft aria-hidden="true" /> Prev</a></Button>
              : <Button size="sm" variant="outline" disabled><ChevronLeft aria-hidden="true" /> Prev</Button>}
            {triage.next_id
              ? <Button asChild size="sm" variant="outline"><a href={caseHref(triage.next_id)} aria-label="Next flagged LGU">Next <ChevronRight aria-hidden="true" /></a></Button>
              : <Button size="sm" variant="outline" disabled>Next <ChevronRight aria-hidden="true" /></Button>}
          </nav>
        )}
      </div>

      <PageHeader
        title={lguName}
        badge={<ScreeningBadge result={row.Result} flags={row["Statutory flags"]} />}
        subtitle={
          <div className="brief-header-meta">
            <AuthorityTag>Local LDRRMF</AuthorityTag>
            <span>{period + (year === 2025 ? " · FY2025 preliminary" : "")}</span>
            <span>·</span>
            <span>{province} · {region} · {lguType}</span>
            <span>·</span>
            <span>PSGC {population_context?.psgc ?? row.psgc ?? "unavailable"} · {population_context?.income_class ?? row.income_class ?? "Income class unavailable"}</span>
          </div>
        }
        actions={
          <div className="brief-case-actions brief-no-print">
            <Button type="button" size="sm" aria-pressed={inAgenda} onClick={toggleAgenda}>
              {inAgenda ? "In Hearing Agenda ✓" : "Add to Hearing Agenda"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-pressed={inCompare}
              onClick={() => {
                const result = agendaStore.toggleCompare(id);
                setCompareStatus(result.limitReached ? "Compare supports up to four cases." : "");
              }}
            >
              <GitCompareArrows aria-hidden="true" /> {inCompare ? "In Compare ✓" : "Compare"}
            </Button>
            {compareIds.length >= 2 && <a className="btn btn-sm" href={compareHref(compareIds)}>Compare ({compareIds.length})</a>}
            <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden="true" /> Print
            </Button>
            {compareStatus && <span className="brief-status-inline" role="status">{compareStatus}</span>}
          </div>
        }
      />

      <section className={`brief-verdict-bar${flagged ? " is-flagged" : ""}`} aria-label="Key takeaway">
        <p className="brief-verdict-text">{brief.summary_finding}</p>
        <Tooltip
          content="The review rule applies when reported utilization of the 70% program appropriation is below 50% in both years. The program gap is appropriation minus reported expenditure and does not measure cash on hand."
        >
          <button type="button" className="brief-rule-pill">
            <Info size={13} aria-hidden="true" /> 50% rule &amp; gap definition
          </button>
        </Tooltip>
      </section>

      <section className="brief-glance-grid brief-no-print" aria-label="At a glance insights">
        <div className="surface brief-glance-card">
          <span className="brief-glance-label"><Banknote size={14} aria-hidden="true" /> FY{year} Program gap</span>
          <strong className="brief-glance-value">{formatPhp(gapPhp)}</strong>
          <span className="brief-glance-sub">
            {gapAri != null ? `${formatPct(gapAri, 2)} of annual regular income` : "Share of ARI unavailable"}
          </span>
        </div>

        <div className="surface brief-glance-card">
          <span className="brief-glance-label"><TrendingUp size={14} aria-hidden="true" /> 2-year program utilization</span>
          {earlierPct === null && latestPct === null ? (
            <UnavailableTag>Utilization unavailable</UnavailableTag>
          ) : (
            <>
              <strong className="brief-glance-value">
                {formatPct(earlierPct)} → {formatPct(latestPct)}
              </strong>
              {latestPct !== null && <UtilMeter pct={latestPct} showCutoffLabel />}
            </>
          )}
        </div>

        <div className="surface brief-glance-card">
          <span className="brief-glance-label"><Users size={14} aria-hidden="true" /> Per-resident gap</span>
          <strong className="brief-glance-value">
            {population_context?.status === "available"
              ? formatPerResident(population_context.gap_per_resident_php)
              : "Unavailable"}
          </strong>
          <span className="brief-glance-sub">
            {population_context?.status === "available"
              ? `${formatInt(population_context.population)} residents · PSA ${population_context.reference_year ?? 2024}`
              : "No verified PSA population match"}
          </span>
        </div>

        <div className="surface brief-glance-card">
          <span className="brief-glance-label"><ShieldAlert size={14} aria-hidden="true" /> Statutory flags</span>
          <strong className="brief-glance-value">
            {flags.length ? formatCountLabel(flags.length, "flag") : "No auto flags"}
          </strong>
          <span className="brief-glance-sub">
            {flags.length ? flags.join(" · ") : "QRF & COA Circ. 2012-002 check"}
          </span>
        </div>
      </section>

      <nav className="brief-jump-bar brief-no-print" aria-label="Jump to case sections">
        <button
          type="button"
          className="brief-jump-pill"
          onClick={() => document.getElementById("brief-hearing-prompt")?.scrollIntoView({ behavior: "smooth", block: "center" })}
        >
          <MessageSquareQuote size={14} aria-hidden="true" /> Questions
        </button>
        <button type="button" className="brief-jump-pill" onClick={() => jumpToEvidence("sources")}>
          <FileCheck2 size={14} aria-hidden="true" /> Original filings
        </button>
        <button type="button" className="brief-jump-pill" onClick={() => jumpToEvidence("history")}>
          <TrendingUp size={14} aria-hidden="true" /> History
        </button>
        <button type="button" className="brief-jump-pill" onClick={() => jumpToEvidence("procurement")}>
          <ShoppingBag size={14} aria-hidden="true" /> Procurement
        </button>
        <button type="button" className="brief-jump-pill" onClick={() => jumpToEvidence("timeline")}>
          <CalendarDays size={14} aria-hidden="true" /> Calendar &amp; AIP
        </button>
        {project && (
          <button type="button" className="brief-jump-pill" onClick={() => jumpToEvidence("projects")}>
            <ClipboardList size={14} aria-hidden="true" /> Project cross-check
          </button>
        )}
      </nav>

      {spelling_match && <IdentityNotice match={spelling_match} year={year} />}

      {brief.data_quality_signals?.exact_100_expenditure && (
        <aside className="brief-split-callout brief-no-print" aria-label="Expenditure reporting check">
          <strong>Expenditure reporting check</strong>
          <p>Reported 70% program expenditure matches appropriation within ₱0.02 (exact 100.0%). Verify whether full execution reflects actual disbursements or lump-sum trust transfers.</p>
        </aside>
      )}

      {brief.hazard_context && brief.hazard_context.status === "available" && (
        <section className="brief-context-panel brief-no-print" style={{ marginBottom: 16 }} aria-label="Project NOAH hazard exposure">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <h3 style={{ margin: 0, display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Mountain size={16} aria-hidden="true" />
              {brief.hazard_context.flood_100yr?.covered ? "Project NOAH Hazard Exposure" : (brief.hazard_context.indicator_label ?? "Hazard Exposure Context")}
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              {brief.hazard_context.exposure_tier && (
                <span className={
                  brief.hazard_context.exposure_tier.startsWith("Very High") ? "badge badge-danger"
                    : brief.hazard_context.exposure_tier.startsWith("High") ? "badge badge-warn"
                    : brief.hazard_context.exposure_tier.startsWith("Moderate") ? "badge badge-info"
                    : "badge badge-neutral"
                }>
                  {brief.hazard_context.exposure_tier}
                </span>
              )}
              {brief.hazard_context.noah_portal_url && (
                <a className="btn btn-sm" href={brief.hazard_context.noah_portal_url} target="_blank" rel="noreferrer">
                  UP NOAH Studio <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
          {brief.hazard_context.flood_100yr?.covered ? (
            <>
              <div
                className="brief-ari-bar"
                role="img"
                aria-label={`NOAH 100-year flood exposure: ${formatPct(brief.hazard_context.flood_100yr.high_pct, 1)} high, ${formatPct(brief.hazard_context.flood_100yr.med_pct, 1)} medium, ${formatPct(brief.hazard_context.flood_100yr.low_pct, 1)} low`}
              >
                <span style={{ width: `${Math.max(0, Math.min(100, brief.hazard_context.flood_100yr.high_pct ?? 0))}%`, background: "#991b1b" }} />
                <span style={{ width: `${Math.max(0, Math.min(100, brief.hazard_context.flood_100yr.med_pct ?? 0))}%`, background: "#ea580c" }} />
                <span style={{ width: `${Math.max(0, Math.min(100, brief.hazard_context.flood_100yr.low_pct ?? 0))}%`, background: "#f59e0b" }} />
              </div>
              <dl className="brief-population-metrics">
                <div>
                  <dt>100-yr Flood (High + Med)</dt>
                  <dd>{formatPct(brief.hazard_context.flood_100yr.high_med_pct, 2)} ({formatPct(brief.hazard_context.flood_100yr.high_pct, 2)} High)</dd>
                </div>
                <div>
                  <dt>Any Flood Severity (Low–High)</dt>
                  <dd>{formatPct(brief.hazard_context.flood_100yr.any_pct, 2)}{brief.hazard_context.lgu_area_km2 != null ? ` of ${number.format(brief.hazard_context.lgu_area_km2)} km²` : ""}</dd>
                </div>
                <div>
                  <dt>Storm Surge Advisory 4 (&gt;5m)</dt>
                  <dd>
                    {brief.hazard_context.storm_surge_ssa4?.covered
                      ? `${formatPct(brief.hazard_context.storm_surge_ssa4.any_pct, 2)} any severity`
                      : "Inland / not mapped in SSA4"}
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <p style={{ marginTop: 8 }}>
              <strong>{brief.hazard_context.value == null ? "Unavailable" : `${number.format(brief.hazard_context.value)} ${brief.hazard_context.unit ?? ""}`}</strong>
              {" · "}{brief.hazard_context.note}
            </p>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
            <span className="brief-rule" style={{ margin: 0 }}>{brief.hazard_context.note}</span>
            {brief.hazard_context.source && (
              <SourceCitationPill
                label="Source: UP NOAH (ODC-ODbL)"
                content={`${brief.hazard_context.source.label} — Modeled return-period scenario intersected against NAMRIA/PSA LGU polygons; contextual indicator only, not a real-time forecast or statutory certification.`}
              />
            )}
          </div>
        </section>
      )}

      {(() => {
        const parseMoneyM = (val: Cell | undefined) => {
          const n = Number(String(val ?? "").replace(/[^0-9.-]/g, ""));
          return Number.isFinite(n) ? n / 1_000_000 : 0;
        };
        const programRows = brief.figures.filter((r) => String(r["Component"] ?? "").startsWith("70%"));
        const fyLabels = programRows.map((r) => `FY${r["FY"]}`);
        const appropriated = programRows.map((r) => parseMoneyM(r["Appropriated"]));
        const spent = programRows.map((r) => parseMoneyM(r["Reported spent"]));
        const histSeries = brief.history_series;
        const histValues = histSeries.map((p) => p.program_utilization_pct);
        const histPlotted = histValues.map((v) => (v == null ? null : Math.min(v, historyCap)));
        const comp = brief.fiscal_composition;
        const hasAri = comp.status === "available" && comp.transfer_share_pct != null && comp.local_revenue_share_pct != null;

        return (
          <section className="brief-visual-deck brief-no-print" aria-label="Visual fiscal analytics">
            <div className="surface brief-chart-card">
              <div className="brief-chart-head">
                <h2>Program utilization · FY2018–FY2025</h2>
                <span className="brief-chart-meta">50% statutory cutoff</span>
              </div>
              <div className="brief-chart-wrap">
                <LineChart
                  height={230}
                  hideLegend
                  grid={{ horizontal: true }}
                  skipAnimation
                  margin={{ top: 12, right: 20, bottom: 24, left: 44 }}
                  xAxis={[{
                    scaleType: "point",
                    data: histSeries.map(({ fiscal_year, preliminary }) => `FY${String(fiscal_year).slice(-2)}${preliminary ? "*" : ""}`),
                    tickLabelInterval: () => true,
                  }]}
                  yAxis={[{
                    min: 0,
                    max: historyCap,
                    width: 44,
                    tickInterval: [0, 25, 50, 75, 100],
                    valueFormatter: (v: number) => `${v}%`,
                  }]}
                  series={[{
                    data: histPlotted,
                    label: "Program utilization",
                    color: "#18181b",
                    area: false,
                    curve: "linear",
                    connectNulls: false,
                    showMark: true,
                    valueFormatter: (_: number | null, { dataIndex }: { dataIndex: number }) => {
                      const exact = histValues[dataIndex];
                      return exact == null ? "Unavailable" : `${historyPercent.format(exact)}%`;
                    },
                  }]}
                >
                  <ChartsReferenceLine
                    y={50}
                    label="50%"
                    labelAlign="end"
                    lineStyle={{ stroke: "#b45309", strokeDasharray: "4 4" }}
                  />
                </LineChart>
              </div>
            </div>

            <div className="surface brief-chart-card">
              <div className="brief-chart-head">
                <h2>70% Program: Appropriated vs. spent</h2>
                <span className="brief-chart-meta">₱ Millions</span>
              </div>
              {fyLabels.length > 0 ? (
                <div className="brief-chart-wrap">
                  <BarChart
                    height={230}
                    skipAnimation
                    margin={{ top: 12, right: 14, bottom: 28, left: 52 }}
                    xAxis={[{ scaleType: "band", data: fyLabels }]}
                    yAxis={[{
                      width: 54,
                      valueFormatter: (v: number) =>
                        v >= 1000
                          ? `₱${(v / 1000).toFixed(1).replace(/\.0$/, "")}B`
                          : `₱${number.format(v)}M`,
                    }]}
                    series={[
                      { data: appropriated, label: "Appropriated", color: "#d4d4d8" },
                      { data: spent, label: "Reported spent", color: "#18181b" },
                    ]}
                  />
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 13 }}>No program rows available.</p>
              )}
            </div>

            <div className="surface brief-chart-card">
              <div className="brief-chart-head">
                <h2>ARI fiscal mix (FY{comp.fiscal_year})</h2>
                <span className="brief-chart-meta">{comp.ari_php != null ? formatPhp(comp.ari_php) : "Unavailable"}</span>
              </div>
              {hasAri ? (
                <div className="brief-donut-row">
                  <PieChart
                    width={150}
                    height={150}
                    hideLegend
                    skipAnimation
                    margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
                    series={[{
                      data: [
                        { id: "local", label: "Locally Sourced", value: comp.local_revenue_share_pct ?? 0, color: "#18181b" },
                        { id: "nta", label: comp.transfer_label, value: comp.transfer_share_pct ?? 0, color: "#d4d4d8" },
                      ],
                      innerRadius: 38,
                      outerRadius: 68,
                      paddingAngle: 2,
                      cornerRadius: 3,
                    }]}
                  />
                  <ul className="brief-donut-legend">
                    <li>
                      <i style={{ background: "#18181b" }} />
                      <div>
                        <span>Locally sourced</span>
                        <strong>{comp.local_revenue_share_pct?.toFixed(1)}% · {formatPhp(comp.local_revenue_php)}</strong>
                      </div>
                    </li>
                    <li>
                      <i style={{ background: "#d4d4d8" }} />
                      <div>
                        <span>{comp.transfer_label}</span>
                        <strong>{comp.transfer_share_pct?.toFixed(1)}% · {formatPhp(comp.transfer_php)}</strong>
                      </div>
                    </li>
                  </ul>
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 13 }}>ARI composition unavailable.</p>
              )}
            </div>

            <div id="brief-hearing-prompt" className="surface brief-chart-card">
              <div className="brief-chart-head">
                <h2>Hearing prompt &amp; checks</h2>
                {flags.length > 0 && <span className="badge badge-warn">{formatCountLabel(flags.length, "flag")}</span>}
              </div>
              <p className="brief-prompt-lead">{brief.short_question}</p>
              <div className="brief-copy-action">
                <Button type="button" size="sm" variant="outline" onClick={copyHearingPrompt}>
                  <Copy aria-hidden="true" /> Copy prompt
                </Button>
                <a className="btn btn-sm" href={hearingAgendaHref()}>Hearing Agenda →</a>
                {copyStatus && <span role="status">{copyStatus}</span>}
              </div>
              <details className="brief-exact-question">
                <summary>Statutory reconciliation notes &amp; full question</summary>
                {statutoryNotes}
                <p style={{ marginTop: 8 }}>{brief.question}</p>
              </details>
            </div>
          </section>
        );
      })()}
      <p className="brief-print-question"><strong>Hearing question.</strong> {brief.question}</p>

      <section className="brief-case-section">
        <details className="brief-figures-collapse brief-no-print">
          <summary>
            <span id="brief-fiscal-figures" className="brief-figures-title" tabIndex={-1}>
              Detailed Fiscal Figures, Population &amp; ARI Tables
            </span>
          </summary>
          <div style={{ marginTop: 14 }}>
            <DataTable
              rows={brief.figures}
              columns={fiscalColumns}
              label="Reported fiscal figures"
              highlightProgram
              allocationShare={allocationPct == null ? undefined : { year, pct: allocationPct }}
            />
            <div className="brief-context-grid brief-no-print">
              <PopulationPanel population={population_context} year={year} />
              <FiscalCompositionPanel composition={brief.fiscal_composition} />
            </div>
          </div>
        </details>
        <div className="brief-print-only">
          <DataTable rows={brief.figures} columns={fiscalColumns} label="Reported fiscal figures" highlightProgram />
          {statutoryNotes}
          <div className="brief-sources">
            {brief.sources.map((source) => <p key={source}>{source}</p>)}
          </div>
        </div>
      </section>

      <section id="brief-evidence-section" className="brief-case-section brief-no-print">
        <h2>Case Evidence &amp; Sources</h2>
        <Tabs.Root value={evidenceTab} onValueChange={setEvidenceTab} className="brief-evidence-tabs">
          <Tabs.List aria-label="Case evidence and sources" className="brief-tab-list">
            <Tooltip content="Compare the LGU’s reported disaster fund budgets and spending across fiscal years.">
              <Tabs.Trigger value="history">Multi-Year History</Tabs.Trigger>
            </Tooltip>
            <Tooltip content="Review available PhilGEPS awards and how closely they match this LGU.">
              <Tabs.Trigger value="procurement">Procurement Context</Tabs.Trigger>
            </Tooltip>
            <Tooltip content="See budget milestones and any matched Annual Investment Program (AIP) activities.">
              <Tabs.Trigger value="timeline">Budget Calendar &amp; AIP</Tabs.Trigger>
            </Tooltip>
            <Tooltip content="Follow a matched local project from its budget to its documented progress and payment records.">
              <Tabs.Trigger value="projects">Project cross-check</Tabs.Trigger>
            </Tooltip>
            <Tooltip content="Trace the figures in this brief to their original BLGF, PSA, PhilGEPS, and NOAH records.">
              <Tabs.Trigger value="sources">Original filings</Tabs.Trigger>
            </Tooltip>
          </Tabs.List>
          <Tabs.Content value="history"><FilingHistory series={brief.history_series} rows={brief.history} id={id} /></Tabs.Content>
          <Tabs.Content value="procurement"><ProcurementPanel context={brief.procurement_context} /></Tabs.Content>
          <Tabs.Content value="timeline"><BriefTimeline row={row} year={year} figures={brief.figures} /></Tabs.Content>
          <Tabs.Content value="projects">
            <BriefProjectCrossCheck
              project={project}
              filing={brief.figures.find((figure) => figure.FY === year && figure.Component === "70% LDRRMF")}
              citation={sources.find((source) => source.startsWith(`FY${year} LDRRMF ·`))}
            />
          </Tabs.Content>
          <Tabs.Content value="sources"><SourceProvenance brief={brief} /></Tabs.Content>
        </Tabs.Root>
      </section>

      <section className="brief-case-section brief-no-print">
        <h2>Recommended records requested</h2>
        {filingRequests.length > 0 && (
          <ul className="brief-evidence-notes">{filingRequests.map(({ id: recordId, text }) => <li key={recordId}>{text}</li>)}</ul>
        )}
        <p style={{ marginTop: 12 }}><a href={hearingAgendaHref()}>Customize in Hearing Agenda →</a></p>
      </section>
    </article>
  );
}

export default function Brief({ id }: { id: string }) {
  return <CaseBrief key={id} id={id} />;
}
