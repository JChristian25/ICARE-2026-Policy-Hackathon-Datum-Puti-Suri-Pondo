import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowDownToLine, ArrowRight, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { Button } from "./components/ui/button";
import { PageHeader } from "./components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { AuthorityTag, ScreeningBadge, UnavailableTag } from "./components/ui/StatusBadge";
import { UtilMeter } from "./components/ui/UtilMeter";
import {
  consumeAgendaSelection,
  navigate,
  rememberAgenda,
  rememberAgendaSelection,
  useLocationState,
} from "./lib/router";

interface Row {
  case_id: string;
  "LGU NAME": string;
  PROVINCE: string;
  REGION: string;
  "LGU TYPE": string;
  Result: string;
  Reason: string;
  "Earlier %": number | null;
  "Latest %": number | null;
  "Program gap (PHP)": number | null;
  "Gap / ARI (%)": number | null;
  "Statutory flags": string | null;
  "ARI availability"?: string;
}

interface AgendaData {
  rows: Row[];
  counts: { assessable: number; meets: number; outside?: number; unable: number };
  decline_count?: number;
  total: number;
  matched_rows?: number;
  population: number;
  page_size: number;
  page: number;
  options: {
    years: number[];
    regions: string[];
    provinces: string[];
    types: string[];
  };
}

const flagged = "Meets review rule";
const outside = "Does not meet review rule";
const unable = "Unable to assess";
const assessable = "Assessable";
const all = "All results";
const decline = "Fell below 50%";
const results = [flagged, outside, unable, assessable, all, decline];
const orders = ["Program gap (PHP)", "Gap / ARI (%)", "LGU name"];
const filterKeys = ["year", "region", "province", "lgu_type", "result", "q", "decline", "sort", "page"];
const num = new Intl.NumberFormat("en-PH");
const pesos = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const compactPesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 2,
});

const rate = (value: number | null, decimals = 1) =>
  value == null ? "N/A" : value.toFixed(decimals) + "%";
const share = (count: number, population: number) =>
  rate(population ? (100 * count) / population : null);

function agendaParams(search: string) {
  const params = new URLSearchParams(search);
  for (const key of new Set(params.keys())) {
    if (!filterKeys.includes(key)) params.delete(key);
  }
  if (["1", "true", "yes", "on", "t", "y"].includes(params.get("decline")?.toLowerCase() ?? "")) {
    params.set("decline", "1");
    params.delete("result");
  } else {
    params.delete("decline");
    const result = params.get("result");
    if (result === "All" || result === "") params.set("result", all);
  }
  return params;
}

async function readAgenda(response: Response): Promise<AgendaData> {
  if (!response.ok) throw new Error("LGU screening could not be loaded.");
  return response.json();
}

async function loadAgenda(query: string, signal: AbortSignal) {
  const params = new URLSearchParams(query);
  const request = (filters: URLSearchParams) => fetch("/api/agenda?" + filters, { signal });
  const response = await request(params);
  const requestedAssessable = params.get("result") === assessable;
  if (response.status !== 422 || !requestedAssessable) {
    const data = await readAgenda(response);
    if (!requestedAssessable || !data.rows.some((row) => row.Result === unable)) {
      return { data, legacyAssessable: false };
    }
  }

  // Older servers expose only the full queue and individual result cohorts.
  // Keep the server's global order while dropping exceptions before pagination.
  const requestedPage = Number(params.get("page") || 1);
  params.delete("page");
  params.set("result", all);
  const exclusions = new URLSearchParams(params);
  exclusions.set("result", unable);
  const [first, excluded] = await Promise.all([
    request(params).then(readAgenda),
    request(exclusions).then(readAgenda),
  ]);
  const total = first.total - excluded.total;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / first.page_size)));
  const rows = first.rows.filter((row) => row.Result !== unable);
  for (let index = 2; rows.length < Math.min(total, page * first.page_size); index++) {
    params.set("page", String(index));
    const next = await request(params).then(readAgenda);
    if (next.page !== index || next.rows.length === 0) break;
    rows.push(...next.rows.filter((row) => row.Result !== unable));
  }
  return {
    data: {
      ...first,
      page,
      total,
      matched_rows: total,
      rows: rows.slice((page - 1) * first.page_size, page * first.page_size),
    },
    legacyAssessable: true,
  };
}

