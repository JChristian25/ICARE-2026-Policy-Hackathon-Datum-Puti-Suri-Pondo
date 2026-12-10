import { useDeferredValue, useEffect, useRef, useState } from "react";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSearch,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { EvidenceDrawer } from "./components/ui/EvidenceDrawer";
import { PageHeader } from "./components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { WarningEvidence } from "./components/ui/WarningEvidence";
import { fetchJson } from "./lib/api";
import { evidenceLabels, procurementPacketHref, stageLabels, warningDate, type WarningCase, type WarningResponse } from "./lib/earlyWarnings";
import { formatCountLabel } from "./lib/format";
import { prepareProcurementDraft, useProcurementDrafts } from "./lib/procurementAgenda";
import { navigate, useLocationState } from "./lib/router";
import "./early-warnings.css";

const endpoint = "/api/early-warnings";
const path = "/early-warnings";
const filterKeys = ["stage", "entity", "fund", "q"] as const;
const pageSize = 12;

const PRESERVE_ACRONYMS = new Set([
  "DPWH", "DEO", "SIPAG", "OO1", "OO2", "CY", "FY", "LGU", "NCR", "BARMM",
  "QC", "GAA", "ABC", "BFP", "RHU", "II", "III", "IV", "VI", "VII", "VIII",
  "IX", "XI", "XII", "XIII", "CAR", "RD", "BRGY", "STA",
]);
const MINOR_WORDS = new Set(["of", "the", "and", "or", "in", "on", "at", "to", "for", "from", "along", "with"]);

function formatQueueTitle(raw: string): string {
  const letters = raw.replace(/[^A-Za-z]/g, "");
  if (letters.length <= 24) return raw;
  const upperCount = (letters.match(/[A-Z]/g) ?? []).length;
  if (upperCount / letters.length <= 0.7) return raw;

  return raw
    .split(/\s+/)
    .map((token, idx) => {
      const cleaned = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
      if (!cleaned) return token;
      if (PRESERVE_ACRONYMS.has(cleaned.toUpperCase()) || /^K?\d+\+\d+/i.test(cleaned)) {
        return token.toUpperCase();
      }
      const lower = token.toLowerCase();
      if (idx > 0 && MINOR_WORDS.has(lower)) return lower;
      return lower.replace(/[a-z]/, (ch) => ch.toUpperCase());
    })
    .join(" ");
}

function route(params: URLSearchParams) {
  return params.size ? `${path}?${params}` : path;
}

function caseHref(params: URLSearchParams, caseId: string) {
  const next = new URLSearchParams(params);
  next.set("case", caseId);
  return route(next);
}

const examples = [
  { id: "dpwh-25IA0080", label: "Biliran road widening", context: "DPWH · Same scope across records", source: "DPWH" },
  { id: "qc-health-26-msli-0037-line-6", label: "Quezon City health supplies", context: "LGU · Bid and award matched by lot", source: "Quezon City" },
];

function EvidenceStatus({ item }: { item: WarningCase }) {
  return <span className="warning-tag" data-state={item.evidence_status}>{evidenceLabels[item.evidence_status]}</span>;
}

function DecisionDate({ item }: { item: WarningCase }) {
  return (
    <span className="warning-decision-date">
      <Clock size={13} aria-hidden="true" />
      {item.historical
        ? (item.decision_date ? `Historical · ${warningDate(item.decision_date)}` : "Historical record")
        : warningDate(item.decision_date, "Decision date unavailable")}
    </span>
  );
}

