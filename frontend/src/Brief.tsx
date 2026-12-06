import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitCompareArrows,
  Printer,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { BriefTimeline } from "./BriefTimeline";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { PageHeader } from "./components/ui/PageHeader";
import { AuthorityTag, ScreeningBadge, UnavailableTag } from "./components/ui/StatusBadge";
import { UtilMeter } from "./components/ui/UtilMeter";
import { lastAgendaHref } from "./lib/router";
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
type HistoryYear = {
  fiscal_year: number;
  program_utilization_pct: number | null;
  reason: string | null;
  above_100_pct: boolean;
  preliminary: boolean;
};
type FiscalComposition = {
  fiscal_year: number;
  status: "available" | "missing" | "invalid_denominator" | "ambiguous";
  reason: string | null;
  match_method: "exact" | "lgu_key" | null;
  ari_php: number | null;
  transfer_label: string;
  transfer_php: number | null;
  local_revenue_php: number | null;
  transfer_share_pct: number | null;
  local_revenue_share_pct: number | null;
  preliminary: boolean;
  source: { dataset: string; file: string; sheet: string; fiscal_year: number } | null;
};
type FiscalBrief = {
  row: Row;
  year: number;
  spelling_match?: SpellingMatch | null;
  stf_reversion_note?: string;
  figures: Row[];
  sources: string[];
  notes: string[];
  question: string;
  summary_finding: string;
  short_question: string;
  checks: string[];
  fiscal_composition: FiscalComposition;
  history_series: HistoryYear[];
  history: Row[];
  triage: TriageMeta | null;
};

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
const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 2,
});
const compactPesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 1,
});

