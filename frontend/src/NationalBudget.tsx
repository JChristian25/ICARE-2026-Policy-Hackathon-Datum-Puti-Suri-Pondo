import { useEffect, useEffectEvent, useId, useState, type MouseEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { actionToast } from "./components/ui/ActionToast";
import { Button } from "./components/ui/button";
import { MetricStrip } from "./components/ui/MetricStrip";
import { PageHeader } from "./components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { AuthorityTag } from "./components/ui/StatusBadge";
import { Tabs, TabsList, TabsPanel, TabsTab } from "./components/ui/Tabs";
import { agendaStore, useAgendaSaveStatus, useHearingAgenda } from "./lib/agendaStore";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCompactPhp, formatCountLabel, formatInt, formatPhp } from "./lib/format";
import type {
  BudgetStageRecord,
  DiscoverBudgetDetailResponse,
  DiscoverBudgetResponse,
  DiscoverBudgetRow,
  NationalBudgetCasesResponse,
  NationalBudgetCaseSummary,
  TaggedAmount,
} from "./lib/nationalBudgetTypes";
import {
  consumeNationalBudgetSelection,
  hearingAgendaHref,
  nationalBudgetCaseHref,
  nationalBudgetHref,
  navigate,
  rememberNationalBudgetSelection,
  useLocationState,
} from "./lib/router";
import "./national-budget.css";

const casesEndpoint = "/api/national-budget/cases";
const discoveryEndpoint = "/api/national-budget/discover";

const caseFilterKeys = ["fiscal_year", "department_code", "shift_category", "q"];
const sortOptions = [
  { value: "delta_asc", label: "Largest cuts first" },
  { value: "delta_desc", label: "Largest increases first" },
  { value: "nep_desc", label: "Largest NEP first" },
  { value: "gaa_desc", label: "Largest programmed GAA first" },
];
const shiftLabels: Record<string, string> = {
  programmed_to_unprogrammed: "Programmed to unprogrammed",
  programmed_cut: "Programmed cut",
  unchanged: "Unchanged",
};

const caseAmounts = [
  { field: "proposed_amount", label: "Proposed" },
  { field: "enacted_programmed_amount", label: "Enacted programmed" },
  { field: "verified_allotment_amount", label: "Verified allotment" },
  { field: "payment_evidence_amount", label: "Payment evidence" },
] as const;

type UpdateFilters = (patch: Record<string, string>) => void;
type Option = { value: string; label: string };

function formatSourceOffice(item: {
  fiscal_year: number;
  department_code: string;
  department_name?: string;
  agency_code: string;
  agency_name?: string;
}) {
  const dept = item.department_name ? `${item.department_name} (${item.department_code})` : `Dept ${item.department_code}`;
  const agency = item.agency_name ? `${item.agency_name} (${item.agency_code})` : `Agency ${item.agency_code}`;
  return [`FY ${item.fiscal_year}`, dept, agency].filter(Boolean).join(" · ");
}

function FilterSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        {!options.some((option) => option.value === value) && <option value={value}>{value}</option>}
      </select>
    </label>
  );
}

function FilterInput({ label, value, onChange, type = "search" }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "search" | "number";
}) {
  const [draft, setDraft] = useState(value);
  const [valid, setValid] = useState(true);
  const commit = useEffectEvent((next: string) => onChange(next));
  useEffect(() => {
    setDraft(value);
    setValid(true);
  }, [value]);
  useEffect(() => {
    if (!valid || draft === value) return;
    const timer = window.setTimeout(() => commit(draft), 250);
    return () => window.clearTimeout(timer);
  }, [draft, valid, value]);

  return (
    <label className="field">
      {label}
      <input
        type={type}
        value={draft}
        min={type === "number" ? 0 : undefined}
        max={type === "number" ? Number.MAX_SAFE_INTEGER : undefined}
        step={type === "number" ? 1 : undefined}
        aria-invalid={!valid || undefined}
        onChange={(event) => {
          setValid(event.currentTarget.validity.valid);
          setDraft(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && valid) onChange(draft);
        }}
      />
      {!valid && <span>Enter a nonnegative whole amount in pesos.</span>}
    </label>
  );
}

function budgetIntParam(value: string | null, minimum: number, fallback: number) {
  const number = value === null || value === "" ? NaN : Number(value);
  return Number.isSafeInteger(number) && number >= minimum ? number : fallback;
}

