import { useEffect, useRef, useState, type RefCallback } from "react";
import { agendaStore, useHearingAgenda } from "../../lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "../../lib/api";
import { caseHref, rememberAgendaSelection } from "../../lib/router";
import type { ExploreRow, PopulationContext, StructuredPrompt } from "../../lib/types";
import { actionToast } from "./ActionToast";
import { Button } from "./button";
import { Tooltip } from "./Tooltip";

interface AgendaBrief {
  year: number;
  row: ExploreRow;
  statutory_flags?: string[];
  summary_finding: string;
  population_context?: PopulationContext;
  structured_questions?: StructuredPrompt[];
  structured_requests?: StructuredPrompt[];
  sources?: string[];
}

export async function addCaseToAgenda(caseId: string) {
  if (agendaStore.getState().localCases.some((item) => item.caseId === caseId)) return false;
  const brief = await queryClient.fetchQuery({
    queryKey: queryKeys.brief(caseId),
    queryFn: ({ signal }) => fetchJson<AgendaBrief>("/api/brief?" + new URLSearchParams({ id: caseId }), signal),
  });
  const { row, population_context: population } = brief;
  return agendaStore.addLocalCase({
    caseId,
    year: brief.year,
    lguName: row["LGU NAME"],
    province: row.PROVINCE,
    region: row.REGION,
    lguType: row["LGU TYPE"],
    result: row.Result,
    earlierPct: row["Earlier %"],
    latestPct: row["Latest %"],
    programGapPhp: row["Program gap (PHP)"],
    gapAriPct: row["Gap / ARI (%)"],
    gapPerResidentPhp: population?.gap_per_resident_php ?? row["Program gap per resident (PHP)"] ?? null,
    population: population?.population ?? row.population ?? null,
    populationYear: population?.reference_year ?? row.population_year ?? null,
    statutoryFlags: brief.statutory_flags ?? row["Statutory flags"]?.split("; ").filter(Boolean) ?? [],
    summaryFinding: brief.summary_finding,
    recommendedQuestions: brief.structured_questions,
    recommendedRequests: brief.structured_requests,
    sources: brief.sources,
  });
}

export function CaseActions({ id, name, showCompare = false, restoreFocus = false, caseLinkRef }: {
  id: string;
  name: string;
  showCompare?: boolean;
  restoreFocus?: boolean;
  caseLinkRef?: RefCallback<HTMLAnchorElement>;
}) {
  const { compareIds, localCases } = useHearingAgenda();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState(false);
  const [confirmCompare, setConfirmCompare] = useState(false);
  const [confirmAgenda, setConfirmAgenda] = useState(false);
  const inAgenda = localCases.some((item) => item.caseId === id);
  const selected = compareIds.includes(id);
  const limitReached = !selected && compareIds.length >= 4;
  const prevSelectedRef = useRef(selected);
  const prevAgendaRef = useRef(inAgenda);

  useEffect(() => {
    if (!prevSelectedRef.current && selected) {
      setConfirmCompare(true);
      const t = window.setTimeout(() => setConfirmCompare(false), 260);
      prevSelectedRef.current = selected;
      return () => window.clearTimeout(t);
    }
    prevSelectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    if (!prevAgendaRef.current && inAgenda) {
      setConfirmAgenda(true);
      const t = window.setTimeout(() => setConfirmAgenda(false), 260);
      prevAgendaRef.current = inAgenda;
      return () => window.clearTimeout(t);
    }
    prevAgendaRef.current = inAgenda;
  }, [inAgenda]);

  async function toggleAgenda() {
    if (inAgenda) {
      agendaStore.removeLocalCase(id);
      actionToast.show({ message: `Removed ${name} from Hearing Agenda` });
      return;
    }
    setAdding(true);
    setError(false);
    try {
      const added = await addCaseToAgenda(id);
      if (added) {
        actionToast.show({
          message: `Added ${name} to Hearing Agenda`,
          tone: "ok",
          action: {
            label: "Undo",
            onClick: () => agendaStore.removeLocalCase(id),
          },
        });
      }
    } catch {
      setError(true);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="case-quick-actions">
      <Button asChild variant="outline" size="xs">
        <a
          href={caseHref(id)}
          ref={caseLinkRef}
          aria-label={`Open case for ${name}`}
          onClick={(event) => {
            if (restoreFocus && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
              rememberAgendaSelection(id);
            }
          }}
        >
          Open case
        </a>
      </Button>
      {showCompare && (
        <Tooltip content={limitReached ? "Compare up to four cases. Clear a selection to add another." : "Select this case for comparison."}>
          <Button
            variant={selected ? "secondary" : "ghost"}
            size="xs"
            className={confirmCompare ? "is-just-confirmed" : undefined}
            aria-pressed={selected}
            aria-disabled={limitReached}
            aria-label={`Compare ${name}`}
            onClick={() => { if (!limitReached) agendaStore.toggleCompare(id); }}
          >
            {selected ? "Selected" : "+ Compare"}
          </Button>
        </Tooltip>
      )}
      <Tooltip content={inAgenda ? "Click to remove from Hearing Agenda" : "Add this case to Hearing Agenda"}>
        <Button
          variant={inAgenda ? "secondary" : "ghost"}
          size="xs"
          className={confirmAgenda ? "is-just-confirmed" : undefined}
          disabled={adding}
          aria-pressed={inAgenda}
          aria-label={inAgenda ? `Remove ${name} from agenda` : `Add ${name} to agenda`}
          onClick={() => void toggleAgenda()}
        >
          {inAgenda ? "On agenda ×" : adding ? "Adding…" : "+ Agenda"}
        </Button>
      </Tooltip>
      {error && !inAgenda && <span className="case-action-error" role="alert">Could not add this case. Try again.</span>}
    </div>
  );
}
