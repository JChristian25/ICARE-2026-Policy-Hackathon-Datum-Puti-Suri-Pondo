import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { PageHeader } from "../components/ui/PageHeader";
import { Button } from "../components/ui/button";
import { useLocationState } from "../lib/router";
import { readComparisons, replayAgendaHref, replayHref, saveComparison, type ReplayComparison } from "./comparisons";
import { ReplayEvidence } from "./ReplayEvidence";
import "./replay.css";

function readDrafts() {
  try {
    return { entries: readComparisons(), error: "" };
  } catch {
    return { entries: [], error: "Saved comparisons could not be read in this browser." };
  }
}

function ReplayDraft({ entry, onSave }: { entry: ReplayComparison; onSave: () => void }) {
  const [question, setQuestion] = useState(entry.question);
  const [feedback, setFeedback] = useState("");

  return (
    <article className="surface replay-panel replay-packet">
      <h2>{entry.entity}</h2>
      <ReplayEvidence before={entry.before} after={entry.after} series={entry.series} />
      <form className="replay-question brief-no-print" onSubmit={(event) => {
        event.preventDefault();
        if (!question.trim()) {
          setFeedback("Enter a hearing question before saving.");
          return;
        }
        try {
          saveComparison({ ...entry, question: question.trim() });
          setFeedback("Hearing question saved in this browser.");
          onSave();
        } catch {
          setFeedback("Could not save the hearing question.");
        }
      }}>
        <label className="replay-field">
          Hearing question
          <textarea required maxLength={1000} rows={4} value={question} onChange={(event) => {
            setQuestion(event.currentTarget.value);
            setFeedback("");
          }} />
        </label>
        <Button type="submit" variant="outline">Save question</Button>
        {feedback && <p role="status">{feedback}</p>}
      </form>
      <div className="replay-print-question"><h3>Hearing question</h3><p>{entry.question}</p></div>
    </article>
  );
}

export default function ReplayAgenda() {
  const { search } = useLocationState();
  const selectedId = new URLSearchParams(search).get("comparison");
  const [{ entries, error }, setDrafts] = useState(readDrafts);
  const selected = entries.find((entry) => entry.id === selectedId) ?? entries[0];

  useEffect(() => {
    const refresh = () => setDrafts(readDrafts());
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  return (
    <div className="budget-replay">
      <PageHeader title="Budget comparisons"
        subtitle="Hearing Agenda · Comparisons and hearing questions are saved in this browser."
        actions={<div className="replay-actions brief-no-print">
          <Button asChild variant="outline"><a href="/hearing-agenda"><ArrowLeft aria-hidden="true" /> Hearing Agenda</a></Button>
          {selected && <Button type="button" variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" /> Print comparison</Button>}
        </div>} />
      {error ? <p className="surface replay-panel" role="alert">{error}</p> : !selected ? (
        <div className="surface replay-panel">
          <h2>No budget comparisons yet</h2>
          <p>Select two snapshots in Budget Replay to prepare a question.</p>
          <a href={replayHref}>Open Budget Replay</a>
        </div>
      ) : (
        <div className="replay-workspace replay-agenda-workspace">
          <nav className="surface replay-panel brief-no-print" aria-label="Saved budget comparisons">
            <h2>Saved comparisons</h2>
            <ul className="replay-agenda-list">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <a href={`${replayAgendaHref}&comparison=${encodeURIComponent(entry.id)}`}
                    aria-current={entry.id === selected.id ? "page" : undefined}>
                    <strong>{entry.entity}</strong>
                    <span>{entry.before.label} → {entry.after.label}</span>
                  </a>
                </li>
              ))}
            </ul>
            <a href={replayHref}>New comparison</a>
          </nav>
          <ReplayDraft key={selected.id} entry={selected} onSave={() => setDrafts(readDrafts())} />
        </div>
      )}
    </div>
  );
}
