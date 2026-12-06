import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Printer,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { lastFloodDocketHref, useLocationState } from "./lib/router";
import "./brief.css";
import "./flood-contracts.css";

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

function signalBadgeClass(signal: string): string {
  if (signal === "Both rules") return "badge badge-danger";
  if (signal === "Schedule variance" || signal === "Price outlier")
    return "badge badge-warn";
  if (signal === "Outside rule") return "badge badge-ok";
  return "badge badge-neutral";
}

function ContractDossier({
  contractId,
  thresholdDays,
}: {
  contractId: string;
  thresholdDays: number;
}) {
  const [dossier, setDossier] = useState<ContractDossierData | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    const params = new URLSearchParams({
      threshold_days: String(thresholdDays),
    });
    fetch(
      "/api/flood-contracts/" +
        encodeURIComponent(contractId) +
        "?" +
        params.toString(),
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(
            res.status === 404
              ? "This flood-control contract could not be found."
              : "The contract dossier could not be loaded.",
          );
        }
        return res.json() as Promise<ContractDossierData>;
      })
      .then((data) => {
        if (!controller.signal.aborted) setDossier(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [contractId, thresholdDays, attempt]);

  const backHref = lastFloodDocketHref();
  const back = (
    <a href={backHref} className="brief-back">
      <ArrowLeft size={15} aria-hidden="true" /> Back to flood contracts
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

  if (!dossier) {
    return (
      <section className="case-brief">
        <LoadingState label="Loading contract evidence dossier…" />
      </section>
    );
  }

  const { contract, schedule, price, components, office_context: office } =
    dossier;
  const flagged = schedule.flagged || price.flagged;
  const suffix =
    thresholdDays !== 90 ? `&threshold_days=${thresholdDays}` : "";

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
                  href={
                    "/flood-contracts?contract=" +
                    encodeURIComponent(office.prev_flagged_id) +
                    suffix
                  }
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
                  href={
                    "/flood-contracts?contract=" +
                    encodeURIComponent(office.next_flagged_id) +
                    suffix
                  }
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
            <Printer aria-hidden="true" /> Print dossier
          </Button>
        </div>
      </div>

      <header className="brief-title">
        <h1>{contract.contract_id}</h1>
        <p className="brief-subtitle">
          {contract.project_description ?? contract.typeof_work}
        </p>
        <div className="brief-period-row">
          <strong>FY {contract.fiscal_year}</strong>
          <span>·</span>
          <span>{contract.implementing_office}</span>
          <span>·</span>
          <span className={signalBadgeClass(dossier.signal)}>
            {dossier.signal}
          </span>
          <span className="badge badge-info">
            National DPWH (Historical Snapshot)
          </span>
        </div>
        <div className="flood-dossier-meta">
          <span>
            <strong>Location:</strong>{" "}
            {[contract.municipality, contract.province, contract.region]
              .filter(Boolean)
              .join(", ")}
          </span>
          <span>
            <strong>Contractor:</strong> {contract.contractor ?? "N/A"}
          </span>
          {contract.source_of_funds && (
            <span>
              <strong>Fund source:</strong> {contract.source_of_funds}
            </span>
          )}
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
              ? "Documentary review prompt (Project Monitoring Committee)"
              : "Contract screening summary"}
          </h2>
          {dossier.review_questions.map((question, idx) => (
            <p key={idx} className="brief-question-text">
              {question}
            </p>
          ))}
          <ul className="flood-records-list">
            {dossier.requested_records.map((rec, idx) => (
              <li key={idx}>
                <strong>Request:</strong> {rec}
              </li>
            ))}
          </ul>
        </section>

        <div className="brief-kpi-strip brief-no-print">
          <div className="brief-kpi">
            <span>Schedule variance</span>
            <strong>
              {schedule.max_variance_days == null
                ? "N/A"
                : `${schedule.max_variance_days > 0 ? "+" : ""}${num.format(Math.round(schedule.max_variance_days))} days`}
            </strong>
            <span style={{ marginTop: 4 }}>
              {schedule.target_date ?? "N/A"} → {schedule.actual_date ?? "N/A"}
            </span>
          </div>
          <div className="brief-kpi">
            <span>Award / ABC ratio</span>
            <strong>
              {price.award_ratio_pct == null
                ? "N/A"
                : `${price.award_ratio_pct.toFixed(2)}%`}
            </strong>
            <span style={{ marginTop: 4 }}>
              {price.peer_fence_pct == null
                ? "Peer cutoff N/A"
                : `Cutoff ${price.peer_fence_pct.toFixed(2)}% (${num.format(price.peer_count ?? 0)} peers)`}
            </span>
          </div>
          <div className="brief-kpi">
            <span>Recorded contract cost</span>
            <strong>
              {contract.contract_cost == null
                ? "N/A"
                : pesos.format(contract.contract_cost)}
            </strong>
            <span style={{ marginTop: 4 }}>
              ABC {contract.abc == null ? "N/A" : pesos.format(contract.abc)}
            </span>
          </div>
          <div className="brief-kpi">
            <span>DPWH status &amp; paid</span>
            <strong>
              {contract.status ?? "N/A"}
              {contract.progress_pct != null
                ? ` (${contract.progress_pct.toFixed(0)}%)`
                : ""}
            </strong>
            <span style={{ marginTop: 4 }}>
              Paid: ₱0 (field unavailable across DB)
            </span>
          </div>
        </div>

        {((schedule.eligible && schedule.max_variance_days != null) ||
          (price.eligible &&
            price.award_ratio_pct != null &&
            price.peer_fence_pct != null)) && (
          <div className="flood-dossier-charts brief-no-print">
            {schedule.eligible && schedule.max_variance_days != null && (
              <div className="flood-dossier-chart-card">
                <div className="visual-card-head">
                  <h2>Schedule vs desk-review cutoff</h2>
                  <span className="visual-card-meta">
                    Cutoff {schedule.threshold_days} days
                  </span>
                </div>
                <div className="chart-frame">
                  <BarChart
                    height={126}
                    layout="horizontal"
                    hideLegend
                    borderRadius={4}
                    grid={{ vertical: true }}
                    margin={{ left: 4, right: 18, top: 6, bottom: 20 }}
                    skipAnimation
                    yAxis={[
                      {
                        scaleType: "band",
                        data: [
                          "Actual variance",
                          `Cutoff (${schedule.threshold_days}d)`,
                        ],
                        width: 110,
                      },
                    ]}
                    xAxis={[
                      {
                        min: Math.min(0, Math.round(schedule.max_variance_days)),
                        label: "Days",
                      },
                    ]}
                    series={[
                      {
                        data: [
                          Math.round(schedule.max_variance_days),
                          schedule.threshold_days,
                        ],
                        color: schedule.flagged ? "#d97706" : "#059669",
                        valueFormatter: (v) =>
                          v == null ? "N/A" : `${num.format(v)} days`,
                      },
                    ]}
                  >
                    <ChartsReferenceLine
                      x={schedule.threshold_days}
                      lineStyle={{ stroke: "#b45309", strokeDasharray: "4 4" }}
                    />
                  </BarChart>
                </div>
              </div>
            )}

            {price.eligible &&
              price.award_ratio_pct != null &&
              price.peer_fence_pct != null && (
                <div className="flood-dossier-chart-card">
                  <div className="visual-card-head">
                    <h2>Award ratio vs peer distribution</h2>
                    <span className="visual-card-meta">
                      {num.format(price.peer_count ?? 0)} peers
                    </span>
                  </div>
                  <div className="chart-frame">
                    {(() => {
                      const points: { label: string; value: number }[] = [];
                      if (price.peer_q1_pct != null) {
                        points.push({
                          label: "Peer Q1",
                          value: Number(price.peer_q1_pct.toFixed(2)),
                        });
                      }
                      if (price.peer_q3_pct != null) {
                        points.push({
                          label: "Peer Q3",
                          value: Number(price.peer_q3_pct.toFixed(2)),
                        });
                      }
                      points.push(
                        {
                          label: "Cutoff",
                          value: Number(price.peer_fence_pct.toFixed(2)),
                        },
                        {
                          label: "This contract",
                          value: Number(price.award_ratio_pct.toFixed(2)),
                        },
                      );
                      const minVal = Math.max(
                        0,
                        Math.floor(Math.min(...points.map((p) => p.value)) - 3),
                      );
                      return (
                        <BarChart
                          height={146}
                          layout="horizontal"
                          hideLegend
                          borderRadius={4}
                          grid={{ vertical: true }}
                          margin={{ left: 4, right: 18, top: 6, bottom: 20 }}
                          skipAnimation
                          yAxis={[
                            {
                              scaleType: "band",
                              data: points.map((p) => p.label),
                              width: 96,
                            },
                          ]}
                          xAxis={[{ min: minVal, label: "Award / ABC (%)" }]}
                          series={[
                            {
                              data: points.map((p) => p.value),
                              color: price.flagged ? "#d97706" : "#1d4ed8",
                              valueFormatter: (v) =>
                                v == null ? "N/A" : `${v.toFixed(2)}%`,
                            },
                          ]}
                        >
                          <ChartsReferenceLine
                            x={Number(price.peer_fence_pct.toFixed(2))}
                            lineStyle={{
                              stroke: "#b45309",
                              strokeDasharray: "4 4",
                            }}
                          />
                        </BarChart>
                      );
                    })()}
                  </div>
                </div>
              )}
          </div>
        )}

        <div className="flood-checks-grid">
          <section
            className="flood-check-card"
            aria-label="Schedule check (OCP R067 adaptation)"
          >
            <div className="flood-check-head">
              <h2>Schedule screen (OCP R067)</h2>
              <span
                className={
                  !schedule.eligible
                    ? "badge badge-neutral"
                    : schedule.flagged
                      ? "badge badge-warn"
                      : "badge badge-ok"
                }
              >
                {!schedule.eligible
                  ? "Unable to assess"
                  : schedule.flagged
                    ? `>${schedule.threshold_days} days`
                    : `≤${schedule.threshold_days} days`}
              </span>
            </div>
            <dl className="flood-kv">
              <dt>Start date</dt>
              <dd>{schedule.start_date ?? "N/A"}</dd>
              <dt>Original target</dt>
              <dd>{schedule.target_date ?? "N/A"}</dd>
              <dt>Actual completion</dt>
              <dd>{schedule.actual_date ?? "N/A"}</dd>
              <dt>Variance (max component)</dt>
              <dd>
                {schedule.max_variance_days == null
                  ? "N/A"
                  : `${schedule.max_variance_days > 0 ? "+" : ""}${num.format(Math.round(schedule.max_variance_days))} days`}
              </dd>
              <dt>Schedule source ID</dt>
              <dd className="mono">{schedule.source_global_id ?? "N/A"}</dd>
            </dl>
            {schedule.ineligible_reason && (
              <p className="flood-ineligible-note">
                {schedule.ineligible_reason}
              </p>
            )}
          </section>

          <section
            className="flood-check-card"
            aria-label="Price check (OCP R031 proxy)"
          >
            <div className="flood-check-head">
              <h2>Price ratio screen (OCP R031)</h2>
              <span
                className={
                  !price.eligible
                    ? "badge badge-neutral"
                    : price.flagged
                      ? "badge badge-warn"
                      : "badge badge-ok"
                }
              >
                {!price.eligible
                  ? "Excluded"
                  : price.flagged
                    ? "Above cutoff"
                    : "Within peers"}
              </span>
            </div>
            <dl className="flood-kv">
              <dt>Approved Budget (ABC)</dt>
              <dd>{price.abc == null ? "N/A" : pesos.format(price.abc)}</dd>
              <dt>Recorded contract cost</dt>
              <dd>
                {price.contract_cost == null
                  ? "N/A"
                  : pesos.format(price.contract_cost)}
              </dd>
              <dt>Award / ABC ratio</dt>
              <dd>
                {price.award_ratio_pct == null
                  ? "N/A"
                  : `${price.award_ratio_pct.toFixed(2)}%`}
              </dd>
              <dt>Peer cutoff (Q3 + 1.5·IQR)</dt>
              <dd>
                {price.peer_fence_pct == null
                  ? "N/A"
                  : `${price.peer_fence_pct.toFixed(2)}%`}
              </dd>
              <dt>Work-type peer count</dt>
              <dd>
                {price.peer_count == null
                  ? "N/A"
                  : `${num.format(price.peer_count)} (${price.typeof_work})`}
              </dd>
            </dl>
            {price.ineligible_reason && (
              <p className="flood-ineligible-note">
                {price.ineligible_reason}
              </p>
            )}
          </section>
        </div>

        <section className="brief-figures-body">
          <div className="brief-figures-head">
            <h2>Source component record(s) &amp; location check</h2>
            <p className="brief-rule">
              Implementing office portfolio: {num.format(office.total_contracts)}{" "}
              contracts in FY2021–2024 pilot (
              {num.format(office.flagged_contracts)} flagged). Joined DPWH
              coordinates:{" "}
              {contract.latitude != null && contract.longitude != null
                ? `${contract.latitude.toFixed(5)}, ${contract.longitude.toFixed(5)} (DPWH valid=${contract.has_valid_coords_dpwh ?? 0}; original flood-file valid=${contract.has_valid_coords ?? 0}).`
                : "Unavailable."}
            </p>
          </div>
          <div
            className="brief-table-scroll"
            role="region"
            aria-label="Flood-control component rows"
            tabIndex={0}
          >
            <table
              className="flood-comp-table"
              aria-label="Flood-control component rows"
            >
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Work type</th>
                  <th>Target</th>
                  <th>Actual</th>
                  <th className="numeric">Variance</th>
                  <th className="numeric">ABC</th>
                  <th className="numeric">Cost</th>
                </tr>
              </thead>
              <tbody>
                {components.map((comp) => (
                  <tr key={comp.global_id}>
                    <td className="mono">{comp.project_component_id ?? comp.global_id}</td>
                    <td>{comp.typeof_work ?? "N/A"}</td>
                    <td>{comp.target_date_iso ?? "N/A"}</td>
                    <td>{comp.actual_date_iso ?? "N/A"}</td>
                    <td className="numeric">
                      {comp.variance_days == null
                        ? "N/A"
                        : `${comp.variance_days > 0 ? "+" : ""}${num.format(Math.round(comp.variance_days))} d`}
                    </td>
                    <td className="numeric">
                      {comp.abc == null ? "N/A" : pesos.format(comp.abc)}
                    </td>
                    <td className="numeric">
                      {comp.contract_cost == null
                        ? "N/A"
                        : pesos.format(comp.contract_cost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="brief-provenance">
            <div className="brief-sources">
              {dossier.citations.map((src, idx) => (
                <p key={idx}>{src}</p>
              ))}
              <p>
                Source repository · ICARE 2026 Policy Hackathon Open Data
                Repository (UP-NCPAG GRIT Labs) / BetterGov.PH &amp; DPWH.
              </p>
            </div>
            {dossier.caveats.map((cav, idx) => (
              <p key={idx} className="flood-print-caption">
                {cav}
              </p>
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
