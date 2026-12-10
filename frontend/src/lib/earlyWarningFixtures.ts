import type { WarningCase, WarningResponse } from "./earlyWarnings";

const title = "Rehabilitation and improvement of interconnected access roads, drainage channels and evacuation facilities serving geographically isolated communities of Cagayan de Oro — Pagpapatibay ng daan at kanal";
const longId = "FY2026-REGIONAL-INVESTMENT-PROGRAM-IMPLEMENTATION-CONTINUATION-CONTRACT-REFERENCE-UNIT-002074051980001";
const localEntity = "Office of the City Engineer and Infrastructure Development for Disaster Risk Reduction and Climate Resilience";
const caseTemplate: WarningCase = {
  case_id: longId,
  title,
  entity: localEntity,
  sector: "Infrastructure and cross-agency local development",
  fund: null,
  fiscal_year: 2026,
  authority_scope: "local",
  stage: "pre_award",
  decision_date: null,
  snapshot_date: null,
  historical: false,
  signal: "The procurement file references a scope that also appears in a separate project record. Reconcile the phase, lots, and work limits.",
  review_note: "ข้อมูลประกอบการพิจารณา · Kontratang may mahabang reference 📄",
  evidence_status: "needs_records",
  review_office: "City Procurement Office and Technical Working Group for Procurement Monitoring and Infrastructure Verification",
  question: "Which procurement package covers the work described in both records?",
  requests: ["Signed procurement plan, scope of work, and itemized approved cost estimate."],
  records: [
    {
      label: "Proposed scope of work for the expanded procurement package",
      reference: longId,
      source_title: "Procurement plan and supporting documents",
      source_url: null,
      amount_php: 9876543210987.65,
      amount_label: "Approved budget under the signed procurement plan",
      record_date: "2026-09-01",
      status: "Tender publication date awaiting written confirmation",
      scope: null,
    },
    {
      label: "Supporting record",
      reference: "X",
      source_title: "Archived procurement notice",
      source_url: null,
      amount_php: null,
      amount_label: null,
      record_date: null,
      status: "Unknown",
      scope: null,
    },
  ],
};

const fixtures: WarningCase[] = Array.from({ length: 1001 }, (_, index) => ({
  ...caseTemplate,
  case_id: index === 0 ? longId : `fixture-${index}`,
  title: index === 0 ? title : index === 1 ? "École" : `Municipal procurement package ${index + 1}`,
  fund: index % 2 === 0 ? null : "General Fund — Continuation Appropriation",
  entity: index % 2 === 0 ? localEntity : "Bids and Awards Committee",
}));

export function fixtureQueue(params: URLSearchParams): WarningResponse {
  const page = Number(params.get("page")) || 1;
  const pageSize = Number(params.get("page_size")) || 12;
  const query = params.get("q")?.toLowerCase();
  const entity = params.get("entity");
  const fund = params.get("fund");
  const stage = params.get("stage");
  const results = fixtures.filter((item) =>
    (!query || `${item.case_id} ${item.title} ${item.entity}`.toLowerCase().includes(query)) &&
    (!entity || item.entity === entity) &&
    (!fund || (item.fund ?? "unknown") === fund) &&
    (!stage || item.stage === stage)
  );
  return {
    items: results.slice((page - 1) * pageSize, page * pageSize),
    total: results.length,
    page,
    page_size: pageSize,
    entities: [localEntity, "Bids and Awards Committee"],
    funds: ["General Fund — Continuation Appropriation"],
    coverage: [{ source: "Worst-case preview", status: "available", case_count: fixtures.length, snapshot_date: null }],
  };
}

export function fixtureCase(caseId: string): WarningCase {
  const item = fixtures.find((fixture) => fixture.case_id === caseId);
  if (!item) throw new Error("This preview case is unavailable.");
  return item;
}
