import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GitCompareArrows,
  Printer,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { lastAgendaHref } from "./lib/router";
import "./brief.css";

type Cell = string | number | null;
type Row = Record<string, Cell>;
type Action = {
  time: string;
  status: string;
  office: string;
  instruction: string | null;
  due: string | null;
  rationale: string | null;
  evidence: string | null;
  demo: boolean | number;
  referral_basis?: string | null;
  finding_category?: string | null;
  council_action?: string | null;
  evidence_checklist?: string | null;
};
type SpellingMatch = {
  region: string;
  province: string;
  lgu_type: string;
  earlier_name: string;
  latest_name: string;
  earlier_case_id: string;
  latest_case_id: string;
  earlier_pct: number | null;
  latest_pct: number | null;
  latest_gap: number | null;
  both_below_50: boolean;
};
type ReviewOptions = {
  finding_categories: string[];
  council_actions: string[];
  evidence_items: string[];
};
type TriageMeta = {
  position: number | null;
  total_flagged: number;
  actioned_count: number;
  prev_id: string | null;
  next_id: string | null;
  next_awaiting_id: string | null;
};
type FiscalBrief = {
  row: Row;
  year: number;
  is_sharp_decline?: boolean;
  spelling_match?: SpellingMatch | null;
  figures: Row[];
  sources: string[];
  income_sources: string[];
  notes: string[];
  question: string;
  records: string;
  context: string;
  prior_context: string;
  history: Row[];
  actions: Action[];
  triage?: TriageMeta;
  review_options?: ReviewOptions;
};

const meets = "Meets review rule";
const decisions = ["Evidence requested", "Follow-up assigned", "Closed"];
const fiscalColumns = [
  "FY",
  "Component",
  "Appropriated",
  "Reported spent",
  "Utilization",
  "Gap",
];
const number = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 });
const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 2,
});

function daysFromNow(days: number): string {
  const target = new Date();
  target.setDate(target.getDate() + days);
  return target.toISOString().slice(0, 10);
}

function resultBadgeClass(result: Cell) {
  if (result === meets) return "badge badge-warn";
  if (result === "Does not meet review rule") return "badge badge-ok";
  return "badge badge-neutral";
}

function statusBadgeClass(status: string) {
  if (status === "Closed") return "badge badge-ok";
  if (status === "Evidence requested" || status === "Follow-up assigned")
    return "badge badge-info";
  return "badge badge-neutral";
}

