import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
import { ArrowDownToLine } from "lucide-react";
import { PageHeader } from "./components/ui/PageHeader";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "./components/ui/StatePanel";

type Row = Record<string, string | number | null>;
type SourcePage = {
  columns: string[];
  rows: Row[];
  total: number;
  page_size: number;
  years: number[];
  regions: string[];
};
type CoverageReport = { annual: Row[]; periods: Row[] };

const datasets = {
  LDRRMF: { name: "Local disaster fund", file: "lgu_ldrrmf_2018_2025.parquet" },
  ARI: { name: "Annual regular income", file: "lgu_ari_2009_2025.parquet" },
};
type Dataset = keyof typeof datasets;
const count = new Intl.NumberFormat("en-PH");
const sourceNumber = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 20,
});

function useReport<T>(url: string) {
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<{ url: string; value: T }>();
  const [failure, setFailure] = useState<{ url: string; message: string }>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await fetch(url, { signal: controller.signal });
        if (!result.ok)
          throw new Error(`The server returned ${result.status}.`);
        const value = (await result.json()) as T;
        if (!controller.signal.aborted) setResponse({ url, value });
      } catch (error) {
        if (!controller.signal.aborted) {
          setFailure({
            url,
            message:
              error instanceof Error ? error.message : "The request failed.",
          });
        }
      }
    }
    setFailure(undefined);
    void load();
    return () => controller.abort();
  }, [url, revision]);
  return {
    data: response?.url === url ? response.value : undefined,
    previous: response?.value,
    previousUrl: response?.url,
    error: failure?.url === url ? failure.message : undefined,
    retry: () => setRevision((r) => r + 1),
  };
}

function LoadStatus({ error, retry }: { error?: string; retry: () => void }) {
  if (error) return <ErrorState message={error} onRetry={retry} />;
  return <LoadingState label="Loading records…" />;
}

function isYearColumn(column: string): boolean {
  return column === "FY" || column === "fiscal_year";
}

function isNumericColumn(rows: Row[], column: string): boolean {
  if (isYearColumn(column)) return false;
  return rows.some((row) => typeof row[column] === "number");
}

