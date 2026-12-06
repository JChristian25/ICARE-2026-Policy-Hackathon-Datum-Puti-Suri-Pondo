import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  GitCompareArrows,
  Info,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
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

type PilotSummary = {
  cases_with_actions: number;
  referrals_actioned: number;
  documented_findings: number;
  council_actions_chosen: number;
  closed_cases: number;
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
  region: string;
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
  pilot_summary?: PilotSummary;
  sharp_declines_count?: number;
  sharp_declines_gap?: number;
  sharp_declines_top?: SharpDecline[];
  spelling_splits?: SpellingSplit[];
  trend: TrendPoint[];
  regions: Region[];
  changes: Change[];
}

type DockTab = "regions" | "simulator" | "declines" | "splits" | "trend";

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

function Meter({ pct, cutoff }: { pct: number; cutoff: number }) {
  const clamped = Math.min(100, Math.max(0, pct));
  const below = pct < cutoff;
  return (
    <div className="micro-meter" aria-hidden="true">
      <div
        className={
          below
            ? "micro-meter-fill micro-meter-warn"
            : "micro-meter-fill micro-meter-ok"
        }
        style={{ width: `${clamped}%` }}
      />
      <div className="micro-meter-cutoff" style={{ left: `${cutoff}%` }} />
    </div>
  );
}

