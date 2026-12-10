import type { FormEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Search, Waves } from "lucide-react";
import { Button } from "./components/ui/button";
import { PageHeader } from "./components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { fetchJson, infrastructureQuery, queryClient, queryKeys } from "./lib/api";
import { formatInt, formatPhp } from "./lib/format";
import { nationalBudgetCaseHref, navigate, useLocationState } from "./lib/router";
import "./public-infrastructure.css";

interface InfrastructureRecord {
  id: string;
  title: string;
  sector: string;
  agency: string;
  office: string | null;
  location: string | null;
  year: number | null;
  record_date: string | null;
  stage: string;
  status: string | null;
  reference: string | null;
  amount_php: number | null;
  amount_label: string | null;
  source: string;
  source_url: string;
  contract_id: string | null;
  case_id: string | null;
}

export interface InfrastructureResponse {
  rows: InfrastructureRecord[];
  total: number;
  page: number;
  page_size: number;
  options: {
    sectors: Record<string, number>;
    agencies: Record<string, number>;
    years: number[];
    stages: string[];
  };
  coverage: { dpwh: boolean; philgeps: boolean; selected: boolean };
}

const fields = ["search", "sector", "agency", "location", "stage", "period"] as const;

function catalogHref(params: URLSearchParams) {
  return params.size ? `/infrastructure?${params}` : "/infrastructure";
}

function FilterSelect({ name, label, value, options }: {
  name: string; label: string; value: string; options: string[];
}) {
  const values = value && !options.includes(value) ? [value, ...options] : options;
  const id = "infrastructure-filter-" + name;
  return (
    <div className="infra-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={value}>
        <option value="">Any</option>
        {values.map((option) => <option key={option}>{option}</option>)}
      </select>
    </div>
  );
}

function CatalogRow({ row, returnQuery }: { row: InfrastructureRecord; returnQuery: string }) {
  const href = row.contract_id
    ? `/infrastructure?${new URLSearchParams({ contract: row.contract_id, catalog: returnQuery })}`
    : row.case_id ? nationalBudgetCaseHref(row.case_id) : undefined;
  return (
    <tr>
      <th scope="row">
        {href ? <a href={href}>{row.title}</a> : <strong>{row.title}</strong>}
        <small>{[row.sector, row.reference].filter(Boolean).join(" · ")}</small>
      </th>
      <td>
        <strong>{row.agency}</strong>
        {row.office && <small>{row.office}</small>}
        <small>{row.location ?? "Location unavailable"}</small>
      </td>
      <td>
        <span className={`infra-stage infra-stage-${row.stage.toLowerCase().replace(" ", "-")}`}>{row.stage}</span>
        <small>{[row.status, row.record_date ?? row.year].filter(Boolean).join(" · ")}</small>
        {row.amount_php !== null && <small>{row.amount_label} {formatPhp(row.amount_php)}</small>}
      </td>
      <td>
        <a className="infra-source-link" href={row.source_url} target="_blank" rel="noreferrer">
          {row.source}<ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </td>
    </tr>
  );
}

