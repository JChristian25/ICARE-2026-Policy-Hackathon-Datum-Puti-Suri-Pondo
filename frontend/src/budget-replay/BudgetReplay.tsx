import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, Pause, Play, Search } from "lucide-react";
import { MetricStrip } from "../components/ui/MetricStrip";
import { PageHeader } from "../components/ui/PageHeader";
import { Button } from "../components/ui/button";
import { fetchJson } from "../lib/api";
import { annualInvestmentPrograms } from "../lib/annualInvestmentPrograms";
import { fiscalContextHref, navigate, useLocationState } from "../lib/router";
import { formatAmount, replayAgendaHref, saveComparison } from "./comparisons";
import { agencyDirectory, entityLocation, lguDirectory, ntaWorkbook, snapshotsFor, type ReplayEntity } from "./replayData";
import { ReplayEvidence } from "./ReplayEvidence";
import { AgencyBudgetDestinations, LguBudgetDestinations, useLguFilings } from "./BudgetDestinations";
import { AgencyBudgetWorkspace, AgencyLogo, AgencyPicker, categoryLabels, recipientName } from "./AgencyBudgetWorkspace";
import { useAgencyDirectory } from "../lib/agencyBudget";
import { BranchPlayback } from "./BranchPlayback";
import "./replay.css";

const defaultLgu = "1381300000";
const defaultAgency = "DPWH";
type Lgu = (typeof lguDirectory)[number];

function ReplayTimeline({ entity }: { entity: ReplayEntity }) {
  const frames = snapshotsFor(entity);
  const last = frames.length - 1;
  const isNta = "sheet" in entity;
  const [index, setIndex] = useState(1);
  const [baseline, setBaseline] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!playing) return;
    const timeout = window.setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === last) setPlaying(false);
    }, 1600);
    return () => window.clearTimeout(timeout);
  }, [index, last, playing]);

  const selected = frames[index];
  const before = frames[Math.min(baseline, index)];
  const after = frames[Math.max(baseline, index)];
  const isComparable = index !== baseline && before.amount !== null && after.amount !== null;
  const chartMax = Math.max(1, ...frames.map((frame) => isNta ? frame.amount ?? 0 : frame.denominator));
  const share = selected.amount !== null
    ? (100 * selected.amount / selected.denominator).toFixed(isNta ? 3 : 1) + "%"
    : "No record";

  function seek(next: number) {
    setPlaying(false);
    setIndex(next);
    setError("");
  }

  function togglePlay() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (index === last) setIndex(0);
    setPlaying(true);
  }

  function addToAgenda() {
    if (!isComparable) return;
    const id = `${entity.id}:${before.id}:${after.id}`;
    try {
      saveComparison({
        id, entity: entity.name, series: isNta ? "nta" : "release", before, after,
        question: isNta
          ? "What changed in the allocation, and which local plans or appropriations reflect that change?"
          : "Which obligations, disbursements, and delivery records correspond to the change in allotment releases?",
      }, true);
      navigate(`${replayAgendaHref}&comparison=${encodeURIComponent(id)}`);
    } catch {
      setError("Could not save the comparison. Browser storage may be unavailable.");
    }
  }

  return (
    <div className="replay-workspace">
      <section className="surface replay-panel" aria-label="Budget timeline">
        <div className="replay-summary">
          <div aria-live={playing ? "off" : "polite"} aria-atomic="true">
            <h2>{selected.label} · {selected.status}</h2>
            <p className="replay-amount">{formatAmount(selected.amount)}</p>
          </div>
          <dl>
            <dt>{isNta ? "Share of nationwide NTA" : "Released share of adjusted program"}</dt>
            <dd>{share}</dd>
            <dt>{isNta ? "Nationwide NTA" : "Adjusted agency program"}</dt>
            <dd>{formatAmount(selected.denominator)}</dd>
          </dl>
        </div>
        <ol className="replay-stops" aria-label="Published snapshots">
          {frames.map((frame, position) => (
            <li key={frame.id}>
              <button type="button" aria-pressed={position === index} onClick={() => seek(position)}>
                <span>{frame.label}{frame.status === "Indicative NTA" && <small>Indicative</small>}</span>
                <span className="replay-track" aria-hidden="true">
                  <span style={{ width: `${100 * (frame.amount ?? 0) / chartMax}%` }} />
                </span>
                <strong>{formatAmount(frame.amount, true)}</strong>
              </button>
            </li>
          ))}
        </ol>
        <div className="replay-controls">
          <div className="replay-actions" role="group" aria-label="Playback controls">
            <Button type="button" size="icon" variant="outline" aria-label="Previous snapshot"
              disabled={index === 0} onClick={() => seek(index - 1)}><ChevronLeft aria-hidden="true" /></Button>
            <Button type="button" variant="outline" onClick={togglePlay}>
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {playing ? "Pause" : "Play"}
            </Button>
            <Button type="button" size="icon" variant="outline" aria-label="Next snapshot"
              disabled={index === last} onClick={() => seek(index + 1)}><ChevronRight aria-hidden="true" /></Button>
          </div>
          <input type="range" min={0} max={last} step={1} value={index}
            aria-label="Replay position"
            aria-valuetext={`${selected.label}, ${selected.status}, ${formatAmount(selected.amount)}`}
            onChange={(event) => seek(event.currentTarget.valueAsNumber)} />
        </div>
        <div className="replay-links">
          <a href={selected.source.url} target="_blank" rel="noreferrer">
            {selected.source.label} <ExternalLink size={14} aria-hidden="true" />
          </a>
          {isNta && <a href={ntaWorkbook}>COMPASS workbook <ExternalLink size={14} aria-hidden="true" /></a>}
          {selected.locator && <span className="muted">{selected.locator}</span>}
        </div>
      </section>
      <section className="surface replay-panel" aria-labelledby="replay-compare-title">
        <h2 id="replay-compare-title">Compare two snapshots</h2>
        <label className="replay-field">
          Compare {selected.label} with
          <select value={baseline} onChange={(event) => {
            setPlaying(false);
            setBaseline(Number(event.currentTarget.value));
            setError("");
          }}>
            {frames.map((frame, position) => (
              <option key={frame.id} value={position}>{frame.label} · {frame.status}</option>
            ))}
          </select>
        </label>
        {index === baseline ? (
          <p className="replay-note">Choose a different snapshot to calculate the change.</p>
        ) : (
          <ReplayEvidence before={before} after={after} series={isNta ? "nta" : "release"} />
        )}
        {error && <p role="alert">{error}</p>}
        <Button type="button" disabled={!isComparable} onClick={addToAgenda}>Add to Hearing Agenda</Button>
      </section>
      {"sheet" in entity && (
        <div id="budget-destinations" className="replay-destination-section">
          <LguBudgetDestinations key={selected.id} rowId={`${entity.sheet}-${entity.row}`} fiscalYear={Number(selected.id)} />
        </div>
      )}
    </div>
  );
}

