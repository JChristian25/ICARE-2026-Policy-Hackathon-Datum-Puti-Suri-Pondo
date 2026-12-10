import { lazy, useEffect, useRef, useState } from "react";
import type { FormEvent, Ref } from "react";
import { flushSync } from "react-dom";
import * as Tabs from "@radix-ui/react-tabs";
import * as Popover from "@radix-ui/react-popover";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { LguPicker } from "./CompareWorkspace";
import type { ContractDossierData } from "./FloodDossier";
import { actionToast } from "./components/ui/ActionToast";
import { BudgetEvidenceTable } from "./components/ui/BudgetEvidenceTable";
import { Button } from "./components/ui/button";
import { PageHeader } from "./components/ui/PageHeader";
import { ErrorState } from "./components/ui/StatePanel";
import { agendaStore, useAgendaSaveStatus, useHearingAgenda } from "./lib/agendaStore";
import type { AgendaCaseItem, HearingAgendaState, InfrastructureAgendaItem, NationalBudgetAgendaItem } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCompactPhp, formatPct, formatPhp, formatPopulation, plural } from "./lib/format";
import { findLguProjectCrossCheck } from "./lib/lguProjectCrossCheck";
import type { BudgetStageRecord, NationalBudgetCaseDetail, NationalBudgetCaseSummary, NationalBudgetCasesResponse, SourceCitation } from "./lib/nationalBudgetTypes";
import { caseHref, contractHref, nationalBudgetCaseHref, nationalBudgetHref, navigate, useLocationState } from "./lib/router";
import { useSlidingIndicator } from "./lib/useSlidingIndicator";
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
  stages?: BudgetStageRecord[];
};
type HearingDocument = {
  authority: string;
  title: string;
  metadata: EvidenceRow[];
  scope: string;
  caveat: string;
  cases: CaseDocument[];
};
type Authority = "local" | "national" | "budget";

const localAuthority = "Local LDRRMF Hearing Agenda";
const nationalAuthority = "National DPWH Review Packet";
const budgetAuthority = "Congressional & Executive Budget Oversight Packet";
const authorityTitles = { local: localAuthority, national: nationalAuthority, budget: budgetAuthority };
const authorities = ["local", "national", "budget"] as const;
const localCaveat = "Low reported utilization and filing exceptions are screening signals for documentary verification. They do not establish legal noncompliance, misuse of funds, or wrongdoing.";
const nationalCaveat = "Schedule and award signals support documentary verification under DPWH and Project Monitoring Committee (PMC) authority. Payment data unavailable. Contract costs are recorded award amounts. These signals do not establish wrongdoing.";
const budgetCaveat = "Budget stage shifts, shared appropriations, and multi-project allotment orders establish documentary questions for Congress, DBM, and implementing agencies. They do not establish legal noncompliance or payment status without the cited schedules, SARO annexes, and disbursement ledgers.";

function budgetIdentity(item: NationalBudgetAgendaItem) {
  const office = [item.departmentName || item.departmentCode, item.agencyName || item.agencyCode].filter(Boolean).join(" / ");
  return `FY${item.fiscalYear} · ${office || "Unknown office"} · FPAP ${item.programCode || "Unknown"}`;
}

function citationText(citation: SourceCitation) {
  return [citation.document_title, citation.issuer, citation.section, citation.page_or_table, citation.url].filter(Boolean).join(" · ");
}

function budgetCaseInput(detail: NationalBudgetCaseDetail): Parameters<typeof agendaStore.addNationalBudgetCase>[0] {
  const sourceCitations = [...detail.stages, ...detail.legal_events].flatMap((record) => record.citations);
  return {
    caseId: detail.case_id,
    scopedKey: detail.scoped_key,
    fiscalYear: detail.fiscal_year,
    projectTitle: detail.project_title,
    departmentCode: detail.department_code,
    departmentName: detail.department_name,
    agencyCode: detail.agency_code,
    agencyName: detail.agency_name,
    programCode: detail.program_code,
    headlineSignal: detail.headline_signal,
    empoweredOffice: detail.empowered_office,
    earliestPublicDate: detail.earliest_public_date,
    verificationTier: detail.verification_tier,
    proposedAmount: detail.proposed_amount,
    enactedAmount: detail.enacted_programmed_amount,
    allotmentAmount: detail.verified_allotment_amount,
    paymentAmount: detail.payment_evidence_amount,
    stages: detail.stages,
    sources: [...new Set(sourceCitations.map(({ url }) => url).filter(Boolean))],
    sourceCitations,
    recommendedQuestions: detail.structured_questions,
    recommendedRequests: detail.structured_requests,
  };
}

function briefOptions(id: string) {
  return {
    queryKey: queryKeys.brief(id),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      fetchJson<BriefResponse>(`/api/brief?${new URLSearchParams({ id })}`, signal),
  };
}

function briefFields(brief: BriefResponse, savedRequests?: StructuredPrompt[]) {
  const row = brief.row;
  const population = brief.population_context;
  const populationYear = population?.reference_year ?? row.population_year ?? null;
  const populationCount = population?.population ?? row.population ?? null;
  const figure = brief.figures?.find((item) => item.FY === brief.year && item.Component === "70% LDRRMF");
  const recommendedQuestions = brief.structured_questions ?? (brief.question
    ? [{ id: "q_work_plan", category: "Work plan", text: brief.question }] : []);
  const filingRequests = brief.structured_requests ?? savedRequests ?? (brief.records
    ? [{ id: "r_aip_wfp", category: "Documentary verification", text: brief.records }] : []);
  const projectRequests = findLguProjectCrossCheck(row, brief.year)?.hearingRequests ?? [];
  const recommendedRequests = [...filingRequests, ...projectRequests.filter((request) =>
    !filingRequests.some((existing) => existing.id === request.id),
  )];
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

function keepSelectedPrompts(next: StructuredPrompt[], previous: StructuredPrompt[] = [], selected: string[]) {
  const ids = new Set(next.map((prompt) => prompt.id));
  return [...next, ...previous.filter((prompt) => selected.includes(prompt.id) && !ids.has(prompt.id))];
}

function hydrateCase(item: LocalCase, brief: BriefResponse) {
  const fields = briefFields(brief, item.recommendedRequests);
  const patch: Partial<LocalCase> = {
    ...fields,
    population: fields.population ?? item.population,
    populationYear: fields.populationYear ?? item.populationYear,
    gapPerResidentPhp: fields.gapPerResidentPhp ?? item.gapPerResidentPhp,
    recommendedQuestions: keepSelectedPrompts(
      brief.structured_questions ?? item.recommendedQuestions ?? fields.recommendedQuestions,
      item.recommendedQuestions,
      item.selectedQuestionIds,
    ),
    recommendedRequests: keepSelectedPrompts(
      fields.recommendedRequests,
      item.recommendedRequests,
      item.selectedRequestIds,
    ),
  };
  if (fields.population == null && item.population != null) {
    fields.evidence.populationCaveat = populationCaveat(item.population, item.populationYear, item.year);
  }
  if (!item.recommendedQuestions && item.selectedQuestionIds.join() === "q_work_plan") {
    patch.selectedQuestionIds = fields.recommendedQuestions.map((prompt) => prompt.id);
  }
  if (!item.recommendedRequests && item.selectedRequestIds.join() === "r_aip_wfp") {
    patch.selectedRequestIds = fields.recommendedRequests.map((prompt) => prompt.id);
  }
  agendaStore.updateLocalCase(item.caseId, patch);
}

const legacyNationalQuestions: StructuredPrompt[] = [
  { id: "q_schedule", category: "Schedule", text: "Which approved schedules, extensions, and accomplishment records explain the reported schedule variance?" },
  { id: "q_price", category: "Award", text: "How do the approved budget, award, and signed contract reconcile with the procurement records?" },
];
const legacyNationalRequests: StructuredPrompt[] = [
  { id: "r_coa_dpwh", category: "Source records", text: "Obtain the signed contract, approved work program, progress reports and variation orders from DPWH. Verify disbursements against primary records." },
];

function nationalFollowups(item: InfrastructureAgendaItem) {
  return {
    questions: keepSelectedPrompts(item.recommendedQuestions ?? [], legacyNationalQuestions, item.selectedQuestionIds),
    requests: keepSelectedPrompts(item.recommendedRequests ?? [], legacyNationalRequests, item.selectedRequestIds),
  };
}

const primaryLocalEvidence = new Set([
  "Screening result", "Finding", "Program appropriation", "Reported expenditure", "Program gap", "Earlier → latest utilization",
]);

function agendaEvidence(document: HearingDocument, item: CaseDocument) {
  return document.authority === localAuthority
    ? item.evidence.filter(([label, value]) => primaryLocalEvidence.has(label) || (label === "Statutory flags" && value !== "None reported"))
    : item.evidence;
}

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
  const { questions, requests } = nationalFollowups(item);
  return {
    id: item.contractId,
    title: item.contractId,
    context: `${item.location} · FY${item.fiscalYear} · ${item.implementingOffice}`,
    evidence: [
      ["Screening signal", item.signal],
      ["Project", item.projectDescription],
      ["Contract cost", formatPhp(item.contractCostPhp)],
      ["Maximum schedule variance", item.maxVarianceDays == null ? "Unavailable" : `${item.maxVarianceDays} ${plural(item.maxVarianceDays, "day")}`],
      ["Award / approved budget", formatPct(item.awardRatioPct, 2)],
    ],
    sources: item.sources?.length ? item.sources : ["BetterGov.PH flood-control snapshot and DPWH contract extracts."],
    questions: selectedPrompts(questions, item.selectedQuestionIds, item.customQuestions),
    requests: selectedPrompts(requests, item.selectedRequestIds, item.customRequests),
    notes: item.notes,
  };
}