async function readBrief(
  id: string,
  signal?: AbortSignal,
): Promise<FiscalBrief> {
  const response = await fetch("/api/brief?" + new URLSearchParams({ id }), {
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? "This filing could not be found."
        : "The fiscal brief could not be loaded.",
    );
  return response.json();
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
    <div
      className="brief-table-scroll"
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table aria-label={label}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col} scope="col">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((col) => (
                <td key={col}>
                  {typeof row[col] === "number" && col !== "FY"
                    ? number.format(row[col] as number)
                    : (row[col] ?? "N/A")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LifecycleStepper({
  currentStatus,
  actions,
}: {
  currentStatus: string;
  actions: Action[];
}) {
  const completedStatuses = new Set(actions.map((a) => a.status));
  const stages = [
    "Flagged",
    "Evidence requested",
    "Follow-up assigned",
    "Closed",
  ];
  const currentIdx =
    currentStatus === "Closed"
      ? 3
      : currentStatus === "Follow-up assigned"
        ? 2
        : currentStatus === "Evidence requested"
          ? 1
          : 0;

  return (
    <ol className="brief-stepper" aria-label="Case lifecycle">
      {stages.map((stage, idx) => {
        const done =
          idx === 0 ||
          completedStatuses.has(stage) ||
          (currentStatus === "Closed" && idx <= 3);
        const active = idx === currentIdx;
        return (
          <li
            key={stage}
            className={
              active
                ? "brief-step brief-step-active"
                : done
                  ? "brief-step brief-step-done"
                  : "brief-step"
            }
          >
            <span className="brief-step-dot" aria-hidden="true">
              {done ? <CheckCircle2 size={14} /> : <span>{idx + 1}</span>}
            </span>
            <span>{stage}</span>
          </li>
        );
      })}
    </ol>
  );
}

function parseChecklist(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

function ReviewHistory({ actions }: { actions: Action[] }) {
  if (!actions.length) return null;
  return (
    <section aria-label="Reviewer-entered history" className="brief-history">
      <h3>Review history</h3>
      <ol>
        {actions.map((action, index) => {
          const checkedItems = parseChecklist(action.evidence_checklist);
          return (
            <li key={index}>
              <div className="brief-history-heading">
                <span className={statusBadgeClass(action.status)}>
                  {action.status}
                </span>
                <span>{action.time} UTC</span>
              </div>
              <p className="brief-history-office">
                <strong>{action.office}</strong>
                {action.referral_basis &&
                  !action.referral_basis.startsWith("Recurring") && (
                    <span className="badge badge-info">
                      {action.referral_basis}
                    </span>
                  )}
                {action.demo ? (
                  <span className="badge badge-neutral">
                    Illustrative demo entry
                  </span>
                ) : null}
              </p>
              {action.instruction && (
                <p>
                  {action.instruction}
                  {action.due && (
                    <span className="brief-due-tag">Due {action.due}</span>
                  )}
                </p>
              )}
              {action.finding_category && (
                <p>
                  <b>Evidence established</b> · {action.finding_category}
                </p>
              )}
              {action.council_action && (
                <p>
                  <b>Council action chosen</b> · {action.council_action}
                </p>
              )}
              {checkedItems.length > 0 && (
                <p className="brief-checked-tags">
                  <b>Records verified</b> ·{" "}
                  {checkedItems.map((item) => (
                    <span key={item} className="badge badge-neutral">
                      {item}
                    </span>
                  ))}
                </p>
              )}
              {action.rationale && (
                <p>
                  <b>
                    {action.status === "Closed"
                      ? "Closure rationale"
                      : "Local notes"}
                  </b>{" "}
                  · {action.rationale}
                </p>
              )}
              {action.evidence && (
                <p>
                  <b>Redacted evidence reference</b> · {action.evidence}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ReviewForm({
  id,
  referralBasis,
  options,
  onSaved,
}: {
  id: string;
  referralBasis: string;
  options?: ReviewOptions;
  onSaved: (brief: FiscalBrief) => void;
}) {
  const [decision, setDecision] = useState(decisions[0]);
  const [office, setOffice] = useState("");
  const [instruction, setInstruction] = useState("");
  const [due, setDue] = useState("");
  const [rationale, setRationale] = useState("");
  const [evidence, setEvidence] = useState("");
  const [findingCategory, setFindingCategory] = useState("");
  const [councilAction, setCouncilAction] = useState("");
  const [checkedRecords, setCheckedRecords] = useState<string[]>([]);
  const [demo, setDemo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submission = useRef({ fingerprint: "", token: "" });
  const inFlight = useRef(false);
  const closed = decision === "Closed";

  const findingCategories = options?.finding_categories ?? [""];
  const councilActions = options?.council_actions ?? [""];
  const evidenceItems = options?.evidence_items ?? [];

  function toggleRecord(item: string) {
    setCheckedRecords((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  }

  function applyOpenPreset(preset: {
    status: string;
    office: string;
    instruction: string;
    days: number;
    finding?: string;
    action?: string;
  }) {
    setDecision(preset.status);
    setOffice(preset.office);
    setInstruction(preset.instruction);
    setDue(daysFromNow(preset.days));
    if (preset.finding !== undefined) setFindingCategory(preset.finding);
    if (preset.action !== undefined) setCouncilAction(preset.action);
  }

  function applyClosedPreset(preset: {
    office: string;
    rationale: string;
    finding: string;
    action: string;
    records: string[];
  }) {
    setDecision("Closed");
    setOffice(preset.office);
    setRationale(preset.rationale);
    setFindingCategory(preset.finding);
    setCouncilAction(preset.action);
    setCheckedRecords(preset.records);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const body = {
      id,
      status: decision,
      office: office.trim(),
      instruction: closed ? "" : instruction.trim(),
      due: closed ? null : due.trim() || null,
      rationale: rationale.trim(),
      evidence: evidence.trim(),
      demo,
      referral_basis: referralBasis,
      finding_category: findingCategory,
      council_action: councilAction,
      evidence_checklist: checkedRecords,
    };
    const fingerprint = JSON.stringify(body);
    if (submission.current.fingerprint !== fingerprint) {
      submission.current = { fingerprint, token: crypto.randomUUID() };
    }
    inFlight.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, token: submission.current.token }),
      });
      if (!response.ok) {
        const message = await response.json().catch(() => ({}));
        throw new Error(
          typeof message.detail === "string"
            ? message.detail
            : "The decision could not be saved. Check the form and try again.",
        );
      }
      const updated = await readBrief(id);
      setDecision(decisions[0]);
      setOffice("");
      setInstruction("");
      setDue("");
      setRationale("");
      setEvidence("");
      setFindingCategory("");
      setCouncilAction("");
      setCheckedRecords([]);
      setDemo(false);
      submission.current = { fingerprint: "", token: "" };
      onSaved(updated);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not confirm the save. Retry this decision.",
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="brief-form">
      <fieldset disabled={saving}>
        <legend>Record a decision</legend>
        <div className="brief-presets" aria-label="Quick-fill templates">
          <span className="brief-presets-label">Quick-fill:</span>
          {!closed ? (
            <>
              <button
                type="button"
                className="chip"
                onClick={() =>
                  applyOpenPreset({
                    status: "Evidence requested",
                    office: "LDRRMO",
                    instruction:
                      "Submit annual LDRRMF investment plan, disbursement vouchers, and delivery receipts",
                    days: 14,
                  })
                }
              >
                Work plan &amp; vouchers
              </button>
              <button
                type="button"
                className="chip"
                onClick={() =>
                  applyOpenPreset({
                    status: "Evidence requested",
                    office: "Municipal Accounting Office",
                    instruction:
                      "Reconcile unexpended program balance with Special Trust Fund subsidiary ledger",
                    days: 14,
                    action: "Reconcile Special Trust Fund ledger",
                  })
                }
              >
                Trust fund reconciliation
              </button>
              <button
                type="button"
                className="chip"
                onClick={() =>
                  applyOpenPreset({
                    status: "Follow-up assigned",
                    office: "LDRRMC Secretariat",
                    instruction:
                      "Verify physical status of delayed disaster preparedness projects before next hearing",
                    days: 30,
                    finding: "Procurement or bidding delay",
                    action: "Revise procurement or implementation milestone",
                  })
                }
              >
                Assign delivery verification
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="chip"
                onClick={() =>
                  applyClosedPreset({
                    office: "Municipal Accounting Office",
                    rationale:
                      "Verified unexpended program balance transferred to Special Trust Fund subsidiary ledger.",
                    finding: "Verified Special Trust Fund carryover",
                    action: "Reconcile Special Trust Fund ledger",
                    records: ["Verified STF carryover", "Outstanding obligations"],
                  })
                }
              >
                Carryover verified in Trust Fund
              </button>
              <button
                type="button"
                className="chip"
                onClick={() =>
                  applyClosedPreset({
                    office: "LDRRMC Secretariat",
                    rationale:
                      "Reviewed procurement milestones and revised work plan schedule.",
                    finding: "Procurement or bidding delay",
                    action: "Revise procurement or implementation milestone",
                    records: ["Procurement milestones", "Activity completion status"],
                  })
                }
              >
                Delayed procurement documented
              </button>
            </>
          )}
        </div>
        <div className="brief-form-grid">
          <label>
            Review decision
            <select
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
            >
              {decisions.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Responsible office
            <input
              name="office"
              value={office}
              onChange={(e) => setOffice(e.target.value)}
              required
            />
          </label>
          {!closed && (
            <>
              <label>
                Requested record or next action
                <input
                  name="instruction"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  required
                />
              </label>
              <label>
                Due date
                <input
                  name="due"
                  type="date"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                  required
                />
              </label>
            </>
          )}
          <label>
            What the evidence established (optional)
            <select
              name="finding_category"
              value={findingCategory}
              onChange={(e) => setFindingCategory(e.target.value)}
            >
              {findingCategories.map((cat) => (
                <option key={cat || "pending"} value={cat}>
                  {cat || "Pending evidence / not yet established"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Council action chosen (optional)
            <select
              name="council_action"
              value={councilAction}
              onChange={(e) => setCouncilAction(e.target.value)}
            >
              {councilActions.map((act) => (
                <option key={act || "none"} value={act}>
                  {act || "Not yet determined"}
                </option>
              ))}
            </select>
          </label>
          {evidenceItems.length > 0 && (
            <div className="brief-span brief-checklist">
              <span className="brief-checklist-label">
                Supporting records verified (optional)
              </span>
              <div className="brief-checklist-items">
                {evidenceItems.map((item) => (
                  <label key={item} className="brief-check-pill">
                    <input
                      type="checkbox"
                      checked={checkedRecords.includes(item)}
                      onChange={() => toggleRecord(item)}
                    />
                    {item}
                  </label>
                ))}
              </div>
            </div>
          )}
          <label className="brief-span">
            {closed ? "Closure rationale" : "Local notes (optional)"}
            <textarea
              key={closed ? "closure" : "notes"}
              name="rationale"
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              required={closed}
              rows={2}
            />
          </label>
          <label className="brief-span">
            Redacted evidence reference{!closed && " (optional)"}
            <input
              name="evidence"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              required={closed}
            />
          </label>
        </div>
        <label className="brief-demo">
          <input
            type="checkbox"
            name="demo"
            checked={demo}
            onChange={(e) => setDemo(e.target.checked)}
          />{" "}
          Illustrative demo entry
        </label>
        {error && <p role="alert">{error}</p>}
        <Button type="submit">{saving ? "Saving…" : "Save decision"}</Button>
      </fieldset>
    </form>
  );
}

function CaseBrief({ id }: { id: string }) {
  const [brief, setBrief] = useState<FiscalBrief | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState(false);
  const [referred, setReferred] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    readBrief(id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setBrief(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [id, attempt]);

  const previous = document.referrer ? new URL(document.referrer) : null;
  const fromAgenda =
    previous?.origin === location.origin &&
    (previous.pathname === "/agenda" ||
      (previous.pathname === "/" && previous.search !== ""));
  const backHref = fromAgenda ? previous.href : lastAgendaHref();
  const back = (
    <a href={backHref} className="brief-back">
      <ArrowLeft size={16} aria-hidden="true" /> Back to queue
    </a>
  );

  if (error)
    return (
      <section className="case-brief">
        <div className="brief-tools brief-no-print">{back}</div>
        <p role="alert">{error}</p>
        <Button type="button" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </Button>
      </section>
    );
  if (!brief)
    return (
      <section className="case-brief" role="status">
        <div className="loading-shell">
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-row" />
          <p className="muted">Loading fiscal brief…</p>
        </div>
      </section>
    );

  const { row, year, actions, triage, is_sharp_decline, spelling_match } = brief;
  const flagged = row.Result === meets;
  const referable = Boolean(is_sharp_decline || row.Result === "Unable to assess");
  const showCouncil = flagged || actions.length > 0 || referred;
  const defaultBasis = flagged
    ? "Recurring gap (<50% both years)"
    : is_sharp_decline
      ? "Sharp decline (<50% latest year)"
      : row.Result === "Unable to assess"
        ? "Filing discrepancy / spelling split"
        : "Manual council referral";
  const current = actions[0];
  const earlierPct =
    row["Earlier %"] == null ? null : Number(row["Earlier %"]);
  const latestPct = row["Latest %"] == null ? null : Number(row["Latest %"]);
  const gapPhp =
    row["Program gap (PHP)"] == null ? null : Number(row["Program gap (PHP)"]);
  const gapAri =
    row["Gap / ARI (%)"] == null ? null : Number(row["Gap / ARI (%)"]);

  return (
    <article className="case-brief">
      <div className="brief-tools brief-no-print">
        {back}
        <div className="brief-tools-right">
          {flagged && triage && triage.position !== null && (
            <div className="brief-triage-nav" aria-label="Review queue">
              <span className="brief-queue-count">
                Case #{triage.position} of {triage.total_flagged} ·{" "}
                {triage.actioned_count} actioned
              </span>
              {triage.prev_id ? (
                <a
                  className="btn"
                  aria-label="Previous flagged LGU"
                  href={"/brief?id=" + encodeURIComponent(triage.prev_id)}
                >
                  <ChevronLeft size={15} aria-hidden="true" /> Prev
                </a>
              ) : (
                <button type="button" className="btn" disabled>
                  <ChevronLeft size={15} aria-hidden="true" /> Prev
                </button>
              )}
              {triage.next_id ? (
                <a
                  className="btn"
                  aria-label="Next flagged LGU"
                  href={"/brief?id=" + encodeURIComponent(triage.next_id)}
                >
                  Next <ChevronRight size={15} aria-hidden="true" />
                </a>
              ) : (
                <button type="button" className="btn" disabled>
                  Next <ChevronRight size={15} aria-hidden="true" />
                </button>
              )}
              {triage.next_awaiting_id && (
                <a
                  className="btn primary"
                  href={
                    "/brief?id=" + encodeURIComponent(triage.next_awaiting_id)
                  }
                >
                  Next awaiting <ArrowRight size={15} aria-hidden="true" />
                </a>
              )}
            </div>
          )}
          <Button
            variant="outline"
            type="button"
            onClick={() => window.print()}
          >
            <Printer aria-hidden="true" /> Print brief
          </Button>
        </div>
      </div>

      <div className="brief-title">
        <h1>{row["LGU NAME"]}</h1>
        <p className="brief-subtitle">
          {row["LGU TYPE"]} · {row.PROVINCE} · {row.REGION}
        </p>
        <p className="brief-period-row">
          <strong>
            FY{year - 1}–FY{year}
          </strong>{" "}
          · <span className={resultBadgeClass(row.Result)}>{row.Result}</span>
        </p>
      </div>

      <section className="brief-question">
        <h2>
          {flagged
            ? "Hearing question"
            : is_sharp_decline
              ? "Sharp decline signal"
              : "Screening finding"}
        </h2>
        <p className="brief-question-text">{brief.question}</p>
        {brief.records && <p>{brief.records}</p>}
      </section>

      {spelling_match && (
        <section
          className="brief-split-callout brief-no-print"
          aria-label="Potential spelling variant"
        >
          <div className="brief-split-head">
            <strong>
              <GitCompareArrows size={16} aria-hidden="true" /> Potential
              spelling-split filing detected
            </strong>
            {spelling_match.both_below_50 && (
              <span className="badge badge-warn">Both years &lt;50%</span>
            )}
          </div>
          <p>
            FY{year - 1} lists{" "}
            <a
              href={
                "/brief?id=" +
                encodeURIComponent(spelling_match.earlier_case_id)
              }
            >
              {spelling_match.earlier_name}
            </a>{" "}
            (
            {spelling_match.earlier_pct == null
              ? "N/A"
              : `${spelling_match.earlier_pct.toFixed(1)}% spent`}
            ) and FY{year} lists{" "}
            <a
              href={
                "/brief?id=" + encodeURIComponent(spelling_match.latest_case_id)
              }
            >
              {spelling_match.latest_name}
            </a>{" "}
            (
            {spelling_match.latest_pct == null
              ? "N/A"
              : `${spelling_match.latest_pct.toFixed(1)}% spent`}
            ) in {spelling_match.province} ({spelling_match.lgu_type}). Both
            original spellings are kept untouched; refer this case below to verify
            identity and request records.
          </p>
        </section>
      )}

      <div className="brief-kpi-strip brief-no-print reveal-stagger">
        <div className="brief-kpi">
          <span>FY{year - 1} program spent</span>
          <strong>
            {earlierPct === null ? "N/A" : `${earlierPct.toFixed(1)}%`}
          </strong>
          {earlierPct !== null && (
            <div className="micro-meter" aria-hidden="true">
              <div
                className={
                  earlierPct < 50
                    ? "micro-meter-fill micro-meter-warn"
                    : "micro-meter-fill micro-meter-ok"
                }
                style={{ width: `${Math.min(100, Math.max(0, earlierPct))}%` }}
              />
              <div className="micro-meter-cutoff" />
            </div>
          )}
        </div>
        <div className="brief-kpi">
          <span>FY{year} program spent</span>
          <strong>
            {latestPct === null ? "N/A" : `${latestPct.toFixed(1)}%`}
          </strong>
          {latestPct !== null && (
            <div className="micro-meter" aria-hidden="true">
              <div
                className={
                  latestPct < 50
                    ? "micro-meter-fill micro-meter-warn"
                    : "micro-meter-fill micro-meter-ok"
                }
                style={{ width: `${Math.min(100, Math.max(0, latestPct))}%` }}
              />
              <div className="micro-meter-cutoff" />
            </div>
          )}
        </div>
        <div className="brief-kpi">
          <span>FY{year} program gap</span>
          <strong>{gapPhp === null ? "N/A" : pesos.format(gapPhp)}</strong>
        </div>
        <div className="brief-kpi">
          <span>Gap / regular income</span>
          <strong>{gapAri === null ? "N/A" : `${gapAri.toFixed(2)}%`}</strong>
        </div>
      </div>

      <section>
        <h2>Reported fiscal figures</h2>
        <p className="brief-rule">
          The review rule applies when less than 50% of the 70% program
          appropriation is spent in each year.
        </p>
        <DataTable
          rows={brief.figures}
          columns={fiscalColumns}
          label="Reported fiscal figures"
        />
        <div className="brief-sources">
          {brief.sources.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </div>
        {brief.notes.map((note, i) => (
          <p key={i}>{note}</p>
        ))}
        <p>
          Before interpreting unused Quick Response Fund (QRF) money, establish
          whether an event called for a drawdown.
        </p>
      </section>

      <section>
        <h2>Income and filing history</h2>
        <p>{brief.context}</p>
        <div className="brief-sources">
          {brief.income_sources.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </div>
        <p>{brief.prior_context}</p>
        <details className="brief-no-print">
          <summary>LGU filing history</summary>
          {brief.history.length > 0 && (
            <DataTable
              rows={brief.history}
              columns={Object.keys(brief.history[0])}
              label="LGU filing history"
            />
          )}
          <a download href={"/api/history.csv?" + new URLSearchParams({ id })}>
            Export LGU history
          </a>
        </details>
      </section>

      {showCouncil ? (
        <section className="brief-council brief-no-print">
          <div className="brief-council-head">
            <h2>Council review</h2>
            <div className="brief-council-badges">
              {!flagged && (
                <span className="badge badge-info">{defaultBasis}</span>
              )}
              <span
                className={statusBadgeClass(
                  current?.status ?? "Awaiting review",
                )}
              >
                {current?.status ?? "Awaiting review"}
              </span>
              {current?.demo ? (
                <span className="badge badge-neutral">
                  Illustrative demo entry
                </span>
              ) : null}
            </div>
          </div>

          <LifecycleStepper
            currentStatus={current?.status ?? "Awaiting review"}
            actions={actions}
          />

          {saved && (
            <div className="brief-saved-banner" role="status">
              <div className="brief-saved-copy">
                <CheckCircle2 size={18} aria-hidden="true" />
                <div>
                  <strong>Council decision saved.</strong>
                  {triage && (
                    <span>
                      {" "}
                      {triage.actioned_count} of {triage.total_flagged} flagged
                      cases actioned in FY{year - 1}–FY{year}.
                    </span>
                  )}
                </div>
              </div>
              {triage?.next_awaiting_id && (
                <Button asChild>
                  <a
                    href={
                      "/brief?id=" + encodeURIComponent(triage.next_awaiting_id)
                    }
                  >
                    Review next awaiting LGU{" "}
                    <ArrowRight size={15} aria-hidden="true" />
                  </a>
                </Button>
              )}
            </div>
          )}

          <ReviewHistory actions={actions} />
          {current?.status !== "Closed" && (
            <ReviewForm
              id={id}
              referralBasis={defaultBasis}
              options={brief.review_options}
              onSaved={(updated) => {
                setBrief(updated);
                setSaved(true);
              }}
            />
          )}
        </section>
      ) : referable ? (
        <section className="brief-council brief-no-print">
          <div className="brief-council-head">
            <div>
              <h2>Council referral</h2>
              <p className="muted">
                This LGU is outside the two-year recurring rule, but shows a{" "}
                {is_sharp_decline
                  ? `sharp FY${year} utilization drop below 50%`
                  : "filing discrepancy or cross-year name variant"}
                . Refer it into the council evidence-request workflow while
                preserving its official screening result.
              </p>
            </div>
            <Button type="button" onClick={() => setReferred(true)}>
              Refer for council review
            </Button>
          </div>
        </section>
      ) : null}
    </article>
  );
}

export default function Brief({ id }: { id: string }) {
  return <CaseBrief key={id} id={id} />;
}
