import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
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
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { UtilMeter } from "./components/ui/UtilMeter";
import { AuthorityTag } from "./components/ui/StatusBadge";
import { navigate, useLocationState } from "./lib/router";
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

type ThresholdCrossing = {
  case_id: string;
  "LGU NAME": string;
  PROVINCE: string;
  REGION: string;
  "LGU TYPE": string;
  "Earlier %": number;
  "Latest %": number;
  "Drop (pp)": number;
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
  sharp_declines_top?: ThresholdCrossing[];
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

const priorityOrders = ["Program gap (PHP)", "Gap / ARI (%)"] as const;
type PrioritySort = typeof priorityOrders[number];
const simulatorLabel = "Sensitivity check (exploratory — published baseline stays 50%)";

export default function Overview() {
  const { search } = useLocationState();
  const requestedYear = Number(new URLSearchParams(search).get("year"));
  const year = Number.isInteger(requestedYear) && requestedYear >= 2019 && requestedYear <= 2025
    ? requestedYear
    : 2024;
  const setYear = (next: number) => navigate(`/?year=${next}`);
  const [threshold, setThreshold] = useState(50);
  const [showAllRegions, setShowAllRegions] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>("simulator");
  const [report, setReport] = useState<Report>();
  const [prioritySort, setPrioritySort] = useState<PrioritySort>(priorityOrders[0]);
  const [priorityAttempt, setPriorityAttempt] = useState(0);
  const [priorityResponse, setPriorityResponse] = useState<{
    key: string;
    rows?: PriorityCase[];
  }>();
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

  const priorityQuery = new URLSearchParams({
    year: String(year),
    result: "Meets review rule",
    sort: prioritySort,
    page_size: "8",
  }).toString();
  const priorityKey = `${priorityAttempt}:${priorityQuery}`;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/agenda?" + priorityQuery, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        return response.json() as Promise<{ rows: PriorityCase[] }>;
      })
      .then(({ rows }) => {
        if (!controller.signal.aborted) setPriorityResponse({ key: priorityKey, rows: rows.slice(0, 8) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setPriorityResponse({ key: priorityKey });
      });
    return () => controller.abort();
  }, [priorityKey, priorityQuery]);

  const priority = priorityResponse?.key === priorityKey ? priorityResponse : undefined;
  const active = report?.year === year ? report : undefined;
  const syncing = active?.threshold !== threshold;
  const displayYear = active?.year ?? year;
  const displayThreshold = active?.threshold ?? threshold;
  const scenarioDelta = active ? active.scenario - active.baseline : 0;
  const flaggedShare =
    active && active.assessable > 0
      ? (100 * active.baseline) / active.assessable
      : null;
  const unableShare =
    active && active.assessable + active.unable > 0
      ? (100 * active.unable) / (active.assessable + active.unable)
      : null;

  const declinesCount = active?.sharp_declines_count ?? 0;
  const splitsCount = active?.spelling_splits?.length ?? 0;

  const dockTabs: {
    id: DockTab;
    label: string;
    icon: typeof SlidersHorizontal;
    count?: number;
  }[] = [
    { id: "simulator", label: "Sensitivity check", icon: SlidersHorizontal },
    ...(declinesCount > 0
      ? [
          {
            id: "declines" as const,
            label: "Fell below 50%",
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

  const activeDockTab = dockTabs.some(({ id }) => id === dockTab) ? dockTab : "simulator";

  return (
    <article className="overview">
      <PageHeader
        title="Disaster fund overview"
        authority={<AuthorityTag>Local LDRRMF · LDRRMC pre-budget hearing review</AuthorityTag>}
        period={`FY${year - 1}–FY${year}`}
        subtitle="Identify which reported program spending gaps the LDRRMC secretariat or council analyst should bring to a pre-budget utilization review."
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
            {active && (
              <a className="btn btn-primary" href={agenda(year)}>
                Review {digits.format(active.baseline)} LGUs <ArrowRight size={15} aria-hidden="true" />
              </a>
            )}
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
          <section className="summary-band metric-grid" aria-label="Screening insights">
            <a className="summary-cell" href={agenda(displayYear)}>
              <span className="summary-label">Recurring review cases</span>
              <strong className="summary-value summary-value-warn">{digits.format(active.baseline)} LGUs</strong>
              <span className="summary-sub">
                {flaggedShare == null ? "N/A" : `${flaggedShare.toFixed(1)}%`} of {digits.format(active.assessable)} assessable · &lt;50% both years
              </span>
            </a>
            <a className="summary-cell" href={agenda(displayYear, { sort: priorityOrders[0] })}>
              <span className="summary-label">Reported program gap</span>
              <strong className="summary-value" title={exactPesos.format(active.gap)}>{pesos.format(active.gap)}</strong>
              <span className="summary-sub">FY{displayYear} appropriation less reported spending</span>
            </a>
            <a className="summary-cell" href={agenda(displayYear, { result: "Unable to assess" })}>
              <span className="summary-label">Unable to assess</span>
              <strong className="summary-value">{digits.format(active.unable)} LGUs</strong>
              <span className="summary-sub">
                {unableShare == null ? "N/A" : `${unableShare.toFixed(1)}%`} of {digits.format(active.assessable + active.unable)} observed · excluded from denominator
              </span>
            </a>
          </section>
          <p className="overview-evidence-note">
            Reported program gap is not verified cash on hand or immediately deployable disaster funding; screening flags guide pre-budget LDRRMC documentary review under RA 10121 §21.
          </p>

          <div className="overview-primary-grid">
            <section className="surface" aria-label="Priority flagged LGUs">
              <div className="surface-head">
                <h2>Priority flagged LGUs</h2>
                <a className="btn btn-sm" href={agenda(displayYear, { sort: prioritySort })}>
                  Open queue <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
              <div className="segmented-tabs priority-sort" role="group" aria-label="Order priority LGUs">
                {priorityOrders.map((order) => (
                  <button
                    key={order}
                    type="button"
                    className="segmented-tab"
                    aria-pressed={prioritySort === order}
                    onClick={() => setPrioritySort(order)}
                  >
                    {order}
                  </button>
                ))}
              </div>
              <p className="priority-note">
                Gap / ARI can surface smaller-budget municipalities alongside highly urbanized cities.
              </p>
              {!priority ? (
                <LoadingState label="Loading priority flagged LGUs…" compact />
              ) : !priority.rows ? (
                <ErrorState
                  message="Priority flagged LGUs could not load."
                  onRetry={() => setPriorityAttempt((a) => a + 1)}
                />
              ) : priority.rows.length === 0 ? (
                <EmptyState message="No LGUs meet the review rule in this period." />
              ) : (
                <div className="table-scroll is-bordered priority-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">LGU</th>
                        <th scope="col" className="numeric">FY{displayYear - 1}</th>
                        <th scope="col" className="numeric">FY{displayYear}</th>
                        <th scope="col" className="numeric">{prioritySort}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priority.rows.map((item) => {
                        const gap = item["Program gap (PHP)"];
                        const relativeGap = item["Gap / ARI (%)"];
                        const relative = prioritySort === priorityOrders[1];
                        const nominal = gap == null ? "Gap unavailable" : pesos.format(gap);
                        const ari = relativeGap == null ? "ARI unavailable" : `${relativeGap.toFixed(2)}% of ARI`;
                        return (
                          <tr key={item.case_id}>
                            <td>
                              <a className="case-link" href={"/brief?id=" + encodeURIComponent(item.case_id)}>
                                {item["LGU NAME"]}
                              </a>
                              <small>{item.PROVINCE} · {item["LGU TYPE"]}</small>
                              {item["Statutory flags"] && <small>{item["Statutory flags"]}</small>}
                            </td>
                            <td className="numeric">{item["Earlier %"]?.toFixed(1) ?? "N/A"}{item["Earlier %"] != null && "%"}</td>
                            <td className="numeric">{item["Latest %"]?.toFixed(1) ?? "N/A"}{item["Latest %"] != null && "%"}</td>
                            <td className="numeric">
                              <strong>{relative ? ari : nominal}</strong>
                              <small>{relative ? nominal : ari}</small>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section
              className="surface"
              aria-label="Regional screening rates"
            >
              <div className="surface-head">
                <div>
                  <h2>Regional screening rates</h2>
                  <p>Share of assessable LGUs meeting the review rule.</p>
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
              <RegionalChart report={active} showAll={showAllRegions} />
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
                onKeyDown={(event) => {
                  const index = dockTabs.findIndex(({ id }) => id === activeDockTab);
                  let next: number;
                  switch (event.key) {
                    case "ArrowRight":
                      next = (index + 1) % dockTabs.length;
                      break;
                    case "ArrowLeft":
                      next = (index - 1 + dockTabs.length) % dockTabs.length;
                      break;
                    case "Home":
                      next = 0;
                      break;
                    case "End":
                      next = dockTabs.length - 1;
                      break;
                    default:
                      return;
                  }
                  event.preventDefault();
                  const tab = dockTabs[next].id;
                  setDockTab(tab);
                  document.getElementById(`tab-${tab}`)?.focus();
                }}
              >
                {dockTabs.map(({ id, label, icon: Icon, count }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`tab-${id}`}
                    aria-selected={activeDockTab === id}
                    aria-controls={`panel-${id}`}
                    tabIndex={activeDockTab === id ? 0 : -1}
                    className={
                      activeDockTab === id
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

            {dockTabs.filter(({ id }) => id !== activeDockTab).map(({ id }) => (
              <div key={id} id={`panel-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} hidden />
            ))}
            {activeDockTab === "simulator" && (
              <div
                key="simulator"
                id="panel-simulator"
                role="tabpanel"
                aria-labelledby="tab-simulator"
                className="dock-panel"
              >
                <div className="sim-layout">
                  <div className="sim-controls">
                    <h2>{simulatorLabel}</h2>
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
                          {v}%{v === 50 ? " · published" : ""}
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
                      margin={{ left: 8, right: 20, top: 8, bottom: 28 }}
                      yAxis={[
                        {
                          scaleType: "band",
                          data: [
                            "Published baseline (50%)",
                            `Scenario (${displayThreshold}%)`,
                          ],
                          width: 164,
                          colorMap: { type: "ordinal", colors: ["#315477", "#b45309"] },
                        },
                      ]}
                      xAxis={[{ min: 0, label: "LGUs selected" }]}
                      series={[
                        {
                          data: [active.baseline, active.scenario],
                          label: "LGUs",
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
                                <strong>{r["LGU NAME"]}</strong>
                                <small>{r["LGU TYPE"]}</small>
                                <a
                                  className="case-link"
                                  href={"/brief?" + new URLSearchParams({ id: r.case_id })}
                                  aria-label={`Open published 50% brief for ${r["LGU NAME"]}`}
                                >
                                  Open published 50% brief
                                </a>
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

            {activeDockTab === "declines" && active.sharp_declines_top && (
              <div
                key="declines"
                id="panel-declines"
                role="tabpanel"
                aria-labelledby="tab-declines"
                className="dock-panel"
              >
                <div className="dock-panel-head">
                  <div>
                    <h2>LGUs that fell below 50%</h2>
                    <p>
                      ≥50% in FY{displayYear - 1} → &lt;50% in FY{displayYear} (
                      {pesos.format(active.sharp_declines_gap ?? 0)} gap).
                    </p>
                  </div>
                  <a
                    className="btn"
                    href={agenda(displayYear, { decline: "1" })}
                  >
                    Open all {digits.format(declinesCount)} LGUs{" "}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                </div>
                {active.sharp_declines_top.length > 0 && (
                  <div className="visual-card" style={{ marginBottom: 14 }}>
                    <div className="visual-card-head">
                      <h3>Largest drops in program utilization</h3>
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
                        xAxis={[{ min: 0, label: "Drop (percentage points)" }]}
                        series={[
                          {
                            data: active.sharp_declines_top.map((d) => d["Drop (pp)"]),
                            label: "Utilization drop",
                            valueFormatter: (v) => v == null ? "N/A" : `${v.toFixed(1)} pp`,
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
                      />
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

            {activeDockTab === "splits" && active.spelling_splits && (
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

            {activeDockTab === "trend" && active.trend?.length > 0 && (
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

function RegionalChart({ report, showAll }: { report: Report; showAll: boolean }) {
  const regions = report.regions.filter((region) => region.share !== null);
  const shown = showAll ? regions : regions.slice(0, 5);
  const maxShare = Math.max(10, Math.ceil(Math.max(...regions.map((region) => region.share ?? 0)) / 10) * 10);

  return (
    <div className="region-chart" aria-label="Flagged share by region">
      {shown.map(({ region, share }) => (
        <a
          key={region}
          className="region-chart-row"
          href={agenda(report.year, { region })}
        >
          <span>{region}</span>
          <span className="region-chart-track" aria-hidden="true">
            <span style={{ width: `${100 * (share ?? 0) / maxShare}%` }} />
          </span>
          <strong>{share?.toFixed(1)}%</strong>
        </a>
      ))}
      <div className="region-chart-axis" aria-hidden="true">
        <span>0%</span><span>{maxShare / 2}%</span><span>{maxShare}%</span>
      </div>
    </div>
  );
}