function budgetDocument(item: NationalBudgetAgendaItem): CaseDocument {
  return {
    id: item.caseId,
    title: item.projectTitle,
    context: budgetIdentity(item),
    evidence: [
      [
        "Department / Agency code",
        [item.departmentCode && `Dept ${item.departmentCode}`, item.agencyCode && `Agency ${item.agencyCode}`]
          .filter(Boolean)
          .join(" · ") || "Unavailable",
      ],
      ["PREXC FPAP ID", item.programCode || "Unavailable"],
      ["Empowered office", item.empoweredOffice || "Unknown"],
      ["Earliest verified public date", item.earliestPublicDate || "Unknown"],
      ["Summary", item.headlineSignal],
    ],
    stages: item.stages,
    sources: item.sources,
    questions: selectedPrompts(item.recommendedQuestions, item.selectedQuestionIds, item.customQuestions),
    requests: selectedPrompts(item.recommendedRequests, item.selectedRequestIds, item.customRequests),
    notes: item.notes,
  };
}

function createDocument(state: HearingAgendaState, authority: Authority): HearingDocument {
  const local = authority === "local";
  const packetAuthority = authorityTitles[authority];
  const governingAuthority = {
    local: "RA 10121 §21 · Local Disaster Risk Reduction and Management Council (LDRRMC)",
    national: "DPWH GAA · Project Monitoring Committee (PMC)",
    budget: "Congress · Department of Budget and Management (DBM) · Implementing agencies",
  };
  const scope = {
    local: state.openingNote,
    national: "Review the shortlisted national DPWH contracts and their documentary requirements.",
    budget: "Review the shortlisted budget traces and identify the records needed to reconcile their stages.",
  };
  const caveats = { local: localCaveat, national: nationalCaveat, budget: budgetCaveat };
  const cases = authority === "budget"
    ? state.nationalBudgetCases.filter((item) => !item.deferred).map(budgetDocument)
    : local
      ? state.localCases.filter((item) => !item.deferred).map(localDocument)
      : state.nationalContracts.filter((item) => !item.deferred).map(nationalDocument);
  return {
    authority: packetAuthority,
    title: local ? state.meetingTitle : packetAuthority,
    metadata: [
      ["Governing authority", governingAuthority[authority]],
      ...(local ? [["Chair / Convening Office", state.chairOffice] as EvidenceRow] : []),
      ["Target Date", state.meetingDate],
      ["Prepared By", state.preparedBy],
    ],
    scope: scope[authority],
    caveat: caveats[authority],
    cases,
  };
}

function stageEvidence(stages: BudgetStageRecord[] = []): EvidenceRow[] {
  return stages.map((stage) => {
    const amount = stage.amount;
    const exactAmount = amount.status === "unknown" ? "Unknown"
      : amount.status === "not_applicable" ? "Not applicable"
        : formatPhp(amount.centavos == null ? null : amount.centavos / 100, "Unknown");
    return [`FY${stage.fiscal_year} ${stage.stage_label}`, [
      exactAmount,
      amount.status === "modeled" && "Modeled",
      amount.display_override !== exactAmount && amount.display_override,
      amount.reason,
      amount.unit_note,
      stage.scope_type.replaceAll("_", " "),
      stage.scope_note,
      stage.instrument_ref,
      stage.document_date && `Document dated ${stage.document_date}`,
      stage.first_verified_public_date && `First verified public date ${stage.first_verified_public_date}`,
      stage.empowered_office,
      stage.what_it_proves,
      stage.what_remains_unknown && `Open issue · ${stage.what_remains_unknown}`,
      ...stage.citations.map(citationText),
    ].filter(Boolean).join(" · ")];
  });
}

