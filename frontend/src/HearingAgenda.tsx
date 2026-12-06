import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { useQueries } from "@tanstack/react-query";
import { LguPicker } from "./CompareWorkspace";
import { PageHeader } from "./components/ui/PageHeader";
import { ErrorState } from "./components/ui/StatePanel";
import { agendaStore, useHearingAgenda } from "./lib/agendaStore";
import type { AgendaCaseItem, HearingAgendaState, InfrastructureAgendaItem } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatPct, formatPhp, formatPopulation } from "./lib/format";
import { caseHref, contractHref } from "./lib/router";
import type { ExploreRow, FiscalComposition, PopulationContext, StructuredPrompt } from "./lib/types";
import "./hearing-agenda.css";

type BriefResponse = {
  row: ExploreRow;
  year: number;
  summary_finding: string;
  statutory_flags: string[];
  stf_reversion_note?: string | null;
  notes?: string[];
  sources: string[];
  income_sources?: string[];
  question?: string;
  records?: string;
  structured_questions?: StructuredPrompt[];
  structured_requests?: StructuredPrompt[];
  figures?: {
    FY: number;
    Component: string;
    Appropriated: string;
    "Reported spent": string;
  }[];
  fiscal_composition?: FiscalComposition;
  population_context?: PopulationContext;
};

type EvidenceRow = [label: string, value: string];
type LocalEvidence = {
  appropriation: string;
  expenditure: string;
  income: string;
  populationCaveat: string;
  statutoryNotes: string[];
  incomeSources: string[];
  populationSource?: string;
};
type LocalCase = AgendaCaseItem & { evidence?: LocalEvidence };
type Customization = Pick<AgendaCaseItem, "selectedQuestionIds" | "customQuestions" | "selectedRequestIds" | "customRequests" | "notes">;
type CaseDocument = {
  id: string;
  title: string;
  context: string;
  evidence: EvidenceRow[];
  sources: string[];
  questions: string[];
  requests: string[];
  notes: string;
};
type HearingDocument = {
  authority: string;
  title: string;
  metadata: EvidenceRow[];
  scope: string;
  caveat: string;
  cases: CaseDocument[];
};
type Authority = "local" | "national";

const localAuthority = "Local LDRRMF Hearing Agenda";
const nationalAuthority = "National DPWH Review Packet";
const localCaveat = "Low reported utilization and filing exceptions are screening signals for documentary verification. They do not establish legal noncompliance, misuse of funds, or wrongdoing.";
const nationalCaveat = "Schedule and award signals support documentary verification under DPWH and Project Monitoring Committee (PMC) authority. Payment data unavailable. Contract costs are recorded award amounts. These signals do not establish wrongdoing.";

function briefOptions(id: string) {
  return {
    queryKey: queryKeys.brief(id),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      fetchJson<BriefResponse>(`/api/brief?${new URLSearchParams({ id })}`, signal),
  };
}

function briefFields(brief: BriefResponse) {
  const row = brief.row;
  const population = brief.population_context;
  const populationYear = population?.reference_year ?? row.population_year ?? null;
  const populationCount = population?.population ?? row.population ?? null;
  const figure = brief.figures?.find((item) => item.FY === brief.year && item.Component === "70% LDRRMF");
  const recommendedQuestions = brief.structured_questions ?? (brief.question
    ? [{ id: "q_work_plan", category: "Work plan", text: brief.question }] : []);
  const recommendedRequests = brief.structured_requests ?? (brief.records
    ? [{ id: "r_aip_wfp", category: "Documentary verification", text: brief.records }] : []);
  return {
    summaryFinding: brief.summary_finding,
    statutoryFlags: brief.statutory_flags,
    population: populationCount,
    populationYear,
    gapPerResidentPhp: population?.gap_per_resident_php ?? row["Program gap per resident (PHP)"] ?? null,
    recommendedQuestions,
    recommendedRequests,
    sources: brief.sources,
    evidence: {
      appropriation: figure?.Appropriated || formatPhp(row["Program appropriation (PHP)"]),
      expenditure: figure?.["Reported spent"] || formatPhp(row["Program expenditure (PHP)"]),
      income: formatPhp(brief.fiscal_composition?.ari_php),
      populationCaveat: population?.caveat || populationCaveat(populationCount, populationYear, brief.year),
      statutoryNotes: [...(brief.notes ?? []), ...(brief.stf_reversion_note ? [brief.stf_reversion_note] : [])],
      incomeSources: brief.income_sources ?? [],
      populationSource: population?.source
        ? `${population.source.label} · ${population.source.snapshot} · ${population.source.url}` : undefined,
    } satisfies LocalEvidence,
  };
}

