import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { PieChart } from "@mui/x-charts/PieChart";
import { SparkLineChart } from "@mui/x-charts/SparkLineChart";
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
  "Gap / ARI (%)": number | null;
  "Statutory flags": string | null;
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
  field,
}: {
  trend: TrendPoint[];
  field: "meets" | "gap" | "unable";
}) {
  const first = trend[0];
  const last = trend.at(-1);
  if (!first || !last) return null;

  const format = field === "gap" ? pesos : digits;
  const color =
    field === "gap" ? "#b45309" : field === "unable" ? "#0f766e" : "#1d4ed8";

  return (
    <div className={`metric-trend metric-trend-${field}`}>
      <SparkLineChart
        height={64}
        area
        curve="monotoneX"
        showTooltip
        showHighlight
        color={color}
        data={trend.map((period) => period[field])}
        xAxis={{
          scaleType: "band",
          data: trend.map((period) => period.period),
        }}
        valueFormatter={(v) => (v == null ? "N/A" : format.format(v))}
        margin={{ top: 6, right: 6, bottom: 4, left: 6 }}
      />
      <div className="metric-trend-periods">
        <span>FY{first.year}</span>
        <span>Period ending</span>
        <span>
          FY{last.year}
          {last.year === 2025 ? "*" : ""}
        </span>
      </div>
    </div>
  );
}

