import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowDownToLine,
  ArrowUpRight,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { PageHeader } from "./components/ui/PageHeader";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "./components/ui/StatePanel";
import { navigate, rememberFloodDocket, useLocationState } from "./lib/router";
import "./flood-contracts.css";

interface SensitivityRow {
  days: number;
  schedule_flagged: number;
  flagged_any: number;
}

interface FloodSummary {
  total_contracts: number;
  schedule_eligible: number;
  schedule_flagged: number;
  schedule_unassessable: number;
  price_eligible: number;
  price_flagged: number;
  price_unassessable: number;
  flagged_any: number;
  flagged_both: number;
  flagged_schedule_only: number;
  flagged_price_only: number;
  has_unassessable: number;
  one_day_contracts: number;
  total_flagged_cost: number;
  threshold_sensitivity: SensitivityRow[];
}

interface PortfolioAudit {
  flood_rows: number;
  distinct_contracts: number;
  pilot_rows: number;
  pilot_contracts: number;
  pilot_years: string;
  dpwh_total_rows: number;
  dpwh_nonzero_paid: number;
  dpwh_matched_contracts: number;
  flood_valid_coords: number;
  dpwh_valid_coords: number;
  flood_snapshot_date: string;
  dpwh_snapshot_date: string;
  one_day_diff_rows: number;
  schedule_exclusions: number;
  price_exclusions: {
    multi_source_rows: number;
    invalid_amounts: number;
    insufficient_peers_or_spread: number;
  };
}

interface PilotHighlight {
  office: string;
  total_contracts: number;
  flagged_contracts: number;
  flagged_ids: string[];
  demo_contract_id: string;
}

interface ContractRow {
  contract_id: string;
  fiscal_year: number;
  region: string | null;
  province: string | null;
  municipality: string | null;
  implementing_office: string | null;
  typeof_work: string | null;
  project_description: string | null;
  contractor: string | null;
  status: string | null;
  abc: number | null;
  contract_cost: number | null;
  max_variance_days: number | null;
  schedule_eligible: boolean;
  schedule_review: boolean;
  schedule_ineligible_reason: string | null;
  award_to_abc: number | null;
  peer_fence: number | null;
  price_peer_count: number | null;
  price_eligible: boolean;
  price_review: boolean;
  price_ineligible_reason: string | null;
  flagged_any: boolean;
  flagged_both: boolean;
  signal: string;
}

interface FloodResponse {
  threshold_days: number;
  summary: FloodSummary;
  portfolio_audit: PortfolioAudit;
  pilot_highlight: PilotHighlight;
  options: {
    regions: string[];
    offices: string[];
    years: number[];
    work_types: string[];
    thresholds: number[];
  };
  total: number;
  page: number;
  page_size: number;
  rows: ContractRow[];
}

const num = new Intl.NumberFormat("en-PH");
const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 2,
});
const compactPesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 2,
});

function signalBadgeClass(signal: string): string {
  if (signal === "Both rules") return "badge badge-danger";
  if (signal === "Schedule variance" || signal === "Price outlier")
    return "badge badge-warn";
  if (signal === "Outside rule") return "badge badge-ok";
  return "badge badge-neutral";
}

function pctShare(count: number, denom: number): string {
  if (!denom) return "0.0%";
  return ((100 * count) / denom).toFixed(1) + "%";
}

