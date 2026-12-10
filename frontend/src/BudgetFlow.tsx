import { lazy, Suspense, useEffect, useState } from "react";
import useMediaQuery from "@mui/material/useMediaQuery";
import { BarChart } from "@mui/x-charts/BarChart";
import { PieChart } from "@mui/x-charts/PieChart";
import { ArrowUpRight, List as ListIcon, Map as MapIcon, SlidersHorizontal } from "lucide-react";
import BudgetMap, {
  mapLegend,
  pesos,
  statusColors,
  type FiscalRecord,
  type MapData,
  type MapKind,
  type MapRow,
  type MapScopeKind,
  type Metric,
} from "./BudgetMap";
import { Button } from "./components/ui/button";
import { EvidenceDrawer } from "./components/ui/EvidenceDrawer";
import { PageHeader } from "./components/ui/PageHeader";
import { Popover, PopoverContent, PopoverTrigger } from "./components/ui/Popover";
import { SegmentedControl } from "./components/ui/SegmentedControl";
import { SourceCitationPill } from "./components/ui/SourceCitationPill";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { AuthorityTag, ComplianceBadge, displayScreeningResult } from "./components/ui/StatusBadge";
import { Tooltip } from "./components/ui/Tooltip";
import { queryClient, queryKeys } from "./lib/api";
import { formatCountLabel } from "./lib/format";
import { fiscalContextHref, navigate, useLocationState } from "./lib/router";
import "./budget-flow.css";
import "./explore.css";
import "./flood-contracts.css";

const BudgetReplay = lazy(() => import("./budget-replay/BudgetReplay"));
const LguBudgetDestinations = lazy(() => import("./budget-replay/BudgetDestinations").then((module) => ({ default: module.LguBudgetDestinations })));
const ExploreMap = lazy(() => import("./ExploreMap"));
const FloodRegionMap = lazy(() => import("./FloodRegionMap"));

type MapLayerTab = "nta" | "ldrrmf" | "dpwh";

const endpoint = "/api/budget-flow";
const mapKinds: MapKind[] = [
  "Province",
  "City",
  "Municipality",
  "Barangay",
];
const kinds = [...mapKinds, "All LGU types"];
const metrics: [Metric, string][] = [
  ["allotment", "Allotment"],
  ["release", "Release"],
  ["receipt", "Confirmed receipt"],
  ["compliance", "Compliance status"],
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
  evidence_coverage?: {
    total_records: number;
    with_release_evidence: number;
    with_receipt_evidence: number;
    with_compliance_finding: number;
    has_supplemental_evidence: boolean;
  };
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

function useData<T>(
  url: string,
  key = url,
  attempt = 0,
  cachedKey?: readonly unknown[],
) {
  const compositeKey = `${key}#${attempt}`;
  const cached =
    attempt === 0 && cachedKey
      ? queryClient.getQueryData<T>(cachedKey)
      : undefined;
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: string;
  } | undefined>(() =>
    cached !== undefined ? { key: compositeKey, data: cached } : undefined,
  );

  useEffect(() => {
    if (!url) return;
    if (cached !== undefined) {
      setResult({ key: compositeKey, data: cached });
      return;
    }
    const controller = new AbortController();
    read<T>(url, { signal: controller.signal })
      .then((data) => setResult({ key: compositeKey, data }))
      .catch((error: Error) => {
        if (!controller.signal.aborted) {
          setResult({ key: compositeKey, error: error.message });
        }
      });
    return () => controller.abort();
  }, [url, compositeKey, cached]);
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
  const { release, receipt } = detail;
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
                color: "#18181b",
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
            {release && receipt && (
              <>
                <br />
                <span className="muted">
                  Release less receipt{" "}
                  {(release.as_of ?? release.date) !== (receipt.as_of ?? receipt.date)
                    ? "Unavailable — different statement cutoffs"
                    : pesos.format((release.centavos - receipt.centavos) / 100)}
                </span>
              </>
            )}
          </dd>
        </div>
      </dl>

      <Suspense fallback={<LoadingState label="Loading LGU filings…" />}>
        <LguBudgetDestinations key={detail.id} rowId={detail.id} fiscalYear={2026} />
      </Suspense>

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
  const view = new URLSearchParams(search).get("view");
  return view === "replay" || view === "breakdown" ? <BudgetReplay view={view} /> : <FiscalMapWorkspace />;
}

