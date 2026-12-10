import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ExternalLink } from "lucide-react";
import { Button } from "../components/ui/button";
import type { InvestmentProgram } from "../lib/annualInvestmentPrograms";
import { fetchJson } from "../lib/api";
import "./budget-destinations.css";

export type Amount = { label: string; centavos: number };
type Breakdown = { total_centavos: number | null; categories: Amount[]; difference_centavos: number | null };
type Filing = {
  year: number;
  sre: { source: string; preliminary: boolean; nta_centavos: number | null; spending: Breakdown } | null;
  sef_income: { source: string; rpt_centavos: number | null } | null;
  sef_expenditures: { source: string; spending: Breakdown } | null;
  ambiguous_filing: boolean;
};
type FilingsResponse = { source_url: string; filings: Filing[]; available_sources: { sre: boolean; sef: boolean } };
type Program = { key: string; agency_code: string | null; office: string | null; title: string; program_code: string | null; centavos: number };
type AgencyResponse = {
  source_url: string;
  total_centavos: number;
  expense_classes: Amount[];
  programs: Program[];
  program_total: number;
  page: number;
  page_size: number;
  detail?: Program & { objects: Amount[]; regions: Amount[] };
};

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const month = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const dbmRelease = "https://www.dbm.gov.ph/index.php/management-2/3805-dbm-carries-out-pbbm-directive-releases-p1-19-trillion-nta-to-lgus-under-people-centric-2026-gaa";
const classPalette = ["var(--accent)", "var(--ok-bar)", "var(--warn-bar)", "var(--info-bar)"];

export function amount(value: number | null | undefined) {
  return value == null ? "No reported amount" : currency.format(value / 100);
}

export function MoneyList({ rows, name }: { rows: Amount[]; name: string }) {
  if (!rows.length) return <p className="muted">No itemized amounts in this record.</p>;
  return (
    <dl className="destination-amounts" aria-label={name}>
      {rows.map((row) => (
        <div key={row.label}><dt>{row.label}</dt><dd>{amount(row.centavos)}</dd></div>
      ))}
    </dl>
  );
}

function ReportedBreakdown({ data, label }: { data: Breakdown; label: string }) {
  const rows = data.difference_centavos !== null && data.difference_centavos > 0
    ? [...data.categories, { label: "Remainder in reported total", centavos: data.difference_centavos }]
    : data.categories;
  return (
    <>
      <p className="destination-total">{amount(data.total_centavos)}</p>
      <MoneyList rows={rows} name={label} />
      {data.difference_centavos !== null && data.difference_centavos < 0 && (
        <p className="muted">The reported line items exceed the stated total by {amount(-data.difference_centavos)}.</p>
      )}
    </>
  );
}

export function useLguFilings(rowId: string) {
  return useQuery({
    queryKey: ["lgu-budget-filings", rowId],
    queryFn: ({ signal }) => fetchJson<FilingsResponse>(`/api/budget-flow/lgu/${encodeURIComponent(rowId)}/filings`, signal),
  });
}

