import { useEffect, useRef, useState, type FormEvent } from "react";
import BudgetMap, { amountColors, pesos, statusColors, type FiscalRecord, type MapData, type MapRow, type Metric } from "./BudgetMap";
import { navigate, useLocationState } from "./lib/router";
import "./budget-flow.css";

const endpoint = "/api/budget-flow";
const kinds = ["Province", "City", "Municipality", "Barangay", "All LGU types"];
const metrics: [Metric, string][] = [
  ["allotment", "Allotment"], ["release", "Release"], ["receipt", "Confirmed receipt"], ["status", "Compliance status"],
];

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
  memo: string;
  boundaries: string;
};
type Detail = Row & {
  source: string;
  finding: { rule: string; reason: string; office: string; due: string; reference: string } | null;
  transfers: (FiscalRecord & { sender_name: string; recipient_name: string })[];
  actions: { time: string; status: string; office: string; instruction: string; due: string | null; rationale: string; evidence: string }[];
};

async function read<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : `Request failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

function useData<T>(url: string, key = url) {
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    read<T>(url, { signal: controller.signal })
      .then((data) => setResult({ key, data }))
      .catch((error: Error) => {
        if (!controller.signal.aborted) setResult({ key, error: error.message });
      });
    return () => controller.abort();
  }, [url, key]);
  return result?.key === key ? result : undefined;
}

function Filter({ label, value, options, onChange, placeholder }: {
  label: string; value: string; options: string[]; onChange: (value: string) => void; placeholder?: string;
}) {
  return <label>{label}
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {placeholder && <option value="">{placeholder}</option>}
      {value && !options.includes(value) && <option>{value}</option>}
      {options.map((option) => <option key={option}>{option}</option>)}
    </select>
  </label>;
}

function MoneyRecord({ record }: { record: FiscalRecord | null }) {
  return record ? <>{pesos.format(record.centavos / 100)} · {record.date}<br />{record.reference}</> : <>No record</>;
}

function FollowUp({ detail, refresh }: { detail: Detail; refresh: () => void }) {
  const [status, setStatus] = useState("Evidence requested");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const token = useRef("");
  const closed = detail.actions[0]?.status === "Closed";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    token.current ||= crypto.randomUUID();
    setSaving(true);
    setMessage("");
    try {
      await read(`${endpoint}/lgu/${detail.id}/reviews`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, token: token.current, due: fields.due || null, status }),
      });
      form.reset();
      token.current = "";
      setStatus("Evidence requested");
      setMessage("Review saved.");
      refresh();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return <section className="budget-followup" aria-label="Budget Flow follow-up">
    <h3>Review follow-up</h3>
    {!closed && <form onSubmit={submit}>
      <fieldset disabled={saving}>
        <label>Action<select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option>Evidence requested</option><option>Follow-up assigned</option><option>Closed</option>
        </select></label>
        <label>Responsible office<input name="office" required /></label>
        {status === "Closed" ? <>
          <label>Closure rationale<input name="rationale" required /></label>
          <label>Redacted evidence reference<input name="evidence" required /></label>
        </> : <>
          <label>Requested record or next action<input name="instruction" required /></label>
          <label>Due date<input name="due" type="date" required /></label>
        </>}
        <button type="submit">{saving ? "Saving…" : "Save follow-up"}</button>
      </fieldset>
    </form>}
    {message && <p role="status">{message}</p>}
    {detail.actions.length > 0 && <ul className="budget-actions">
      {detail.actions.map((action, index) => <li key={index}>
        <strong>{action.status}</strong> · {action.office} · {action.time}
        <div>{action.instruction || action.rationale}{action.due && ` · Due ${action.due}`}</div>
        {action.evidence && <div>{action.evidence}</div>}
      </li>)}
    </ul>}
  </section>;
}

function LGUDetail({ detail, drill, refresh }: {
  detail: Detail; drill: (row: Row) => void; refresh: () => void;
}) {
  return <section className="budget-detail" id="budget-detail" aria-label="Selected LGU">
    <div className="budget-detail-heading">
      <div><p className="muted">{detail.kind} · {detail.region}</p><h2>{detail.name}</h2></div>
      {detail.kind !== "Barangay" && <button type="button" onClick={() => drill(detail)}>
        {detail.kind === "Province" ? "View municipalities" : "View barangays"}
      </button>}
    </div>
    <p>{[detail.province, detail.kind === "Barangay" && detail.locality, detail.psgc && `PSGC ${detail.psgc}`]
      .filter(Boolean).join(" · ")}</p>
    <dl className="budget-detail-grid">
      <div><dt>FY2026 NTA allotment</dt><dd>{pesos.format(detail.allotment)}<br />
        <a href={detail.source}>DBM workbook, {detail.sheet} row {detail.source_row}</a></dd></div>
      <div><dt>Documented release</dt><dd><MoneyRecord record={detail.release} /></dd></div>
      <div><dt>Confirmed receipt</dt><dd><MoneyRecord record={detail.receipt} /></dd></div>
      <div><dt>Reconciliation</dt><dd>{detail.reconciliation}
        {detail.release && <><br />Allotment less release {pesos.format((detail.allotment * 100 - detail.release.centavos) / 100)}</>}
        {detail.release && detail.receipt && <><br />Release less receipt {pesos.format((detail.release.centavos - detail.receipt.centavos) / 100)}</>}
      </dd></div>
    </dl>
    <h3>{detail.status}</h3>
    {detail.finding ? <p>{detail.finding.rule} · {detail.finding.reason}<br />
      {detail.finding.office} · Due {detail.finding.due} · {detail.finding.reference}</p> :
      <p>A compliance finding requires a documented rule, responsible office, deadline, and supporting record.</p>}
    {detail.transfers.length > 0 && <><h3>Documented inter-LGU transfers</h3><ul>
      {detail.transfers.map((transfer, index) => <li key={index}>
        {transfer.sender_name} → {transfer.recipient_name} · <MoneyRecord record={transfer} />
      </li>)}
    </ul></>}
    <FollowUp detail={detail} refresh={refresh} />
  </section>;
}

export default function BudgetFlow() {
  const { search } = useLocationState();
  const url = new URLSearchParams(search);
  const get = (key: string) => url.get(key) || "";
  const filters = new URLSearchParams();
  for (const field of ["year", "kind", "region", "province", "locality", "status", "search", "followup"]) {
    if (get(field)) filters.set(field, get(field));
  }
  const mapQuery = filters.toString();
  if (get("page")) filters.set("page", get("page"));
  const list = useData<List>(`${endpoint}?${filters}`);
  const map = useData<MapData>(`${endpoint}/map?${mapQuery}`);
  const selected = get("lgu");
  const [revision, setRevision] = useState(0);
  // A query string refreshes the detail after a successful review save.
  const detail = useData<Detail>(selected ? `${endpoint}/lgu/${encodeURIComponent(selected)}?revision=${revision}` : "", selected);
  const selectedMetric = get("metric");
  const metric: Metric = metrics.find(([key]) => key === selectedMetric)?.[0] || "allotment";
  const data = list?.data;
  const mapData = map?.data;
  const emptyOptions = { regions: [], provinces: [], localities: [] };
  const options = data?.options || emptyOptions;
  const selectedDetail = detail?.data;
  const kind = get("kind") || "Province";

  function change(values: Record<string, string>, reset = true, replace = false) {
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

  function drill(row: Row) {
    change({
      kind: row.kind === "Province" ? "Municipality" : "Barangay",
      region: row.region,
      province: row.geographic_province,
      locality: row.locality,
      search: "",
    });
  }

  const legend = metric === "status"
    ? Object.entries(statusColors).map(([label, color]) => [color, label])
    : amountColors;

  return <div className="budget-flow">
    <header className="budget-header">
      <div><h1>Budget Flow</h1><p>FY2026 National Tax Allotment · Philippines</p></div>
      {data && <a href={data.memo}>DBM final allotment memorandum</a>}
    </header>
    <p className="budget-context">NTA is released directly to each LGU. Use geography to browse recipients and open their records.</p>

    <div className="budget-filters" aria-label="Budget Flow filters">
      <Filter label="LGU type" value={kind} options={kinds} onChange={(kind) => change({ kind, locality: "" })} />
      <Filter label="Region" value={get("region")} options={options.regions}
        onChange={(region) => change({ region, province: "", locality: "" })} placeholder="All regions" />
      <Filter label="Province" value={get("province")} options={options.provinces}
        onChange={(province) => change({ province, locality: "" })} placeholder="All provinces and independent cities" />
      {kind === "Barangay" && <Filter label="City or municipality" value={get("locality")} options={options.localities}
        onChange={(locality) => change({ locality })} placeholder="All cities and municipalities" />}
      <Filter label="Compliance" value={get("status")} options={Object.keys(statusColors)}
        onChange={(status) => change({ status })} placeholder="All statuses" />
      <label>Search LGU<input type="search" value={get("search")}
        onChange={(event) => change({ search: event.target.value }, true, true)} placeholder="Name or PSGC" /></label>
    </div>

    <div className="budget-view-options">
      <label><input type="checkbox" checked={get("followup") === "true"}
        onChange={(event) => change({ followup: event.target.checked ? "true" : "" })} /> With review follow-up</label>
      {selectedDetail && <a href="#budget-detail">Open {selectedDetail.name} details</a>}
    </div>

    {list?.error && (
      <div className="panel" role="alert">
        <p>
          Budget Flow data could not be loaded ({list.error}). Check that the
          local server is running the latest backend build, then{" "}
          <button
            type="button"
            className="btn"
            onClick={() => setRevision((r) => r + 1)}
          >
            Retry
          </button>
        </p>
      </div>
    )}
    {data && <div className="budget-summary">
      <div><span>Allotment in selection</span><strong>{pesos.format(data.allotment)}</strong></div>
      <div><span>LGU records</span><strong>{data.total.toLocaleString()}</strong></div>
      <div><span>Confirmed non-compliance</span><strong>{(data.statuses["Confirmed non-compliance"] || 0).toLocaleString()}</strong></div>
      <div><span>Insufficient evidence</span><strong>{(data.statuses["Insufficient evidence"] || 0).toLocaleString()}</strong></div>
    </div>}

    <div className="budget-workspace">
      <section className="budget-surface" aria-label="Budget Flow map">
        <div className="budget-panel-heading">
          <h2>LGU map</h2>
          <label>Map shows<select value={metric} onChange={(event) => change({ metric: event.target.value }, false)}>
            {metrics.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
        </div>
        <ul className="budget-legend" aria-label="Map legend">
          {legend.map(([color, label]) => <li key={label}><i style={{ backgroundColor: color }} />{label}</li>)}
        </ul>
        {mapData?.features.length ? <BudgetMap data={mapData} metric={metric} selected={selected}
          onSelect={(lgu, page) => change({ lgu, page: String(page) }, false)} /> : <div className="budget-map-placeholder" role="status">
          {map?.error ? "Boundaries are unavailable. Select an LGU in the table." :
            mapData?.needs_locality ? "Choose a region and a city or municipality to map its barangays." :
            mapData?.needs_kind ? "Choose one LGU type to see its boundaries." :
            mapData ? "No matched boundaries for these filters." : "Loading boundaries…"}
        </div>}
        {data && <p className="budget-map-note muted">{data.unmapped.toLocaleString()} records without a matched boundary ·{" "}
          <a href={data.boundaries}>PSGC 3Q 2026 boundaries</a></p>}
      </section>

      <section className="budget-surface" aria-label="Budget Flow table">
        <div className="budget-panel-heading"><h2>LGU breakdown</h2></div>
        {!list ? <p className="budget-map-note" role="status">Loading allotments…</p> : data && <>
          <div className="budget-table-wrap">
            <table className="budget-table">
              <thead><tr><th scope="col">LGU</th><th scope="col">Allotment</th><th scope="col">Released</th>
                <th scope="col">Received</th><th scope="col">Compliance</th></tr></thead>
              <tbody>
                {data.rows.map((row) => <tr key={row.id} className={row.id === selected ? "budget-selected" : ""}>
                  <th scope="row"><button type="button" aria-pressed={row.id === selected}
                    onClick={() => change({ lgu: row.id }, false)}>{row.name}</button>
                    <small>{row.kind === "Barangay" ? `${row.locality}, ${row.province}` : row.kind === "Province" ?
                      row.region : row.geographic_province || row.region}</small></th>
                  <td>{pesos.format(row.allotment)}</td>
                  <td>{row.release ? pesos.format(row.release.centavos / 100) : "—"}</td>
                  <td>{row.receipt ? pesos.format(row.receipt.centavos / 100) : "—"}</td>
                  <td>{row.status}</td>
                </tr>)}
                {!data.rows.length && <tr><td colSpan={5}>No LGU records match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="budget-pagination">
            <button type="button" disabled={data.page <= 1}
              onClick={() => change({ page: String(data.page - 1) }, false)}>Previous</button>
            <span>Page {data.page} of {Math.max(1, Math.ceil(data.total / data.page_size))}</span>
            <button type="button" disabled={data.page * data.page_size >= data.total}
              onClick={() => change({ page: String(data.page + 1) }, false)}>Next</button>
          </div>
        </>}
      </section>
    </div>
    {detail?.error && <p role="alert">{detail.error}</p>}
    {selected && !detail && <p role="status">Loading LGU detail…</p>}
    {selectedDetail && <LGUDetail key={selected} detail={selectedDetail} drill={drill}
      refresh={() => setRevision((value) => value + 1)} />}
  </div>;
}
