import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowDownToLine,
  ArrowUpRight,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { navigate, rememberAgenda, useLocationState } from "./lib/router";

type Row = Record<string, string | number | null>;
type ReviewProgress = {
  total: number;
  awaiting: number;
  evidence_requested: number;
  followup_assigned: number;
  closed: number;
  actioned: number;
};
interface AgendaData {
  rows: Row[];
  counts: { assessable: number; meets: number; unable: number };
  review_progress: ReviewProgress;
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
const statuses = [
  "Awaiting review",
  "Evidence requested",
  "Follow-up assigned",
  "Closed",
];
const orders = ["Program gap (PHP)", "Gap / ARI (%)", "LGU name"];
const num = new Intl.NumberFormat("en-PH");
const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});
const rate = (value: Row[string]) =>
  value == null ? "N/A" : Number(value).toFixed(1) + "%";

function resultBadgeClass(result: Row[string]) {
  if (result === "Meets review rule") return "badge badge-warn";
  if (result === "Does not meet review rule") return "badge badge-ok";
  return "badge badge-neutral";
}

function statusBadgeClass(status: Row[string]) {
  if (status === "Closed") return "badge badge-ok";
  if (status === "Evidence requested" || status === "Follow-up assigned")
    return "badge badge-info";
  return "badge badge-neutral";
}

