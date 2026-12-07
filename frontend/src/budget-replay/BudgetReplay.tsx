import { useEffect, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, Pause, Play, Search } from "lucide-react";
import { PageHeader } from "../components/ui/PageHeader";
import { Button } from "../components/ui/button";
import { navigate, useLocationState } from "../lib/router";
import { formatAmount, replayAgendaHref, replayHref, saveComparison } from "./comparisons";
import { agencyDirectory, entityLocation, lguDirectory, ntaWorkbook, snapshotsFor, type ReplayEntity } from "./replayData";
import { ReplayEvidence } from "./ReplayEvidence";
import "./replay.css";

const defaultLgu = "1381300000";
const defaultAgency = "DPWH";
const entities = [...lguDirectory, ...agencyDirectory];

function openEntity(id: string) {
  navigate(`${replayHref}&entity=${encodeURIComponent(id)}`);
}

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
    </div>
  );
}

export default function BudgetReplay() {
  const { search } = useLocationState();
  const id = new URLSearchParams(search).get("entity") ?? defaultLgu;
  const entity = entities.find((entry) => entry.id === id) ?? lguDirectory.find((entry) => entry.id === defaultLgu)!;
  const isNta = "sheet" in entity;
  const [query, setQuery] = useState("");
  const directory = isNta ? lguDirectory : agencyDirectory;
  const needle = query.trim().toLocaleLowerCase("en-PH");
  const matches = directory.filter((entry) => `${entry.name} ${entityLocation(entry)}`.toLocaleLowerCase("en-PH").includes(needle));
  const listed = matches.slice(0, 50);
  const selectedIsListed = listed.some((entry) => entry.id === entity.id);

  return (
    <div className="budget-replay">
      <PageHeader title="Budget Replay"
        subtitle="Trace published budget figures over time and take a sourced comparison to a hearing."
        actions={<Button asChild variant="outline"><a href="/fiscal-context"><ArrowLeft aria-hidden="true" /> Map &amp; Fiscal Context</a></Button>} />
      <div className="surface replay-panel replay-directory">
        <div className="replay-actions" role="group" aria-label="Budget source">
          <Button type="button" variant={isNta ? "default" : "outline"} aria-pressed={isNta}
            onClick={() => { setQuery(""); if (!isNta) openEntity(defaultLgu); }}>LGU allocations</Button>
          <Button type="button" variant={isNta ? "outline" : "default"} aria-pressed={!isNta}
            onClick={() => { setQuery(""); if (isNta) openEntity(defaultAgency); }}>Agency releases</Button>
        </div>
        <div className="replay-picker">
          <label className="replay-field">
            {isNta ? "Search provinces, cities, and municipalities" : "Search national departments"}
            <span className="replay-search">
              <Search size={16} aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
            </span>
          </label>
          <label className="replay-field">
            {isNta ? "Local government unit" : "National department"}
            <select value={entity.id} onChange={(event) => openEntity(event.currentTarget.value)}>
              {!selectedIsListed && <option value={entity.id}>{entity.name} · {entityLocation(entity)}</option>}
              {listed.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entityLocation(entry)}</option>)}
            </select>
          </label>
          <p className="muted">{matches.length === 0 ? "No matching entities." :
            `${matches.length.toLocaleString("en-PH")} matches${matches.length > listed.length ? " · refine your search to see more" : ""}`}</p>
        </div>
      </div>
      <section aria-labelledby="replay-entity" className="replay-entity">
        <div>
          <h2 id="replay-entity">{entity.name}</h2>
          <p className="muted">{isNta ? "National Tax Allotment by fiscal year" : "FY2026 department releases by report date"}</p>
        </div>
        <ReplayTimeline key={entity.id} entity={entity} />
      </section>
    </div>
  );
}
