import { useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { useQuery } from "@tanstack/react-query";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, GitCompareArrows, Printer } from "lucide-react";
import { Button } from "./components/ui/button";
import { BriefTimeline } from "./BriefTimeline";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { PageHeader } from "./components/ui/PageHeader";
import { AuthorityTag, ScreeningBadge, UnavailableTag } from "./components/ui/StatusBadge";
import { UtilMeter } from "./components/ui/UtilMeter";
import { agendaStore, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatInt, formatPerResident, formatPct, formatPhp } from "./lib/format";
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
}: {
  rows: Row[];
  columns: string[];
  label: string;
  highlightProgram?: boolean;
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
        <div className="brief-sources">
          <p>{source.dataset} · FY{source.fiscal_year} · {source.file} · sheet {source.sheet}</p>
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
                  color: "#164e63",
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
        <figcaption className="brief-rule">
          * FY2025 preliminary. {excluded.length
            ? `Breaks indicate excluded years: ${excluded.map(({ fiscal_year, reason }) => `FY${fiscal_year} (${reason ?? "utilization unavailable"})`).join(", ")}.`
            : "All eight years have usable program utilization figures."}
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
          <p className="brief-rule">Not a household entitlement, benefit, or loss estimate.</p>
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
                  <li key={name}>{name} · {formatInt(count)} awards · {formatPhp(total_php)}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {available && (
        <>
          <p className="brief-rule">Award ≠ payment, expenditure or delivery. Verify each through its respective records. The pilot provides no reconciliation ratio to BLGF filings.</p>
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
  const population = brief.population_context?.source;
  const procurement = brief.procurement_context?.source;
  const hazard = brief.hazard_context;
  return (
    <section className="brief-source-panel">
      <h2>Source Provenance &amp; Raw Citations</h2>
      <h3>BLGF LIFT &amp; eSRE</h3>
      <ul className="brief-evidence-notes">
        {[...new Set([...brief.sources, ...(brief.income_sources ?? [])])].map((source) => <li key={source}>{source}</li>)}
      </ul>
      <p>ICARE 2026 Policy Hackathon Open Data Repository (UP-NCPAG GRIT Labs) / BLGF LIFT &amp; eSRE.</p>
      <h3>PSA population</h3>
      <p>{population ? <><a href={population.url}>{population.label}</a> · {population.snapshot}</> : "PSA population attribution unavailable for this filing."}</p>
      <h3>PhilGEPS award notices</h3>
      <p>{procurement ? <><a href={procurement.url}>{procurement.label}</a> · Retrieved {procurement.retrieved_date}</> : "No PhilGEPS source is attached to this filing."}</p>
      {hazard && <>
        <h3>Hazard context</h3>
        {hazard.status === "available" && hazard.indicator_label && (
          <p>{hazard.indicator_label} · {hazard.value == null ? "Unavailable" : `${number.format(hazard.value)} ${hazard.unit ?? ""}`}</p>
        )}
        <p>{hazard.status === "unavailable" && <UnavailableTag>Hazard evidence unavailable</UnavailableTag>} {hazard.note}</p>
        {hazard.source && <p><a href={hazard.source.url}>{hazard.source.label}</a></p>}
      </>}
    </section>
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
  const back = <a href={lastAgendaHref()} className="brief-back"><ArrowLeft size={15} aria-hidden="true" /> Back to Priority Explorer</a>;

  if (error) return <section className="case-brief"><div className="brief-tools">{back}</div><ErrorState message={error.message} onRetry={() => void refetch()} /></section>;
  if (!brief) return <section className="case-brief"><LoadingState label="Loading fiscal brief…" /></section>;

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
  const flags = brief.statutory_flags ?? String(row["Statutory flags"] ?? "").split(";").map((flag) => flag.trim()).filter(Boolean);
  const inAgenda = localCases.some((item) => item.caseId === id);
  const inCompare = compareIds.includes(id);
  const records = structured_requests ?? (brief.checks.length
    ? brief.checks.map((text, index) => ({ text, id: `r_filing_${index}`, category: "Filing verification" }))
    : [{ id: "r_aip_wfp", category: "Work plan and filings", text: "Approved AIP, annual work and financial plan, and signed LDRRMF filings with supporting ledgers." }]);

  function toggleAgenda() {
    if (inAgenda) {
      agendaStore.removeLocalCase(id);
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
  }

  async function copyHearingPrompt() {
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText([
        `${lguName} · Local LDRRMF · ${period}`, summary_finding, short_question,
      ].join("\n"));
      setCopyStatus("Hearing prompt copied.");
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
        authority={<AuthorityTag>Local LDRRMF</AuthorityTag>}
        period={period + (year === 2025 ? " · FY2025 preliminary" : "")}
        subtitle={`${province} · ${region} · ${lguType} · PSGC ${population_context?.psgc ?? row.psgc ?? "unavailable"} · ${population_context?.income_class ?? row.income_class ?? "Income class unavailable"}`}
        badge={<ScreeningBadge result={row.Result} flags={row["Statutory flags"]} />}
      />

      <div className="brief-case-actions brief-no-print">
        <Button type="button" aria-pressed={inAgenda} onClick={toggleAgenda}>{inAgenda ? "In Hearing Agenda ✓" : "Add to Hearing Agenda"}</Button>
        <Button type="button" variant="outline" aria-pressed={inCompare} onClick={() => {
          const result = agendaStore.toggleCompare(id);
          setCompareStatus(result.limitReached ? "Compare supports up to four cases." : "");
        }}><GitCompareArrows aria-hidden="true" /> {inCompare ? "In Compare ✓" : "Compare"}</Button>
        {compareIds.length >= 2 && <a href={compareHref(compareIds)}>Open comparison ({compareIds.length})</a>}
        <Button type="button" variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" /> Print 1-Page Brief</Button>
        <span role="status">{compareStatus}</span>
      </div>

      <section className={`brief-case-section brief-question${flagged ? " is-flagged" : ""}`}>
        <h2>Screening Result &amp; Utilization</h2>
        <p className="brief-question-text">{brief.summary_finding}</p>
        <div className="brief-kpi-strip brief-no-print">
          {[{ fy: year - 1, pct: earlierPct, label: "Earlier" }, { fy: year, pct: latestPct, label: "Latest" }].map(({ fy, pct, label }) => (
            <div key={fy} className="brief-kpi">
              <span>{label} · FY{fy} program utilization</span>
              {pct === null ? <UnavailableTag>Utilization unavailable</UnavailableTag> : <>
                <strong>{formatPct(pct)}</strong>
                <UtilMeter pct={pct} showCutoffLabel />
              </>}
            </div>
          ))}
          <div className="brief-kpi"><span>FY{year} reported program gap</span><strong>{formatPhp(gapPhp)}</strong></div>
          <div className="brief-kpi"><span>Gap / regular income</span><strong>{formatPct(gapAri, 2)}</strong></div>
        </div>
        <p className="brief-rule">The review rule applies when reported utilization of the 70% program appropriation is below 50% in both years. The program gap is appropriation minus reported expenditure. It does not measure cash on hand.</p>
        {spelling_match && <IdentityNotice match={spelling_match} year={year} />}
        <h3>Statutory flags &amp; reconciliation</h3>
        {!!flags.length && <ul className="brief-flag-list brief-no-print">
          {flags.map((flag) => <li key={flag} className="badge badge-warn">{flag}</li>)}
        </ul>}
        <ul className="brief-evidence-notes">
          {brief.notes.map((note) => <li key={note}>{note}</li>)}
          {brief.stf_reversion_note && <li>{brief.stf_reversion_note}</li>}
          <li>Confirm the State of Calamity declaration before assessing a QRF drawdown (RA 10121 §21 and JMC No. 2013-1). Check unused MOOE, QRF and continuing capital outlay under COA Circular No. 2012-002.</li>
        </ul>
        <p className="brief-print-question"><strong>Hearing question.</strong> {brief.question}</p>
      </section>

      <section className="brief-case-section">
        <h2 id="brief-fiscal-figures" tabIndex={-1}>Financial Evidence, Population &amp; ARI Fiscal Context</h2>
        <DataTable rows={brief.figures} columns={fiscalColumns} label="Reported fiscal figures" highlightProgram />
        <div className="brief-print-only brief-sources">
          {brief.sources.map((source) => <p key={source}>{source}</p>)}
        </div>
        <div className="brief-context-grid brief-no-print">
          <PopulationPanel population={population_context} year={year} />
          <FiscalCompositionPanel composition={brief.fiscal_composition} />
        </div>
      </section>

      <section className="brief-case-section brief-no-print">
        <h2>Deeper Contextual Evidence</h2>
        <Tabs.Root defaultValue="history" className="brief-evidence-tabs">
          <Tabs.List aria-label="Contextual evidence" className="brief-tab-list">
            <Tabs.Trigger value="history">Multi-Year History</Tabs.Trigger>
            <Tabs.Trigger value="procurement">Procurement Context</Tabs.Trigger>
            <Tabs.Trigger value="timeline">Budget Calendar &amp; AIP</Tabs.Trigger>
            <Tabs.Trigger value="sources">Source Provenance</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="history"><FilingHistory series={brief.history_series} rows={brief.history} id={id} /></Tabs.Content>
          <Tabs.Content value="procurement"><ProcurementPanel context={brief.procurement_context} /></Tabs.Content>
          <Tabs.Content value="timeline"><BriefTimeline row={row} year={year} figures={brief.figures} /></Tabs.Content>
          <Tabs.Content value="sources"><SourceProvenance brief={brief} /></Tabs.Content>
        </Tabs.Root>
      </section>

      <section className="brief-case-section brief-no-print">
        <h2>Documentary Review Prompts</h2>
        <h3>Hearing question</h3>
        <p>{brief.short_question}</p>
        <div className="brief-copy-action">
          <Button type="button" size="sm" variant="outline" onClick={copyHearingPrompt}><Copy aria-hidden="true" /> Copy hearing prompt</Button>
          <span role="status">{copyStatus}</span>
        </div>
        <details className="brief-exact-question">
          <summary>Full hearing question with exact figures</summary>
          <p>{brief.question}</p>
        </details>
        <h3>Recommended records requested</h3>
        {records.length > 0 && (
          <ul className="brief-evidence-notes">{records.map(({ id: recordId, text }) => <li key={recordId}>{text}</li>)}</ul>
        )}
        <p><a href={hearingAgendaHref()}>Customize in Hearing Agenda →</a></p>
      </section>
    </article>
  );
}

export default function Brief({ id }: { id: string }) {
  return <CaseBrief key={id} id={id} />;
}
