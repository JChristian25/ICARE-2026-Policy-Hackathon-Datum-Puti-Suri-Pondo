import { useEffect, useId, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import {
  ArrowRight,
  ArrowUpRight,
  GitCompareArrows,
  Info,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { PageHeader } from "./components/ui/PageHeader";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { ReviewStatusBadge } from "./components/ui/StatusBadge";
import { UtilMeter } from "./components/ui/UtilMeter";
import { navigate } from "./lib/router";
import "./overview.css";

type Region = {
  region: string;
  assessable: number;
  meets: number;
  share: number | null;
};

type Change = {
  case_id: string;
  "LGU NAME": string;
  PROVINCE: string;
  REGION: string;
  "LGU TYPE": string;
  "Earlier %": number;
  "Latest %": number;
  "Program gap (PHP)": number | null;
};

type TrendPoint = {
  year: number;
  period: string;
  assessable: number;
  meets: number;
  unable: number;
  gap: number;
};

type ReviewProgress = {
  total: number;
  awaiting: number;
  evidence_requested: number;
  followup_assigned: number;
  closed: number;
  actioned: number;
};

type SharpDecline = {
  case_id: string;
  "LGU NAME": string;
  PROVINCE: string;
  REGION: string;
  "LGU TYPE": string;
  "Earlier %": number;
  "Latest %": number;
  "Program gap (PHP)": number | null;
  "Gap / ARI (%)": number | null;
};

type SpellingSplit = {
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
  similarity: number;
};

type PriorityCase = {
  case_id: string;
  "LGU NAME": string;
  PROVINCE: string;
  REGION: string;
  "LGU TYPE": string;
  Result: string;
  "Earlier %": number | null;
  "Latest %": number | null;
  "Program gap (PHP)": number | null;
  "Review status": string;
};

interface Report {
  years: number[];
  year: number;
  threshold: number;
  baseline: number;
  scenario: number;
  assessable: number;
  unable: number;
  gap: number;
  scenario_gap: number;
  review_progress: ReviewProgress;
  sharp_declines_count?: number;
  sharp_declines_gap?: number;
  sharp_declines_top?: SharpDecline[];
  spelling_splits?: SpellingSplit[];
  trend: TrendPoint[];
  regions: Region[];
  changes: Change[];
}

type DockTab = "simulator" | "declines" | "splits" | "trend";

const digits = new Intl.NumberFormat("en-PH");
const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 2,
});
const exactPesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 2,
});

