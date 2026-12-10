import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import { Button } from "../components/ui/button";
import type { AgencyCategory, AgencyRecipient } from "../lib/agencyBudget";
import { fetchJson } from "../lib/api";
import { fiscalContextHref } from "../lib/router";
import { AgencyBranchTree, type ProjectEvent, type YearRecord } from "./AgencyBranchTree";
import { AgencyBudgetDestinations, amount } from "./BudgetDestinations";
import { BranchPlayback, evidenceDate, type BranchStop } from "./BranchPlayback";
import { formatAmount, type ReplaySnapshot } from "./comparisons";
import { agencyDirectory, snapshotsFor } from "./replayData";

type AttachedAgency = {
  id: string;
  name: string;
  agency_code: string | null;
  years: number[];
  latest_year: number;
  latest_appropriation_centavos: number;
};

type History = {
  canonical_id?: string;
  years: YearRecord[];
  project_events: ProjectEvent[];
  attached_agencies?: AttachedAgency[];
};

type AgencyStop = BranchStop & { order: string; variant: "year" | "release" | "project" } & (
  | { year: YearRecord }
  | { release: ReplaySnapshot }
  | { project: ProjectEvent }
);

const logos = import.meta.glob<string>("./agency-logos/*.webp", { query: "?url", import: "default", eager: true });
const compactMoney = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", notation: "compact", maximumFractionDigits: 2,
});

export const categoryLabels: Record<AgencyCategory, string> = {
  executive: "Executive Department",
  constitutional: "Constitutional Commission",
  legislative_judicial: "Legislative & Judicial",
  sucs: "State Universities & Colleges",
  funds_goccs: "Special Funds & GOCCs",
};

const directoryBranches: { id: "all" | AgencyCategory; label: string }[] = [
  { id: "all", label: "All chapters" },
  { id: "constitutional", label: "Constitutional" },
  { id: "executive", label: "Executive" },
  { id: "legislative_judicial", label: "Legislative & Judicial" },
  { id: "sucs", label: "SUCs" },
  { id: "funds_goccs", label: "Funds & GOCCs" },
];

const categoryOrder: AgencyCategory[] = [
  "constitutional",
  "executive",
  "legislative_judicial",
  "sucs",
  "funds_goccs",
];

const stopWords = new Set(["of", "the", "and", "for", "in", "on", "to", "a", "an", "by", "with"]);

function compactPeso(centavos: number) {
  return compactMoney.format(centavos / 100);
}

function monogramText(recipient: Pick<AgencyRecipient, "acronym" | "name">) {
  if (recipient.acronym) return recipient.acronym;
  const words = recipient.name
    .replace(/\([^)]*\)/g, " ")
    .split(/[\s\-/]+/)
    .filter((word) => word.length > 0 && !stopWords.has(word.toLowerCase()));
  const letters = words.slice(0, 4).map((word) => word[0]?.toUpperCase() ?? "").join("");
  return letters || recipient.name.slice(0, 3).toUpperCase();
}

export function recipientName(recipient: Pick<AgencyRecipient, "kind" | "name">) {
  return recipient.kind === "department" ? recipient.name.replace(/ \([A-Z][A-Za-z0-9]+\)$/, "") : recipient.name;
}

export function AgencyLogo({ recipient }: { recipient: AgencyRecipient }) {
  const logo = recipient.kind !== "fund" && recipient.parent_id === null
    ? logos[`./agency-logos/${recipient.department_code}.webp`]
    : undefined;
  if (logo) {
    return (
      <span className="agency-logo" aria-hidden="true">
        <img src={logo} alt="" width={40} height={40} />
      </span>
    );
  }
  return (
    <span className="agency-logo agency-monogram" data-category={recipient.category} aria-hidden="true">
      {monogramText(recipient)}
    </span>
  );
}