async function exportLegacyAssessable(query: string, year: number) {
  async function readCsv(result: string) {
    const params = new URLSearchParams(query);
    params.set("result", result);
    const response = await fetch("/api/agenda.csv?" + params);
    if (!response.ok) throw new Error("The filtered agenda could not be exported.");
    // Match complete CSV records, including escaped quotes and quoted line breaks.
    const records = (await response.text()).match(/(?:[^"\r\n]|"(?:[^"]|"")*")+/g) ?? [];
    const [header, ...rows] = records;
    return { header, rows };
  }

  const [observed, excluded] = await Promise.all([readCsv(all), readCsv(unable)]);
  const exclusions = new Set(excluded.rows);
  const rows = observed.rows.filter((row) => !exclusions.has(row));
  const csv = new Blob(["\uFEFF", [observed.header, ...rows, ""].join("\n")], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(csv);
  const link = document.createElement("a");
  link.href = href;
  link.download = `suri-pondo-agenda-${year}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 0);
}

function ReportedRate({ value }: { value: number | null }) {
  return <>{rate(value)}<UtilMeter pct={value} /></>;
}

function CasePreview({ row, year, order, result }: {
  row: Row;
  year: number;
  order: string;
  result: string;
}) {
  const gap = row["Program gap (PHP)"];
  const ari = row["Gap / ARI (%)"];
  const relative = order === orders[1];
  const programGap = gap == null
    ? <UnavailableTag>Program gap unavailable</UnavailableTag>
    : pesos.format(gap);
  const gapToIncome = ari == null
    ? <UnavailableTag>ARI unavailable</UnavailableTag>
    : rate(ari, 2);
  const flags = row["Statutory flags"]?.split("; ").filter(Boolean) ?? [];

  return (
    <>
      <AuthorityTag>Local LDRRMF</AuthorityTag>
      <p className="queue-case-place">{row.PROVINCE} · {row.REGION} · {row["LGU TYPE"]}</p>
      <ScreeningBadge result={row.Result} flags={row["Statutory flags"]} />
      <dl className="queue-case-rates" aria-label="Reported program utilization">
        <div>
          <dt>FY{year - 1} reported</dt>
          <dd><ReportedRate value={row["Earlier %"]} /></dd>
        </div>
        <div>
          <dt>FY{year} reported</dt>
          <dd><ReportedRate value={row["Latest %"]} /></dd>
        </div>
      </dl>
      <dl className="queue-case-metrics">
        <div className="queue-case-rank">
          <dt>{relative ? orders[1] : "Program gap"}</dt>
          <dd>{relative ? gapToIncome : programGap}</dd>
        </div>
        <div>
          <dt>{relative ? "Program gap" : orders[1]}</dt>
          <dd>{relative ? programGap : gapToIncome}</dd>
        </div>
      </dl>
      <p className="queue-case-reason">
        <strong>{row.Result === unable ? "Exclusion reason" : "Screening basis"}</strong>
        {result === decline
          ? `At or above 50% in FY${year - 1} and below 50% in FY${year}.`
          : row.Reason}
      </p>
      {flags.length > 0 && (
        <div className="queue-case-flags">
          <strong>Statutory flags</strong>
          <ul>{flags.map((flag) => <li key={flag}>{flag}</li>)}</ul>
        </div>
      )}
      <Button asChild>
        <a
          href={"/brief?id=" + encodeURIComponent(row.case_id)}
          onClick={() => rememberAgendaSelection(row.case_id)}
        >
          Open hearing brief <ArrowRight aria-hidden="true" />
        </a>
      </Button>
    </>
  );
}

export default function Agenda() {
  const { search } = useLocationState();
  const q = agendaParams(search);
  const query = q.toString();
  const year = Number(q.get("year") || 2024);
  const order = q.get("sort") ?? orders[0];
  const currentResult = q.has("decline") ? decline : q.get("result") ?? flagged;
  const [response, setResponse] = useState<{
    key: string;
    scope: string;
    data?: AgendaData;
    error?: string;
    legacyAssessable?: boolean;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const restoreId = useRef<string | null>(null);
  const rowButtons = useRef(new Map<string, HTMLButtonElement>());
  const mobileOpener = useRef<HTMLButtonElement | null>(null);
  const requestKey = `${attempt}:${query}`;
  const scope = JSON.stringify([year, q.get("region"), q.get("province"), q.get("lgu_type")]);

  useEffect(() => {
    restoreId.current = consumeAgendaSelection();
  }, []);

  useEffect(() => {
    rememberAgenda(query ? "?" + query : "");
    setExportError("");
  }, [query]);

  useEffect(() => {
    try {
      sessionStorage.setItem("suri:year", String(year));
    } catch {
      // Ignore storage unavailability.
    }
  }, [year]);

  useEffect(() => {
    const controller = new AbortController();
    loadAgenda(query, controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setResponse({ key: requestKey, scope, ...loaded });
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setResponse({ key: requestKey, scope, error: error.message });
      });
    return () => controller.abort();
  }, [query, requestKey, scope]);

  const current = response?.key === requestKey ? response : undefined;
  const data = current?.data;
  const population = response?.scope === scope ? response.data : undefined;
  const options = response?.data?.options;
  const selected = data?.rows.find((row) => row.case_id === selectedId) ?? data?.rows[0];

  useEffect(() => {
    if (!data || !restoreId.current) return;
    const id = restoreId.current;
    restoreId.current = null;
    const button = rowButtons.current.get(id);
    if (button) {
      setSelectedId(id);
      button.scrollIntoView({ block: "nearest", inline: "nearest" });
      button.focus({ preventScroll: true });
    }
  }, [data]);

  function change(key: string, value: string) {
    const next = agendaParams(search);
    if (key !== "page") next.delete("page");
    if (key === "result") {
      next.delete("decline");
      if (value === decline) {
        next.set("decline", "1");
        next.delete("result");
      } else {
        next.set("result", value);
      }
    } else if (value) next.set(key, value);
    else next.delete(key);
    if (key === "region") next.delete("province");
    setPreviewOpen(false);
    navigate("/agenda" + (next.size ? "?" + next : ""));
  }

  function selectRow(row: Row) {
    setSelectedId(row.case_id);
    if (window.matchMedia("(width < 1024px)").matches) {
      mobileOpener.current = rowButtons.current.get(row.case_id) ?? null;
      setPreviewOpen(true);
    }
  }

  const select = (
    key: string,
    label: string,
    values: (string | number)[],
    value: string | number,
    placeholder?: string,
  ) => (
    <label className="field">
      {label}
      <select aria-label={label} value={value} onChange={(e) => change(key, e.target.value)}>
        {placeholder && <option value="">{placeholder}</option>}
        {value && !values.includes(value) && <option value={value}>{value}</option>}
        {values.map((v) => (
          <option key={v} value={v}>
            {key === "year" ? `FY${Number(v) - 1}–FY${v}` : v === all ? "All observed" : v}
          </option>
        ))}
      </select>
    </label>
  );

  const filterControls = (
    <>
      <label className="field">
        Find LGU
        <input
          type="search"
          aria-label="Find LGU"
          placeholder="LGU or province…"
          value={q.get("q") ?? ""}
          onChange={(e) => change("q", e.target.value)}
        />
      </label>
      {select("year", "Review period", options?.years ?? [2019, 2020, 2021, 2022, 2023, 2024, 2025], year)}
      {select("region", "Region", options?.regions ?? [], q.get("region") ?? "", "All regions")}
      {select("province", "Province", options?.provinces ?? [], q.get("province") ?? "", "All provinces")}
      {select("lgu_type", "LGU type", options?.types ?? [], q.get("lgu_type") ?? "", "All types")}
      {select("result", "Screening result", results, currentResult)}
      {select("sort", "Order by", orders, order)}
    </>
  );

  const cohorts = population && [
    { label: "Flagged", count: population.counts.meets, target: flagged },
    { label: "Outside rule", count: population.counts.outside ?? population.counts.assessable - population.counts.meets, target: outside },
    { label: "Unable to assess", count: population.counts.unable, target: unable },
    { label: "Assessable", count: population.counts.assessable, target: assessable },
    { label: "All observed", count: population.population, target: all },
    { label: decline, count: population.decline_count ?? 0, target: decline },
  ];
  const total = data?.matched_rows ?? data?.total ?? 0;
  const totalPages = data ? Math.max(1, Math.ceil(total / data.page_size)) : 1;
  const relativeSort = order === orders[1];

  const rankingNote = (
    <p><strong>Program gap (PHP)</strong> ranks the largest peso difference. <strong>Gap / ARI (%)</strong> ranks gaps against same-year regular income. Unavailable ARI sorts last.</p>
  );

  return (
    <section className="agenda" aria-label="LGU screening">
      <PageHeader
        title="LGU screening"
        authority={<AuthorityTag>Local LDRRMF · LDRRMC pre-budget hearing review</AuthorityTag>}
        period={`FY${year - 1}–FY${year}`}
        badge={year === 2025 ? <span className="badge badge-info">Preliminary</span> : undefined}
        subtitle="The published rule flags LGUs with reported program utilization below 50% in both years."
        actions={data && (
          current.legacyAssessable ? (
            <Button disabled={exporting} onClick={async () => {
              setExporting(true);
              setExportError("");
              try {
                await exportLegacyAssessable(query, year);
              } catch {
                setExportError("The filtered agenda could not be exported. Try again.");
              } finally {
                setExporting(false);
              }
            }}>
              <ArrowDownToLine aria-hidden="true" /> {exporting ? "Preparing CSV…" : "Export filtered agenda"}
            </Button>
          ) : (
            <Button asChild>
              <a href={"/api/agenda.csv" + (query ? "?" + query : "")}>
                <ArrowDownToLine aria-hidden="true" /> Export filtered agenda
              </a>
            </Button>
          )
        )}
      />
      {exportError && <p role="alert">{exportError}</p>}

      <Dialog.Root open={sheet} onOpenChange={setSheet}>
        <Dialog.Trigger asChild>
          <button type="button" className="mobile-filter btn">
            <SlidersHorizontal size={15} aria-hidden="true" /> Agenda filters
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content aria-describedby={undefined} className="drawer">
            <div className="drawer-head">
              <Dialog.Title>Agenda filters</Dialog.Title>
              <Dialog.Close className="spotlight-close" aria-label="Close filters">
                <X size={15} />
              </Dialog.Close>
            </div>
            {filterControls}
            <div className="agenda-filter-note">{rankingNote}</div>
            {q.size > 0 && (
              <a className="filter-reset" href="/agenda" onClick={() => setSheet(false)}>
                <RotateCcw size={14} aria-hidden="true" /> Reset filters
              </a>
            )}
            <Dialog.Close asChild><Button>View agenda</Button></Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="filter-bar filter-bar-agenda" aria-label="Agenda filters">
        {filterControls}
        <div className="agenda-filter-note">
          {rankingNote}
          {q.size > 0 && (
            <a className="filter-reset" href="/agenda">
              <RotateCcw size={14} aria-hidden="true" /> Reset filters
            </a>
          )}
        </div>
      </div>

      {population && cohorts && (
        <>
          <div className="agenda-population" aria-label="Screening population" aria-live="polite">
            <span>Assessable <strong>{num.format(population.counts.assessable)}</strong></span>
            <span>Meets rule <strong>{num.format(population.counts.meets)}</strong> ({share(population.counts.meets, population.counts.assessable)} of assessable)</span>
            <span>Unable to assess <strong>{num.format(population.counts.unable)}</strong> ({share(population.counts.unable, population.population)} of observed)</span>
            <strong>{data ? `Showing ${num.format(total)} matched` : "Updating matched cases…"}</strong>
          </div>

          <div className="segmented-tabs agenda-cohorts" role="group" aria-label="Screening scope">
            {cohorts.map(({ label, count, target }) => (
              <button
                key={target}
                type="button"
                className="segmented-tab"
                aria-pressed={currentResult === target}
                onClick={() => change("result", target)}
              >
                {label} <span className="segmented-count">{num.format(count)}</span>
              </button>
            ))}
          </div>

        </>
      )}

      {current?.error ? (
        <ErrorState message={current.error} onRetry={() => setAttempt((a) => a + 1)} extra={<a href="/agenda">Reset filters</a>} />
      ) : !data ? (
        <LoadingState label="Loading LGU screening…" />
      ) : (
        <>
          {!selected ? (
            <EmptyState message="No LGUs match these filters." action={<a className="btn" href="/agenda">Reset filters</a>} />
          ) : (
            <div className="queue-inspector-grid">
              <div className="data-table-card">
                <div className="table-scroll" role="region" aria-label="Meeting agenda" tabIndex={0}>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">LGU</th>
                        <th scope="col" className="numeric">FY{year - 1} reported</th>
                        <th scope="col" className="numeric">FY{year} reported</th>
                        <th scope="col" className="numeric">{relativeSort ? orders[1] : "Program gap"}</th>
                        <th scope="col">Screening</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((row) => {
                        const gap = row["Program gap (PHP)"];
                        const ari = row["Gap / ARI (%)"];
                        const isSelected = row.case_id === selected.case_id;
                        return (
                          <tr key={row.case_id} className={isSelected ? "queue-row-selected" : undefined} onClick={() => selectRow(row)}>
                            <td>
                              <button
                                ref={(node) => {
                                  if (node) rowButtons.current.set(row.case_id, node);
                                  else rowButtons.current.delete(row.case_id);
                                }}
                                type="button"
                                className="case-link queue-case-button"
                                aria-pressed={isSelected}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  selectRow(row);
                                }}
                              >
                                {row["LGU NAME"]}
                              </button>
                              <small>{row.PROVINCE} · {row["LGU TYPE"]}</small>
                            </td>
                            <td className="numeric"><ReportedRate value={row["Earlier %"]} /></td>
                            <td className="numeric"><ReportedRate value={row["Latest %"]} /></td>
                            <td className="numeric">
                              <strong>{relativeSort ? rate(ari, 2) : gap == null ? "N/A" : compactPesos.format(gap)}</strong>
                              <small>{relativeSort
                                ? gap == null ? "Gap unavailable" : compactPesos.format(gap)
                                : ari == null ? "ARI unavailable" : `${rate(ari, 2)} of ARI`}
                              </small>
                            </td>
                            <td><ScreeningBadge result={row.Result} flags={row["Statutory flags"]} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="table-footer">
                  <span>
                    Showing {num.format((data.page - 1) * data.page_size + 1)}–
                    {num.format(Math.min(data.page * data.page_size, total))} of {num.format(total)} LGUs
                  </span>
                  <div className="pager">
                    <button type="button" className="btn btn-sm" disabled={data.page <= 1} onClick={() => change("page", String(data.page - 1))}>Previous</button>
                    <span>Page {data.page} of {totalPages}</span>
                    <button type="button" className="btn btn-sm" disabled={data.page >= totalPages} onClick={() => change("page", String(data.page + 1))}>Next</button>
                  </div>
                </div>
              </div>
              <aside className="surface queue-inspector" aria-label="Selected LGU">
                <h2>{selected["LGU NAME"]}</h2>
                <CasePreview row={selected} year={year} order={order} result={currentResult} />
              </aside>
              <Dialog.Root open={previewOpen} onOpenChange={setPreviewOpen}>
                <Dialog.Portal>
                  <Dialog.Overlay className="overlay" />
                  <Dialog.Content
                    className="drawer queue-inspector-dialog"
                    aria-describedby={undefined}
                    onCloseAutoFocus={(event) => {
                      event.preventDefault();
                      mobileOpener.current?.focus();
                    }}
                  >
                    <div className="drawer-head">
                      <Dialog.Title>{selected["LGU NAME"]}</Dialog.Title>
                      <Dialog.Close className="spotlight-close" aria-label="Close LGU preview"><X size={16} /></Dialog.Close>
                    </div>
                    <CasePreview row={selected} year={year} order={order} result={currentResult} />
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            </div>
          )}
        </>
      )}
    </section>
  );
}