function rememberCaseClick(event: MouseEvent<HTMLAnchorElement>, caseId: string) {
  if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    rememberNationalBudgetSelection(caseId);
  }
}

function useRestoredCase(visibleCaseIds: readonly (string | null)[] | undefined) {
  const [selection, setSelection] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);

  useEffect(() => {
    const id = consumeNationalBudgetSelection();
    if (id) setSelection(id);
  }, []);

  useEffect(() => {
    if (!visibleCaseIds || !selection) return;
    setSelection(null);
    if (!visibleCaseIds.includes(selection)) return;
    const link = document.getElementById(`budget-case-${selection}`);
    if (!link) return;
    setHighlight(selection);
    link.scrollIntoView({ block: "nearest", inline: "nearest" });
    link.focus({ preventScroll: true });
  }, [selection, visibleCaseIds]);

  return highlight;
}

const FALLBACK_DISCOVERY_YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];

function EvidenceAmount({ amount }: { amount: TaggedAmount }) {
  if (amount.status === "unknown" || amount.status === "not_applicable" || amount.centavos === null) {
    const notApplicable = amount.status === "not_applicable";
    return (
      <span className={notApplicable ? "badge badge-neutral" : "badge badge-warn"} title={amount.reason ?? undefined}>
        {notApplicable ? "Not applicable" : "Evidence unavailable"}
      </span>
    );
  }
  const php = amount.centavos / 100;
  const exact = formatPhp(php);
  const display = Math.abs(php) >= 1_000 ? formatCompactPhp(php) : exact;
  return (
    <>
      <span className="nb-money" title={exact}>{display}</span>
      {amount.status === "modeled" && <small className="nb-meta">Modeled</small>}
      {amount.status === "documented" && amount.centavos === 0 && <small className="nb-meta">Documented ₱0</small>}
    </>
  );
}

function reviewScopeMetric(cases: NationalBudgetCaseSummary[]) {
  const distinctYears = [...new Set(cases.map((item) => item.fiscal_year))].sort((a, b) => a - b);
  if (distinctYears.length === 0) {
    return { label: "Review scope", value: "No cases", detail: "Adjust filters to view cases" };
  }
  if (distinctYears.length === 1) {
    return { label: "Review scope", value: `FY${distinctYears[0]}`, detail: "1 fiscal year in view" };
  }
  if (distinctYears.includes(2022) && distinctYears.some((year) => year >= 2024)) {
    const post2022 = distinctYears.filter((year) => year >= 2024);
    const min = post2022[0];
    const max = post2022[post2022.length - 1];
    return {
      label: "Review scope",
      value: min === max ? `FY${min}` : `FY${min}–FY${max}`,
      detail: "Includes FY2022 agency-isolation cases",
    };
  }
  return {
    label: "Review scope",
    value: `FY${distinctYears[0]}–FY${distinctYears[distinctYears.length - 1]}`,
    detail: `${formatCountLabel(distinctYears.length, "fiscal year")} in view`,
  };
}

function evidenceCount(cases: NationalBudgetCaseSummary[], field: "verified_allotment_amount" | "payment_evidence_amount") {
  const documented = cases.filter((item) => item[field].status === "documented").length;
  const unknown = cases.filter((item) => item[field].status === "unknown").length;
  return `${formatInt(documented)} documented / ${formatInt(unknown)} unknown`;
}

