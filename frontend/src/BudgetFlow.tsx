import { useEffect, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { PieChart } from "@mui/x-charts/PieChart";
import { ArrowUpRight } from "lucide-react";
import BudgetMap, {
  amountColors,
  pesos,
  statusColors,
  type FiscalRecord,
  type MapData,
  type MapRow,
  type Metric,
} from "./BudgetMap";
import { PageHeader } from "./components/ui/PageHeader";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { ComplianceBadge } from "./components/ui/StatusBadge";
import { navigate, useLocationState } from "./lib/router";
import "./budget-flow.css";

const endpoint = "/api/budget-flow";
const kinds = [
  "Province",
  "City",
  "Municipality",
  "Barangay",
  "All LGU types",
];
const metrics: [Metric, string][] = [
  ["allotment", "Allotment"],
  ["release", "Release"],
  ["receipt", "Confirmed receipt"],
  ["status", "Compliance status"],
];
const compactPesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 1,
});

type Row = MapRow & {
  id: string;
  kind: string;
  region: string;
  province: string;
  geographic_province: string;
  locality: string;
  psgc: string | null;
  mapped: boolean;
  sheet: string;
  source_row: number;
};
type List = {
  rows: Row[];
  options: { regions: string[]; provinces: string[]; localities: string[] };
  total: number;
  page: number;
  page_size: number;
  allotment: number;
  statuses: Record<string, number>;
  unmapped: number;
  source: string;
  memo: string;
  boundaries: string;
};
type Detail = Row & {
  source: string;
  finding: {
    rule: string;
    reason: string;
    office: string;
    due: string;
    reference: string;
  } | null;
  transfers: (FiscalRecord & {
    sender_name: string;
    recipient_name: string;
  })[];
};

async function read<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      typeof body.detail === "string"
        ? body.detail
        : `Request failed (${response.status}).`,
    );
  }
  return response.json() as Promise<T>;
}

function useData<T>(url: string, key = url, attempt = 0) {
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: string;
  }>();
  const compositeKey = `${key}#${attempt}`;
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    read<T>(url, { signal: controller.signal })
      .then((data) => setResult({ key: compositeKey, data }))
      .catch((error: Error) => {
        if (!controller.signal.aborted) {
          setResult({ key: compositeKey, error: error.message });
        }
      });
    return () => controller.abort();
  }, [url, compositeKey]);
  return result?.key === compositeKey ? result : undefined;
}

