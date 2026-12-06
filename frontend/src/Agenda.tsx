import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { BarChart } from "@mui/x-charts/BarChart";
import { PieChart } from "@mui/x-charts/PieChart";
import {
  ArrowDownToLine,
  ArrowUpRight,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { PageHeader } from "./components/ui/PageHeader";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "./components/ui/StatePanel";
import { ScreeningBadge } from "./components/ui/StatusBadge";
import { UtilMeter } from "./components/ui/UtilMeter";
import { navigate, rememberAgenda, useLocationState } from "./lib/router";

type Row = Record<string, string | number | null>;
interface AgendaData {
  rows: Row[];
  counts: { assessable: number; meets: number; unable: number };
  decline_count?: number;
  total: number;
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

const results = [
  "Meets review rule",
  "Does not meet review rule",
  "Unable to assess",
  "All results",
];
const orders = ["Program gap (PHP)", "Gap / ARI (%)", "LGU name"];
const num = new Intl.NumberFormat("en-PH");
const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});
const compactPesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 1,
});
const rate = (value: Row[string]) =>
  value == null ? "N/A" : Number(value).toFixed(1) + "%";

export default function Agenda() {
  const { search } = useLocationState();
  const [response, setResponse] = useState<{
    query: string;
    data: AgendaData;
  }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState(false);

  const q = new URLSearchParams(search);
  q.delete("status");
  const year = Number(q.get("year") || 2024);
  const currentResult = q.get("result") ?? results[0];
  const [searchInput, setSearchInput] = useState(() => q.get("q") ?? "");

  useEffect(() => {
    setSearchInput(new URLSearchParams(search).get("q") ?? "");
    rememberAgenda(search);
  }, [search]);

  useEffect(() => {
    try {
      sessionStorage.setItem("suri:year", String(year));
    } catch {
      // Ignore storage unavailability.
    }
  }, [year]);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch("/api/agenda" + search, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error("LGU screening could not be loaded.");
        return r.json() as Promise<AgendaData>;
      })
      .then((data) => {
        if (!controller.signal.aborted) setResponse({ query: search, data });
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [search, attempt]);

  const data = response?.data;
  const ready = response?.query === search && !error;
  const page = data?.page ?? Number(q.get("page") || 1);

  function change(key: string, value: string) {
    const next = new URLSearchParams(search);
    next.delete("status");
    if (key !== "page") next.delete("page");
    if (key === "result") next.delete("decline");
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "region") next.delete("province");
    const url = next.size ? "?" + next : "";
    navigate("/agenda" + url);
  }

  function toggleDeclines() {
    const next = new URLSearchParams(search);
    next.delete("page");
    next.delete("status");
    if (next.get("decline") === "true") {
      next.delete("decline");
    } else {
      next.set("decline", "true");
      next.delete("result");
    }
    const url = next.size ? "?" + next : "";
    navigate("/agenda" + url);
  }

  const select = (
    key: string,
    label: string,
    values: (string | number)[],
    initial: string,
    all?: string,
  ) => (
    <label className="field" key={key}>
      {label}
      <select
        aria-label={label}
        value={q.get(key) ?? initial}
        onChange={(e) => change(key, e.target.value)}
      >
        {all && <option value="">{all}</option>}
        {values.map((v) => (
          <option key={v} value={v}>
            {key === "year" ? "FY" + (Number(v) - 1) + "–FY" + v : v}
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
          value={searchInput}
          onChange={(e) => {
            const val = e.target.value;
            setSearchInput(val);
            change("q", val);
          }}
        />
      </label>
      {select("year", "Review period", data?.options.years ?? [year], "2024")}
      {select(
        "region",
        "Region",
        data?.options.regions ?? [],
        "",
        "All regions",
      )}
      {select(
        "province",
        "Province",
        data?.options.provinces ?? [],
        "",
        "All provinces",
      )}
      {select(
        "lgu_type",
        "LGU type",
        data?.options.types ?? [],
        "",
        "All types",
      )}
      {select("result", "Screening result", results, results[0])}
      {select("sort", "Order by", orders, orders[0])}
    </>
  );

  const activeChips: { key: string; label: string; value: string }[] = [];
  if (q.get("decline") === "true") {
    activeChips.push({
      key: "decline",
      label: "Queue",
      value: "Sharp single-year declines (<50% latest)",
    });
  }
  for (const [key, label] of [
    ["region", "Region"],
    ["province", "Province"],
    ["lgu_type", "Type"],
    ["q", "Search"],
  ] as const) {
    const val = q.get(key);
    if (val) activeChips.push({ key, label, value: val });
  }

  const showScreeningCol =
    currentResult !== "Meets review rule" || q.get("decline") === "true";

  const queueTitle =
    q.get("decline") === "true"
      ? "Sharp single-year declines"
      : currentResult === "Meets review rule"
        ? "Flagged LGUs (<50% both years)"
        : currentResult === "Unable to assess"
          ? "Filing exceptions"
          : currentResult === "Does not meet review rule"
            ? "LGUs outside review rule"
            : "All assessable & observed LGUs";

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.page_size))
    : 1;

  const agendaMix = data
    ? [
        {
          id: "meets",
          label: "Flagged (<50% both)",
          value: data.counts.meets,
          color: "#d97706",
          target: "Meets review rule",
        },
        {
          id: "clear",
          label: "Outside rule",
          value: Math.max(0, data.counts.assessable - data.counts.meets),
          color: "#cbd5e1",
          target: "Does not meet review rule",
        },
        {
          id: "unable",
          label: "Exceptions",
          value: data.counts.unable,
          color: "#0f766e",
          target: "Unable to assess",
        },
      ]
    : [];
  const agendaPop = data?.population || 0;

  const gapRows = (data?.rows ?? [])
    .filter(
      (r) =>
        typeof r["Program gap (PHP)"] === "number" &&
        Number(r["Program gap (PHP)"]) > 0,
    )
    .slice(0, 6);

  const nameCounts = new Map<string, number>();
  for (const r of gapRows) {
    const key = String(r["LGU NAME"] ?? "");
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }
  const gapBarLabels = gapRows.map((r) => {
    const base = String(r["LGU NAME"] ?? "");
    return (nameCounts.get(base) ?? 0) > 1
      ? `${base} (${String(r.PROVINCE ?? "")})`
      : base;
  });

  const typeCounts = new Map<string, number>();
  if (gapRows.length === 0 && data?.rows.length) {
    for (const r of data.rows) {
      const k = String(r["LGU TYPE"] ?? r.REGION ?? "Unknown");
      typeCounts.set(k, (typeCounts.get(k) ?? 0) + 1);
    }
  }
  const typeEntries = Array.from(typeCounts.entries()).sort(
    (a, b) => b[1] - a[1],
  );

  return (
    <section aria-label="LGU screening">
      <PageHeader
        title="LGU screening"
        subtitle={
          <>
            <span>FY{year - 1}–FY{year}</span>
            {data && (
              <>
                <span>·</span>
                <span>{num.format(data.population)} LGUs in scope</span>
              </>
            )}
          </>
        }
        badge={
          year === 2025 ? (
            <span className="badge badge-info">Preliminary</span>
          ) : undefined
        }
        actions={
          <>
            {ready && (
              <Button asChild>
                <a href={"/api/agenda.csv" + search}>
                  <ArrowDownToLine aria-hidden="true" /> Export filtered agenda
                </a>
              </Button>
            )}
          </>
        }
      />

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
              <Dialog.Close
                className="spotlight-close"
                aria-label="Close filters"
              >
                <X size={15} />
              </Dialog.Close>
            </div>
            {filterControls}
            {q.size > 0 && (
              <a
                className="filter-reset"
                href="/agenda"
                onClick={() => setSheet(false)}
              >
                <RotateCcw size={14} aria-hidden="true" /> Reset filters
              </a>
            )}
            <Dialog.Close asChild>
              <Button>View agenda</Button>
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="filter-bar filter-bar-agenda" aria-label="Agenda filters">
        {filterControls}
        {q.size > 0 && (
          <div className="filter-bar-actions">
            <a className="filter-reset" href="/agenda">
              <RotateCcw size={14} aria-hidden="true" /> Reset filters
            </a>
          </div>
        )}
      </div>

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => setAttempt(attempt + 1)}
          extra={<a href="/agenda">Reset filters</a>}
        />
      ) : !data || !ready ? (
        <LoadingState label="Loading LGU screening…" />
      ) : (
        <>
          <div className="visual-card-grid" aria-label="Agenda visual summary">
            <section className="visual-card">
              <div className="visual-card-head">
                <h2>Screening mix</h2>
                <span className="visual-card-meta">
                  {num.format(data.population)} in scope · click slice to filter
                </span>
              </div>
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
                        data: agendaMix.filter((item) => item.value > 0),
                        innerRadius: 30,
                        outerRadius: 52,
                        paddingAngle: 2,
                        cornerRadius: 3,
                        highlightScope: { fade: "global", highlight: "item" },
                      },
                    ]}
                    onItemClick={(_, item) => {
                      const activeSlices = agendaMix.filter(
                        (slice) => slice.value > 0,
                      );
                      const chosen = activeSlices[item.dataIndex];
                      if (chosen) change("result", chosen.target);
                    }}
                  />
                </div>
                <ul className="visual-donut-legend">
                  {agendaMix.map((item) => (
                    <li key={item.id}>
                      <span
                        className="visual-legend-dot"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.label}</span>
                      <strong>
                        {num.format(item.value)} (
                        {agendaPop
                          ? ((100 * item.value) / agendaPop).toFixed(1)
                          : "0.0"}
                        %)
                      </strong>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="visual-card">
              <div className="visual-card-head">
                <h2>
                  {gapRows.length > 0
                    ? "Top gaps in view"
                    : "Current view breakdown"}
                </h2>
                <span className="visual-card-meta">
                  {gapRows.length > 0
                    ? "Click bar to open LGU brief"
                    : "Visible rows by LGU type"}
                </span>
              </div>
              {gapRows.length > 0 ? (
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
                        data: gapBarLabels,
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
                        data: gapRows.map((r) =>
                          Number(r["Program gap (PHP)"] ?? 0),
                        ),
                        label: "Program gap",
                        color: "#1d4ed8",
                        valueFormatter: (v) =>
                          v == null ? "N/A" : pesos.format(v),
                      },
                    ]}
                    onItemClick={(_, item) => {
                      const row = gapRows[item.dataIndex];
                      if (row) {
                        navigate(
                          "/brief?id=" +
                            encodeURIComponent(String(row.case_id)),
                        );
                      }
                    }}
                  />
                </div>
              ) : typeEntries.length > 0 ? (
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
                        data: typeEntries.map(([label]) => label),
                        width: 112,
                      },
                    ]}
                    xAxis={[{ min: 0 }]}
                    series={[
                      {
                        data: typeEntries.map(([, n]) => n),
                        label: "Visible rows",
                        color: "#0f766e",
                      },
                    ]}
                  />
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
                  No rows in current filter view.
                </p>
              )}
            </section>
          </div>

          <div className="queue-bar" aria-label="Queue scope and progress">
            <div
              className="segmented-tabs"
              role="group"
              aria-label="Screening scope"
            >
              {[
                {
                  metric: "meets",
                  n: data.counts.meets,
                  label: "Flagged",
                  target: "Meets review rule",
                  active:
                    q.get("decline") !== "true" &&
                    currentResult === "Meets review rule",
                },
                {
                  metric: "assessable",
                  n: data.counts.assessable,
                  label: "All assessable",
                  target: "All results",
                  active:
                    q.get("decline") !== "true" &&
                    currentResult === "All results",
                },
                {
                  metric: "unable",
                  n: data.counts.unable,
                  label: "Exceptions",
                  target: "Unable to assess",
                  active:
                    q.get("decline") !== "true" &&
                    currentResult === "Unable to assess",
                },
              ].map(({ metric, n, label, target, active }) => (
                <button
                  key={label}
                  type="button"
                  data-metric={metric}
                  className={
                    active ? "segmented-tab is-active" : "segmented-tab"
                  }
                  aria-pressed={active}
                  onClick={() => change("result", target)}
                >
                  <span>{label}</span>
                  <span className="segmented-count">
                    {num.format(Number(n))}
                  </span>
                </button>
              ))}
              {typeof data.decline_count === "number" &&
                data.decline_count > 0 && (
                  <button
                    type="button"
                    data-metric="declines"
                    className={
                      q.get("decline") === "true"
                        ? "segmented-tab is-active"
                        : "segmented-tab"
                    }
                    aria-pressed={q.get("decline") === "true"}
                    onClick={toggleDeclines}
                  >
                    <span>Sharp declines</span>
                    <span className="segmented-count">
                      {num.format(data.decline_count)}
                    </span>
                  </button>
                )}
            </div>

          </div>

          {activeChips.length > 0 && (
            <div className="chip-row" aria-label="Active filters">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  className="chip"
                  onClick={() => change(chip.key, "")}
                >
                  {chip.label}: {chip.value} <X size={13} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {data.total === 0 ? (
            <EmptyState
              message="No LGUs match these filters."
              action={
                q.size > 0 ? (
                  <a className="btn" href="/agenda">
                    Reset filters
                  </a>
                ) : undefined
              }
            />
          ) : (
            <div className="data-table-card">
              <div className="data-table-head">
                <h2>{queueTitle}</h2>
                <span className="data-table-meta">
                  {num.format(data.total)} LGUs
                </span>
              </div>

              <div
                className="table-scroll"
                role="region"
                aria-label="Meeting agenda"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>LGU</th>
                      <th className="numeric">FY{year - 1} spent</th>
                      <th className="numeric">FY{year} spent</th>
                      <th className="numeric">Program gap</th>
                      {showScreeningCol && <th>Screening</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={String(r.case_id)}>
                        <td>
                          <a
                            className="case-link"
                            href={
                              "/brief?id=" + encodeURIComponent(String(r.case_id))
                            }
                          >
                            {r["LGU NAME"]}
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </a>
                          <small>
                            {r.PROVINCE} · {r.REGION} · {r["LGU TYPE"]}
                          </small>
                        </td>
                        <td className="numeric">
                          {rate(r["Earlier %"])}
                          <UtilMeter
                            pct={
                              r["Earlier %"] == null
                                ? null
                                : Number(r["Earlier %"])
                            }
                          />
                        </td>
                        <td className="numeric">
                          {rate(r["Latest %"])}
                          <UtilMeter
                            pct={
                              r["Latest %"] == null
                                ? null
                                : Number(r["Latest %"])
                            }
                          />
                        </td>
                        <td className="numeric">
                          <strong>
                            {r["Program gap (PHP)"] == null
                              ? "N/A"
                              : pesos.format(Number(r["Program gap (PHP)"]))}
                          </strong>
                          <small>
                            {r["Gap / ARI (%)"] == null
                              ? "ARI unavailable"
                              : Number(r["Gap / ARI (%)"]).toFixed(2) +
                                "% of ARI"}
                          </small>
                          {!showScreeningCol &&
                            r["Statutory flags"] &&
                            String(r["Statutory flags"])
                              .split("; ")
                              .map((flag) => (
                                <small key={flag}>{flag}</small>
                              ))}
                        </td>
                        {showScreeningCol && (
                          <td>
                            <ScreeningBadge
                              result={r.Result}
                              flags={r["Statutory flags"]}
                            />
                            {r.Result === "Unable to assess" && r.Reason && (
                              <small
                                title={String(r.Reason)}
                                style={{
                                  display: "-webkit-box",
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: "vertical",
                                  overflow: "hidden",
                                  maxWidth: "28ch",
                                }}
                              >
                                {r.Reason}
                              </small>
                            )}
                            {r["Statutory flags"] &&
                              String(r["Statutory flags"])
                                .split("; ")
                                .map((flag) => (
                                  <small key={flag}>{flag}</small>
                                ))}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="table-footer">
                <span>
                  Showing {(page - 1) * data.page_size + 1}–
                  {Math.min(page * data.page_size, data.total)} of{" "}
                  {num.format(data.total)} LGUs
                </span>
                <div className="pager">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={page <= 1}
                    onClick={() => change("page", String(page - 1))}
                  >
                    Previous
                  </button>
                  <span>
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={page * data.page_size >= data.total}
                    onClick={() => change("page", String(page + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
