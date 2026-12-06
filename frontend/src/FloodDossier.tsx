import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Printer,
  Plus,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { PageHeader } from "./components/ui/PageHeader";
import { AuthorityTag, UnavailableTag } from "./components/ui/StatusBadge";
import { agendaStore, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatInt, formatPct, formatPhp } from "./lib/format";
import { infrastructureHref, lastFloodDocketHref, useLocationState } from "./lib/router";
import type { CrossSourceContext } from "./lib/types";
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
    peer_q3_pct: number | null;
    peer_count: number | null;
    typeof_work: string | null;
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
  signal: string,
  varianceDays: number | null,
  awardRatioPct: number | null,
) {
  agendaStore.addNationalContract({
    contractId: contract.contract_id,
    fiscalYear: contract.fiscal_year,
    projectDescription: contract.project_description ?? contract.typeof_work ?? "Project description unavailable",
    location: [contract.municipality, contract.province].filter(Boolean).join(", ") || "Location unavailable",
    implementingOffice: contract.implementing_office ?? "Office unavailable",
    signal,
    contractCostPhp: contract.contract_cost,
    maxVarianceDays: varianceDays,
    awardRatioPct,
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
  const { typeof_work, peer_count, peer_q1_pct, peer_q3_pct, peer_fence_pct, award_ratio_pct } = price;
  const medianQuery = useQuery({
    queryKey: ["flood-peer-median", typeof_work, peer_count],
    queryFn: ({ signal }) => readPeerMedian(typeof_work!, peer_count!, signal),
    enabled: Boolean(typeof_work && peer_count),
  }, queryClient);
  const median = medianQuery.data ?? (medianQuery.isLoading ? undefined : null);

  const points = [
    { label: "Peer Q1", value: peer_q1_pct, kind: "peer" },
    { label: "Peer median", value: median, kind: "peer" },
    { label: "Peer Q3", value: peer_q3_pct, kind: "peer" },
    { label: "Peer outlier cutoff (Tukey fence)", value: peer_fence_pct, kind: "cutoff" },
    { label: "Contract Award / ABC", value: award_ratio_pct, kind: "contract" },
  ];
  const values = points.flatMap(({ value }) => value == null ? [] : [value]);
  const min = Math.floor((Math.min(100, ...values) - 1) / 5) * 5;
  const max = Math.ceil((Math.max(100, ...values) + 1) / 5) * 5;
  const position = (value: number) => `${(value - min) / (max - min) * 100}%`;

  return (
    <figure className="flood-peer-comparison brief-no-print">
      <figcaption>
        <strong>Award / ABC peer comparison</strong>
        <span>{typeof_work} · FY2021–FY2024 pooled · n={peer_count == null ? "unavailable" : formatInt(peer_count)}</span>
      </figcaption>
      <p className="flood-peer-reference-label">100% ABC reference</p>
      <dl className="flood-peer-values">
        {points.map(({ label, value, kind }) => (
          <div className="flood-peer-row" key={label}>
            <dt>{label}</dt>
            <dd>
              <span className="flood-peer-track" aria-hidden="true">
                <i className="flood-peer-reference" style={{ left: position(100) }} />
                {value != null && <i className={`flood-peer-dot is-${kind}`} style={{ left: position(value) }} />}
              </span>
              <strong>{value === undefined ? "Loading…" : pct(value)}</strong>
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

function ContractDossier({
  contractId,
  thresholdDays,
}: {
  contractId: string;
  thresholdDays: number;
}) {
  const { data: dossier, error, refetch } = useQuery({
    queryKey: queryKeys.floodDossier(contractId, thresholdDays),
    queryFn: ({ signal }) => fetchJson<ContractDossierData>(
      `/api/flood-contracts/${encodeURIComponent(contractId)}?threshold_days=${thresholdDays}`, signal,
    ),
  }, queryClient);
  const { nationalContracts } = useHearingAgenda();
  const inPacket = nationalContracts.some((item) => item.contractId === contractId);

  const backHref = lastFloodDocketHref();
  const back = (
    <a href={backHref} className="brief-back">
      <ArrowLeft size={15} aria-hidden="true" /> Back to Infrastructure Review
    </a>
  );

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
    contract: id, threshold_days: thresholdDays === 90 ? undefined : thresholdDays,
  });

  return (
    <article className="case-brief flood-dossier-page">
      <div className="brief-tools brief-no-print">
        {back}
        <div className="brief-tools-right">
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
          <Button
            type="button"
            size="sm"
            disabled={inPacket}
            onClick={() => addContractToPacket(contract, dossier.signal, schedule.max_variance_days, price.award_ratio_pct)}
          >
            <Plus aria-hidden="true" /> {inPacket ? "In National Review Packet" : "Add to National Review Packet"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => window.print()}
          >
            <Printer aria-hidden="true" /> Print 1-Page Dossier
          </Button>
        </div>
      </div>

      <PageHeader
        title={contract.contract_id}
        authority={<AuthorityTag>National DPWH</AuthorityTag>}
        period={`FY${contract.fiscal_year}`}
        badge={<span className={signalBadgeClass(dossier.signal)}>{dossier.signal}</span>}
        subtitle={
          <>
            <h2 className="flood-dossier-project">{contract.project_description ?? contract.typeof_work ?? "Project description unavailable"}</h2>
            <div className="flood-dossier-meta">
              <span><strong>Implementing office</strong> {implementingOffice}</span>
              <span><strong>Location</strong> {[contract.municipality, contract.province, contract.region].filter(Boolean).join(", ") || "Unavailable"}</span>
              <span><strong>Contractor</strong> {contract.contractor ?? "Unavailable"}</span>
              {contract.source_of_funds && <span><strong>Fund source</strong> {contract.source_of_funds}</span>}
            </div>
          </>
        }
      />

      <div className="brief-dossier flood-dossier-evidence">
        <section className="flood-findings" aria-label="Schedule and award findings">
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
                <dt>Schedule source ID</dt><dd className="mono">{schedule.source_global_id ?? "Unavailable"}</dd>
              </dl>
              {scheduleQuestion && <p className="brief-print-only">{scheduleQuestion}</p>}
              <p className="brief-no-print">Recorded against the original target. Confirm approved extensions and suspension orders.</p>
              {dossier.schedule_check.reason && <p>{dossier.schedule_check.reason}</p>}
            </section>
            <section className="flood-check-card">
              <div className="flood-check-head">
                <h2>Award / ABC finding</h2>
                <span className={priceFlagged == null ? "badge badge-neutral" : priceFlagged ? "badge badge-warn" : "badge badge-ok"}>
                  {priceFlagged == null ? "Unable to assess" : priceFlagged ? "Meets peer cutoff" : "Below peer cutoff"}
                </span>
              </div>
              <dl className="flood-kv">
                <dt>Approved budget (ABC)</dt><dd>{formatPhp(price.abc)}</dd>
                <dt>Recorded contract cost</dt><dd>{formatPhp(price.contract_cost)}</dd>
                <dt>Award / ABC</dt><dd>{pct(price.award_ratio_pct)}</dd>
                <dt>Peer cutoff (Q3 + 1.5·IQR)</dt><dd>{pct(price.peer_fence_pct)}</dd>
                <dt>Pooled work-type peers</dt><dd>{price.peer_count == null ? "Unavailable" : formatInt(price.peer_count)}</dd>
              </dl>
              {priceQuestion && <p className="brief-print-only">{priceQuestion}</p>}
              {dossier.price_check.reason && <p>{dossier.price_check.reason}</p>}
            </section>
          </div>
          {generalReview && dossier.review_questions.map((question) => (
            <p key={question} className="flood-general-review brief-print-only">{question}</p>
          ))}
          <p className="flood-dossier-payment" data-reason={payment.reason_code}><UnavailableTag>{payment.label}</UnavailableTag> {payment.detail} Verify payments against primary disbursement records.</p>
          {priceFlagged !== null && <PeerComparison price={price} />}
        </section>

        {dossier.cross_source_context && (
          <SnapshotComparison contract={contract} context={dossier.cross_source_context} />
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
          <div className="brief-provenance">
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

export default function FloodDossier({ contractId }: { contractId: string }) {
  const { search } = useLocationState();
  const thresholdDays = Number(
    new URLSearchParams(search).get("threshold_days") || 90,
  );
  return (
    <ContractDossier
      key={`${contractId}:${thresholdDays}`}
      contractId={contractId}
      thresholdDays={thresholdDays}
    />
  );
}