function CaseDetail({ item, fixture }: { item: WarningCase; fixture: boolean }) {
  const drafts = useProcurementDrafts();
  const prepared = drafts.some((draft) => draft.item.case_id === item.case_id);
  const [error, setError] = useState("");
  const agendaLink = useRef<HTMLAnchorElement>(null);
  const focusAgenda = useRef(false);

  useEffect(() => {
    if (prepared && focusAgenda.current) {
      agendaLink.current?.focus();
      focusAgenda.current = false;
    }
  }, [prepared]);

  function prepare() {
    try {
      focusAgenda.current = true;
      prepareProcurementDraft(item);
      setError("");
    } catch {
      focusAgenda.current = false;
      setError("Could not save the draft in this browser. Check storage access and try again.");
    }
  }

  return (
    <article className="warning-detail" aria-labelledby="warning-case-title">
      <header className="warning-case-header">
        <div className="warning-case-context"><span>FY{item.fiscal_year} · {item.sector}</span><EvidenceStatus item={item} /></div>
        <h2 id="warning-case-title" tabIndex={-1}>{item.title}</h2>
        <p>{item.entity}</p>
      </header>
      <dl className="warning-case-meta">
        <div><dt>Review stage</dt><dd>{stageLabels[item.stage]}</dd></div>
        <div><dt>Funding source</dt><dd>{item.fund || "Fund unknown"}</dd></div>
        <div><dt>Decision timing</dt><dd><DecisionDate item={item} /></dd></div>
        <div><dt>Source snapshot</dt><dd>{warningDate(item.snapshot_date)}</dd></div>
      </dl>
      <section className="warning-reason">
        <h3>{item.evidence_status === "needs_records" ? "Why this was flagged" : "Why this case is here"}</h3>
        <p>{item.signal}</p>
        {item.review_note && <p className="muted">{item.review_note}</p>}
      </section>
      <section className="warning-next">
        <h3>Next review action</h3>
        <p className="warning-office"><Building2 size={16} aria-hidden="true" /> {item.review_office}</p>
        <p>{item.question}</p>
        {item.requests.length > 0 && (
          <details open>
            <summary>Records to request ({item.requests.length})</summary>
            <ul>{item.requests.map((request, index) => <li key={index}>{request}</li>)}</ul>
          </details>
        )}
        {fixture ? <p className="muted">Requests are disabled in worst-case preview.</p> : prepared ? (
          <Button asChild><a ref={agendaLink} href={procurementPacketHref(item.authority_scope, item.case_id)}>Open hearing agenda <ArrowRight aria-hidden="true" /></a></Button>
        ) : (
          <Button onClick={prepare}>Prepare records request <ArrowRight aria-hidden="true" /></Button>
        )}
        <div className="warning-feedback" aria-live="polite">
          {error || (prepared && !fixture ? "Draft saved in this browser." : "")}
        </div>
      </section>
      <WarningEvidence records={item.records} />
    </article>
  );
}

