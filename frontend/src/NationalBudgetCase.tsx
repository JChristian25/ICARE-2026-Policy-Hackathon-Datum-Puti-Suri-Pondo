import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, CircleSlash, HelpCircle } from "lucide-react";
import { actionToast } from "./components/ui/ActionToast";
import { BudgetEvidenceTable } from "./components/ui/BudgetEvidenceTable";
import { Button } from "./components/ui/button";
import { CopyIdButton, EvidenceDrawer } from "./components/ui/EvidenceDrawer";
import { PageHeader } from "./components/ui/PageHeader";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { AuthorityTag } from "./components/ui/StatusBadge";
import { agendaStore, useAgendaSaveStatus, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCompactPhp, formatPhp } from "./lib/format";
import type {
  NationalBudgetCaseDetail,
  NationalBudgetCasesResponse,
  NationalBudgetRequestPrompt,
  SourceCitation,
  TaggedAmount,
} from "./lib/nationalBudgetTypes";
import {
  hearingAgendaHref,
  lastNationalBudgetHref,
  nationalBudgetCaseHref,
  navigate,
  useLocationState,
} from "./lib/router";
import "./national-budget.css";

const demoCaseId = "fy2024-mmsp-phase1";
const stressCaseId = "__stress_worst_case__";
const appropriationTypeLabels: Record<string, string> = {
  programmed: "Programmed",
  unprogrammed: "Unprogrammed",
  mixed: "Mixed",
  unresolved: "Unresolved",
};

type PipelineStep = {
  step: string;
  label: string;
  amount: TaggedAmount;
};

