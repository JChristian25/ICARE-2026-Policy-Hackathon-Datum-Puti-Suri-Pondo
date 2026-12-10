import { useEffect, useMemo, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { useQuery } from "@tanstack/react-query";
import { flexRender } from "@tanstack/react-table";
import { useLegacyTable, getCoreRowModel, type LegacyColumnDef } from "@tanstack/react-table/legacy";
import { ArrowDownToLine, ArrowRight, ChevronDown, Clock, Info, Plus, Receipt, Search } from "lucide-react";
import { Button } from "./components/ui/button";
import { EvidenceDrawer } from "./components/ui/EvidenceDrawer";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { PageHeader } from "./components/ui/PageHeader";
import { AuthorityTag, UnavailableTag } from "./components/ui/StatusBadge";
import { Tooltip } from "./components/ui/Tooltip";
import { addContractToPacket, signalBadgeClass, type ContractAvailability } from "./FloodDossier";
import { agendaStore, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCompactPhp, formatCountLabel, formatInt, formatPct, formatPhp } from "./lib/format";
import { consumeFloodSelection, infrastructureHref, navigate, rememberFloodDocket, rememberFloodSelection, useLocationState } from "./lib/router";
import "./flood-contracts.css";

interface ActiveContractRow {
  contract_id: string;
  fiscal_year: number;
  status: string;
  region: string | null;
  deo_name: string | null;
  province_norm: string | null;
  contractor_name: string | null;
  description: string | null;
  budget_php: number | null;
  progress_pct: number | null;
  is_negative_progress_anomaly: boolean | null;
}

interface ActivePortfolioResponse {
  summary: {
    total_all_contracts: number;
    active_pipeline_contracts: number;
    active_pipeline_budget_php: number;
    status_counts: Record<string, number>;
    negative_progress_count: number;
    matched_contracts: number;
    matched_budget_php: number;
  };
  options: {
    regions: string[];
    years: number[];
    offices: string[];
    statuses: string[];
  };
  page: number;
  page_size: number;
  total: number;
  rows: ActiveContractRow[];
  payment_note: string;
}

interface ContractRow extends ContractAvailability {
  contract_id: string;
  fiscal_year: number;
  province: string | null;
  municipality: string | null;
  implementing_office: string | null;
  typeof_work: string | null;
  project_description: string | null;
  contract_cost: number | null;
  max_variance_days: number | null;
  award_to_abc: number | null;
  signal: string;
}

interface FloodResponse {
  summary: {
    flagged_any: number;
    schedule_flagged: number;
    price_flagged: number;
    total_flagged_cost: number | null;
  };
  portfolio_audit: { flood_snapshot_date: string; dpwh_snapshot_date: string };
  pilot_highlight: { office: string };
  options: {
    regions: string[];
    offices: string[];
    years: number[];
    work_types: string[];
  };
  total: number;
  page: number;
  page_size: number;
  rows: ContractRow[];
}

const reasons = {
  flagged: "Flagged", both: "Both rules", schedule: "Schedule variance",
  price: "Price outlier", unassessable: "Unassessable", all: "All",
};
const sorts = {
  variance_days: "Schedule variance", award_ratio: "Award / ABC ratio",
  contract_cost: "Contract cost", contract_id: "Contract ID",
};
const queueFilters = [
  { key: "region", label: "Region", option: "regions" },
  { key: "office", label: "Implementing office", option: "offices" },
  { key: "year", label: "Fiscal year", option: "years" },
  { key: "typeof_work", label: "Work type", option: "work_types" },
] as const;

function caseLocation(row: ContractRow) {
  return [row.municipality, row.province].filter(Boolean).join(", ") || "Location unavailable";
}

function QueueActions({ row, threshold }: { row: ContractRow; threshold: string }) {
  const { nationalContracts } = useHearingAgenda();
  const inPacket = nationalContracts.some((item) => item.contractId === row.contract_id);
  return (
    <div className="flood-row-actions">
      <a
        id={`flood-review-${row.contract_id}`}
        href={infrastructureHref({ contract: row.contract_id, threshold_days: threshold === "90" ? undefined : threshold })}
        onClick={(event) => {
          if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
            rememberFloodSelection(row.contract_id);
          }
        }}
      >Review case <ArrowRight size={14} aria-hidden="true" /></a>
      <Button
        size="sm"
        variant={inPacket ? "secondary" : "outline"}
        aria-pressed={inPacket}
        aria-label={inPacket ? `Remove ${row.contract_id} from national review packet` : `Add ${row.contract_id} to national review packet`}
        onClick={() => {
          if (inPacket) agendaStore.removeNationalContract(row.contract_id);
          else addContractToPacket(row, {
            signal: row.signal,
            varianceDays: row.max_variance_days,
            awardRatioPct: row.award_to_abc == null ? null : row.award_to_abc * 100,
            thresholdDays: Number(threshold),
          });
        }}
      >{inPacket ? "In packet ×" : <><Plus aria-hidden="true" /> Packet</>}</Button>
    </div>
  );
}