function VerifiedCases({ params, update }: { params: URLSearchParams; update: UpdateFilters }) {
  const filters = new URLSearchParams();
  for (const key of caseFilterKeys) {
    const value = params.get(key)?.trim();
    if (value) filters.set(key, value);
  }
  const fiscalYear = budgetIntParam(filters.get("fiscal_year"), 1, 0);
  if (!fiscalYear) filters.delete("fiscal_year");
  else filters.set("fiscal_year", String(fiscalYear));
  const query = filters.toString();

  const register = useQuery({
    queryKey: queryKeys.nationalBudgetList(""),
    queryFn: ({ signal }) => fetchJson<NationalBudgetCasesResponse>(casesEndpoint, signal),
  }, queryClient);
  const filtered = useQuery({
    queryKey: queryKeys.nationalBudgetList(query),
    queryFn: ({ signal }) => fetchJson<NationalBudgetCasesResponse>(`${casesEndpoint}?${query}`, signal),
    enabled: Boolean(query),
  }, queryClient);
  const { data, error, isPending, refetch } = query ? filtered : register;
  const highlight = useRestoredCase(data?.cases.map((item) => item.case_id));
  const allCases = register.data?.cases ?? data?.cases ?? [];
  const years = [...new Set(allCases.map((item) => item.fiscal_year))].sort((a, b) => b - a);
  const departments = [...new Map(allCases.map((item) => [item.department_code, item.department_name])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]));
  const shifts = [...new Set(allCases.map((item) => item.shift_category))].sort();

  return (
    <>
      <div className="nb-filters nb-no-print" role="group" aria-label="Verified case filters">
        <FilterSelect label="Fiscal year" value={filters.get("fiscal_year") ?? ""}
          options={[{ value: "", label: "All years" }, ...years.map((year) => ({ value: String(year), label: `FY${year}` }))]}
          onChange={(value) => update({ fiscal_year: value })} />
        <FilterSelect label="Department" value={filters.get("department_code") ?? ""}
          options={[{ value: "", label: "All departments" }, ...departments.map(([value, label]) => ({ value, label }))]}
          onChange={(value) => update({ department_code: value })} />
        <FilterSelect label="Shift category" value={filters.get("shift_category") ?? ""}
          options={[{ value: "", label: "All shifts" }, ...shifts.map((value) => ({ value, label: shiftLabels[value] ?? value.replaceAll("_", " ") }))]}
          onChange={(value) => update({ shift_category: value })} />
        <FilterInput label="Search" value={params.get("q") ?? ""} onChange={(value) => update({ q: value })} />
      </div>

      {data && (
        <MetricStrip label="Verified oversight case summary" metrics={[
          { label: "Verified cases in view", value: formatInt(data.count) },
          reviewScopeMetric(data.cases),
          { label: "Verified allotment", value: evidenceCount(data.cases, "verified_allotment_amount") },
          { label: "Payment evidence", value: evidenceCount(data.cases, "payment_evidence_amount"), detail: `Snapshot ${data.snapshot_version} · ${data.snapshot_sha256.slice(0, 12)}` },
        ]} />
      )}

      <aside className="nb-notice" aria-labelledby="nb-isolation-heading">
        <h2 id="nb-isolation-heading">Keep agency records separate</h2>
        <p>
          The <a href={nationalBudgetCaseHref("fy2022-mmfmp-dpwh")}>DPWH case</a> and{" "}
          <a href={nationalBudgetCaseHref("fy2022-mmfmp-mmda")}>MMDA case</a> share agency code{" "}
          <code>001</code> under different departments; match fiscal year, department, agency, and FPAP together.
        </p>
      </aside>

      {isPending && <LoadingState compact label="Loading verified oversight cases…" />}
      {error && <ErrorState message={error.message} onRetry={() => void refetch()} />}
      {data && (data.cases.length > 0 ? (
        <div className="table-wrap nb-table-wrap" role="region" tabIndex={0} aria-label="Verified national budget oversight cases">
          <table className="nb-table nb-verified-table">
            <thead>
              <tr>
                <th scope="col">Project <small className="nb-meta">FY · Dept / Agency · PREXC FPAP</small></th>
                <th scope="col">Headline signal</th>
                {caseAmounts.map(({ field, label }) => <th key={field} scope="col" className="nb-numeric">{label}</th>)}
                <th scope="col">Earliest verified public date</th>
                <th scope="col">Empowered office</th>
              </tr>
            </thead>
            <tbody>
              {data.cases.map((item) => (
                <tr key={item.case_id} data-selected={highlight === item.case_id} data-scoped-key={item.scoped_key}>
                  <th scope="row">
                    <a id={`budget-case-${item.case_id}`} href={nationalBudgetCaseHref(item.case_id)}
                      onClick={(event) => rememberCaseClick(event, item.case_id)}>
                      {item.project_title}
                    </a>
                    <small className="nb-meta">{formatSourceOffice(item)}</small>
                    <code className="nb-key nb-meta">{item.program_code_system} {item.program_code}</code>
                  </th>
                  <td>{item.headline_signal}</td>
                  {caseAmounts.map(({ field, label }) => (
                    <td key={field} data-label={label} className="nb-numeric"><EvidenceAmount amount={item[field]} /></td>
                  ))}
                  <td data-label="Earliest public date">{item.earliest_public_date
                    ? <time dateTime={item.earliest_public_date}>{item.earliest_public_date}</time>
                    : <span className="badge badge-warn">Evidence unavailable</span>}</td>
                  <td data-label="Empowered office">{item.empowered_office}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState message="No verified cases match these filters." action={
          <Button variant="outline" onClick={() => update({ fiscal_year: "", department_code: "", shift_category: "", q: "" })}>
            Clear filters
          </Button>
        } />
      ))}
    </>
  );
}

function AddLeadButton({ row, title }: { row: DiscoverBudgetRow; title: string }) {
  const { nationalBudgetCases } = useHearingAgenda();
  const saveStatus = useAgendaSaveStatus();
  const agendaHref = hearingAgendaHref("budget");
  if (nationalBudgetCases.some((item) => (item.scopedKey || item.caseId) === row.scoped_key)) {
    return <a href={agendaHref}>{saveStatus === "unsaved" ? "In this session · Hearing Agenda →" : "On agenda →"}</a>;
  }

  function addLead() {
    const custodian = row.agency_name || row.department_name || "the implementing agency";
    const empoweredOffice = `Department of Budget and Management (DBM) / ${custodian}`;
    const stages: BudgetStageRecord[] = [
      { id: "nep", label: "Proposed (NEP)", funding: "Proposed", php: row.nep_php },
      { id: "gaa-programmed", label: "Enacted programmed (GAA)", funding: "Programmed", php: row.gaa_programmed_php },
    ].map(({ id, label, funding, php }, index) => {
      const centavos = php === null ? null : Math.round(php * 100);
      return {
        stage_id: `${row.scoped_key}:${id}`,
        stage_order: index + 1,
        stage_label: label,
        fiscal_year: row.fiscal_year,
        funding_class: funding,
        scope_type: "unresolved",
        scope_note: "Comparison extract scoped by fiscal year, department, agency, and FPAP.",
        amount: centavos === null
          ? { status: "unknown", centavos: null, reason: row.rollup_warning || "The comparison amount is unavailable." }
          : { status: "documented", centavos, reason: "Amount reported in the Open Budget comparison extract. Awaiting primary reconciliation." },
        document_date: null,
        first_verified_public_date: null,
        instrument_ref: "Open Budget NEP vs GAA comparison extract",
        empowered_office: empoweredOffice,
        what_it_proves: "Records the value shown by the comparison extract for this stage.",
        what_remains_unknown: "Primary GAA, Unprogrammed Appropriations, allotment, and payment reconciliation.",
        verification_tier: row.verification_tier,
        citations: [],
      };
    });
    const scopeLabel = [
      row.department_name ? `${row.department_name} (Dept ${row.department_code})` : `Dept ${row.department_code}`,
      row.agency_name ? `${row.agency_name} (Agency ${row.agency_code})` : `Agency ${row.agency_code}`,
    ].filter(Boolean).join(" · ");
    const request = {
      id: `verify-${row.scoped_key}`,
      category: "Primary records",
      text: `Request that DBM and ${custodian} reconcile FY ${row.fiscal_year} (${scopeLabel}) PREXC FPAP ${row.program_code || "code unavailable"} against the primary GAA, Unprogrammed Appropriations (UA) schedules, and signed Special Allotment Release Orders (SAROs) and annexes. Identify any obligations and payments with supporting records.`,
      rationale: row.rollup_warning || "Confirm the appropriation and trace any release or payment before drawing a finding.",
      authority: empoweredOffice,
    };
    const lead: Parameters<typeof agendaStore.addNationalBudgetCase>[0] = {
      caseId: `lead:${row.scoped_key}`,
      scopedKey: row.scoped_key,
      fiscalYear: row.fiscal_year,
      projectTitle: title,
      departmentCode: row.department_code,
      departmentName: row.department_name,
      agencyCode: row.agency_code,
      agencyName: row.agency_name,
      programCode: row.program_code,
      headlineSignal: "NEP and programmed GAA comparison for primary-document verification",
      empoweredOffice,
      earliestPublicDate: null,
      verificationTier: row.verification_tier,
      proposedAmount: stages[0].amount,
      enactedAmount: stages[1].amount,
      allotmentAmount: { status: "unknown", centavos: null, reason: "Request the signed allotment instrument and scoped annexes." },
      paymentAmount: { status: "unknown", centavos: null, reason: "Request primary payment records for this scoped line." },
      stages,
      sources: [],
      recommendedRequests: [request],
      selectedRequestIds: [request.id],
    };

    if (agendaStore.addNationalBudgetCase(lead)) {
      actionToast.show({
        tone: "ok",
        message: "Lead added to the hearing agenda.",
        action: { label: "Open agenda", onClick: () => navigate(agendaHref) },
      });
    }
  }

  return <Button variant="outline" size="sm" onClick={addLead}>Add lead to agenda</Button>;
}

function DiscoveryLeaves({ row }: { row: DiscoverBudgetRow }) {
  const query = new URLSearchParams({
    fiscal_year: String(row.fiscal_year),
    department_code: row.department_code,
    agency_code: row.agency_code,
    program_code: row.program_code,
  }).toString();
  const { data, error, isPending, refetch } = useQuery({
    queryKey: queryKeys.nationalBudgetDiscoverDetail(query),
    queryFn: ({ signal }) => fetchJson<DiscoverBudgetDetailResponse>(`${discoveryEndpoint}/detail?${query}`, signal),
  }, queryClient);

  return (
    <>
      <h3>Scoped GAA leaves</h3>
      <p className="nb-meta">
        {formatSourceOffice(row)} · <code className="nb-key">PREXC FPAP {row.program_code || "Unavailable"}</code>
      </p>
      {isPending && <LoadingState compact label="Loading GAA leaves…" />}
      {error && <ErrorState message={error.message} onRetry={() => void refetch()} />}
      {data && (
        <>
          <p className="nb-meta">{data.caveat}</p>
          <p className="nb-meta">
            {formatCountLabel(data.structural_zero_count, "structural zero")} excluded from the leaf rows
          </p>
          {data.gaa_leaf_rows.length ? (
            <>
              <p className="nb-leaf-total">Leaf total <strong>{formatPhp(data.total_leaf_php)}</strong></p>
              <div className="nb-leaf-scroll" role="region" tabIndex={0} aria-label="GAA leaf records">
                <table className="nb-table nb-leaf-table">
                  <thead>
                    <tr>
                      <th scope="col">Row ID</th>
                      <th scope="col">Fund</th>
                      <th scope="col">Operating unit and region</th>
                      <th scope="col">Expense class and object</th>
                      <th scope="col" className="nb-numeric">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.gaa_leaf_rows.map((leaf) => (
                      <tr key={leaf.gaa_row_id}>
                        <th scope="row">{String(leaf.gaa_row_id)}</th>
                        <td>{[leaf.fund_code, leaf.fund_sub_category].filter(Boolean).join(" · ") || "Unavailable"}</td>
                        <td>{[leaf.operating_unit, leaf.region].filter(Boolean).join(" · ") || "Unavailable"}</td>
                        <td>{[leaf.expense_class, leaf.object_description].filter(Boolean).join(" · ") || "Unavailable"}</td>
                        <td className="nb-numeric nb-money">{formatPhp(leaf.amount_php)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : <EmptyState message="No GAA leaf records matched this budget line." />}
        </>
      )}
    </>
  );
}

function DiscoveryRows({ row, expanded, onToggle, highlighted }: {
  row: DiscoverBudgetRow;
  expanded: boolean;
  onToggle: () => void;
  highlighted: boolean;
}) {
  const detailId = useId();
  const curatedId = row.curated_case_id;
  const title = row.description || "Budget line without a description";
  return (
    <>
      <tr data-selected={highlighted} data-scoped-key={row.scoped_key}>
        <th scope="row">
          <span className="badge badge-neutral">Derived lead</span>
          <strong className="nb-lead-title">{title}</strong>
          <small className="nb-meta">{formatSourceOffice(row)}</small>
          <code className="nb-key nb-meta">PREXC FPAP {row.program_code || "Unavailable"}</code>
          {row.rollup_warning && <div className="nb-rollup">
            <span className="badge badge-warn">Reconciliation flag</span>
            <small className="nb-meta">{row.rollup_warning}</small>
          </div>}
          {curatedId && (
            <a className="nb-case-link" id={`budget-case-${curatedId}`} href={nationalBudgetCaseHref(curatedId)}
              onClick={(event) => rememberCaseClick(event, curatedId)}>
              Open verified brief
            </a>
          )}
          <div className="nb-row-actions nb-no-print">
            <Button variant="outline" size="sm" aria-expanded={expanded} aria-controls={detailId} onClick={onToggle}>
              {expanded ? "Hide GAA leaves" : "Inspect GAA leaves"}
            </Button>
            <AddLeadButton row={row} title={title} />
          </div>
        </th>
        <td data-label="NEP" className="nb-numeric nb-money">{formatPhp(row.nep_php, "Unknown")}</td>
        <td data-label="Programmed GAA" className="nb-numeric nb-money">{formatPhp(row.gaa_programmed_php, "Unknown")}</td>
        <td data-label="GAA leaf total" className="nb-numeric nb-money">{formatPhp(row.gaa_leaf_php, "Unknown")}</td>
        <td data-label="Change (GAA − NEP)" className="nb-numeric nb-money">{formatPhp(row.delta_php, "Unknown")}</td>
      </tr>
      <tr hidden={!expanded}>
        <td className="nb-detail-cell" colSpan={5}>
          <div id={detailId} className="nb-leaf-detail">
            {expanded && <DiscoveryLeaves row={row} />}
          </div>
        </td>
      </tr>
    </>
  );
}

function OpenBudgetDiscovery({ params, update }: { params: URLSearchParams; update: UpdateFilters }) {
  const fiscalYear = budgetIntParam(params.get("fiscal_year"), 1, 2024);
  const minNep = budgetIntParam(params.get("min_nep_php"), 0, 0);
  const page = budgetIntParam(params.get("page"), 1, 1);
  const sort = sortOptions.find((option) => option.value === params.get("sort"))?.value ?? sortOptions[0].value;
  const department = params.get("department_code") ?? "";
  const onlyCuts = params.get("only_cuts") === "1";
  const q = params.get("q") ?? "";
  const queryString = new URLSearchParams({
    fiscal_year: String(fiscalYear),
    department_code: department,
    q: q.trim(),
    only_cuts: onlyCuts ? "1" : "0",
    min_nep_php: String(minNep),
    sort,
    page: String(page),
  }).toString();

  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: queryKeys.nationalBudgetDiscover(queryString),
    queryFn: ({ signal }) => fetchJson<DiscoverBudgetResponse>(`${discoveryEndpoint}?${queryString}`, signal),
    placeholderData: keepPreviousData,
  }, queryClient);
  const currentData = isPlaceholderData ? undefined : data;
  const highlight = useRestoredCase(currentData?.rows.map((row) => row.curated_case_id));
  const [open, setOpen] = useState<{ query: string; key: string } | null>(null);
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <>
      <aside className="nb-notice nb-notice-warn" aria-labelledby="nb-discovery-caveat">
        <h2 id="nb-discovery-caveat">Every row is a derived lead</h2>
        <p>
          Appropriations do not establish allotment, obligation, or cash payment.
          A ₱0 programmed GAA amount requires reconciliation before concluding the project was cancelled.
          Funding may appear in Unprogrammed Appropriations.
        </p>
      </aside>

      {currentData?.available === false ? (
        <section className="surface state-panel" aria-labelledby="nb-discovery-unavailable">
          <h2 id="nb-discovery-unavailable">Open Budget Discovery unavailable</h2>
          <p>{currentData.unavailable_reason || "The discovery dataset is unavailable."}</p>
        </section>
      ) : (
        <>
          <div className="nb-filters nb-no-print" role="group" aria-label="Discovery filters">
            <FilterSelect label="Fiscal year" value={String(fiscalYear)}
              options={(data?.available_years?.length ? data.available_years : FALLBACK_DISCOVERY_YEARS).map((year) => ({ value: String(year), label: `FY${year}` }))}
              onChange={(value) => update({ fiscal_year: value, department_code: "" })} />
            <FilterSelect label="Department" value={department}
              options={[{ value: "", label: "All departments" }, ...(data?.fiscal_year === fiscalYear ? data.departments : [])
                .map(({ code, name }) => ({ value: code, label: name || code }))]}
              onChange={(value) => update({ department_code: value })} />
            <FilterInput label="Search" value={q} onChange={(value) => update({ q: value })} />
            <FilterInput type="number" label="Min NEP (PHP)" value={params.has("min_nep_php") ? String(minNep) : ""}
              onChange={(value) => update({ min_nep_php: value })} />
            <FilterSelect label="Sort" value={sort} options={sortOptions} onChange={(value) => update({ sort: value })} />
            <label className="nb-checkbox">
              <input type="checkbox" checked={onlyCuts} onChange={(event) => update({ only_cuts: event.target.checked ? "1" : "" })} />
              Only cuts (GAA &lt; NEP)
            </label>
          </div>

          {(isPending || isPlaceholderData) && <LoadingState compact label="Loading Open Budget leads…" />}
          {error && <ErrorState message={error.message} onRetry={() => void refetch()} />}
          {currentData && (currentData.rows.length > 0 ? (
            <div className="table-wrap nb-table-wrap" role="region" tabIndex={0} aria-label="Open Budget discovery leads">
              <table className="nb-table nb-discovery-table">
                <thead>
                  <tr>
                    <th scope="col">Scoped budget line</th>
                    <th scope="col" className="nb-numeric">NEP</th>
                    <th scope="col" className="nb-numeric">Programmed GAA</th>
                    <th scope="col" className="nb-numeric">GAA leaf total</th>
                    <th scope="col" className="nb-numeric">Change (GAA − NEP)</th>
                  </tr>
                </thead>
                <tbody>
                  {currentData.rows.map((row) => {
                    const expanded = open?.query === queryString && open.key === row.scoped_key;
                    return <DiscoveryRows key={row.scoped_key} row={row} expanded={expanded}
                      highlighted={highlight !== null && highlight === row.curated_case_id}
                      onToggle={() => setOpen(expanded ? null : { query: queryString, key: row.scoped_key })} />;
                  })}
                </tbody>
              </table>
            </div>
          ) : <EmptyState message="No Open Budget leads match these filters." />)}

          {data?.available && data.total > 0 && (
            <nav className="nb-pagination nb-no-print" aria-label="Open Budget discovery pages">
              <span role="status">
                {formatCountLabel(data.total, "lead")} · Page {formatInt(data.page)} of {formatInt(pageCount)}
              </span>
              <div>
                <Button variant="outline" size="sm" disabled={data.page <= 1 || isPlaceholderData}
                  onClick={() => update({ page: String(data.page - 1) })}>Prev</Button>
                <Button variant="outline" size="sm" disabled={data.page >= pageCount || isPlaceholderData}
                  onClick={() => update({ page: String(data.page + 1) })}>Next</Button>
              </div>
            </nav>
          )}
        </>
      )}
    </>
  );
}

export default function NationalBudget() {
  const { search } = useLocationState();
  const params = new URLSearchParams(search);
  const view = params.get("view") === "discovery" ? "discovery" : "verified";

  function update(patch: Record<string, string>) {
    const next = Object.fromEntries(new URLSearchParams(window.location.search));
    if ("view" in patch) {
      if (patch.view === "discovery") {
        delete next.shift_category;
      } else {
        delete next.only_cuts;
        delete next.min_nep_php;
        delete next.sort;
        delete next.page;
        if (next.department_code?.includes("::")) delete next.department_code;
      }
    } else if (!("page" in patch)) {
      delete next.page;
    }
    const href = nationalBudgetHref({ ...next, ...patch });
    if (href !== window.location.pathname + window.location.search) navigate(href, true);
  }

  return (
    <section className="national-budget" aria-labelledby="national-budget-heading">
      <PageHeader title="National Budget" titleId="national-budget-heading"
        authority={<AuthorityTag authority="national">National Budget</AuthorityTag>}
        subtitle="Trace appropriations, releases, and payment evidence for national budget lines." />
      <Tabs value={view} onValueChange={(value) => update({ view: value === "discovery" ? value : "" })}>
        <TabsList className="nb-tabs nb-no-print" aria-label="National budget views">
          <TabsTab value="verified">Documented cases</TabsTab>
          <TabsTab value="discovery">Budget-line search <span>(FY2020–FY2026)</span></TabsTab>
        </TabsList>
        <TabsPanel className="nb-panel" value="verified">
          <p className="nb-panel-intro">Primary-source verified NEP → GAA → SARO dossiers.</p>
          <VerifiedCases params={params} update={update} />
        </TabsPanel>
        <TabsPanel className="nb-panel" value="discovery">
          <p className="nb-panel-intro">Derived leads from Open Budget NEP vs. programmed GAA extracts.</p>
          <OpenBudgetDiscovery params={params} update={update} />
        </TabsPanel>
      </Tabs>
    </section>
  );
}
