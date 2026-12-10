import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart } from "@mui/x-charts/BarChart";
import { PieChart } from "@mui/x-charts/PieChart";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileSignature,
  Info,
  Mountain,
  Printer,
  Plus,
} from "lucide-react";
import { actionToast } from "./components/ui/ActionToast";
import { Button } from "./components/ui/button";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { PageHeader } from "./components/ui/PageHeader";
import { AuthorityTag, UnavailableTag } from "./components/ui/StatusBadge";
import { SourceCitationPill } from "./components/ui/SourceCitationPill";
import { Tooltip } from "./components/ui/Tooltip";
import { ProjectImagery } from "./ProjectImagery";
import { agendaStore, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, HttpError, queryClient, queryKeys } from "./lib/api";
import { formatInt, formatPct, formatPhp } from "./lib/format";
import type { ProjectPhotoSummary } from "./lib/projectImagery";
import { hearingAgendaHref, infrastructureHref, lastFloodDocketHref, useLocationState } from "./lib/router";
import type { ContractHazardSiting, CrossSourceContext, StructuredPrompt } from "./lib/types";
import "./brief.css";
import "./flood-contracts.css";

type CheckAvailability = {
  flagged: boolean | null;
  status: "eligible" | "unavailable";
  reason: string | null;
};

export interface ContractAvailability {
  payment: { value_php: null; status: "source_unusable"; reason_code?: "DPWH_PAID_ALL_ZERO"; label: string; detail: string };
  schedule_check: CheckAvailability;
  price_check: CheckAvailability;
}

export interface ContractDossierData extends ContractAvailability {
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
    threshold_days: number;
    start_date: string | null;
    target_date: string | null;
    actual_date: string | null;
    snapshot_date: string | null;
    max_variance_days: number | null;
    usable_component_rows: number;
    source_global_id: string | null;
  };
  price: {
    abc: number | null;
    contract_cost: number | null;
    award_ratio_pct: number | null;
    peer_fence_pct: number | null;
    peer_q1_pct: number | null;
    peer_median_pct?: number | null;
    peer_q3_pct: number | null;
    peer_count: number | null;
    typeof_work: string | null;
    above_abc?: boolean;
    above_abc_note?: string | null;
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
  cross_source_context?: CrossSourceContext | null;
  hazard_siting?: ContractHazardSiting | null;
  photo_summary?: ProjectPhotoSummary | null;
  structured_questions: StructuredPrompt[];
  structured_requests: StructuredPrompt[];
  review_questions: string[];
  requested_records: string[];
  office_context: {
    office: string | null;
    total_contracts: number;
    flagged_contracts: number;
    position: number | null;
    prev_flagged_id: string | null;
    next_flagged_id: string | null;
  };
  citations: string[];
  caveats: string[];
}

export function signalBadgeClass(signal: string): string {
  if (signal === "Both rules") return "badge badge-danger";
  if (signal === "Schedule variance" || signal === "Price outlier") return "badge badge-warn";
  if (signal === "Outside rule") return "badge badge-ok";
  return "badge badge-neutral";
}

export function addContractToPacket(
  contract: Pick<ContractDossierData["contract"],
    "contract_id" | "fiscal_year" | "project_description" | "typeof_work" |
    "municipality" | "province" | "implementing_office" | "contract_cost">,
  screening: {
    signal: string;
    varianceDays: number | null;
    awardRatioPct: number | null;
    thresholdDays: number;
    dossier?: Pick<ContractDossierData, "structured_questions" | "structured_requests" | "citations">;
  },
) {
  agendaStore.addNationalContract({
    contractId: contract.contract_id,
    fiscalYear: contract.fiscal_year,
    projectDescription: contract.project_description ?? contract.typeof_work ?? "Project description unavailable",
    location: [contract.municipality, contract.province].filter(Boolean).join(", ") || "Location unavailable",
    implementingOffice: contract.implementing_office ?? "Office unavailable",
    signal: screening.signal,
    contractCostPhp: contract.contract_cost,
    maxVarianceDays: screening.varianceDays,
    awardRatioPct: screening.awardRatioPct,
    thresholdDays: screening.thresholdDays,
    recommendedQuestions: screening.dossier?.structured_questions,
    recommendedRequests: screening.dossier?.structured_requests,
    sources: screening.dossier?.citations,
  });
}

const pct = (value: number | null) => formatPct(value, 2);
const days = (value: number | null) => value == null ? "Unavailable" : `${value > 0 ? "+" : ""}${formatInt(value)} days`;

interface PeerPage {
  page_size: number;
  summary: { price_eligible: number };
  rows: { award_to_abc: number | null }[];
}

