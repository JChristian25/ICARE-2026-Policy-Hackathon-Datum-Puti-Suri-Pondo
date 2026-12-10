import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, ChartColumn, FileSearch, Landmark, type LucideIcon } from "lucide-react";
import type { InfrastructureResponse } from "./PublicInfrastructure";
import { useAgencyDirectory } from "./lib/agencyBudget";
import { fetchJson, queryKeys } from "./lib/api";
import { warningDate, type WarningResponse } from "./lib/earlyWarnings";
import { formatCountLabel, formatInt, plural } from "./lib/format";
import type { NationalBudgetCasesResponse } from "./lib/nationalBudgetTypes";
import { fiscalContextHref, nationalBudgetHref } from "./lib/router";

const sourceList = new Intl.ListFormat("en-PH");
const warningQuery = "page=1&page_size=1";

function EvidenceCard({ title, icon: Icon, value, unit, pending, onRetry, children, actions }: {
  title: string;
  icon: LucideIcon;
  value: number | undefined;
  unit: string;
  pending: boolean;
  onRetry: () => void;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <article className="surface overview-evidence-card">
      <h3><Icon size={17} aria-hidden="true" /> {title}</h3>
      {value !== undefined ? (
        <>
          <p className="overview-evidence-metric"><strong>{formatInt(value)}</strong> {plural(value, unit)}</p>
          <div className="overview-evidence-detail">{children}</div>
        </>
      ) : (
        <p className="overview-evidence-detail">
          {pending ? "Loading records…" : (
            <>Records unavailable. <button type="button" className="overview-basis-link" onClick={onRetry}>Retry {title.toLowerCase()}</button></>
          )}
        </p>
      )}
      <div className="overview-evidence-links">{actions}</div>
    </article>
  );
}

export function OverviewEvidence() {
  const budget = useQuery({
    queryKey: queryKeys.nationalBudgetList(""),
    queryFn: ({ signal }) => fetchJson<NationalBudgetCasesResponse>("/api/national-budget/cases", signal),
  });
  const agencies = useAgencyDirectory();
  const infrastructure = useQuery({
    queryKey: queryKeys.infrastructure(""),
    queryFn: ({ signal }) => fetchJson<InfrastructureResponse>("/api/infrastructure?", signal),
  });
  const warnings = useQuery({
    queryKey: ["early-warnings", warningQuery, false],
    queryFn: ({ signal }) => fetchJson<WarningResponse>(`/api/early-warnings?${warningQuery}`, signal),
  });

  const paymentUnknown = budget.data?.cases.filter((item) => item.payment_evidence_amount.status === "unknown").length;
  const recipientsWithActuals = agencies.data?.recipients.filter((item) => item.has_actuals).length;
  const latestAppropriationYear = agencies.data?.recipients.reduce((latest, item) => Math.max(latest, item.latest_year ?? 0), 0);
  const coverage = infrastructure.data?.coverage;
  const infrastructureSources = coverage ? [
    coverage.dpwh ? "DPWH contracts" : "",
    coverage.philgeps ? "selected PhilGEPS awards" : "",
    coverage.selected ? "selected agency records" : "",
  ].filter(Boolean) : [];
  const warningCoverage = warnings.data?.coverage ?? [];
  const availableWarnings = warningCoverage.filter((source) => source.status === "available");
  const warningSnapshot = availableWarnings.find((source) => source.snapshot_date);
  const agencyBreakdown = fiscalContextHref({ view: "breakdown", entity: "DPWH" });

  return (
    <section className="overview-national" aria-labelledby="overview-national-title">
      <div className="overview-section-heading">
        <h2 id="overview-national-title">National oversight</h2>
        <a className="overview-basis-link brief-no-print" href="#lgu-disaster-funds">Jump to local disaster funds</a>
      </div>
      <div className="overview-evidence-grid">
        <EvidenceCard title="National Budget" icon={Landmark} value={budget.data?.count} unit="documented case"
          pending={budget.isFetching} onRetry={() => void budget.refetch()} actions={
            <>
              <a href={nationalBudgetHref()}>Review budget cases <ArrowRight size={14} aria-hidden="true" /></a>
              {budget.data?.discovery_available && <a href={nationalBudgetHref({ view: "discovery" })}>Search budget lines</a>}
            </>
          }>
          <p>Payment evidence remains unknown in {formatCountLabel(paymentUnknown, "case")}. Check the proposal, enacted budget, and releases.</p>
        </EvidenceCard>
        <EvidenceCard title="Agency Budgets & Spending" icon={ChartColumn} value={agencies.data?.recipients.length} unit="GAA budget recipient"
          pending={agencies.isFetching} onRetry={() => void agencies.refetch()} actions={
            <>
              <a href={agencyBreakdown}>Compare budgets and spending <ArrowRight size={14} aria-hidden="true" /></a>
              <a href={fiscalContextHref({ view: "replay", entity: "DPWH" })}>Trace allotment releases</a>
            </>
          }>
          <p>{formatCountLabel(recipientsWithActuals, "recipient")} with reported expenditure in BESF Table B.9.
            {latestAppropriationYear ? ` GAA records through FY${latestAppropriationYear}.` : ""}
          </p>
        </EvidenceCard>
        <EvidenceCard title="Public Infrastructure" icon={Building2} value={infrastructureSources.length ? infrastructure.data?.total : undefined}
          unit="catalog record" pending={infrastructure.isFetching} onRetry={() => void infrastructure.refetch()} actions={
            <>
              <a href="/infrastructure">Browse infrastructure <ArrowRight size={14} aria-hidden="true" /></a>
              <a href="/flood-contracts">Review DPWH flood control</a>
            </>
          }>
          <p>From {sourceList.format(infrastructureSources)}. A project can have multiple records.</p>
        </EvidenceCard>
        <EvidenceCard title="Early Warnings" icon={FileSearch} value={availableWarnings.length ? warnings.data?.total : undefined}
          unit="procurement review case" pending={warnings.isFetching} onRetry={() => void warnings.refetch()} actions={
            <a href="/early-warnings">Open procurement queue <ArrowRight size={14} aria-hidden="true" /></a>
          }>
          <p>Check bid and award records in this selected queue. {warningSnapshot?.snapshot_date && (
            <>{warningSnapshot.source} dated <time dateTime={warningSnapshot.snapshot_date}>{warningDate(warningSnapshot.snapshot_date)}</time>. </>
          )}
            {availableWarnings.length < warningCoverage.length && "Partial source coverage."}
          </p>
        </EvidenceCard>
      </div>
    </section>
  );
}
