import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { BarChart } from "@mui/x-charts/BarChart";
import { Gauge, gaugeClasses } from "@mui/x-charts/Gauge";
import { PieChart } from "@mui/x-charts/PieChart";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  RotateCcw,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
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
  total_flagged_cost: number | null;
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
    unresolved_dpwh: number;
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

interface ContractDossierData {
  threshold_days: number;
  signal: string;
  contract: {
    contract_id: string;
    fiscal_year: number;
    region: string | null;
    province: string | null;
    municipality: string | null;
    implementing_office: string | null;
    typeof_work: string | null;
    project_id: string | null;
    project_description: string | null;
    contractor: string | null;
    source_of_funds: string | null;
    status: string | null;
    progress_pct: number | null;
    amount_paid_php: number | null;
    abc: number | null;
    contract_cost: number | null;
    latitude: number | null;
    longitude: number | null;
    has_valid_coords: number | null;
    has_valid_coords_dpwh: number | null;
    source_rows: number;
    pilot_source_rows: number;
    signal: string;
  };
  schedule: {
    eligible: boolean;
    flagged: boolean;
    threshold_days: number;
    start_date: string | null;
    target_date: string | null;
    actual_date: string | null;
    snapshot_date: string | null;
    max_variance_days: number | null;
    usable_component_rows: number;
    source_global_id: string | null;
    ineligible_reason: string | null;
  };
  price: {
    eligible: boolean;
    flagged: boolean;
    abc: number | null;
    contract_cost: number | null;
    award_ratio_pct: number | null;
    peer_fence_pct: number | null;
    peer_q1_pct: number | null;
    peer_q3_pct: number | null;
    peer_count: number | null;
    typeof_work: string | null;
    ineligible_reason: string | null;
  };
  components: {
    global_id: string;
    project_component_id: string | null;
    project_component_description: string | null;
    typeof_work: string | null;
    fiscal_year: number;
    start_date_iso: string | null;
    target_date_iso: string | null;
    actual_date_iso: string | null;
    snapshot_date_iso: string | null;
    variance_days: number | null;
    abc: number | null;
    contract_cost: number | null;
  }[];
  review_questions: string[];
  requested_records: string[];
  office_context: {
    office: string;
    total_contracts: number;
    flagged_contracts: number;
    position: number | null;
    prev_flagged_id: string | null;
    next_flagged_id: string | null;
  };
  citations: string[];
  caveats: string[];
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

function formatVariance(days: number | null): string {
  if (days == null) return "N/A";
  const rounded = Math.round(days);
  return `${rounded > 0 ? "+" : ""}${num.format(rounded)} d`;
}

function shortPriceExclusion(reason: string | null): string {
  if (!reason) return "Price excl.";
  if (reason.startsWith("Multi-component")) return "Multi-row excl.";
  if (reason.startsWith("Insufficient peer")) return "Peers <30";
  return "Price excl.";
}

function fallbackQuestions(row: ContractRow, thresholdDays: number): string[] {
  const qs: string[] = [];
  if (row.schedule_review && row.max_variance_days != null) {
    qs.push(
      `Recorded completion occurred ${num.format(Math.round(row.max_variance_days))} days after original target (>${thresholdDays}-day cutoff). Do approved time extensions or suspension orders explain this variance?`,
    );
  }
  if (row.price_review && row.award_to_abc != null && row.peer_fence != null) {
    qs.push(
      `Recorded award-to-ABC ratio (${(row.award_to_abc * 100).toFixed(2)}%) meets or exceeds the peer cutoff (${(row.peer_fence * 100).toFixed(2)}%). What accounts for the contract cost relative to posted ABC?`,
    );
  }
  if (qs.length === 0) {
    if (!row.schedule_eligible || !row.price_eligible) {
      qs.push(
        "One or more automated screening checks are unavailable in the historical extract. Verify missing dates, multi-component rows, or peer context in the primary file.",
      );
    } else {
      qs.push(
        `Within the ${thresholdDays}-day schedule cutoff and peer price cutoff. Retain baseline contract records for routine sampling.`,
      );
    }
  }
  return qs;
}

function fallbackRecords(row: ContractRow): string[] {
  const recs: string[] = [];
  if (row.schedule_review) {
    recs.push(
      "Certificate of Completion / Acceptance and statement of work accomplished",
      "Approved Time Extension(s), Suspension Orders, or Resume Orders",
    );
  }
  if (row.price_review) {
    recs.push(
      "Approved Budget for the Contract (ABC) breakdown for the exact scope",
      "Notice of Award, signed Contract Agreement, and any approved variation orders",
    );
  }
  if (recs.length === 0) {
    recs.push(
      "Project accomplishment report and complete contract profile from the District Engineering Office",
    );
  }
  return recs;
}

function buildRecordsRequestText(
  row: ContractRow,
  dossier: ContractDossierData | null,
  audit: PortfolioAudit,
  thresholdDays: number,
): string {
  const office = dossier?.contract.implementing_office ?? row.implementing_office ?? "Implementing Office";
  const location = [
    dossier?.contract.municipality ?? row.municipality,
    dossier?.contract.province ?? row.province,
    dossier?.contract.region ?? row.region,
  ]
    .filter(Boolean)
    .join(", ");
  const desc = dossier?.contract.project_description ?? row.project_description ?? row.typeof_work ?? "N/A";
  const targetDate = dossier?.schedule.target_date ?? "N/A";
  const actualDate = dossier?.schedule.actual_date ?? "N/A";
  const varianceDays = dossier?.schedule.max_variance_days ?? row.max_variance_days;
  const awardPct =
    dossier?.price.award_ratio_pct ??
    (row.award_to_abc != null ? row.award_to_abc * 100 : null);
  const fencePct =
    dossier?.price.peer_fence_pct ??
    (row.peer_fence != null ? row.peer_fence * 100 : null);
  const questions = dossier?.review_questions ?? fallbackQuestions(row, thresholdDays);
  const records = dossier?.requested_records ?? fallbackRecords(row);

  return [
    `DOCUMENTARY REVIEW REQUEST — NATIONAL DPWH FLOOD-CONTROL CONTRACT ${row.contract_id}`,
    `Implementing Office: ${office}`,
    `Fiscal Year: FY ${row.fiscal_year} | Location: ${location || "N/A"}`,
    `Project: ${desc}`,
    `Screening Signal: ${dossier?.signal ?? row.signal} (>${thresholdDays}d schedule cutoff; Q3+1.5*IQR price cutoff)`,
    "",
    "Source Record Summary (Historical Extracts):",
    `- Flood Control extract (${audit.flood_snapshot_date}) / DPWH snapshot (${audit.dpwh_snapshot_date})`,
    `- Target -> Actual completion: ${targetDate} -> ${actualDate} (${formatVariance(varianceDays)})`,
    `- ABC: ${row.abc != null ? pesos.format(row.abc) : "N/A"} | Contract Cost: ${row.contract_cost != null ? pesos.format(row.contract_cost) : "N/A"}`,
    `- Award / ABC: ${awardPct != null ? `${awardPct.toFixed(2)}%` : "N/A"}${fencePct != null ? ` (peer cutoff ${fencePct.toFixed(2)}%)` : ""}`,
    `- DPWH status: ${dossier?.contract.status ?? row.status ?? "N/A"} | amount_paid_php: ₱0 across all DB rows (unavailable)`,
    "",
    "Verification Questions:",
    ...questions.map((q) => `- ${q}`),
    "",
    "Requested Records:",
    ...records.map((r) => `- ${r}`),
    "",
    "Note: This request reflects automated screening of historical national DPWH records (separate from local LGU LDRRMF). Screening signals prioritize documentary review and do not establish fraud, overpricing, unauthorized delay, or current field conditions.",
  ].join("\n");
}

interface ContractReviewPanelProps {
  row: ContractRow;
  dossier: ContractDossierData | null;
  dossierLoading: boolean;
  dossierError: string;
  onRetryDossier: () => void;
  audit: PortfolioAudit;
  thresholdDays: number;
  copiedId: string | null;
  onCopyRequest: () => void;
  showTopBriefLink?: boolean;
}

function ContractReviewPanel({
  row,
  dossier,
  dossierLoading,
  dossierError,
  onRetryDossier,
  audit,
  thresholdDays,
  copiedId,
  onCopyRequest,
  showTopBriefLink = false,
}: ContractReviewPanelProps) {
  const signal = dossier?.signal ?? row.signal;
  const dossierHref =
    "/flood-contracts?contract=" +
    encodeURIComponent(row.contract_id) +
    (thresholdDays !== 90 ? "&threshold_days=" + thresholdDays : "");

  const contract = dossier?.contract;
  const location = [
    contract?.municipality ?? row.municipality,
    contract?.province ?? row.province,
    contract?.region ?? row.region,
  ]
    .filter(Boolean)
    .join(", ");

  const schedFlag = dossier ? dossier.schedule.flagged : row.schedule_review;
  const schedEligible = dossier ? dossier.schedule.eligible : row.schedule_eligible;
  const schedReason =
    dossier?.schedule.ineligible_reason ?? row.schedule_ineligible_reason;
  const varianceDays =
    dossier?.schedule.max_variance_days ?? row.max_variance_days;

  const priceFlag = dossier ? dossier.price.flagged : row.price_review;
  const priceEligible = dossier ? dossier.price.eligible : row.price_eligible;
  const priceReason =
    dossier?.price.ineligible_reason ?? row.price_ineligible_reason;
  const awardRatioPct =
    dossier?.price.award_ratio_pct ??
    (row.award_to_abc != null ? row.award_to_abc * 100 : null);
  const peerFencePct =
    dossier?.price.peer_fence_pct ??
    (row.peer_fence != null ? row.peer_fence * 100 : null);
  const peerCount = dossier?.price.peer_count ?? row.price_peer_count;

  const abc = contract?.abc ?? row.abc;
  const cost = contract?.contract_cost ?? row.contract_cost;
  const dpwhStatus = contract?.status ?? row.status ?? "N/A";
  const progressText =
    contract?.progress_pct != null
      ? ` (${contract.progress_pct.toFixed(0)}%)`
      : "";
  const workType = contract?.typeof_work ?? row.typeof_work ?? "N/A";
  const contractor = contract?.contractor ?? row.contractor ?? "N/A";
  const description =
    contract?.project_description ?? row.project_description ?? workType;

  const questions =
    dossier?.review_questions ?? fallbackQuestions(row, thresholdDays);
  const requestedRecords =
    dossier?.requested_records ?? fallbackRecords(row);

  const isCopied = copiedId === row.contract_id;

  return (
    <div className="flood-panel-body">
      <div className="flood-panel-head">
        <div className="flood-panel-eyebrow">
          <span>
            National DPWH · FY {row.fiscal_year} ·{" "}
            {contract?.implementing_office ?? row.implementing_office ?? "N/A"}
          </span>
          {showTopBriefLink && (
            <a
              className="flood-panel-top-link"
              href={dossierHref}
              aria-label={`Open full brief for ${row.contract_id}`}
            >
              Full brief <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          )}
        </div>
        <div className="flood-panel-title-row">
          <h2>{row.contract_id}</h2>
          <span className={signalBadgeClass(signal)}>{signal}</span>
        </div>
        <p className="flood-panel-desc" title={description}>
          {location ? `${location} — ` : ""}
          {description}
        </p>
      </div>

      {dossierError && (
        <div className="flood-panel-alert" role="status">
          <span>Detailed dates could not be fetched.</span>
          <button
            type="button"
            className="flood-inline-retry"
            onClick={onRetryDossier}
          >
            Retry
          </button>
        </div>
      )}

      <section className="flood-panel-section">
        <h3>Why this case appears</h3>
        <div className="flood-panel-reasons">
          {schedFlag ? (
            <p>
              <strong>Schedule (&gt;{thresholdDays}d):</strong>{" "}
              {dossier?.schedule.target_date && dossier?.schedule.actual_date
                ? `${dossier.schedule.target_date} → ${dossier.schedule.actual_date} (`
                : "Variance "}
              <strong>{formatVariance(varianceDays)}</strong>
              {dossier?.schedule.target_date && dossier?.schedule.actual_date
                ? ")"
                : ""}
              .
            </p>
          ) : !schedEligible && schedReason ? (
            <p>
              <strong>Schedule unavailable:</strong> {schedReason}.
            </p>
          ) : null}

          {priceFlag && awardRatioPct != null && peerFencePct != null ? (
            <p>
              <strong>Price ratio (Q3+1.5·IQR):</strong>{" "}
              <strong>{awardRatioPct.toFixed(2)}%</strong> vs{" "}
              {peerFencePct.toFixed(2)}% cutoff (
              {peerCount != null ? num.format(peerCount) : "0"} peers).
            </p>
          ) : !priceEligible && priceReason ? (
            <p>
              <strong>Price excluded:</strong> {priceReason}.
            </p>
          ) : null}

          {!schedFlag && !priceFlag && schedEligible && priceEligible && (
            <p>
              Within &gt;{thresholdDays}d schedule cutoff and peer price cutoff
              (included in all-contracts baseline).
            </p>
          )}
          <p className="flood-panel-disclaimer">
            Screening flags guide documentary review and do not establish fraud,
            overpricing, or unauthorized delay.
          </p>
        </div>
      </section>

      <section className="flood-panel-section">
        <h3>What the source records say</h3>
        <div className="flood-panel-gauges">
          <div className="flood-gauge-card">
            <span className="flood-gauge-label">Schedule variance</span>
            <Gauge
              width={86}
              height={44}
              startAngle={-105}
              endAngle={105}
              valueMin={0}
              valueMax={Math.max(
                thresholdDays * 2,
                varianceDays != null ? Math.abs(varianceDays) : thresholdDays,
              )}
              value={varianceDays != null ? Math.max(0, varianceDays) : null}
              cornerRadius="50%"
              text={
                varianceDays != null
                  ? formatVariance(varianceDays)
                  : "N/A"
              }
              sx={{
                [`& .${gaugeClasses.valueArc}`]: {
                  fill: schedFlag ? "#d97706" : "#059669",
                },
                [`& .${gaugeClasses.referenceArc}`]: {
                  fill: "#e5e7eb",
                },
                [`& .${gaugeClasses.valueText}`]: {
                  fontSize: 11.5,
                  fontWeight: 700,
                  fill: "#111827",
                },
              }}
            />
            <span className="flood-gauge-caption">
              {dossier?.schedule.target_date || dossier?.schedule.actual_date
                ? `${dossier.schedule.target_date ?? "N/A"} → ${dossier.schedule.actual_date ?? "N/A"}`
                : dossierLoading
                  ? "Loading dates…"
                  : (schedReason ? "Unavailable" : `Cutoff >${thresholdDays}d`)}
              {varianceDays === 1 ? " · 1d pattern" : ""}
            </span>
          </div>

          <div className="flood-gauge-card">
            <span className="flood-gauge-label">Award / ABC ratio</span>
            <Gauge
              width={86}
              height={44}
              startAngle={-105}
              endAngle={105}
              valueMin={80}
              valueMax={110}
              value={
                awardRatioPct != null
                  ? Math.min(110, Math.max(80, awardRatioPct))
                  : null
              }
              cornerRadius="50%"
              text={
                awardRatioPct != null ? `${awardRatioPct.toFixed(2)}%` : "Excl."
              }
              sx={{
                [`& .${gaugeClasses.valueArc}`]: {
                  fill: priceFlag ? "#d97706" : "#1d4ed8",
                },
                [`& .${gaugeClasses.referenceArc}`]: {
                  fill: "#e5e7eb",
                },
                [`& .${gaugeClasses.valueText}`]: {
                  fontSize: 11.5,
                  fontWeight: 700,
                  fill: "#111827",
                },
              }}
            />
            <span className="flood-gauge-caption">
              {awardRatioPct != null && peerFencePct != null
                ? `Cutoff ${peerFencePct.toFixed(2)}% · ${num.format(peerCount ?? 0)} peers`
                : shortPriceExclusion(priceReason)}
            </span>
          </div>
        </div>

        <dl className="flood-panel-kv">
          <div>
            <dt>ABC / Contract cost</dt>
            <dd>
              {abc == null ? "N/A" : pesos.format(abc)} /{" "}
              {cost == null ? "N/A" : pesos.format(cost)}
            </dd>
          </div>
          <div>
            <dt>DPWH status &amp; paid</dt>
            <dd>
              {dpwhStatus}
              {progressText} · Paid ₱0 (unavailable)
            </dd>
          </div>
          <div>
            <dt>Work type &amp; rows</dt>
            <dd>
              {workType}
              {dossier
                ? ` · ${num.format(dossier.components.length)} row${dossier.components.length === 1 ? "" : "s"}`
                : ""}
            </dd>
          </div>
          <div>
            <dt>Contractor</dt>
            <dd>{contractor}</dd>
          </div>
          {dossier && (
            <div>
              <dt>Office context</dt>
              <dd>
                {num.format(dossier.office_context.flagged_contracts)} of{" "}
                {num.format(dossier.office_context.total_contracts)} flagged
                {contract?.source_of_funds
                  ? ` · ${contract.source_of_funds}`
                  : ""}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section className="flood-panel-section">
        <h3>What needs verification</h3>
        <ul className="flood-panel-list">
          <li>
            Current project conditions require verification (historical{" "}
            {audit.flood_snapshot_date} / {audit.dpwh_snapshot_date} snapshots).
          </li>
          {questions.map((question, idx) => (
            <li key={idx}>{question}</li>
          ))}
          <li>
            Expenditure cannot be checked here: DPWH{" "}
            <code>amount_paid_php</code> is ₱0 across all rows.
          </li>
        </ul>
      </section>

      <section className="flood-panel-section">
        <h3>Next review action</h3>
        <ul className="flood-panel-records">
          {requestedRecords.map((rec, idx) => (
            <li key={idx}>
              <strong>Request:</strong> {rec}
            </li>
          ))}
        </ul>
        <div className="flood-panel-actions">
          <Button asChild size="sm">
            <a href={dossierHref}>
              Open full evidence brief{" "}
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </Button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onCopyRequest}
          >
            {isCopied ? (
              <>
                <Check size={14} aria-hidden="true" /> Copied request
              </>
            ) : (
              <>
                <Copy size={14} aria-hidden="true" /> Copy records request
              </>
            )}
          </button>
          <span className="sr-only" aria-live="polite">
            {isCopied
              ? `Copied records request for ${row.contract_id}`
              : ""}
          </span>
        </div>
      </section>
    </div>
  );
}

export default function FloodContracts() {
  const { search } = useLocationState();
  const [response, setResponse] = useState<{
    query: string;
    data: FloodResponse;
  }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const dossierCacheRef = useRef<Map<string, ContractDossierData>>(new Map());
  const [dossierState, setDossierState] = useState<{
    key: string;
    data: ContractDossierData | null;
    error: string;
  }>({ key: "", data: null, error: "" });
  const [dossierAttempt, setDossierAttempt] = useState(0);

  const q = new URLSearchParams(search);
  q.delete("contract");
  const thresholdDays = Number(q.get("threshold_days") || 90);
  const currentReason = q.get("reason") || "flagged";
  const currentSort = q.get("sort") || "variance_days";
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

  const activeRow =
    data?.rows.find((r) => r.contract_id === selectedId) ??
    data?.rows[0] ??
    null;

  const activeDossierKey = activeRow
    ? `${activeRow.contract_id}:${thresholdDays}`
    : "";

  useEffect(() => {
    if (!activeRow) return;
    const key = `${activeRow.contract_id}:${thresholdDays}`;
    const cached = dossierCacheRef.current.get(key);
    if (cached) {
      setDossierState({ key, data: cached, error: "" });
      return;
    }
    const controller = new AbortController();
    setDossierState((prev) =>
      prev.key === key ? { ...prev, error: "" } : { key, data: null, error: "" },
    );
    fetch(
      `/api/flood-contracts/${encodeURIComponent(activeRow.contract_id)}?threshold_days=${thresholdDays}`,
      { signal: controller.signal },
    )
      .then(async (res) => {
        if (!res.ok) throw Error("Contract detail could not be loaded.");
        return res.json() as Promise<ContractDossierData>;
      })
      .then((detail) => {
        if (controller.signal.aborted) return;
        dossierCacheRef.current.set(key, detail);
        setDossierState({ key, data: detail, error: "" });
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setDossierState({ key, data: null, error: err.message });
        }
      });
    return () => controller.abort();
  }, [activeRow?.contract_id, thresholdDays, dossierAttempt]);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 2200);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  function change(key: string, value: string, replace = false) {
    const next = new URLSearchParams(search);
    next.delete("contract");
    if (key !== "page") next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "region") next.delete("office");
    const url = next.size ? "?" + next : "";
    navigate("/flood-contracts" + url, replace);
  }

  function applyOfficePilot(officeName: string) {
    if (q.get("office") === officeName) {
      change("office", "");
      return;
    }
    const next = new URLSearchParams();
    next.set("office", officeName);
    next.set("reason", "flagged");
    if (thresholdDays !== 90) {
      next.set("threshold_days", String(thresholdDays));
    }
    navigate("/flood-contracts?" + next.toString());
  }

  function handleSelectContract(contractId: string) {
    setSelectedId(contractId);
    if (window.matchMedia("(max-width: 899px)").matches) {
      setMobileDetailOpen(true);
    }
  }

  async function handleCopyRequest(row: ContractRow, dossier: ContractDossierData | null) {
    if (!data) return;
    const text = buildRecordsRequestText(
      row,
      dossier,
      data.portfolio_audit,
      thresholdDays,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(row.contract_id);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedId(row.contract_id);
    }
  }

  const sensitivityMap = new Map(
    (data?.summary.threshold_sensitivity ?? []).map((row) => [
      row.days,
      row.schedule_flagged,
    ]),
  );

  const secondaryActiveCount = ["region", "year", "typeof_work"].filter((k) =>
    Boolean(q.get(k)),
  ).length;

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
      label: "Threshold",
      value: `>${thresholdDays}d`,
    });
  }

  const audit = data?.portfolio_audit;
  const summary = data?.summary;
  const pilot = data?.pilot_highlight;

  const docketTitle =
    currentReason === "flagged"
      ? "Flagged review queue"
      : currentReason === "both"
        ? "Both schedule & price rules"
        : currentReason === "schedule"
          ? `Schedule variance (> ${thresholdDays}d)`
          : currentReason === "price"
            ? "Award-to-ABC price outliers"
            : currentReason === "unassessable"
              ? "Excluded or unavailable checks"
              : "All contracts in scope";

  const activeDossier =
    dossierState.key === activeDossierKey ? dossierState.data : null;
  const dossierLoading =
    Boolean(activeRow) &&
    dossierState.key !== activeDossierKey &&
    !dossierState.error;
  const dossierError =
    dossierState.key === activeDossierKey ? dossierState.error : "";

  const isPilotActive = Boolean(pilot && q.get("office") === pilot.office);

  return (
    <section
      className="flood-workspace-page"
      aria-label="Flood contract review workspace"
    >
      <header className="flood-header">
        <div className="flood-header-main">
          <div className="flood-title-row">
            <h1>Flood contract review</h1>
            <span className="badge badge-info">National DPWH</span>
          </div>
          <p className="flood-subtitle">
            Choose a contract, check the evidence, and prepare a records
            request.
          </p>
        </div>

        <div className="flood-header-actions">
          <a
            className="btn btn-sm"
            href={
              "/flood-contracts?contract=" +
              encodeURIComponent(pilot?.demo_contract_id ?? "22GP0062") +
              (thresholdDays !== 90 ? "&threshold_days=" + thresholdDays : "")
            }
          >
            Open pilot case ({pilot?.demo_contract_id ?? "22GP0062"})
          </a>
          {data && (
            <Button asChild size="sm">
              <a href={"/api/flood-contracts.csv" + search}>
                <ArrowDownToLine size={14} aria-hidden="true" /> Export filtered
                docket
              </a>
            </Button>
          )}
        </div>
      </header>

      {error && !data ? (
        <ErrorState
          message={error}
          onRetry={() => setAttempt((n) => n + 1)}
          extra={<a href="/flood-contracts">Reset filters</a>}
        />
      ) : !data || !summary || !audit || !pilot ? (
        <LoadingState label="Loading flood-control contract docket…" />
      ) : (
        <>
          <div className="flood-meta-bar" aria-label="Coverage and snapshot metadata">
            <div className="flood-meta-text">
              <span>
                National DPWH (GAA / Regular Infra) — separate from local LGU
                LDRRMF
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {audit.pilot_years} ({num.format(audit.pilot_contracts)}{" "}
                contracts)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Snapshots: Flood {audit.flood_snapshot_date}, DPWH{" "}
                {audit.dpwh_snapshot_date}
              </span>
              <span aria-hidden="true">·</span>
              <span className="flood-verify-notice">
                Current project conditions require verification
              </span>
            </div>

            <button
              type="button"
              className="flood-method-trigger"
              onClick={() => setMethodOpen(true)}
            >
              <Info size={13} aria-hidden="true" /> Sources &amp; methodology
            </button>
          </div>

          <div className="flood-scope-row" aria-label="Contract screening scope">
            <div
              className="flood-scope-tabs"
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
                      active ? "flood-scope-tab is-active" : "flood-scope-tab"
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

            <div className="flood-scope-actions">
              <button
                type="button"
                className={
                  isPilotActive ? "flood-pilot-btn is-active" : "flood-pilot-btn"
                }
                aria-pressed={isPilotActive}
                onClick={() => applyOfficePilot(pilot.office)}
              >
                Capiz 2nd DEO pilot ({num.format(pilot.flagged_contracts)}/
                {num.format(pilot.total_contracts)})
              </button>
            </div>
          </div>

          <div className="flood-toolbar" aria-label="Docket filters">
            <label className="flood-tool-field flood-tool-search">
              Find contract
              <input
                type="search"
                aria-label="Find contract"
                placeholder="ID, office, town, contractor…"
                value={searchInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchInput(val);
                  change("q", val, true);
                }}
              />
            </label>

            <label className="flood-tool-field">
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

            <label className="flood-tool-field flood-tool-office">
              Implementing office
              <select
                aria-label="Implementing office"
                value={q.get("office") ?? ""}
                onChange={(e) => change("office", e.target.value)}
              >
                <option value="">All offices</option>
                {data.options.offices.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </label>

            <label className="flood-tool-field">
              Order by
              <select
                aria-label="Order by"
                value={currentSort}
                onChange={(e) => change("sort", e.target.value)}
              >
                <option value="variance_days">Schedule variance (days)</option>
                <option value="award_ratio">Award / ABC ratio</option>
                <option value="contract_cost">Contract cost (PHP)</option>
                <option value="contract_id">Contract ID</option>
              </select>
            </label>

            <div className="flood-tool-more">
              <button
                type="button"
                className={
                  moreFiltersOpen || secondaryActiveCount > 0
                    ? "btn btn-sm flood-more-btn is-open"
                    : "btn btn-sm flood-more-btn"
                }
                aria-expanded={moreFiltersOpen}
                aria-controls="flood-more-filters"
                onClick={() => setMoreFiltersOpen((open) => !open)}
              >
                <span>
                  More filters
                  {secondaryActiveCount > 0 ? ` (${secondaryActiveCount})` : ""}
                </span>
                {moreFiltersOpen ? (
                  <ChevronUp size={14} aria-hidden="true" />
                ) : (
                  <ChevronDown size={14} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {moreFiltersOpen && (
            <div
              id="flood-more-filters"
              className="flood-more-panel"
              role="region"
              aria-label="Secondary filters"
            >
              <label className="flood-tool-field">
                Region
                <select
                  aria-label="Region"
                  value={q.get("region") ?? ""}
                  onChange={(e) => change("region", e.target.value)}
                >
                  <option value="">All regions</option>
                  {data.options.regions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flood-tool-field">
                Fiscal year
                <select
                  aria-label="Fiscal year"
                  value={q.get("year") ?? ""}
                  onChange={(e) => change("year", e.target.value)}
                >
                  <option value="">All years (FY2021–2024)</option>
                  {data.options.years.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      FY {yr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flood-tool-field">
                Work type
                <select
                  aria-label="Work type"
                  value={q.get("typeof_work") ?? ""}
                  onChange={(e) => change("typeof_work", e.target.value)}
                >
                  <option value="">All work types</option>
                  {data.options.work_types.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </label>

              {q.size > 0 && (
                <div className="flood-more-reset">
                  <a className="filter-reset" href="/flood-contracts">
                    <RotateCcw size={13} aria-hidden="true" /> Reset filters
                  </a>
                </div>
              )}
            </div>
          )}

          {activeChips.length > 0 && (
            <div className="flood-chip-row" aria-label="Active filters">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  className="chip"
                  onClick={() => change(chip.key, "")}
                >
                  {chip.label}: {chip.value}{" "}
                  <X size={12} aria-hidden="true" />
                </button>
              ))}
              <a className="filter-reset" href="/flood-contracts">
                <RotateCcw size={12} aria-hidden="true" /> Reset
              </a>
            </div>
          )}

          {error ? (
            <ErrorState
              message={error}
              onRetry={() => setAttempt((n) => n + 1)}
              extra={<a href="/flood-contracts">Reset filters</a>}
            />
          ) : data.total === 0 ? (
            <EmptyState
              message="No contracts match these filters."
              action={
                q.size > 0 ? (
                  <a className="btn btn-sm" href="/flood-contracts">
                    Reset filters
                  </a>
                ) : undefined
              }
            />
          ) : (
            <div
              className={
                ready
                  ? "flood-workspace-split"
                  : "flood-workspace-split is-updating"
              }
              aria-busy={!ready}
            >
              <div className="flood-queue-pane">
                <div className="flood-queue-head">
                  <div className="flood-queue-title">
                    <h2>{docketTitle}</h2>
                    <span className="flood-queue-count">
                      {num.format(data.total)} contracts
                    </span>
                  </div>
                  <span className="flood-overlap-note">
                    {!ready
                      ? "Updating…"
                      : `${num.format(summary.flagged_schedule_only)} sched-only · ${num.format(summary.flagged_price_only)} price-only · ${num.format(summary.flagged_both)} both · ${summary.total_flagged_cost == null ? "Cost unavailable" : compactPesos.format(summary.total_flagged_cost)}`}
                  </span>
                </div>

                <div
                  className="table-scroll flood-queue-scroll"
                  role="region"
                  aria-label="Flood-control verification docket"
                  tabIndex={0}
                >
                  <table className="flood-queue-table">
                    <thead>
                      <tr>
                        <th>Contract &amp; screening</th>
                        <th className="numeric">Variance / Ratio</th>
                        <th className="numeric">Cost &amp; brief</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((row) => {
                        const isSelected =
                          activeRow?.contract_id === row.contract_id;
                        const dossierHref =
                          "/flood-contracts?contract=" +
                          encodeURIComponent(row.contract_id) +
                          (thresholdDays !== 90
                            ? "&threshold_days=" + thresholdDays
                            : "");
                        const location = [row.municipality, row.province]
                          .filter(Boolean)
                          .join(", ");
                        return (
                          <tr
                            key={row.contract_id}
                            className={isSelected ? "is-selected" : undefined}
                            onClick={() => handleSelectContract(row.contract_id)}
                          >
                            <td>
                              <div className="flood-row-top">
                                <button
                                  type="button"
                                  className="flood-row-trigger"
                                  aria-pressed={isSelected}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectContract(row.contract_id);
                                  }}
                                >
                                  {row.contract_id}
                                </button>
                                <span className={signalBadgeClass(row.signal)}>
                                  {row.signal}
                                </span>
                              </div>
                              <small className="flood-row-sub">
                                FY {row.fiscal_year} ·{" "}
                                {row.implementing_office ?? "N/A"}
                              </small>
                              <small className="flood-row-meta">
                                {[location, row.typeof_work]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </small>
                            </td>

                            <td className="numeric">
                              <strong
                                className={
                                  currentSort === "award_ratio"
                                    ? "flood-metric-secondary"
                                    : undefined
                                }
                                title={
                                  row.max_variance_days == null
                                    ? (row.schedule_ineligible_reason ??
                                      "Unavailable")
                                    : row.schedule_review
                                      ? `Exceeds >${thresholdDays}d cutoff`
                                      : `Within ≤${thresholdDays}d cutoff`
                                }
                              >
                                {row.max_variance_days == null
                                  ? "Sched N/A"
                                  : formatVariance(row.max_variance_days)}
                              </strong>
                              <small
                                className={
                                  currentSort === "award_ratio"
                                    ? "flood-metric-emphasis"
                                    : undefined
                                }
                                title={
                                  row.award_to_abc == null
                                    ? (row.price_ineligible_reason ?? "Excluded")
                                    : row.peer_fence != null
                                      ? `Peer cutoff ${(row.peer_fence * 100).toFixed(2)}%`
                                      : "Insufficient peers"
                                }
                              >
                                {row.award_to_abc == null
                                  ? shortPriceExclusion(
                                      row.price_ineligible_reason,
                                    )
                                  : `${(row.award_to_abc * 100).toFixed(2)}%`}
                              </small>
                            </td>

                            <td className="numeric">
                              <strong
                                title={
                                  row.contract_cost != null
                                    ? pesos.format(row.contract_cost)
                                    : ""
                                }
                              >
                                {row.contract_cost == null
                                  ? "N/A"
                                  : compactPesos.format(row.contract_cost)}
                              </strong>
                              <a
                                className="flood-row-brief"
                                href={dossierHref}
                                onClick={(e) => e.stopPropagation()}
                                aria-label={`Open full evidence brief for ${row.contract_id}`}
                              >
                                Brief{" "}
                                <ArrowUpRight size={12} aria-hidden="true" />
                              </a>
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

              {activeRow && (
                <aside
                  className="flood-detail-pane"
                  aria-label="Selected contract review"
                >
                  <ContractReviewPanel
                    row={activeRow}
                    dossier={activeDossier}
                    dossierLoading={dossierLoading}
                    dossierError={dossierError}
                    onRetryDossier={() => setDossierAttempt((n) => n + 1)}
                    audit={audit}
                    thresholdDays={thresholdDays}
                    copiedId={copiedId}
                    onCopyRequest={() =>
                      handleCopyRequest(activeRow, activeDossier)
                    }
                    showTopBriefLink
                  />
                </aside>
              )}
            </div>
          )}

          {summary.total_contracts > 0 && (
            <section
              className="visual-card-grid flood-analytics-grid"
              aria-label="Portfolio screening charts"
            >
              <div className="visual-card">
                <div className="visual-card-head">
                  <h2>Screening cohort mix</h2>
                  <span className="visual-card-meta">
                    {num.format(summary.total_contracts)} contracts in filter scope
                  </span>
                </div>
                <div className="visual-donut-layout">
                  <div className="chart-frame" style={{ flex: "0 0 auto" }}>
                    <PieChart
                      width={120}
                      height={120}
                      hideLegend
                      skipAnimation
                      margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
                      series={[
                        {
                          data: [
                            {
                              id: "schedule",
                              label: "Schedule-only",
                              value: summary.flagged_schedule_only,
                              color: "#d97706",
                            },
                            {
                              id: "price",
                              label: "Price-only",
                              value: summary.flagged_price_only,
                              color: "#1d4ed8",
                            },
                            {
                              id: "both",
                              label: "Both rules",
                              value: summary.flagged_both,
                              color: "#b91c1c",
                            },
                            {
                              id: "outside",
                              label: "Not flagged",
                              value: Math.max(
                                0,
                                summary.total_contracts - summary.flagged_any,
                              ),
                              color: "#cbd5e1",
                            },
                          ].filter((d) => d.value > 0),
                          innerRadius: 32,
                          outerRadius: 54,
                          paddingAngle: 2,
                          cornerRadius: 3,
                          highlightScope: { fade: "global", highlight: "item" },
                        },
                      ]}
                      onItemClick={(_, item) => {
                        const slices = [
                          {
                            reason: "schedule",
                            value: summary.flagged_schedule_only,
                          },
                          {
                            reason: "price",
                            value: summary.flagged_price_only,
                          },
                          {
                            reason: "both",
                            value: summary.flagged_both,
                          },
                          {
                            reason: "all",
                            value: Math.max(
                              0,
                              summary.total_contracts - summary.flagged_any,
                            ),
                          },
                        ].filter((s) => s.value > 0);
                        const chosen = slices[item.dataIndex];
                        if (chosen) change("reason", chosen.reason);
                      }}
                    />
                  </div>
                  <ul className="visual-donut-legend">
                    {[
                      {
                        label: "Schedule-only",
                        value: summary.flagged_schedule_only,
                        color: "#d97706",
                        reason: "schedule",
                      },
                      {
                        label: "Price-only",
                        value: summary.flagged_price_only,
                        color: "#1d4ed8",
                        reason: "price",
                      },
                      {
                        label: "Both rules",
                        value: summary.flagged_both,
                        color: "#b91c1c",
                        reason: "both",
                      },
                      {
                        label: "Not flagged",
                        value: Math.max(
                          0,
                          summary.total_contracts - summary.flagged_any,
                        ),
                        color: "#cbd5e1",
                        reason: "all",
                      },
                    ].map((row) => (
                      <li key={row.label}>
                        <span
                          className="visual-legend-dot"
                          style={{ backgroundColor: row.color }}
                        />
                        <button
                          type="button"
                          className="flood-legend-btn"
                          onClick={() => change("reason", row.reason)}
                        >
                          {row.label}
                        </button>
                        <strong>{num.format(row.value)}</strong>
                      </li>
                    ))}
                    <li>
                      <span
                        className="visual-legend-dot"
                        style={{ backgroundColor: "#64748b" }}
                      />
                      <button
                        type="button"
                        className="flood-legend-btn"
                        onClick={() => change("reason", "unassessable")}
                      >
                        Unassessable check (overlap)
                      </button>
                      <strong>{num.format(summary.has_unassessable)}</strong>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="visual-card">
                <div className="visual-card-head">
                  <h2>Schedule cutoff sensitivity</h2>
                  <span className="visual-card-meta">
                    Click bar to set threshold (&gt;30d / &gt;60d / &gt;90d)
                  </span>
                </div>
                <div className="chart-frame">
                  <BarChart
                    height={155}
                    borderRadius={4}
                    grid={{ horizontal: true }}
                    skipAnimation
                    xAxis={[
                      {
                        scaleType: "band",
                        data: summary.threshold_sensitivity.map(
                          (row) => `>${row.days}d`,
                        ),
                      },
                    ]}
                    yAxis={[{ label: "Contracts" }]}
                    series={[
                      {
                        data: summary.threshold_sensitivity.map(
                          (row) => row.schedule_flagged,
                        ),
                        label: "Schedule flagged",
                        color: "#1d4ed8",
                      },
                      {
                        data: summary.threshold_sensitivity.map(
                          (row) => row.flagged_any,
                        ),
                        label: "Any rule flagged",
                        color: "#93c5fd",
                      },
                    ]}
                    onItemClick={(_, item) => {
                      const chosen =
                        summary.threshold_sensitivity[item.dataIndex];
                      if (chosen) {
                        change("threshold_days", String(chosen.days));
                      }
                    }}
                  />
                </div>
              </div>
            </section>
          )}

          <Dialog.Root
            open={mobileDetailOpen && Boolean(activeRow)}
            onOpenChange={setMobileDetailOpen}
          >
            <Dialog.Portal>
              <Dialog.Overlay className="overlay" />
              <Dialog.Content
                className="flood-dialog flood-mobile-dialog"
                aria-describedby={undefined}
              >
                <div className="flood-dialog-head">
                  <Dialog.Title>
                    Contract review · {activeRow?.contract_id ?? ""}
                  </Dialog.Title>
                  <Dialog.Close
                    className="spotlight-close"
                    aria-label="Close contract review"
                  >
                    <X size={15} />
                  </Dialog.Close>
                </div>
                {activeRow && (
                  <ContractReviewPanel
                    row={activeRow}
                    dossier={activeDossier}
                    dossierLoading={dossierLoading}
                    dossierError={dossierError}
                    onRetryDossier={() => setDossierAttempt((n) => n + 1)}
                    audit={audit}
                    thresholdDays={thresholdDays}
                    copiedId={copiedId}
                    onCopyRequest={() =>
                      handleCopyRequest(activeRow, activeDossier)
                    }
                  />
                )}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          <Dialog.Root open={methodOpen} onOpenChange={setMethodOpen}>
            <Dialog.Portal>
              <Dialog.Overlay className="overlay" />
              <Dialog.Content
                className="flood-dialog flood-method-dialog"
                aria-describedby={undefined}
              >
                <div className="flood-dialog-head">
                  <Dialog.Title>Sources &amp; methodology</Dialog.Title>
                  <Dialog.Close
                    className="spotlight-close"
                    aria-label="Close sources and methodology"
                  >
                    <X size={15} />
                  </Dialog.Close>
                </div>

                <div className="flood-method-body">
                  <section className="flood-method-section">
                    <h3>Scope, snapshots &amp; local-vs-national boundary</h3>
                    <p>
                      This docket screens{" "}
                      <strong>
                        national DPWH infrastructure contracts (GAA / Regular
                        Infra)
                      </strong>
                      , a separate financial stream from local LGU LDRRMF
                      disaster funds and National Tax Allotments.
                    </p>
                    <p>
                      Records reflect historical {audit.pilot_years} extracts
                      from BetterGov Flood Control (edited{" "}
                      {audit.flood_snapshot_date}) and DPWH contracts (snapshot{" "}
                      {audit.dpwh_snapshot_date}).{" "}
                      <strong>
                        Current project conditions require verification.
                      </strong>{" "}
                      Screening signals guide documentary requests and do not
                      establish fraud, overpricing, or unauthorized delay.
                    </p>
                  </section>

                  <section className="flood-method-section">
                    <h3>
                      Screening rules, thresholds &amp; overlapping cohort counts
                    </h3>
                    <dl className="flood-method-kv">
                      <div>
                        <dt>Distinct flagged contracts</dt>
                        <dd>
                          <strong>{num.format(summary.flagged_any)}</strong> of{" "}
                          {num.format(summary.total_contracts)} (
                          {num.format(summary.flagged_schedule_only)}{" "}
                          schedule-only · {num.format(summary.flagged_price_only)}{" "}
                          price-only · {num.format(summary.flagged_both)} both ·{" "}
                          {summary.total_flagged_cost == null ? "Cost unavailable" : pesos.format(summary.total_flagged_cost) + " recorded pilot component cost"})
                        </dd>
                      </div>
                      <div>
                        <dt>Schedule screen (OCP R067)</dt>
                        <dd>
                          {num.format(summary.schedule_flagged)} of{" "}
                          {num.format(summary.schedule_eligible)} eligible (
                          {pctShare(
                            summary.schedule_flagged,
                            summary.schedule_eligible,
                          )}
                          ) at &gt;{thresholdDays} days;{" "}
                          {num.format(summary.schedule_unassessable)}{" "}
                          unassessable. Retrospective check on Completed
                          contracts with parseable start ≤ target and start ≤
                          actual ≤ snapshot (max component variance retained).
                        </dd>
                      </div>
                      <div>
                        <dt>Schedule cutoff sensitivity</dt>
                        <dd>
                          {summary.threshold_sensitivity
                            .map(
                              (row) =>
                                `>${row.days}d: ${num.format(row.schedule_flagged)} sched (${num.format(row.flagged_any)} any rule)`,
                            )
                            .join(" · ")}
                        </dd>
                      </div>
                      <div>
                        <dt>Price ratio screen (OCP R031)</dt>
                        <dd>
                          {num.format(summary.price_flagged)} of{" "}
                          {num.format(summary.price_eligible)} eligible (
                          {pctShare(
                            summary.price_flagged,
                            summary.price_eligible,
                          )}
                          ) at or above work-type Q3 + 1.5·IQR;{" "}
                          {num.format(summary.price_unassessable)} excluded.
                          Requires 1 flood source row across the full extract,
                          positive ABC and contract cost, ≥30 peers in work
                          type, and positive IQR.
                        </dd>
                      </div>
                    </dl>
                  </section>

                  <section className="flood-method-section">
                    <h3>Source joins, exclusions &amp; data-quality audit</h3>
                    <div className="flood-method-stat-grid">
                      <div className="visual-stat-tile">
                        <span>Component-to-contract join</span>
                        <strong>
                          {num.format(audit.flood_rows)} /{" "}
                          {num.format(audit.flood_rows)} rows
                        </strong>
                        <small>
                          {num.format(audit.dpwh_matched_contracts)} /{" "}
                          {num.format(audit.distinct_contracts)} DPWH match ·{" "}
                          {num.format(audit.pilot_contracts)} in{" "}
                          {audit.pilot_years}
                        </small>
                      </div>
                      <div className="visual-stat-tile">
                        <span>DPWH amount_paid_php field</span>
                        <strong>DPWH amount_paid_php is ₱0</strong>
                        <small>
                          {num.format(audit.dpwh_nonzero_paid)} non-zero across{" "}
                          {num.format(audit.dpwh_total_rows)} rows (unusable for
                          disbursement claims)
                        </small>
                      </div>
                      <div className="visual-stat-tile">
                        <span>1-day completion reporting artifact</span>
                        <strong>
                          {num.format(audit.one_day_diff_rows)} rows
                        </strong>
                        <small>
                          Exact 1-day completion difference (
                          {num.format(summary.one_day_contracts)} contracts in
                          current scope)
                        </small>
                      </div>
                      <div className="visual-stat-tile">
                        <span>Coords &amp; exclusions</span>
                        <strong>
                          {num.format(audit.schedule_exclusions)} sched ·{" "}
                          {num.format(
                            audit.price_exclusions.multi_source_rows +
                              audit.price_exclusions
                                .insufficient_peers_or_spread +
                              audit.price_exclusions.invalid_amounts +
                              audit.price_exclusions.unresolved_dpwh,
                          )}{" "}
                          price
                        </strong>
                        <small>
                          {num.format(audit.dpwh_valid_coords)} /{" "}
                          {num.format(audit.distinct_contracts)} DPWH valid
                          coords ({num.format(audit.flood_valid_coords)}{" "}
                          flood-file) ·{" "}
                          {num.format(audit.price_exclusions.multi_source_rows)}{" "}
                          multi-row ·{" "}
                          {num.format(
                            audit.price_exclusions.insufficient_peers_or_spread,
                          )}{" "}
                          peers &lt;30 ·{" "}
                          {num.format(audit.price_exclusions.invalid_amounts)}{" "}
                          invalid
                          {audit.price_exclusions.unresolved_dpwh > 0 &&
                            ` · ${num.format(audit.price_exclusions.unresolved_dpwh)} unresolved DPWH records`}
                        </small>
                      </div>
                    </div>
                  </section>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </>
      )}
    </section>
  );
}