function ContractQueue({ rows, threshold }: { rows: ContractRow[]; threshold: string }) {
  const columns = useMemo<LegacyColumnDef<ContractRow>[]>(() => [
    {
      id: "project",
      header: "Project",
      cell: ({ row: { original: row } }) => (
        <div className="flood-project">
          <strong className="flood-project-title" title={row.project_description ?? undefined}>
            {row.project_description ?? row.typeof_work ?? "Project description unavailable"}
          </strong>
          <span>{caseLocation(row)}</span>
          <span><code>{row.contract_id}</code> <span className="flood-year-chip">FY{row.fiscal_year}</span></span>
        </div>
      ),
    },
    {
      id: "reason", header: "Review reason",
      cell: ({ row: { original: row } }) => <span className={signalBadgeClass(row.signal)}>{row.signal}</span>,
    },
    {
      id: "metrics", header: "Screening metrics",
      cell: ({ row: { original: row } }) => (
        <div className="flood-row-metrics">
          <span className="flood-metric-item">
            <Clock size={13} aria-hidden="true" />
            <span>
              {row.schedule_check.status !== "eligible" || row.max_variance_days == null
                ? "Schedule unavailable"
                : `${row.max_variance_days > 0 ? "+" : ""}${formatInt(row.max_variance_days)}d vs original target`}
            </span>
          </span>
          <span className="flood-metric-item" title={row.price_check.reason ?? undefined}>
            <Receipt size={13} aria-hidden="true" />
            <span>
              {row.award_to_abc == null
                ? "Award / ABC unavailable"
                : `${formatPct(row.award_to_abc * 100)} of ABC${row.price_check.status === "eligible" ? "" : " · peer cutoff unavailable"}`}
            </span>
          </span>
        </div>
      ),
    },
    { id: "amount", header: "Recorded amount", cell: ({ row }) => formatPhp(row.original.contract_cost) },
    { id: "office", header: "Implementing office", cell: ({ row }) => row.original.implementing_office ?? "Unavailable" },
    { id: "actions", header: "Actions", cell: ({ row }) => <QueueActions row={row.original} threshold={threshold} /> },
  ], [threshold]);

  const table = useLegacyTable({ data: rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: (row) => row.contract_id });
  return (
    <div className="flood-table-scroll" role="region" aria-label="Infrastructure review case queue" tabIndex={0}>
      <table className="flood-queue-table" aria-label="Infrastructure review case queue">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th scope="col" key={header.id} className={`flood-column-${header.column.id}`}>
                  {flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className={`flood-column-${cell.column.id}`}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function FloodContracts() {
  const { search } = useLocationState();
  const params = new URLSearchParams(search);
  const viewMode = params.get("view") === "active" ? "active" : "pilot";
  params.delete("contract");
  params.delete("view");
  const query = params.toString();
  const threshold = params.get("threshold_days") ?? "90";
  const submittedSearch = params.get("q") ?? "";
  const [searchText, setSearchText] = useState(submittedSearch);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const returnSelection = useRef<string | null>(null);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: queryKeys.floodList(query),
    queryFn: ({ signal }) => fetchJson<FloodResponse>(`/api/flood-contracts?${query}`, signal),
    enabled: viewMode === "pilot",
  }, queryClient);

  const [activeRegion, setActiveRegion] = useState(() => viewMode === "active" ? params.get("region") ?? "" : "");
  const [activeStatus, setActiveStatus] = useState(() => viewMode === "active" ? params.get("status") ?? "" : "");
  const [activeYear, setActiveYear] = useState(() => viewMode === "active" ? params.get("year") ?? "" : "");
  const [activeQuery, setActiveQuery] = useState(() => viewMode === "active" ? submittedSearch : "");
  const [activePage, setActivePage] = useState(() => viewMode === "active" ? Math.max(1, Number(params.get("page")) || 1) : 1);
  const activeParams = new URLSearchParams();
  if (activeRegion) activeParams.set("region", activeRegion);
  if (activeStatus) activeParams.set("status", activeStatus);
  if (activeYear) activeParams.set("year", activeYear);
  if (activeQuery.trim()) activeParams.set("q", activeQuery.trim());
  activeParams.set("page", String(activePage));
  const activePortfolio = useQuery({
    queryKey: ["flood-active-portfolio", activeParams.toString()],
    queryFn: ({ signal }) =>
      fetchJson<ActivePortfolioResponse>(`/api/flood-contracts/active-portfolio?${activeParams}`, signal),
    enabled: viewMode === "active",
  }, queryClient);

  useEffect(() => {
    rememberFloodDocket(search);
    setSearchText(submittedSearch);
  }, [search, submittedSearch]);

  useEffect(() => {
    returnSelection.current = consumeFloodSelection();
  }, []);

  useEffect(() => {
    if (!data || !returnSelection.current) return;
    const link = document.getElementById(`flood-review-${returnSelection.current}`);
    returnSelection.current = null;
    link?.scrollIntoView({ block: "nearest", inline: "nearest" });
    link?.focus({ preventScroll: true });
  }, [data]);

  function update(key: string, value: string) {
    const next = new URLSearchParams(query);
    if (key !== "page") next.delete("page");
    if (key === "region") next.delete("office");
    if (key === "region" || key === "office" || key === "year") next.delete("typeof_work");
    if (value) next.set(key, value);
    else next.delete(key);
    navigate(infrastructureHref(Object.fromEntries(next)));
  }

  function applyPilot() {
    if (!data) return;
    navigate(infrastructureHref({ office: data.pilot_highlight.office, threshold_days: threshold }));
  }

  const appliedFilters = queueFilters.filter(({ key }) => params.has(key)).length;
  const exportParams = new URLSearchParams(query);
  exportParams.delete("page");

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const metrics = [
    { label: "Flagged contracts", value: formatInt(data?.summary.flagged_any) },
    { label: "Recorded flagged value", value: formatCompactPhp(data?.summary.total_flagged_cost) },
    { label: "Schedule variance", value: formatInt(data?.summary.schedule_flagged), rule: `>${threshold} days` },
    { label: "Price outliers", value: formatInt(data?.summary.price_flagged), rule: "≥ Tukey fence" },
  ];

  return (
    <section className="flood-queue">
      <PageHeader
        title="DPWH Flood Control Review"
        authority={<AuthorityTag>National DPWH</AuthorityTag>}
        period={viewMode === "pilot" ? "FY2021–FY2024 Pilot" : "All Years · Active & Terminated"}
        actions={<>
          <Button asChild variant="outline" size="sm"><a href="/infrastructure">Public Infrastructure catalog</a></Button>
          <div className="flood-view-switch" role="group" aria-label="Infrastructure scope">
            <button
              type="button"
              aria-pressed={viewMode === "pilot"}
              onClick={() => navigate("/flood-contracts")}
            >
              Pilot Queue
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "active"}
              onClick={() => navigate("/flood-contracts?view=active")}
            >
              Active &amp; Terminated
            </button>
          </div>
          <Button asChild variant="outline" size="sm" className="h-auto min-h-8 max-w-full whitespace-normal py-1 text-start">
            <a href="/national-budget">Trace national budgets (NEP → GAA → SARO) →</a>
          </Button>
          {viewMode === "pilot" && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setMethodologyOpen(true)}>
                <Info aria-hidden="true" /> Methodology &amp; caveats
              </Button>
              <EvidenceDrawer
                open={methodologyOpen}
                onOpenChange={setMethodologyOpen}
                title="Methodology and caveats"
                subtitle="How DPWH flood-control contracts are screened for documentary verification."
                footer={<Button size="sm" onClick={() => setMethodologyOpen(false)}>Close</Button>}
              >
                <div className="flood-methodology-body">
                  <p><strong>Schedule variance.</strong> Measures recorded completion against the original target for completed contracts. Consult approved extensions, suspensions, and resume orders.</p>
                  <p><strong>Price screening.</strong> Compares Award / ABC with the upper Tukey fence (Q3 + 1.5 × IQR) for eligible contracts in the same work type across FY2021–FY2024.</p>
                  <p><strong>Scope &amp; payment boundary.</strong> Totals describe the selected region, office, fiscal year, and work type. Schedule and price counts can overlap. Recorded amounts are contract values; Payment data unavailable.</p>
                  {data && (
                    <p className="muted">
                      BetterGov flood-control extract edited {data.portfolio_audit.flood_snapshot_date} · DPWH contract snapshot {data.portfolio_audit.dpwh_snapshot_date}.
                    </p>
                  )}
                  <p className="muted">Use screening results to prioritize documentary verification. Current site conditions and any findings of fault require primary records.</p>
                </div>
              </EvidenceDrawer>
              <Button asChild variant="outline" size="sm"><a download href={`/api/flood-contracts.csv?${exportParams}`}><ArrowDownToLine aria-hidden="true" /> Export CSV</a></Button>
            </>
          )}
        </>}
      />

      {viewMode === "active" ? (
        <div className="flood-active-workspace">
          {activePortfolio.isPending && <LoadingState label="Querying full DPWH flood portfolio via DuckDB…" />}
          {activePortfolio.error && (
            <ErrorState message={activePortfolio.error.message} onRetry={() => void activePortfolio.refetch()} />
          )}
          {activePortfolio.data && (() => {
            const ap = activePortfolio.data;
            const activePages = Math.max(1, Math.ceil(ap.total / ap.page_size));
            return (
              <>
                <dl className="flood-queue-metrics" aria-label="Active and terminated DPWH totals">
                  <div>
                    <dt>Active &amp; terminated pipeline<small>Non-completed statuses</small></dt>
                    <dd>{formatInt(ap.summary.active_pipeline_contracts)}</dd>
                  </div>
                  <div>
                    <dt>Pipeline budget<small>DPWH reported budget</small></dt>
                    <dd>{formatCompactPhp(ap.summary.active_pipeline_budget_php)}</dd>
                  </div>
                  <div>
                    <dt>On-Going<small>Active implementation</small></dt>
                    <dd>{formatInt(ap.summary.status_counts["On-Going"] ?? 0)}</dd>
                  </div>
                  <div>
                    <dt>Terminated / Not Started<small>{formatInt(ap.summary.status_counts["Terminated"] ?? 0)} terminated · {formatInt(ap.summary.status_counts["Not Yet Started"] ?? 0)} not started</small></dt>
                    <dd>{formatInt((ap.summary.status_counts["Terminated"] ?? 0) + (ap.summary.status_counts["Not Yet Started"] ?? 0))}</dd>
                  </div>
                </dl>

                <div className="flood-queue-toolbar">
                  <input
                    type="search"
                    aria-label="Search active DPWH contracts"
                    placeholder="Search ID, description, DEO, contractor…"
                    value={activeQuery}
                    onChange={(e) => {
                      setActiveQuery(e.target.value);
                      setActivePage(1);
                    }}
                  />
                  <select
                    aria-label="Filter active pipeline status"
                    value={activeStatus}
                    onChange={(e) => {
                      setActiveStatus(e.target.value);
                      setActivePage(1);
                    }}
                  >
                    <option value="">Active &amp; Terminated (default)</option>
                    <option value="all">All statuses (incl. Completed)</option>
                    <option value="On-Going">On-Going</option>
                    <option value="Terminated">Terminated</option>
                    <option value="Not Yet Started">Not Yet Started</option>
                    <option value="For Procurement">For Procurement</option>
                    <option value="Completed">Completed</option>
                  </select>
                  <select
                    aria-label="Filter active pipeline region"
                    value={activeRegion}
                    onChange={(e) => {
                      setActiveRegion(e.target.value);
                      setActivePage(1);
                    }}
                  >
                    <option value="">All regions</option>
                    {ap.options.regions.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <select
                    aria-label="Filter active pipeline fiscal year"
                    value={activeYear}
                    onChange={(e) => {
                      setActiveYear(e.target.value);
                      setActivePage(1);
                    }}
                  >
                    <option value="">All years</option>
                    {ap.options.years.map((y) => <option key={y} value={String(y)}>FY{y}</option>)}
                  </select>
                </div>

                <div className="flood-queue-caption">
                  <span>{formatCountLabel(ap.total, "matching contract")} · Full DPWH extract ({formatInt(ap.summary.total_all_contracts)} total)</span>
                  <UnavailableTag>Payment data unavailable</UnavailableTag>
                </div>

                {ap.rows.length ? (
                  <div className="flood-table-scroll" role="region" aria-label="Active and terminated DPWH flood contracts" tabIndex={0}>
                    <table className="flood-queue-table flood-active-table" aria-label="Active and terminated DPWH flood contracts">
                      <thead>
                        <tr>
                          <th scope="col" className="flood-column-project">Project</th>
                          <th scope="col" className="flood-column-status">Status</th>
                          <th scope="col" className="flood-column-progress">Progress</th>
                          <th scope="col" className="flood-column-amount">Budget</th>
                          <th scope="col" className="flood-column-office">Implementing office</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ap.rows.map((row) => (
                          <tr key={row.contract_id}>
                            <td className="flood-column-project">
                              <div className="flood-project">
                                <strong>{row.description ?? "Description unavailable"}</strong>
                                <span>{[row.province_norm, row.region].filter(Boolean).join(", ")}</span>
                                <span><code>{row.contract_id}</code> <span className="flood-year-chip">FY{row.fiscal_year}</span></span>
                                <a
                                  className="flood-project-imagery-link"
                                  aria-label={`View project imagery for ${row.contract_id}`}
                                  href={infrastructureHref({
                                    ...Object.fromEntries(activeParams),
                                    view: "active",
                                    contract: row.contract_id,
                                  })}
                                >View project imagery <ArrowRight size={13} aria-hidden="true" /></a>
                              </div>
                            </td>
                            <td className="flood-column-status"><span className={row.status === "Terminated" ? "badge badge-danger" : "badge badge-neutral"}>{row.status}</span></td>
                            <td className="flood-column-progress">{row.progress_pct != null ? formatPct(row.progress_pct, 1) : "—"}</td>
                            <td className="flood-column-amount">{formatPhp(row.budget_php)}</td>
                            <td className="flood-column-office">{row.deo_name ?? "Unavailable"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <EmptyState message="No DPWH flood contracts match these filters." />}

                {activePages > 1 && (
                  <nav className="flood-queue-pagination" aria-label="Active pipeline pages">
                    <Button variant="outline" size="sm" disabled={ap.page <= 1} onClick={() => setActivePage(ap.page - 1)}>Previous</Button>
                    <span>Page {ap.page} of {activePages}</span>
                    <Button variant="outline" size="sm" disabled={ap.page >= activePages} onClick={() => setActivePage(ap.page + 1)}>Next</Button>
                  </nav>
                )}
              </>
            );
          })()}
        </div>
      ) : (
        <>

      <dl className="flood-queue-metrics" aria-label="Screening totals">
        {metrics.map(({ label, value, rule }) => (
          <div key={label}><dt>{label}{rule && <small>{rule}</small>}</dt><dd>{isPending ? "—" : value}</dd></div>
        ))}
      </dl>

      <div className="flood-queue-toolbar">
        <form role="search" className="flood-search" onSubmit={(event) => {
          event.preventDefault();
          update("q", searchText.trim());
        }}>
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search contracts" maxLength={120} placeholder="Search project, location, contractor, or ID…" value={searchText} onChange={(event) => {
            setSearchText(event.target.value);
            if (!event.target.value && submittedSearch) update("q", "");
          }} />
          <button type="submit" className="flood-search-submit" aria-label="Apply contract search"><ArrowRight size={16} aria-hidden="true" /></button>
        </form>
        <div className="flood-threshold" role="group" aria-label="Schedule variance threshold">
          {Array.from(new Set(["30", "60", "90", threshold])).map((days) => (
            <Tooltip key={days} content={`Flag completed contracts that finished more than ${days} days after their original target date.`}>
              <button type="button" aria-pressed={threshold === days} onClick={() => update("threshold_days", days)}>{days}d</button>
            </Tooltip>
          ))}
        </div>
        <select aria-label="Review reason" value={params.get("reason") ?? "flagged"} onChange={(event) => update("reason", event.target.value)}>
          {Object.entries(reasons).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
        <Popover.Root>
          <Popover.Trigger asChild><Button variant="outline" size="sm">Filters{appliedFilters > 0 && ` (${appliedFilters})`} <ChevronDown aria-hidden="true" /></Button></Popover.Trigger>
          <Popover.Portal>
            <Popover.Content className="flood-popover flood-filter-popover" aria-label="Contract filters" align="end" sideOffset={8}>
              <div className="flood-filter-head">
                <h2>Filter contracts</h2>
                {appliedFilters > 0 && <span>{appliedFilters} active</span>}
              </div>
              {queueFilters.map(({ key, label, option }) => {
                const value = params.get(key) ?? "";
                const choices = Array.from(new Set([...(data?.options[option] ?? []).map(String), ...(value ? [value] : [])]));
                return (
                  <label className="flood-filter-field" key={key}>
                    <span>{label}</span>
                    <select value={value} onChange={(event) => update(key, event.target.value)}>
                      <option value="">All</option>
                      {choices.map((choice) => <option key={choice} value={choice}>{key === "year" ? `FY${choice}` : choice}</option>)}
                    </select>
                  </label>
                );
              })}
              <label className="flood-filter-field">
                <span>Custom schedule cutoff · &gt;{threshold} days</span>
                <input
                  type="range"
                  min={15}
                  max={365}
                  step={5}
                  value={Math.min(365, Math.max(15, Number(threshold) || 90))}
                  aria-label="Custom schedule variance cutoff in days"
                  aria-valuetext={`${threshold} days`}
                  onChange={(event) => update("threshold_days", event.target.value)}
                />
              </label>
              <div className="flood-filter-actions">
                <Popover.Close asChild><Button variant="secondary" size="sm" disabled={!data} onClick={applyPilot}>Capiz 2nd DEO pilot</Button></Popover.Close>
                <Popover.Close asChild><Button variant="outline" size="sm" onClick={() => {
                  setSearchText("");
                  navigate("/flood-contracts");
                }}>Reset</Button></Popover.Close>
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        <select aria-label="Sort contracts" value={params.get("sort") ?? "variance_days"} onChange={(event) => update("sort", event.target.value)}>
          {Object.entries(sorts).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </div>

      <div className="flood-queue-caption">
        <span>{data ? formatCountLabel(data.total, "matching contract") : "Case queue"}</span>
        <UnavailableTag>Payment data unavailable</UnavailableTag>
      </div>

      {isPending && <LoadingState label="Loading infrastructure review cases…" />}
      {error && <ErrorState message={error.message} onRetry={() => void refetch()} />}
      {data && (data.rows.length
        ? <ContractQueue rows={data.rows} threshold={threshold} />
        : <EmptyState message="No contracts match these filters" />)}
      {data && pageCount > 1 && (
        <nav className="flood-queue-pagination" aria-label="Case queue pages">
          <Button variant="outline" size="sm" disabled={data.page === 1} onClick={() => update("page", String(data.page - 1))}>Previous</Button>
          <span>Page {data.page} of {pageCount}</span>
          <Button variant="outline" size="sm" disabled={data.page >= pageCount} onClick={() => update("page", String(data.page + 1))}>Next</Button>
        </nav>
      )}
        </>
      )}
    </section>
  );
}
