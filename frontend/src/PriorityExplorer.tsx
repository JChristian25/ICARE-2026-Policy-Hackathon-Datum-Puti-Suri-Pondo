import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { flexRender } from "@tanstack/react-table";
import { getCoreRowModel, useLegacyTable, type LegacyColumnDef } from "@tanstack/react-table/legacy";
import { Download, SlidersHorizontal, X } from "lucide-react";
import { Button } from "./components/ui/button";
import { addCaseToAgenda, CaseActions } from "./components/ui/CaseActions";
import { MetricStrip } from "./components/ui/MetricStrip";
import { PageHeader } from "./components/ui/PageHeader";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "./components/ui/Popover";
import { RangeSlider } from "./components/ui/RangeSlider";
import { SegmentedControl } from "./components/ui/SegmentedControl";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { AuthorityTag, ScreeningBadge } from "./components/ui/StatusBadge";
import { Tooltip } from "./components/ui/Tooltip";
import { UtilMeter } from "./components/ui/UtilMeter";
import { agendaStore, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCountLabel, formatInt, formatPct, formatPerResident, formatPhp, formatPopulation, plural } from "./lib/format";
import { compareHref, consumeAgendaSelection, fiscalContextHref, navigate, rememberAgenda, useLocationState } from "./lib/router";
import type { ExploreResponse, ExploreRow } from "./lib/types";
import "./explore.css";

const basisOptions = [
  {
    id: "gap_php",
    sort: "Program gap (PHP)",
    label: "Largest reported gap (PHP)",
    description: "Ranks LGUs by program budget minus reported spending, in pesos.",
  },
  {
    id: "gap_ari",
    sort: "Gap / ARI (%)",
    label: "Gap / Regular income (%)",
    description: "Ranks LGUs by the reported gap as a share of Annual Regular Income (ARI).",
  },
  {
    id: "gap_per_resident",
    sort: "Gap per resident (PHP)",
    label: "Gap per resident (PHP)",
    description: "Divides the reported gap by the 2024 PSA population to compare LGUs of different sizes.",
  },
] as const;
const resultLabels: Record<string, string> = {
  "Meets review rule": "Needs document review",
  "Does not meet review rule": "Reached 50% cutoff",
  Assessable: "All assessable",
};
const results = ["Meets review rule", "Fell below 50%", "Unable to assess", "Assessable", "Does not meet review rule", "All results"];
const periods = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
const scopeFields = ["region", "province", "lgu_type"] as const;
const activeDecline = (value: string | null) => /^(1|true|yes|on|t|y)$/i.test(value ?? "");
const noRows: ExploreRow[] = [];
const coreRows = getCoreRowModel<ExploreRow>();

async function fetchAgenda(query: string, threshold: number, yearsRequired: number, signal: AbortSignal) {
  const data = await fetchJson<ExploreResponse>("/api/agenda?" + query, signal);
  if (threshold !== 50 && (data.threshold !== threshold || !data.is_scenario)) {
    throw new Error("The agenda API does not provide results for this exploratory cutoff.");
  }
  if (yearsRequired === 1 && (data.years_required !== 1 || !data.is_scenario)) {
    throw new Error("The agenda API does not provide single-year screening results.");
  }
  return data;
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  const commit = useEffectEvent((next: string) => onChange(next));
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (draft === value) return;
    const timer = window.setTimeout(() => commit(draft), 250);
    return () => window.clearTimeout(timer);
  }, [draft, value]);
  return (
    <label className="field explore-search">
      Search
      <input type="search" placeholder="LGU or province" value={draft} onChange={(event) => setDraft(event.target.value)} />
    </label>
  );
}