function parsePeso(val: Cell): number | null {
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  if (typeof val !== "string") return null;
  const cleaned = val.replace(/[₱,\s]/g, "");
  if (!cleaned || cleaned === "N/A") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

async function readBrief(
  id: string,
  signal?: AbortSignal,
): Promise<FiscalBrief> {
  const response = await fetch("/api/brief?" + new URLSearchParams({ id }), {
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? "This filing could not be found."
        : "The fiscal brief could not be loaded.",
    );
  return response.json();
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

function FiscalContext({ composition }: { composition: FiscalComposition }) {
  const {
    status, reason, fiscal_year, preliminary, source, match_method, ari_php,
    transfer_label, transfer_php, transfer_share_pct, local_revenue_php,
    local_revenue_share_pct,
  } = composition;
  const measures = [
    { label: transfer_label, amount: transfer_php, share: transfer_share_pct },
    { label: "Locally-sourced revenue", amount: local_revenue_php, share: local_revenue_share_pct },
  ];

  return (
    <section className="brief-evidence-section">
      <h2>Fiscal context (same-year ARI composition)</h2>
      <p className="brief-rule">
        FY{fiscal_year} BLGF annual regular income{preliminary ? " · Preliminary" : ""}
        {match_method && ` · ${match_method === "exact" ? "Exact LGU match" : "Normalized LGU key match"}`}
      </p>
      {status === "available" ? (
        <>
          {reason && <p>{reason}</p>}
          <p><strong>Total ARI</strong> {ari_php == null ? "Unavailable" : pesos.format(ari_php)}</p>
          <dl className="brief-ari-composition">
            {measures.map(({ label, amount, share }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {share == null ? <UnavailableTag /> : <strong>{share.toFixed(2)}%</strong>}
                  {amount != null && <span>{pesos.format(amount)}</span>}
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

function FilingHistory({ series, rows, id }: { series: HistoryYear[]; rows: Row[]; id: string }) {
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
    <section className="surface brief-income-card brief-no-print">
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
                  color: "#1d4ed8",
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
        <summary>LGU filing history</summary>
        {rows.length > 0 && (
          <DataTable rows={rows} columns={Object.keys(rows[0])} label="LGU filing history" />
        )}
        <a download href={"/api/history.csv?" + new URLSearchParams({ id })}>Export LGU history</a>
      </details>
    </section>
  );
}

function CaseBrief({ id }: { id: string }) {
  const [brief, setBrief] = useState<FiscalBrief | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    readBrief(id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setBrief(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [id, attempt]);

  const previous = document.referrer ? new URL(document.referrer) : null;
  const fromAgenda =
    previous?.origin === location.origin &&
    (previous.pathname === "/agenda" ||
      (previous.pathname === "/" && previous.search !== ""));
  const backHref = fromAgenda ? previous.href : lastAgendaHref();
  const back = (
    <a href={backHref} className="brief-back">
      <ArrowLeft size={15} aria-hidden="true" /> Back to LGU screening
    </a>
  );

  if (error) {
    return (
      <section className="case-brief">
        <div className="brief-tools brief-no-print">{back}</div>
        <ErrorState message={error} onRetry={() => setAttempt((n) => n + 1)} />
      </section>
    );
  }

  if (!brief) {
    return (
      <section className="case-brief">
        <LoadingState label="Loading fiscal brief…" />
      </section>
    );
  }

  const { row, year, triage, spelling_match } = brief;
  const flagged = row.Result === meets;
  const earlierPct =
    row["Earlier %"] == null ? null : Number(row["Earlier %"]);
  const latestPct = row["Latest %"] == null ? null : Number(row["Latest %"]);
  const gapPhp =
    row["Program gap (PHP)"] == null ? null : Number(row["Program gap (PHP)"]);
  const gapAri =
    row["Gap / ARI (%)"] == null ? null : Number(row["Gap / ARI (%)"]);

  const chartComponents = brief.figures.filter(
    (fig) => String(fig.Component ?? "") !== "TOTAL",
  );
  const hasComponentAmounts = chartComponents.some(
    (fig) =>
      parsePeso(fig.Appropriated) !== null ||
      parsePeso(fig["Reported spent"]) !== null,
  );
  async function copyHearingPrompt() {
    if (!brief) return;
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText([
        `${brief.row["LGU NAME"]} · Local LDRRMF · FY${brief.year - 1}–FY${brief.year}`,
        brief.summary_finding,
        brief.short_question,
      ].join("\n"));
      setCopyStatus("Hearing prompt copied.");
    } catch {
      setCopyStatus("Could not copy. Select the hearing question to copy it manually.");
    }
  }

  return (
    <article className="case-brief">
      <div className="brief-tools brief-no-print">
        {back}
        <div className="brief-tools-right">
          <Button
            asChild
            variant="secondary"
            size="sm"
            className="brief-timeline-jump"
          >
            <a href="#brief-timeline-title" onClick={() => document.getElementById("brief-timeline-title")?.focus()}>
              <CalendarDays aria-hidden="true" />
              Budget timeline
            </a>
          </Button>
          {flagged && triage && (
            <div className="brief-triage-nav" aria-label="Flagged LGUs by program gap">
              <span className="brief-queue-count">
                Rank {triage.position} of {triage.total_flagged} by program gap
              </span>
              {triage.prev_id ? (
                <a
                  className="btn btn-sm"
                  aria-label="Previous flagged LGU"
                  href={"/brief?id=" + encodeURIComponent(triage.prev_id)}
                >
                  <ChevronLeft size={14} aria-hidden="true" /> Prev
                </a>
              ) : (
                <button type="button" className="btn btn-sm" disabled>
                  <ChevronLeft size={14} aria-hidden="true" /> Prev
                </button>
              )}
              {triage.next_id ? (
                <a
                  className="btn btn-sm"
                  aria-label="Next flagged LGU"
                  href={"/brief?id=" + encodeURIComponent(triage.next_id)}
                >
                  Next <ChevronRight size={14} aria-hidden="true" />
                </a>
              ) : (
                <button type="button" className="btn btn-sm" disabled>
                  Next <ChevronRight size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => window.print()}
          >
            <Printer aria-hidden="true" /> Print brief
          </Button>
        </div>
      </div>

      <PageHeader
        title={String(row["LGU NAME"])}
        authority={<AuthorityTag>Local LDRRMF · LDRRMC pre-budget hearing brief</AuthorityTag>}
        period={`FY${year - 1}–FY${year}${year === 2025 ? " · FY2025 preliminary" : ""}`}
        subtitle={`${row["LGU TYPE"]} · ${row.PROVINCE} · ${row.REGION}`}
        badge={<ScreeningBadge result={row.Result} flags={row["Statutory flags"]} />}
      />

      <div className="brief-dossier">
        <section className={flagged ? "brief-question is-flagged" : "brief-question"}>
          <h2>Screening finding and hearing question</h2>
          <p className="brief-question-text">{brief.summary_finding}</p>
          <p className="brief-no-print">{brief.short_question}</p>
          <p className="brief-print-question"><strong>Hearing question.</strong> {brief.question}</p>
          <div className="brief-copy-action brief-no-print">
            <Button type="button" size="sm" variant="outline" onClick={copyHearingPrompt}>
              <Copy aria-hidden="true" /> Copy hearing prompt
            </Button>
            <span role="status">{copyStatus}</span>
          </div>
        </section>

        {spelling_match && (
          <section
            className="brief-split-callout brief-no-print"
            aria-label="Identity variant"
          >
            <div className="brief-split-head">
              <strong>
                <GitCompareArrows size={15} aria-hidden="true" />{" "}
                {spelling_match.kind === "region_transfer"
                  ? "Region reclassification detected"
                  : "Potential spelling-split filing detected"}
              </strong>
              {spelling_match.both_below_50 && (
                <ScreeningBadge result={meets} />
              )}
            </div>
            <p>
              FY{year - 1}
              {spelling_match.kind === "region_transfer" &&
              spelling_match.earlier_region
                ? ` (${spelling_match.earlier_region})`
                : ""}{" "}
              lists{" "}
              <a
                href={
                  "/brief?id=" +
                  encodeURIComponent(spelling_match.earlier_case_id)
                }
              >
                {spelling_match.earlier_name}
              </a>{" "}
              (
              {spelling_match.earlier_pct == null
                ? "N/A"
                : `${spelling_match.earlier_pct.toFixed(1)}% spent`}
              ) and FY{year}
              {spelling_match.kind === "region_transfer" &&
              spelling_match.latest_region
                ? ` (${spelling_match.latest_region})`
                : ""}{" "}
              lists{" "}
              <a
                href={
                  "/brief?id=" +
                  encodeURIComponent(spelling_match.latest_case_id)
                }
              >
                {spelling_match.latest_name}
              </a>{" "}
              (
              {spelling_match.latest_pct == null
                ? "N/A"
                : `${spelling_match.latest_pct.toFixed(1)}% spent`}
              ) in {spelling_match.province} ({spelling_match.lgu_type}). Confirm the LGU identity using the source workbooks.
            </p>
          </section>
        )}

        <div className="brief-kpi-strip brief-no-print">
          {[{ fy: year - 1, pct: earlierPct }, { fy: year, pct: latestPct }].map(({ fy, pct }) => (
            <div key={fy} className="brief-kpi">
              <span>FY{fy} program utilization</span>
              {pct === null ? (
                <UnavailableTag>Utilization unavailable</UnavailableTag>
              ) : (
                <>
                  <strong>{historyPercent.format(pct)}%</strong>
                  <UtilMeter pct={pct} showCutoffLabel />
                </>
              )}
            </div>
          ))}
          <div className="brief-kpi">
            <span>FY{year} program gap</span>
            <strong>{gapPhp === null ? "N/A" : pesos.format(gapPhp)}</strong>
          </div>
          <div className="brief-kpi">
            <span>Gap / regular income</span>
            <strong>{gapAri === null ? "N/A" : `${gapAri.toFixed(2)}%`}</strong>
          </div>
        </div>

        <section className="brief-figures-body">
          <div className="brief-figures-head">
            <h2 id="brief-fiscal-figures" tabIndex={-1}>Reported fiscal figures</h2>
            <p className="brief-rule">
              The review rule applies when less than 50% of the 70% program
              appropriation is spent in each year.
            </p>
          </div>
          {hasComponentAmounts && chartComponents.length > 0 && (
            <div className="brief-chart-block brief-chart-scroll brief-no-print" role="region" aria-label="Appropriation and spending chart" tabIndex={0}>
              <div className="brief-component-plot">
                <BarChart
                  height={195}
                  borderRadius={4}
                  grid={{ horizontal: true }}
                  skipAnimation
                  xAxis={[
                    {
                      scaleType: "band",
                      tickLabelInterval: () => true,
                      data: chartComponents.map(
                        (c) => `FY${c.FY} ${String(c.Component).startsWith("70%") ? "70%" : "QRF"}`,
                      ),
                    },
                  ]}
                  yAxis={[
                    {
                      valueFormatter: (v: number | null) =>
                        v == null ? "" : compactPesos.format(v),
                      width: 68,
                    },
                  ]}
                  series={[
                    {
                      data: chartComponents.map(
                        (c) => parsePeso(c.Appropriated),
                      ),
                      label: "Appropriated",
                      color: "#94a3b8",
                      valueFormatter: (v) =>
                        v == null ? "N/A" : pesos.format(v),
                    },
                    {
                      data: chartComponents.map(
                        (c) => parsePeso(c["Reported spent"]),
                      ),
                      label: "Reported spent",
                      color: "#1d4ed8",
                      valueFormatter: (v) =>
                        v == null ? "N/A" : pesos.format(v),
                    },
                  ]}
                />
              </div>
            </div>
          )}
          <DataTable
            rows={brief.figures}
            columns={fiscalColumns}
            label="Reported fiscal figures"
            highlightProgram
          />
          <div className="brief-provenance">
            <div className="brief-sources">
              {brief.sources.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
              <p>
                Source repository · ICARE 2026 Policy Hackathon Open Data
                Repository (UP-NCPAG GRIT Labs) / BLGF LIFT &amp; eSRE.
              </p>
            </div>
            <details className="brief-exact-question brief-no-print">
              <summary>Full hearing question with exact figures</summary>
              <p>{brief.question}</p>
            </details>
          </div>
        </section>

        <section className="brief-evidence-section">
          <h2>Statutory and reconciliation notes</h2>
          <ul className="brief-evidence-notes">
            {brief.notes.map((note) => <li key={note}>{note}</li>)}
            {brief.stf_reversion_note && <li>{brief.stf_reversion_note}</li>}
            <li>Confirm the State of Calamity declaration before assessing a QRF drawdown (RA 10121 §21 and JMC No. 2013-1). Check the treatment of unused MOOE, QRF and continuing capital outlay under COA Circular No. 2012-002.</li>
          </ul>
        </section>

        <FiscalContext composition={brief.fiscal_composition} />

        {brief.checks.length > 0 && (
          <section className="brief-evidence-section">
            <h2>Unresolved documentary requests</h2>
            <ul className="brief-evidence-notes">
              {brief.checks.map((check) => <li key={check}>{check}</li>)}
            </ul>
          </section>
        )}
      </div>

      <BriefTimeline row={row} year={year} figures={brief.figures} />
      <FilingHistory series={brief.history_series} rows={brief.history} id={id} />
    </article>
  );
}

export default function Brief({ id }: { id: string }) {
  return <CaseBrief key={id} id={id} />;
}