export function LguBudgetDestinations({ rowId, fiscalYear, plannedProjects, fixedYear = false }: {
  rowId: string;
  fiscalYear: number;
  plannedProjects?: InvestmentProgram[];
  fixedYear?: boolean;
}) {
  const [chosenYear, setChosenYear] = useState<number | null>(null);
  const response = useLguFilings(rowId);
  const filings = response.data?.filings ?? [];
  const years = [...new Set([...filings.map((entry) => entry.year), ...(plannedProjects ?? []).map((entry) => entry.year)])]
    .sort((first, second) => second - first);
  const requestedYear = chosenYear ?? fiscalYear;
  const year = fixedYear || years.includes(requestedYear) ? requestedYear : years[0] ?? fiscalYear;
  const filing = filings.find((entry) => entry.year === year);
  const projects = plannedProjects?.filter((entry) => entry.year === year);
  const missingFiling = fixedYear || years.length
    ? `No matching FY${year} BLGF filing for this LGU.`
    : "No matching FY2024 or FY2025 filing for this LGU.";

  return (
    <section className="surface replay-panel budget-destinations" aria-label="LGU receipts and spending">
      <div className="destination-heading">
        <div>
          <h2>LGU receipts and spending</h2>
          <p className="muted">Reported annual amounts from the LGU’s BLGF filings.</p>
        </div>
        {!fixedYear && !response.isPending && years.length > 0 && (
          <label className="replay-field">
            {plannedProjects === undefined ? "Filing year" : "Records year"}
            <select value={year} onChange={(event) => setChosenYear(Number(event.currentTarget.value))}>
              {years.map((entry) => <option key={entry} value={entry}>FY{entry}</option>)}
            </select>
          </label>
        )}
      </div>
      {response.isPending ? <p role="status">Loading LGU filings…</p> : response.isError ? (
        <p role="alert">Could not load LGU filings. <button type="button" onClick={() => void response.refetch()}>Retry</button></p>
      ) : (
        <>
          {plannedProjects === undefined && (
            <p className="destination-note">
              The FY2026 receipt check needs a dated LGU receipt and a matching DBM release record.
              Annual reported NTA income is available separately. <a href={dbmRelease}>DBM nationwide FY2026 release notice</a>
            </p>
          )}
          {chosenYear === null && year !== fiscalYear && (
            <p className="muted">Showing FY{year}, the latest year with available records for this LGU.</p>
          )}
          {!filing ? (
            <p>{response.data.available_sources.sre || response.data.available_sources.sef
              ? missingFiling
              : "The BLGF filing datasets are unavailable."}</p>
          ) : (
            <>
              <div className="destination-grid">
                <div>
                  <h3>Reported NTA income · FY{filing.year}</h3>
                  <p className="destination-total">{amount(filing.sre?.nta_centavos)}</p>
                  {filing.sre && <p className="muted"><a href={response.data.source_url}>BLGF SRE</a> · {filing.sre.source}{filing.sre.preliminary ? " · Preliminary" : ""}</p>}
                </div>
                <div>
                  <h3>Special Education Fund · FY{filing.year}</h3>
                  <p className="destination-total">{amount(filing.sef_expenditures?.spending.total_centavos)}</p>
                  <p className="muted">Reported spending · RPT collections {amount(filing.sef_income?.rpt_centavos)}</p>
                  {filing.sef_expenditures && <p className="muted"><a href={response.data.source_url}>BLGF SEF</a> · {filing.sef_expenditures.source} · Expenditures</p>}
                </div>
              </div>
              {filing.ambiguous_filing && <p className="muted">Multiple matching filings were found. Figures for those records are withheld.</p>}
              <div className="destination-grid">
                {filing.sre && (
                  <div>
                    <h3>Reported operating expenses by function</h3>
                    <p className="muted">Reported spending across the LGU’s funding sources.</p>
                    <ReportedBreakdown data={filing.sre.spending} label="LGU current operating spending" />
                  </div>
                )}
                {filing.sef_expenditures && (
                  <div>
                    <h3>Education fund spending by use</h3>
                    <p className="muted">The SEF filing has its own reporting scope. Adding it to the SRE total can double-count spending.</p>
                    <ReportedBreakdown data={filing.sef_expenditures.spending} label="Special Education Fund spending" />
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
      {projects && !response.isPending && (
        <div className="destination-projects">
          <h3>Planned projects · FY{year}</h3>
          {projects.length === 0 ? <p className="muted">No itemized Annual Investment Program records on file for this LGU and year.</p> : (
            <>
              <p className="muted">Selected Annual Investment Program entries and their planned amounts.</p>
              {projects.map((project) => (
                <div key={project.source}>
                  <MoneyList name={project.document} rows={project.activities.map((activity) => ({
                    label: `${activity.name} · ${month.format(new Date(activity.starts))}–${month.format(new Date(activity.ends))} planned`,
                    centavos: Math.round(activity.plannedPhp * 100),
                  }))} />
                  <p><a href={project.source}>{project.document}</a></p>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function AgencyBudgetDestinations({
  department,
  fiscalYear,
  separateFunds,
  defaultScope,
  selectedProgramKey,
  selectedProgramVersion,
}: {
  department: string;
  fiscalYear: number;
  separateFunds: boolean;
  defaultScope?: "all" | "new";
  selectedProgramKey?: string;
  selectedProgramVersion?: number;
}) {
  const initialScope = separateFunds ? (defaultScope ?? "new") : "all";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [program, setProgram] = useState(selectedProgramKey ?? "");
  const [scope, setScope] = useState<"all" | "new" | "automatic">(initialScope);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setScope(separateFunds ? (defaultScope ?? "new") : "all");
    setPage(1);
    setQuery("");
    setProgram("");
  }, [department, fiscalYear, separateFunds, defaultScope]);

  useEffect(() => {
    if (!selectedProgramKey) return;
    setScope("all");
    setQuery("");
    setPage(1);
    setProgram(selectedProgramKey);
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedProgramKey, selectedProgramVersion]);

  const api = `/api/budget-flow/agency/${encodeURIComponent(department)}`;
  const fiscal_year = String(fiscalYear);
  const list = useQuery({
    queryKey: ["agency-appropriations", department, fiscalYear, scope, query, page],
    queryFn: ({ signal }) => fetchJson<AgencyResponse>(`${api}?${new URLSearchParams({ fiscal_year, scope, q: query, page: String(page) })}`, signal),
  });
  const details = useQuery({
    queryKey: ["agency-appropriation-program", department, fiscalYear, scope, program],
    queryFn: ({ signal }) => fetchJson<AgencyResponse>(`${api}?${new URLSearchParams({ fiscal_year, scope, program })}`, signal),
    enabled: !!program,
  });
  const data = list.data;
  const detail = details.data?.detail;
  const scopeLabels = {
    all: "All recorded GAA lines",
    new: "New GAA appropriations",
    automatic: "Automatic appropriations",
  };
  const totalForShare = data?.total_centavos ?? 0;

  return (
    <section id="agency-destinations-panel" ref={sectionRef} className="surface replay-panel budget-destinations" aria-label="Where the agency budget goes">
      <div className="destination-heading">
        <div>
          <h2>Where the agency budget goes</h2>
          <p className="muted">FY{fiscalYear} appropriations by expense class and program.</p>
        </div>
        {data && (
          <a href={data.source_url} target="_blank" rel="noreferrer">
            FY{fiscalYear} GAA <ExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>

      {data && (
        <div className="destination-scope-bar">
          <div>
            <h3>FY{fiscalYear} budget · {scopeLabels[scope]}</h3>
            <p className="destination-total">{amount(data.expense_classes.length ? data.total_centavos : null)}</p>
          </div>
          <div className="destination-controls">
            {separateFunds && (
              <label className="replay-field">
                Appropriation source
                <select value={scope} onChange={(event) => {
                  const next = event.currentTarget.value;
                  setScope(next === "automatic" || next === "new" ? next : "all");
                  setPage(1);
                  setProgram("");
                }}>
                  <option value="all">{scopeLabels.all}</option>
                  <option value="new">{scopeLabels.new}</option>
                  <option value="automatic">{scopeLabels.automatic}</option>
                </select>
              </label>
            )}
            <label className="replay-field">
              Search programs or projects
              <input type="search" value={query} maxLength={160} onChange={(event) => {
                setQuery(event.currentTarget.value);
                setPage(1);
                setProgram("");
              }} />
            </label>
          </div>
        </div>
      )}

      {list.isError && (
        <p role="alert">{list.error.message} <button type="button" onClick={() => void list.refetch()}>Retry</button></p>
      )}
      {list.isPending && <p role="status">Loading GAA appropriations…</p>}

      {data && (
        <>
          <div className="destination-expense-panel">
            <h3>Expense classes</h3>
            {data.expense_classes.length === 0 ? (
              <p className="muted">No itemized amounts in this record.</p>
            ) : (
              <>
                <div className="destination-stacked-bar" aria-hidden="true">
                  {data.expense_classes.map((row, idx) => {
                    const width = totalForShare > 0 ? Math.max(2, (100 * row.centavos) / totalForShare) : 0;
                    return (
                      <span
                        key={row.label}
                        style={{
                          width: `${width}%`,
                          backgroundColor: classPalette[idx % classPalette.length],
                        }}
                      />
                    );
                  })}
                </div>
                <dl className="destination-expense-cards" aria-label="Agency appropriations by expense class">
                  {data.expense_classes.map((row, idx) => {
                    const pct = totalForShare > 0 ? ((100 * row.centavos) / totalForShare).toFixed(1) : "0.0";
                    return (
                      <div key={row.label}>
                        <dt>
                          <span className="destination-swatch" style={{ backgroundColor: classPalette[idx % classPalette.length] }} aria-hidden="true" />
                          {row.label}
                        </dt>
                        <dd>
                          <strong>{amount(row.centavos)}</strong>
                          <span>{pct}%</span>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </>
            )}
          </div>

          <div className="destination-programs-panel">
            <div className="destination-programs-head">
              <h3>Programs and projects</h3>
              <span className="muted">{data.program_total.toLocaleString("en-PH")} matching lines</span>
            </div>
            {data.programs.length === 0 ? <p>No appropriation lines match this search.</p> : (
              <ul className="destination-programs">
                {data.programs.map((row) => {
                  const pct = totalForShare > 0 ? ((100 * row.centavos) / totalForShare).toFixed(1) : "0.0";
                  return (
                    <li key={row.key}>
                      <button type="button" aria-expanded={program === row.key}
                        onClick={() => setProgram(program === row.key ? "" : row.key)}>
                        <span className="destination-program-info">
                          <strong>{row.title}</strong>
                          <small>{row.office}{row.program_code ? ` · ${row.program_code}` : ""} · {pct}% of scope</small>
                        </span>
                        <span className="destination-program-amount">
                          <span>{amount(row.centavos)}</span>
                          <ArrowDownRight size={15} aria-hidden="true" />
                        </span>
                      </button>
                      {program === row.key && (
                        <div className="destination-program-detail">
                          {details.isPending && <p role="status">Loading expenditure objects and regions…</p>}
                          {details.isError && <p role="alert">{details.error.message}</p>}
                          {detail && (
                            <div className="destination-grid">
                              <div>
                                <h4>Expenditure objects</h4>
                                <MoneyList rows={detail.objects} name="Program expenditure objects" />
                              </div>
                              <div>
                                <h4>Regions as recorded in the GAA</h4>
                                <MoneyList rows={detail.regions} name="Program appropriations by region" />
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {data.program_total > data.page_size && (
              <nav className="replay-actions" aria-label="Appropriation pages">
                <Button type="button" variant="outline" disabled={data.page === 1} onClick={() => {
                  setProgram("");
                  setPage(data.page - 1);
                }}>Previous</Button>
                <span>Page {data.page} of {Math.ceil(data.program_total / data.page_size)}</span>
                <Button type="button" variant="outline" disabled={data.page * data.page_size >= data.program_total} onClick={() => {
                  setProgram("");
                  setPage(data.page + 1);
                }}>Next</Button>
              </nav>
            )}
          </div>

          <p className="destination-note">
            These figures track enacted GAA appropriations. Reported actual spending (BESF Table B.9) and dated DBM releases are shown in the timeline above.
          </p>
        </>
      )}
    </section>
  );
}
