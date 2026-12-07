import { ExternalLink } from "lucide-react";
import { formatAmount, formatChange, type ReplayComparison } from "./comparisons";

export function ReplayEvidence({ before, after, series }: Pick<ReplayComparison, "before" | "after" | "series">) {
  return (
    <>
      <dl className="replay-evidence">
        {[before, after].map((snapshot) => (
          <div key={snapshot.id}>
            <dt>{snapshot.label} · {snapshot.status}</dt>
            <dd><strong>{formatAmount(snapshot.amount)}</strong></dd>
            <dd>
              <a href={snapshot.source.url} target="_blank" rel="noreferrer">
                {snapshot.source.label} <ExternalLink size={14} aria-hidden="true" />
              </a>
              {snapshot.locator && <small>{snapshot.recordUrl
                ? <a href={snapshot.recordUrl}>{snapshot.locator}</a>
                : snapshot.locator}</small>}
            </dd>
          </div>
        ))}
        <div>
          <dt>{series === "nta" ? "Change in NTA" : "Change in cumulative releases"}</dt>
          <dd><strong>{formatChange(before.amount, after.amount)}</strong></dd>
        </div>
      </dl>
      {series === "nta" && after.status === "Indicative NTA" && (
        <p className="replay-note">The later amount is indicative and may change when DBM publishes final shares.</p>
      )}
    </>
  );
}