async function readPeerMedian(workType: string, peerCount: number, signal: AbortSignal) {
  const readPage = async (page: number): Promise<PeerPage> => {
    const params = new URLSearchParams({
      typeof_work: workType, reason: "all", sort: "award_ratio", page: String(page),
    });
    return fetchJson<PeerPage>(`/api/flood-contracts?${params}`, signal);
  };
  const first = await readPage(1);
  if (first.summary.price_eligible !== peerCount || first.page_size < 1) {
    throw new Error("Peer scope changed");
  }

  // For an eligible work type, the API sorts the pooled price peers before
  // contracts without usable ratios. Read just the pages with middle ranks.
  const middle = [Math.floor((peerCount - 1) / 2), Math.floor(peerCount / 2)];
  const pages = middle.map((index) => Math.floor(index / first.page_size) + 1);
  const firstMiddlePage = pages[0] === 1 ? Promise.resolve(first) : readPage(pages[0]);
  const secondMiddlePage = pages[0] === pages[1] ? firstMiddlePage : readPage(pages[1]);
  const [lower, upper] = await Promise.all([firstMiddlePage, secondMiddlePage]);
  const firstRatio = lower.rows[middle[0] % first.page_size]?.award_to_abc;
  const secondRatio = upper.rows[middle[1] % first.page_size]?.award_to_abc;
  if (firstRatio == null || secondRatio == null) throw new Error("Peer ratios unavailable");
  return (firstRatio + secondRatio) / 2 * 100;
}

function PeerComparison({ price }: { price: ContractDossierData["price"] }) {
  const { typeof_work, peer_count, peer_q1_pct, peer_median_pct, peer_q3_pct, peer_fence_pct, award_ratio_pct } = price;
  const medianQuery = useQuery({
    queryKey: ["flood-peer-median", typeof_work, peer_count],
    queryFn: ({ signal }) => readPeerMedian(typeof_work!, peer_count!, signal),
    enabled: Boolean(typeof_work && peer_count && peer_median_pct == null),
  }, queryClient);
  const median = peer_median_pct ?? medianQuery.data ?? (medianQuery.isLoading ? undefined : null);

  const points = [
    {
      label: "Lower typical peer (25th pct)",
      value: peer_q1_pct,
      kind: "peer",
      tip: "25% of similar projects were awarded at or below this share of their approved budget.",
    },
    {
      label: "Typical peer (median)",
      value: median,
      kind: "peer",
      tip: "The middle value across similar DPWH projects—half were awarded lower, half higher.",
    },
    {
      label: "Upper typical peer (75th pct)",
      value: peer_q3_pct,
      kind: "peer",
      tip: "75% of similar projects were awarded at or below this share of their approved budget.",
    },
    {
      label: "Outlier cutoff (high-price limit)",
      value: peer_fence_pct,
      kind: "cutoff",
      tip: "Statistical threshold (Q3 + 1.5 × spread). Contracts above this line are priced noticeably higher than peers.",
    },
    {
      label: "This contract (Award / ABC)",
      value: award_ratio_pct,
      kind: "contract",
      tip: "This contract's awarded price divided by its Approved Budget for the Contract (ABC).",
    },
  ];
  const values = points.flatMap(({ value }) => value == null ? [] : [value]);
  const min = Math.floor((Math.min(100, ...values) - 1) / 5) * 5;
  const max = Math.ceil((Math.max(100, ...values) + 1) / 5) * 5;
  const position = (value: number) => `${(value - min) / (max - min) * 100}%`;

  return (
    <figure className="flood-peer-comparison brief-no-print">
      <figcaption>
        <strong>Contract price vs. approved budget (peer comparison)</strong>
        <span>
          Compares winning price as a % of Approved Budget (ABC) against similar {typeof_work} projects (FY2021–FY2024, {peer_count == null ? "count unavailable" : `${formatInt(peer_count)} projects`}).
        </span>
      </figcaption>
      <p className="flood-peer-reference-label">100% = full approved budget (ABC)</p>
      <dl className="flood-peer-values">
        {points.map(({ label, value, kind, tip }) => (
          <div className="flood-peer-row" key={label}>
            <dt>
              <Tooltip content={tip}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "help" }}>
                  {label}
                  <Info size={12} aria-hidden="true" style={{ opacity: 0.6 }} />
                </span>
              </Tooltip>
            </dt>
            <dd>
              <span className="flood-peer-track" aria-hidden="true">
                <i className="flood-peer-reference" style={{ left: position(100) }} />
                {value != null && <i className={`flood-peer-dot is-${kind}`} style={{ left: position(value) }} />}
              </span>
              <strong>{value === undefined ? "—" : pct(value)}</strong>
            </dd>
          </div>
        ))}
      </dl>
      <div className="flood-peer-row flood-peer-axis" aria-hidden="true">
        <div className="flood-peer-axis-labels"><span>{min}%</span><span>{max}%</span></div>
      </div>
    </figure>
  );
}