function DataTable({
  rows,
  columns,
  label,
  dense = false,
}: {
  rows: Row[];
  columns: string[];
  label: string;
  dense?: boolean;
}) {
  const numericCols = new Set(
    columns.filter((col) => isNumericColumn(rows, col)),
  );
  return (
    <div
      className={dense ? "table-scroll" : "table-scroll is-bordered"}
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table aria-label={label} className={dense ? "table-dense" : undefined}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                scope="col"
                key={column}
                className={numericCols.has(column) ? "numeric" : undefined}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map((column) => {
                const value = row[column];
                const numeric = typeof value === "number";
                const year = isYearColumn(column);
                const monoCol =
                  column === "source_file" || column === "source_sheet";
                return (
                  <td
                    key={column}
                    className={
                      numericCols.has(column)
                        ? "numeric"
                        : monoCol
                          ? "mono"
                          : undefined
                    }
                  >
                    {numeric && !year
                      ? sourceNumber.format(value)
                      : (value ?? <span aria-label="Missing">—</span>)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Sources() {
  const [dataset, setDataset] = useState<Dataset>("LDRRMF");
  const [year, setYear] = useState("");
  const [region, setRegion] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ dataset });
  if (year) query.set("year", year);
  if (region) query.set("region", region);
  if (search.trim()) query.set("search", search.trim());
  const url = `/api/source?${query}&page=${page}`;
  const { data, previous, previousUrl, error, retry } =
    useReport<SourcePage>(url);
  const options =
    previousUrl &&
    new URLSearchParams(previousUrl.split("?")[1]).get("dataset") === dataset
      ? previous
      : undefined;
  const identity = [
    "LGU NAME",
    "PROVINCE",
    "REGION",
    "fiscal_year",
    "source_file",
    "source_sheet",
  ];
  const columns = data
    ? [
        ...identity.filter((c) => data.columns.includes(c)),
        ...data.columns.filter((c) => !identity.includes(c)),
      ]
    : [];
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  const pageDistribution = (() => {
    if (!data?.rows.length) return [];
    const byRegion = new Map<string, number>();
    for (const row of data.rows) {
      const key = String(row.REGION ?? "Unknown");
      byRegion.set(key, (byRegion.get(key) ?? 0) + 1);
    }
    const useYear = byRegion.size <= 1;
    const counts = new Map<string, number>();
    for (const row of data.rows) {
      const key = useYear
        ? `FY ${row.fiscal_year ?? "N/A"}`
        : String(row.REGION ?? "Unknown");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  })();

  const yearSpan =
    options?.years && options.years.length > 0
      ? `FY${Math.min(...options.years)}–FY${Math.max(...options.years)}`
      : "—";

  function changeDataset(next: Dataset) {
    setDataset(next);
    setYear("");
    setRegion("");
    setSearch("");
    setPage(1);
  }

  return (
    <section aria-labelledby="source-title">
      <PageHeader
        title="Source filings"
        titleId="source-title"
        subtitle="Read-only BLGF workbooks indexed by LGU identity, fiscal year, and source sheet."
        actions={
          <a
            className="btn btn-primary"
            download
            href={`/api/source.csv?${query}`}
          >
            <ArrowDownToLine size={15} aria-hidden="true" /> Export {dataset}{" "}
            filings
          </a>
        }
      />

      <div className="filter-bar" aria-label="Source filing filters">
        <label className="field">
          Dataset
          <select
            aria-label="Dataset"
            value={dataset}
            onChange={(e) => changeDataset(e.target.value as Dataset)}
          >
            {Object.entries(datasets).map(([key, item]) => (
              <option key={key} value={key}>
                {item.name} ({key})
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Fiscal year
          <select
            aria-label="Fiscal year"
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All years</option>
            {options?.years.map((fy) => (
              <option key={fy} value={fy}>
                {fy}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Region
          <select
            aria-label="Region"
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All regions</option>
            {options?.regions.map((area) => (
              <option key={area}>{area}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Find LGU
          <input
            type="search"
            aria-label="Find LGU"
            value={search}
            placeholder="LGU name"
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      <details className="details-disclosure">
        <summary>Dataset notes &amp; caveats ({dataset})</summary>
        <div className="details-disclosure-body">
          {dataset === "ARI" ? (
            <p style={{ margin: 0 }}>
              Amounts use the data dictionary’s nominal pesos (source unit
              labels are preserved). FY2017 contains 1,649 rows (~68 fewer LGUs;
              treat aggregates as lower bounds). IRA became NTA in FY2022
              (Mandanas–Garcia structural break). FY2025 filings are
              preliminary. Source: ICARE 2026 Policy Hackathon Open Data
              Repository (UP-NCPAG GRIT Labs) / BLGF eSRE &amp; LIFT.
            </p>
          ) : (
            <p style={{ margin: 0 }}>
              FY2025 filings are preliminary and subject to BLGF audit, and
              reflect RA 12000 Negros Island Region reclassifications. Source:
              ICARE 2026 Policy Hackathon Open Data Repository (UP-NCPAG GRIT
              Labs) / BLGF LIFT.
            </p>
          )}
        </div>
      </details>

      {!data ? (
        <LoadStatus error={error} retry={retry} />
      ) : data.rows.length === 0 ? (
        <EmptyState message="No filings match these filters." />
      ) : (
        <>
          <div className="visual-card-grid" aria-label="Source filing summary">
            <section className="visual-card">
              <div className="visual-card-head">
                <h2>Dataset summary</h2>
                <span className="badge badge-neutral">BLGF Parquet</span>
              </div>
              <div className="visual-stat-strip">
                <div className="visual-stat-tile">
                  <span>Matching filings</span>
                  <strong>{count.format(data.total)}</strong>
                </div>
                <div className="visual-stat-tile">
                  <span>Year span</span>
                  <strong>{yearSpan}</strong>
                </div>
                <div className="visual-stat-tile">
                  <span>Source columns</span>
                  <strong>{data.columns.length}</strong>
                </div>
              </div>
              <span className="mono muted" style={{ fontSize: 12 }}>
                {datasets[dataset].file}
              </span>
            </section>

            <section className="visual-card">
              <div className="visual-card-head">
                <h2>Current page distribution</h2>
                <span className="visual-card-meta">
                  {data.rows.length} rows on page {page}
                </span>
              </div>
              {pageDistribution.length > 0 ? (
                <div className="chart-frame">
                  <BarChart
                    height={138}
                    layout="horizontal"
                    hideLegend
                    borderRadius={4}
                    grid={{ vertical: true }}
                    margin={{ left: 4, right: 16, top: 6, bottom: 20 }}
                    skipAnimation
                    yAxis={[
                      {
                        scaleType: "band",
                        data: pageDistribution.map(([label]) => label),
                        width: 112,
                      },
                    ]}
                    xAxis={[{ min: 0 }]}
                    series={[
                      {
                        data: pageDistribution.map(([, n]) => n),
                        label: "Rows",
                        color: "#1d4ed8",
                      },
                    ]}
                  />
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
                  No rows to chart.
                </p>
              )}
            </section>
          </div>

          <div className="data-table-card">
            <div className="data-table-head">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h2>{datasets[dataset].name}</h2>
                <span className="badge badge-neutral">BLGF Parquet</span>
                <span className="mono muted" style={{ fontSize: 12 }}>
                  {datasets[dataset].file}
                </span>
              </div>
              <span className="data-table-meta" aria-live="polite">
                <strong>{count.format(data.total)}</strong> matching filings ·{" "}
                {data.columns.length} source columns
              </span>
            </div>

            <DataTable
              rows={data.rows}
              columns={columns}
              label={`${dataset} source filings`}
              dense
            />

            <nav className="table-footer" aria-label="Filing pages">
              <span>
                Page {count.format(page)} of {count.format(pages)}
              </span>
              <div className="pager">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={page >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            </nav>
          </div>
        </>
      )}
    </section>
  );
}

export function Coverage() {
  const { data, error, retry } = useReport<CoverageReport>("/api/coverage");
  const [inventoryFilter, setInventoryFilter] = useState<"ALL" | Dataset>(
    "ALL",
  );

  const filteredAnnual = data
    ? inventoryFilter === "ALL"
      ? data.annual
      : data.annual.filter((row) => row.Dataset === inventoryFilter)
    : [];

  const annualYears = Array.from(
    new Set(filteredAnnual.map((row) => Number(row.FY))),
  ).sort((a, b) => a - b);

  const annualLookup = (dataset: Dataset, fy: number): number | null => {
    const match = filteredAnnual.find(
      (r) => r.Dataset === dataset && Number(r.FY) === fy,
    );
    return match ? Number(match["Source rows"]) : null;
  };

  const annualSeries =
    inventoryFilter === "ALL"
      ? [
          {
            data: annualYears.map((fy) => annualLookup("LDRRMF", fy)),
            label: "LDRRMF filings",
            color: "#1d4ed8",
          },
          {
            data: annualYears.map((fy) => annualLookup("ARI", fy)),
            label: "ARI filings",
            color: "#0f766e",
          },
        ]
      : [
          {
            data: annualYears.map((fy) => annualLookup(inventoryFilter, fy)),
            label: `${inventoryFilter} filings`,
            color: inventoryFilter === "ARI" ? "#0f766e" : "#1d4ed8",
          },
        ];

  return (
    <section aria-labelledby="coverage-title">
      <PageHeader
        title="Panel coverage"
        titleId="coverage-title"
        subtitle="Completeness and identity-matching summary across both BLGF datasets and all adjacent-year screens."
        actions={
          <>
            <a className="btn" href="/api/coverage.csv" download>
              <ArrowDownToLine size={15} aria-hidden="true" /> Export period
              coverage
            </a>
            <a className="btn" href="/api/all-periods.csv" download>
              <ArrowDownToLine size={15} aria-hidden="true" /> Export screening
              across all periods
            </a>
          </>
        }
      />

      {!data ? (
        <LoadStatus error={error} retry={retry} />
      ) : (
        <>
          <section className="summary-band" aria-label="Panel totals">
            {Object.keys(datasets).map((dataset) => {
              const total = data.annual
                .filter((row) => row.Dataset === dataset)
                .reduce((sum, row) => sum + Number(row["Source rows"]), 0);
              return (
                <div className="summary-cell" key={dataset}>
                  <span className="summary-label">
                    {datasets[dataset as Dataset].name} ({dataset})
                  </span>
                  <strong className="summary-value">
                    {count.format(total)} filings
                  </strong>
                  <span className="summary-sub mono">
                    {datasets[dataset as Dataset].file}
                  </span>
                </div>
              );
            })}
            <div className="summary-cell">
              <span className="summary-label">Adjacent-year screens</span>
              <strong className="summary-value">
                {data.periods.length} review periods
              </strong>
              <span className="summary-sub">
                Exact LGU name, type, province &amp; region keys
              </span>
            </div>
          </section>

          <section className="surface" style={{ marginBottom: 20 }}>
            <div className="surface-head">
              <div>
                <h2>Adjacent-year screening</h2>
                <p>
                  LGU counts and screening share across adjacent-year review
                  periods.
                </p>
              </div>
            </div>
            {data.periods.length > 0 && (
              <div className="visual-card-grid" style={{ marginBottom: 16 }}>
                <div className="visual-card">
                  <div className="visual-card-head">
                    <h3>Counts by period</h3>
                  </div>
                  <div className="chart-frame">
                    <BarChart
                      height={235}
                      borderRadius={4}
                      grid={{ horizontal: true }}
                      skipAnimation
                      xAxis={[
                        {
                          scaleType: "band",
                          data: data.periods.map((p) => String(p.Period)),
                        },
                      ]}
                      yAxis={[{ label: "LGUs" }]}
                      series={[
                        {
                          data: data.periods.map((p) => Number(p.Assessable)),
                          label: "Assessable",
                          color: "#94a3b8",
                        },
                        {
                          data: data.periods.map((p) =>
                            Number(p["Meets rule"]),
                          ),
                          label: "Meets rule",
                          color: "#1d4ed8",
                        },
                        {
                          data: data.periods.map((p) =>
                            Number(p["Unable to assess"]),
                          ),
                          label: "Unable to assess",
                          color: "#d97706",
                        },
                      ]}
                    />
                  </div>
                </div>
                <div className="visual-card">
                  <div className="visual-card-head">
                    <h3>Flagged share &amp; income match</h3>
                  </div>
                  <div className="chart-frame">
                    <LineChart
                      height={235}
                      grid={{ horizontal: true }}
                      skipAnimation
                      xAxis={[
                        {
                          scaleType: "point",
                          data: data.periods.map((p) => String(p.Period)),
                        },
                      ]}
                      yAxis={[{ min: 0, max: 100, label: "Share (%)" }]}
                      series={[
                        {
                          data: data.periods.map((p) =>
                            Number(p.Assessable)
                              ? Number(
                                  (
                                    (100 * Number(p["Meets rule"])) /
                                    Number(p.Assessable)
                                  ).toFixed(1),
                                )
                              : null,
                          ),
                          label: "Flagged rate (%)",
                          color: "#1d4ed8",
                          valueFormatter: (v) =>
                            v == null ? "N/A" : `${v.toFixed(1)}%`,
                        },
                        {
                          data: data.periods.map((p) =>
                            Number(p.Assessable)
                              ? Number(
                                  (
                                    (100 *
                                      Number(
                                        p["Assessable with income comparison"],
                                      )) /
                                    Number(p.Assessable)
                                  ).toFixed(1),
                                )
                              : null,
                          ),
                          label: "Income-matched (%)",
                          color: "#0f766e",
                          valueFormatter: (v) =>
                            v == null ? "N/A" : `${v.toFixed(1)}%`,
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>
            )}
            <DataTable
              rows={data.periods}
              columns={Object.keys(data.periods[0] ?? {})}
              label="Adjacent-year screening"
            />
          </section>

          <section className="surface">
            <div className="surface-head">
              <div>
                <h2>Annual source inventory</h2>
                <p>
                  Annual source filing volume across BLGF LDRRMF and ARI
                  workbooks.
                </p>
              </div>
              <div
                className="segmented-tabs"
                role="group"
                aria-label="Inventory filter"
              >
                {(["ALL", "LDRRMF", "ARI"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="segmented-tab"
                    aria-pressed={inventoryFilter === key}
                    onClick={() => setInventoryFilter(key)}
                  >
                    {key === "ALL" ? "All datasets" : key}
                  </button>
                ))}
              </div>
            </div>
            {annualYears.length > 0 && (
              <div className="chart-frame" style={{ marginBottom: 14 }}>
                <LineChart
                  height={220}
                  grid={{ horizontal: true }}
                  skipAnimation
                  xAxis={[
                    {
                      scaleType: "point",
                      data: annualYears.map((fy) => `FY${fy}`),
                    },
                  ]}
                  yAxis={[{ label: "Source rows" }]}
                  series={annualSeries}
                />
              </div>
            )}
            <details className="details-disclosure" style={{ marginBottom: 0 }}>
              <summary>
                Inspect annual source inventory table ({filteredAnnual.length}{" "}
                rows) &amp; dataset notes
              </summary>
              <div className="details-disclosure-body">
                <p style={{ margin: "0 0 10px" }}>
                  Source row counts include filings with incomplete LGU
                  identities. Note: FY2017 ARI has 1,649 rows (~68 fewer LGUs);
                  FY2022 marks the IRA-to-NTA Mandanas–Garcia transition; FY2025
                  is preliminary and reflects RA 12000 Negros Island Region
                  shifts in LDRRMF. Source: ICARE 2026 Policy Hackathon Open
                  Data Repository (UP-NCPAG GRIT Labs).
                </p>
                <DataTable
                  rows={filteredAnnual}
                  columns={Object.keys(data.annual[0] ?? {})}
                  label="Annual source inventory"
                />
              </div>
            </details>
          </section>
        </>
      )}
    </section>
  );
}