function FiscalMapWorkspace() {
  const { pathname, search } = useLocationState();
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
  const isMobileMap = useMediaQuery("(max-width: 760px)");
  const [mobilePane, setMobilePane] = useState<"map" | "list">("map");
  const list = useData<List>(
    `${endpoint}?${filters}`,
    `${endpoint}?${filters}`,
    attempt,
    filters.size === 0 ? queryKeys.budgetFlow("") : undefined,
  );
  const map = useData<MapData>(
    `${endpoint}/map?${mapQuery}`,
    `${endpoint}/map?${mapQuery}`,
    attempt,
    mapQuery === "" ? queryKeys.budgetFlowMap("") : undefined,
  );

  const selected = get("lgu");
  const detail = useData<Detail>(
    selected ? `${endpoint}/lgu/${encodeURIComponent(selected)}` : "",
    selected,
    attempt,
  );
  const metricParam = get("metric");
  const selectedMetric = metricParam === "status" ? "compliance" : metricParam;
  const metric: Metric =
    metrics.find(([key]) => key === selectedMetric)?.[0] || "allotment";
  const data = list?.data;
  const mapData = map?.data;
  const emptyOptions = { regions: [], provinces: [], localities: [] };
  const options = data?.options || emptyOptions;
  const selectedDetail = detail?.data;
  const kind = get("kind") || "Province";
  const showMobileMapUi = isMobileMap && !map?.error;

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
    navigate(`${pathname}${url.size ? `?${url}` : ""}`, replace);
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

  const mapKind: MapScopeKind = mapKinds.find((tier) => tier === kind) ?? "All LGU types";
  const legend = mapLegend(mapKind, metric);
  const evidence = data?.evidence_coverage;
  const hasEvidence = evidence?.has_supplemental_evidence;
  const nonCompliantCount = data?.statuses["Confirmed non-compliance"] || 0;
  const insufficientCount = data?.statuses["Insufficient evidence"] || 0;
  const statusEntries = data
    ? Object.entries(data.statuses).filter(([, v]) => v > 0)
    : [];

  const rawLayer = get("layer");
  const layer: MapLayerTab = rawLayer === "ldrrmf" || rawLayer === "dpwh" ? rawLayer : "nta";
  const requestedYear = Number(get("year"));
  const ldrrmfYear = Number.isInteger(requestedYear) && requestedYear >= 2019 && requestedYear <= 2025 ? requestedYear : 2024;
  const requestedThreshold = Number(get("threshold"));
  const ldrrmfThreshold = Number.isInteger(requestedThreshold) && requestedThreshold >= 10 && requestedThreshold <= 90 ? requestedThreshold : 50;
  const ldrrmfSingleYear = get("years_required") === "1";
  const ldrrmfCohort = get("result") || "All results";

  function setLayer(nextLayer: MapLayerTab) {
    const next = new URLSearchParams();
    if (nextLayer !== "nta") next.set("layer", nextLayer);
    navigate(next.size ? `${pathname}?${next}` : pathname);
  }

  return (
    <div className="budget-flow">
      <PageHeader
        title="Map & Fiscal Context"
        authority={
          <AuthorityTag>
            {layer === "dpwh"
              ? "National DPWH · FY2021–FY2024"
              : layer === "ldrrmf"
                ? `Local LDRRMF · ${ldrrmfSingleYear ? `FY${ldrrmfYear}` : `FY${ldrrmfYear - 1}–FY${ldrrmfYear}`}`
                : "FY2026 DBM NTA · Statutory allotment context"}
          </AuthorityTag>
        }
        subtitle={
          layer === "dpwh"
            ? "Regional flood control allocations, flagged projects, and all-sector DPWH budget mix."
            : layer === "ldrrmf"
              ? undefined
              : "FY2026 National Tax Allotment · Statutory LGU allotments (DBM COMPASS / LBM No. 92-B)"
        }
        actions={
          layer === "dpwh" ? (
            <Button asChild variant="outline" size="sm" className="h-auto min-h-8 max-w-full whitespace-normal py-1 text-start">
              <a href="/national-budget">Trace national budgets (NEP → GAA → SARO) →</a>
            </Button>
          ) : layer === "nta" && data ? (
            <a className="btn" href={data.memo}>
              DBM final allotment memorandum{" "}
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ) : undefined
        }
      />

      <div className="bf-layer-bar">
        <div className="bf-layer-switch" role="group" aria-label="Map dataset layer">
          <Tooltip content="Map the FY2026 National Tax Allotment shares published by DBM.">
            <button type="button" aria-pressed={layer === "nta"} onClick={() => setLayer("nta")}>
              NTA allotments
            </button>
          </Tooltip>
          <Tooltip content="View local disaster fund screening and Project NOAH hazard exposure.">
            <button type="button" aria-pressed={layer === "ldrrmf"} onClick={() => setLayer("ldrrmf")}>
              Disaster funds
            </button>
          </Tooltip>
          <Tooltip content="Compare regional flood-control allocations, flagged contracts, and the DPWH budget by sector.">
            <button type="button" aria-pressed={layer === "dpwh"} onClick={() => setLayer("dpwh")}>
              DPWH
            </button>
          </Tooltip>
        </div>
        <nav className="bf-budget-links" aria-label="Budget views">
          <a className="btn" href={fiscalContextHref({ view: "breakdown" })}>Budget Breakdown <ArrowUpRight size={14} aria-hidden="true" /></a>
          <a className="btn" href={fiscalContextHref({ view: "replay" })}>Budget Replay <ArrowUpRight size={14} aria-hidden="true" /></a>
        </nav>
      </div>

      {layer === "dpwh" ? (
        <Suspense fallback={<LoadingState label="Loading regional flood control map…" />}>
          <FloodRegionMap
            threshold="90"
            onInspectRegion={(region) => navigate(`/infrastructure?region=${encodeURIComponent(region)}`)}
          />
        </Suspense>
      ) : layer === "ldrrmf" ? (
        <Suspense fallback={<LoadingState label="Loading LGU disaster fund map…" />}>
          <ExploreMap
            year={ldrrmfYear}
            threshold={ldrrmfThreshold}
            scope={url}
            cohort={ldrrmfCohort}
            search={get("q")}
            onTier={(tier) => change({ lgu_type: tier })}
            onMetric={(map_metric) => change({ map_metric: map_metric === "screening" ? "" : map_metric }, false)}
            restoreId={null}
            clearRestore={() => undefined}
            filters={
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant={ldrrmfCohort === "All results" ? "outline" : "secondary"}>
                    <SlidersHorizontal aria-hidden="true" /> {ldrrmfCohort === "All results" ? "Filters" : "Filters (1)"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent aria-label="LGU map filters">
                  <div className="explore-filter-fields">
                    <label className="field">
                      Review period
                      <select value={ldrrmfYear} onChange={(e) => change({ year: e.target.value })}>
                        {[2019, 2020, 2021, 2022, 2023, 2024, 2025].map((y) => (
                          <option key={y} value={y}>{ldrrmfSingleYear ? `FY${y}` : `FY${y - 1}–FY${y}`}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Result cohort
                      <select value={ldrrmfCohort} onChange={(e) => change({ result: e.target.value })}>
                        {["All results", "Meets review rule", "Does not meet review rule", "Unable to assess", "Assessable", "Fell below 50%"].map((c) => (
                          <option key={c} value={c}>
                            {c === "Meets review rule" || c === "Does not meet review rule"
                              ? displayScreeningResult(c, ldrrmfThreshold)
                              : c}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </PopoverContent>
              </Popover>
            }
          />
        </Suspense>
      ) : (
        <>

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

      {selectedDetail && !showMobileMapUi && (
        <div className="bf-view-bar">
          <a href="#budget-detail" className="btn btn-sm">
            Open {selectedDetail.name} details
          </a>
        </div>
      )}

      {showMobileMapUi && (
        <div className="bf-mobile-view-bar">
          <SegmentedControl activeKey={mobilePane} role="group" aria-label="NTA map or LGU list">
            <button type="button" aria-pressed={mobilePane === "map"} onClick={() => setMobilePane("map")}>
              <MapIcon size={15} aria-hidden="true" /> Map
            </button>
            <button type="button" aria-pressed={mobilePane === "list"} onClick={() => setMobilePane("list")}>
              <ListIcon size={15} aria-hidden="true" /> List
            </button>
          </SegmentedControl>
          {selectedDetail && (
            <Button variant="outline" size="sm" onClick={() => change({ lgu: "" }, false)}>
              Clear selection
            </Button>
          )}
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

      <div className="bf-workspace" data-mobile-pane={showMobileMapUi ? mobilePane : undefined}>
        <div className="bf-overview-column">
          <section
            className="data-table-card bf-list-card"
            aria-label="LGU breakdown table"
          >
            <div className="data-table-head">
              <h2>LGU breakdown</h2>
              {data && (
                <span className="data-table-meta">
                  {formatCountLabel(data.total, "record")}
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
                  <div className="table-scroll" role="region" aria-label="Scrollable LGU allotments" tabIndex={0}>
                    <table className="bf-table">
                      <thead>
                        <tr>
                          <th scope="col">LGU</th>
                          <th scope="col" className="numeric">
                            FY2026 Allotment
                          </th>
                          <th scope="col">Evidence status</th>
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
                              {hasEvidence && (
                                <>
                                  <small>
                                    Released:{" "}
                                    {row.release ? pesos.format(row.release.centavos / 100) : "—"}
                                  </small>
                                  <small>
                                    Received:{" "}
                                    {row.receipt ? pesos.format(row.receipt.centavos / 100) : "—"}
                                  </small>
                                </>
                              )}
                            </td>
                            <td>
                              <ComplianceBadge status={row.status} />
                            </td>
                          </tr>
                        ))}
                        {!data.rows.length && (
                          <tr>
                            <td colSpan={3} className="muted">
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
          <section className="surface bf-overview-card" aria-label="Budget Flow visual summary">
            {data ? (
              <>
                <div className="bf-overview-head">
                  <div>
                    <h2>
                      {selectedDetail ? selectedDetail.name : "Selection overview"}
                    </h2>
                    <p className="bf-overview-sub">
                      {selectedDetail
                        ? [
                            selectedDetail.kind,
                            selectedDetail.locality,
                            selectedDetail.province,
                            selectedDetail.region,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : `${kind} · ${data.total.toLocaleString()} LGU records`}
                    </p>
                  </div>
                  {selectedDetail && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => change({ lgu: "" }, false)}
                    >
                      Overview
                    </button>
                  )}
                </div>

                <div className="bf-overview-kpis">
                  {selectedDetail ? (
                    <>
                      <div className="bf-overview-kpi">
                        <span>FY2026 Allotment</span>
                        <strong>{pesos.format(selectedDetail.allotment)}</strong>
                      </div>
                      <div className="bf-overview-kpi">
                        <span>Evidence status</span>
                        <div>
                          <ComplianceBadge status={selectedDetail.status} />
                        </div>
                      </div>
                      <div className="bf-overview-kpi">
                        <span>Released</span>
                        <strong>
                          {selectedDetail.release
                            ? pesos.format(selectedDetail.release.centavos / 100)
                            : "No release record"}
                        </strong>
                      </div>
                      <div className="bf-overview-kpi">
                        <span>Received</span>
                        <strong>
                          {selectedDetail.receipt
                            ? pesos.format(selectedDetail.receipt.centavos / 100)
                            : "No receipt record"}
                        </strong>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="bf-overview-kpi">
                        <span>Allotment in selection</span>
                        <strong>{pesos.format(data.allotment)}</strong>
                      </div>
                      <div className="bf-overview-kpi">
                        <span>LGU records</span>
                        <strong>{data.total.toLocaleString()}</strong>
                      </div>
                      {hasEvidence ? (
                        <>
                          <button
                            type="button"
                            className="bf-overview-kpi bf-overview-kpi-btn"
                            onClick={() =>
                              change({
                                status:
                                  get("status") === "Confirmed non-compliance"
                                    ? ""
                                    : "Confirmed non-compliance",
                              })
                            }
                          >
                            <span className="bf-kpi-label-row">
                              Confirmed non-compliance
                              <ArrowUpRight size={13} aria-hidden="true" />
                            </span>
                            <strong>{nonCompliantCount.toLocaleString()}</strong>
                          </button>
                          <div className="bf-overview-kpi">
                            <span>Insufficient evidence</span>
                            <strong>{insufficientCount.toLocaleString()}</strong>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="bf-overview-kpi">
                            <span>Release &amp; receipt</span>
                            <strong>No records</strong>
                          </div>
                          <div className="bf-overview-kpi">
                            <span>Scope</span>
                            <strong>{kind}</strong>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>

                {hasEvidence ? (
                  <div className="bf-overview-compliance">
                    <div className="bf-overview-compliance-head">
                      <span>Compliance breakdown</span>
                      <span className="muted">Click slice to filter</span>
                    </div>
                    {statusEntries.length > 0 ? (
                      <div className="visual-donut-layout">
                        <div className="chart-frame" style={{ flex: "0 0 auto" }}>
                          <PieChart
                            width={104}
                            height={104}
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
                                innerRadius: 26,
                                outerRadius: 46,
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
                  </div>
                ) : (
                  <p className="bf-overview-note">
                    No release or receipt records are included for this selection (0 of{" "}
                    {(evidence?.total_records ?? data.total).toLocaleString()} LGUs with evidence).
                    This count covers dated FY2026 evidence. Select an LGU to see available annual BLGF filings.
                  </p>
                )}
              </>
            ) : (
              <LoadingState label="Loading selection summary…" />
            )}
          </section>
        </div>

        <section className="surface bf-map-card" aria-label="Budget Flow map">
          <div className="bf-map-head">
            <div>
              <h2>LGU map</h2>
              {mapKind === "All LGU types" && !get("locality") && !get("search") && (
                <p className="bf-map-scope-note">
                  Showing provinces, cities, and municipalities. Filter by locality or search to map barangays.
                </p>
              )}
            </div>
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
          {legend.length > 0 && (
            <ul className="bf-legend" aria-label="Map legend">
              {legend.map(([color, label]) => (
                <li key={label}>
                  <i style={{ backgroundColor: color }} />
                  {label}
                </li>
              ))}
            </ul>
          )}
          {mapData?.features.length ? (
            <BudgetMap
              data={mapData}
              kind={mapKind}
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
              <SourceCitationPill
                label="Sources: DBM & OCHA HDX"
                content={
                  <span>
                    DBM COMPASS FY2027 NTA Export / LBM No. 92-B; Boundaries:
                    NAMRIA/PSA via OCHA HDX (CC BY 3.0 IGO) · J. Faeldon (MIT).
                  </span>
                }
              />
            </div>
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
      {selectedDetail && !showMobileMapUi && (
        <LGUDetail
          key={selected}
          detail={selectedDetail}
          drill={drill}
        />
      )}
      <EvidenceDrawer
        open={Boolean(showMobileMapUi && selectedDetail)}
        onOpenChange={(open) => {
          if (!open) change({ lgu: "" }, false);
        }}
        title={selectedDetail?.name ?? "Selected LGU"}
        subtitle={selectedDetail ? `${selectedDetail.kind} · ${selectedDetail.region}` : undefined}
        maxWidth="540px"
      >
        {selectedDetail && (
          <LGUDetail
            key={selected}
            detail={selectedDetail}
            drill={drill}
          />
        )}
      </EvidenceDrawer>
        </>
      )}
    </div>
  );
}
