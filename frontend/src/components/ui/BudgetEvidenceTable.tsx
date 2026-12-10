import { formatPhp } from "../../lib/format";
import type { BudgetStageRecord, SourceCitation, TaggedAmount, VerificationTier } from "../../lib/nationalBudgetTypes";
import "./budget-evidence-table.css";

const scopeLabels: Record<BudgetStageRecord["scope_type"], string> = {
  project_specific: "Project-specific",
  shared_pool: "Shared pool",
  multi_project_order: "Multi-project order",
  agency_level: "Agency level",
  unresolved: "Unresolved scope",
};

const verificationLabels: Record<VerificationTier, string> = {
  primary_record_verified: "Primary record",
  primary_listing_verified: "Primary listing",
  derived_lead: "Derived lead",
};

const fundingClassLabels: Record<string, string> = {
  programmed: "Programmed",
  unprogrammed: "Unprogrammed",
  loan_proceeds: "Loan proceeds",
  gop_counterpart: "GOP counterpart",
  mixed: "Mixed",
};

function formatFundingClass(value: string): string {
  const mapped = fundingClassLabels[value];
  if (mapped) return mapped;
  const cleaned = value.replaceAll("_", " ").trim();
  return cleaned ? cleaned[0].toUpperCase() + cleaned.slice(1) : value;
}

export interface BudgetEvidenceTableProps {
  stages: BudgetStageRecord[];
  compact?: boolean;
  printable?: boolean;
  caption?: string;
  className?: string;
}

function EvidenceAmount({ amount }: { amount: TaggedAmount }) {
  const hasValue = amount.status === "documented" || amount.status === "modeled";
  const formatted = hasValue && amount.centavos !== null ? formatPhp(amount.centavos / 100) : undefined;

  return (
    <>
      {formatted && <strong className="budget-evidence-table__amount">{formatted}</strong>}
      {amount.status === "documented" && amount.centavos === 0 && (
        <span className="budget-evidence-table__detail">Documented ₱0</span>
      )}
      {amount.status === "modeled" && <span className="badge badge-info">Modeled</span>}
      {amount.status === "unknown" && <span className="badge badge-warn">Unknown</span>}
      {amount.status === "not_applicable" && <span className="badge badge-neutral">Not applicable</span>}
      {hasValue && amount.display_override && amount.display_override !== formatted && (
        <span className="budget-evidence-table__detail">{amount.display_override}</span>
      )}
      {amount.reason && <span className="budget-evidence-table__detail">{amount.reason}</span>}
      {amount.unit_note && <span className="budget-evidence-table__detail">{amount.unit_note}</span>}
    </>
  );
}

function CitationDates({ documentDate, publicDate }: { documentDate: string | null; publicDate: string | null }) {
  return (
    <>
      {documentDate && (
        <span className="budget-evidence-table__detail">
          Document dated <time dateTime={documentDate}>{documentDate}</time>
        </span>
      )}
      {publicDate && (
        <span className="budget-evidence-table__detail">
          First verified public date <time dateTime={publicDate}>{publicDate}</time>
        </span>
      )}
    </>
  );
}

function Citation({ citation }: { citation: SourceCitation }) {
  const title = citation.document_title || citation.issuer || "Source record";
  const reference = [title, citation.page_or_table].filter(Boolean).join(" · ");
  const context = [citation.issuer, citation.section].filter(Boolean).join(" · ");

  return (
    <li>
      {/^https?:\/\//i.test(citation.url) ? (
        <a className="budget-evidence-table__source-link" href={citation.url} target="_blank" rel="noreferrer">
          {reference}
        </a>
      ) : reference}
      {context && <span className="budget-evidence-table__detail">{context}</span>}
      <CitationDates documentDate={citation.document_date} publicDate={citation.first_verified_public_date} />
      {citation.url && <span className="print-url">{citation.url}</span>}
    </li>
  );
}

export function BudgetEvidenceTable({
  stages,
  compact = false,
  printable = false,
  caption,
  className,
}: BudgetEvidenceTableProps) {
  const label = caption || "Budget stage evidence";
  const classes = [
    "budget-evidence-table",
    compact && "budget-evidence-table--compact",
    printable && "budget-evidence-table--printable",
    className,
  ].filter(Boolean).join(" ");

  return (
    <div className={classes} role="region" tabIndex={0} aria-label={label}>
      <table className="budget-evidence-table__table">
        <caption>{label}</caption>
        <colgroup>
          <col className="budget-evidence-table__stage-column" />
          <col className="budget-evidence-table__amount-column" />
          <col />
          <col className="budget-evidence-table__source-column" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Budget stage</th>
            <th scope="col" className="budget-evidence-table__numeric">Amount</th>
            <th scope="col">Scope and finding</th>
            <th scope="col">Sources</th>
          </tr>
        </thead>
        <tbody>
          {stages.length === 0 && <tr><td colSpan={4}>No budget stage evidence is available.</td></tr>}
          {stages.map((stage) => (
            <tr key={stage.stage_id}>
              <th scope="row">
                <span className="budget-evidence-table__stage">{stage.stage_label}</span>
                <span className="budget-evidence-table__detail">FY {stage.fiscal_year}</span>
                {stage.funding_class && <span className="budget-evidence-table__detail">{formatFundingClass(stage.funding_class)}</span>}
                {stage.instrument_ref && <span className="budget-evidence-table__detail">{stage.instrument_ref}</span>}
                <span className={stage.verification_tier === "primary_record_verified" ? "badge badge-ok" : "badge badge-neutral"}>
                  {verificationLabels[stage.verification_tier]}
                </span>
                <CitationDates documentDate={stage.document_date} publicDate={stage.first_verified_public_date} />
              </th>
              <td className="budget-evidence-table__numeric">
                <EvidenceAmount amount={stage.amount} />
              </td>
              <td>
                <span className="badge badge-neutral">{scopeLabels[stage.scope_type]}</span>
                {stage.scope_note && <span className="budget-evidence-table__detail">{stage.scope_note}</span>}
                {stage.what_it_proves && <p className="budget-evidence-table__finding">{stage.what_it_proves}</p>}
                {stage.what_remains_unknown && (
                  <span className="budget-evidence-table__detail">Open issue · {stage.what_remains_unknown}</span>
                )}
                {stage.empowered_office && (
                  <span className="budget-evidence-table__detail">Responsible office · {stage.empowered_office}</span>
                )}
              </td>
              <td>
                {stage.citations.length === 0 ? (
                  <span className="budget-evidence-table__detail">No source cited.</span>
                ) : (
                  <ul className="budget-evidence-table__sources" role="list">
                    {stage.citations.map((citation, index) => (
                      <Citation key={`${citation.url}:${index}`} citation={citation} />
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