export default function PublicInfrastructure() {
  const { search } = useLocationState();
  const query = infrastructureQuery(search);
  const filters = new URLSearchParams(search);
  filters.delete("record_page");
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: queryKeys.infrastructure(query),
    queryFn: ({ signal }) => fetchJson<InfrastructureResponse>(`/api/infrastructure?${query}`, signal),
    placeholderData: keepPreviousData,
  }, queryClient);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const field of fields) {
      const value = String(values.get(field) ?? "").trim();
      if (value) next.set(field, value);
    }
    navigate(catalogHref(next));
  }

  function pageHref(page: number) {
    const next = new URLSearchParams(filters);
    if (page > 1) next.set("record_page", String(page));
    return catalogHref(next);
  }

  const options = data?.options;
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const loading = isPending || isPlaceholderData;
  const coverage = data?.coverage;

  return (
    <section className="public-infrastructure">
      <PageHeader
        title="Public Infrastructure"
        subtitle="Search infrastructure records across the Philippines by asset type, agency, location, and evidence."
        actions={<Button asChild variant="outline"><a href="/flood-contracts"><Waves aria-hidden="true" /> DPWH Flood Control Review</a></Button>}
      />
      <search className="surface infra-filters">
        <form key={filters.toString()} method="get" action="/infrastructure" onSubmit={submit}>
          <label className="infra-search">
            <span>Project, office, or reference</span>
            <input type="search" name="search" maxLength={180} autoComplete="off" spellCheck={false} defaultValue={filters.get("search") ?? ""} />
          </label>
          <FilterSelect name="sector" label="Asset type" value={filters.get("sector") ?? ""} options={Object.keys(options?.sectors ?? {})} />
          <FilterSelect name="agency" label="Agency" value={filters.get("agency") ?? ""} options={Object.keys(options?.agencies ?? {})} />
          <label>
            <span>Location</span>
            <input name="location" maxLength={100} autoComplete="off" placeholder="Province, city, or region" defaultValue={filters.get("location") ?? ""} />
          </label>
          <FilterSelect name="stage" label="Evidence stage" value={filters.get("stage") ?? ""} options={options?.stages ?? []} />
          <FilterSelect name="period" label="Record year" value={filters.get("period") ?? ""} options={options?.years.map(String) ?? []} />
          <div className="infra-filter-actions">
            <Button type="submit"><Search aria-hidden="true" /> Search</Button>
            {filters.size > 0 && <Button asChild variant="ghost"><a href="/infrastructure">Clear filters</a></Button>}
          </div>
        </form>
      </search>
      {coverage && (
        <p className="infra-coverage muted">
          The catalog draws from the {[
            coverage.dpwh && "full iCARE DPWH contract snapshot",
            coverage.philgeps && "selected non-DPWH PhilGEPS works awards from 2020 onward",
            coverage.selected && "selected budget and agency records",
          ].filter(Boolean).join(", ")}. A project can have several records. Award notices document procurement, while progress requires implementation evidence.
          {!coverage.dpwh && " The DPWH snapshot is unavailable."}
        </p>
      )}
      {loading && <LoadingState label="Loading public infrastructure records…" />}
      {error && <ErrorState message={error.message} onRetry={() => void refetch()} />}
      {!loading && data && (
        <section aria-labelledby="infrastructure-records">
          <h2 id="infrastructure-records" className="sr-only">Infrastructure records</h2>
          <p className="infra-result-count" role="status">
            {formatInt(data.total)} {data.total === 1 ? "record" : "records"}{filters.size > 0 ? " matching filters" : " across available sources"}
          </p>
          {data.rows.length === 0 ? (
            <EmptyState message="No infrastructure records match these filters." action={<a href="/infrastructure">Clear filters</a>} />
          ) : (
            <>
              <div className="surface infra-table-scroll" role="region" aria-labelledby="infrastructure-records" tabIndex={0}>
                <table aria-label="Infrastructure records">
                  <thead>
                    <tr>
                      <th scope="col">Project / record</th>
                      <th scope="col">Agency and location</th>
                      <th scope="col">Evidence</th>
                      <th scope="col">Source</th>
                    </tr>
                  </thead>
                  <tbody>{data.rows.map((row) => <CatalogRow key={row.id} row={row} returnQuery={search.slice(1)} />)}</tbody>
                </table>
              </div>
              {lastPage > 1 && (
                <nav className="infra-pagination" aria-label="Infrastructure record pages">
                  {data.page > 1 && <Button asChild variant="outline"><a href={pageHref(data.page - 1)}>Previous</a></Button>}
                  <span>Page {formatInt(data.page)} of {formatInt(lastPage)}</span>
                  {data.page < lastPage && <Button asChild variant="outline"><a href={pageHref(data.page + 1)}>Next</a></Button>}
                </nav>
              )}
            </>
          )}
        </section>
      )}
    </section>
  );
}
