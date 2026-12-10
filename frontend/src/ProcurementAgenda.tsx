import { useId, useState, type FormEvent } from "react";
import { ArrowRight, Building2, Calendar, Printer } from "lucide-react";
import { Button } from "./components/ui/button";
import { PageHeader } from "./components/ui/PageHeader";
import { EmptyState } from "./components/ui/StatePanel";
import { WarningEvidence } from "./components/ui/WarningEvidence";
import { procurementPacketHref, warningDate, type ProcurementScope } from "./lib/earlyWarnings";
import { saveProcurementFollowUp, useProcurementDrafts, type ProcurementDraft, type Resolution } from "./lib/procurementAgenda";
import { formatCountLabel } from "./lib/format";
import { useLocationState } from "./lib/router";
import "./early-warnings.css";

const resolutions: Record<Resolution, string> = {
  pending: "Awaiting records",
  responded: "Response received",
  reconciled: "Reconciled",
  referred: "Referred for review",
};

const scopes: Record<ProcurementScope, string> = { local: "Local procurement", national: "National procurement" };

function FollowUp({ draft }: { draft: ProcurementDraft }) {
  const [form, setForm] = useState(draft.followUp);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState(false);
  const responseErrorId = useId();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.resolution === "reconciled" && !form.response.trim()) {
      setError(true);
      setFeedback("Record the response or supporting reference before marking this case reconciled.");
      return;
    }
    try {
      saveProcurementFollowUp(draft.item.case_id, form);
      setError(false);
      setFeedback("Follow-up saved in this browser.");
    } catch (err) {
      setError(true);
      setFeedback(err instanceof Error ? err.message : "The follow-up could not be saved.");
    }
  }

  return (
    <>
      <section className="warning-packet-editor" aria-labelledby="follow-up-title">
        <div className="warning-followup-strip" aria-label="Follow-up status summary">
          <span><Building2 size={14} aria-hidden="true" /> {form.office.trim() || "Custodian pending"}</span>
          <span><Calendar size={14} aria-hidden="true" /> Due {warningDate(form.dueDate)}</span>
          <span className={`badge ${form.resolution === "reconciled" ? "badge-ok" : "badge-neutral"}`}>{resolutions[form.resolution]}</span>
        </div>
        <form className="warning-packet-form" onSubmit={save}>
          <h3 id="follow-up-title">Follow-up</h3>
          <label className="field">Responsible office
            <input required maxLength={240} value={form.office}
              onChange={(event) => setForm({ ...form, office: event.target.value })} />
          </label>
          <label className="field">Due date
            <input type="date" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} />
          </label>
          <label className="field">Response
            <textarea
              maxLength={2000}
              value={form.response}
              placeholder="Record the response and supporting document reference"
              aria-invalid={error || undefined}
              aria-describedby={error && feedback ? responseErrorId : undefined}
              onChange={(event) => {
                setForm({ ...form, response: event.target.value });
                if (error) {
                  setError(false);
                  setFeedback("");
                }
              }}
            />
            {error && feedback && (
              <span id={responseErrorId} className="warning-field-error" role="alert">
                {feedback}
              </span>
            )}
          </label>
          <label className="field">Resolution
            <select value={form.resolution} onChange={(event) => setForm({ ...form, resolution: event.target.value as Resolution })}>
              {Object.entries(resolutions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <div className="warning-packet-form-buttons">
            <Button type="submit">Save follow-up</Button>
            <div className="warning-feedback" role="status">{!error ? feedback : ""}</div>
          </div>
        </form>
      </section>
      <section className="warning-packet-print-summary" aria-label="Saved follow-up">
        <h3>Saved follow-up</h3>
        <dl className="warning-record-meta">
          <div><dt>Responsible office</dt><dd>{draft.followUp.office}</dd></div>
          <div><dt>Due date</dt><dd>{warningDate(draft.followUp.dueDate)}</dd></div>
          <div><dt>Resolution</dt><dd>{resolutions[draft.followUp.resolution]}</dd></div>
        </dl>
        {draft.followUp.response && <p>{draft.followUp.response}</p>}
      </section>
    </>
  );
}

export default function ProcurementAgenda() {
  const { search } = useLocationState();
  const params = new URLSearchParams(search);
  const scope = params.get("scope") === "national" ? "national" : "local";
  const drafts = useProcurementDrafts().filter((draft) => draft.item.authority_scope === scope);
  const requested = params.get("case");
  const draft = requested ? drafts.find(({ item }) => item.case_id === requested) : drafts[0];
  const item = draft?.item;

  return (
    <div className="early-warnings warning-packet">
      <PageHeader
        title="Procurement Review Packet"
        subtitle={`${scopes[scope]} · ${formatCountLabel(drafts.length, "draft")} · Saved in this browser`}
        actions={draft && <Button variant="outline" className="warning-packet-print-action" onClick={() => window.print()}>
          <Printer aria-hidden="true" /> Print saved case
        </Button>}
      />
      <nav className="warning-packet-navigation" aria-label="Other hearing packets">
        <a href="/hearing-agenda">Local LDRRMF</a>
        <a href="/hearing-agenda?packet=national">National DPWH</a>
        <a href="/hearing-agenda?packet=budget">National Budget</a>
      </nav>
      <nav className="warning-packet-scope" aria-label="Procurement packet scope">
        {Object.entries(scopes).map(([key, label]) => (
          <Button key={key} asChild variant={scope === key ? "secondary" : "ghost"}>
            <a href={procurementPacketHref(key as ProcurementScope)} aria-current={scope === key ? "page" : undefined}>{label}</a>
          </Button>
        ))}
      </nav>
      <div className="warning-packet-body">
        <nav className="warning-packet-list" aria-label="Saved procurement cases">
          <ul className="warning-packet-links">
            {drafts.map((entry) => (
              <li key={entry.item.case_id}>
                <a href={procurementPacketHref(scope, entry.item.case_id)} aria-current={item?.case_id === entry.item.case_id ? "true" : undefined}>
                  <strong>{entry.item.title}</strong>
                  <span>{entry.item.entity} · {resolutions[entry.followUp.resolution]}</span>
                </a>
              </li>
            ))}
          </ul>
          <Button asChild variant="outline"><a href="/early-warnings">Open Early Warnings <ArrowRight aria-hidden="true" /></a></Button>
        </nav>
        {draft && item ? (
          <article className="warning-packet-case" aria-labelledby="warning-packet-case-title">
            <h2 id="warning-packet-case-title">{item.title}</h2>
            <p className="muted">{item.entity} · FY{item.fiscal_year} · {item.fund || "Fund unknown"}</p>
            <a className="brief-no-print" href={`/early-warnings?${new URLSearchParams({ case: item.case_id })}`}>Open source case</a>
            <section aria-labelledby="warning-packet-request-title">
              <h3 id="warning-packet-request-title">Records request</h3>
              <p>{item.question}</p>
              <ul>{item.requests.map((request, index) => <li key={index}>{request}</li>)}</ul>
            </section>
            <WarningEvidence records={item.records} />
            <FollowUp key={item.case_id} draft={draft} />
          </article>
        ) : (
          <EmptyState message={requested ? "This case is unavailable in this packet." : "No procurement drafts in this packet yet."} />
        )}
      </div>
    </div>
  );
}
