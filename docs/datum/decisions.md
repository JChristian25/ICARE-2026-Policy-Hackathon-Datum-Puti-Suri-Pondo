# Architecture decision records

These records describe implemented choices reconstructed from the audited working tree. They include consequences that matter when changing a rule, source, or interface.

## ADR-001 · Serve a same-origin workspace from local snapshots

**Status:** Implemented.

**Context.** Reviewers need a portable workflow with traceable source versions and reproducible outputs.

**Decision.** Serve the compiled React workspace, JSON and CSV from FastAPI. Load bundled Parquet and JSON into process-local analytical views. Keep external acquisition outside request handling and use bundled map geometry.

**Consequences.** A working deployment can review the same snapshots offline. Dataset changes require rebuilding or replacing artifacts and restarting readers. Larger datasets increase worker memory and may make repeated in-memory joins or GeoJSON downloads expensive. [API startup](../../suri_pondo/web.py) · [Vite proxy](../../frontend/vite.config.ts) · [Acquisition](../../scripts/acquire_supplemental_data.py)

## ADR-002 · Screen fiscal filings using their exact identities

**Status:** Implemented.

**Context.** LGUs change names or regions and some filed rows are missing or ambiguous. Joining uncertain identities can incorrectly create a recurring flag.

**Decision.** Screen adjacent years using the union of exact BLGF filing keys and explicit eligibility checks. Keep unresolved continuity visible in the coverage and case workflows. Limit the ARI normalized fallback to denominator context and leave identity matching for supplemental facts in its own crosswalk.

**Consequences.** Each result can be tied to exact filings and independently calculated. Renames and administrative reorganizations can show up as separate unassessable cases until their continuity receives documentary review. [Panel logic](../../suri_pondo/panels.py) · [Coverage and case API](../../suri_pondo/web.py)

## ADR-003 · Use a standing baseline and separate sensitivity scenarios

**Status:** Implemented.

**Context.** Reviewers need a consistent portfolio and a way to see how the workload changes under a different threshold.

**Decision.** Apply the strict two-year 50% program rule as the standing case classification. Calculate alternative cutoff membership on the server with unchanged eligibility. Expose ARI and per-resident measures as ranking context, with missing denominators and source vintages visible.

**Consequences.** The same case link retains its authoritative baseline classification across exploratory views. Scenario totals and the baseline shortlist can legitimately differ. Every export and derived ranking needs its scope, cutoff and denominator to be interpretable. [Panel criteria](../../suri_pondo/panels.py) · [Scenario and export code](../../suri_pondo/web.py)

## ADR-004 · Keep component evidence under one infrastructure contract

**Status:** Implemented.

**Context.** A flood-control contract can span several source components with different work types and schedule rows. The reviewer acts on a contract and still needs the component that supplied the evidence.

**Decision.** Build one queue record per contract ID, keep all pilot components in the dossier, aggregate recorded component costs independently, and identify the row with maximum eligible schedule variance. Preserve separate price and schedule eligibility and expose external DPWH context by exact ID.

**Consequences.** Queue and export counts can be reconciled at contract grain. Work-type memberships can overlap, so work-type subtotals require an explicit attribution method before summing. Ambiguity reduces available evidence without changing the review unit. [Contract aggregation](../../suri_pondo/flood_contracts.py) · [Independent SQL](../../analysis/flood_contract_review.sql)

## ADR-005 · Publish paired NTA files and layer financial evidence separately

**Status:** Implemented.

**Context.** Allotments and geometry must agree on record IDs. Optional source statements have their own date, reference and meaning.

**Decision.** Reconcile the pinned workbook to published totals and validate geometry IDs before publishing a pair. Use `CURRENT` to switch NTA generations when replacing a snapshot. Load release, receipt, transfer and verified finding evidence from an optional separate JSON and compare cumulative statements at a common cutoff.

**Consequences.** A reader pins a coherent NTA pair for its lifetime. Workbook row identifiers require evidence revalidation when the source changes. Other pipeline components must also use the active generation to keep geospatial keys consistent. [Builder](../../analysis/build_budget_flow.py) · [Evidence loader](../../suri_pondo/budget_flow.py) · [Data notes](../../data/LGF/NTA/README.md)

## ADR-006 · Keep working hearing drafts in the browser

**Status:** Implemented.

**Context.** The PDSS supports editable hearing preparation for two authorities and a read-only public-data API.

**Decision.** Store local cases and national contracts in separate draft collections under one browser-local document. Use session storage for comparison selections. Generate the printable packet and downloadable artifacts in the browser.

**Consequences.** Draft edits require no server-side write or account. Persistence depends on the current origin and browser profile. A portable record requires an export. Collaboration, synchronization and version history would need a separate design for draft ownership and access. [Draft store](../../frontend/src/lib/agendaStore.ts) · [Packet editor and exports](../../frontend/src/HearingAgenda.tsx)