export default function FloodContracts() {
  const { search } = useLocationState();
  const [response, setResponse] = useState<{
    query: string;
    data: FloodResponse;
  }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState(false);

  const q = new URLSearchParams(search);
  q.delete("contract");
  const thresholdDays = Number(q.get("threshold_days") || 90);
  const currentReason = q.get("reason") || "flagged";
  const [searchInput, setSearchInput] = useState(() => q.get("q") ?? "");

  useEffect(() => {
    setSearchInput(new URLSearchParams(search).get("q") ?? "");
    rememberFloodDocket(search);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch("/api/flood-contracts" + search, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok)
          throw Error("Flood-control contract docket could not be loaded.");
        return r.json() as Promise<FloodResponse>;
      })
      .then((data) => {
        if (!controller.signal.aborted) setResponse({ query: search, data });
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [search, attempt]);

  const data = response?.data;
  const ready = response?.query === search && !error;
  const page = data?.page ?? Number(q.get("page") || 1);
  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.page_size))
    : 1;

  function change(key: string, value: string) {
    const next = new URLSearchParams(search);
    next.delete("contract");
    if (key !== "page") next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "region") next.delete("office");
    const url = next.size ? "?" + next : "";
    navigate("/flood-contracts" + url);
  }

  function applyOfficePilot(officeName: string) {
    const next = new URLSearchParams();
    next.set("office", officeName);
    next.set("reason", "flagged");
    if (thresholdDays !== 90)
      next.set("threshold_days", String(thresholdDays));
    navigate("/flood-contracts?" + next.toString());
  }

  const sensitivityMap = new Map(
    (data?.summary.threshold_sensitivity ?? []).map((row) => [
      row.days,
      row.schedule_flagged,
    ]),
  );

  const filterControls = (
    <>
      <label className="field">
        Find contract
        <input
          type="search"
          aria-label="Find contract"
          placeholder="Contract ID, office, town…"
          value={searchInput}
          onChange={(e) => {
            const val = e.target.value;
            setSearchInput(val);
            change("q", val);
          }}
        />
      </label>

      <label className="field">
        Schedule threshold
        <select
          aria-label="Schedule threshold"
          value={String(thresholdDays)}
          onChange={(e) => change("threshold_days", e.target.value)}
        >
          {[90, 60, 30].map((days) => {
            const cnt = sensitivityMap.get(days);
            return (
              <option key={days} value={String(days)}>
                {`> ${days} days${cnt !== undefined ? ` (${num.format(cnt)})` : ""}`}
              </option>
            );
          })}
        </select>
      </label>

      <label className="field">
        Region
        <select
          aria-label="Region"
          value={q.get("region") ?? ""}
          onChange={(e) => change("region", e.target.value)}
        >
          <option value="">All regions</option>
          {(data?.options.regions ?? []).map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        Implementing office
        <select
          aria-label="Implementing office"
          value={q.get("office") ?? ""}
          onChange={(e) => change("office", e.target.value)}
        >
          <option value="">All offices</option>
          {(data?.options.offices ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        Fiscal year
        <select
          aria-label="Fiscal year"
          value={q.get("year") ?? ""}
          onChange={(e) => change("year", e.target.value)}
        >
          <option value="">All years (FY2021–2024)</option>
          {(data?.options.years ?? [2021, 2022, 2023, 2024]).map((yr) => (
            <option key={yr} value={String(yr)}>
              FY {yr}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        Work type
        <select
          aria-label="Work type"
          value={q.get("typeof_work") ?? ""}
          onChange={(e) => change("typeof_work", e.target.value)}
        >
          <option value="">All work types</option>
          {(data?.options.work_types ?? []).map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        Order by
        <select
          aria-label="Order by"
          value={q.get("sort") ?? "variance_days"}
          onChange={(e) => change("sort", e.target.value)}
        >
          <option value="variance_days">Schedule variance (days)</option>
          <option value="award_ratio">Award / ABC ratio</option>
          <option value="contract_cost">Contract cost (PHP)</option>
          <option value="contract_id">Contract ID</option>
        </select>
      </label>
    </>
  );

  const activeChips: { key: string; label: string; value: string }[] = [];
  for (const [key, label] of [
    ["region", "Region"],
    ["office", "Office"],
    ["year", "Year"],
    ["typeof_work", "Work type"],
    ["q", "Search"],
  ] as const) {
    const val = q.get(key);
    if (val) activeChips.push({ key, label, value: val });
  }
  if (thresholdDays !== 90) {
    activeChips.push({
      key: "threshold_days",
      label: "Schedule threshold",
      value: `>${thresholdDays} days`,
    });
  }

  const audit = data?.portfolio_audit;
  const summary = data?.summary;
  const pilot = data?.pilot_highlight;

  const docketTitle =
    currentReason === "flagged"
      ? "Flagged contracts for desk review"
      : currentReason === "both"
        ? "Contracts meeting both schedule & price rules"
        : currentReason === "schedule"
          ? `Schedule variance (> ${thresholdDays} days)`
          : currentReason === "price"
            ? "Award-to-ABC price outliers"
            : currentReason === "unassessable"
              ? "Contracts with excluded or unavailable checks"
              : "All contracts in pilot scope";

  return (
    <section aria-label="Flood-control contract verification">
      <PageHeader
        title="Flood contracts"
        subtitle={
          <>
            <span>National DPWH infrastructure (GAA / Regular Infra)</span>
            <span>·</span>
            <span>FY2021–FY2024 historical extract</span>
            <span>·</span>
            <span>Separate from local LGU LDRRMF</span>
          </>
        }
        badge={
          <span className="badge badge-info">
            DPWH Snapshot {audit?.dpwh_snapshot_date ?? "2025-11-29"}
          </span>
        }
        actions={
          <>
            <a
              className="btn"
              href={
                "/flood-contracts?contract=" +
                encodeURIComponent(pilot?.demo_contract_id ?? "22GP0062") +
                (thresholdDays !== 90
                  ? "&threshold_days=" + thresholdDays
                  : "")
              }
            >
              Open pilot case ({pilot?.demo_contract_id ?? "22GP0062"})
            </a>
            {ready && (
              <Button asChild>
                <a href={"/api/flood-contracts.csv" + search}>
                  <ArrowDownToLine aria-hidden="true" /> Export filtered docket
                </a>
              </Button>
            )}
          </>
        }
      />

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => setAttempt((n) => n + 1)}
          extra={<a href="/flood-contracts">Reset filters</a>}
        />
      ) : !data || !ready || !summary || !audit || !pilot ? (
        <LoadingState label="Loading flood-control contract docket…" />
      ) : (
        <>
          <div className="summary-band" aria-label="Contract screening summary">
            <button
              type="button"
              className="summary-cell"
              onClick={() => change("reason", "flagged")}
            >
              <div className="summary-cell-top">
                <span className="summary-label">Flagged contracts</span>
                <ArrowUpRight
                  size={15}
                  className="summary-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="summary-value summary-value-warn">
                {num.format(summary.flagged_any)}
              </strong>
              <span className="summary-sub">
                {num.format(summary.flagged_schedule_only)} schedule ·{" "}
                {num.format(summary.flagged_price_only)} price ·{" "}
                {num.format(summary.flagged_both)} both ·{" "}
                {compactPesos.format(summary.total_flagged_cost)}
              </span>
            </button>

            <button
              type="button"
              className="summary-cell"
              onClick={() => change("reason", "schedule")}
            >
              <div className="summary-cell-top">
                <span className="summary-label">
                  Schedule variance (&gt;{thresholdDays}d)
                </span>
                <ArrowUpRight
                  size={15}
                  className="summary-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="summary-value">
                {num.format(summary.schedule_flagged)} of{" "}
                {num.format(summary.schedule_eligible)}
              </strong>
              <span className="summary-sub">
                {pctShare(summary.schedule_flagged, summary.schedule_eligible)}{" "}
                eligible · {num.format(summary.schedule_unassessable)} unassessable
              </span>
            </button>

            <button
              type="button"
              className="summary-cell"
              onClick={() => change("reason", "price")}
            >
              <div className="summary-cell-top">
                <span className="summary-label">
                  Price outlier (Q3 + 1.5·IQR)
                </span>
                <ArrowUpRight
                  size={15}
                  className="summary-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="summary-value">
                {num.format(summary.price_flagged)} of{" "}
                {num.format(summary.price_eligible)}
              </strong>
              <span className="summary-sub">
                {pctShare(summary.price_flagged, summary.price_eligible)}{" "}
                eligible · {num.format(summary.price_unassessable)} excluded
              </span>
            </button>

            <button
              type="button"
              className="summary-cell"
              onClick={() => applyOfficePilot(pilot.office)}
            >
              <div className="summary-cell-top">
                <span className="summary-label">Capiz 2nd DEO pilot</span>
                <ArrowUpRight
                  size={15}
                  className="summary-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong className="summary-value">
                {num.format(pilot.flagged_contracts)} of{" "}
                {num.format(pilot.total_contracts)}
              </strong>
              <span className="summary-sub">
                Filter office · Includes dual-flag {pilot.demo_contract_id}
              </span>
            </button>
          </div>

          <aside
            className="flood-caveat-strip"
            aria-label="Data provenance and limitations"
          >
            <div className="flood-caveat-head">
              <div>
                <strong>Historical national-contract screen only:</strong>{" "}
                Reflects {audit.pilot_years} records from BetterGov Flood Control
                (edited {audit.flood_snapshot_date}) and DPWH contracts (
                {audit.dpwh_snapshot_date}), not current field status or local
                LGU LDRRMF funds.{" "}
                <strong>DPWH amount_paid_php is ₱0</strong> across all{" "}
                {num.format(audit.dpwh_total_rows)} rows (unusable for
                expenditure claims), and{" "}
                <strong>{num.format(audit.one_day_diff_rows)}</strong>{" "}
                component rows show an exact 1-day completion difference
                (reporting artifact). Screening signals guide documentary requests
                and do not establish irregularity.
              </div>
            </div>

            <details className="flood-audit-details">
              <summary>
                Source join &amp; data-quality audit (
                {num.format(audit.flood_rows)} rows ·{" "}
                {num.format(audit.dpwh_matched_contracts)}/
                {num.format(audit.distinct_contracts)} DPWH match)
              </summary>
              <div className="flood-audit-grid">
                <div className="flood-audit-item">
                  <span>Component-to-contract join</span>
                  <strong>
                    {num.format(audit.flood_rows)} /{" "}
                    {num.format(audit.flood_rows)} rows
                  </strong>
                  <small>
                    {num.format(audit.distinct_contracts)} distinct contracts ·{" "}
                    {num.format(audit.pilot_contracts)} in {audit.pilot_years}
                  </small>
                </div>
                <div className="flood-audit-item">
                  <span>Validated map coordinates</span>
                  <strong>
                    {num.format(audit.dpwh_valid_coords)} /{" "}
                    {num.format(audit.distinct_contracts)} DPWH
                  </strong>
                  <small>
                    Original flood-file coords pass validation:{" "}
                    {num.format(audit.flood_valid_coords)} /{" "}
                    {num.format(audit.flood_rows)}
                  </small>
                </div>
                <div className="flood-audit-item">
                  <span>DPWH amount_paid_php field</span>
                  <strong>
                    {num.format(audit.dpwh_nonzero_paid)} non-zero rows
                  </strong>
                  <small>
                    ₱0 across all {num.format(audit.dpwh_total_rows)} rows
                    (upstream unavailable)
                  </small>
                </div>
                <div className="flood-audit-item">
                  <span>Price &amp; schedule exclusions</span>
                  <strong>
                    {num.format(
                      audit.price_exclusions.multi_source_rows +
                        audit.price_exclusions.insufficient_peers_or_spread +
                        audit.price_exclusions.invalid_amounts,
                    )}{" "}
                    price · {num.format(audit.schedule_exclusions)} sched
                  </strong>
                  <small>
                    {num.format(audit.price_exclusions.multi_source_rows)}{" "}
                    multi-row contracts ·{" "}
                    {num.format(
                      audit.price_exclusions.insufficient_peers_or_spread,
                    )}{" "}
                    in work types &lt;30 peers
                  </small>
                </div>
              </div>
            </details>
          </aside>

          <Dialog.Root open={sheet} onOpenChange={setSheet}>
            <Dialog.Trigger asChild>
              <button type="button" className="mobile-filter btn">
                <SlidersHorizontal size={15} aria-hidden="true" /> Docket
                filters
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="overlay" />
              <Dialog.Content aria-describedby={undefined} className="drawer">
                <div className="drawer-head">
                  <Dialog.Title>Docket filters</Dialog.Title>
                  <Dialog.Close
                    className="spotlight-close"
                    aria-label="Close filters"
                  >
                    <X size={15} />
                  </Dialog.Close>
                </div>
                {filterControls}
                {q.size > 0 && (
                  <a
                    className="filter-reset"
                    href="/flood-contracts"
                    onClick={() => setSheet(false)}
                  >
                    <RotateCcw size={14} aria-hidden="true" /> Reset filters
                  </a>
                )}
                <Dialog.Close asChild>
                  <Button>View docket</Button>
                </Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          <div
            className="filter-bar filter-bar-agenda filter-bar-flood"
            aria-label="Docket filters"
          >
            {filterControls}
            {q.size > 0 && (
              <div className="filter-bar-actions">
                <a className="filter-reset" href="/flood-contracts">
                  <RotateCcw size={14} aria-hidden="true" /> Reset filters
                </a>
              </div>
            )}
          </div>

          <div className="queue-bar" aria-label="Contract screening scope">
            <div
              className="segmented-tabs"
              role="group"
              aria-label="Contract review scope"
            >
              {[
                {
                  key: "flagged",
                  label: "Flagged",
                  count: summary.flagged_any,
                },
                {
                  key: "both",
                  label: "Both rules",
                  count: summary.flagged_both,
                },
                {
                  key: "schedule",
                  label: "Schedule",
                  count: summary.schedule_flagged,
                },
                {
                  key: "price",
                  label: "Price",
                  count: summary.price_flagged,
                },
                {
                  key: "unassessable",
                  label: "Unassessable",
                  count: summary.has_unassessable,
                },
                {
                  key: "all",
                  label: "All contracts",
                  count: summary.total_contracts,
                },
              ].map((tab) => {
                const active = currentReason === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    data-reason={tab.key}
                    className={
                      active ? "segmented-tab is-active" : "segmented-tab"
                    }
                    aria-pressed={active}
                    onClick={() => change("reason", tab.key)}
                  >
                    <span>{tab.label}</span>
                    <span className="segmented-count">
                      {num.format(tab.count)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="chip-row" aria-label="Active filters">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  className="chip"
                  onClick={() => change(chip.key, "")}
                >
                  {chip.label}: {chip.value}{" "}
                  <X size={13} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {data.total === 0 ? (
            <EmptyState
              message="No contracts match these filters."
              action={
                q.size > 0 ? (
                  <a className="btn" href="/flood-contracts">
                    Reset filters
                  </a>
                ) : undefined
              }
            />
          ) : (
            <div className="data-table-card">
              <div className="data-table-head">
                <h2>{docketTitle}</h2>
                <span className="data-table-meta">
                  {num.format(data.total)} contracts
                </span>
              </div>

              <div
                className="table-scroll"
                role="region"
                aria-label="Flood-control verification docket"
                tabIndex={0}
              >
                <table className="flood-docket-table">
                  <thead>
                    <tr>
                      <th>Contract &amp; office</th>
                      <th>Work type &amp; scope</th>
                      <th>Signal</th>
                      <th className="numeric">Variance</th>
                      <th className="numeric">Award / ABC</th>
                      <th className="numeric">Contract cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => {
                      const dossierHref =
                        "/flood-contracts?contract=" +
                        encodeURIComponent(row.contract_id) +
                        (thresholdDays !== 90
                          ? "&threshold_days=" + thresholdDays
                          : "");
                      return (
                        <tr key={row.contract_id}>
                          <td>
                            <a className="case-link" href={dossierHref}>
                              {row.contract_id}
                              <ArrowUpRight size={13} aria-hidden="true" />
                            </a>
                            <small className="flood-cell-sub">
                              FY {row.fiscal_year} ·{" "}
                              {row.implementing_office ?? "N/A"}
                            </small>
                            <small className="flood-cell-sub">
                              {[row.municipality, row.province, row.region]
                                .filter(Boolean)
                                .join(", ")}
                            </small>
                          </td>

                          <td>
                            <span
                              className="flood-work-title"
                              title={row.typeof_work ?? ""}
                            >
                              {row.typeof_work ?? "N/A"}
                            </span>
                            {row.project_description && (
                              <div
                                className="flood-desc-clamp"
                                title={row.project_description}
                              >
                                {row.project_description}
                              </div>
                            )}
                          </td>

                          <td>
                            <span className={signalBadgeClass(row.signal)}>
                              {row.signal}
                            </span>
                            {row.status && <small>{row.status}</small>}
                          </td>

                          <td className="numeric">
                            {row.max_variance_days == null ? (
                              <>
                                <strong>N/A</strong>
                                <small className="flood-cell-sub">
                                  {row.schedule_ineligible_reason ??
                                    "Unavailable"}
                                </small>
                              </>
                            ) : (
                              <>
                                <strong>
                                  {row.max_variance_days > 0 ? "+" : ""}
                                  {num.format(Math.round(row.max_variance_days))}{" "}
                                  d
                                </strong>
                                <small>
                                  {row.schedule_review
                                    ? `>${thresholdDays}d cutoff`
                                    : `≤${thresholdDays}d`}
                                </small>
                              </>
                            )}
                          </td>

                          <td className="numeric">
                            {row.award_to_abc == null ? (
                              <>
                                <strong>N/A</strong>
                                <small
                                  className="flood-cell-sub"
                                  title={row.price_ineligible_reason ?? "Excluded"}
                                >
                                  {row.price_ineligible_reason?.startsWith(
                                    "Multi-component",
                                  )
                                    ? "Multi-row · excluded"
                                    : row.price_ineligible_reason?.startsWith(
                                          "Insufficient peer",
                                        )
                                      ? "Peers <30 · excluded"
                                      : "Excluded"}
                                </small>
                              </>
                            ) : (
                              <>
                                <strong>
                                  {(row.award_to_abc * 100).toFixed(2)}%
                                </strong>
                                <small>
                                  {row.peer_fence != null
                                    ? `Cutoff ${(row.peer_fence * 100).toFixed(2)}%`
                                    : "Insufficient peers"}
                                </small>
                              </>
                            )}
                          </td>

                          <td className="numeric">
                            <strong>
                              {row.contract_cost == null
                                ? "N/A"
                                : pesos.format(row.contract_cost)}
                            </strong>
                            <small>
                              {row.abc == null
                                ? "ABC N/A"
                                : `ABC ${compactPesos.format(row.abc)}`}
                            </small>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="table-footer">
                <span>
                  Showing {(page - 1) * data.page_size + 1}–
                  {Math.min(page * data.page_size, data.total)} of{" "}
                  {num.format(data.total)} contracts
                </span>
                <div className="pager">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={page <= 1}
                    onClick={() => change("page", String(page - 1))}
                  >
                    Previous
                  </button>
                  <span>
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={page * data.page_size >= data.total}
                    onClick={() => change("page", String(page + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