function populationCaveat(population: number | null, vintage: number | null, fiscalYear: number) {
  if (population == null) return "Population denominator unavailable.";
  if (vintage == null) return "Population reference year unavailable.";
  return vintage === fiscalYear
    ? `Population and fiscal evidence refer to ${vintage}.`
    : `${vintage} population is a cross-vintage denominator for FY${fiscalYear} fiscal figures.`;
}

function needsBrief(item: LocalCase) {
  return !item.evidence || !item.recommendedQuestions || !item.recommendedRequests || !item.sources;
}

function hydrateCase(item: LocalCase, brief: BriefResponse) {
  const fields = briefFields(brief);
  const patch: Partial<LocalCase> = {
    ...fields,
    population: fields.population ?? item.population,
    populationYear: fields.populationYear ?? item.populationYear,
    gapPerResidentPhp: fields.gapPerResidentPhp ?? item.gapPerResidentPhp,
    recommendedQuestions: brief.structured_questions ? fields.recommendedQuestions : item.recommendedQuestions ?? fields.recommendedQuestions,
    recommendedRequests: brief.structured_requests ? fields.recommendedRequests : item.recommendedRequests ?? fields.recommendedRequests,
  };
  if (fields.population == null && item.population != null) {
    fields.evidence.populationCaveat = populationCaveat(item.population, item.populationYear, item.year);
  }
  if (!item.recommendedQuestions && item.selectedQuestionIds.join() === "q_work_plan") {
    patch.selectedQuestionIds = patch.recommendedQuestions?.map((prompt) => prompt.id);
  }
  if (!item.recommendedRequests && item.selectedRequestIds.join() === "r_aip_wfp") {
    patch.selectedRequestIds = patch.recommendedRequests?.map((prompt) => prompt.id);
  }
  agendaStore.updateLocalCase(item.caseId, patch);
}

const nationalQuestions: StructuredPrompt[] = [
  { id: "q_schedule", category: "Schedule", text: "Which approved schedules, extensions, and accomplishment records explain the reported schedule variance?" },
  { id: "q_price", category: "Award", text: "How do the approved budget, award, and signed contract reconcile with the procurement records?" },
];
const nationalRequests: StructuredPrompt[] = [
  { id: "r_coa_dpwh", category: "Source records", text: "Obtain the signed contract, approved work program, progress reports and variation orders from DPWH. Verify disbursements against primary records." },
];

function selectedPrompts(prompts: StructuredPrompt[] | undefined, ids: string[], custom: string[]) {
  return [...(prompts ?? []).filter((prompt) => ids.includes(prompt.id)).map((prompt) => prompt.text), ...custom];
}

function localDocument(item: LocalCase): CaseDocument {
  const evidence = item.evidence;
  return {
    id: item.caseId,
    title: item.lguName,
    context: `${item.lguType} · ${item.province} · ${item.region} · FY${item.year - 1}–FY${item.year}`,
    evidence: [
      ["Screening result", item.result],
      ["Finding", item.summaryFinding],
      ["Program appropriation", evidence?.appropriation ?? "Unavailable"],
      ["Reported expenditure", evidence?.expenditure ?? "Unavailable"],
      ["Program gap", formatPhp(item.programGapPhp)],
      ["Earlier → latest utilization", `${formatPct(item.earlierPct)} → ${formatPct(item.latestPct)}`],
      ["Annual regular income (ARI)", evidence?.income ?? "Unavailable"],
      ["Gap / ARI", formatPct(item.gapAriPct, 2)],
      ["Population", formatPopulation(item.population, item.populationYear)],
      ["Population vintage", evidence?.populationCaveat ?? populationCaveat(item.population, item.populationYear, item.year)],
      ["Gap per resident", formatPhp(item.gapPerResidentPhp)],
      ["Statutory flags", item.statutoryFlags.join(" · ") || "None reported"],
      ...(evidence?.statutoryNotes ?? []).map((note): EvidenceRow => ["Filing / statutory note", note]),
    ],
    sources: [...(item.sources ?? []), ...(evidence?.incomeSources ?? []), ...(evidence?.populationSource ? [evidence.populationSource] : [])],
    questions: selectedPrompts(item.recommendedQuestions, item.selectedQuestionIds, item.customQuestions),
    requests: selectedPrompts(item.recommendedRequests, item.selectedRequestIds, item.customRequests),
    notes: item.notes,
  };
}