function BudgetPipeline({ data }: { data: NationalBudgetCaseDetail }) {
  const steps: PipelineStep[] = [
    { step: "01", label: "Proposed", amount: data.proposed_amount },
    { step: "02", label: "Enacted Programmed", amount: data.enacted_programmed_amount },
    { step: "03", label: "Verified Allotment", amount: data.verified_allotment_amount },
    { step: "04", label: "Payment Evidence", amount: data.payment_evidence_amount },
  ];

  return (
    <section className="surface nb-pipeline" aria-label="Case budget amounts">
      <div className="nb-pipeline-head">
        <h2>Budget release pipeline</h2>
        <a className="nb-pipeline-jump nb-no-print" href="#nb-stage-heading">View stage records ↓</a>
      </div>
      <ol className="nb-pipeline-grid" role="list">
        {steps.map(({ step, label, amount }, index) => {
          let valueNode = <span className="nb-pipeline-val nb-pipeline-unknown" aria-hidden="true">—</span>;
          let statusBadge = (
            <span className="badge badge-warn nb-pipeline-badge">
              <HelpCircle size={12} aria-hidden="true" />
              Evidence unavailable
            </span>
          );
          let detail: string | undefined = amount.reason || undefined;

          if (amount.status === "not_applicable") {
            valueNode = <span className="nb-pipeline-val nb-pipeline-na">Not applicable</span>;
            statusBadge = (
              <span className="badge badge-neutral nb-pipeline-badge">
                <CircleSlash size={12} aria-hidden="true" />
                Not applicable
              </span>
            );
          } else if (amount.status !== "unknown" && amount.centavos !== null) {
            const php = amount.centavos / 100;
            const exact = formatPhp(php);
            const value = Math.abs(php) >= 1_000 ? formatCompactPhp(php) : exact;
            valueNode = <span className="nb-pipeline-val" title={exact}>{value}</span>;
            const isZero = php === 0;
            const isModeled = amount.status === "modeled";
            statusBadge = (
              <span className={`badge ${isZero ? "badge-warn" : isModeled ? "badge-neutral" : "badge-ok"} nb-pipeline-badge`}>
                {isZero ? <CircleSlash size={12} aria-hidden="true" /> : <CheckCircle2 size={12} aria-hidden="true" />}
                {isModeled ? "Modeled" : isZero ? "Documented ₱0" : "Documented"}
              </span>
            );
            const extra = [amount.reason, amount.display_override === exact ? null : amount.display_override]
              .filter(Boolean).join(" · ");
            detail = extra || undefined;
          }

          return (
            <li key={step} className="nb-pipeline-step">
              {index > 0 && <ArrowRight className="nb-pipeline-arrow" size={16} aria-hidden="true" />}
              <div className="nb-pipeline-card">
                <div className="nb-pipeline-top">
                  <span className="nb-pipeline-index">{step}</span>
                  <span className="nb-pipeline-label">{label}</span>
                </div>
                {valueNode}
                {statusBadge}
                {detail && <p className="nb-pipeline-detail">{detail}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function citationKey(source: SourceCitation) {
  return JSON.stringify([
    source.url, source.document_title, source.issuer, source.fiscal_year, source.section,
    source.page_or_table, source.document_date, source.first_verified_public_date,
    source.as_of_date, source.retrieved_at, source.verification_tier,
  ]);
}

function CaseAgendaAction({ data }: { data: NationalBudgetCaseDetail }) {
  const { nationalBudgetCases } = useHearingAgenda();
  const saveStatus = useAgendaSaveStatus();
  const agendaHref = hearingAgendaHref("budget");
  const entry = nationalBudgetCases.find((item) =>
    item.scopedKey ? item.scopedKey === data.scoped_key : item.caseId === data.case_id,
  );
  if (entry) {
    const label = entry.verificationTier === "derived_lead"
      ? "Lead on agenda · Hearing Agenda →"
      : saveStatus === "unsaved" ? "In this session · Hearing Agenda →" : "Added · Hearing Agenda →";
    return <Button asChild variant="outline"><a href={agendaHref}>{label}</a></Button>;
  }

  function addCase() {
    const sourceMap = new Map<string, SourceCitation>();
    for (const record of [...data.stages, ...data.legal_events]) {
      for (const citation of record.citations) sourceMap.set(citationKey(citation), citation);
    }
    const sourceCitations = [...sourceMap.values()];
    if (agendaStore.addNationalBudgetCase({
      caseId: data.case_id,
      scopedKey: data.scoped_key,
      fiscalYear: data.fiscal_year,
      projectTitle: data.project_title,
      departmentCode: data.department_code,
      departmentName: data.department_name,
      agencyCode: data.agency_code,
      agencyName: data.agency_name,
      programCode: data.program_code,
      headlineSignal: data.headline_signal,
      empoweredOffice: data.empowered_office,
      earliestPublicDate: data.earliest_public_date,
      verificationTier: data.verification_tier,
      proposedAmount: data.proposed_amount,
      enactedAmount: data.enacted_programmed_amount,
      allotmentAmount: data.verified_allotment_amount,
      paymentAmount: data.payment_evidence_amount,
      stages: data.stages,
      sources: [...new Set(sourceCitations.map((source) => source.url).filter(Boolean))],
      sourceCitations,
      recommendedQuestions: data.structured_questions,
      recommendedRequests: data.structured_requests,
    })) {
      actionToast.show({
        tone: "ok",
        message: "Case added to the hearing agenda.",
        action: { label: "Open agenda", onClick: () => navigate(agendaHref) },
      });
    }
  }

  return <Button onClick={addCase}>Add to Hearing Agenda</Button>;
}

function Custodian({ name, legalBasis }: { name: string; legalBasis: string }) {
  return (
    <dl className="nb-custodian">
      <div><dt>Custodian</dt><dd>{name || "Unavailable"}</dd></div>
      <div><dt>Legal basis</dt><dd>{legalBasis || "Unavailable"}</dd></div>
    </dl>
  );
}

function PromptCards({ title, prompts }: { title: string; prompts: NationalBudgetRequestPrompt[] }) {
  return (
    <div className="nb-request-group">
      <h3>{title}</h3>
      <ul className="nb-card-list" role="list">
        {prompts.map((prompt) => (
          <li key={prompt.id} className="nb-card">
            <p className="nb-card-title">{prompt.text}</p>
            {prompt.rationale && <p>{prompt.rationale}</p>}
            <Custodian name={prompt.custodian} legalBasis={prompt.legal_basis} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Timeline({ events }: { events: NationalBudgetCaseDetail["legal_events"] }) {
  return (
    <section className="nb-section" aria-labelledby="nb-timeline-heading">
      <h2 id="nb-timeline-heading">Judicial &amp; Oversight Timeline</h2>
      {events.length ? (
        <ol className="nb-timeline" role="list">
          {[...events].sort((a, b) => a.event_date.localeCompare(b.event_date)).map((event) => (
            <li key={event.event_id}>
              <div className="nb-timeline-date"><time dateTime={event.event_date}>{event.event_date}</time></div>
              <div className="nb-card">
                <h3>{event.case_title}</h3>
                <div className="nb-event-meta">
                  {event.status && <span className="badge badge-neutral">{event.status}</span>}
                  {event.docket_numbers.length > 0 && <span>{event.docket_numbers.join(" · ")}</span>}
                </div>
                <p>{event.summary}</p>
                {event.relevance_to_case && <p>{event.relevance_to_case}</p>}
                {event.citations.length > 0 && (
                  <ul className="nb-source-list" aria-label="Sources" role="list">
                    {event.citations.map((citation, index) => {
                      const reference = [citation.document_title, citation.page_or_table].filter(Boolean).join(" · ")
                        || citation.issuer || "Source record";
                      return (
                        <li key={`${citationKey(citation)}:${index}`}>
                          {/^https?:\/\//i.test(citation.url)
                            ? <a href={citation.url} target="_blank" rel="noreferrer">{reference}</a>
                            : reference}
                          <span className="nb-meta">{[citation.issuer, citation.section].filter(Boolean).join(" · ")}</span>
                          {citation.url && <span className="nb-print-url">{citation.url}</span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="nb-muted">No judicial or oversight events are recorded for this case.</p>}
    </section>
  );
}

function LineKeys({ data }: { data: NationalBudgetCaseDetail }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const uniqueWarnings = [...new Set(data.identity_warnings)];
  const firstKey = data.line_keys[0];
  const primarySystem = firstKey ? firstKey.program_code_system : data.program_code_system;
  const primaryCode = firstKey ? firstKey.program_code : data.program_code;

  return (
    <section className="nb-section" aria-labelledby="nb-line-keys-heading">
      <div className="nb-line-summary surface">
        <div className="nb-line-summary-copy">
          <h2 id="nb-line-keys-heading">Budget Line Identifiers (UACS / PREXC)</h2>
          <p className="nb-line-meta">
            <span className="nb-key-pair">
              <code className="nb-key">{primarySystem}</code>{" "}
              <code className="nb-key">{primaryCode}</code>
            </span>{" "}
            <span>{data.line_keys.length} scoped budget {data.line_keys.length === 1 ? "line" : "lines"}</span>
            {uniqueWarnings.length > 0 && (
              <span className="badge badge-warn nb-line-warn-pill">
                <AlertTriangle size={12} aria-hidden="true" />
                {uniqueWarnings.length} scope {uniqueWarnings.length === 1 ? "warning" : "warnings"}
              </span>
            )}
          </p>
        </div>
        {(data.line_keys.length > 0 || uniqueWarnings.length > 0) && (
          <EvidenceDrawer
            open={drawerOpen}
            onOpenChange={setDrawerOpen}
            title="Budget Line Identifiers (UACS / PREXC)"
            subtitle={`${data.project_title} · FY${data.fiscal_year}`}
            maxWidth="620px"
            trigger={
              <Button variant="outline" size="sm" className="nb-no-print" onClick={() => setDrawerOpen(true)}>
                Open budget line details
              </Button>
            }
          >
            {uniqueWarnings.length > 0 && (
              <aside className="nb-notice nb-notice-warn" aria-label="Identity and scope warnings">
                <h3>Identity and scope warnings</h3>
                <ul>
                  {uniqueWarnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              </aside>
            )}
            {data.line_keys.length ? (
              <ul className="nb-card-list nb-key-drawer-list" role="list">
                {data.line_keys.map((key) => (
                  <li key={key.scoped_key} className="nb-card">
                    <div className="nb-key-card-head">
                      <p className="nb-key-title">
                        {key.program_code_system} {key.program_code}
                        {key.fund_code ? ` · Fund ${key.fund_code}` : ""} ·{" "}
                        {appropriationTypeLabels[key.appropriation_type] ?? key.appropriation_type}
                      </p>
                      <CopyIdButton value={key.scoped_key} label="Copy key" />
                    </div>
                    <dl className="nb-key-fields">
                      <div><dt>Appropriation FY</dt><dd>{key.appropriation_fy}</dd></div>
                      <div><dt>Department code</dt><dd>{key.department_code}</dd></div>
                      <div><dt>Agency code</dt><dd>{key.agency_code}</dd></div>
                      <div><dt>Operating unit code</dt><dd>{key.operating_unit_code ?? "Unavailable"}</dd></div>
                      <div><dt>Program code system</dt><dd>{key.program_code_system}</dd></div>
                      <div><dt>Program code</dt><dd className="nb-code-dd"><code>{key.program_code}</code> <CopyIdButton value={key.program_code} label="Copy code" /></dd></div>
                      <div><dt>Fund code</dt><dd>{key.fund_code ?? "Unavailable"}</dd></div>
                      <div><dt>Appropriation type</dt><dd>{appropriationTypeLabels[key.appropriation_type] ?? key.appropriation_type}</dd></div>
                    </dl>
                  </li>
                ))}
              </ul>
            ) : <p className="nb-muted">No budget line identifiers are available for this case.</p>}
          </EvidenceDrawer>
        )}
      </div>
      {!data.line_keys.length && !uniqueWarnings.length && (
        <p className="nb-muted">No budget line identifiers are available for this case.</p>
      )}
    </section>
  );
}

function MissingEvidence({ data }: { data: NationalBudgetCaseDetail }) {
  const { missing_evidence: missing, structured_questions: questions, structured_requests: requests } = data;
  return (
    <section className="nb-section" aria-labelledby="nb-requests-heading">
      <h2 id="nb-requests-heading">Missing Evidence &amp; Custodian Requests</h2>
      {missing.length > 0 && (
        <div className="nb-request-group">
          <h3>Missing evidence</h3>
          <ul className="nb-card-list" role="list">
            {missing.map((item) => (
              <li key={item.id} className="nb-card">
                <p className="nb-card-title">{item.title}</p>
                {item.why_needed && <p>{item.why_needed}</p>}
                <Custodian name={item.custodian_office} legalBasis={item.legal_basis} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {questions.length > 0 && <PromptCards title="Hearing questions" prompts={questions} />}
      {requests.length > 0 && <PromptCards title="Document requests" prompts={requests} />}
      {!missing.length && !questions.length && !requests.length && (
        <p className="nb-muted">No outstanding requests are listed for this case.</p>
      )}
    </section>
  );
}

function RelatedCases({ caseIds }: { caseIds: string[] }) {
  const { data } = useQuery({
    queryKey: queryKeys.nationalBudgetList(""),
    queryFn: ({ signal }) => fetchJson<NationalBudgetCasesResponse>("/api/national-budget/cases", signal),
  }, queryClient);

  return (
    <section className="nb-section" aria-labelledby="nb-related-heading">
      <h2 id="nb-related-heading">Related Cases</h2>
      <ul className="nb-related-list" role="list">
        {caseIds.map((id) => {
          const related = data?.cases.find((item) => item.case_id === id);
          return <li key={id}><a href={nationalBudgetCaseHref(id)}>
            {related ? `FY${related.fiscal_year} · ${related.project_title}` : id}
          </a></li>;
        })}
      </ul>
    </section>
  );
}

export default function NationalBudgetCase({ caseId }: { caseId: string }) {
  const { search } = useLocationState();
  const isStress = caseId === stressCaseId;
  const showSwitcher = isStress || new URLSearchParams(search).get("qa") === "1";
  const { data, error, isPending, refetch } = useQuery({
    queryKey: queryKeys.nationalBudgetCase(caseId),
    queryFn: ({ signal }) =>
      fetchJson<NationalBudgetCaseDetail>(`/api/national-budget/cases/${encodeURIComponent(caseId)}`, signal),
  }, queryClient);

  return (
    <article className="national-budget nb-case" aria-label="National budget case">
      <nav className="nb-case-nav nb-no-print" aria-label="Budget case navigation">
        <a href={lastNationalBudgetHref()} className="nb-back">
          <ArrowLeft size={16} aria-hidden="true" /> Back to National Budget
        </a>
        {showSwitcher && (
          <div className="nb-qa-switch" role="group" aria-label="Case QA data">
            <a href={nationalBudgetCaseHref(demoCaseId, { qa: true })} aria-current={caseId === demoCaseId ? "page" : undefined}>
              Demo data
            </a>
            <a href={nationalBudgetCaseHref(stressCaseId, { qa: true })} aria-current={isStress ? "page" : undefined}>
              Worst case
            </a>
          </div>
        )}
      </nav>

      {isPending && <LoadingState label="Loading national budget evidence…" />}
      {error && <ErrorState message={error.message} onRetry={() => void refetch()} />}
      {data && (
        <>
          <PageHeader title={data.project_title} period={`FY${data.fiscal_year}`}
            authority={<AuthorityTag authority="national">National Budget</AuthorityTag>}
            subtitle={<div className="nb-case-identity">
              <p>{[data.department_name, data.agency_name, data.operating_unit_name].filter(Boolean).join(" · ")}</p>
              <p className="nb-meta">
                Dept {data.department_code} · Agency {data.agency_code}
                {data.operating_unit_code ? ` · Operating Unit ${data.operating_unit_code}` : ""} ·{" "}
                <code className="nb-key">{data.program_code_system} {data.program_code}</code>
              </p>
            </div>}
            actions={isStress
              ? <span className="badge badge-warn">Synthetic QA fixture</span>
              : <div className="nb-no-print"><CaseAgendaAction data={data} /></div>}
          />

          <BudgetPipeline data={data} />

          <section className="brief-verdict-bar nb-verdict" aria-labelledby="nb-finding-heading">
            <h2 id="nb-finding-heading">Summary finding</h2>
            <p className="nb-finding">{data.summary_finding}</p>
            <dl className="nb-verdict-facts">
              <div>
                <dt>Earliest verified public date</dt>
                <dd>{data.earliest_public_date
                  ? <time dateTime={data.earliest_public_date}>{data.earliest_public_date}</time>
                  : "Unknown"}</dd>
                {data.earliest_public_note && <dd className="nb-meta">{data.earliest_public_note}</dd>}
              </div>
              <div><dt>Empowered office</dt><dd>{data.empowered_office || "Unavailable"}</dd></div>
            </dl>
            <p className="nb-caveat"><strong>Evidence caveat</strong> {data.caveat}</p>
          </section>

          <LineKeys data={data} />
          <section className="nb-section" aria-labelledby="nb-stage-heading">
            <h2 id="nb-stage-heading">Budget Stage Evidence</h2>
            <BudgetEvidenceTable stages={data.stages} caption="Chronological budget stage & release evidence" />
          </section>
          <Timeline events={data.legal_events} />
          <MissingEvidence data={data} />
          {data.related_case_ids.length > 0 && <RelatedCases caseIds={data.related_case_ids} />}
        </>
      )}
    </article>
  );
}