export default function PriorityExplorer() {
  const { pathname, search } = useLocationState();
  const locationParams = new URLSearchParams(search);
  const year = Number(locationParams.get("year") || 2024);
  const sortParam = locationParams.get("sort");
  const basisParam = locationParams.get("basis");
  const basis = basisOptions.find((option) => option.sort === sortParam)
    ?? basisOptions.find((option) => option.id === basisParam || option.sort === basisParam)
    ?? basisOptions[0];
  const sort = sortParam === "LGU name" || sortParam === "Latest %" ? sortParam : basis.sort;
  const requestedThreshold = Number(locationParams.get("threshold") ?? 50);
  const threshold = Number.isInteger(requestedThreshold) && requestedThreshold >= 10 && requestedThreshold <= 90
    ? requestedThreshold : 50;
  const singleYear = locationParams.get("years_required") === "1";
  const yearsRequired = singleYear ? 1 : 2;
  const isScenario = singleYear || threshold !== 50;
  const resultParam = locationParams.get("result");
  const result = activeDecline(locationParams.get("decline")) ? "Fell below 50%"
    : resultParam === "All" || resultParam === "" ? "All results" : resultParam ?? results[0];
  const page = Math.max(1, Number(locationParams.get("page")) || 1);
  const q = locationParams.get("q") ?? "";
  const scope = new URLSearchParams({ year: String(year) });
  for (const field of scopeFields) {
    const value = locationParams.get(field);
    if (value && value !== "All") scope.set(field, value);
  }
  if (threshold !== 50) scope.set("threshold", String(threshold));
  if (singleYear) scope.set("years_required", "1");
  const rowParams = new URLSearchParams(scope);
  if (result === "Fell below 50%") rowParams.set("decline", "1");
  else if (result !== results[0]) rowParams.set("result", result);
  if (q.trim()) rowParams.set("q", q.trim());
  if (sort !== basisOptions[0].sort) rowParams.set("sort", sort);
  const csvQuery = rowParams.toString();
  if (page > 1) rowParams.set("page", String(page));

  const counts = useQuery({
    queryKey: queryKeys.explore(scope.toString()),
    queryFn: ({ signal }) => fetchAgenda(scope.toString(), threshold, yearsRequired, signal),
  }, queryClient);
  const rows = useQuery({
    queryKey: queryKeys.explore(rowParams.toString()),
    queryFn: ({ signal }) => fetchAgenda(rowParams.toString(), threshold, yearsRequired, signal),
  }, queryClient);
  const { localCases, compareIds } = useHearingAgenda();
  const pendingAgenda = compareIds.filter((id) => !localCases.some((item) => item.caseId === id));
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const caseLinks = useRef(new Map<string, HTMLAnchorElement>());

  useEffect(() => {
    setRestoreId(consumeAgendaSelection());
  }, []);

  useEffect(() => {
    rememberAgenda(search);
    try {
      sessionStorage.setItem("suri:year", String(year));
    } catch {
      // Ignore storage unavailability.
    }
  }, [search, year]);

  useEffect(() => {
    if (!rows.data || !restoreId) return;
    const link = caseLinks.current.get(restoreId);
    setRestoreId(null);
    link?.scrollIntoView({ block: "nearest", inline: "nearest" });
    link?.focus({ preventScroll: true });
  }, [rows.data, restoreId]);

  function change(patch: Record<string, string | null>, replace = false) {
    const params = new URLSearchParams(window.location.search);
    if (!("page" in patch) && !("view" in patch)) params.delete("page");
    if ("region" in patch) params.delete("province");
    for (const [key, value] of Object.entries(patch)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const route = pathname === "/" ? "/explore" : pathname;
    navigate(route + (params.size ? "?" + params : ""), replace);
  }

  async function addSelected() {
    setAdding(true);
    setFeedback("");
    const responses = await Promise.allSettled(pendingAgenda.map(addCaseToAgenda));
    const added = responses.filter((response) => response.status === "fulfilled" && response.value).length;
    const failed = responses.filter((response) => response.status === "rejected").length;
    setFeedback(failed
      ? `Added ${added} ${plural(added, "case")}. ${failed} could not be added. Try again.`
      : `Added ${added} ${plural(added, "case")} to the Hearing Agenda.`);
    setAdding(false);
  }

  const columns = useMemo<LegacyColumnDef<ExploreRow>[]>(() => [
    {
      id: "select",
      header: () => <span>Compare</span>,
      cell: ({ row }) => {
        const selected = compareIds.includes(row.id);
        return (
          <input
            type="checkbox"
            aria-label={`Select ${row.original["LGU NAME"]} for comparison`}
            checked={selected}
            disabled={!selected && compareIds.length >= 4}
            onChange={() => { setFeedback(""); agendaStore.toggleCompare(row.id); }}
          />
        );
      },
    },
    {
      id: "rank",
      header: "#",
      cell: ({ row }) => ((rows.data?.page ?? 1) - 1) * (rows.data?.page_size ?? 0) + row.index + 1,
    },
    {
      id: "name",
      header: "Jurisdiction",
      cell: ({ row: { original: item } }) => (
        <>
          <strong>{item["LGU NAME"]}</strong>
          <small>{item.PROVINCE} · {item.REGION} · {item["LGU TYPE"]}</small>
          {(item.psgc || item.has_procurement_pilot) && (
            <div className="explore-chips">
              {item.psgc && <span className="badge badge-neutral">PSGC {item.psgc}</span>}
              {item.has_procurement_pilot && <span className="badge badge-info">PhilGEPS pilot</span>}
            </div>
          )}
        </>
      ),
    },
    {
      id: "utilization",
      header: "2-year utilization",
      cell: ({ row: { original: item } }) => (
        <>
          <span>{formatPct(item["Earlier %"], 1, "N/A")} → {formatPct(item["Latest %"], 1, "N/A")}</span>
          <UtilMeter pct={item["Latest %"]} cutoff={threshold} />
        </>
      ),
    },
    {
      id: "gap",
      header: "Reported program gap",
      cell: ({ row }) => formatPhp(row.original["Program gap (PHP)"]),
    },
    {
      id: "normalized",
      header: basis.id === "gap_per_resident" ? "Gap per resident" : "Gap / ARI (%)",
      cell: ({ row: { original: item } }) => {
        const ari = formatPct(item["Gap / ARI (%)"], 2);
        const perResident = formatPerResident(item["Program gap per resident (PHP)"]);
        const population = formatPopulation(item.population, item.population_year);
        return basis.id === "gap_per_resident" ? (
          <>
            <strong>{perResident}</strong>
            <small>Gap / ARI {ari}</small>
            <small>Population {population}</small>
          </>
        ) : (
          <>
            <strong>{ari}</strong>
            <small>{item["Program gap per resident (PHP)"] == null ? "Per resident unavailable" : perResident}</small>
            <small>Population {population}</small>
          </>
        );
      },
    },
    {
      id: "status",
      header: "Evidence status",
      cell: ({ row: { original: item } }) => (
        <>
          <ScreeningBadge result={singleYear && item.scenario_meets != null
            ? item.scenario_meets ? "Meets review rule" : "Does not meet review rule"
            : item.Result} flags={item["Statutory flags"]} />
          {isScenario && item.scenario_meets != null && (
            <small>{item.scenario_meets ? "Meets scenario rule" : "Outside scenario rule"}</small>
          )}
          {item["Statutory flags"]?.split("; ").filter(Boolean).map((flag) => <small key={flag}>{flag}</small>)}
          {item.Result === "Unable to assess" && item.Reason && (
            <small>{singleYear && item.scenario_meets != null ? "Two-year evidence · " : ""}{item.Reason}</small>
          )}
        </>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <CaseActions
          id={row.id}
          name={row.original["LGU NAME"]}
          showCompare
          restoreFocus
          caseLinkRef={(node) => {
            if (node) caseLinks.current.set(row.id, node);
            else caseLinks.current.delete(row.id);
          }}
        />
      ),
    },
  ], [basis.id, compareIds, isScenario, rows.data?.page, rows.data?.page_size, singleYear, threshold]);

  const table = useLegacyTable({
    columns,
    data: rows.data?.rows ?? noRows,
    getRowId: (row) => row.case_id,
    getCoreRowModel: coreRows,
    manualPagination: true,
    manualSorting: true,
  });

  const scoped = counts.data;
  const options = scoped?.options;
  const activeFilters: { key: string; label: string; clear: () => void }[] = [
    ...(scope.get("region") ? [{ key: "region", label: `Region: ${scope.get("region")}`, clear: () => change({ region: null }) }] : []),
    ...(scope.get("province") ? [{ key: "province", label: `Province: ${scope.get("province")}`, clear: () => change({ province: null }) }] : []),
    ...(scope.get("lgu_type") ? [{ key: "lgu_type", label: `Type: ${scope.get("lgu_type")}`, clear: () => change({ lgu_type: null }) }] : []),
    ...(threshold !== 50 ? [{ key: "threshold", label: `Cutoff <${threshold}%`, clear: () => change({ threshold: null }) }] : []),
    ...(singleYear ? [{ key: "years_required", label: "One fiscal year", clear: () => change({ years_required: null }) }] : []),
  ];
  const hasFilter = activeFilters.length > 0;
  const total = rows.data?.matched_rows ?? rows.data?.total ?? 0;
  const currentPage = rows.data?.page ?? 1;
  const pageCount = rows.data ? Math.max(1, Math.ceil(total / rows.data.page_size)) : 1;

  return (
    <div className="priority-explorer">
      <PageHeader
        title="Priority Explorer"
        authority={<AuthorityTag>Local LDRRMF</AuthorityTag>}
        subtitle="Rank jurisdictions for documentary review using reported program spending."
        actions={<Button asChild variant="outline"><a href={fiscalContextHref({
          ...Object.fromEntries(scope), layer: "ldrrmf", result, q: q.trim(),
        })}>Geographic map</a></Button>}
      />
      <div className="explore-basis-bar brief-no-print">
        <SegmentedControl activeKey={sort} role="group" aria-label="Prioritization basis">
          {basisOptions.map((option) => (
            <Tooltip key={option.id} content={option.description}>
              <button
                type="button"
                aria-pressed={sort === option.sort}
                onClick={() => change({ sort: option.sort, basis: null })}
              >
                {option.label}
              </button>
            </Tooltip>
          ))}
          {sort === "LGU name" && <button type="button" aria-pressed="true">LGU name</button>}
          {sort === "Latest %" && <button type="button" aria-pressed="true">Highest utilization (%)</button>}
        </SegmentedControl>
      </div>

      {basis.id === "gap_per_resident" && (
        <p className="explore-note">
          2024 PSA population · {year === 2024 ? "Same-year" : "Cross-vintage"} comparison. The gap per resident shows scale and carries no per-person entitlement.
        </p>
      )}
      {isScenario && (
        <p className="explore-scenario" role="status">
          Exploratory scenario ({threshold}% cutoff{singleYear ? ` in FY${year}` : ""}). The published baseline remains 50% in both fiscal years{scoped?.baseline_counts ? ` (${formatInt(scoped.baseline_counts.meets)} LGUs)` : ""}.
        </p>
      )}

      <div className="explore-toolbar brief-no-print">
        <label className="field">
          Review period
          <select value={year} onChange={(event) => change({ year: event.target.value })}>
            {(options?.years ?? periods).map((value) => <option key={value} value={value}>{singleYear ? `FY${value}` : `FY${value - 1}–FY${value}`}</option>)}
          </select>
        </label>
        <label className="field">
          Result cohort
          <select value={result} onChange={(event) => change(event.target.value === "Fell below 50%"
            ? { decline: "1", result: null }
            : { decline: null, result: event.target.value })}>
            {results.map((value) => <option key={value} value={value}>{value === "Does not meet review rule" && isScenario
              ? `At/above ${threshold}% cutoff` : resultLabels[value] ?? value}</option>)}
          </select>
        </label>
        <SearchField value={q} onChange={(value) => change({ q: value || null }, true)} />
        <Popover>
          <PopoverTrigger asChild>
            <Button variant={hasFilter ? "secondary" : "outline"}>
              <SlidersHorizontal aria-hidden="true" />{" "}
              {activeFilters.length > 0 ? `Filters (${activeFilters.length})` : "Filters"}
            </Button>
          </PopoverTrigger>
          <PopoverContent aria-label="Explorer filters">
            <div className="explore-popover-heading">
              <h2>Filters</h2>
              <PopoverClose asChild><Button variant="ghost" size="icon-xs" aria-label="Close filters"><X aria-hidden="true" /></Button></PopoverClose>
            </div>
            <div className="explore-filter-fields">
              {([
                ["region", "Region", options?.regions],
                ["province", "Province", options?.provinces],
                ["lgu_type", "LGU type", options?.types],
              ] as const).map(([key, label, values]) => {
                const selected = scope.get(key) ?? "";
                const choices = new Set(values);
                if (selected) choices.add(selected);
                return (
                  <label className="field" key={key}>
                    {label}
                    <select value={selected} onChange={(event) => change({ [key]: event.target.value || null })}>
                      <option value="">All</option>
                      {[...choices].map((item) => <option key={item}>{item}</option>)}
                    </select>
                  </label>
                );
              })}
              <fieldset className="explore-threshold">
                <legend>Threshold sensitivity</legend>
                <SegmentedControl activeKey={threshold}>
                  {[40, 50, 60].map((value) => (
                    <button type="button" key={value} aria-pressed={threshold === value} onClick={() => change({ threshold: String(value) })}>{value}%</button>
                  ))}
                </SegmentedControl>
                <label className="field">
                  Custom cutoff · {threshold}%
                  <RangeSlider
                    min={10}
                    max={90}
                    value={threshold}
                    aria-valuetext={`${threshold}%`}
                    onChange={(event) => change({ threshold: event.target.value }, threshold !== 50)}
                  />
                </label>
              </fieldset>
              <Button variant="outline" onClick={() => change({ region: null, province: null, lgu_type: null, threshold: null, years_required: null, q: null, result: null, decline: null })}>Reset filters</Button>
            </div>
          </PopoverContent>
        </Popover>
        {!isScenario || scoped ? (
          <Button asChild variant="outline"><a href={"/api/agenda.csv?" + csvQuery}><Download aria-hidden="true" /> Export CSV</a></Button>
        ) : <Button variant="outline" disabled><Download aria-hidden="true" /> Export CSV</Button>}
      </div>

      {activeFilters.length > 0 && (
        <div className="chip-row brief-no-print" aria-label="Active filters">
          {activeFilters.map((item) => (
            <button
              key={item.key}
              type="button"
              className="chip"
              aria-label={`Remove ${item.label} filter`}
              onClick={item.clear}
            >
              <span>{item.label}</span>
              <X size={12} aria-hidden="true" />
            </button>
          ))}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => change({ region: null, province: null, lgu_type: null, threshold: null, years_required: null, q: null, result: null, decline: null })}
          >
            Clear filters
          </Button>
        </div>
      )}

      {scoped ? (
        <MetricStrip label="Population in the selected geography" metrics={[
          { label: "Population", value: formatInt(scoped.population), detail: "Observed LGU records" },
          { label: "Assessable", value: formatInt(scoped.counts.assessable), detail: singleYear ? `Usable FY${year} filing` : "Two usable years of filings" },
          { label: "Needs review", value: formatInt(scoped.counts.meets), detail: isScenario ? `${threshold}% scenario cutoff` : "Published cutoff" },
          { label: "Unable to assess", value: formatInt(scoped.counts.unable), detail: "Outside the assessable denominator" },
        ]} />
      ) : counts.isError ? (
        <ErrorState message={counts.error.message} onRetry={() => void counts.refetch()} />
      ) : <LoadingState compact label="Loading population counts…" />}

      <section className="explore-results" aria-labelledby="ranked-results">
        <div className="explore-results-heading">
          <h2 id="ranked-results">Ranked list</h2>
          {rows.data && <p className="explore-note">{formatCountLabel(total, "matching LGU")} · Select up to four cases to compare</p>}
        </div>
        {rows.isPending && <LoadingState compact label="Loading ranked jurisdictions…" />}
        {rows.isError && (counts.error !== rows.error) &&
          <ErrorState message={rows.error.message} onRetry={() => void rows.refetch()} />}
        {rows.data && (rows.data.rows.length ? (
          <>
            <div className="explore-table-wrap" tabIndex={0} role="region" aria-label="Scrollable ranked jurisdictions">
              <table className="explore-table">
                <thead>
                  {table.getHeaderGroups().map((group) => (
                    <tr key={group.id}>
                      {group.headers.map((header) => (
                        <th key={header.id} scope="col" data-column={header.column.id}>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.map((row) => (
                    <tr key={row.id} data-selected={compareIds.includes(row.id)}>
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} data-column={cell.column.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="explore-pagination brief-no-print" aria-label="Results pages">
              <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => change({ page: String(currentPage - 1) })}>Previous</Button>
              <span>Page {formatInt(currentPage)} of {formatInt(pageCount)}</span>
              <Button variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => change({ page: String(currentPage + 1) })}>Next</Button>
            </nav>
          </>
        ) : (
          <EmptyState
            message="No jurisdictions match this cohort and filter combination."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => change({ region: null, province: null, lgu_type: null, threshold: null, years_required: null, q: null, result: null, decline: null })}
              >
                Clear filters
              </Button>
            }
          />
        ))}
      </section>

      {compareIds.length > 0 && (
        <div className="explore-selection explore-selection-enter brief-no-print">
          {compareIds.length >= 2 && compareIds.length <= 4 ? (
            <Button asChild><a href={compareHref(compareIds)}>Compare selected ({compareIds.length})</a></Button>
          ) : <Button disabled>Compare selected ({compareIds.length})</Button>}
          <Button variant="outline" disabled={adding || pendingAgenda.length === 0} onClick={() => void addSelected()}>
            {adding ? "Adding…" : pendingAgenda.length ? `Add ${pendingAgenda.length} to Hearing Agenda` : "Selected cases on agenda"}
          </Button>
          <Button variant="ghost" onClick={() => { setFeedback(""); agendaStore.clearCompare(); }}>Clear</Button>
          <span className="explore-selection-feedback" role="status">{feedback || `${compareIds.length} of 4 selected`}</span>
        </div>
      )}
    </div>
  );
}
