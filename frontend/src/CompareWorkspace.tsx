import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { LineChart } from "@mui/x-charts/LineChart";
import { actionToast } from "./components/ui/ActionToast";
import { PageHeader } from "./components/ui/PageHeader";
import { AuthorityTag } from "./components/ui/StatusBadge";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { UtilMeter } from "./components/ui/UtilMeter";
import { agendaStore, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCountLabel, formatInt, formatPct, formatPhp, formatPopulation } from "./lib/format";
import { caseHref, compareHref, hearingAgendaHref, navigate, useLocationState } from "./lib/router";
import type { CompareItem, CompareResponse, ExploreRow } from "./lib/types";
import "./compare.css";

function searchOptions(name: string) {
  const params = new URLSearchParams({ year: "2024", q: name });
  return {
    queryKey: ["lgu-search", 2024, name],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      fetchJson<{ items: ExploreRow[] }>(`/api/search?${params}`, signal),
  };
}

export function LguPicker({ label, selected, onAdd, disabled = false, inputRef }: {
  label: string;
  selected: string[];
  onAdd: (row: ExploreRow) => void;
  disabled?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(term.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [term]);
  const enabled = term.trim().length > 0 && term.trim() === search && !disabled;
  const results = useQuery({ ...searchOptions(search), enabled }, queryClient);

  return (
    <div className="pdss-picker">
      <label className="field">
        {label}
        <input ref={inputRef} value={term} type="search" placeholder="Search FY2024 LGUs" disabled={disabled}
          onChange={(event) => setTerm(event.target.value)} />
      </label>
      {enabled && (
        <div className="pdss-picker-results" aria-live="polite">
          {results.isPending && <p>Searching LGUs…</p>}
          {results.isError && <ErrorState message={results.error.message} onRetry={() => void results.refetch()} />}
          {results.data?.items.length === 0 && <p>No matching FY2024 LGUs.</p>}
          {results.data && results.data.items.length > 0 && (
            <ul aria-label="LGU search results">
              {results.data.items.map((row) => (
                <li key={row.case_id}>
                  <span><strong>{row["LGU NAME"]}</strong><small>{row.PROVINCE} · {row["LGU TYPE"]}</small></span>
                  <button type="button" className="btn btn-sm" aria-label={`Add ${row["LGU NAME"]}`}
                    disabled={selected.includes(row.case_id)} onClick={() => onAdd(row)}>
                    {selected.includes(row.case_id) ? "Added" : "Add"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function addToAgenda(item: CompareItem) {
  const population = item.population_context;
  agendaStore.addLocalCase({
    caseId: item.case_id,
    year: item.year,
    lguName: item.lgu_name,
    province: item.province,
    region: item.region,
    lguType: item.lgu_type,
    result: item.result,
    earlierPct: item.earlier_pct,
    latestPct: item.latest_pct,
    programGapPhp: item.program_gap_php,
    gapAriPct: item.gap_ari_pct,
    gapPerResidentPhp: population.gap_per_resident_php,
    population: population.population,
    populationYear: population.reference_year,
    statutoryFlags: item.statutory_flags,
    summaryFinding: item.summary_finding,
    recommendedQuestions: item.structured_questions,
    recommendedRequests: item.structured_requests,
    sources: item.sources,
  });
}

function addToAgendaWithToast(item: CompareItem) {
  addToAgenda(item);
  actionToast.show({
    message: `Added ${item.lgu_name} to Hearing Agenda`,
    tone: "ok",
    action: {
      label: "Undo",
      onClick: () => agendaStore.removeLocalCase(item.case_id),
    },
  });
}

function addAllToAgenda(items: CompareItem[], localIds: string[]) {
  const pending = items.filter((item) => !localIds.includes(item.case_id));
  pending.forEach(addToAgenda);
  if (pending.length > 0) {
    actionToast.show({
      message: `Added ${formatCountLabel(pending.length, "case")} to Hearing Agenda`,
      tone: "ok",
    });
  }
}

const criteria = [
  { label: "Largest gap (PHP)", rank: "gap_php_rank", total: "gap_php_total" },
  { label: "Gap / ARI (%)", rank: "gap_ari_rank", total: "gap_ari_total" },
  { label: "Gap per resident (PHP)", rank: "gap_per_resident_rank", total: "gap_per_resident_total" },
] as const;

function Bar({ width }: { width: number }) {
  return <div className="compare-bar" aria-hidden="true"><span style={{ width: `${Math.min(Math.max(width, 0), 100)}%` }} /></div>;
}

function RankShift({ items }: { items: CompareItem[] }) {
  return (
    <section className="surface" aria-labelledby="compare-rank-title">
      <h2 id="compare-rank-title">Prioritization rank shifts</h2>
      <p>Ranks and eligible counts come from each case’s fiscal period. Longer bars indicate higher priority within that criterion.</p>
      <div className="compare-scroll" tabIndex={0} role="region" aria-label="Prioritization rank shifts table">
        <table aria-labelledby="compare-rank-title">
          <thead><tr><th scope="col">LGU</th>{criteria.map(({ label }) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{items.map((item) => (
            <tr key={item.case_id}>
              <th scope="row">{item.lgu_name} <small>FY{item.year}</small></th>
              {criteria.map(({ label, rank, total }) => {
                const position = item.rank_positions[rank];
                const eligible = item.rank_positions[total];
                return <td key={label}>{position == null ? "Unavailable" : <><strong>#{formatInt(position)}</strong> of {formatInt(eligible)}<Bar width={eligible > 0 ? (eligible - position + 1) / eligible * 100 : 0} /></>}</td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

function FiscalMix({ item }: { item: CompareItem }) {
  const mix = item.fiscal_composition;
  const transfer = mix.transfer_share_pct;
  const local = mix.local_revenue_share_pct;
  if (mix.status !== "available") return <>Unavailable{mix.reason && <small>{mix.reason}</small>}</>;
  return <>
    {transfer != null && local != null && (
      <div className="compare-bar compare-fiscal" aria-hidden="true">
        <span style={{ width: `${Math.max(0, transfer)}%` }} />
        <span style={{ width: `${Math.max(0, local)}%` }} />
      </div>
    )}
    <small>{mix.transfer_label || "NTA / IRA"} · {formatPhp(mix.transfer_php)} · {formatPct(transfer)}</small>
    <small>Locally sourced revenue · {formatPhp(mix.local_revenue_php)} · {formatPct(local)}</small>
    {mix.share_basis && <small>{mix.share_basis}</small>}
  </>;
}

const years = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];
type MatrixRow = { label: string; cell: (item: CompareItem) => ReactNode };

function ComparisonMatrix({ items, localIds }: { items: CompareItem[]; localIds: string[] }) {
  const utilization = items.flatMap((item) => item.history_series.flatMap(
    (point) => years.includes(point.fiscal_year) && point.program_utilization_pct != null ? [point.program_utilization_pct] : [],
  ));
  const yMax = Math.max(100, Math.ceil(Math.max(0, ...utilization) / 25) * 25);
  function moneyRow(label: string, value: (item: CompareItem) => number | null): MatrixRow {
    const max = Math.max(0, ...items.map((item) => Math.abs(value(item) ?? 0)));
    return { label, cell: (item) => {
      const amount = value(item);
      return <>{formatPhp(amount)}{amount != null && max > 0 && <Bar width={Math.abs(amount) / max * 100} />}</>;
    } };
  }
  const groups: { title: string; rows: MatrixRow[] }[] = [
    { title: "Financial scale & utilization", rows: [
      moneyRow("Program appropriation", (item) => item.program_appropriation_php),
      moneyRow("Reported expenditure", (item) => item.program_expenditure_php),
      moneyRow("Program gap", (item) => item.program_gap_php),
      { label: "Earlier % → Latest %", cell: (item) => <>{formatPct(item.earlier_pct)} → {formatPct(item.latest_pct)}<UtilMeter pct={item.latest_pct} /></> },
    ] },
    { title: "Income & population", rows: [
      { label: "Annual regular income (ARI)", cell: (item) => formatPhp(item.ari_php) },
      { label: "Gap / ARI (%)", cell: (item) => formatPct(item.gap_ari_pct, 2) },
      { label: "2024 Population", cell: ({ population_context: pop }) => <>
        {formatPopulation(pop.population, pop.reference_year)}
        {pop.population != null && <small className="compare-vintage">{pop.vintage_match === "same_year" ? "Same fiscal year" : pop.vintage_match === "cross_vintage" ? "Cross-vintage" : "Vintage unavailable"}</small>}
        {pop.caveat && <small>{pop.caveat}</small>}
      </> },
      { label: "Gap per resident", cell: (item) => formatPhp(item.population_context.gap_per_resident_php) },
      { label: "Appropriation per resident", cell: (item) => formatPhp(item.population_context.app_per_resident_php) },
      { label: "Expenditure per resident", cell: (item) => formatPhp(item.population_context.exp_per_resident_php) },
    ] },
    { title: "Fiscal composition", rows: [{ label: "NTA / IRA and local revenue", cell: (item) => <FiscalMix item={item} /> }] },
    { title: `Program utilization history · Shared 0–${yMax}% scale`, rows: [
      { label: "FY2018–FY2025", cell: (item) => {
        const data = years.map((year) => item.history_series.find((point) => point.fiscal_year === year)?.program_utilization_pct ?? null);
        return <figure aria-label={`${item.lgu_name} utilization history`}>
          <LineChart height={138} skipAnimation hideLegend
            margin={{ left: 0, right: 28, top: 12, bottom: 0 }}
            xAxis={[{ scaleType: "point", data: years, tickLabelStyle: { fontSize: 10 }, valueFormatter: (year: number) => String(year), tickLabelInterval: (year: number) => year === 2018 || year === 2025 }]}
            yAxis={[{ min: 0, max: yMax, width: 56, tickInterval: [0, yMax / 2, yMax], tickLabelStyle: { fontSize: 10 }, valueFormatter: (value: number) => `${value}%` }]}
            series={[{ data, label: item.lgu_name, color: "#18181b", connectNulls: false, showMark: true, valueFormatter: (value) => formatPct(value) }]} />
          {data.every((value) => value == null) && <figcaption>Unavailable</figcaption>}
        </figure>;
      } },
    ] },
    { title: "Supplementary evidence", rows: [
      { label: "Statutory flags", cell: (item) => item.statutory_flags.join(" · ") || "None reported" },
      { label: "PhilGEPS pilot", cell: ({ procurement_context: context }) => <>
        {context.status === "outside_pilot" ? "Outside pilot" : context.status === "no_records" ? "No records" : "Pilot available"}
        {context.summary && <small>{formatInt(context.summary.direct_count)} direct · {formatInt(context.summary.related_count)} related · {formatInt(context.summary.total_entity_awards)} entity awards</small>}
        <small>{context.coverage_note}</small>
      </> },
      { label: "Hazard context", cell: ({ hazard_context: context }) => {
        if (context.status !== "available") {
          return <>Unavailable<small>{context.note}</small></>;
        }
        if (context.flood_100yr?.covered) {
          return (
            <>
              {formatPct(context.flood_100yr.high_med_pct, 1)} High+Med flood
              {context.storm_surge_ssa4?.covered && context.storm_surge_ssa4.any_pct != null && ` · ${formatPct(context.storm_surge_ssa4.any_pct, 1)} SSA4`}
              <small>{context.exposure_tier ?? context.note}</small>
            </>
          );
        }
        return <>{context.indicator_label} {context.value} {context.unit}<small>{context.note}</small></>;
      } },
      { label: "Case actions", cell: (item) => <div className="compare-case-actions">
        <a href={caseHref(item.case_id)} className="btn btn-sm">Open Case Workspace</a>
        <button type="button" className="btn btn-sm" disabled={localIds.includes(item.case_id)} onClick={() => addToAgendaWithToast(item)}>
          {localIds.includes(item.case_id) ? "On Hearing Agenda" : "Add to Hearing Agenda"}
        </button>
      </div> },
    ] },
  ];
  return (
    <section className="surface" aria-labelledby="compare-matrix-title">
      <h2 id="compare-matrix-title">Side-by-side evidence</h2>
      <p>Amount bars are relative to the largest magnitude in each row. Gaps in the history charts indicate unavailable filings.</p>
      <div className="compare-scroll" role="region" aria-label="Side-by-side evidence table" tabIndex={0}>
        <table className="compare-matrix" aria-labelledby="compare-matrix-title">
          <colgroup><col className="compare-label-col" />{items.map((item) => <col key={item.case_id} />)}</colgroup>
          <thead><tr><th scope="col">Evidence</th>{items.map((item) => (
            <th scope="col" key={item.case_id}>{item.lgu_name}<small>{item.lgu_type} · FY{item.year}</small></th>
          ))}</tr></thead>
          {groups.map(({ title, rows }) => <tbody key={title}>
            <tr className="compare-section-row"><th scope="rowgroup" colSpan={items.length + 1}>{title}</th></tr>
            {rows.map(({ label, cell }) => <tr key={label}><th scope="row">{label}</th>{items.map((item) => <td key={item.case_id}>{cell(item)}</td>)}</tr>)}
          </tbody>)}
        </table>
      </div>
    </section>
  );
}

const representativeCases = ["Cebu City", "Boliney", "Caluya"];

export default function CompareWorkspace() {
  const { search } = useLocationState();
  const { compareIds, localCases } = useHearingAgenda();
  const params = new URLSearchParams(search);
  const urlIds = [...new Set(params.getAll("id").filter(Boolean))].slice(0, 4);
  const fromUrl = params.has("id") || window.history.state?.emptyComparison === true;
  const ids = fromUrl ? urlIds : compareIds;
  const href = compareHref(ids);
  const [presetPending, setPresetPending] = useState(false);
  const [presetError, setPresetError] = useState("");
  const comparison = useQuery({
    queryKey: queryKeys.compare(ids),
    queryFn: ({ signal }) => fetchJson<CompareResponse>(`/api${href}`, signal),
    enabled: ids.length >= 2,
  }, queryClient);

  useEffect(() => {
    const canonical = new URLSearchParams(href.split("?")[1]).getAll("id");
    if (JSON.stringify(agendaStore.getState().compareIds) !== JSON.stringify(canonical)) {
      agendaStore.setCompareIds(canonical);
    }
    if (!params.has("id") && canonical.length > 0) {
      navigate(href, true);
    } else if (canonical.length === 0 && window.history.state?.emptyComparison !== true) {
      window.history.replaceState({ ...window.history.state, emptyComparison: true }, "");
    }
  }, [href, search]);

  function select(next: string[]) {
    agendaStore.setCompareIds(next);
    navigate(compareHref(next));
  }

  async function applyPreset() {
    setPresetError("");
    setPresetPending(true);
    const before = window.location.pathname + window.location.search;
    try {
      const matches = await Promise.all(representativeCases.map(async (name) => {
        const response = await queryClient.fetchQuery(searchOptions(name));
        const match = response.items.find((row) => row["LGU NAME"].toLowerCase() === name.toLowerCase());
        if (!match) throw new Error(`${name} is unavailable in FY2024 search.`);
        return match.case_id;
      }));
      if (window.location.pathname + window.location.search === before) select(matches);
    } catch (error) {
      setPresetError(error instanceof Error ? error.message : "Representative cases could not be loaded.");
    } finally {
      setPresetPending(false);
    }
  }

  const data = comparison.data;
  const localIds = localCases.map((item) => item.caseId);
  return (
    <div className="compare-workspace">
      <PageHeader title="Comparison Workspace" authority={<AuthorityTag>Local LDRRMF · BLGF</AuthorityTag>}
        subtitle="Compare up to four LGUs across fiscal scale, income, population, and filing history." />
      <section className="surface compare-selection" aria-labelledby="compare-picker-title">
        <h2 id="compare-picker-title">LGU picker</h2>
        <LguPicker label="Search LGUs to compare" selected={ids} disabled={ids.length >= 4}
          onAdd={(row) => select([...ids, row.case_id])} />
        <div className="compare-selected" aria-label="Selected LGUs">
          <strong>{ids.length} of 4 selected</strong>
          {ids.map((id) => {
            const name = data?.items.find((item) => item.case_id === id)?.lgu_name ?? caseName(id);
            return <button type="button" className="btn btn-sm" key={id}
              aria-label={`Remove ${name}`} onClick={() => select(ids.filter((current) => current !== id))}>{name} ×</button>;
          })}
        </div>
        {ids.length < 2 && <button type="button" className="btn" disabled={presetPending}
          onClick={() => void applyPreset()}>{presetPending ? "Loading representative cases…" : "Compare representative cases"}</button>}
        {presetError && <ErrorState message={presetError} onRetry={() => void applyPreset()} />}
      </section>
      {ids.length < 2 && <p>Select at least two LGUs to compare their reported evidence.</p>}
      {ids.length >= 2 && comparison.isPending && <LoadingState label="Loading comparison…" />}
      {comparison.isError && <ErrorState message={comparison.error.message} onRetry={() => void comparison.refetch()} />}
      {data && <>
        {data.items.length > 0 ? <>
          <RankShift items={data.items} />
          <section className="compare-disclosure" aria-labelledby="compare-disclosure-title">
            <div className="compare-disclosure-bar">
              <h2 id="compare-disclosure-title">Compatibility disclosure</h2>
              <div className="compare-disclosure-badges">
                <span className="badge badge-info">{data.year_span}</span>
                {data.mixed_types && <span className="badge badge-neutral">Mixed LGU types</span>}
                {data.mixed_years && <span className="badge badge-neutral">Mixed fiscal periods</span>}
              </div>
            </div>
            {data.compatibility_notes.length > 0 && (
              <details className="compare-disclosure-details">
                <summary>Ranking &amp; compatibility notes ({data.compatibility_notes.length})</summary>
                <ul>{data.compatibility_notes.map((note) => <li key={note}>{note}</li>)}</ul>
              </details>
            )}
          </section>
          <ComparisonMatrix items={data.items} localIds={localIds} />
          <div className="compare-toolbar">
            <button type="button" className="btn btn-primary" disabled={data.items.every((item) => localIds.includes(item.case_id))}
              onClick={() => addAllToAgenda(data.items, localIds)}>Add All to Hearing Agenda →</button>
            {data.items.some((item) => localIds.includes(item.case_id)) && <a className="btn" href={hearingAgendaHref()}>Open Hearing Agenda</a>}
          </div>
        </> : <p>No comparison evidence was returned for these case IDs.</p>}
      </>}
    </div>
  );
}

function caseName(id: string) {
  try {
    const key: unknown = JSON.parse(id);
    if (Array.isArray(key) && typeof key[3] === "string") return key[3];
  } catch {
    // Opaque IDs appear as entered until their case evidence loads.
  }
  return id;
}