function SnapshotComparison({ contract, context }: {
  contract: ContractDossierData["contract"];
  context: CrossSourceContext;
}) {
  const observations = [
    { source: "BetterGov DPWH extract", date: "2025-11-29", status: contract.status, progress: contract.progress_pct, link: null },
    {
      source: "DPWH Transparency", date: context.snapshot_date ?? "2026-11-02",
      status: context.status === "matched" ? context.latest_status : null,
      progress: context.status === "matched" ? context.latest_progress_pct : null,
      link: context.source_url,
    },
  ];
  return (
    <section className="brief-evidence-section brief-no-print flood-snapshots">
      <h2>DPWH Cross-Source Snapshot Check</h2>
      <p>{context.note}</p>
      <div className="brief-table-scroll" role="region" aria-label="DPWH source snapshots" tabIndex={0}>
        <table aria-label="DPWH source snapshots">
          <thead><tr><th scope="col">Source</th><th scope="col">Snapshot date</th><th scope="col">Recorded status</th><th scope="col">Recorded progress</th></tr></thead>
          <tbody>
            {observations.map(({ source, date, status, progress, link }) => (
              <tr key={source}>
                <th scope="row">{link ? <a href={link}>{source}</a> : source}</th>
                <td><time dateTime={date}>{date}</time></td>
                <td>{status ?? "Unavailable"}</td>
                <td>{formatPct(progress)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!context.source_url && (
        <p>
          <a href="https://lovethephilippines.com/open/files/2026-11-02/national/projects.parquet">
            DPWH Transparency snapshot via Love the Philippines
          </a> · 2026-11-02 · Parquet
        </p>
      )}
    </section>
  );
}

function hazardLevelLabel(level?: number | null) {
  if (level === 3) return "High (Var=3)";
  if (level === 2) return "Medium (Var=2)";
  if (level === 1) return "Low (Var=1)";
  if (level === 0) return "Outside mapped polygons";
  return "Unavailable";
}

function sitingBadgeClass(sitingClass: string) {
  if (sitingClass === "Inside High/Med Flood Zone" || sitingClass === "Inside Low Flood Zone") return "badge badge-ok";
  if (sitingClass === "Within 250m of Flood Zone" || sitingClass === "250m–500m from Flood Zone") return "badge badge-info";
  if (sitingClass === "Outside 500m of Mapped Flood Zone") return "badge badge-warn";
  return "badge badge-neutral";
}

function HazardSitingPanel({ siting }: { siting: ContractHazardSiting }) {
  return (
    <section className="brief-evidence-section brief-no-print" aria-label="Project NOAH flood siting context">
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <h2 style={{ margin: 0, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Mountain size={17} aria-hidden="true" /> Project NOAH Flood Siting Context
        </h2>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          <span className={sitingBadgeClass(siting.siting_class)}>{siting.siting_class}</span>
          {siting.noah_portal_url && (
            <a className="btn btn-sm" href={siting.noah_portal_url} target="_blank" rel="noreferrer">
              UP NOAH Studio <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
      <p style={{ marginTop: 8 }}>{siting.note}</p>
      {siting.status === "available" && (
        <dl className="brief-population-metrics">
          <div>
            <dt>Exact GPS point (100-yr Flood)</dt>
            <dd>{hazardLevelLabel(siting.flood_100yr_exact_level)}</dd>
          </div>
          <div>
            <dt>Within 250m buffer</dt>
            <dd>
              {hazardLevelLabel(siting.flood_100yr_buf250_level)}
              {siting.nearest_flood_m != null ? ` · Nearest: ${formatInt(Math.round(siting.nearest_flood_m))}m` : ""}
            </dd>
          </div>
          <div>
            <dt>Storm Surge SSA4 (&gt;5m)</dt>
            <dd>
              {siting.storm_surge_ssa4_exact_level == null
                ? "Inland / not mapped in SSA4"
                : siting.storm_surge_ssa4_exact_level > 0
                  ? hazardLevelLabel(siting.storm_surge_ssa4_exact_level)
                  : siting.storm_surge_ssa4_buf250_level && siting.storm_surge_ssa4_buf250_level > 0
                    ? `Within 250m (${hazardLevelLabel(siting.storm_surge_ssa4_buf250_level)})`
                    : "Outside mapped SSA4"}
            </dd>
          </div>
        </dl>
      )}
      {siting.source && (
        <div style={{ marginTop: 8 }}>
          <SourceCitationPill
            label="Source: UP NOAH (ODC-ODbL)"
            content={`${siting.source.label} — Spatial cross-check uses published DPWH WGS84 coordinates against 100-year flood and SSA4 polygons; verify site stationing against engineering plans.`}
          />
        </div>
      )}
    </section>
  );
}

function ContractDossier({
  contractId,
  thresholdDays,
  catalog,
}: {
  contractId: string;
  thresholdDays: number;
  catalog: string | null;
}) {
  const { data: dossier, error, refetch } = useQuery({
    queryKey: queryKeys.floodDossier(contractId, thresholdDays),
    queryFn: ({ signal }) => fetchJson<ContractDossierData>(
      `/api/flood-contracts/${encodeURIComponent(contractId)}?threshold_days=${thresholdDays}`, signal,
    ),
    retry: (failureCount, error) => !(error instanceof HttpError && error.status === 404) && failureCount < 1,
  }, queryClient);
  const { nationalContracts } = useHearingAgenda();
  const inPacket = nationalContracts.some((item) => item.contractId === contractId);

  useEffect(() => {
    if (!dossier) return;
    document.title = `${dossier.contract.contract_id} · Contract Evidence — TATAG-PONDO`;
  }, [dossier]);

  const backHref = catalog === null ? lastFloodDocketHref() : `/infrastructure${catalog ? `?${catalog}` : ""}`;
  const backLabel = catalog === null ? "Back to DPWH Flood Control Review" : "Back to Public Infrastructure";
  const back = (
    <a href={backHref} className="brief-back">
      <ArrowLeft size={15} aria-hidden="true" /> {backLabel}
    </a>
  );

  if (!dossier && error instanceof HttpError && error.status === 404) {
    return <PortfolioImagery contractId={contractId} backHref={backHref} backLabel={backLabel} />;
  }

  if (error) {
    return (
      <section className="case-brief">
        <div className="brief-tools brief-no-print">{back}</div>
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      </section>
    );
  }

  if (!dossier) {
    return (
      <section className="case-brief">
        <LoadingState label="Loading contract evidence dossier…" />
      </section>
    );
  }

  const { contract, schedule, price, components, payment, office_context: office } = dossier;
  const scheduleFlagged = dossier.schedule_check.flagged;
  const priceFlagged = dossier.price_check.flagged;
  const generalReview = !scheduleFlagged && !priceFlagged;
  const implementingOffice = contract.implementing_office ?? office.office ?? "the implementing office";
  // The dossier returns schedule questions and records before price requests.
  const scheduleQuestion = scheduleFlagged ? dossier.review_questions[0] : null;
  const priceQuestion = priceFlagged ? dossier.review_questions[scheduleFlagged ? 1 : 0] : null;
  const recordGroups = generalReview ? [
    { label: "Contract verification", records: dossier.requested_records },
  ] : [
    { label: "Schedule finding", records: scheduleFlagged ? dossier.requested_records.slice(0, 2) : [] },
    { label: "Award / ABC finding", records: priceFlagged ? dossier.requested_records.slice(scheduleFlagged ? 2 : 0) : [] },
  ];
  const neighborHref = (id: string) => infrastructureHref({
    contract: id, threshold_days: thresholdDays === 90 ? undefined : thresholdDays, catalog: catalog ?? undefined,
  });

  return (
    <article className="case-brief flood-dossier-page">
      <div className="brief-tools brief-no-print">
        {back}
        {office.position && (
          <div
            className="brief-triage-nav"
            aria-label="Flagged contracts in implementing office"
          >
            <span className="brief-queue-count">
              Office case {office.position} of {office.flagged_contracts}
            </span>
            {office.prev_flagged_id ? (
              <a
                className="btn btn-sm"
                aria-label="Previous flagged contract"
                href={neighborHref(office.prev_flagged_id)}
              >
                <ChevronLeft size={14} aria-hidden="true" /> Prev
              </a>
            ) : (
              <button type="button" className="btn btn-sm" disabled>
                <ChevronLeft size={14} aria-hidden="true" /> Prev
              </button>
            )}
            {office.next_flagged_id ? (
              <a
                className="btn btn-sm"
                aria-label="Next flagged contract"
                href={neighborHref(office.next_flagged_id)}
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
      </div>

      <PageHeader
        title={contract.project_description ?? contract.typeof_work ?? contract.contract_id}
        badge={<span className={signalBadgeClass(dossier.signal)}>{dossier.signal}</span>}
        subtitle={
          <>
            <div className="flood-header-context">
              <AuthorityTag>National DPWH</AuthorityTag>
              <span className="mono">{contract.contract_id}</span>
              <span>·</span>
              <span>FY{contract.fiscal_year}</span>
              {contract.typeof_work && (
                <>
                  <span>·</span>
                  <span>{contract.typeof_work}</span>
                </>
              )}
            </div>
            <div className="flood-dossier-meta">
              <span><strong>Implementing office</strong> {implementingOffice}</span>
              <span><strong>Location</strong> {[contract.municipality, contract.province, contract.region].filter(Boolean).join(", ") || "Unavailable"}</span>
              <span><strong>Contractor</strong> {contract.contractor ?? "Unavailable"}</span>
              {contract.source_of_funds && <span><strong>Fund source</strong> {contract.source_of_funds}</span>}
            </div>
          </>
        }
        actions={
          <div className="brief-tools-right brief-no-print">
            <Button
              type="button"
              size="sm"
              variant={inPacket ? "secondary" : "default"}
              aria-pressed={inPacket}
              onClick={() => {
                if (inPacket) {
                  agendaStore.removeNationalContract(contract.contract_id);
                  actionToast.show({
                    message: `Removed ${contract.contract_id} from Review Packet`,
                  });
                } else {
                  addContractToPacket(contract, {
                    signal: dossier.signal,
                    varianceDays: schedule.max_variance_days,
                    awardRatioPct: price.award_ratio_pct,
                    thresholdDays: dossier.threshold_days,
                    dossier,
                  });
                  actionToast.show({
                    message: `Added ${contract.contract_id} to Review Packet`,
                    tone: "ok",
                    action: {
                      label: "Undo",
                      onClick: () => agendaStore.removeNationalContract(contract.contract_id),
                    },
                  });
                }
              }}
            >
              {inPacket ? "In Review Packet ×" : <><Plus aria-hidden="true" /> Add to Review Packet</>}
            </Button>
            {inPacket && (
              <Button asChild variant="outline" size="sm">
                <a href={hearingAgendaHref("national")}>Open review packet</a>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => window.print()}
            >
              <Printer aria-hidden="true" /> Print
            </Button>
          </div>
        }
      />

      <section className="flood-glance-grid brief-no-print" aria-label="At a glance contract insights">
        <div className="surface flood-glance-card">
          <div className="flood-glance-top">
            <span className="flood-glance-label">Schedule variance</span>
            <span className={scheduleFlagged == null ? "badge badge-neutral" : scheduleFlagged ? "badge badge-warn" : "badge badge-ok"}>
              {scheduleFlagged == null ? "N/A" : scheduleFlagged ? `>${schedule.threshold_days}d` : `≤${schedule.threshold_days}d`}
            </span>
          </div>
          <strong className="flood-glance-value">{days(schedule.max_variance_days)}</strong>
          <span className="flood-glance-sub">
            Target {schedule.target_date ?? "—"} → Actual {schedule.actual_date ?? "—"}
          </span>
        </div>

        <div className="surface flood-glance-card">
          <div className="flood-glance-top">
            <span className="flood-glance-label">Contract cost vs. ABC</span>
            <span className={priceFlagged == null ? "badge badge-neutral" : priceFlagged ? "badge badge-warn" : "badge badge-ok"}>
              {priceFlagged == null ? "N/A" : priceFlagged ? "Outlier" : "Within range"}
            </span>
          </div>
          <strong className="flood-glance-value">{formatPhp(price.contract_cost)}</strong>
          <span className="flood-glance-sub">
            {pct(price.award_ratio_pct)} of {formatPhp(price.abc)} ABC
            {price.above_abc && !priceFlagged ? " · >100% ABC statutory check" : ""}
          </span>
        </div>

        <div className="surface flood-glance-card">
          <span className="flood-glance-label">DPWH status &amp; office</span>
          <strong className="flood-glance-value">
            {contract.status ?? "Unavailable"}
            {contract.progress_pct != null ? ` · ${contract.progress_pct.toFixed(0)}%` : ""}
          </strong>
          <span className="flood-glance-sub">
            {formatInt(office.flagged_contracts)} of {formatInt(office.total_contracts)} contracts flagged in DEO
          </span>
        </div>

        <div className="surface flood-glance-card">
          <span className="flood-glance-label">Payment &amp; disbursement</span>
          <strong className="flood-glance-value flood-payment-flag">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{payment.label}</span>
          </strong>
          <span className="flood-glance-sub">
            DPWH paid amount is ₱0 across snapshot; verify primary disbursements
          </span>
        </div>
      </section>

      <ProjectImagery
        contractId={contract.contract_id}
        latitude={contract.has_valid_coords_dpwh ? contract.latitude : null}
        longitude={contract.has_valid_coords_dpwh ? contract.longitude : null}
        startDate={schedule.start_date}
        actualDate={schedule.actual_date}
        photos={dossier.photo_summary}
      />

      {(() => {
        const startMs = schedule.start_date ? Date.parse(schedule.start_date) : NaN;
        const targetMs = schedule.target_date ? Date.parse(schedule.target_date) : NaN;
        const actualMs = schedule.actual_date ? Date.parse(schedule.actual_date) : NaN;
        const hasTimeline = Number.isFinite(startMs) && Number.isFinite(targetMs) && Number.isFinite(actualMs) && actualMs > startMs;
        const totalSpan = hasTimeline ? Math.max(1, actualMs - startMs, targetMs - startMs) : 1;
        const plannedPct = hasTimeline ? Math.max(8, Math.min(100, Math.round(((targetMs - startMs) / totalSpan) * 100))) : 50;
        const overrunPct = hasTimeline && actualMs > targetMs ? Math.max(6, 100 - plannedPct) : 0;

        const abcM = price.abc != null ? price.abc / 1_000_000 : null;
        const costM = price.contract_cost != null ? price.contract_cost / 1_000_000 : null;
        const unflaggedOffice = Math.max(0, office.total_contracts - office.flagged_contracts);

        return (
          <section className="flood-visual-deck brief-no-print" aria-label="Visual contract diagnostics">
            <div className="surface flood-chart-card">
              <div className="flood-chart-head">
                <h2>Schedule timeline &amp; overrun</h2>
                <span className={scheduleFlagged == null ? "badge badge-neutral" : scheduleFlagged ? "badge badge-warn" : "badge badge-ok"}>
                  {days(schedule.max_variance_days)}
                </span>
              </div>
              {hasTimeline ? (
                <div className="flood-gantt">
                  <div className="flood-gantt-track" aria-hidden="true">
                    <span className="flood-gantt-planned" style={{ width: `${plannedPct}%` }} />
                    {overrunPct > 0 && (
                      <span
                        className={`flood-gantt-overrun${scheduleFlagged ? " is-flagged" : ""}`}
                        style={{ width: `${overrunPct}%` }}
                      />
                    )}
                  </div>
                  <div className="flood-gantt-milestones">
                    <div>
                      <span>Start</span>
                      <strong>{schedule.start_date}</strong>
                    </div>
                    <div>
                      <span>Original target</span>
                      <strong>{schedule.target_date}</strong>
                    </div>
                    <div>
                      <span>Actual completion</span>
                      <strong>{schedule.actual_date}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 13 }}>Complete start/target/actual dates unavailable.</p>
              )}
              <p className="flood-card-check">
                <CheckSquare size={14} aria-hidden="true" />
                <span>Next check: confirm approved time extension or suspension order</span>
              </p>
            </div>

            <div className="surface flood-chart-card">
              <div className="flood-chart-head">
                <h2>Approved budget vs. contract cost</h2>
                <span className="flood-chart-meta">{pct(price.award_ratio_pct)} of ABC</span>
              </div>
              {abcM != null && costM != null ? (
                <div className="flood-chart-wrap">
                  <BarChart
                    height={165}
                    layout="horizontal"
                    skipAnimation
                    margin={{ top: 8, right: 24, bottom: 24, left: 105 }}
                    yAxis={[{ scaleType: "band", data: ["Approved (ABC)", "Contract cost"], width: 105 }]}
                    xAxis={[{ valueFormatter: (v: number) => `₱${v.toFixed(0)}M` }]}
                    series={[{
                      data: [abcM, costM],
                      color: "#18181b",
                      valueFormatter: (v: number | null) => (v == null ? "—" : `₱${v.toFixed(2)}M`),
                    }]}
                  />
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 13 }}>ABC or contract cost unavailable.</p>
              )}
              <p className="flood-card-check">
                <FileSignature size={14} aria-hidden="true" />
                <span>Next check: confirm signed award or variation order</span>
              </p>
            </div>

            <div className="surface flood-chart-card">
              <div className="flood-chart-head">
                <h2>Implementing office risk profile</h2>
                <span className="flood-chart-meta">{formatInt(office.total_contracts)} contracts</span>
              </div>
              <div className="flood-donut-row">
                <PieChart
                  width={144}
                  height={144}
                  hideLegend
                  skipAnimation
                  margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
                  series={[{
                    data: [
                      { id: "flagged", label: "Flagged", value: office.flagged_contracts, color: "#18181b" },
                      { id: "other", label: "Within rules", value: unflaggedOffice, color: "#d4d4d8" },
                    ],
                    innerRadius: 36,
                    outerRadius: 64,
                    paddingAngle: 2,
                    cornerRadius: 3,
                  }]}
                />
                <ul className="flood-donut-legend">
                  <li>
                    <i style={{ background: "#18181b" }} />
                    <div>
                      <span>Flagged in DEO</span>
                      <strong>{formatInt(office.flagged_contracts)} contracts</strong>
                    </div>
                  </li>
                  <li>
                    <i style={{ background: "#d4d4d8" }} />
                    <div>
                      <span>Within screening cutoffs</span>
                      <strong>{formatInt(unflaggedOffice)} contracts</strong>
                    </div>
                  </li>
                </ul>
              </div>
            </div>

            {priceFlagged !== null && (
              <div className="surface flood-chart-card">
                <PeerComparison price={price} />
              </div>
            )}
          </section>
        );
      })()}

      <div className="brief-dossier flood-dossier-evidence">
        <section className="flood-findings brief-print-only" aria-label="Schedule and award findings">
          <div className="flood-checks-grid">
            <section className="flood-check-card">
              <div className="flood-check-head">
                <h2>Schedule finding</h2>
                <span className={scheduleFlagged == null ? "badge badge-neutral" : scheduleFlagged ? "badge badge-warn" : "badge badge-ok"}>
                  {scheduleFlagged == null ? "Unable to assess" : scheduleFlagged ? `>${schedule.threshold_days} days` : `≤${schedule.threshold_days} days`}
                </span>
              </div>
              <dl className="flood-kv">
                <dt>Start</dt><dd>{schedule.start_date ?? "Unavailable"}</dd>
                <dt>Original target</dt><dd>{schedule.target_date ?? "Unavailable"}</dd>
                <dt>Actual completion</dt><dd>{schedule.actual_date ?? "Unavailable"}</dd>
                <dt>Variance vs original target</dt><dd>{days(schedule.max_variance_days)}</dd>
              </dl>
              {scheduleQuestion && <p className="brief-print-only">{scheduleQuestion}</p>}
              {dossier.schedule_check.reason && <p>{dossier.schedule_check.reason}</p>}
            </section>
            <section className="flood-check-card">
              <div className="flood-check-head">
                <h2>Price vs. budget finding</h2>
                <span className={priceFlagged == null ? "badge badge-neutral" : priceFlagged ? "badge badge-warn" : "badge badge-ok"}>
                  {priceFlagged == null ? "Unable to assess" : priceFlagged ? "Above peer cutoff" : "Within peer range"}
                </span>
              </div>
              <dl className="flood-kv">
                <dt>Approved budget (ABC)</dt><dd>{formatPhp(price.abc)}</dd>
                <dt>Recorded contract cost</dt><dd>{formatPhp(price.contract_cost)}</dd>
                <dt>Contract share of budget</dt><dd>{pct(price.award_ratio_pct)}</dd>
                <dt>High-price cutoff</dt><dd>{pct(price.peer_fence_pct)}</dd>
                <dt>Similar projects compared</dt><dd>{price.peer_count == null ? "Unavailable" : formatInt(price.peer_count)}</dd>
              </dl>
              {priceQuestion && <p className="brief-print-only">{priceQuestion}</p>}
              {dossier.price_check.reason && <p>{dossier.price_check.reason}</p>}
            </section>
          </div>
          {generalReview && dossier.review_questions.map((question) => (
            <p key={question} className="flood-general-review brief-print-only">{question}</p>
          ))}
          <p className="flood-dossier-payment"><strong>{payment.label}.</strong> {payment.detail}</p>
        </section>

        {dossier.cross_source_context && (
          <SnapshotComparison contract={contract} context={dossier.cross_source_context} />
        )}

        {dossier.hazard_siting && (
          <HazardSitingPanel siting={dossier.hazard_siting} />
        )}

        {price.above_abc_note && (
          <aside className="brief-split-callout brief-no-print" aria-label="Statutory award-to-ABC note">
            <strong>Statutory Award vs. ABC Check (RA 9184 §31 / RA 12009)</strong>
            <p>{price.above_abc_note}</p>
          </aside>
        )}

        <section className="brief-figures-body">
          <div className="brief-figures-head">
            <h2>Component and source evidence</h2>
            <p className="brief-rule">
              {formatInt(office.flagged_contracts)} of {formatInt(office.total_contracts)} contracts flagged in the implementing office’s FY2021–FY2024 portfolio.
              {contract.latitude != null && contract.longitude != null
                ? ` Published DPWH coordinates ${contract.latitude.toFixed(5)}, ${contract.longitude.toFixed(5)}.`
                : " DPWH coordinates unavailable."}
            </p>
            <p>
              <strong>DPWH status</strong> {contract.status ?? "Unavailable"}
              {contract.progress_pct != null && ` · ${contract.progress_pct.toFixed(0)}% recorded progress`}
            </p>
          </div>
          <div className="brief-table-scroll" role="region" aria-label="Flood-control component rows" tabIndex={0}>
            <table className="flood-comp-table" aria-label="Flood-control component rows">
              <thead>
                <tr>
                  <th scope="col">Component and global ID</th>
                  <th scope="col">Work type</th>
                  <th scope="col">Target / actual</th>
                  <th scope="col">Snapshot</th>
                  <th scope="col" className="numeric">Variance</th>
                  <th scope="col" className="numeric">ABC</th>
                  <th scope="col" className="numeric">Recorded cost</th>
                </tr>
              </thead>
              <tbody>
                {components.map((comp) => (
                  <tr key={comp.global_id}>
                    <td className="mono">
                      {comp.project_component_id && <strong>{comp.project_component_id}</strong>}
                      <span>{comp.global_id}</span>
                    </td>
                    <td>{comp.typeof_work ?? "Unavailable"}</td>
                    <td>
                      <span>{comp.target_date_iso ?? "Unavailable"}</span>
                      <span>{comp.actual_date_iso ?? "Unavailable"}</span>
                    </td>
                    <td>{comp.snapshot_date_iso ?? "Unavailable"}</td>
                    <td className="numeric">{days(comp.variance_days)}</td>
                    <td className="numeric">{formatPhp(comp.abc)}</td>
                    <td className="numeric">{formatPhp(comp.contract_cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </section>

        <section className="brief-evidence-section flood-dossier-requests">
          <div className="brief-no-print">
            <h2>Documentary review questions</h2>
            <ul className="flood-records-list">
              {dossier.review_questions.map((question) => <li key={question}>{question}</li>)}
            </ul>
          </div>
          <h2>Records requested from {implementingOffice}</h2>
          {recordGroups.filter(({ records }) => records.length).map(({ label, records }) => (
            <div key={label}>
              <h3>{label}</h3>
              <ul className="flood-records-list">
                {records.map((record) => <li key={record}>{record}</li>)}
              </ul>
            </div>
          ))}
        </section>

        <section className="brief-evidence-section flood-citations">
          <h2>Citations &amp; Methodological Caveats</h2>
          <details className="flood-citations-disclosure brief-no-print">
            <summary>Sources (BetterGov &amp; DPWH) and screening caveats</summary>
            <div className="flood-citations-body">
              <div>
                <h3>Source records</h3>
                <ul className="flood-records-list">
                  {dossier.citations.map((source) => <li key={source}>{source}</li>)}
                  <li>ICARE 2026 Policy Hackathon Open Data Repository (UP-NCPAG GRIT Labs) / BetterGov.PH &amp; DPWH.</li>
                </ul>
              </div>
              {dossier.caveats.filter((caveat) => !caveat.startsWith(payment.label)).length > 0 && (
                <div>
                  <h3>Methodological caveats</h3>
                  <ul className="flood-records-list">
                    {dossier.caveats
                      .filter((caveat) => !caveat.startsWith(payment.label))
                      .map((caveat) => <li key={caveat}>{caveat}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </details>
          <div className="brief-provenance brief-print-only">
            <div className="brief-sources">
              {dossier.citations.map((source) => <p key={source}>{source}</p>)}
              <p>Source repository · ICARE 2026 Policy Hackathon Open Data Repository (UP-NCPAG GRIT Labs) / BetterGov.PH &amp; DPWH.</p>
            </div>
            {dossier.caveats.filter((caveat) => !caveat.startsWith(payment.label)).map((caveat) => (
              <p key={caveat} className="flood-print-caption">{caveat}</p>
            ))}
          </div>
        </section>
      </div>
    </article>
  );
}

interface PortfolioImageryProject {
  contract_id: string;
  description: string | null;
  fiscal_year: number | null;
  status: string | null;
  region: string | null;
  province_norm: string | null;
  deo_name: string | null;
  latitude: number | null;
  longitude: number | null;
  start_date: string | null;
  actual_date: string | null;
  photo_summary: ProjectPhotoSummary | null;
}

function PortfolioImagery({ contractId, backHref, backLabel = "Back to DPWH portfolio" }: {
  contractId: string;
  backHref: string;
  backLabel?: string;
}) {
  const { data: project, error, refetch } = useQuery({
    queryKey: ["dpwh-portfolio-imagery", contractId],
    queryFn: ({ signal }) => fetchJson<PortfolioImageryProject>(
      `/api/flood-contracts/${encodeURIComponent(contractId)}/imagery`, signal,
    ),
  }, queryClient);

  useEffect(() => {
    if (project) document.title = `${project.contract_id} · Project Imagery — TATAG-PONDO`;
  }, [project]);

  return (
    <article className="case-brief flood-dossier-page">
      <div className="brief-tools">
        <a href={backHref} className="brief-back">
          <ArrowLeft size={15} aria-hidden="true" /> {backLabel}
        </a>
      </div>
      {error ? <ErrorState message={error.message} onRetry={() => void refetch()} /> : project ? (
        <>
          <PageHeader
            title={project.description ?? project.contract_id}
            badge={project.status && <span className="badge badge-neutral">{project.status}</span>}
            subtitle={[project.contract_id, project.fiscal_year && `FY${project.fiscal_year}`, project.deo_name, project.province_norm, project.region].filter(Boolean).join(" · ")}
          />
          <ProjectImagery
            contractId={project.contract_id}
            latitude={project.latitude}
            longitude={project.longitude}
            startDate={project.start_date}
            actualDate={project.actual_date}
            photos={project.photo_summary}
          />
        </>
      ) : <LoadingState label="Loading DPWH project imagery…" />}
    </article>
  );
}

export default function FloodDossier({ contractId }: { contractId: string }) {
  const { search } = useLocationState();
  const params = new URLSearchParams(search);
  if (params.get("view") === "active") {
    params.delete("contract");
    return <PortfolioImagery key={contractId} contractId={contractId} backHref={`/flood-contracts?${params}`} />;
  }
  const thresholdDays = Number(params.get("threshold_days") || 90);
  return (
    <ContractDossier
      key={`${contractId}:${thresholdDays}`}
      contractId={contractId}
      thresholdDays={thresholdDays}
      catalog={params.get("catalog")}
    />
  );
}