function Filter({
  label,
  value,
  options,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="field">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {value && !options.includes(value) && <option>{value}</option>}
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

function MoneyRecord({ record }: { record: FiscalRecord | null }) {
  return record ? (
    <>
      <strong>{pesos.format(record.centavos / 100)}</strong>
      <br />
      <span className="muted">
        {record.date} · {record.reference}
      </span>
    </>
  ) : (
    <span className="muted">No record</span>
  );
}

function LGUDetail({
  detail,
  drill,
}: {
  detail: Detail;
  drill: (row: Row, targetKind?: string) => void;
}) {
  const findingClass =
    detail.status === "Confirmed non-compliance"
      ? "bf-finding-callout is-noncompliant"
      : detail.status === "Compliant"
        ? "bf-finding-callout is-compliant"
        : "bf-finding-callout";
  const amounts = [
    { label: "Allotment", value: detail.allotment },
    { label: "Released", value: detail.release ? detail.release.centavos / 100 : null },
    { label: "Received", value: detail.receipt ? detail.receipt.centavos / 100 : null },
  ];

  return (
    <section
      className="surface bf-detail"
      id="budget-detail"
      aria-label="Selected LGU"
    >
      <div className="bf-detail-head">
        <div>
          <p className="bf-detail-eyebrow">
            {detail.kind} · {detail.region}
          </p>
          <h2>{detail.name}</h2>
          <p className="bf-detail-sub">
            {[
              detail.province,
              detail.kind === "Barangay" && detail.locality,
              detail.psgc && `PSGC ${detail.psgc}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="bf-detail-actions">
          <ComplianceBadge status={detail.status} />
          {detail.kind === "Province" ? (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => drill(detail, "Municipality")}
              >
                View municipalities
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => drill(detail, "City")}
              >
                View cities
              </button>
            </>
          ) : detail.kind !== "Barangay" ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => drill(detail)}
            >
              View barangays
            </button>
          ) : null}
        </div>
      </div>

      {detail.kind === "Province" && detail.name === "Metro Manila" && (
        <p className="muted" style={{ fontSize: 13 }}>
          Statutory note (RA 7924 / DBM LBM No. 92-B): Represents the
          Metropolitan Manila Development Authority (MMDA) share reported on
          DBM&apos;s Provinces sheet; Metro Manila is not a provincial LGU.
        </p>
      )}
      {detail.kind === "Barangay" && detail.allotment === 0 && (
        <p className="muted" style={{ fontSize: 13 }}>
          Statutory note: Reports ₱0 in DBM&apos;s FY2027 workbook (73 barangay
          rows report ₱0, reflecting merged, split, or superseded barangays
          such as RA 11993 / local plebiscites).
        </p>
      )}

      <div className={findingClass}>
        <h3>{detail.status}</h3>
        {detail.finding ? (
          <p>
            <strong>{detail.finding.rule}</strong> · {detail.finding.reason}
            <br />
            <span className="muted">
              {detail.finding.office} · Due {detail.finding.due} ·{" "}
              {detail.finding.reference}
            </span>
          </p>
        ) : (
          <p className="muted">
            A compliance finding requires a documented rule, responsible office,
            deadline, and supporting record.
          </p>
        )}
      </div>

      <div className="bf-detail-chart">
        <div className="visual-card-head">
          <h3>Allotment vs release &amp; receipt</h3>
          <span className="visual-card-meta">Recorded amounts in PHP</span>
        </div>
        <div className="chart-frame">
          <BarChart
            height={128}
            layout="horizontal"
            hideLegend
            borderRadius={4}
            grid={{ vertical: true }}
            margin={{ left: 4, right: 18, top: 6, bottom: 20 }}
            skipAnimation
            yAxis={[
              {
                scaleType: "band",
                data: amounts.map(({ label, value }) => {
                  if (value === null) return `${label} · No record`;
                  if (value === 0) return `${label} · ₱0`;
                  return label;
                }),
                width: 144,
              },
            ]}
            xAxis={[
              {
                min: 0,
                valueFormatter: (v: number | null) =>
                  v == null ? "" : compactPesos.format(v),
              },
            ]}
            series={[
              {
                data: amounts.map(({ value }) => value),
                color: "#1d4ed8",
                valueFormatter: (v) => (v == null ? "No record" : pesos.format(v)),
              },
            ]}
          />
        </div>
      </div>

      <dl className="bf-detail-grid">
        <div>
          <dt>FY2026 NTA allotment</dt>
          <dd>
            <strong>{pesos.format(detail.allotment)}</strong>
            <br />
            <a href={detail.source}>
              DBM workbook, {detail.sheet} row {detail.source_row}
            </a>
          </dd>
        </div>
        <div>
          <dt>Documented release</dt>
          <dd>
            <MoneyRecord record={detail.release} />
          </dd>
        </div>
        <div>
          <dt>Confirmed receipt</dt>
          <dd>
            <MoneyRecord record={detail.receipt} />
          </dd>
        </div>
        <div>
          <dt>Reconciliation</dt>
          <dd>
            <strong>{detail.reconciliation}</strong>
            {detail.release && (
              <>
                <br />
                <span className="muted">
                  Allotment less release{" "}
                  {pesos.format(
                    (detail.allotment * 100 - detail.release.centavos) / 100,
                  )}
                </span>
              </>
            )}
            {detail.release && detail.receipt && (
              <>
                <br />
                <span className="muted">
                  Release less receipt{" "}
                  {pesos.format(
                    (detail.release.centavos - detail.receipt.centavos) / 100,
                  )}
                </span>
              </>
            )}
          </dd>
        </div>
      </dl>

      {detail.transfers.length > 0 && (
        <div className="bf-transfers">
          <h3>Documented inter-LGU transfers</h3>
          <ul>
            {detail.transfers.map((transfer, index) => (
              <li key={index}>
                {transfer.sender_name} → {transfer.recipient_name} ·{" "}
                <MoneyRecord record={transfer} />
              </li>
            ))}
          </ul>
        </div>
      )}

    </section>
  );
}

export default function BudgetFlow() {
  const { search } = useLocationState();
  const url = new URLSearchParams(search);
  const get = (key: string) => url.get(key) || "";
  const filters = new URLSearchParams();
  for (const field of [
    "year",
    "kind",
    "region",
    "province",
    "locality",
    "status",
    "search",
  ]) {
    if (get(field)) filters.set(field, get(field));
  }
  const mapQuery = filters.toString();
  if (get("page")) filters.set("page", get("page"));

  const [attempt, setAttempt] = useState(0);
  const list = useData<List>(
    `${endpoint}?${filters}`,
    `${endpoint}?${filters}`,
    attempt,
  );
  const map = useData<MapData>(
    `${endpoint}/map?${mapQuery}`,
    `${endpoint}/map?${mapQuery}`,
    attempt,
  );

  const selected = get("lgu");
  const detail = useData<Detail>(
    selected ? `${endpoint}/lgu/${encodeURIComponent(selected)}` : "",
    selected,
    attempt,
  );
  const selectedMetric = get("metric");
  const metric: Metric =
    metrics.find(([key]) => key === selectedMetric)?.[0] || "allotment";
  const data = list?.data;
  const mapData = map?.data;
  const emptyOptions = { regions: [], provinces: [], localities: [] };
  const options = data?.options || emptyOptions;
  const selectedDetail = detail?.data;
  const kind = get("kind") || "Province";

  function change(
    values: Record<string, string>,
    reset = true,
    replace = false,
  ) {
    url.delete("followup");
    if (reset) {
      url.delete("page");
      url.delete("lgu");
    }
    for (const [key, value] of Object.entries(values)) {
      if (value) url.set(key, value);
      else url.delete(key);
    }
    navigate(`/budget-flow${url.size ? `?${url}` : ""}`, replace);
  }

  function drill(row: Row, targetKind?: string) {
    const nextKind =
      targetKind || (row.kind === "Province" ? "Municipality" : "Barangay");
    change({
      kind: nextKind,
      region: row.region,
      province:
        row.kind === "Province" && row.name === "Metro Manila"
          ? ""
          : row.geographic_province,
      locality: row.locality && !row.geographic_province
        ? `${row.locality} (${row.province})`
        : row.locality,
      search: "",
    });
  }

  const legend =
    metric === "status"
      ? Object.entries(statusColors).map(([label, color]) => [color, label])
      : amountColors;

  const nonCompliantCount = data?.statuses["Confirmed non-compliance"] || 0;
  const insufficientCount = data?.statuses["Insufficient evidence"] || 0;

  const statusEntries = data
    ? Object.entries(data.statuses).filter(([, v]) => v > 0)
    : [];
  const topAllotmentRows = data
    ? [...data.rows].sort((a, b) => b.allotment - a.allotment).slice(0, 6)
    : [];
  const rowNameCounts = new Map<string, number>();
  for (const r of topAllotmentRows) {
    rowNameCounts.set(r.name, (rowNameCounts.get(r.name) ?? 0) + 1);
  }
  const topRowLabels = topAllotmentRows.map((r) =>
    (rowNameCounts.get(r.name) ?? 0) > 1
      ? `${r.name} (${r.geographic_province || r.province || r.locality || r.region})`
      : r.name,
  );

  return (
    <div className="budget-flow">
      <PageHeader
        title="Budget Flow"
        subtitle="FY2026 National Tax Allotment · Direct LGU releases by geography"
        actions={
          data ? (
            <a className="btn" href={data.memo}>
              DBM final allotment memorandum{" "}
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ) : undefined
        }
      />

      <div className="filter-bar" aria-label="Budget Flow filters">
        <Filter
          label="LGU type"
          value={kind}
          options={kinds}
          onChange={(nextKind) => change({ kind: nextKind, locality: "" })}
        />
        <Filter
          label="Region"
          value={get("region")}
          options={options.regions}
          onChange={(region) => change({ region, province: "", locality: "" })}
          placeholder="All regions"
        />
        <Filter
          label="Province"
          value={get("province")}
          options={options.provinces}
          onChange={(province) => change({ province, locality: "" })}
          placeholder="All provinces and independent cities"
        />
        {kind === "Barangay" && (
          <Filter
            label="City or municipality"
            value={get("locality")}
            options={options.localities}
            onChange={(locality) => change({ locality })}
            placeholder="All cities and municipalities"
          />
        )}
        <Filter
          label="Compliance"
          value={get("status")}
          options={Object.keys(statusColors)}
          onChange={(status) => change({ status })}
          placeholder="All statuses"
        />
        <label className="field">
          Search LGU
          <input
            type="search"
            value={get("search")}
            onChange={(event) =>
              change({ search: event.target.value }, true, true)
            }
            placeholder="Name or PSGC"
          />
        </label>
      </div>

      {selectedDetail && (
        <div className="bf-view-bar">
          <a href="#budget-detail" className="btn btn-sm">
            Open {selectedDetail.name} details
          </a>
        </div>
      )}

      {list?.error && (
        <div style={{ marginBottom: 16 }}>
          <ErrorState
            message={`Budget Flow data could not be loaded (${list.error}). Check that the local server is running the latest backend build.`}
            onRetry={() => setAttempt((a) => a + 1)}
          />
        </div>
      )}

      {data && (
        <>
          <section className="summary-band" aria-label="Budget Flow summary">
            <div className="summary-cell">
              <span className="summary-label">Allotment in selection</span>
              <strong className="summary-value">
                {pesos.format(data.allotment)}
              </strong>
              <span className="summary-sub">
                FY2026 direct National Tax Allotment
              </span>
            </div>
            <div className="summary-cell">
              <span className="summary-label">LGU records</span>
              <strong className="summary-value">
                {data.total.toLocaleString()}
              </strong>
              <span className="summary-sub">{kind} scope</span>
            </div>
            <button
              type="button"
              className="summary-cell"
              onClick={() =>
                change({
                  status:
                    get("status") === "Confirmed non-compliance"
                      ? ""
                      : "Confirmed non-compliance",
                })
              }
            >
              <div className="summary-cell-top">
                <span className="summary-label">Confirmed non-compliance</span>
                <ArrowUpRight
                  size={14}
                  className="summary-arrow"
                  aria-hidden="true"
                />
              </div>
              <strong
                className={
                  nonCompliantCount > 0
                    ? "summary-value summary-value-danger"
                    : "summary-value"
                }
              >
                {nonCompliantCount.toLocaleString()}
              </strong>
              <span className="summary-sub">
                {get("status") === "Confirmed non-compliance"
                  ? "Filtered · click to clear"
                  : "Click to isolate non-compliant LGUs"}
              </span>
            </button>
            <div className="summary-cell">
              <span className="summary-label">Insufficient evidence</span>
              <strong className="summary-value">
                {insufficientCount.toLocaleString()}
              </strong>
              <span className="summary-sub">Awaiting release/receipt proof</span>
            </div>
          </section>

          {(statusEntries.length > 0 || topAllotmentRows.length > 0) && (
            <div
              className="visual-card-grid bf-visual-grid"
              aria-label="Budget Flow visual summary"
            >
              <section className="visual-card">
                <div className="visual-card-head">
                  <h2>Compliance breakdown</h2>
                  <span className="visual-card-meta">
                    Click slice to filter status
                  </span>
                </div>
                {statusEntries.length > 0 ? (
                  <div className="visual-donut-layout">
                    <div className="chart-frame" style={{ flex: "0 0 auto" }}>
                      <PieChart
                        width={116}
                        height={116}
                        hideLegend
                        skipAnimation
                        margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
                        series={[
                          {
                            data: statusEntries.map(([label, value]) => ({
                              id: label,
                              label,
                              value,
                              color: statusColors[label] || "#94a3b8",
                            })),
                            innerRadius: 30,
                            outerRadius: 52,
                            paddingAngle: 2,
                            cornerRadius: 3,
                            highlightScope: { fade: "global", highlight: "item" },
                          },
                        ]}
                        onItemClick={(_, item) => {
                          const chosen = statusEntries[item.dataIndex];
                          if (chosen) {
                            change({
                              status:
                                get("status") === chosen[0] ? "" : chosen[0],
                            });
                          }
                        }}
                      />
                    </div>
                    <ul className="visual-donut-legend">
                      {statusEntries.map(([label, value]) => (
                        <li key={label}>
                          <span
                            className="visual-legend-dot"
                            style={{
                              backgroundColor: statusColors[label] || "#94a3b8",
                            }}
                          />
                          <span>{label}</span>
                          <strong>{value.toLocaleString()}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
                    No records in current selection.
                  </p>
                )}
              </section>

              <section className="visual-card">
                <div className="visual-card-head">
                  <h2>Top allotments in view</h2>
                  <span className="visual-card-meta">
                    Click bar to inspect LGU
                  </span>
                </div>
                {topAllotmentRows.length > 0 ? (
                  <div className="chart-frame">
                    <BarChart
                      height={146}
                      layout="horizontal"
                      hideLegend
                      borderRadius={4}
                      grid={{ vertical: true }}
                      margin={{ left: 4, right: 16, top: 6, bottom: 20 }}
                      skipAnimation
                      yAxis={[
                        {
                          scaleType: "band",
                          data: topRowLabels,
                          width: 118,
                        },
                      ]}
                      xAxis={[
                        {
                          min: 0,
                          valueFormatter: (v: number | null) =>
                            v == null ? "" : compactPesos.format(v),
                        },
                      ]}
                      series={[
                        {
                          data: topAllotmentRows.map((r) => r.allotment),
                          label: "Allotment",
                          color: "#1d4ed8",
                          valueFormatter: (v) =>
                            v == null ? "N/A" : pesos.format(v),
                        },
                      ]}
                      onItemClick={(_, item) => {
                        const row = topAllotmentRows[item.dataIndex];
                        if (row) change({ lgu: row.id }, false);
                      }}
                    />
                  </div>
                ) : (
                  <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
                    No records in current view.
                  </p>
                )}
              </section>
            </div>
          )}
        </>
      )}

      <div className="bf-workspace">
        <section className="surface bf-map-card" aria-label="Budget Flow map">
          <div className="bf-map-head">
            <h2>LGU map</h2>
            <label className="bf-metric-select">
              Map shows
              <select
                value={metric}
                onChange={(event) =>
                  change({ metric: event.target.value }, false)
                }
              >
                {metrics.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ul className="bf-legend" aria-label="Map legend">
            {legend.map(([color, label]) => (
              <li key={label}>
                <i style={{ backgroundColor: color }} />
                {label}
              </li>
            ))}
          </ul>
          {mapData?.features.length ? (
            <BudgetMap
              data={mapData}
              metric={metric}
              selected={selected}
              onSelect={(lgu, page) =>
                change({ lgu, page: String(page) }, false)
              }
            />
          ) : (
            <div className="budget-map-placeholder" role="status">
              {map?.error
                ? "Boundaries are unavailable. Select an LGU in the table."
                : mapData?.needs_locality
                  ? "Choose a region and a city or municipality to map its barangays."
                  : mapData?.needs_kind
                    ? "Choose one LGU type to see its boundaries."
                    : mapData
                      ? "No matched boundaries for these filters."
                      : "Loading boundaries…"}
            </div>
          )}
          {data && (
            <div className="bf-map-foot">
              <span>
                {data.unmapped.toLocaleString()} records without a matched
                boundary
              </span>
              <details className="bf-source-details">
                <summary>Allotment &amp; boundary sources</summary>
                <p>
                  Allotments:{" "}
                  <a href={data.source}>DBM COMPASS FY2027 public export</a>{" "}
                  &amp; <a href={data.memo}>DBM LBM No. 92-B</a> · Boundaries:{" "}
                  <a href={data.boundaries}>J. Faeldon (MIT)</a> / NAMRIA &amp;
                  PSA via OCHA HDX (CC BY 3.0 IGO)
                </p>
              </details>
            </div>
          )}
        </section>

        <section
          className="data-table-card bf-list-card"
          aria-label="Budget Flow table"
        >
          <div className="data-table-head">
            <h2>LGU breakdown</h2>
            {data && (
              <span className="data-table-meta">
                {data.total.toLocaleString()} records
              </span>
            )}
          </div>
          {!list ? (
            <div style={{ padding: 16 }}>
              <LoadingState label="Loading allotments…" />
            </div>
          ) : (
            data && (
              <>
                <div className="table-scroll">
                  <table className="bf-table">
                    <thead>
                      <tr>
                        <th scope="col">LGU</th>
                        <th scope="col" className="numeric">
                          Allotment
                        </th>
                        <th scope="col" className="numeric">
                          Released
                        </th>
                        <th scope="col" className="numeric">
                          Received
                        </th>
                        <th scope="col">Compliance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((row) => (
                        <tr
                          key={row.id}
                          className={
                            row.id === selected ? "bf-row-selected" : undefined
                          }
                        >
                          <th scope="row">
                            <button
                              type="button"
                              className="bf-row-btn"
                              aria-pressed={row.id === selected}
                              onClick={() => change({ lgu: row.id }, false)}
                            >
                              {row.name}
                            </button>
                            <small>
                              {row.kind === "Barangay"
                                ? `${row.locality}, ${row.province}`
                                : row.kind === "Province"
                                  ? row.region
                                  : row.geographic_province || row.region}
                            </small>
                          </th>
                          <td className="numeric">
                            {pesos.format(row.allotment)}
                          </td>
                          <td className="numeric">
                            {row.release
                              ? pesos.format(row.release.centavos / 100)
                              : "—"}
                          </td>
                          <td className="numeric">
                            {row.receipt
                              ? pesos.format(row.receipt.centavos / 100)
                              : "—"}
                          </td>
                          <td>
                            <ComplianceBadge status={row.status} />
                          </td>
                        </tr>
                      ))}
                      {!data.rows.length && (
                        <tr>
                          <td colSpan={5} className="muted">
                            No LGU records match these filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="table-footer">
                  <span>
                    Page {data.page} of{" "}
                    {Math.max(1, Math.ceil(data.total / data.page_size))}
                  </span>
                  <div className="pager">
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={data.page <= 1}
                      onClick={() =>
                        change({ page: String(data.page - 1) }, false)
                      }
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={data.page * data.page_size >= data.total}
                      onClick={() =>
                        change({ page: String(data.page + 1) }, false)
                      }
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )
          )}
        </section>
      </div>

      {detail?.error && (
        <div style={{ marginTop: 16 }}>
          <ErrorState
            message={detail.error}
            onRetry={() => setAttempt((v) => v + 1)}
          />
        </div>
      )}
      {selected && !detail && (
        <div style={{ marginTop: 16 }}>
          <LoadingState label="Loading LGU detail…" />
        </div>
      )}
      {selectedDetail && (
        <LGUDetail
          key={selected}
          detail={selectedDetail}
          drill={drill}
        />
      )}
    </div>
  );
}
