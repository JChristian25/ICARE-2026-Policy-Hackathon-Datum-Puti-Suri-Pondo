import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { ArrowDownToLine } from "lucide-react";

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
  if (error)
    return (
      <div className="panel" role="alert">
        <p>{error}</p>
        <button className="btn" onClick={retry}>
          Try again
        </button>
      </div>
    );
  return (
    <div className="loading-shell" role="status">
      <div className="skeleton skeleton-row" />
      <p className="muted">Loading records…</p>
    </div>
  );
}

function DataTable({
  rows,
  columns,
  label,
}: {
  rows: Row[];
  columns: string[];
  label: string;
}) {
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th scope="col" key={column}>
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
                const year = column === "FY" || column === "fiscal_year";
                return (
                  <td
                    key={column}
                    style={
                      numeric
                        ? {
                            textAlign: "right",
                            fontVariantNumeric: "tabular-nums",
                          }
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

  function changeDataset(next: Dataset) {
    setDataset(next);
    setYear("");
    setRegion("");
    setSearch("");
    setPage(1);
  }

  return (
    <section aria-labelledby="source-title">
      <div className="title-row">
        <div>
          <h1 id="source-title">Source filings</h1>
          <p className="muted">
            Read-only BLGF workbooks indexed by LGU identity, fiscal year, and
            source sheet.
          </p>
        </div>
        <a className="btn primary" download href={`/api/source.csv?${query}`}>
          <ArrowDownToLine size={15} aria-hidden="true" /> Export {dataset}{" "}
          filings
        </a>
      </div>
      <div className="panel">
        <div className="source-filters">
          <label className="field">
            Dataset
            <select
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
              value={search}
              placeholder="LGU name"
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
        <p className="muted">
          <span className="badge badge-neutral">BLGF Parquet</span>{" "}
          {datasets[dataset].file}
        </p>
        {dataset === "ARI" && (
          <p className="muted">
            Amounts use the data dictionary’s nominal pesos. Source unit labels
            are preserved. IRA became NTA in FY2022. FY2025 figures are
            preliminary.
          </p>
        )}
        {!data ? (
          <LoadStatus error={error} retry={retry} />
        ) : (
          <>
            <p aria-live="polite">
              <strong>{count.format(data.total)}</strong> matching filings ·{" "}
              {data.columns.length} source columns
            </p>
            {data.rows.length ? (
              <>
                <DataTable
                  rows={data.rows}
                  columns={columns}
                  label={`${dataset} source filings`}
                />
                <nav className="pager" aria-label="Filing pages">
                  <button
                    className="btn"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    Page {count.format(page)} of {count.format(pages)}
                  </span>
                  <button
                    className="btn"
                    disabled={page >= pages}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </button>
                </nav>
              </>
            ) : (
              <p>No filings match these filters.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function Coverage() {
  const { data, error, retry } = useReport<CoverageReport>("/api/coverage");
  return (
    <section aria-labelledby="coverage-title">
      <h1 id="coverage-title">Panel coverage</h1>
      <p className="muted">
        Completeness and identity-matching summary across both BLGF datasets and
        all adjacent-year screens.
      </p>
      {!data ? (
        <LoadStatus error={error} retry={retry} />
      ) : (
        <>
          <div className="coverage-stats">
            {Object.keys(datasets).map((dataset) => {
              const total = data.annual
                .filter((row) => row.Dataset === dataset)
                .reduce((sum, row) => sum + Number(row["Source rows"]), 0);
              return (
                <div className="coverage-stat" key={dataset}>
                  <span>{datasets[dataset as Dataset].name} ({dataset})</span>
                  <strong>{count.format(total)} filings</strong>
                </div>
              );
            })}
            <div className="coverage-stat">
              <span>Adjacent-year screens</span>
              <strong>{data.periods.length} review periods</strong>
            </div>
          </div>

          <section className="panel">
            <h2>Adjacent-year screening</h2>
            <p className="muted">
              Each period matches LGU name, type, province and region across two
              years. Cases with missing income remain in the screen.
            </p>
            {data.periods.length > 0 && (
              <div style={{ marginBlock: "14px 18px" }}>
                <BarChart
                  height={230}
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
                      data: data.periods.map((p) => Number(p["Meets rule"])),
                      label: "Meets rule",
                      color: "#194ea8",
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
            )}
            <DataTable
              rows={data.periods}
              columns={Object.keys(data.periods[0] ?? {})}
              label="Adjacent-year screening"
            />
            <div className="toolbar">
              <a className="btn" href="/api/coverage.csv" download>
                <ArrowDownToLine size={15} aria-hidden="true" /> Export period
                coverage
              </a>
              <a className="btn" href="/api/all-periods.csv" download>
                <ArrowDownToLine size={15} aria-hidden="true" /> Export screening
                across all periods
              </a>
            </div>
          </section>

          <section className="panel">
            <h2>Annual source inventory</h2>
            <p className="muted">
              Source row counts include filings with incomplete LGU identities.
            </p>
            <DataTable
              rows={data.annual}
              columns={Object.keys(data.annual[0] ?? {})}
              label="Annual source inventory"
            />
          </section>
        </>
      )}
    </section>
  );
}