export default function EarlyWarnings() {
  const { search } = useLocationState();
  const params = new URLSearchParams(search);
  const selected = params.get("case") || "";
  const fixture = import.meta.env.DEV && params.get("data") === "worst";
  const immediateSearch = params.get("q") || "";
  const deferredSearch = useDeferredValue(immediateSearch);
  const stageParam = params.get("stage") || "";
  const selectedStage = Object.hasOwn(stageLabels, stageParam) ? stageParam : "";
  const parsedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(parsedPage) ? Math.max(1, Math.min(parsedPage, 10000)) : 1;
  const focusIntent = useRef<"detail" | "queue" | null>(null);
  const lastSelection = useRef<string>("");
  const isNarrow = useMediaQuery("(max-width: 640px)");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const listParams = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  for (const key of filterKeys) {
    const value = key === "q" ? deferredSearch : key === "stage" ? selectedStage : params.get(key);
    if (value?.trim()) listParams.set(key, value.trim().slice(0, 240));
  }
  const listQuery = listParams.toString();

  const list = useQuery({
    queryKey: ["early-warnings", listQuery, fixture],
    queryFn: ({ signal }) => fixture
      ? import("./lib/earlyWarningFixtures").then(({ fixtureQueue }) => fixtureQueue(listParams))
      : fetchJson<WarningResponse>(`${endpoint}?${listQuery}`, signal),
  });
  const detail = useQuery({
    queryKey: ["early-warning", selected, fixture],
    queryFn: ({ signal }) => fixture
      ? import("./lib/earlyWarningFixtures").then(({ fixtureCase }) => fixtureCase(selected))
      : fetchJson<WarningCase>(`${endpoint}/${encodeURIComponent(selected)}`, signal),
    enabled: !!selected,
  });
  const queue = list.data;

  useEffect(() => {
    if (focusIntent.current === "detail" && selected && !detail.isPending) {
      (document.getElementById("warning-case-title") ?? document.getElementById("warning-case-panel"))?.focus();
      focusIntent.current = null;
    } else if (focusIntent.current === "queue" && !selected && !list.isPending) {
      (document.getElementById(`warning-link-${lastSelection.current}`) ?? document.getElementById("warnings-queue"))?.focus();
      focusIntent.current = null;
    }
  }, [selected, detail.isPending, list.isPending]);

  function change(nextValues: Record<string, string>, { replace = false, resetPage = true } = {}) {
    const next = new URLSearchParams(params);
    next.delete("case");
    if (resetPage) next.delete("page");
    for (const [key, value] of Object.entries(nextValues)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    navigate(route(next), replace);
  }

  const filterActive = filterKeys.some((key) => params.get(key));
  const showUnavailable = !!queue?.coverage.some((entry) => entry.status === "unavailable");
  const pageCount = queue ? Math.max(1, Math.ceil(queue.total / queue.page_size)) : 1;
  const displayedPage = queue?.page ?? page;
  const clearHref = route(new URLSearchParams(fixture ? { data: "worst" } : {}));
  const backParams = new URLSearchParams(params);
  backParams.delete("case");
  const fundOptions = [...(queue?.funds ?? [])].filter((fund) => fund !== "unknown" && fund !== "Unknown");
  const selectedEntity = params.get("entity") || "";
  const selectedFund = params.get("fund") || "";
  const entities = [...new Set([...(queue?.entities ?? []), selectedEntity].filter(Boolean))];
  const funds = [...new Set([...fundOptions, ...(selectedFund && selectedFund !== "unknown" ? [selectedFund] : [])])];
  const selectFilterCount = [selectedStage, selectedEntity, selectedFund].filter(Boolean).length;

  function selectCase(caseId: string) {
    lastSelection.current = caseId;
    focusIntent.current = "detail";
  }

  const filterSelects = (
    <>
      <label className="field">Stage
        <select value={selectedStage} onChange={(event) => change({ stage: event.target.value })}>
          <option value="">All stages</option>
          {Object.entries(stageLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="field">Agency or LGU
        <select value={selectedEntity} onChange={(event) => change({ entity: event.target.value })}>
          <option value="">All offices</option>
          {entities.map((entity) => <option key={entity}>{entity}</option>)}
        </select>
      </label>
      <label className="field">Fund
        <select value={selectedFund} onChange={(event) => change({ fund: event.target.value })}>
          <option value="">All funds</option>
          <option value="unknown">Fund unknown</option>
          {funds.map((fund) => <option key={fund}>{fund}</option>)}
        </select>
      </label>
    </>
  );

  return (
    <div className="early-warnings">
      <PageHeader title="Early Warnings" subtitle="Identify records to reconcile before the next budget or procurement decision." />
      {import.meta.env.DEV && (
        <div className="warning-fixture" role="group" aria-label="Review data preview">
          <Button size="xs" variant={fixture ? "ghost" : "outline"} aria-pressed={!fixture} onClick={() => navigate(path)}>Demo data</Button>
          <Button size="xs" variant={fixture ? "outline" : "ghost"} aria-pressed={fixture} onClick={() => navigate(`${path}?data=worst`)}>Worst case</Button>
        </div>
      )}
      <div className="warning-workspace" data-case-open={Boolean(selected)}>
        <section className="warning-queue" id="warnings-queue" tabIndex={-1} aria-labelledby="warnings-queue-title">
          <div className="warning-queue-heading">
            <h2 id="warnings-queue-title">Review queue</h2>
            {queue && <span className="warning-count" role="status">{formatCountLabel(queue.total, "case")}</span>}
          </div>
          <div className="warning-filters">
            <label className="field warning-search">
              Search projects or IDs
              <span className="warning-search-control">
                <Search size={16} aria-hidden="true" />
                <input type="search" maxLength={240} value={immediateSearch} placeholder="Name, office or contract ID"
                  onChange={(event) => change({ q: event.target.value }, { replace: true })} />
              </span>
            </label>
            {isNarrow ? (
              <div className="warning-mobile-filter-bar">
                <Button
                  type="button"
                  variant={selectFilterCount > 0 ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setFiltersOpen(true)}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  {selectFilterCount > 0 ? `Filters (${selectFilterCount})` : "Filters"}
                </Button>
                {selectFilterCount > 0 && (
                  <div className="chip-row" aria-label="Active queue filters">
                    {selectedStage && (
                      <button type="button" className="chip" onClick={() => change({ stage: "" })}>
                        <span>{stageLabels[selectedStage as keyof typeof stageLabels] ?? selectedStage}</span>
                        <X size={12} aria-hidden="true" />
                      </button>
                    )}
                    {selectedEntity && (
                      <button type="button" className="chip" onClick={() => change({ entity: "" })}>
                        <span>{selectedEntity}</span>
                        <X size={12} aria-hidden="true" />
                      </button>
                    )}
                    {selectedFund && (
                      <button type="button" className="chip" onClick={() => change({ fund: "" })}>
                        <span>{selectedFund === "unknown" ? "Fund unknown" : selectedFund}</span>
                        <X size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
                <EvidenceDrawer
                  open={filtersOpen}
                  onOpenChange={setFiltersOpen}
                  title="Filter early warnings"
                  subtitle="Filter the procurement review queue by stage, office, or fund source."
                  footer={
                    <>
                      <Button variant="outline" size="sm" onClick={() => {
                        change({ stage: "", entity: "", fund: "" });
                        setFiltersOpen(false);
                      }}>Reset</Button>
                      <Button size="sm" onClick={() => setFiltersOpen(false)}>Done</Button>
                    </>
                  }
                >
                  <div className="explore-filter-fields">{filterSelects}</div>
                </EvidenceDrawer>
              </div>
            ) : filterSelects}
          </div>
          <div aria-busy={list.isPending} className="warning-results">
            {list.isPending && <LoadingState label="Loading review cases…" compact />}
            {list.isError && <ErrorState message="The review queue could not be loaded." onRetry={() => void list.refetch()} />}
            {showUnavailable && <p className="warning-availability" role="status">Source records unavailable for part of this review.</p>}
            {queue && queue.items.length === 0 && (
              <EmptyState
                message={queue.total > 0 ? "This page has no cases." :
                  queue.coverage.every((entry) => entry.status === "unavailable") ? "Source records unavailable." : "No matching cases."}
                action={filterActive || page > 1 ? <Button asChild variant="outline" size="sm"><a href={clearHref}>Clear filters</a></Button> : undefined}
              />
            )}
            {queue && queue.items.length > 0 && (
              <ul className="warning-list">
                {queue.items.map((item) => {
                  const refs = [...new Set(item.records.map((record) => record.reference).filter(Boolean))].slice(0, 2);
                  return (
                    <li key={item.case_id}>
                      <a id={`warning-link-${item.case_id}`} className="warning-row" href={caseHref(params, item.case_id)}
                        aria-current={selected === item.case_id ? "true" : undefined}
                        aria-label={`Review case: ${item.title} (${item.case_id})`}
                        onClick={() => selectCase(item.case_id)}>
                        <div className="warning-row-top"><EvidenceStatus item={item} /><span>{stageLabels[item.stage]}</span></div>
                        <strong className="warning-row-title">{formatQueueTitle(item.title)}</strong>
                        {refs.length > 0 && (
                          <div className="warning-row-refs">
                            {refs.map((ref) => (
                              <code key={ref} title={ref}>
                                {ref.length > 26 ? `${ref.slice(0, 24)}…` : ref}
                              </code>
                            ))}
                          </div>
                        )}
                        <span className="warning-row-signal">{item.signal}</span>
                        <span className="warning-row-office">{item.entity} · FY{item.fiscal_year}</span>
                        <span className="warning-row-bottom"><DecisionDate item={item} /><span>Review case <ArrowRight size={14} aria-hidden="true" /></span></span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {queue && pageCount > 1 && (
            <nav className="warning-pagination" aria-label="Review queue pages">
              <Button variant="outline" size="sm" disabled={displayedPage <= 1} onClick={() => change({ page: String(displayedPage - 1) }, { resetPage: false })}>
                <ChevronLeft aria-hidden="true" /> Previous
              </Button>
              <span>Page {queue.page} of {pageCount}</span>
              <Button variant="outline" size="sm" disabled={displayedPage >= pageCount} onClick={() => change({ page: String(displayedPage + 1) }, { resetPage: false })}>
                Next <ChevronRight aria-hidden="true" />
              </Button>
            </nav>
          )}
          {queue && queue.coverage.length > 0 && (
            <details className="warning-coverage">
              <summary>Source coverage</summary>
              <ul>
                {queue.coverage.map((entry) => (
                  <li key={entry.source}>
                    <strong>{entry.source}</strong>
                    <span>{entry.status === "available" ? `${formatCountLabel(entry.case_count, "case")} · ${warningDate(entry.snapshot_date)}` : "Records unavailable"}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
        <section id="warning-case-panel" className="warning-case-panel" aria-label="Case workspace" tabIndex={-1}>
          {selected ? (
            <>
              <a className="warning-back" href={route(backParams)} onClick={() => {
                lastSelection.current = selected;
                focusIntent.current = "queue";
              }}><ArrowLeft size={15} aria-hidden="true" /> Back to queue</a>
              {detail.isPending && <LoadingState label="Loading case evidence…" />}
              {detail.isError && <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />}
              {detail.data && <CaseDetail key={detail.data.case_id} item={detail.data} fixture={fixture} />}
            </>
          ) : (
            <div className="warning-intro">
              <FileSearch size={28} aria-hidden="true" />
              <h2>Review a case</h2>
              <p>Select an item to see the open question, the office that can answer it, and its source records.</p>
              {!fixture && !filterActive && queue && (
                <ul className="warning-examples">
                  {examples.filter((example) => queue.coverage.some((entry) => entry.status === "available" && entry.source.includes(example.source)))
                    .map((example) => (
                      <li key={example.id}>
                        <a href={caseHref(params, example.id)} onClick={() => selectCase(example.id)}>
                          <span><strong>{example.label}</strong><span>{example.context}</span></span><ArrowRight size={16} aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