function ScreeningBreakdown({
  assessable,
  baseline,
  unable,
  reducedMotion,
}: Pick<Report, "assessable" | "baseline" | "unable"> & {
  reducedMotion: boolean;
}) {
  const outcomes = [
    { key: "flagged", label: "Meet rule", count: baseline },
    { key: "clear", label: "Outside rule", count: Math.max(0, assessable - baseline) },
    { key: "unable", label: "Exceptions", count: unable },
  ];

  return (
    <div className="screening-chart">
      <div className="screening-pie-wrap" aria-hidden="true">
        <PieChart
          width={92}
          height={92}
          hideLegend
          skipAnimation={reducedMotion}
          margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
          series={[
            {
              data: [
                {
                  id: "flagged",
                  value: baseline,
                  label: "Meet rule",
                  color: "#d97706",
                },
                {
                  id: "clear",
                  value: Math.max(0, assessable - baseline),
                  label: "Outside rule",
                  color: "#cbd5e1",
                },
                {
                  id: "unable",
                  value: unable,
                  label: "Exceptions",
                  color: "#0f766e",
                },
              ],
              innerRadius: 24,
              outerRadius: 42,
              paddingAngle: 2,
              cornerRadius: 3,
              highlightScope: { fade: "global", highlight: "item" },
            },
          ]}
        />
      </div>
      <ul className="screening-legend">
        {outcomes.map(({ key, label, count }) => (
          <li key={key}>
            <span className={`screening-key screening-key-${key}`} />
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
              href={agenda(displayYear)}
            >
              Explore LGU screening <ArrowRight size={15} aria-hidden="true" />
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
            aria-label="Screening insights"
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
              <MetricTrend trend={active.trend} field="meets" />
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
              <MetricTrend trend={active.trend} field="gap" />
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
              <MetricTrend trend={active.trend} field="unable" />
            </a>

            <div className="summary-cell" role="region" aria-label="Screening outcomes">
              <div className="summary-cell-top">
                <span className="summary-label">Screening outcomes</span>
              </div>
              <strong className="summary-value">
                {digits.format(active.assessable + active.unable)} LGUs
              </strong>
              <span className="summary-sub">LGU records observed across both years</span>
              <ScreeningBreakdown
                assessable={active.assessable}
                baseline={active.baseline}
                unable={active.unable}
                reducedMotion={reducedMotion}
              />
            </div>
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
                    Largest FY{displayYear} gaps among recurring cases.
                  </p>
                </div>
                <a className="btn btn-sm" href={agenda(displayYear)}>
                  All {digits.format(active.baseline)} flagged LGUs{" "}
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
                      <th>Filing indicators</th>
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
                          <small>
                            {item["Gap / ARI (%)"] == null
                              ? "ARI unavailable"
                              : `${item["Gap / ARI (%)"].toFixed(2)}% of ARI`}
                          </small>
                        </td>
                        <td>
                          {item["Statutory flags"] || "—"}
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
                  <p>Select a bar to explore the region’s filings.</p>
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
                      which LGUs meet the review rule.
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
                    Open all {digits.format(declinesCount)} LGUs{" "}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                </div>
                {active.sharp_declines_top.length > 0 && (
                  <div className="visual-card" style={{ marginBottom: 14 }}>
                    <div className="visual-card-head">
                      <h3>Top utilization drops vs 50% rule</h3>
                      <span className="visual-card-meta">
                        Select a bar to open the LGU brief
                      </span>
                    </div>
                    <div className="chart-frame">
                      <BarChart
                        height={Math.max(
                          210,
                          active.sharp_declines_top.length * 32,
                        )}
                        layout="horizontal"
                        borderRadius={4}
                        grid={{ vertical: true }}
                        margin={{ left: 4, right: 18, top: 8, bottom: 28 }}
                        skipAnimation={reducedMotion}
                        yAxis={[
                          {
                            scaleType: "band",
                            data: active.sharp_declines_top.map(
                              (d) => d["LGU NAME"],
                            ),
                            width: 128,
                          },
                        ]}
                        xAxis={[{ min: 0, max: 100, label: "Utilization (%)" }]}
                        series={[
                          {
                            data: active.sharp_declines_top.map((d) =>
                              Number(d["Earlier %"].toFixed(1)),
                            ),
                            label: `FY${displayYear - 1} %`,
                            color: "#94a3b8",
                          },
                          {
                            data: active.sharp_declines_top.map((d) =>
                              Number(d["Latest %"].toFixed(1)),
                            ),
                            label: `FY${displayYear} %`,
                            color: "#d97706",
                          },
                        ]}
                        onItemClick={(_, item) => {
                          const target =
                            active.sharp_declines_top?.[item.dataIndex];
                          if (target) {
                            navigate(
                              "/brief?" +
                                new URLSearchParams({ id: target.case_id }),
                            );
                          }
                        }}
                      >
                        <ChartsReferenceLine
                          x={50}
                          lineStyle={{
                            stroke: "#b45309",
                            strokeDasharray: "4 4",
                          }}
                        />
                      </BarChart>
                    </div>
                  </div>
                )}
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
                      Click any bar to switch period (FY2024–FY2025 preliminary).
                    </p>
                  </div>
                </div>
                <div className="visual-card-grid">
                  <div className="visual-card">
                    <div className="visual-card-head">
                      <h3>Flagged LGUs (&lt;50% both years)</h3>
                    </div>
                    <div className="chart-frame">
                      <BarChart
                        height={230}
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
                    </div>
                  </div>
                  <div className="visual-card">
                    <div className="visual-card-head">
                      <h3>Reported program gap</h3>
                    </div>
                    <div className="chart-frame">
                      <LineChart
                        height={230}
                        grid={{ horizontal: true }}
                        skipAnimation={reducedMotion}
                        xAxis={[
                          {
                            scaleType: "point",
                            data: active.trend.map((pt) => pt.period),
                          },
                        ]}
                        yAxis={[
                          {
                            valueFormatter: (v: number | null) =>
                              v == null ? "" : pesos.format(v),
                            width: 72,
                          },
                        ]}
                        series={[
                          {
                            data: active.trend.map((pt) => pt.gap),
                            label: "Program gap",
                            color: "#b45309",
                            area: true,
                            curve: "monotoneX",
                            valueFormatter: (v) =>
                              v == null ? "N/A" : pesos.format(v),
                          },
                        ]}
                      />
                    </div>
                  </div>
                </div>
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
      margin={{ left: 4, right: 16, top: 8, bottom: 38 }}
      skipAnimation={reducedMotion}
      yAxis={[
        {
          scaleType: "band",
          data: shown.map((r) => r.region),
          width: showAll ? 132 : 118,
        },
      ]}
      xAxis={[{ min: 0, label: "Flagged share (%)" }]}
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