function agenda(year: number, filters: Record<string, string> = {}) {
  return "/agenda?" + new URLSearchParams({ year: String(year), ...filters });
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function MetricTrend({
  trend,
  year,
  field,
}: {
  trend: TrendPoint[];
  year: number;
  field: "meets" | "gap" | "unable";
}) {
  const gradient = useId();
  const first = trend[0];
  const last = trend.at(-1);
  if (!first || !last) return null;

  const peak = Math.max(1, ...trend.map((period) => period[field]));
  const step = 10 ** Math.floor(Math.log10(peak));
  const ceiling = Math.ceil(peak / step) * step;
  const lastX = trend.length > 1 ? 295 : 5;
  const points = trend.map((period, index) => ({
    x: 5 + (290 * index) / Math.max(trend.length - 1, 1),
    y: 64 - (56 * period[field]) / ceiling,
    year: period.year,
  }));
  const coordinates = points.map(({ x, y }) => `${x},${y}`).join(" ");
  const selected = points.find((point) => point.year === year);
  const format = field === "gap" ? pesos : digits;

  return (
    <div className={`metric-trend metric-trend-${field}`} aria-hidden="true">
      <div className="metric-trend-plot">
        <div className="metric-trend-scale">
          <span>{format.format(ceiling)}</span>
          <span>{format.format(0)}</span>
        </div>
        <svg viewBox="0 0 300 70" preserveAspectRatio="none" focusable="false">
          <defs>
            <linearGradient id={gradient} x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.24" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          <path
            className="metric-trend-grid"
            d="M 0 8 H 300 M 0 36 H 300 M 0 64 H 300"
          />
          <polygon
            points={`5,64 ${coordinates} ${lastX},64`}
            fill={`url(#${gradient})`}
          />
          <polyline className="metric-trend-line" points={coordinates} />
          {selected && (
            <>
              <line
                className="metric-trend-selection"
                x1={selected.x}
                x2={selected.x}
                y1="8"
                y2="64"
              />
              <circle
                className="metric-trend-point"
                cx={selected.x}
                cy={selected.y}
                r="4"
              />
            </>
          )}
        </svg>
      </div>
      <div className="metric-trend-periods">
        <span>FY{first.year}</span>
        <span>Period ending</span>
        <span>
          FY{last.year}{last.year === 2025 ? "*" : ""}
        </span>
      </div>
    </div>
  );
}

function ReadinessChart({ progress }: { progress: ReviewProgress }) {
  const active = progress.evidence_requested + progress.followup_assigned;
  const closedThrough = (100 * progress.closed) / (progress.total || 1);
  const activeThrough = (100 * progress.actioned) / (progress.total || 1);
  const segments = [
    `var(--ok-bar) 0 ${closedThrough}%`,
    `var(--info-bar) ${closedThrough}% ${activeThrough}%`,
    `var(--readiness-awaiting) ${activeThrough}% 100%`,
  ];
  const statuses = [
    { label: "Awaiting", count: progress.awaiting },
    { label: "Active", count: active },
    { label: "Closed", count: progress.closed },
  ];

  return (
    <div className="readiness-chart">
      <div
        className="readiness-ring"
        aria-hidden="true"
        style={{
          backgroundImage: progress.total
            ? `conic-gradient(${segments.join(", ")})`
            : undefined,
        }}
      />
      <ul className="readiness-legend">
        {statuses.map(({ label, count }) => (
          <li key={label}>
            <span className={`readiness-key readiness-key-${label.toLowerCase()}`} />
            {label} <strong>{digits.format(count)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Overview() {
  const [year, setYear] = useState(2024);
  const [threshold, setThreshold] = useState(50);
  const [showAllRegions, setShowAllRegions] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>("simulator");
  const [report, setReport] = useState<Report>();
  const [priorityCases, setPriorityCases] = useState<PriorityCase[]>([]);
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    try {
      sessionStorage.setItem("suri:year", String(year));
    } catch {
      // Ignore storage unavailability.
    }
  }, [year]);

  useEffect(() => {
    const controller = new AbortController();
    setFailure(false);
    async function load() {
      try {
        const response = await fetch(
          `/api/overview?year=${year}&threshold=${threshold}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw Error();
        const data = (await response.json()) as Report;
        if (!controller.signal.aborted) setReport(data);
      } catch {
        if (!controller.signal.aborted) setFailure(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [year, threshold, attempt]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/search?q=&year=${year}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data: { year: number; items: PriorityCase[] }) => {
        if (!controller.signal.aborted) setPriorityCases(data.items.slice(0, 8));
      })
      .catch(() => {
        if (!controller.signal.aborted) setPriorityCases([]);
      });
    return () => controller.abort();
  }, [year, attempt]);

  const syncing =
    !report || report.year !== year || report.threshold !== threshold;
  const active = report;
  const displayYear = active?.year ?? year;
  const displayThreshold = active?.threshold ?? threshold;
  const progress = active?.review_progress;
  const scenarioDelta = active ? active.scenario - active.baseline : 0;
  const flaggedShare =
    active && active.assessable > 0
      ? (100 * active.baseline) / active.assessable
      : 0;
  const unableShare =
    active && active.assessable + active.unable > 0
      ? (100 * active.unable) / (active.assessable + active.unable)
      : 0;

  const declinesCount = active?.sharp_declines_count ?? 0;
  const splitsCount = active?.spelling_splits?.length ?? 0;

  const dockTabs: {
    id: DockTab;
    label: string;
    icon: typeof SlidersHorizontal;
    count?: number;
  }[] = [
    { id: "simulator", label: "Rule simulator", icon: SlidersHorizontal },
    ...(declinesCount > 0
      ? [
          {
            id: "declines" as const,
            label: "Sharp declines",
            icon: TrendingDown,
            count: declinesCount,
          },
        ]
      : []),
    ...(splitsCount > 0
      ? [
          {
            id: "splits" as const,
            label: "Identity splits",
            icon: GitCompareArrows,
            count: splitsCount,
          },
        ]
      : []),
    ...(active?.trend?.length
      ? [{ id: "trend" as const, label: "Multi-year trend", icon: TrendingUp }]
      : []),
  ];

  return (
    <article className="overview">
      <PageHeader
        title="Disaster fund overview"
        subtitle={`FY${displayYear - 1}–FY${displayYear} · BLGF LDRRMF screening`}
        badge={
          year === 2025 ? (
            <span className="badge badge-info">Preliminary</span>
          ) : undefined
        }
        actions={
          <>
            <label className="field overview-period-field">
              <span className="sr-only">Review period</span>
              <select
                aria-label="Review period"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              >
                {(
                  active?.years ?? [2019, 2020, 2021, 2022, 2023, 2024, 2025]
                ).map((y) => (
                  <option key={y} value={y}>
                    FY{y - 1}–FY{y}
                  </option>
                ))}
              </select>
            </label>
            <a
              className="btn btn-primary"
              href={agenda(displayYear, { status: "Awaiting review" })}
            >
              Start review queue <ArrowRight size={15} aria-hidden="true" />
            </a>
          </>
        }
      />

      {failure ? (
        <ErrorState
          message="The fiscal overview could not load."
          onRetry={() => setAttempt((a) => a + 1)}
        />
      ) : !active ? (
        <LoadingState label="Loading fiscal indicators…" />
      ) : (
        <div className={syncing ? "overview-body is-syncing" : "overview-body"}>
          <section
            className="summary-band metric-grid"
            aria-label="Key screening signals and readiness"
          >
            <a className="summary-cell" href={agenda(displayYear)}>
              <div className="summary-cell-top">
                <span className="summary-label">Recurring underspend</span>
                <ArrowUpRight
                  size={14}
                  className="summary-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="summary-value summary-value-warn">
                {digits.format(active.baseline)} LGUs
              </strong>
              <span className="summary-sub">
                {flaggedShare.toFixed(1)}% of {digits.format(active.assessable)}{" "}
                assessable · &lt;50% both years
              </span>
              <MetricTrend
                trend={active.trend}
                year={displayYear}
                field="meets"
              />
            </a>

            <a
              className="summary-cell"
              href={agenda(displayYear, { sort: "Program gap (PHP)" })}
            >
              <div className="summary-cell-top">
                <span className="summary-label">Reported program gap</span>
                <ArrowUpRight
                  size={14}
                  className="summary-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="summary-value">
                {pesos.format(active.gap)}
              </strong>
              <span className="summary-sub" title={exactPesos.format(active.gap)}>
                FY{displayYear} appropriation less spending for flagged LGUs
              </span>
              <MetricTrend
                trend={active.trend}
                year={displayYear}
                field="gap"
              />
            </a>

            <a
              className="summary-cell"
              href={agenda(displayYear, { result: "Unable to assess" })}
            >
              <div className="summary-cell-top">
                <span className="summary-label">Filing exceptions</span>
                <ArrowUpRight
                  size={14}
                  className="summary-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="summary-value">
                {digits.format(active.unable)} LGUs
              </strong>
              <span className="summary-sub">
                {unableShare.toFixed(1)}% of observed LGUs · unable to assess
              </span>
              <MetricTrend
                trend={active.trend}
                year={displayYear}
                field="unable"
              />
            </a>

            {progress && (
              <div
                className="summary-cell"
                role="region"
                aria-label="Council hearing readiness"
              >
                <div className="summary-cell-top">
                  <span className="summary-label">Hearing readiness</span>
                </div>
                <strong className="summary-value">
                  {digits.format(progress.actioned)} /{" "}
                  {digits.format(progress.total)}
                </strong>
                <span className="summary-sub">
                  Flagged LGUs with a recorded action
                </span>
                <ReadinessChart progress={progress} />
              </div>
            )}
          </section>
          <p className="metric-grid-note">* FY2025 filings are preliminary.</p>

          <div className="overview-primary-grid">
            <section
              className="surface"
              aria-label="Priority flagged LGUs"
            >
              <div className="surface-head">
                <div>
                  <h2>Priority flagged LGUs</h2>
                  <p>
                    Largest FY{displayYear} unexpended gaps (&lt;50% both
                    years)
                  </p>
                </div>
                <a className="btn btn-sm" href={agenda(displayYear)}>
                  All {digits.format(active.baseline)} in queue{" "}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
              <div className="table-scroll is-bordered priority-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>LGU</th>
                      <th className="numeric">FY{displayYear - 1}</th>
                      <th className="numeric">FY{displayYear}</th>
                      <th className="numeric">Program gap</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priorityCases.map((item) => (
                      <tr key={item.case_id}>
                        <td>
                          <a
                            className="case-link"
                            href={
                              "/brief?id=" + encodeURIComponent(item.case_id)
                            }
                          >
                            {item["LGU NAME"]}
                          </a>
                          <small>
                            {item.PROVINCE} · {item["LGU TYPE"]}
                          </small>
                        </td>
                        <td className="numeric">
                          {item["Earlier %"] == null
                            ? "N/A"
                            : `${item["Earlier %"].toFixed(1)}%`}
                        </td>
                        <td className="numeric">
                          {item["Latest %"] == null
                            ? "N/A"
                            : `${item["Latest %"].toFixed(1)}%`}
                        </td>
                        <td className="numeric">
                          <strong>
                            {item["Program gap (PHP)"] == null
                              ? "N/A"
                              : pesos.format(item["Program gap (PHP)"])}
                          </strong>
                        </td>
                        <td>
                          <ReviewStatusBadge status={item["Review status"]} />
                        </td>
                      </tr>
                    ))}
                    {priorityCases.length === 0 && (
                      <tr>
                        <td colSpan={5} className="muted">
                          Loading priority flagged LGUs…
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section
              className="surface"
              aria-label="Regional screening rates"
            >
              <div className="surface-head">
                <div>
                  <h2>Regional screening rates</h2>
                  <p>Click any bar to filter the review queue.</p>
                </div>
                <div
                  className="segmented-tabs"
                  role="group"
                  aria-label="Region chart scope"
                >
                  <button
                    type="button"
                    className="segmented-tab"
                    aria-pressed={!showAllRegions}
                    onClick={() => setShowAllRegions(false)}
                  >
                    Top 5
                  </button>
                  <button
                    type="button"
                    className="segmented-tab"
                    aria-pressed={showAllRegions}
                    onClick={() => setShowAllRegions(true)}
                  >
                    All {active.regions.length}
                  </button>
                </div>
              </div>
              <RegionalChart
                report={active}
                showAll={showAllRegions}
                reducedMotion={reducedMotion}
              />
              <details className="chart-surface-details">
                <summary>
                  Region table ({active.regions.length} regions)
                </summary>
                <div className="table-scroll is-bordered" style={{ marginTop: 8 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Region</th>
                        <th className="numeric">Meet rule</th>
                        <th className="numeric">Assessable</th>
                        <th className="numeric">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.regions.map((r) => (
                        <tr key={r.region}>
                          <td>
                            <a
                              href={agenda(displayYear, { region: r.region })}
                            >
                              {r.region}
                            </a>
                          </td>
                          <td className="numeric">{digits.format(r.meets)}</td>
                          <td className="numeric">
                            {digits.format(r.assessable)}
                          </td>
                          <td className="numeric">
                            {r.share === null
                              ? "N/A"
                              : r.share.toFixed(1) + "%"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </section>
          </div>

          <details className="method-note">
            <summary>
              <Info size={14} aria-hidden="true" /> Screening rule &amp; BLGF
              caveats
            </summary>
            <p>
              Flags LGUs spending under 50% of their 70% LDRRMF program
              appropriation in two consecutive years. Under RA 10121 §21 and COA
              Circular No. 2012-002 (§§5.1.10–5.1.11), only unexpended QRF and
              DRRMF-MOOE accrue to the 5-year Special Trust Fund (reverting to
              the General Fund after 5 years if unused); unexpended Capital
              Outlay remains a continuing General Fund appropriation (RA 7160
              §322). BLGF filings show appropriations and reported spending
              only—not verified cash—and cannot establish misuse without
              vouchers, work plans, trust-fund ledgers, and proof of delivery.
            </p>
          </details>

          <section className="analysis-dock" aria-label="Fiscal analysis">
            <div className="dock-header">
              <div
                className="segmented-tabs"
                role="tablist"
                aria-label="Analysis views"
              >
                {dockTabs.map(({ id, label, icon: Icon, count }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`tab-${id}`}
                    aria-selected={dockTab === id}
                    aria-controls={`panel-${id}`}
                    className={
                      dockTab === id
                        ? "segmented-tab is-active"
                        : "segmented-tab"
                    }
                    onClick={() => setDockTab(id)}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{label}</span>
                    {count !== undefined && (
                      <span className="segmented-count">
                        {digits.format(count)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {dockTab === "simulator" && (
              <div
                key="simulator"
                id="panel-simulator"
                role="tabpanel"
                aria-labelledby="tab-simulator"
                className="dock-panel"
              >
                <div className="sim-layout">
                  <div className="sim-controls">
                    <h2>Rule threshold simulator</h2>
                    <p>
                      Test how adjusting the two-year spending cutoff changes
                      the review queue without altering official screening
                      records.
                    </p>
                    <fieldset className="threshold">
                      <legend>Quick presets</legend>
                      {[40, 50, 60].map((v) => (
                        <label key={v}>
                          <input
                            type="radio"
                            name="threshold"
                            checked={threshold === v}
                            onChange={() => setThreshold(v)}
                          />
                          {v}%{v === 50 ? " · current" : ""}
                        </label>
                      ))}
                    </fieldset>
                    <label className="slider-field">
                      <span>
                        Custom cutoff: <b>{threshold}%</b>
                      </span>
                      <input
                        type="range"
                        aria-label="Custom spending threshold"
                        min={10}
                        max={90}
                        step={1}
                        value={threshold}
                        onChange={(e) => setThreshold(Number(e.target.value))}
                      />
                    </label>
                    <p className="sim-caption">
                      {digits.format(active.scenario)} of{" "}
                      {digits.format(active.assessable)} assessable LGUs fall
                      below {displayThreshold}% in both years.
                    </p>
                  </div>
                  <div className="sim-results">
                    <div className="sim-impact">
                      <div>
                        <span>Simulated queue</span>
                        <strong>{digits.format(active.scenario)} LGUs</strong>
                      </div>
                      <div>
                        <span>vs 50% rule</span>
                        <strong>
                          {scenarioDelta === 0
                            ? "Baseline (0)"
                            : scenarioDelta > 0
                              ? `+${digits.format(scenarioDelta)} entering`
                              : `${digits.format(scenarioDelta)} leaving`}
                        </strong>
                      </div>
                      <div>
                        <span>Gap covered</span>
                        <strong>{pesos.format(active.scenario_gap)}</strong>
                      </div>
                    </div>
                    <BarChart
                      height={155}
                      layout="horizontal"
                      hideLegend
                      borderRadius={4}
                      grid={{ vertical: true }}
                      skipAnimation={reducedMotion}
                      yAxis={[
                        {
                          scaleType: "band",
                          data: [
                            "Current (50%)",
                            `Scenario (${displayThreshold}%)`,
                          ],
                          width: 112,
                        },
                      ]}
                      xAxis={[{ min: 0, label: "LGUs selected" }]}
                      series={[
                        {
                          data: [active.baseline, active.scenario],
                          label: "LGUs",
                          color: displayThreshold > 50 ? "#d97706" : "#1d4ed8",
                        },
                      ]}
                    />
                  </div>
                </div>

                {active.changes.length > 0 && (
                  <div
                    id="affected"
                    className="sim-affected"
                    aria-live="polite"
                  >
                    <h3>
                      {digits.format(active.changes.length)} LGUs that would{" "}
                      {displayThreshold > 50 ? "enter" : "leave"} review
                    </h3>
                    <div
                      className="table-scroll is-bordered affected-list"
                      tabIndex={0}
                      role="region"
                      aria-label="Affected LGUs"
                    >
                      <table>
                        <thead>
                          <tr>
                            <th>LGU</th>
                            <th>Location</th>
                            <th className="numeric">FY{displayYear - 1}</th>
                            <th className="numeric">FY{displayYear}</th>
                            <th className="numeric">Program gap</th>
                          </tr>
                        </thead>
                        <tbody>
                          {active.changes.map((r) => (
                            <tr key={r.case_id}>
                              <td>
                                <a
                                  className="case-link"
                                  href={
                                    "/brief?" +
                                    new URLSearchParams({ id: r.case_id })
                                  }
                                >
                                  {r["LGU NAME"]}
                                </a>
                                <small>{r["LGU TYPE"]}</small>
                              </td>
                              <td>
                                {r.PROVINCE} · {r.REGION}
                              </td>
                              <td className="numeric">
                                {r["Earlier %"].toFixed(1)}%
                                <UtilMeter
                                  pct={r["Earlier %"]}
                                  cutoff={displayThreshold}
                                />
                              </td>
                              <td className="numeric">
                                {r["Latest %"].toFixed(1)}%
                                <UtilMeter
                                  pct={r["Latest %"]}
                                  cutoff={displayThreshold}
                                />
                              </td>
                              <td className="numeric">
                                {r["Program gap (PHP)"] == null
                                  ? "N/A"
                                  : exactPesos.format(r["Program gap (PHP)"])}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {dockTab === "declines" && active.sharp_declines_top && (
              <div
                key="declines"
                id="panel-declines"
                role="tabpanel"
                aria-labelledby="tab-declines"
                className="dock-panel"
              >
                <div className="dock-panel-head">
                  <div>
                    <h2>Sharp single-year declines</h2>
                    <p>
                      ≥50% in FY{displayYear - 1} → &lt;50% in FY{displayYear} (
                      {pesos.format(active.sharp_declines_gap ?? 0)} gap).
                    </p>
                  </div>
                  <a
                    className="btn"
                    href={agenda(displayYear, { decline: "true" })}
                  >
                    Open all {digits.format(declinesCount)} in queue{" "}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                </div>
                <div className="table-scroll is-bordered">
                  <table>
                    <thead>
                      <tr>
                        <th>LGU</th>
                        <th className="numeric">FY{displayYear - 1}</th>
                        <th className="numeric">FY{displayYear}</th>
                        <th className="numeric">FY{displayYear} gap</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.sharp_declines_top.map((d) => (
                        <tr key={d.case_id}>
                          <td>
                            <a
                              className="case-link"
                              href={
                                "/brief?" +
                                new URLSearchParams({ id: d.case_id })
                              }
                            >
                              {d["LGU NAME"]}
                            </a>
                            <small>
                              {d.PROVINCE} · {d["LGU TYPE"]}
                            </small>
                          </td>
                          <td className="numeric">
                            {d["Earlier %"].toFixed(1)}%
                          </td>
                          <td className="numeric">
                            {d["Latest %"].toFixed(1)}%
                          </td>
                          <td className="numeric">
                            {d["Program gap (PHP)"] == null
                              ? "N/A"
                              : pesos.format(d["Program gap (PHP)"])}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {dockTab === "splits" && active.spelling_splits && (
              <div
                key="splits"
                id="panel-splits"
                role="tabpanel"
                aria-labelledby="tab-splits"
                className="dock-panel"
              >
                <div className="dock-panel-head">
                  <div>
                    <h2>Potential spelling-split and region-transfer filings</h2>
                    <p>
                      Unmatched pairs in the same province across FY
                      {displayYear - 1} and FY{displayYear}, including statutory
                      region reclassifications (e.g., RA 12000 Negros Island
                      Region).
                    </p>
                  </div>
                </div>
                <div className="table-scroll is-bordered">
                  <table>
                    <thead>
                      <tr>
                        <th>FY{displayYear - 1} filing</th>
                        <th>FY{displayYear} filing</th>
                        <th>Signal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.spelling_splits.map((s) => (
                        <tr key={s.earlier_case_id + s.latest_case_id}>
                          <td>
                            <a
                              className="case-link"
                              href={
                                "/brief?" +
                                new URLSearchParams({ id: s.earlier_case_id })
                              }
                            >
                              {s.earlier_name}
                            </a>
                            <small>
                              {s.earlier_pct == null
                                ? "N/A"
                                : `${s.earlier_pct.toFixed(1)}% spent`}
                            </small>
                          </td>
                          <td>
                            <a
                              className="case-link"
                              href={
                                "/brief?" +
                                new URLSearchParams({ id: s.latest_case_id })
                              }
                            >
                              {s.latest_name}
                            </a>
                            <small>
                              {s.latest_pct == null
                                ? "N/A"
                                : `${s.latest_pct.toFixed(1)}% spent`}
                              {s.latest_gap != null &&
                                ` · ${pesos.format(s.latest_gap)}`}
                            </small>
                          </td>
                          <td>
                            {s.both_below_50 ? (
                              <span className="badge badge-warn">
                                Both &lt;50%
                              </span>
                            ) : s.kind === "region_transfer" ? (
                              <span className="badge badge-info">
                                Region change
                              </span>
                            ) : (
                              <span className="badge badge-neutral">
                                Name variant
                              </span>
                            )}
                            <small>
                              {s.province}
                              {s.kind === "region_transfer" &&
                              s.earlier_region &&
                              s.latest_region
                                ? ` · ${s.earlier_region} → ${s.latest_region}`
                                : ""}
                            </small>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {dockTab === "trend" && active.trend?.length > 0 && (
              <div
                key="trend"
                id="panel-trend"
                role="tabpanel"
                aria-labelledby="tab-trend"
                className="dock-panel"
              >
                <div className="dock-panel-head">
                  <div>
                    <h2>Multi-year national trajectory</h2>
                    <p>
                      LGUs meeting the 50% two-year rule. Click any bar to
                      switch review period. Post-FY2022 periods reflect the
                      Mandanas–Garcia NTA baseline; FY2024–FY2025 is preliminary
                      and reflects RA 12000 Negros Island Region
                      reclassifications.
                    </p>
                  </div>
                </div>
                <BarChart
                  height={250}
                  borderRadius={4}
                  grid={{ horizontal: true }}
                  skipAnimation={reducedMotion}
                  xAxis={[
                    {
                      scaleType: "band",
                      data: active.trend.map((pt) => pt.period),
                    },
                  ]}
                  yAxis={[{ label: "Flagged LGUs" }]}
                  series={[
                    {
                      data: active.trend.map((pt) => pt.meets),
                      label: "Meets review rule",
                      color: "#1d4ed8",
                    },
                  ]}
                  onItemClick={(_, item) => {
                    const chosen = active.trend[item.dataIndex];
                    if (chosen) setYear(chosen.year);
                  }}
                />
                <details className="chart-surface-details">
                  <summary>Screening figures by period</summary>
                  <div className="table-scroll is-bordered">
                    <table aria-label="National screening figures by period">
                      <thead>
                        <tr>
                          <th scope="col">Review period</th>
                          <th scope="col" className="numeric">Assessable LGUs</th>
                          <th scope="col" className="numeric">
                            Recurring underspend
                          </th>
                          <th scope="col" className="numeric">
                            Reported program gap
                          </th>
                          <th scope="col" className="numeric">
                            Filing exceptions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {active.trend.map((period) => (
                          <tr key={period.year}>
                            <th scope="row">
                              {period.period}
                              {period.year === 2025 ? " (preliminary)" : ""}
                            </th>
                            <td className="numeric">
                              {digits.format(period.assessable)}
                            </td>
                            <td className="numeric">
                              {digits.format(period.meets)}
                            </td>
                            <td className="numeric">
                              {exactPesos.format(period.gap)}
                            </td>
                            <td className="numeric">
                              {digits.format(period.unable)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>
            )}
          </section>

          <footer className="overview-footer">
            Source · ICARE 2026 Policy Hackathon Open Data Repository (UP-NCPAG
            GRIT Labs) / BLGF LDRRMF filings, FY{displayYear - 1}–FY
            {displayYear}. <a href="/sources">Browse original filings</a>
          </footer>
        </div>
      )}
    </article>
  );
}

function RegionalChart({
  report,
  showAll,
  reducedMotion,
}: {
  report: Report;
  showAll: boolean;
  reducedMotion: boolean;
}) {
  const validRegions = report.regions.filter((r) => r.share !== null);
  const shown = showAll ? validRegions : validRegions.slice(0, 5);
  return (
    <BarChart
      height={showAll ? Math.max(300, shown.length * 26) : 230}
      layout="horizontal"
      hideLegend
      borderRadius={4}
      grid={{ vertical: true }}
      skipAnimation={reducedMotion}
      yAxis={[
        {
          scaleType: "band",
          data: shown.map((r) => r.region),
          width: showAll ? 140 : 126,
        },
      ]}
      xAxis={[{ min: 0, label: "Share of assessable LGUs (%)" }]}
      series={[
        {
          data: shown.map((r) => r.share),
          label: "Meet review rule",
          color: "#315477",
          valueFormatter: (v) => (v === null ? "N/A" : v.toFixed(1) + "%"),
        },
      ]}
      onItemClick={(_, item) => {
        const target = shown[item.dataIndex];
        if (target) {
          navigate(agenda(report.year, { region: target.region }));
        }
      }}
    />
  );
}