function RateMeter({ value }: { value: Row[string] }) {
  if (value == null) return null;
  const pct = Number(value);
  const clamped = Math.min(100, Math.max(0, pct));
  const below = pct < 50;
  return (
    <div className="micro-meter" aria-hidden="true">
      <div
        className={
          below
            ? "micro-meter-fill micro-meter-warn"
            : "micro-meter-fill micro-meter-ok"
        }
        style={{ width: `${clamped}%` }}
      />
      <div className="micro-meter-cutoff" />
    </div>
  );
}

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
        if (!r.ok) throw Error("The agenda could not be loaded.");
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
    if (key !== "page") next.delete("page");
    if (key === "result") next.delete("decline");
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "region") next.delete("province");
    const url = next.size ? "?" + next : "";
    navigate("/agenda" + url);
  }

  function focusAwaiting() {
    const next = new URLSearchParams(search);
    next.delete("page");
    next.delete("decline");
    next.set("result", results[0]);
    next.set("status", "Awaiting review");
    navigate("/agenda?" + next);
  }

  function toggleDeclines() {
    const next = new URLSearchParams(search);
    next.delete("page");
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

  const filters = (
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
      {select("status", "Review status", statuses, "", "All statuses")}
      {select("sort", "Order by", orders, orders[0])}
      {q.size > 0 && (
        <a className="filter-reset" href="/agenda">
          <RotateCcw size={14} aria-hidden="true" /> Reset filters
        </a>
      )}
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
    ["status", "Status"],
    ["q", "Search"],
  ] as const) {
    const val = q.get(key);
    if (val) activeChips.push({ key, label, value: val });
  }

  const rp = data?.review_progress;
  const closedPct = rp && rp.total > 0 ? (100 * rp.closed) / rp.total : 0;
  const activePct =
    rp && rp.total > 0
      ? (100 * (rp.evidence_requested + rp.followup_assigned)) / rp.total
      : 0;

  return (
    <div className="agenda-layout">
      <aside className="filter-rail">
        <h2>
          <SlidersHorizontal size={17} aria-hidden="true" />
          Agenda filters
        </h2>
        {filters}
      </aside>
      <section className="agenda-body">
        <div className="title-row agenda-head">
          <div>
            <h1>Review queue</h1>
            <p className="period">
              FY{year - 1}–FY{year}
              {data && (
                <>
                  <span>·</span>
                  {num.format(data.population)} LGUs in scope
                </>
              )}
              {year === 2025 && (
                <>
                  <span>·</span>Preliminary
                </>
              )}
            </p>
          </div>
          {ready && (
            <Button asChild>
              <a href={"/api/agenda.csv" + search}>
                <ArrowDownToLine aria-hidden="true" /> Export CSV
              </a>
            </Button>
          )}
        </div>
        <p><a href="/budget-flow?kind=All+LGU+types&followup=true">View Budget Flow follow-ups</a></p>
        <Dialog.Root open={sheet} onOpenChange={setSheet}>
          <Dialog.Trigger asChild>
            <button type="button" className="mobile-filter btn">
              <SlidersHorizontal size={16} aria-hidden="true" /> Agenda filters
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="overlay" />
            <Dialog.Content aria-describedby={undefined} className="drawer">
              <div className="title-row">
                <Dialog.Title>Agenda filters</Dialog.Title>
                <Dialog.Close aria-label="Close filters">
                  <X />
                </Dialog.Close>
              </div>
              {filters}
              <Dialog.Close asChild>
                <Button>View agenda</Button>
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        {error ? (
          <div className="panel" role="alert">
            <p>
              {error}{" "}
              <button className="btn" onClick={() => setAttempt(attempt + 1)}>
                Retry
              </button>{" "}
              · <a href="/agenda">Reset filters</a>
            </p>
          </div>
        ) : !data || !ready ? (
          <div className="loading-shell" role="status">
            <div className="skeleton skeleton-row" />
            <p className="muted">Loading agenda…</p>
          </div>
        ) : (
          <>
            <div className="queue-bar" aria-label="Queue scope and progress">
              <div className="scope-pills" role="group" aria-label="Screening scope">
                {[
                  {
                    n: data.counts.meets,
                    label: "Flagged",
                    target: "Meets review rule",
                    active:
                      q.get("decline") !== "true" &&
                      currentResult === "Meets review rule",
                  },
                  {
                    n: data.counts.assessable,
                    label: "All assessable",
                    target: "All results",
                    active:
                      q.get("decline") !== "true" &&
                      currentResult === "All results",
                  },
                  {
                    n: data.counts.unable,
                    label: "Exceptions",
                    target: "Unable to assess",
                    active:
                      q.get("decline") !== "true" &&
                      currentResult === "Unable to assess",
                  },
                ].map(({ n, label, target, active }) => (
                  <button
                    key={label}
                    type="button"
                    className={active ? "scope-pill is-active" : "scope-pill"}
                    aria-pressed={active}
                    onClick={() => change("result", target)}
                  >
                    <span>{label}</span>
                    <b>{num.format(Number(n))}</b>
                  </button>
                ))}
                {typeof data.decline_count === "number" &&
                  data.decline_count > 0 && (
                    <button
                      type="button"
                      className={
                        q.get("decline") === "true"
                          ? "scope-pill is-active"
                          : "scope-pill"
                      }
                      aria-pressed={q.get("decline") === "true"}
                      onClick={toggleDeclines}
                    >
                      <span>Sharp declines</span>
                      <b>{num.format(data.decline_count)}</b>
                    </button>
                  )}
              </div>

              {rp && rp.total > 0 && (
                <div className="queue-progress">
                  <div className="queue-progress-meta">
                    <span>
                      <b>{num.format(rp.actioned)}</b> / {num.format(rp.total)}{" "}
                      actioned
                    </span>
                    <div className="triage-bar queue-mini-bar" aria-hidden="true">
                      <div
                        className="triage-bar-closed"
                        style={{ width: `${closedPct}%` }}
                      />
                      <div
                        className="triage-bar-active"
                        style={{ width: `${activePct}%` }}
                      />
                    </div>
                  </div>
                  {rp.awaiting > 0 && q.get("status") !== "Awaiting review" && (
                    <button
                      type="button"
                      className="btn queue-awaiting-btn"
                      onClick={focusAwaiting}
                    >
                      Awaiting ({num.format(rp.awaiting)})
                    </button>
                  )}
                </div>
              )}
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

            <div className="title-row list-head">
              <h2>
                {q.get("decline") === "true"
                  ? "Sharp single-year declines"
                  : currentResult === "Meets review rule"
                    ? "Flagged LGUs (<50% both years)"
                    : currentResult === "Unable to assess"
                      ? "Filing exceptions"
                      : "All assessable LGUs"}
              </h2>
              <span>{num.format(data.total)} LGUs</span>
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
                    {(currentResult !== "Meets review rule" ||
                      q.get("decline") === "true") && <th>Screening</th>}
                    <th>Review status</th>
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
                          {r.PROVINCE} · {r["LGU TYPE"]}
                        </small>
                      </td>
                      <td className="numeric">
                        {rate(r["Earlier %"])}
                        <RateMeter value={r["Earlier %"]} />
                      </td>
                      <td className="numeric">
                        {rate(r["Latest %"])}
                        <RateMeter value={r["Latest %"]} />
                      </td>
                      <td className="numeric">
                        {r["Program gap (PHP)"] == null
                          ? "N/A"
                          : pesos.format(Number(r["Program gap (PHP)"]))}
                        <small>
                          {r["Gap / ARI (%)"] == null
                            ? "ARI unavailable"
                            : Number(r["Gap / ARI (%)"]).toFixed(2) +
                              "% of ARI"}
                        </small>
                      </td>
                      {(currentResult !== "Meets review rule" ||
                        q.get("decline") === "true") && (
                        <td>
                          <span className={resultBadgeClass(r.Result)}>
                            {r.Result}
                          </span>
                          {r.Result === "Unable to assess" && (
                            <small>{r.Reason}</small>
                          )}
                        </td>
                      )}
                      <td>
                        <span className={statusBadgeClass(r["Review status"])}>
                          {r["Review status"]}
                        </span>
                        {r.Office && <small>{r.Office}</small>}
                        {r["Next action"] && <small>{r["Next action"]}</small>}
                        {r["Due date"] && <small>Due {r["Due date"]}</small>}
                        {r.Demo && <small>{r.Demo}</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.total === 0 ? (
              <div className="panel">
                <p>No LGUs match these filters.</p>
                {q.size > 0 && (
                  <a className="btn" href="/agenda">
                    Reset filters
                  </a>
                )}
              </div>
            ) : (
              <div className="pager">
                <button
                  className="btn"
                  disabled={page <= 1}
                  onClick={() => change("page", String(page - 1))}
                >
                  Previous
                </button>
                <span>
                  Page {page} of {Math.ceil(data.total / data.page_size)}
                </span>
                <button
                  className="btn"
                  disabled={page * data.page_size >= data.total}
                  onClick={() => change("page", String(page + 1))}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
