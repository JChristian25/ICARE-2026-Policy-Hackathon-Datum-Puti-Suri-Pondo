import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";
import { ArrowDownToLine } from "lucide-react";
import { PageHeader } from "./components/ui/PageHeader";
import { AuthorityTag } from "./components/ui/StatusBadge";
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
type CoveragePeriod = {
  Period: string;
  "Observed keys": number;
  Assessable: number;
  "Meets rule": number;
  "Unable to assess": number;
  "Assessable with income comparison": number;
  exclusion_reasons: {
    only_earlier: number;
    only_latest: number;
    failed_fiscal_checks: number;
    duplicate_keys: number;
    overlap_note: string | null;
  };
};
type CoverageReport = { annual: Row[]; periods: CoveragePeriod[] };

const datasets = {
  LDRRMF: { name: "Local disaster fund", file: "lgu_ldrrmf_2018_2025.parquet" },
  ARI: { name: "Annual regular income", file: "lgu_ari_2009_2025.parquet" },
};
type Dataset = keyof typeof datasets;
const count = new Intl.NumberFormat("en-PH");
const amount = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const sourceRatio = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 20,
});
const provenanceHeaders: Record<string, string> = {
  "LGU NAME": "LGU",
  PROVINCE: "Province",
  REGION: "Region",
  fiscal_year: "FY",
  "LGU TYPE": "Type",
  source_file: "Workbook",
  source_sheet: "Sheet",
  source_units: "Units",
};
const sourceSearchLabel = "Search LGU, province, workbook, or sheet…";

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
                {dense ? provenanceHeaders[column] ?? column : column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map((column) => {
                // The FY2021 LDRRMF sheet labels its LGU type as LGU CODE.
                const value = dense && column === "LGU TYPE"
                  ? row[column] ?? row["LGU CODE"]
                  : row[column];
                const numeric = typeof value === "number";
                const year = isYearColumn(column);
                const monoCol =
                  column === "source_file" || column === "source_sheet";
                const formatter = !dense
                  ? count
                  : column.includes("DEPENDENCY")
                    ? sourceRatio
                    : amount;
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
                      ? formatter.format(value)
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
  if (search.trim()) query.set("q", search.trim());
  const url = `/api/source?${query}&page=${page}`;
  const { data, previous, previousUrl, error, retry } =
    useReport<SourcePage>(url);
  const options =
    previousUrl &&
    new URLSearchParams(previousUrl.split("?")[1]).get("dataset") === dataset
      ? previous
      : undefined;
  const identity = Object.keys(provenanceHeaders);
  const columns = data
    ? [
        ...identity.filter((column) => data.columns.includes(column)),
        ...data.columns.filter(
          (column) => column !== "col_0" && !identity.includes(column),
        ),
      ]
    : [];
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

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
        authority={
          <AuthorityTag>BLGF LIFT &amp; eSRE · Read-only source filings</AuthorityTag>
        }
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
          {sourceSearchLabel}
          <input
            type="search"
            value={search}
            placeholder={sourceSearchLabel}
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
        <div className="data-table-card">
          <div className="data-table-head">
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
              <h2>{datasets[dataset].name}</h2>
              <span className="badge badge-neutral">BLGF Parquet</span>
              <span className="mono muted" style={{ fontSize: 12 }}>
                {datasets[dataset].file}
              </span>
            </div>
            <span className="data-table-meta" aria-live="polite">
              <strong>{count.format(data.total)}</strong> matching filings ·{" "}
              Dataset span {yearSpan}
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

  const periodCounts = data?.periods.map(({ exclusion_reasons, ...period }) => ({
    ...period,
    "Outside rule": period.Assessable - period["Meets rule"],
  })) ?? [];
  const exclusions = data?.periods.map(({ Period, exclusion_reasons: reasons }) => ({
    Period,
    "Earlier year only": reasons.only_earlier,
    "Latest year only": reasons.only_latest,
    "Failed fiscal checks": reasons.failed_fiscal_checks,
    "Duplicate keys": reasons.duplicate_keys,
    "Overlap note": reasons.overlap_note,
  })) ?? [];

  return (
    <section aria-labelledby="coverage-title">
      <PageHeader
        title="Panel coverage"
        titleId="coverage-title"
        authority={
          <AuthorityTag>Local LDRRMF &amp; ARI · Panel data quality</AuthorityTag>
        }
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

      <section className="surface" aria-labelledby="coverage-definitions" style={{ marginBottom: 20 }}>
        <div className="surface-head">
          <h2 id="coverage-definitions">How LGUs are counted</h2>
        </div>
        <ul>
          <li>
            <strong>Observed</strong> includes distinct, complete LGU identity keys filed in either year.
          </li>
          <li>
            <strong>Assessable</strong> requires one filing per year for the same key and passing fiscal checks in both years.
          </li>
          <li>
            <strong>Meets rule</strong> means reported 70% LDRRMF program utilization was below 50% in both years.
          </li>
          <li>
            <strong>Outside rule</strong> means utilization was 50% or higher in at least one year among assessable LGUs.
          </li>
          <li>
            <strong>Unable to assess</strong> covers one-year-only keys, duplicate filings, and failed fiscal checks.
          </li>
        </ul>
        <p style={{ marginBottom: 0 }}>
          <strong>Unable-to-assess records are excluded from the assessable denominator and never count as passing the review rule.</strong>
        </p>
      </section>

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
                      margin={{ right: 44 }}
                      xAxis={[
                        {
                          scaleType: "band",
                          data: data.periods.map((p) => p.Period),
                        },
                      ]}
                      yAxis={[{ label: "LGUs" }]}
                      series={[
                        {
                          data: data.periods.map((p) => p.Assessable),
                          label: "Assessable",
                          color: "#1d4ed8",
                        },
                        {
                          data: data.periods.map((p) => p["Meets rule"]),
                          label: "Meets rule",
                          color: "#b45309",
                        },
                        {
                          data: data.periods.map((p) => p["Unable to assess"]),
                          label: "Unable to assess",
                          color: "#64748b",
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
                      margin={{ right: 44 }}
                      xAxis={[
                        {
                          scaleType: "point",
                          data: data.periods.map((p) => p.Period),
                        },
                      ]}
                      yAxis={[{ min: 0, max: 100, label: "Share (%)" }]}
                      series={[
                        {
                          data: data.periods.map((p) =>
                            p.Assessable
                              ? (100 * p["Meets rule"]) / p.Assessable
                              : null,
                          ),
                          label: "Meets rule (%)",
                          color: "#b45309",
                          valueFormatter: (v) =>
                            v == null ? "N/A" : `${v.toFixed(1)}%`,
                        },
                        {
                          data: data.periods.map((p) =>
                            p.Assessable
                              ? (100 * p["Assessable with income comparison"]) / p.Assessable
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
              rows={periodCounts}
              columns={[
                "Period",
                "Observed keys",
                "Assessable",
                "Meets rule",
                "Outside rule",
                "Unable to assess",
                "Assessable with income comparison",
              ]}
              label="Adjacent-year screening"
            />
          </section>

          <section className="surface" style={{ marginBottom: 20 }}>
            <div className="surface-head">
              <div>
                <h2>Period exclusion reasons</h2>
                <p>
                  Each excluded key is counted once. Overlap notes identify
                  additional issues on keys filed in only one year.
                </p>
              </div>
            </div>
            <DataTable
              rows={exclusions}
              columns={Object.keys(exclusions[0] ?? {})}
              label="Period exclusion reasons"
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
                  yAxis={[{ min: 0, label: "Source rows" }]}
                  margin={{ right: 34 }}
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