export function AgencyPicker({
  recipients,
  id,
  query,
  setQuery,
  view,
  openEntity,
}: {
  recipients: AgencyRecipient[];
  id: string;
  query: string;
  setQuery: (query: string) => void;
  view: "replay" | "breakdown";
  openEntity: (id: string) => void;
}) {
  const selected = recipients.find((recipient) => recipient.id === id);
  const [directoryOpen, setDirectoryOpen] = useState(!selected);
  const [branch, setBranch] = useState<"all" | AgencyCategory>("all");

  const needle = query.trim().toLocaleLowerCase("en-PH");
  const chapters = recipients.filter((recipient) => recipient.parent_id === null);
  const attached = recipients.filter((recipient) => recipient.parent_id !== null);

  const searchMatches = needle
    ? recipients
        .filter((recipient) =>
          `${recipient.name} ${recipient.acronym ?? ""} ${recipient.department} ${recipient.previous_names.join(" ")} ${recipient.id}`
            .toLocaleLowerCase("en-PH")
            .includes(needle),
        )
        .sort((first, second) => {
          const firstChapter = first.parent_id === null ? 0 : 1;
          const secondChapter = second.parent_id === null ? 0 : 1;
          if (firstChapter !== secondChapter) return firstChapter - secondChapter;
          return (second.latest_appropriation_centavos || 0) - (first.latest_appropriation_centavos || 0);
        })
    : [];

  const visibleChapters = chapters
    .filter((chapter) => branch === "all" || chapter.category === branch)
    .sort((first, second) => {
      if (branch === "all" && first.category !== second.category) {
        return categoryOrder.indexOf(first.category) - categoryOrder.indexOf(second.category);
      }
      return (second.latest_appropriation_centavos || 0) - (first.latest_appropriation_centavos || 0);
    });

  const displayedCards = needle ? searchMatches.slice(0, 24) : visibleChapters;
  const showDirectory = directoryOpen || needle.length > 0 || !selected;

  return (
    <div className="agency-directory-shell">
      <div className="agency-switcher-row">
        <label className="replay-field">
          Search departments, commissions, bureaus, or SUCs
          <span className="replay-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search e.g. COA, DepEd, NEDA, UP, DPWH…"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </span>
        </label>

        <label className="replay-field">
          Department or agency
          <select value={selected ? selected.id : ""} onChange={(event) => openEntity(event.currentTarget.value)}>
            {!selected && <option value="" disabled>Choose a budget recipient</option>}
            {categoryOrder.map((cat) => {
              const group = chapters.filter((item) => item.category === cat);
              if (!group.length) return null;
              return (
                <optgroup key={cat} label={categoryLabels[cat]}>
                  {group.map((recipient) => (
                    <option key={recipient.id} value={recipient.id}>
                      {recipient.name}
                    </option>
                  ))}
                </optgroup>
              );
            })}
            {attached.length > 0 && (
              <optgroup label="Attached Agencies, Bureaus &amp; SUCs">
                {attached.map((recipient) => (
                  <option key={recipient.id} value={recipient.id}>
                    {recipient.name} · {recipient.department}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        <div className="agency-directory-toggle">
          <Button
            type="button"
            variant="outline"
            aria-expanded={showDirectory}
            onClick={() => setDirectoryOpen((open) => !open)}
          >
            {showDirectory ? "Hide seal directory" : `Browse all agencies (${chapters.length})`}
            {showDirectory ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {showDirectory && (
        <div className="agency-directory-panel">
          <div className="agency-directory-toolbar">
            {!needle ? (
              <div className="agency-branch-tabs" role="group" aria-label="Filter directory by government branch">
                {directoryBranches.map((item) => {
                  const count = item.id === "all"
                    ? chapters.length
                    : chapters.filter((entry) => entry.category === item.id).length;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="agency-branch-pill"
                      aria-pressed={branch === item.id}
                      onClick={() => setBranch(item.id)}
                    >
                      {item.label} <small>{count}</small>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="muted" role="status">
                {searchMatches.length.toLocaleString("en-PH")} matching GAA entries
                {searchMatches.length > 24 ? " (showing top 24)" : ""}
              </p>
            )}
            <p className="muted agency-directory-coverage">
              {chapters.length} GAA chapters · {recipients.length.toLocaleString("en-PH")} total offices
            </p>
          </div>

          {displayedCards.length === 0 ? (
            <p className="muted">No matching departments, commissions, or attached agencies.</p>
          ) : (
            <ul
              className="agency-shortcuts"
              aria-label={needle ? "Matching budget recipients" : "Philippine government agency directory"}
            >
              {displayedCards.map((recipient) => {
                const matchedPrev = needle && !recipient.name.toLocaleLowerCase("en-PH").includes(needle)
                  ? recipient.previous_names.find((prev) => prev.toLocaleLowerCase("en-PH").includes(needle))
                  : undefined;
                return (
                  <li key={recipient.id}>
                    <a
                      href={fiscalContextHref({ view, entity: recipient.id })}
                      aria-current={id === recipient.id ? "page" : undefined}
                      onClick={() => { setDirectoryOpen(false); setBranch("all"); }}
                    >
                      <AgencyLogo recipient={recipient} />
                      <span className="agency-card-copy">
                        <strong>{recipientName(recipient)}</strong>
                        <small>
                          {recipient.parent_id
                            ? recipient.department
                            : matchedPrev
                              ? `Formerly ${matchedPrev}`
                              : recipient.acronym
                                ? `${recipient.acronym} · ${compactPeso(recipient.latest_appropriation_centavos)}`
                                : compactPeso(recipient.latest_appropriation_centavos)}
                        </small>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function AgencyMultiYearChart({
  years,
  activeYear,
  onSelectYear,
}: {
  years: YearRecord[];
  activeYear: number;
  onSelectYear: (year: number) => void;
}) {
  if (!years.length) return null;
  const maxCentavos = Math.max(
    1,
    ...years.flatMap((row) => [row.appropriation_centavos, row.actual_expenditure?.total_centavos ?? 0]),
  );
  const completedYears = years.filter((row) => row.actual_expenditure !== null);
  const latestCompleted = completedYears.at(-1);
  const executionRate = latestCompleted?.actual_expenditure && latestCompleted.appropriation_centavos > 0
    ? ((100 * latestCompleted.actual_expenditure.total_centavos) / latestCompleted.appropriation_centavos).toFixed(1)
    : null;

  return (
    <section className="surface replay-panel agency-trend-panel" aria-label="Multi-year enacted budget vs actual expenditure">
      <div className="agency-trend-head">
        <div>
          <h3>Budget vs. actual expenditure ({years[0].fiscal_year}–{years[years.length - 1].fiscal_year})</h3>
          <p className="muted">
            Click any fiscal year column to inspect its program branches and breakdown.
            {latestCompleted && executionRate && (
              <> Latest BESF actual (FY{latestCompleted.fiscal_year}): {executionRate}% of enacted GAA.</>
            )}
          </p>
        </div>
        <div className="agency-trend-legend" aria-hidden="true">
          <span><i className="legend-dot legend-enacted" /> Enacted GAA</span>
          <span><i className="legend-dot legend-actual" /> BESF Actual</span>
        </div>
      </div>

      <div className="agency-trend-grid" role="group" aria-label="Fiscal year comparison bars">
        {years.map((row) => {
          const enactedPct = Math.max(4, (100 * row.appropriation_centavos) / maxCentavos);
          const actualPct = row.actual_expenditure
            ? Math.max(4, (100 * row.actual_expenditure.total_centavos) / maxCentavos)
            : 0;
          const isSelected = row.fiscal_year === activeYear;
          return (
            <button
              key={row.fiscal_year}
              type="button"
              className="agency-trend-col"
              aria-pressed={isSelected}
              onClick={() => onSelectYear(row.fiscal_year)}
            >
              <span className="agency-trend-bars" aria-hidden="true">
                <span className="trend-bar trend-bar-enacted" style={{ height: `${enactedPct}%` }} />
                {row.actual_expenditure ? (
                  <span className="trend-bar trend-bar-actual" style={{ height: `${actualPct}%` }} />
                ) : (
                  <span className="trend-bar trend-bar-ongoing" title="Ongoing / unavailable" />
                )}
              </span>
              <strong>FY{row.fiscal_year}</strong>
              <small>{compactPeso(row.appropriation_centavos)}</small>
              <small className="trend-actual-label">
                {row.actual_expenditure
                  ? compactPeso(row.actual_expenditure.total_centavos)
                  : row.fiscal_year >= 2026
                    ? "Ongoing"
                    : "No actual"}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function budgetStops(recipient: AgencyRecipient, history: History): AgencyStop[] {
  const releaseEntity = agencyDirectory.find((agency) => agency.id === recipient.id);
  const years: AgencyStop[] = history.years.map((year) => ({
    id: String(year.fiscal_year),
    order: String(year.fiscal_year),
    label: `FY${year.fiscal_year}`,
    kind: "Annual budget",
    variant: "year",
    year,
  }));
  const releases: AgencyStop[] = releaseEntity ? snapshotsFor(releaseEntity).map((release) => ({
    id: `release:${release.id}`,
    order: release.id,
    label: release.label,
    kind: "Department release report",
    variant: "release",
    release,
  })) : [];
  const projects: AgencyStop[] = history.project_events.map((project) => ({
    id: `project:${project.id}`,
    order: project.date,
    label: evidenceDate.format(new Date(project.date)),
    kind: project.label,
    variant: "project",
    project,
  }));
  return [...years, ...releases, ...projects].sort((first, second) => first.order.localeCompare(second.order));
}

export function AgencyBudgetWorkspace({
  recipient,
  view,
  openEntity,
  defaultScope = "all",
}: {
  recipient: AgencyRecipient;
  view: "replay" | "breakdown";
  openEntity: (id: string) => void;
  defaultScope?: "all" | "new";
}) {
  const history = useQuery({
    queryKey: ["agency-budget-history", recipient.id],
    queryFn: ({ signal }) => fetchJson<History>(`/api/budget-flow/agency/${encodeURIComponent(recipient.id)}/history`, signal),
  });

  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [pickedProgram, setPickedProgram] = useState<{ key: string; version: number } | null>(null);
  const [childrenOpen, setChildrenOpen] = useState(false);

  if (history.isPending) return <p role="status">Loading agency budget history…</p>;
  if (history.isError) {
    return (
      <p role="alert">
        Could not load the budget history. <Button type="button" variant="outline" onClick={() => void history.refetch()}>Retry</Button>
      </p>
    );
  }

  const stops = budgetStops(recipient, history.data);
  const latest = history.data.years.at(-1);
  if (!latest) return <p>No fiscal years with GAA line items.</p>;

  const activeStopId = selectedStopId && stops.some((stop) => stop.id === selectedStopId)
    ? selectedStopId
    : String(latest.fiscal_year);
  const activeStop = stops.find((stop) => stop.id === activeStopId) ?? stops[0];
  const activeFiscalYear = "year" in activeStop
    ? activeStop.year.fiscal_year
    : "release" in activeStop
      ? 2026
      : activeStop.project.fiscal_year;
  const activeYearRecord = history.data.years.find((row) => row.fiscal_year === activeFiscalYear) ?? latest;
  const fy2026Record = history.data.years.find((row) => row.fiscal_year === 2026);
  const attachedAgencies = history.data.attached_agencies ?? [];

  function handlePickProgram(programKey: string, fiscalYear: number) {
    setSelectedStopId(String(fiscalYear));
    setPickedProgram((prev) => ({ key: programKey, version: (prev?.version ?? 0) + 1 }));
  }

  return (
    <>
      {recipient.previous_names.length > 0 && (
        <p className="muted agency-renamed-note">
          Previously recorded in GAA as: {recipient.previous_names.join(" · ")}
        </p>
      )}

      {recipient.parent_id && (
        <p className="agency-parent-crumb">
          Part of{" "}
          <a href={fiscalContextHref({ view, entity: recipient.parent_id })}>
            {recipient.department}
          </a>
        </p>
      )}

      {attachedAgencies.length > 0 && (
        <div className="surface replay-panel agency-children-bar">
          <div className="agency-children-head">
            <div>
              <strong>Attached agencies &amp; offices ({attachedAgencies.length})</strong>
              <span className="muted"> · Inspect an individual sub-agency’s multi-year budget &amp; programs</span>
            </div>
            <Button type="button" variant="outline" size="sm" aria-expanded={childrenOpen}
              onClick={() => setChildrenOpen((open) => !open)}>
              {childrenOpen ? "Hide list" : "Show attached agencies"}
            </Button>
          </div>
          {childrenOpen && (
            <ul className="agency-children-chips">
              {attachedAgencies.map((child) => (
                <li key={child.id}>
                  <button type="button" onClick={() => openEntity(child.id)}>
                    <span>{child.name}</span>
                    <small>{compactPeso(child.latest_appropriation_centavos)}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <AgencyMultiYearChart
        years={history.data.years}
        activeYear={activeFiscalYear}
        onSelectYear={(yr) => setSelectedStopId(String(yr))}
      />

      <BranchPlayback
        stops={stops}
        initialId={String(latest.fiscal_year)}
        activeId={activeStopId}
        onActiveChange={(nextId) => setSelectedStopId(nextId)}
      >
        {(stop) => (
          <AgencyBranchTree
            stopKey={stop.id}
            year={"year" in stop ? stop.year : undefined}
            release={"release" in stop ? stop.release : undefined}
            project={"project" in stop ? stop.project : undefined}
            fy2026Year={fy2026Record}
            recipientDepartmentCode={recipient.department_code}
            onPickProgram={handlePickProgram}
          />
        )}
      </BranchPlayback>

      <AgencyBudgetDestinations
        department={recipient.id}
        fiscalYear={activeFiscalYear}
        separateFunds={activeYearRecord.separate_funds}
        defaultScope={defaultScope}
        selectedProgramKey={pickedProgram?.key}
        selectedProgramVersion={pickedProgram?.version}
      />
    </>
  );
}