function markdown(document: HearingDocument) {
  const list = (items: string[]) => items.map((item) => `- ${item}`).join("\n");
  return [
    `# ${document.title || document.authority}`,
    document.authority === document.title ? "" : document.authority,
    document.metadata.filter(([, value]) => value).map(([label, value]) => `- **${label}** — ${value}`).join("\n"),
    document.scope,
    document.caveat,
    ...document.cases.map((item, index) => [
      `## ${index + 1}. ${item.title}`, item.context,
      "### Evidence and sources",
      agendaEvidence(document, item).map(([label, value]) => `- **${label}** — ${value}`).join("\n"),
      ...(item.stages?.length ? ["### Budget stage evidence", stageEvidence(item.stages).map(([label, value]) => `- **${label}** — ${value}`).join("\n")] : []),
      list(item.sources.length ? item.sources : ["Source citations unavailable."]),
      ...(item.questions.length ? ["### Hearing questions", list(item.questions)] : []),
      ...(item.requests.length ? ["### Document requests", list(item.requests)] : []),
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
      [...item.evidence, ...stageEvidence(item.stages)].map(([label, value]) => `${label} — ${value}`).join("\n"),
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

function PromptEditor({ title, singular, prompts, selected, custom, draft, onDraft, onToggle, onCustom }: {
  title: string;
  singular: string;
  prompts: StructuredPrompt[];
  selected: string[];
  custom: string[];
  draft: string;
  onDraft: (value: string) => void;
  onToggle: (id: string) => void;
  onCustom: (values: string[]) => void;
}) {
  function add(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    onCustom([...custom, draft.trim()]);
    onDraft("");
  }
  const additionalQuestions = singular === "question" ? prompts.slice(1) : [];
  const visiblePrompts = singular === "question" ? prompts.slice(0, 1) : prompts;
  const [moreInitiallyOpen] = useState(() => additionalQuestions.some((prompt) => selected.includes(prompt.id)));
  const renderPrompt = (prompt: StructuredPrompt) => (
    <label className="hearing-check" key={prompt.id}>
      <input type="checkbox" checked={selected.includes(prompt.id)} onChange={() => onToggle(prompt.id)} />
      <span>{prompt.text}{prompt.rationale && <small>{prompt.rationale}</small>}</span>
    </label>
  );
  return (
    <fieldset className="hearing-prompts">
      <legend>{title}</legend>
      {visiblePrompts.map(renderPrompt)}
      {additionalQuestions.length > 0 && (
        <details className="hearing-more-questions" open={moreInitiallyOpen}>
          <summary>More suggested questions</summary>
          {additionalQuestions.map(renderPrompt)}
        </details>
      )}
      {custom.length > 0 && (
        <ul className="hearing-custom-items">
          {custom.map((text, index) => (
            <li key={index}>
              <span>{text}</span>
              <button
                type="button"
                className="hearing-icon-btn"
                aria-label={`Remove custom ${singular} ${index + 1}`}
                onClick={() => onCustom(custom.filter((_, position) => position !== index))}
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="hearing-add-prompt">
        <label className="field">
          <span>Custom {singular}</span>
          <input
            value={draft}
            maxLength={500}
            placeholder={`Add a ${singular}…`}
            onChange={(event) => onDraft(event.target.value)}
          />
        </label>
        <Button type="submit" size="sm" variant="outline" disabled={!draft.trim()}>
          Add {singular}
        </Button>
      </form>
    </fieldset>
  );
}

type PacketEntry = {
  id: string;
  title: string;
  context: string;
  order: number;
} & (
  | { kind: "local"; item: LocalCase }
  | { kind: "national"; item: InfrastructureAgendaItem }
  | { kind: "budget"; item: NationalBudgetAgendaItem }
);

type PromptDraft = { question: string; request: string };
const emptyDraft: PromptDraft = { question: "", request: "" };

function CaseEditor({
  entry, includedCount, titleRef, draft, onDraft, onMove, onDefer, onRemove, onUpdate,
}: {
  entry: PacketEntry;
  includedCount: number;
  titleRef: Ref<HTMLHeadingElement>;
  draft: PromptDraft;
  onDraft: (key: keyof PromptDraft, value: string) => void;
  onMove: (order: number) => void;
  onDefer: () => void;
  onRemove: () => void;
  onUpdate: (patch: Partial<Customization>) => void;
}) {
  const { title, item, order } = entry;
  const local = entry.kind === "local";
  const national = entry.kind === "national" ? entry.item : undefined;
  const lead = entry.kind === "budget" && entry.item.caseId.startsWith("lead:") ? entry.item : undefined;
  const contractId = national?.contractId ?? "";
  const threshold = national?.thresholdDays ?? 90;
  const href = local ? caseHref(entry.item.caseId)
    : entry.kind === "national" ? contractHref(entry.item.contractId, threshold)
      : lead ? nationalBudgetHref({ view: "discovery", fiscal_year: lead.fiscalYear, department_code: lead.departmentCode, q: lead.programCode })
        : nationalBudgetCaseHref(entry.item.caseId);
  const evidenceLabel = local ? "View case evidence" : national ? "View contract evidence" : lead ? "Open budget lead" : "Open case brief";
  const followupCount = item.selectedQuestionIds.length + item.selectedRequestIds.length + item.customQuestions.length + item.customRequests.length;
  const [followupsOpen, setFollowupsOpen] = useState(() => followupCount > 0 || !!draft.question || !!draft.request);
  const [notesInitiallyOpen] = useState(() => !!item.notes);
  const needDossier = !!national && (!national.recommendedQuestions || !national.recommendedRequests || !national.sources);
  const dossier = useQuery({
    queryKey: queryKeys.floodDossier(contractId, threshold),
    enabled: followupsOpen && needDossier,
    queryFn: ({ signal }) => fetchJson<ContractDossierData>(
      `/api/flood-contracts/${encodeURIComponent(contractId)}?threshold_days=${threshold}`, signal,
    ),
  }, queryClient);
  const dossierData = dossier.data;
  useEffect(() => {
    if (!national || !needDossier || !dossierData) return;
    const current = agendaStore.getState().nationalContracts.find((candidate) => candidate.contractId === national.contractId);
    if (current?.addedAt !== national.addedAt || current.thresholdDays !== national.thresholdDays) return;
    agendaStore.updateNationalContract(national.contractId, {
      recommendedQuestions: dossierData.structured_questions,
      recommendedRequests: dossierData.structured_requests,
      sources: dossierData.citations,
    });
  }, [national, needDossier, dossierData]);
  const followups = national ? nationalFollowups(national) : {
    questions: item.recommendedQuestions ?? [],
    requests: item.recommendedRequests ?? [],
  };
  const finding = local ? entry.item.summaryFinding
    : entry.kind === "national" ? entry.item.projectDescription : entry.item.headlineSignal;
  const metrics = local ? [
    ["Reported program gap", formatCompactPhp(entry.item.programGapPhp)],
    ["Utilization", [formatPct(entry.item.earlierPct), formatPct(entry.item.latestPct)].join(" → ")],
    ["Gap / annual regular income", formatPct(entry.item.gapAriPct, 2)],
  ] : entry.kind === "national" ? [
    ["Contract cost", formatCompactPhp(entry.item.contractCostPhp)],
    ["Schedule variance", entry.item.maxVarianceDays == null ? "Unavailable" : `${entry.item.maxVarianceDays} ${plural(entry.item.maxVarianceDays, "day")}`],
    ["Award / approved budget", formatPct(entry.item.awardRatioPct, 2)],
  ] : [
    ["Empowered office", entry.item.empoweredOffice || "Unknown"],
    ["Earliest verified public date", entry.item.earliestPublicDate || "Unknown"],
  ];

  function toggle(kind: "selectedQuestionIds" | "selectedRequestIds", promptId: string) {
    const ids = item[kind];
    onUpdate({ [kind]: ids.includes(promptId) ? ids.filter((id) => id !== promptId) : [...ids, promptId] });
  }

  return (
    <article className="hearing-case" aria-label={title}>
      <header className="hearing-case-header">
        <div>
          <h2 ref={titleRef} tabIndex={-1}>{title}</h2>
          <p>{entry.context}</p>
          {entry.kind === "local" && entry.item.lguType && <p>{entry.item.lguType}</p>}
          {entry.kind === "national" && entry.item.implementingOffice && <p>{entry.item.implementingOffice}</p>}
        </div>
        <a className="hearing-evidence-link" href={href}>{evidenceLabel} <ArrowRight size={15} aria-hidden="true" /></a>
      </header>

      <dl className="hearing-case-metrics">
        {metrics.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {finding && <p className="hearing-case-finding">{finding}</p>}

      <div className="hearing-case-actions" role="group" aria-label="Case actions">
        {!item.deferred && (
          <div className="hearing-order-actions" role="group" aria-label="Packet order">
            <Button size="sm" variant="outline" className="hearing-icon-btn" aria-label="Move up" title="Move up in packet" disabled={order <= 1} onClick={() => onMove(order - 1)}>
              <ArrowUp aria-hidden="true" />
            </Button>
            <Button size="sm" variant="outline" className="hearing-icon-btn" aria-label="Move down" title="Move down in packet" disabled={order >= includedCount} onClick={() => onMove(order + 1)}>
              <ArrowDown aria-hidden="true" />
            </Button>
          </div>
        )}
        <Button size="sm" variant="outline" onClick={onDefer}>
          {item.deferred ? <RotateCcw aria-hidden="true" /> : <Clock aria-hidden="true" />}
          {item.deferred ? "Restore to packet" : "Defer"}
        </Button>
        <Button size="sm" variant="ghost" className="hearing-danger" onClick={onRemove}>
          <Trash2 aria-hidden="true" /> Remove
        </Button>
        {item.deferred && <span className="hearing-muted">Excluded from this packet</span>}
      </div>

      <details className="hearing-case-disclosure" open={followupsOpen} onToggle={(event) => setFollowupsOpen(event.currentTarget.open)}>
        <summary>
          <span>Follow-ups <small>{formatCount(followupCount)} included</small></span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="hearing-case-body">
          <p className="hearing-muted">Select suggestions or add your own to include them in the packet.</p>
          {needDossier && dossier.isFetching && <p className="hearing-muted" role="status">Loading contract suggestions…</p>}
          {needDossier && dossier.isError && (
            <ErrorState message="Contract suggestions could not be loaded. You can still add your own." onRetry={() => void dossier.refetch()} />
          )}
          <PromptEditor
            title="Hearing questions"
            singular="question"
            prompts={followups.questions}
            selected={item.selectedQuestionIds}
            custom={item.customQuestions}
            draft={draft.question}
            onDraft={(value) => onDraft("question", value)}
            onToggle={(id) => toggle("selectedQuestionIds", id)}
            onCustom={(customQuestions) => onUpdate({ customQuestions })}
          />
          <PromptEditor
            title="Document requests"
            singular="request"
            prompts={followups.requests}
            selected={item.selectedRequestIds}
            custom={item.customRequests}
            draft={draft.request}
            onDraft={(value) => onDraft("request", value)}
            onToggle={(id) => toggle("selectedRequestIds", id)}
            onCustom={(customRequests) => onUpdate({ customRequests })}
          />
        </div>
      </details>
      <details className="hearing-case-disclosure" open={notesInitiallyOpen}>
        <summary>Analyst notes <ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="hearing-case-body">
          <label className="field hearing-notes">
            <span className="sr-only">Analyst deliberation notes</span>
            <textarea
              rows={3}
              maxLength={2000}
              placeholder="Record verification notes or hearing follow-ups…"
              value={item.notes}
              onChange={(event) => onUpdate({ notes: event.target.value })}
            />
          </label>
        </div>
      </details>
    </article>
  );
}

function SourceReference({ source }: { source: string }) {
  const match = /(https?:\/\/[^\s]+)/i.exec(source);
  if (!match) return source;
  return <>{source.slice(0, match.index)}<a className="print-url" href={match[0]} target="_blank" rel="noreferrer">{match[0]}</a>{source.slice(match.index + match[0].length)}</>;
}

function DocumentList({ title, items, sources = false }: { title: string; items: string[]; sources?: boolean }) {
  if (!items.length) return null;
  return (
    <section className="hearing-document-list">
      <h4>{title}</h4>
      <ul>{items.map((item, index) => <li key={index}>{sources ? <SourceReference source={item} /> : item}</li>)}</ul>
    </section>
  );
}

function DocumentPreview({ document, label = "Hearing document" }: { document: HearingDocument; label?: string }) {
  return (
    <section className="hearing-document" aria-label={label}>
      <header>
        {document.title !== document.authority && <p>{document.authority}</p>}
        <h2>{document.title || document.authority}</h2>
        <dl>
          {document.metadata.filter(([, value]) => value).map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {document.scope && <p className="hearing-preformatted">{document.scope}</p>}
        <p>{document.caveat}</p>
      </header>
      {document.cases.length === 0 && <p>No active cases in this packet.</p>}
      {document.cases.map((item, index) => (
        <article className="hearing-document-case" data-budget-evidence={item.stages ? "true" : undefined} aria-label={item.title} key={`${item.id}:${index}`}>
          <header>
            <h3>{index + 1}. {item.title}</h3>
            <p>{item.context}</p>
          </header>
          <h4>Evidence and sources</h4>
          <table className="hearing-document-facts" aria-label={`${item.title} evidence`}>
            <tbody>
              {agendaEvidence(document, item).map(([label, value], position) => (
                <tr key={position}><th scope="row">{label}</th><td>{value}</td></tr>
              ))}
            </tbody>
          </table>
          {item.stages && <BudgetEvidenceTable stages={item.stages} compact printable caption="Budget stage evidence" />}
          <DocumentList title="Source provenance" items={item.sources.length ? item.sources : ["Source citations unavailable."]} sources={!!item.stages} />
          <DocumentList title="Hearing questions" items={item.questions} />
          <DocumentList title="Document requests" items={item.requests} />
          {item.notes && (
            <section className="hearing-document-list">
              <h4>Analyst deliberation notes</h4>
              <p className="hearing-preformatted">{item.notes}</p>
            </section>
          )}
        </article>
      ))}
    </section>
  );
}

function projectionRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
}

function projectionStages(raw: unknown): BudgetStageRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const strings = (record: Record<string, unknown>, keys: string[]) => keys.every((key) => typeof record[key] === "string");
  const nullableStrings = (record: Record<string, unknown>, keys: string[]) =>
    keys.every((key) => record[key] == null || typeof record[key] === "string");
  return raw.filter((value): value is BudgetStageRecord => {
    const stage = projectionRecord(value);
    const amount = projectionRecord(stage.amount);
    return strings(stage, ["stage_id", "stage_label", "funding_class", "scope_type", "scope_note", "what_it_proves", "empowered_office", "verification_tier"]) &&
      nullableStrings(stage, ["document_date", "first_verified_public_date", "instrument_ref", "what_remains_unknown"]) &&
      Number.isSafeInteger(stage.fiscal_year) &&
      typeof amount.status === "string" && (amount.centavos === null || Number.isSafeInteger(amount.centavos)) &&
      nullableStrings(amount, ["display_override", "reason", "unit_note"]) &&
      Array.isArray(stage.citations) && stage.citations.every((value) => {
        const citation = projectionRecord(value);
        return strings(citation, ["document_title", "issuer", "section", "page_or_table", "url"]) &&
          nullableStrings(citation, ["document_date", "first_verified_public_date"]);
      });
  });
}

function readProjection(raw: Record<string, unknown>): HearingDocument {
  const isString = (value: unknown): value is string => typeof value === "string";
  const string = (value: unknown) => isString(value) ? value : "";
  const list = (value: unknown) => Array.isArray(value) ? value.filter(isString) : [];
  const rows = (value: unknown): EvidenceRow[] => Array.isArray(value)
    ? value.filter((row): row is EvidenceRow => Array.isArray(row) && row.length === 2 && row.every(isString))
    : [];
  const cases = Array.isArray(raw.cases) ? raw.cases : [];
  return {
    authority: string(raw.authority),
    title: string(raw.title),
    metadata: rows(raw.metadata),
    scope: string(raw.scope),
    caveat: string(raw.caveat),
    cases: cases.flatMap((value, index) => {
      const item = projectionRecord(value);
      if (!Object.keys(item).length) return [];
      return [{
        id: string(item.id) || String(index),
        title: string(item.title) || string(item.id) || "Untitled case",
        context: string(item.context),
        evidence: rows(item.evidence),
        sources: list(item.sources),
        questions: list(item.questions),
        requests: list(item.requests),
        notes: string(item.notes),
        stages: projectionStages(item.stages),
      }];
    }),
  };
}

function packetEntries(state: HearingAgendaState, authority: Authority): PacketEntry[] {
  let order = 0;
  if (authority === "local") {
    return state.localCases.map((item) => ({
      id: item.caseId,
      kind: "local",
      item,
      title: item.lguName,
      context: [item.province, "FY" + (item.year - 1) + "–FY" + item.year].filter(Boolean).join(" · "),
      order: item.deferred ? 0 : ++order,
    }));
  }
  if (authority === "budget") {
    return state.nationalBudgetCases.map((item) => ({
      id: item.scopedKey || item.caseId,
      kind: "budget",
      item,
      title: item.projectTitle,
      context: budgetIdentity(item),
      order: item.deferred ? 0 : ++order,
    }));
  }
  return state.nationalContracts.map((item) => ({
    id: item.contractId,
    kind: "national",
    item,
    title: item.contractId,
    context: [item.location, "FY" + item.fiscalYear].filter(Boolean).join(" · "),
    order: item.deferred ? 0 : ++order,
  }));
}

function SessionDetails({ state, local }: { state: HearingAgendaState; local: boolean }) {
  const fields = [
    ...(local ? [
      ["meetingTitle", "Hearing title", "text"],
      ["chairOffice", "Chair or convening office", "text"],
    ] as const : []),
    ["meetingDate", "Target date", "date"],
    ["preparedBy", "Prepared by", "text"],
  ] as const;
  const conveningPresets = [
    { label: "RDRRMC / BLGF", value: "Regional DRRMC & BLGF Regional Office" },
    { label: "Sanggunian Finance", value: "Sanggunian Committee on Appropriations & Finance" },
    { label: "LDRRMC Secretariat", value: "Local Disaster Risk Reduction and Management Council (LDRRMC) Secretariat" },
  ];

  return (
    <details className="hearing-session" style={{ minWidth: 0 }}>
      <summary>Session details <ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="hearing-session-fields" style={{ minWidth: 0 }}>
        {fields.map(([key, label, type]) => (
          <label className="field" key={key}>
            {label}
            <input type={type} value={state[key]} onChange={(event) => agendaStore.updateMetadata({ [key]: event.target.value })} />
          </label>
        ))}
        {local && (
          <>
            <div className="hearing-session-note" role="group" aria-label="Convening authority presets" style={{ minWidth: 0 }}>
              <span className="hearing-muted" style={{ display: "block", marginBottom: 4 }}>Convening authority presets</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {conveningPresets.map((preset) => (
                  <Button
                    key={preset.value}
                    type="button"
                    size="sm"
                    style={{ whiteSpace: "normal", height: "auto", textAlign: "left" }}
                    variant={state.chairOffice === preset.value ? "secondary" : "outline"}
                    onClick={() => agendaStore.updateMetadata({ chairOffice: preset.value })}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>
            <label className="field hearing-session-note">
              Opening scope note
              <textarea rows={3} value={state.openingNote} onChange={(event) => agendaStore.updateMetadata({ openingNote: event.target.value })} />
            </label>
          </>
        )}
        <p className="hearing-session-note hearing-muted">Target date and preparer are shared by all packets.</p>
      </div>
    </details>
  );
}

function PacketReview({ document, basename, loadingEvidence, hasEditableCases, titleRef }: {
  document: HearingDocument;
  basename: string;
  loadingEvidence: boolean;
  hasEditableCases: boolean;
  titleRef: Ref<HTMLHeadingElement>;
}) {
  const [formatsOpen, setFormatsOpen] = useState(false);
  const canExport = document.cases.length > 0 && !loadingEvidence;
  const canExportEditable = hasEditableCases && !loadingEvidence;
  const formats = [
    { label: "Editable packet JSON (.json)", suffix: "-editable.json", type: "application/json", enabled: canExportEditable,
      serialize: (packet: HearingDocument) => JSON.stringify(agendaStore.exportEditablePacket(packet), null, 2) },
    { label: "JSON summary (read-only)", suffix: ".json", type: "application/json", enabled: canExport,
      serialize: (packet: HearingDocument) => JSON.stringify(packet, null, 2) },
    { label: "Markdown (.md)", suffix: ".md", type: "text/markdown;charset=utf-8", enabled: canExport, serialize: markdown },
    { label: "CSV spreadsheet", suffix: ".csv", type: "text/csv;charset=utf-8", enabled: canExport, serialize: csv },
  ];

  return (
    <section className="hearing-review" aria-labelledby="hearing-review-title">
      <header className="hearing-review-bar hearing-controls">
        <div>
          <h2 id="hearing-review-title" ref={titleRef} tabIndex={-1}>Review packet</h2>
          <p>{document.authority} · {formatCount(document.cases.length)} included</p>
          {loadingEvidence && <p className="hearing-muted">Exports will be available when evidence finishes loading.</p>}
          {document.cases.length === 0 && <p className="hearing-muted">Restore or add a case to print the packet or export a summary.</p>}
        </div>
        <div className="hearing-review-actions">
          <Button disabled={!canExport} onClick={() => window.print()}>
            <Printer aria-hidden="true" /> Print A4 PDF
          </Button>
          <Popover.Root open={formatsOpen} onOpenChange={setFormatsOpen}>
            <Popover.Trigger asChild>
              <Button variant="outline" disabled={!canExportEditable}>
                More formats <ChevronDown aria-hidden="true" />
              </Button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content className="hearing-formats" aria-label="Download formats" align="end" sideOffset={6}>
                {formats.map(({ label, suffix, type, enabled, serialize }) => (
                  <Button variant="ghost" key={suffix} disabled={!enabled} onClick={() => {
                    const filename = basename + suffix;
                    downloadFile(filename, type, serialize(document));
                    setFormatsOpen(false);
                    actionToast.show({
                      message: `Downloaded ${filename}`,
                      tone: "ok",
                    });
                  }}>
                    <Download aria-hidden="true" /> {label}
                  </Button>
                ))}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </div>
      </header>
      <DocumentPreview document={document} />
    </section>
  );
}

const countFormatter = new Intl.NumberFormat("en-PH");
const formatCount = (count: number) => countFormatter.format(count);
const compactLayout = "(max-width: 760px)";

function shortlistTransitionName(id: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `hr-${(hash >>> 0).toString(16)}`;
}

function runViewTransition(update: () => void): void {
  if (
    typeof document !== "undefined" &&
    typeof document.startViewTransition === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    document.startViewTransition(() => {
      flushSync(update);
    });
    return;
  }
  update();
}

const ReplayAgenda = lazy(() => import("./budget-replay/ReplayAgenda"));

export default function HearingAgenda() {
  const { search } = useLocationState();
  if (new URLSearchParams(search).get("packet") === "replay") return <ReplayAgenda />;
  return <HearingAgendaWorkspace />;
}

function HearingAgendaWorkspace() {
  const state = useHearingAgenda();
  const saveStatus = useAgendaSaveStatus();
  const { search: locationSearch } = useLocationState();
  const packetParam = new URLSearchParams(locationSearch).get("packet");
  const authority: Authority = packetParam === "national" || packetParam === "budget" ? packetParam : "local";
  const local = authority === "local";
  const budget = authority === "budget";
  const [mode, setMode] = useState<"edit" | "review">("edit");
  const [printing, setPrinting] = useState(false);
  const [selection, setSelection] = useState<Partial<Record<Authority, string>>>({});
  const [compactEditor, setCompactEditor] = useState(false);
  const [searches, setSearches] = useState<Partial<Record<Authority, string>>>({});
  const [drafts, setDrafts] = useState<Partial<Record<Authority, Record<string, PromptDraft>>>>({});
  const [addingLocal, setAddingLocal] = useState(false);
  const [budgetPickerOpen, setBudgetPickerOpen] = useState(false);
  const [addingBudgetId, setAddingBudgetId] = useState<string>();
  const [failedBudgetAdd, setFailedBudgetAdd] = useState<NationalBudgetCaseSummary>();
  const [pending, setPending] = useState(false);
  const [failedAdd, setFailedAdd] = useState<{ row: ExploreRow; message: string }>();
  const [confirmClear, setConfirmClear] = useState(false);
  const [removal, setRemoval] = useState<{ title: string; restore: () => void }>();
  const [syncingDocket, setSyncingDocket] = useState(false);
  const [syncedDocketId, setSyncedDocketId] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState("");
  const [legacyPreview, setLegacyPreview] = useState<{ document: HearingDocument; warnings: string[] }>();
  const importInputRef = useRef<HTMLInputElement>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const budgetCases = useQuery({
    queryKey: queryKeys.nationalBudgetList(""),
    queryFn: ({ signal }) => fetchJson<NationalBudgetCasesResponse>("/api/national-budget/cases", signal),
    enabled: budget,
  }, queryClient);
  const shortlistedBudgetKeys = new Set(state.nationalBudgetCases.map((item) => item.scopedKey || item.caseId));
  const availableBudgetCases = budgetCases.data?.cases.filter((item) =>
    item.verification_tier !== "derived_lead" &&
    !shortlistedBudgetKeys.has(item.scoped_key) && !shortlistedBudgetKeys.has(item.case_id),
  ) ?? [];
  const docketStatusQuery = useQuery({
    queryKey: ["dockets-status"],
    queryFn: ({ signal }) => fetchJson<{ enabled: boolean; auth_required: boolean; storage: string }>("/api/dockets/status", signal),
  }, queryClient);
  const caseTitle = useRef<HTMLHeadingElement>(null);
  const shortlistTitle = useRef<HTMLHeadingElement>(null);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const addSearch = useRef<HTMLInputElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const shortlistRows = useRef(new Map<string, HTMLButtonElement>());
  const authoritiesListRef = useRef<HTMLDivElement>(null);
  const authoritiesIndicatorRef = useSlidingIndicator(
    authoritiesListRef,
    '[data-state="active"]',
    [authority],
    { observeAttributes: true, bottomBar: true, duration: 0.22 },
  );
  const nextFocus = useRef<"case" | "shortlist" | "review" | "reviewButton" | "picker" | "undo" | "import" | null>(null);

  const entries = packetEntries(state, authority);
  const included = entries.filter((entry) => entry.order > 0);
  const deferred = entries.filter((entry) => entry.order === 0);
  const selected = entries.find((entry) => entry.id === selection[authority]) ?? included[0] ?? deferred[0];
  const shortlistSearch = searches[authority] ?? "";
  const terms = shortlistSearch.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matches = (entry: PacketEntry) => {
    const text = (entry.title + " " + entry.context).toLocaleLowerCase();
    return terms.every((term) => text.includes(term));
  };
  const visibleIncluded = included.filter(matches);
  const visibleDeferred = deferred.filter(matches);

  const missing = state.localCases.filter(needsBrief);
  const briefs = useQueries({ queries: missing.map((item) => briefOptions(item.caseId)) }, queryClient);

  useEffect(() => {
    const latest = new Map<string, LocalCase>(agendaStore.getState().localCases.map((item) => [item.caseId, item]));
    missing.forEach((item, index) => {
      const brief = briefs[index].data;
      const current = latest.get(item.caseId);
      if (brief && current && needsBrief(current)) hydrateCase(current, brief);
    });
  }, [missing, briefs]);

  useEffect(() => {
    const request = nextFocus.current;
    const selectedRow = selected && shortlistRows.current.get(selected.id);
    const targets = {
      case: caseTitle.current,
      shortlist: selectedRow || shortlistTitle.current,
      review: reviewTitle.current,
      reviewButton: reviewButton.current,
      picker: addSearch.current,
      undo: undoButton.current,
      import: importButton.current,
    };
    if (request) {
      nextFocus.current = null;
      targets[request]?.focus();
    }
  });

  useEffect(() => {
    // The browser print command also works directly from the editor.
    const beforePrint = () => flushSync(() => setPrinting(true));
    const afterPrint = () => setPrinting(false);
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  }, []);

  async function quickAdd(row: ExploreRow) {
    setPending(true);
    setFailedAdd(undefined);
    try {
      const brief = await queryClient.fetchQuery(briefOptions(row.case_id));
      agendaStore.addLocalCase({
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
      });
      setSelection((previous) => ({ ...previous, local: row.case_id }));
      setSearches((previous) => ({ ...previous, local: "" }));
      nextFocus.current = "picker";
    } catch {
      setFailedAdd({ row, message: "Could not load evidence for " + row["LGU NAME"] + ". Try adding this case again." });
    } finally {
      setPending(false);
    }
  }

  async function quickAddBudget(summary: NationalBudgetCaseSummary) {
    if (addingBudgetId) return;
    const id = summary.case_id;
    setAddingBudgetId(id);
    setFailedBudgetAdd(undefined);
    try {
      const detail = await queryClient.fetchQuery({
        queryKey: queryKeys.nationalBudgetCase(id),
        queryFn: ({ signal }) => fetchJson<NationalBudgetCaseDetail>(`/api/national-budget/cases/${encodeURIComponent(id)}`, signal),
      });
      const item = budgetCaseInput(detail);
      const added = agendaStore.addNationalBudgetCase(item);
      setSelection((previous) => ({ ...previous, budget: item.scopedKey || item.caseId }));
      setSearches((previous) => ({ ...previous, budget: "" }));
      if (new URLSearchParams(window.location.search).get("packet") === "budget") nextFocus.current = "shortlist";
      actionToast.show({ message: `${added ? "Added" : "Already shortlisted"} · ${item.projectTitle}`, tone: "ok" });
    } catch {
      setFailedBudgetAdd(summary);
    } finally {
      setAddingBudgetId(undefined);
    }
  }

  function switchAuthority(value: string) {
    const params = new URLSearchParams(locationSearch);
    if (value === "national" || value === "budget") params.set("packet", value);
    else params.delete("packet");
    setCompactEditor(false);
    setConfirmClear(false);
    navigate("/hearing-agenda" + (params.size ? "?" + params : ""), true);
  }

  function openCase(entry: PacketEntry) {
    if (window.matchMedia(compactLayout).matches) nextFocus.current = "case";
    setSelection((previous) => ({ ...previous, [authority]: entry.id }));
    setCompactEditor(true);
    setConfirmClear(false);
  }

  function showShortlist() {
    nextFocus.current = "shortlist";
    setCompactEditor(false);
  }

  function showReview() {
    nextFocus.current = "review";
    setMode("review");
  }

  function editPacket() {
    if (compactEditor && window.matchMedia(compactLayout).matches) nextFocus.current = "case";
    else nextFocus.current = included.length ? "reviewButton" : "shortlist";
    setMode("edit");
  }

  function removeCase(entry: PacketEntry) {
    const index = entries.indexOf(entry);
    const restore = entry.kind === "local"
      ? () => agendaStore.restoreLocalCase(entry.item, index)
      : entry.kind === "budget"
        ? () => agendaStore.restoreNationalBudgetCase(entry.item, index)
        : () => agendaStore.restoreNationalContract(entry.item, index);
    actionToast.dismiss();
    nextFocus.current = "undo";
    runViewTransition(() => {
      if (entry.kind === "local") agendaStore.removeLocalCase(entry.id);
      else if (entry.kind === "budget") agendaStore.removeNationalBudgetCase(entry.id);
      else agendaStore.removeNationalContract(entry.id);
      setRemoval({ title: entry.title, restore });
      setCompactEditor(false);
    });
  }

  function clearPacket() {
    if (local) agendaStore.clearLocalCases();
    else if (budget) agendaStore.clearNationalBudgetCases();
    else agendaStore.clearNationalContracts();
    setDrafts((previous) => ({ ...previous, [authority]: undefined }));
    setSearches((previous) => ({ ...previous, [authority]: "" }));
    setSelection((previous) => ({ ...previous, [authority]: undefined }));
    setRemoval(undefined);
    setConfirmClear(false);
    showShortlist();
  }

  function renderRows(rows: PacketEntry[]) {
    return (
      <ol className="hearing-shortlist-rows">
        {rows.map((entry) => (
          <li
            key={entry.id}
            className="hearing-shortlist-item"
            style={printing ? undefined : { viewTransitionName: shortlistTransitionName(entry.id) }}
          >
            <button
              type="button"
              className="hearing-shortlist-row"
              aria-current={entry.id === selected?.id ? "true" : undefined}
              ref={(node) => {
                if (node) shortlistRows.current.set(entry.id, node);
                else shortlistRows.current.delete(entry.id);
              }}
              onClick={() => openCase(entry)}
            >
              {entry.order > 0
                ? <span className="hearing-row-order" aria-label={"Position " + entry.order}>{entry.order}</span>
                : <Clock className="hearing-row-order" size={15} aria-label="Deferred" />}
              <span className="hearing-row-identity">
                <strong>{entry.title}</strong>
                <span>{entry.context}</span>
              </span>
              <ChevronRight className="hearing-row-chevron" size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
    );
  }

  const loadingEvidence = (budget && !!addingBudgetId) || (local && (pending || missing.some((item, index) => !item.deferred && briefs[index].isPending)));
  const addAction = local
    ? <Button variant={entries.length ? "outline" : "default"} aria-expanded={addingLocal} aria-controls="hearing-add-lgus" onClick={() => {
        if (!addingLocal) nextFocus.current = "picker";
        setAddingLocal(!addingLocal);
      }}><Plus aria-hidden="true" /> Add LGUs</Button>
    : budget
      ? <Button variant={entries.length ? "outline" : "default"} aria-expanded={budgetPickerOpen} aria-controls="hearing-add-budget" onClick={() => setBudgetPickerOpen(!budgetPickerOpen)}>
        <Plus aria-hidden="true" /> Add budget cases
      </Button>
      : <Button asChild variant={entries.length ? "outline" : "default"}><a href="/flood-contracts"><Plus aria-hidden="true" /> Add contracts</a></Button>;

  const packet = mode === "review" || printing ? createDocument(state, authority) : null;
  const basename = local ? "local-ldrrmf-hearing-agenda" : budget ? "national-budget-oversight-packet" : "national-dpwh-review-packet";

  async function syncServerDocket() {
    setSyncingDocket(true);
    try {
      const response = await fetch("/api/dockets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docket_id: syncedDocketId || undefined,
          authority,
          title: local ? state.meetingTitle : budget ? budgetAuthority : nationalAuthority,
          chair_office: state.chairOffice,
          meeting_date: state.meetingDate,
          prepared_by: state.preparedBy,
          opening_note: state.openingNote,
          payload: {
            localCases: state.localCases,
            nationalContracts: state.nationalContracts,
            nationalBudgetCases: state.nationalBudgetCases,
          },
        }),
      });
      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      const saved = (await response.json()) as { docket_id: string; version: number };
      setSyncedDocketId(saved.docket_id);
      actionToast.show({ message: `Synced docket ${saved.docket_id} (v${saved.version})`, tone: "ok" });
    } catch (err) {
      actionToast.show({
        message: err instanceof Error ? err.message : "Could not sync docket to server.",
      });
    } finally {
      setSyncingDocket(false);
    }
  }

  async function handleImportJson(file: File | undefined) {
    if (!file) return;
    setImportStatus("");
    try {
      const raw = await file.text();
      const result = agendaStore.importPacket(raw);
      const { localAdded, nationalAdded, budgetAdded } = result;
      if (result.kind === "projection_only" && result.projectionDocument) {
        setLegacyPreview({ document: readProjection(result.projectionDocument), warnings: result.warnings });
      } else {
        setLegacyPreview(undefined);
        const counts = { local: localAdded, national: nationalAdded, budget: budgetAdded };
        const affected = authorities.filter((value) => counts[value] > 0);
        if (affected.length === 1 && affected[0] !== authority) {
          nextFocus.current = "import";
          switchAuthority(affected[0]);
        }
      }
      const message = `Imported ${formatCount(localAdded)} local, ${formatCount(nationalAdded)} national DPWH, and ${formatCount(budgetAdded)} national budget cases.`;
      setImportStatus(message);
      actionToast.show({ message, tone: result.kind === "projection_only" ? "default" : "ok" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not import JSON packet.";
      setImportStatus(message);
      actionToast.show({ message, tone: "warn" });
    }
  }

  return (
    <div className="hearing-agenda">
      <Tabs.Root value={authority} onValueChange={switchAuthority}>
        <div className="hearing-controls">
          <PageHeader
            title={authorityTitles[authority]}
            subtitle={<>
              <span className="hearing-packet-count">{formatCount(included.length)} included</span>
              <span aria-hidden="true">·</span>
              <span>{formatCount(deferred.length)} deferred</span>
              {saveStatus === "saved" && <span className="hearing-saved badge badge-neutral"><Check size={13} aria-hidden="true" /> Saved on this device</span>}
            </>}
            actions={mode === "review"
              ? <Button variant="outline" onClick={editPacket}><ArrowLeft aria-hidden="true" /> Edit packet</Button>
              : <>
                <Button asChild variant="outline"><a href="/hearing-agenda?packet=procurement&amp;scope=local">Procurement packets</a></Button>
                <Button ref={importButton} variant="outline" onClick={() => importInputRef.current?.click()}>Import JSON</Button>
                {included.length > 0 && <Button ref={reviewButton} onClick={showReview}>Review packet <ArrowRight aria-hidden="true" /></Button>}
                {!included.length && deferred.length > 0 && (
                  <Button variant="outline" disabled={loadingEvidence} onClick={() => {
                    const filename = basename + "-editable.json";
                    const payload = agendaStore.exportEditablePacket(createDocument(state, authority));
                    downloadFile(filename, "application/json", JSON.stringify(payload, null, 2));
                    actionToast.show({ message: `Downloaded ${filename}`, tone: "ok" });
                  }}>Editable packet JSON (.json)</Button>
                )}
              </>}
          />
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Import hearing packet JSON"
            onChange={(event) => {
              void handleImportJson(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
          <Button asChild variant="outline" className="brief-no-print">
            <a href="/hearing-agenda?packet=replay">Budget comparisons</a>
          </Button>
          <Tabs.List
            ref={authoritiesListRef}
            className="hearing-authorities has-sliding-indicator"
            aria-label="Review authority"
          >
            <span
              ref={authoritiesIndicatorRef}
              className="sliding-indicator hearing-authorities-indicator"
              aria-hidden="true"
              role="presentation"
            />
            <Tabs.Trigger value="local">Local LDRRMF</Tabs.Trigger>
            <Tabs.Trigger value="national">National DPWH</Tabs.Trigger>
            <Tabs.Trigger value="budget">National Budget</Tabs.Trigger>
          </Tabs.List>
          <nav className="hearing-stepper" aria-label="Hearing packet progress">
            <ol className="hearing-stepper-list">
              {(() => {
                const currentStep = mode === "review" ? 3 : selected ? 2 : 1;
                return (
                  <>
                    <li>
                      <button
                        type="button"
                        className="hearing-step-btn"
                        data-active={currentStep === 1}
                        data-done={currentStep > 1}
                        aria-current={currentStep === 1 ? "step" : undefined}
                        onClick={() => {
                          if (mode === "review") editPacket();
                          showShortlist();
                        }}
                      >
                        <span className="hearing-step-num" aria-hidden="true">{currentStep > 1 ? <Check size={12} /> : "1"}</span>
                        <span><span className="sr-only">Step 1: </span>Shortlist ({included.length})</span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        className="hearing-step-btn"
                        data-active={currentStep === 2}
                        data-done={currentStep > 2}
                        aria-current={currentStep === 2 ? "step" : undefined}
                        disabled={!entries.length}
                        onClick={() => {
                          if (mode === "review") editPacket();
                          else if (selected) openCase(selected);
                        }}
                      >
                        <span className="hearing-step-num" aria-hidden="true">{currentStep > 2 ? <Check size={12} /> : "2"}</span>
                        <span><span className="sr-only">Step 2: </span>Questions &amp; records</span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        className="hearing-step-btn"
                        data-active={currentStep === 3}
                        aria-current={currentStep === 3 ? "step" : undefined}
                        disabled={!included.length}
                        onClick={() => {
                          if (mode !== "review" && included.length) showReview();
                        }}
                      >
                        <span className="hearing-step-num" aria-hidden="true">3</span>
                        <span><span className="sr-only">Step 3: </span>Preview &amp; print</span>
                      </button>
                    </li>
                  </>
                );
              })()}
            </ol>
          </nav>
          {budget && mode === "edit" && <p className="hearing-muted hearing-budget-caveat">{budgetCaveat}</p>}
          <div aria-live="polite" aria-atomic="true">
            {importStatus && <div className="hearing-feedback"><p>{importStatus}</p></div>}
          </div>
          {legacyPreview && (
            <section className="hearing-legacy-preview" aria-labelledby="hearing-legacy-title">
              <div className="hearing-feedback">
                <div>
                  <h2 id="hearing-legacy-title">Read-only legacy packet preview</h2>
                  {legacyPreview.warnings.map((warning) => <p key={warning}>{warning}</p>)}
                </div>
                <Button size="sm" variant="outline" onClick={() => {
                  nextFocus.current = mode === "edit" ? "import" : "review";
                  setLegacyPreview(undefined);
                }}>Dismiss preview</Button>
              </div>
              <DocumentPreview document={legacyPreview.document} label="Legacy hearing document" />
            </section>
          )}
          {saveStatus === "unsaved" && (
            <div className="hearing-feedback hearing-save-error">
              <p role="alert">Changes are unsaved. Keep this page open and retry saving.</p>
              <Button size="sm" variant="outline" onClick={agendaStore.retrySave}>Retry save</Button>
            </div>
          )}
          {removal && (
            <div className="hearing-feedback">
              <p role="status">Removed {removal.title}.</p>
              <Button ref={undoButton} size="sm" variant="outline" onClick={() => {
                nextFocus.current = mode === "review" ? "review" : "shortlist";
                runViewTransition(() => {
                  removal.restore();
                  setRemoval(undefined);
                });
              }}>Undo</Button>
            </div>
          )}
          {mode === "review" && loadingEvidence && <p className="hearing-muted" role="status">Loading case evidence…</p>}
          {local && mode === "review" && failedAdd && (
            <ErrorState message={failedAdd.message} onRetry={() => void quickAdd(failedAdd.row)} />
          )}
          {local && missing.map((item, index) => !item.deferred && briefs[index].isError && (
            <ErrorState key={item.caseId} message={"Evidence for " + item.lguName + " could not be loaded. The packet includes the available shortlist evidence."} onRetry={() => void briefs[index].refetch()} />
          ))}
        </div>
        {authorities.map((value) => (
          <Tabs.Content className="hearing-packet-panel" key={value} value={value}>
            {authority === value && (mode === "review" && packet
              ? <PacketReview key={authority} document={packet} basename={basename} loadingEvidence={loadingEvidence} hasEditableCases={entries.length > 0} titleRef={reviewTitle} />
              : (
                <div className="hearing-controls">
                  <div className="hearing-workspace" data-compact-editor={compactEditor && !!selected}>
                    <div className="hearing-sidebar">
                      <section className="hearing-shortlist" aria-labelledby="hearing-shortlist-title">
                        <header className="hearing-shortlist-head">
                          <h2 id="hearing-shortlist-title" ref={shortlistTitle} tabIndex={-1}>Shortlist</h2>
                          {addAction}
                        </header>
                        {local && (
                          <div id="hearing-add-lgus" className="hearing-picker" hidden={!addingLocal}>
                            {addingLocal && <>
                              <LguPicker label="Search LGUs to add" inputRef={addSearch} selected={state.localCases.map((item) => item.caseId)} disabled={pending} onAdd={(row) => void quickAdd(row)} />
                              {pending && <p className="hearing-muted" role="status">Adding case…</p>}
                              {failedAdd && <ErrorState message={failedAdd.message} onRetry={() => void quickAdd(failedAdd.row)} />}
                              <a href="/explore">Browse Priority Explorer</a>
                            </>}
                          </div>
                        )}
                        {budget && (
                          <div id="hearing-add-budget" className="hearing-picker" hidden={!budgetPickerOpen}>
                            {budgetPickerOpen && <>
                              {budgetCases.isPending && <p className="hearing-muted" role="status">Loading verified budget cases…</p>}
                              {budgetCases.isError && <ErrorState message="Verified budget cases could not be loaded." onRetry={() => void budgetCases.refetch()} />}
                              {budgetCases.isSuccess && availableBudgetCases.length === 0 && <p className="hearing-muted">No more verified cases to add.</p>}
                              {availableBudgetCases.length > 0 && (
                                <ul className="hearing-budget-options" aria-label="Verified national budget cases" aria-busy={!!addingBudgetId}>
                                  {availableBudgetCases.map((item) => (
                                    <li key={item.case_id}>
                                      <div><strong>{item.project_title}</strong><small>FY{item.fiscal_year} · {item.department_name}</small></div>
                                      <Button size="sm" variant="outline" disabled={!!addingBudgetId} aria-label={`${addingBudgetId === item.case_id ? "Adding…" : "Add"} FY${item.fiscal_year} ${item.project_title}`} onClick={() => void quickAddBudget(item)}>
                                        {addingBudgetId === item.case_id ? "Adding…" : "Add"}
                                      </Button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {failedBudgetAdd && <ErrorState message={`Could not load evidence for ${failedBudgetAdd.project_title}.`} onRetry={() => void quickAddBudget(failedBudgetAdd)} />}
                            </>}
                          </div>
                        )}
                        {budget && <div className="hearing-picker"><a href="/national-budget">Browse cases and Open Budget Discovery</a></div>}
                        {entries.length > 0 ? (
                          <>
                            <label className="hearing-filter">
                              <span className="sr-only">Search shortlist</span>
                              <Search size={16} aria-hidden="true" />
                              <input type="search" value={shortlistSearch} placeholder={local ? "Filter by LGU or province" : budget ? "Filter by project, agency or FPAP" : "Filter by contract ID or location"} onChange={(event) => setSearches((previous) => ({ ...previous, [authority]: event.target.value }))} />
                            </label>
                            <div className="hearing-shortlist-scroll">
                              {visibleIncluded.length > 0 && renderRows(visibleIncluded)}
                              {included.length === 0 && <p className="hearing-list-message">All cases are deferred. Select a case below to restore it to this packet.</p>}
                              {visibleDeferred.length > 0 && <section className="hearing-deferred" aria-labelledby="hearing-deferred-title">
                                <h3 id="hearing-deferred-title">Deferred</h3>
                                {renderRows(visibleDeferred)}
                              </section>}
                              {visibleIncluded.length === 0 && visibleDeferred.length === 0 && <p className="hearing-list-message" role="status">No cases match your search.</p>}
                            </div>
                          </>
                        ) : <p className="hearing-list-message">{local ? "Add an LGU to prepare its hearing questions and document requests."
                          : budget ? "Add a verified budget case to prepare its hearing questions and records requests."
                            : "Shortlist contracts from DPWH Flood Control Review to prepare their questions and document requests."}</p>}
                        {entries.length > 0 && <div className="hearing-shortlist-footer">
                          {confirmClear ? <>
                            <p>Remove all included and deferred cases from this packet? This also removes their questions and notes.</p>
                            <Button size="sm" variant="destructive" disabled={(local && pending) || (budget && !!addingBudgetId)} onClick={clearPacket}>Clear shortlist</Button>
                            <Button size="sm" variant="outline" onClick={() => setConfirmClear(false)}>Cancel</Button>
                          </> : <Button size="sm" variant="ghost" className="hearing-danger" onClick={() => setConfirmClear(true)}>Clear shortlist…</Button>}
                        </div>}
                      </section>
                      <SessionDetails state={state} local={local} />
                      {docketStatusQuery.data?.enabled && (
                        <section className="surface hearing-session" aria-label="Server docket persistence" style={{ padding: 12 }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                            <div>
                              <strong style={{ fontSize: 13 }}>Server Docket Store (SQLite WAL)</strong>
                              <p className="hearing-muted" style={{ fontSize: 12 }}>
                                {syncedDocketId ? `Synced ID: ${syncedDocketId}` : "Persist draft & disposition audit trail to server"}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              type="button"
                              variant="outline"
                              disabled={syncingDocket}
                              onClick={() => void syncServerDocket()}
                            >
                              {syncingDocket ? "Syncing…" : "Sync to server"}
                            </Button>
                          </div>
                        </section>
                      )}
                    </div>
                    {selected && (
                      <section className="hearing-editor" aria-label="Case editor">
                        <Button className="hearing-back" variant="outline" onClick={showShortlist}><ArrowLeft aria-hidden="true" /> Back to shortlist</Button>
                        <CaseEditor
                          key={authority + ":" + selected.id}
                          entry={selected}
                          includedCount={included.length}
                          titleRef={caseTitle}
                          draft={drafts[authority]?.[selected.id] ?? emptyDraft}
                          onDraft={(key, value) => setDrafts((previous) => ({
                            ...previous,
                            [authority]: {
                              ...previous[authority],
                              [selected.id]: { ...(previous[authority]?.[selected.id] ?? emptyDraft), [key]: value },
                            },
                          }))}
                          onMove={(order) => {
                            const from = entries.indexOf(selected);
                            const to = entries.indexOf(included[order - 1]);
                            runViewTransition(() => {
                              if (local) agendaStore.moveLocalCase(from, to);
                              else if (budget) agendaStore.moveNationalBudgetCase(from, to);
                              else agendaStore.moveNationalContract(from, to);
                            });
                          }}
                          onDefer={() => {
                            runViewTransition(() => {
                              setSelection((previous) => ({ ...previous, [authority]: selected.id }));
                              if (local) agendaStore.toggleDeferLocalCase(selected.id);
                              else if (budget) agendaStore.toggleDeferNationalBudgetCase(selected.id);
                              else agendaStore.toggleDeferNationalContract(selected.id);
                            });
                          }}
                          onRemove={() => removeCase(selected)}
                          onUpdate={(patch) => {
                            if (local) agendaStore.updateLocalCase(selected.id, patch);
                            else if (budget) agendaStore.updateNationalBudgetCase(selected.id, patch);
                            else agendaStore.updateNationalContract(selected.id, patch);
                          }}
                        />
                      </section>
                    )}
                  </div>
                </div>
              ))}
          </Tabs.Content>
        ))}
      </Tabs.Root>
      {printing && mode === "edit" && packet && <div className="hearing-print-only"><DocumentPreview document={packet} /></div>}
    </div>
  );
}