function LguBudgetBreakdown({ entity }: { entity: Lgu }) {
  const rowId = `${entity.sheet}-${entity.row}`;
  const filings = useLguFilings(rowId);
  const projects = annualInvestmentPrograms.filter((program) => program.psgc === entity.id);
  const snapshots = snapshotsFor(entity);
  const allotment = snapshots.find((snapshot) => snapshot.id === "2026");
  const years = [...new Set([
    ...snapshots.map((snapshot) => Number(snapshot.id)),
    ...(filings.data?.filings.map((record) => record.year) ?? []),
    ...projects.map((program) => program.year),
  ])].sort((first, second) => first - second);
  const stops = years.map((year) => ({
    id: String(year), label: `FY${year}`, kind: "LGU fiscal records", variant: "year" as const, year,
  }));
  const initialId = String(filings.data?.filings[0]?.year ?? 2026);
  return (
    <>
      <MetricStrip label="LGU budget figures" metrics={[
        {
          label: "FY2026 total approved LGU budget",
          value: "Unavailable",
          detail: "No budget ordinance on file",
        },
        {
          label: "FY2026 National Tax Allotment",
          value: formatAmount(allotment?.amount ?? null),
          detail: allotment && <a href={allotment.source.url}>{allotment.source.label}</a>,
        },
      ]} />
      {filings.isPending ? <p role="status">Loading LGU history…</p> : (
        <BranchPlayback stops={stops} initialId={initialId}>
          {(stop) => {
            const allocation = snapshots.find((snapshot) => snapshot.id === stop.id);
            return (
              <>
                {allocation && (
                  <div className="branch-record">
                    <strong>{allocation.status}</strong>
                    <p className="destination-total">{formatAmount(allocation.amount)}</p>
                    <a href={allocation.source.url}>{allocation.source.label}</a>
                  </div>
                )}
                <LguBudgetDestinations rowId={rowId} fiscalYear={stop.year} plannedProjects={projects} fixedYear />
              </>
            );
          }}
        </BranchPlayback>
      )}
    </>
  );
}