function nationalDocument(item: InfrastructureAgendaItem): CaseDocument {
  return {
    id: item.contractId,
    title: item.contractId,
    context: `${item.location} · FY${item.fiscalYear} · ${item.implementingOffice}`,
    evidence: [
      ["Project", item.projectDescription],
      ["Screening signal", item.signal],
      ["Contract cost", formatPhp(item.contractCostPhp)],
      ["Maximum schedule variance", item.maxVarianceDays == null ? "Unavailable" : `${item.maxVarianceDays} days`],
      ["Award / approved budget", formatPct(item.awardRatioPct, 2)],
    ],
    sources: ["BetterGov.PH flood-control snapshot and DPWH contract extracts. Consult the linked contract dossier for its source dates and components."],
    questions: selectedPrompts(nationalQuestions, item.selectedQuestionIds, item.customQuestions),
    requests: selectedPrompts(nationalRequests, item.selectedRequestIds, item.customRequests),
    notes: item.notes,
  };
}

function createDocument(state: HearingAgendaState, authority: Authority): HearingDocument {
  const local = authority === "local";
  return {
    authority: local ? localAuthority : nationalAuthority,
    title: local ? state.meetingTitle : nationalAuthority,
    metadata: [
      ["Governing authority", local ? "RA 10121 §21 · Local Disaster Risk Reduction and Management Council (LDRRMC)" : "DPWH GAA · Project Monitoring Committee (PMC)"],
      ...(local ? [["Chair / Convening Office", state.chairOffice] as EvidenceRow] : []),
      ["Target Date", state.meetingDate],
      ["Prepared By", state.preparedBy],
    ],
    scope: local ? state.openingNote : "Review the shortlisted national DPWH contracts and their documentary requirements.",
    caveat: local ? localCaveat : nationalCaveat,
    cases: local ? state.localCases.map(localDocument) : state.nationalContracts.map(nationalDocument),
  };
}

function markdown(document: HearingDocument) {
  const list = (items: string[]) => items.length ? items.map((item) => `- ${item}`).join("\n") : "None.";
  return [
    `# ${document.title || document.authority}`,
    document.authority === document.title ? "" : document.authority,
    document.metadata.filter(([, value]) => value).map(([label, value]) => `- **${label}** — ${value}`).join("\n"),
    document.scope,
    document.caveat,
    ...document.cases.map((item, index) => [
      `## ${index + 1}. ${item.title}`, item.context,
      "### Evidence, Source Provenance & Caveat",
      item.evidence.map(([label, value]) => `- **${label}** — ${value}`).join("\n"),
      list(item.sources.length ? item.sources : ["Source citations unavailable."]),
      document.caveat,
      "### Hearing questions", list(item.questions),
      "### Documentary requests", list(item.requests),
      ...(item.notes ? ["### Analyst deliberation notes", item.notes] : []),
    ].join("\n\n")),
  ].filter(Boolean).join("\n\n") + "\n";
}

