import { ArrowUpRight, FileText } from "lucide-react";
import { evidenceHref, warningDate, type WarningRecord } from "../../lib/earlyWarnings";
import { formatPhp } from "../../lib/format";
import { CopyIdButton } from "./EvidenceDrawer";

export function WarningEvidence({ records }: { records: WarningRecord[] }) {
  return (
    <section className="warning-evidence" aria-label="Source records">
      <h3>Source records</h3>
      {records.length === 0 ? <p className="muted">Source records unavailable.</p> : (
        <ul className="warning-records">
          {records.map((record) => {
            const url = evidenceHref(record.source_url);
            const contextual = record.status === "Different lot" || record.status === "Program entry";
            return (
              <li key={`${record.reference}:${record.label}`}>
                <div className="warning-record-lead">
                  <FileText size={17} aria-hidden="true" />
                  <div className="warning-record-heading">
                    <h4>{record.label}</h4>
                    <div className="warning-reference-row">
                      <p className="warning-reference">{record.reference}</p>
                      {record.reference && <CopyIdButton value={record.reference} label="Copy" />}
                    </div>
                  </div>
                </div>
                <dl className="warning-record-meta">
                  <div><dt>Record status</dt><dd>{record.status}</dd></div>
                  <div><dt>Record date</dt><dd>{warningDate(record.record_date)}</dd></div>
                  {!contextual && <div className="warning-record-amount">
                    <dt>{record.amount_label || "Amount"}</dt>
                    <dd className="warning-amount">{formatPhp(record.amount_php, "Amount unavailable")}</dd>
                  </div>}
                </dl>
                {record.scope && <p className="warning-record-scope">{record.scope}</p>}
                {url ? (
                  <a className="warning-source-link" href={url} target="_blank" rel="noreferrer">
                    {record.source_title} <ArrowUpRight size={13} aria-hidden="true" />
                  </a>
                ) : <p className="muted warning-record-scope">{record.source_title}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