export default function BudgetReplay({ view }: { view: "replay" | "breakdown" }) {
  const { search } = useLocationState();
  const id = new URLSearchParams(search).get("entity") ?? defaultLgu;
  const lgu = lguDirectory.find((entry) => entry.id === id);
  const isNta = Boolean(lgu);
  const agencyCatalog = useAgencyDirectory(!isNta);
  const agency = agencyCatalog.data?.recipients.find((entry) => entry.id === id);
  const legacyAgency = agencyDirectory.find((entry) => entry.id === id);
  const showBreakdown = view === "breakdown";

  // Redirect legacy hashed agency IDs (e.g. pre-canonicalization bookmarks) to their canonical ID.
  const shouldResolveLegacy = Boolean(agencyCatalog.data && !lgu && !agency && /^(?:a|d)-[0-9a-f]{24}$/.test(id));
  const legacyResolve = useQuery({
    queryKey: ["agency-legacy-resolve", id],
    queryFn: ({ signal }) => fetchJson<{ canonical_id?: string }>(`/api/budget-flow/agency/${encodeURIComponent(id)}/history`, signal),
    enabled: shouldResolveLegacy,
    retry: false,
  });

  useEffect(() => {
    const resolved = legacyResolve.data?.canonical_id;
    if (resolved && resolved !== id) {
      navigate(fiscalContextHref({ view, entity: resolved }), true);
    }
  }, [id, legacyResolve.data?.canonical_id, view]);

  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase("en-PH");
  const matches = lguDirectory.filter((entry) => `${entry.name} ${entityLocation(entry)}`.toLocaleLowerCase("en-PH").includes(needle));
  const listed = matches.slice(0, 50);
  const selectedIsListed = listed.some((entry) => entry.id === id);

  function openEntity(nextId: string) {
    navigate(fiscalContextHref({ view, entity: nextId }));
  }

  return (
    <div className="budget-replay">
      <PageHeader
        title={showBreakdown ? "Budget Breakdown" : "Budget Replay"}
        subtitle={showBreakdown
          ? "Browse every Philippine GAA chapter and office, compare enacted vs. actual spending, and inspect program branches."
          : "Trace published allotment releases over time and take a sourced comparison to a hearing."}
        actions={
          <>
            <Button asChild variant="outline"><a href="/fiscal-context"><ArrowLeft aria-hidden="true" /> Map &amp; Fiscal Context</a></Button>
            <Button asChild variant="outline">
              <a href={fiscalContextHref({ view: showBreakdown ? "replay" : "breakdown", entity: id })}>
                {showBreakdown ? "Budget Replay" : "Budget Breakdown"}
              </a>
            </Button>
          </>
        }
      />

      <div className="surface replay-panel replay-directory">
        <div className="replay-actions" role="group" aria-label={showBreakdown ? "Government type" : "Budget source"}>
          <Button type="button" variant={isNta ? "default" : "outline"} aria-pressed={isNta}
            onClick={() => { setQuery(""); if (!isNta) openEntity(defaultLgu); }}>{showBreakdown ? "LGUs" : "LGU allocations"}</Button>
          <Button type="button" variant={isNta ? "outline" : "default"} aria-pressed={!isNta}
            onClick={() => { setQuery(""); if (isNta) openEntity(defaultAgency); }}>{showBreakdown ? "Government agencies" : "Agency releases"}</Button>
          {!showBreakdown && (
            <Button type="button" variant="outline" onClick={() => { setQuery(""); openEntity("DepEd"); }}>Education · DepEd</Button>
          )}
        </div>
        {lgu ? (
          <div className="replay-picker">
            <label className="replay-field">
              Search provinces, cities, and municipalities
              <span className="replay-search">
                <Search size={16} aria-hidden="true" />
                <input type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
              </span>
            </label>
            <label className="replay-field">
              Local government unit
              <select value={lgu.id} onChange={(event) => openEntity(event.currentTarget.value)}>
                {!selectedIsListed && <option value={lgu.id}>{lgu.name} · {entityLocation(lgu)}</option>}
                {listed.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entityLocation(entry)}</option>)}
              </select>
            </label>
            <p className="muted">{matches.length === 0 ? "No matching entities." :
              `${matches.length.toLocaleString("en-PH")} matches${matches.length > listed.length ? " · refine your search to see more" : ""}`}</p>
          </div>
        ) : (
          <>
            {agencyCatalog.isPending && <p role="status">Loading the agency directory…</p>}
            {agencyCatalog.isError && (
              <p role="alert">Could not load the GAA directory. <Button type="button" variant="outline" onClick={() => void agencyCatalog.refetch()}>Retry</Button></p>
            )}
            {agencyCatalog.data && (
              <AgencyPicker
                recipients={agencyCatalog.data.recipients}
                id={id}
                query={query}
                setQuery={setQuery}
                view={view}
                openEntity={openEntity}
              />
            )}
          </>
        )}
      </div>

      {lgu && (
        <section aria-labelledby="replay-entity" className="replay-entity">
          <div>
            <h2 id="replay-entity">{lgu.name}</h2>
            {showBreakdown ? <p className="muted">{entityLocation(lgu)}</p> : (
              <>
                <p className="muted">National Tax Allotment by fiscal year</p>
                <div className="replay-links">
                  <a href="#budget-destinations">See reported receipts and education spending ↓</a>
                  <a href={fiscalContextHref({ view: "breakdown", entity: lgu.id })}>Replay fiscal years and planned projects</a>
                </div>
              </>
            )}
          </div>
          {showBreakdown
            ? <LguBudgetBreakdown key={lgu.id} entity={lgu} />
            : <ReplayTimeline key={lgu.id} entity={lgu} />}
        </section>
      )}

      {(agency || legacyAgency) && (
        <section aria-labelledby="replay-entity" className="replay-entity">
          <div className="agency-profile-heading">
            {agency && <AgencyLogo recipient={agency} />}
            <div className="agency-profile-title">
              <div className="agency-title-row">
                <h2 id="replay-entity">{agency ? recipientName(agency) : legacyAgency?.name}</h2>
                {agency && (
                  <span className="agency-category-pill">
                    {agency.parent_id ? `Attached Agency · ${categoryLabels[agency.category]}` : categoryLabels[agency.category]}
                  </span>
                )}
              </div>
              <p className="muted">
                {agency?.parent_id
                  ? agency.department
                  : agency?.kind === "fund"
                    ? "GAA funding chapter"
                    : agency
                      ? `GAA Chapter ${agency.department_code} · FY${agency.years[0]}–FY${agency.years[agency.years.length - 1]}`
                      : "DBM Annex A-1 FY2026 allotment releases"}
              </p>
            </div>
          </div>

          {!showBreakdown && legacyAgency ? (
            <>
              <ReplayTimeline key={legacyAgency.id} entity={legacyAgency} />
              <div className="replay-links">
                <a href={fiscalContextHref({ view: "breakdown", entity: legacyAgency.id })}>
                  Open multi-year FY2020–FY2026 breakdown &amp; branching timeline →
                </a>
              </div>
              <AgencyBudgetDestinations
                key={`${legacyAgency.id}-replay`}
                department={legacyAgency.id}
                fiscalYear={2026}
                separateFunds
                defaultScope="new"
              />
            </>
          ) : (
            agency && (
              <AgencyBudgetWorkspace
                key={agency.id}
                recipient={agency}
                view={view}
                openEntity={openEntity}
                defaultScope="all"
              />
            )
          )}
        </section>
      )}

      {agencyCatalog.data && !lgu && !agency && !legacyAgency && !legacyResolve.isPending && (
        <p role="status">Choose a department, commission, or agency from the directory above to view its budget.</p>
      )}
    </div>
  );
}