function csv(document: HearingDocument) {
  const rows = [
    ["Authority", "Hearing title", "Governing authority", "Chair / Convening Office", "Target date", "Prepared by", "Opening scope", "Order", "Case ID", "Case", "Context", "Evidence", "Source provenance", "Caveat", "Questions", "Documentary requests", "Analyst notes"],
    ...document.cases.map((item, index) => [
      document.authority, document.title,
      document.metadata.find(([label]) => label === "Governing authority")?.[1] ?? "",
      document.metadata.find(([label]) => label === "Chair / Convening Office")?.[1] ?? "",
      document.metadata.find(([label]) => label === "Target Date")?.[1] ?? "",
      document.metadata.find(([label]) => label === "Prepared By")?.[1] ?? "",
      document.scope, String(index + 1), item.id, item.title, item.context,
      item.evidence.map(([label, value]) => `${label} — ${value}`).join("\n"),
      item.sources.join("\n"), document.caveat, item.questions.join("\n"), item.requests.join("\n"), item.notes,
    ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map((raw) => {
    const safe = /^[\s]*[=+@-]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n") + "\r\n";
}

function downloadFile(name: string, type: string, content: string) {
  const href = URL.createObjectURL(new Blob([content], { type }));
  const link = window.document.createElement("a");
  link.download = name;
  link.href = href;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function PromptEditor({ title, singular, prompts, selected, custom, onToggle, onCustom }: {
  title: string;
  singular: string;
  prompts: StructuredPrompt[];
  selected: string[];
  custom: string[];
  onToggle: (id: string) => void;
  onCustom: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  function add(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    onCustom([...custom, draft.trim()]);
    setDraft("");
  }
  return (
    <fieldset className="hearing-prompts">
      <legend>{title}</legend>
      {prompts.length === 0 && <p>No recommendations available.</p>}
      {prompts.map((prompt) => <label className="hearing-check" key={prompt.id}>
        <input type="checkbox" checked={selected.includes(prompt.id)} onChange={() => onToggle(prompt.id)} />
        <span>{prompt.text}{prompt.rationale && <small>{prompt.rationale}</small>}</span>
      </label>)}
      {custom.length > 0 && <ul className="hearing-custom-items">
        {custom.map((text, index) => <li key={index}>{text}
          <button type="button" className="btn btn-sm" aria-label={`Remove custom ${singular} ${index + 1}`}
            onClick={() => onCustom(custom.filter((_, position) => position !== index))}>Remove</button>
        </li>)}
      </ul>}
      <form onSubmit={add} className="hearing-add-prompt">
        <label className="field">Custom {singular}
          <input value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <button type="submit" className="btn btn-sm" disabled={!draft.trim()}>Add {singular}</button>
      </form>
    </fieldset>
  );
}

function CaseEditor({ item, title, context, href, questions, requests, index, count, onMove, onRemove, onUpdate }: {
  item: Customization;
  title: string;
  context: string;
  href: string;
  questions: StructuredPrompt[];
  requests: StructuredPrompt[];
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
  onUpdate: (patch: Partial<Customization>) => void;
}) {
  function toggle(kind: "selectedQuestionIds" | "selectedRequestIds", id: string) {
    onUpdate({ [kind]: item[kind].includes(id) ? item[kind].filter((value) => value !== id) : [...item[kind], id] });
  }
  return (
    <article className="surface hearing-case" aria-label={title}>
      <header className="hearing-case-header">
        <div><h3><a href={href}>{index + 1}. {title}</a></h3><p>{context}</p></div>
        <div className="hearing-toolbar">
          <button className="btn btn-sm" type="button" disabled={index === 0} onClick={() => onMove(index - 1)}>Move up</button>
          <button className="btn btn-sm" type="button" disabled={index + 1 === count} onClick={() => onMove(index + 1)}>Move down</button>
          <button className="btn btn-sm" type="button" onClick={onRemove}>Remove</button>
        </div>
      </header>
      <div className="hearing-editor-grid">
        <PromptEditor title="Recommended hearing questions" singular="question" prompts={questions}
          selected={item.selectedQuestionIds} custom={item.customQuestions}
          onToggle={(id) => toggle("selectedQuestionIds", id)} onCustom={(customQuestions) => onUpdate({ customQuestions })} />
        <PromptEditor title="Recommended documentary requests" singular="request" prompts={requests}
          selected={item.selectedRequestIds} custom={item.customRequests}
          onToggle={(id) => toggle("selectedRequestIds", id)} onCustom={(customRequests) => onUpdate({ customRequests })} />
      </div>
      <label className="field">Analyst deliberation notes
        <textarea rows={3} value={item.notes} onChange={(event) => onUpdate({ notes: event.target.value })} />
      </label>
    </article>
  );
}

function DocumentList({ title, items }: { title: string; items: string[] }) {
  return <section className="hearing-document-list">
    <h5>{title}</h5>
    {items.length ? <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul> : <p>None selected.</p>}
  </section>;
}

function DocumentPreview({ document }: { document: HearingDocument }) {
  return <section className="hearing-document" aria-label="Hearing document">
    <header>
      {document.title !== document.authority && <p>{document.authority}</p>}
      <h2>{document.title || document.authority}</h2>
      <dl>{document.metadata.filter(([, value]) => value).map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>,
      )}</dl>
      {document.scope && <p className="hearing-preformatted">{document.scope}</p>}
      <p>{document.caveat}</p>
    </header>
    {document.cases.length === 0 && <p>No cases in this packet.</p>}
    {document.cases.map((item, index) => <article className="hearing-document-case" aria-label={item.title} key={item.id}>
      <header>
        <h3>{index + 1}. {item.title}</h3>
        <p>{item.context}</p>
        <h4>Evidence, Source Provenance &amp; Caveat</h4>
      </header>
      <table aria-label={`${item.title} evidence`}><tbody>
        {item.evidence.map(([label, value], position) => <tr key={position}><th scope="row">{label}</th><td>{value}</td></tr>)}
      </tbody></table>
      <DocumentList title="Source provenance" items={item.sources.length ? item.sources : ["Source citations unavailable."]} />
      <p>{document.caveat}</p>
      <DocumentList title="Hearing questions" items={item.questions} />
      <DocumentList title="Documentary requests" items={item.requests} />
      {item.notes && <section className="hearing-document-list"><h5>Analyst deliberation notes</h5><p className="hearing-preformatted">{item.notes}</p></section>}
    </article>)}
  </section>;
}

export default function HearingAgenda() {
  const state = useHearingAgenda();
  const [authority, setAuthority] = useState<Authority>("local");
  const [mode, setMode] = useState("build");
  const [pending, setPending] = useState(false);
  const [failedAdd, setFailedAdd] = useState<{ row: ExploreRow; message: string }>();
  const missing = state.localCases.filter(needsBrief);
  const briefs = useQueries({
    queries: missing.map((item) => briefOptions(item.caseId)),
  }, queryClient);

  useEffect(() => {
    missing.forEach((item, index) => {
      const brief = briefs[index].data;
      const current: LocalCase | undefined = agendaStore.getState().localCases.find((entry) => entry.caseId === item.caseId);
      if (brief && current && needsBrief(current)) hydrateCase(current, brief);
    });
  }, [missing, briefs]);

  async function quickAdd(row: ExploreRow) {
    setPending(true);
    setFailedAdd(undefined);
    try {
      const brief = await queryClient.fetchQuery(briefOptions(row.case_id));
      const item = {
        caseId: row.case_id,
        lguName: row["LGU NAME"],
        province: row.PROVINCE,
        region: row.REGION,
        lguType: row["LGU TYPE"],
        year: brief.year,
        result: brief.row.Result,
        earlierPct: brief.row["Earlier %"],
        latestPct: brief.row["Latest %"],
        programGapPhp: brief.row["Program gap (PHP)"],
        gapAriPct: brief.row["Gap / ARI (%)"],
        ...briefFields(brief),
      };
      agendaStore.addLocalCase(item);
    } catch (error) {
      setFailedAdd({ row, message: error instanceof Error ? error.message : "Case evidence could not be loaded." });
    } finally {
      setPending(false);
    }
  }

  const document = createDocument(state, authority);
  const basename = authority === "local" ? "local-ldrrmf-hearing-agenda" : "national-dpwh-review-packet";
  const loadingEvidence = authority === "local" && (pending || briefs.some((query) => query.isPending || query.data));
  return (
    <div className="hearing-agenda">
      <div className="hearing-controls">
        <PageHeader title="Hearing Agenda" subtitle="Prepare a shortlist and the records to request for each case." />
        <p className="hearing-notice">Shortlist and customizations are saved locally in this browser (<code>localStorage</code>). No data is sent to or synced with an external server.</p>
      </div>
      <Tabs.Root value={authority} onValueChange={(value) => setAuthority(value as Authority)}>
        <Tabs.List className="pdss-tabs hearing-controls" aria-label="Review authority">
          <Tabs.Trigger value="local">{localAuthority} ({state.localCases.length} {state.localCases.length === 1 ? "LGU" : "LGUs"})</Tabs.Trigger>
          <Tabs.Trigger value="national">{nationalAuthority} ({state.nationalContracts.length} {state.nationalContracts.length === 1 ? "contract" : "contracts"})</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value={authority}>
          <Tabs.Root value={mode} onValueChange={setMode}>
            <Tabs.List className="pdss-tabs hearing-modes hearing-controls" aria-label="Workspace mode">
              <Tabs.Trigger value="build">Build &amp; Customize</Tabs.Trigger>
              <Tabs.Trigger value="preview">Document Preview</Tabs.Trigger>
            </Tabs.List>
            <div className="hearing-controls">
              <div className="hearing-toolbar hearing-export" aria-label="Document export actions">
                <button type="button" className="btn btn-primary" disabled={loadingEvidence} onClick={() => window.print()}>Print / Save as A4 PDF</button>
                <button type="button" className="btn" disabled={loadingEvidence} onClick={() => downloadFile(`${basename}.md`, "text/markdown;charset=utf-8", markdown(document))}>Export Markdown (.md)</button>
                <button type="button" className="btn" disabled={loadingEvidence} onClick={() => downloadFile(`${basename}.json`, "application/json", JSON.stringify(document, null, 2))}>Export JSON</button>
                <button type="button" className="btn" disabled={loadingEvidence} onClick={() => downloadFile(`${basename}.csv`, "text/csv;charset=utf-8", csv(document))}>Export CSV</button>
              </div>
              {loadingEvidence && <p role="status">Loading full case evidence…</p>}
              {authority === "local" && missing.map((item, index) => briefs[index].isError && (
                <ErrorState key={item.caseId} message={`Evidence for ${item.lguName} could not be loaded. Available shortlist evidence is still included.`}
                  onRetry={() => void briefs[index].refetch()} />
              ))}
            </div>
            <Tabs.Content value="build" className="hearing-controls">
              {authority === "local" ? <>
                <p className="hearing-authority">BLGF filings · RA 10121 §21 · Local Disaster Risk Reduction and Management Council (LDRRMC)</p>
                <section className="surface hearing-setup" aria-label="Hearing session setup">
                  <h2>Hearing session</h2>
                  <LguPicker label="Quick-add LGU" selected={state.localCases.map((item) => item.caseId)} disabled={pending} onAdd={(row) => void quickAdd(row)} />
                  {failedAdd && <ErrorState message={failedAdd.message} onRetry={() => void quickAdd(failedAdd.row)} />}
                  <div className="hearing-metadata">
                    {([
                      ["meetingTitle", "Hearing Title", "text"],
                      ["chairOffice", "Chair / Convening Office", "text"],
                      ["meetingDate", "Target Date", "date"],
                      ["preparedBy", "Prepared By", "text"],
                    ] as const).map(([key, label, type]) => <label className="field" key={key}>{label}
                      <input type={type} value={state[key]} onChange={(event) => agendaStore.updateMetadata({ [key]: event.target.value })} />
                    </label>)}
                  </div>
                  <label className="field">Opening Scope Note
                    <textarea rows={3} value={state.openingNote} onChange={(event) => agendaStore.updateMetadata({ openingNote: event.target.value })} />
                  </label>
                </section>
                <div className="hearing-case-list">
                  {state.localCases.length === 0 && <p>Add LGUs from search, the Priority Explorer, or the Comparison Workspace.</p>}
                  {state.localCases.map((item, index) => <CaseEditor
                    key={item.caseId} item={item} title={item.lguName} context={`${item.province} · FY${item.year}`}
                    href={caseHref(item.caseId)} questions={item.recommendedQuestions ?? []} requests={item.recommendedRequests ?? []}
                    index={index} count={state.localCases.length} onMove={(to) => agendaStore.moveLocalCase(index, to)}
                    onRemove={() => agendaStore.removeLocalCase(item.caseId)} onUpdate={(patch) => agendaStore.updateLocalCase(item.caseId, patch)} />)}
                </div>
              </> : <>
                <p className="hearing-authority">BetterGov.PH snapshot · DPWH GAA · Project Monitoring Committee (PMC)</p>
                <div className="hearing-case-list">
                  {state.nationalContracts.length === 0 && <p>Add contracts from <a href="/infrastructure">Infrastructure Review</a>.</p>}
                  {state.nationalContracts.map((item, index) => <CaseEditor
                    key={item.contractId} item={item} title={item.contractId} context={item.projectDescription}
                    href={contractHref(item.contractId)} questions={nationalQuestions} requests={nationalRequests}
                    index={index} count={state.nationalContracts.length} onMove={(to) => agendaStore.moveNationalContract(index, to)}
                    onRemove={() => agendaStore.removeNationalContract(item.contractId)} onUpdate={(patch) => agendaStore.updateNationalContract(item.contractId, patch)} />)}
                </div>
              </>}
            </Tabs.Content>
            <Tabs.Content value="preview" className="hearing-preview-panel" forceMount>
              <DocumentPreview document={document} />
            </Tabs.Content>
          </Tabs.Root>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