export default function Overview() {
  const [year, setYear] = useState(2024);
  const [threshold, setThreshold] = useState(50);
  const [showAllRegions, setShowAllRegions] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>("regions");
  const [report, setReport] = useState<Report>();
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

  const syncing =
    !report || report.year !== year || report.threshold !== threshold;
  const active = report;
  const displayYear = active?.year ?? year;
  const displayThreshold = active?.threshold ?? threshold;
  const progress = active?.review_progress;
  const closedPct =
    progress && progress.total > 0
      ? (100 * progress.closed) / progress.total
      : 0;
  const activePct =
    progress && progress.total > 0
      ? (100 * (progress.evidence_requested + progress.followup_assigned)) /
        progress.total
      : 0;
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
    icon: typeof BarChart3;
    count?: number;
  }[] = [
    { id: "regions", label: "Regional rates", icon: BarChart3 },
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
            label: "Spelling splits",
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
      <header className="overview-head">
        <div className="overview-head-title">
          <h1>Disaster fund overview</h1>
          <div className="overview-meta-row">
            <span className="muted">
              FY{displayYear - 1}–FY{displayYear} BLGF screening
            </span>
            {year === 2025 && (
              <span className="badge badge-info">Preliminary</span>
            )}
          </div>
        </div>
        <div className="overview-head-actions">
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
            className="btn primary"
            href={agenda(displayYear, { status: "Awaiting review" })}
          >
            Start review queue <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
      </header>

      {failure ? (
        <div className="panel" role="alert">
          <p>
            The fiscal overview could not load.{" "}
            <button className="btn" onClick={() => setAttempt((a) => a + 1)}>
              Retry
            </button>
          </p>
        </div>
      ) : !active ? (
        <div className="loading-shell" role="status">
          <div className="skeleton skeleton-row" />
          <p className="muted">Loading fiscal indicators…</p>
        </div>
      ) : (
        <div className={syncing ? "overview-body is-syncing" : "overview-body"}>
          {progress && (
            <section
              className="readiness-bar"
              aria-label="Council hearing readiness"
            >
              <div className="readiness-nums">
                <strong>
                  {digits.format(progress.actioned)} /{" "}
                  {digits.format(progress.total)}
                </strong>
                <span className="muted">flagged LGUs actioned</span>
              </div>
              <div className="readiness-track">
                <div className="triage-bar" aria-hidden="true">
                  <div
                    className="triage-bar-closed"
                    style={{ width: `${closedPct}%` }}
                  />
                  <div
                    className="triage-bar-active"
                    style={{ width: `${activePct}%` }}
                  />
                </div>
              </div>
              <div className="readiness-counts">
                <span>
                  <b>{digits.format(progress.awaiting)}</b> awaiting
                </span>
                <span>
                  <b>
                    {digits.format(
                      progress.evidence_requested + progress.followup_assigned,
                    )}
                  </b>{" "}
                  active
                </span>
                <span>
                  <b>{digits.format(progress.closed)}</b> closed
                </span>
              </div>
            </section>
          )}

          <section
            className="signal-strip reveal-stagger"
            aria-label="Key screening signals"
          >
            <a className="signal-tile" href={agenda(displayYear)}>
              <div className="signal-top">
                <span className="signal-label">Recurring underspend</span>
                <ArrowUpRight
                  size={15}
                  className="signal-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="signal-value signal-warn">
                {digits.format(active.baseline)} LGUs
              </strong>
              <div className="micro-meter" aria-hidden="true">
                <div
                  className="micro-meter-fill micro-meter-warn"
                  style={{ width: `${Math.min(100, flaggedShare)}%` }}
                />
              </div>
              <span className="signal-sub">
                {flaggedShare.toFixed(1)}% of assessable · &lt;50% both years
              </span>
            </a>

            <a
              className="signal-tile"
              href={agenda(displayYear, { sort: "Program gap (PHP)" })}
            >
              <div className="signal-top">
                <span className="signal-label">Year-end carryover</span>
                <ArrowUpRight
                  size={15}
                  className="signal-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="signal-value">
                {pesos.format(active.gap)}
              </strong>
              <span className="signal-sub" title={exactPesos.format(active.gap)}>
                FY{displayYear} unexpended · {digits.format(active.baseline)}{" "}
                flagged LGUs
              </span>
            </a>

            <a
              className="signal-tile"
              href={agenda(displayYear, { result: "Unable to assess" })}
            >
              <div className="signal-top">
                <span className="signal-label">Filing exceptions</span>
                <ArrowUpRight
                  size={15}
                  className="signal-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="signal-value">
                {digits.format(active.unable)} LGUs
              </strong>
              <div className="micro-meter" aria-hidden="true">
                <div
                  className="micro-meter-fill"
                  style={{
                    width: `${Math.min(100, unableShare)}%`,
                    background: "#64748b",
                  }}
                />
              </div>
              <span className="signal-sub">
                {unableShare.toFixed(1)}% of observed · missing or unmatched
              </span>
            </a>
          </section>

          <details className="method-note">
            <summary>
              <Info size={14} aria-hidden="true" /> Screening rule &amp; BLGF
              caveats
            </summary>
            <p>
              Flags LGUs spending under 50% of their 70% LDRRMF program
              appropriation in two consecutive years. BLGF filings reflect
              appropriations and reported spending only; establishing misuse
              requires vouchers, work plans, trust-fund ledgers, and proof of
              delivery.
            </p>
          </details>

          <section className="analysis-dock" aria-label="Fiscal analysis">
            <div className="dock-tabs" role="tablist" aria-label="Analysis views">
              {dockTabs.map(({ id, label, icon: Icon, count }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`tab-${id}`}
                  aria-selected={dockTab === id}
                  aria-controls={`panel-${id}`}
                  className={
                    dockTab === id ? "dock-tab is-active" : "dock-tab"
                  }
                  onClick={() => setDockTab(id)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{label}</span>
                  {count !== undefined && (
                    <span className="dock-count">{digits.format(count)}</span>
                  )}
                </button>
              ))}
            </div>

            {dockTab === "regions" && (
              <div
                key="regions"
                id="panel-regions"
                role="tabpanel"
                aria-labelledby="tab-regions"
                className="dock-panel"
              >
                <div className="chart-head">
                  <div>
                    <h2>Regional screening rates</h2>
                    <p className="muted">
                      Click any bar to open that region&apos;s review queue.
                    </p>
                  </div>
                  <div
                    className="segmented"
                    role="group"
                    aria-label="Region chart scope"
                  >
                    <button
                      type="button"
                      aria-pressed={!showAllRegions}
                      onClick={() => setShowAllRegions(false)}
                    >
                      Top 5
                    </button>
                    <button
                      type="button"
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
                <details className="dock-details">
                  <summary>
                    Region table ({active.regions.length} regions)
                  </summary>
                  <div className="table-scroll">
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
                            <td className="numeric">
                              {digits.format(r.meets)}
                            </td>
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
              </div>
            )}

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
                    <p className="muted">
                      Test how a different two-year cutoff changes the queue.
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
                          color: displayThreshold > 50 ? "#d97706" : "#194ea8",
                        },
                      ]}
                    />
                  </div>
                </div>

                {active.changes.length > 0 && (
                  <div className="sim-affected" aria-live="polite">
                    <div className="title-row">
                      <h3>
                        {digits.format(active.changes.length)} LGUs{" "}
                        {displayThreshold > 50 ? "entering" : "leaving"} review
                      </h3>
                    </div>
                    <div
                      className="table-scroll affected-list"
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
                                <Meter
                                  pct={r["Earlier %"]}
                                  cutoff={displayThreshold}
                                />
                              </td>
                              <td className="numeric">
                                {r["Latest %"].toFixed(1)}%
                                <Meter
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
                <div className="title-row dock-panel-head">
                  <div>
                    <h2>Sharp single-year declines</h2>
                    <p className="muted">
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
                <div className="table-scroll">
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
                  <h2>Potential spelling-split filings</h2>
                  <p className="muted">
                    Unmatched pairs in the same province across FY
                    {displayYear - 1} and FY{displayYear}.
                  </p>
                </div>
                <div className="table-scroll">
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
                            ) : (
                              <span className="badge badge-neutral">
                                Name variant
                              </span>
                            )}
                            <small>{s.province}</small>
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
                  <h2>Multi-year national trajectory</h2>
                  <p className="muted">
                    LGUs meeting the 50% two-year rule. Click any bar to switch
                    period.
                  </p>
                </div>
                <BarChart
                  height={250}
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
                      color: "#194ea8",
                    },
                  ]}
                  onItemClick={(_, item) => {
                    const chosen = active.trend[item.dataIndex];
                    if (chosen) setYear(chosen.year);
                  }}
                />
              </div>
            )}
          </section>

          <footer>
            Source · BLGF LDRRMF filings, FY{displayYear - 1}–FY{displayYear}.{" "}
            <a href="/sources">Browse original filings</a>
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
      height={showAll ? Math.max(300, shown.length * 28) : 235}
      layout="horizontal"
      hideLegend
      skipAnimation={reducedMotion}
      yAxis={[
        {
          scaleType: "band",
          data: shown.map((r) => r.region),
          width: showAll ? 148 : 138,
        },
      ]}
      xAxis={[{ min: 0, label: "Share of assessable LGUs (%)" }]}
      series={[
        {
          data: shown.map((r) => r.share),
          label: "Meet review rule",
          color: "#194ea8",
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
