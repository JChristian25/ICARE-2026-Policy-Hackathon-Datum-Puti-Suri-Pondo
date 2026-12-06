import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { Gauge, gaugeClasses } from "@mui/x-charts/Gauge";
import { LineChart } from "@mui/x-charts/LineChart";
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  GitCompareArrows,
  Printer,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { BriefTimeline } from "./BriefTimeline";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { ScreeningBadge } from "./components/ui/StatusBadge";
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
type FiscalBrief = {
  row: Row;
  year: number;
  is_sharp_decline?: boolean;
  spelling_match?: SpellingMatch | null;
  statutory_flags?: string[];
  stf_reversion_note?: string;
  figures: Row[];
  sources: string[];
  income_sources: string[];
  notes: string[];
  question: string;
  records: string;
  context: string;
  prior_context: string;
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

function CaseBrief({ id }: { id: string }) {
  const [brief, setBrief] = useState<FiscalBrief | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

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

  const { row, year, triage, is_sharp_decline, spelling_match } = brief;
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
  const historyPoints = brief.history
    .filter((h) => h["Program utilization (%)"] != null)
    .map((h) => ({
      fy: `FY${h.FY}`,
      util: Number(h["Program utilization (%)"]),
    }));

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
            <a href="#brief-timeline-title">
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

      <header className="brief-title">
        <h1>{row["LGU NAME"]}</h1>
        <p className="brief-subtitle">
          {row["LGU TYPE"]} · {row.PROVINCE} · {row.REGION}
        </p>
        <div className="brief-period-row">
          <strong>
            FY{year - 1}–FY{year}
          </strong>
          <span>·</span>
          <ScreeningBadge result={row.Result} flags={row["Statutory flags"]} />
          {year === 2025 && (
            <span className="badge badge-info">FY2025 Preliminary</span>
          )}
          {brief.statutory_flags?.map((flag) => (
            <span key={flag} className="badge badge-neutral brief-no-print">
              {flag}
            </span>
          ))}
        </div>
      </header>

      <div className="brief-dossier">
        <section
          className={
            flagged ? "brief-question is-flagged" : "brief-question"
          }
        >
          <h2>
            {flagged
              ? "Hearing question"
              : is_sharp_decline
                ? "Program utilization fell below 50%"
                : "Screening finding"}
          </h2>
          <p className="brief-question-text">{brief.question}</p>
          {brief.records && (
            <p className="brief-records">
              <strong>Recommended checks.</strong> {brief.records}
            </p>
          )}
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
          <div className="brief-kpi brief-kpi-gauge">
            <span>FY{year - 1} program spent</span>
            <Gauge
              width={116}
              height={68}
              startAngle={-105}
              endAngle={105}
              valueMin={0}
              valueMax={100}
              value={
                earlierPct == null ? null : Math.min(100, Math.max(0, earlierPct))
              }
              cornerRadius="50%"
              text={earlierPct === null ? "N/A" : `${earlierPct.toFixed(1)}%`}
              sx={{
                [`& .${gaugeClasses.valueArc}`]: {
                  fill:
                    earlierPct != null && earlierPct < 50
                      ? "#d97706"
                      : "#059669",
                },
                [`& .${gaugeClasses.referenceArc}`]: {
                  fill: "#e5e7eb",
                },
                [`& .${gaugeClasses.valueText}`]: {
                  fontSize: 15,
                  fontWeight: 700,
                  fill: "#111827",
                },
              }}
            />
          </div>
          <div className="brief-kpi brief-kpi-gauge">
            <span>FY{year} program spent</span>
            <Gauge
              width={116}
              height={68}
              startAngle={-105}
              endAngle={105}
              valueMin={0}
              valueMax={100}
              value={
                latestPct == null ? null : Math.min(100, Math.max(0, latestPct))
              }
              cornerRadius="50%"
              text={latestPct === null ? "N/A" : `${latestPct.toFixed(1)}%`}
              sx={{
                [`& .${gaugeClasses.valueArc}`]: {
                  fill:
                    latestPct != null && latestPct < 50
                      ? "#d97706"
                      : "#059669",
                },
                [`& .${gaugeClasses.referenceArc}`]: {
                  fill: "#e5e7eb",
                },
                [`& .${gaugeClasses.valueText}`]: {
                  fontSize: 15,
                  fontWeight: 700,
                  fill: "#111827",
                },
              }}
            />
          </div>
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
            <div className="brief-chart-block brief-no-print">
              <BarChart
                height={195}
                borderRadius={4}
                grid={{ horizontal: true }}
                skipAnimation
                xAxis={[
                  {
                    scaleType: "band",
                    data: chartComponents.map(
                      (c) => `FY${c.FY} · ${String(c.Component)}`,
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
                      (c) => parsePeso(c.Appropriated) ?? 0,
                    ),
                    label: "Appropriated",
                    color: "#94a3b8",
                    valueFormatter: (v) =>
                      v == null ? "N/A" : pesos.format(v),
                  },
                  {
                    data: chartComponents.map(
                      (c) => parsePeso(c["Reported spent"]) ?? 0,
                    ),
                    label: "Reported spent",
                    color: "#1d4ed8",
                    valueFormatter: (v) =>
                      v == null ? "N/A" : pesos.format(v),
                  },
                ]}
              />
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
            {brief.notes.map((note, i) => (
              <p key={i} className="muted">
                {note}
              </p>
            ))}
            <p className="brief-qrf-note">
              Before interpreting unused Quick Response Fund (QRF) money,
              establish whether a Sanggunian or Presidential State of Calamity
              declaration authorized a drawdown (RA 10121 §21; NDRRMC-DBM-DILG
              JMC No. 2013-1). Under COA Circular No. 2012-002, verify whether
              unexpended MOOE/QRF accrued to the 5-year Special Trust Fund while
              Capital Outlay remained a continuing General Fund appropriation.
            </p>
          </div>
        </section>
      </div>

      <BriefTimeline row={row} year={year} figures={brief.figures} />

      <section className="surface brief-income-card">
        <h2>Income and filing history</h2>
        <div className="brief-income-summary">
          <p>{brief.context}</p>
          <p className="muted">{brief.prior_context}</p>
        </div>
        {historyPoints.length > 0 && (
          <div className="brief-chart-block brief-no-print">
            <LineChart
              height={185}
              grid={{ horizontal: true }}
              skipAnimation
              xAxis={[
                {
                  scaleType: "point",
                  data: historyPoints.map((pt) => pt.fy),
                },
              ]}
              yAxis={[{ min: 0, label: "Utilization (%)" }]}
              series={[
                {
                  data: historyPoints.map((pt) => pt.util),
                  label: "Program utilization (%)",
                  color: "#1d4ed8",
                  area: true,
                  curve: "monotoneX",
                  valueFormatter: (v) =>
                    v == null ? "N/A" : `${v.toFixed(1)}%`,
                },
              ]}
            >
              <ChartsReferenceLine
                y={50}
                label="50% rule"
                lineStyle={{ stroke: "#d97706", strokeDasharray: "4 4" }}
              />
            </LineChart>
          </div>
        )}
        <div className="brief-sources">
          {brief.income_sources.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </div>
        {brief.stf_reversion_note && (
          <p className="muted brief-no-print">{brief.stf_reversion_note}</p>
        )}
        <details className="brief-history-details brief-no-print">
          <summary>LGU filing history</summary>
          <p className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>
            Note: IRA became NTA in FY2022 (Mandanas–Garcia structural break);
            FY2017 ARI has ~68 missing LGU filings; FY2025 figures are
            preliminary.
          </p>
          {brief.history.length > 0 && (
            <DataTable
              rows={brief.history}
              columns={Object.keys(brief.history[0])}
              label="LGU filing history"
            />
          )}
          <a download href={"/api/history.csv?" + new URLSearchParams({ id })}>
            Export LGU history
          </a>
        </details>
      </section>

    </article>
  );
}

export default function Brief({ id }: { id: string }) {
  return <CaseBrief key={id} id={id} />;
}
