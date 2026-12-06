import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import {
  AlertTriangle,
  ArrowUpRight,
  FileSearch,
  GitCompareArrows,
  Landmark,
  SlidersHorizontal,
  TrendingDown,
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
  const [report, setReport] = useState<Report>();
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);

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

  return (
    <article className="overview">
      <header className="overview-head">
        <div>
          <h1>Disaster fund oversight</h1>
          <p>
            Where could misuse enter the disaster fund cycle, and which records
            should a council examine?
          </p>
        </div>
        <label className="field">
          Review period
          <select
            aria-label="Review period"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {(active?.years ?? [2019, 2020, 2021, 2022, 2023, 2024, 2025]).map(
              (y) => (
                <option key={y} value={y}>
                  FY{y - 1}–FY{y}
                </option>
              ),
            )}
          </select>
        </label>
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
          {year === 2025 && (
            <p className="prelim-note">
              <span className="badge badge-info">Preliminary data</span> FY2025
              figures are preliminary filings in the supplied BLGF panel.
            </p>
          )}

          {progress && (
            <section className="triage-strip" aria-label="Hearing readiness">
              <div className="triage-strip-copy">
                <strong>
                  Council hearing readiness · FY{displayYear - 1}–FY
                  {displayYear}
                </strong>
                <span>
                  {digits.format(progress.actioned)} of{" "}
                  {digits.format(progress.total)} flagged LGUs actioned ·{" "}
                  {digits.format(progress.closed)} closed ·{" "}
                  {digits.format(
                    progress.evidence_requested + progress.followup_assigned,
                  )}{" "}
                  active follow-ups · {digits.format(progress.awaiting)}{" "}
                  awaiting review
                  {active.pilot_summary && (
                    <>
                      {" "}
                      · {digits.format(active.pilot_summary.referrals_actioned)}{" "}
                      referrals ·{" "}
                      {digits.format(active.pilot_summary.documented_findings)}{" "}
                      documented findings ·{" "}
                      {digits.format(
                        active.pilot_summary.council_actions_chosen,
                      )}{" "}
                      actions chosen
                    </>
                  )}
                </span>
              </div>
              <div className="triage-strip-track">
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
              <a
                className="btn"
                href={agenda(displayYear, { status: "Awaiting review" })}
              >
                Open triage queue <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </section>
          )}

          <section aria-labelledby="entry-title">
            <div className="section-head">
              <h2 id="entry-title">Potential corruption entry points</h2>
              <p className="muted">
                BLGF filings show appropriations and reported spending.
                Establishing misuse requires transaction records and evidence of
                delivery.
              </p>
            </div>
            <div className="checkpoints">
              <section className="risk-card">
                <div className="risk-card-top">
                  <span className="badge badge-warn">
                    <AlertTriangle size={12} aria-hidden="true" /> Recurring
                    underspend
                  </span>
                  <span className="risk-share">
                    {flaggedShare.toFixed(1)}% of assessable
                  </span>
                </div>
                <h3>Program implementation</h3>
                <strong>{digits.format(active.baseline)} LGUs</strong>
                <div className="micro-meter" aria-hidden="true">
                  <div
                    className="micro-meter-fill micro-meter-warn"
                    style={{ width: `${Math.min(100, flaggedShare)}%` }}
                  />
                </div>
                <p>
                  Spent less than half their program appropriation in both
                  years. To check for unsupported payments, match reported
                  activities to the work plan, vouchers and proof of delivery.
                </p>
                <a className="risk-cta" href={agenda(displayYear)}>
                  Review recurring gaps{" "}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              </section>

              <section className="risk-card">
                <div className="risk-card-top">
                  <span className="badge badge-info">
                    <Landmark size={12} aria-hidden="true" /> Unexpended trust
                    balance
                  </span>
                  <span className="risk-share">FY{displayYear} balance</span>
                </div>
                <h3>Year-end carryover</h3>
                <strong>{pesos.format(active.gap)}</strong>
                <p className="risk-exact">
                  {exactPesos.format(active.gap)} across{" "}
                  {digits.format(active.baseline)} LGUs
                </p>
                <p>
                  FY{displayYear} program appropriations above reported spending
                  across those {digits.format(active.baseline)} LGUs. A transfer
                  can be omitted or misdirected at year-end. Reconcile the gap
                  with outstanding obligations, transfer records and the special
                  trust fund ledger.
                </p>
                <a
                  className="risk-cta"
                  href={agenda(displayYear, { sort: "Program gap (PHP)" })}
                >
                  Inspect largest gaps{" "}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              </section>

              <section className="risk-card">
                <div className="risk-card-top">
                  <span className="badge badge-neutral">
                    <FileSearch size={12} aria-hidden="true" /> Audit exception
                  </span>
                  <span className="risk-share">
                    {unableShare.toFixed(1)}% of observed
                  </span>
                </div>
                <h3>Filing and reconciliation</h3>
                <strong>{digits.format(active.unable)} LGUs</strong>
                <div className="micro-meter" aria-hidden="true">
                  <div
                    className="micro-meter-fill"
                    style={{
                      width: `${Math.min(100, unableShare)}%`,
                      background: "#64748b",
                    }}
                  />
                </div>
                <p>
                  Could not be assessed for this pair of years. Inspect each
                  exclusion reason and obtain the original or corrected filing
                  to resolve gaps in oversight.
                </p>
                <a
                  className="risk-cta"
                  href={agenda(displayYear, { result: "Unable to assess" })}
                >
                  Inspect filing exceptions{" "}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              </section>
            </div>
          </section>

          <div className="overview-charts">
            <section className="chart-block">
              <div className="chart-head">
                <div>
                  <h2>Regional screening rates</h2>
                  <p>
                    {showAllRegions
                      ? `All ${active.regions.filter((r) => r.share !== null).length} regions ranked by share meeting the 50% rule.`
                      : "Five highest shares of assessable LGUs meeting the current 50% rule."}{" "}
                    Select a bar to open its regional agenda.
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
              <RegionalChart report={active} showAll={showAllRegions} />
              <details>
                <summary>
                  View counts for all {active.regions.length} regions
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
                            <a href={agenda(displayYear, { region: r.region })}>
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

            <section className="chart-block">
              <h2>Simulate a review rule</h2>
              <p>
                How would the hearing list change if the council reviewed every
                LGU spending below a different threshold in both years?
              </p>
              <fieldset className="threshold">
                <legend>Program spending threshold</legend>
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
              <div className="sim-impact">
                <div>
                  <span>Simulated agenda</span>
                  <strong>{digits.format(active.scenario)} LGUs</strong>
                </div>
                <div>
                  <span>Change vs 50% rule</span>
                  <strong>
                    {scenarioDelta === 0
                      ? "Baseline (0)"
                      : scenarioDelta > 0
                        ? `+${digits.format(scenarioDelta)} entering`
                        : `${digits.format(scenarioDelta)} leaving`}
                  </strong>
                </div>
                <div>
                  <span>Simulated gap covered</span>
                  <strong>{pesos.format(active.scenario_gap)}</strong>
                </div>
              </div>
              <BarChart
                height={165}
                layout="horizontal"
                hideLegend
                skipAnimation
                yAxis={[
                  {
                    scaleType: "band",
                    data: ["Current rule", `Scenario (${displayThreshold}%)`],
                    width: 108,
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
              <p aria-live="polite" className="sim-caption">
                <b>
                  {digits.format(active.scenario)} of{" "}
                  {digits.format(active.assessable)}
                </b>{" "}
                assessable LGUs would qualify.{" "}
                {active.changes.length ? (
                  <a href="#affected">
                    {digits.format(active.changes.length)} would{" "}
                    {displayThreshold > 50 ? "enter" : "leave"} the review list.
                  </a>
                ) : (
                  "The scenario matches the current agenda."
                )}
              </p>
            </section>
          </div>

          {active.changes.length > 0 && (
            <section id="affected" className="affected-panel">
              <div className="title-row">
                <div>
                  <h2>
                    LGUs that would {displayThreshold > 50 ? "enter" : "leave"}{" "}
                    review
                  </h2>
                  <p className="muted">
                    At a {displayThreshold}% cutoff in both years, these{" "}
                    {digits.format(active.changes.length)} LGUs shift relative
                    to the 50% baseline. Each brief retains the official 50%
                    screening result.
                  </p>
                </div>
                <span className="badge badge-info">
                  {digits.format(active.changes.length)} affected LGUs
                </span>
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
                          <Meter pct={r["Earlier %"]} cutoff={displayThreshold} />
                        </td>
                        <td className="numeric">
                          {r["Latest %"].toFixed(1)}%
                          <Meter pct={r["Latest %"]} cutoff={displayThreshold} />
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
            </section>
          )}

          {((active.sharp_declines_top && active.sharp_declines_top.length > 0) ||
            (active.spelling_splits && active.spelling_splits.length > 0)) && (
            <div className="pilot-grid">
              {active.sharp_declines_top &&
                active.sharp_declines_top.length > 0 && (
                  <section className="pilot-panel">
                    <div className="title-row">
                      <div>
                        <h2>
                          <TrendingDown size={18} aria-hidden="true" /> Sharp
                          single-year declines
                        </h2>
                        <p className="muted">
                          {digits.format(active.sharp_declines_count ?? 0)}{" "}
                          assessable LGUs spent ≥50% in FY{displayYear - 1} but
                          fell below 50% in FY{displayYear} (
                          {pesos.format(active.sharp_declines_gap ?? 0)} gap).
                          Refer any case for evidence review from its brief.
                        </p>
                      </div>
                      <a
                        className="btn"
                        href={agenda(displayYear, { decline: "true" })}
                      >
                        Inspect all{" "}
                        {digits.format(active.sharp_declines_count ?? 0)}{" "}
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </a>
                    </div>
                    <div className="table-scroll pilot-table">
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
                  </section>
                )}

              {active.spelling_splits && active.spelling_splits.length > 0 && (
                <section className="pilot-panel">
                  <div className="title-row">
                    <div>
                      <h2>
                        <GitCompareArrows size={18} aria-hidden="true" />{" "}
                        Potential spelling-split filings
                      </h2>
                      <p className="muted">
                        {active.spelling_splits.length} unmatched pairs in the
                        same province and LGU type with similar names across FY
                        {displayYear - 1} and FY{displayYear}. Both source
                        spellings are retained read-only.
                      </p>
                    </div>
                  </div>
                  <div className="table-scroll pilot-table">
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
                </section>
              )}
            </div>
          )}

          {active.trend?.length > 0 && (
            <section className="trend-panel">
              <div className="title-row">
                <div>
                  <h2>
                    <SlidersHorizontal size={18} aria-hidden="true" />{" "}
                    Multi-year national trajectory
                  </h2>
                  <p className="muted">
                    Assessable LGUs meeting the 50% two-year threshold across
                    all seven published review periods. Select any period to
                    inspect it above.
                  </p>
                </div>
                <div className="chip-row" aria-label="Switch review period">
                  {active.trend.map((pt) => (
                    <button
                      key={pt.year}
                      type="button"
                      className={
                        pt.year === year ? "chip chip-selected" : "chip"
                      }
                      aria-pressed={pt.year === year}
                      onClick={() => setYear(pt.year)}
                    >
                      {pt.period} · {digits.format(pt.meets)}
                    </button>
                  ))}
                </div>
              </div>
              <BarChart
                height={230}
                skipAnimation
                xAxis={[
                  {
                    scaleType: "band",
                    data: active.trend.map((pt) => pt.period),
                  },
                ]}
                yAxis={[{ label: "LGUs meeting rule" }]}
                series={[
                  {
                    data: active.trend.map((pt) => pt.meets),
                    label: "Meets review rule (LGUs)",
                    color: "#194ea8",
                  },
                ]}
                onItemClick={(_, item) => {
                  const chosen = active.trend[item.dataIndex];
                  if (chosen) setYear(chosen.year);
                }}
              />
            </section>
          )}

          <footer>
            Source · BLGF Local Disaster Risk Reduction and Management Fund
            filings, FY{displayYear - 1} and FY{displayYear}.{" "}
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
}: {
  report: Report;
  showAll: boolean;
}) {
  const validRegions = report.regions.filter((r) => r.share !== null);
  const shown = showAll ? validRegions : validRegions.slice(0, 5);
  return (
    <BarChart
      height={showAll ? Math.max(280, shown.length * 28) : 245}
      layout="horizontal"
      hideLegend
      skipAnimation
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
