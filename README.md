<p align="center">
  <img src="docs/assets/tatag-pondo-mark.svg" width="88" height="88" alt="TATAG-PONDO logo">
</p>

<h1 align="center">TATAG-PONDO</h1>

<p align="center">
  <strong>Targeted Accountability, Transparency, and Administrative Governance for Local Disaster Funds</strong>
</p>

<p align="center">
  <img src="docs/assets/hackathon-badges.svg" width="384" alt="ICARE 2026 Policy Hackathon · Student Track · Team Datum Puti">
  <br>
  Polytechnic University of the Philippines, Quezon City Campus
</p>

<p align="center">
  <a href="#1-project-title-and-overview">Overview</a> ·
  <a href="#6-insights-and-analyses">Findings</a> ·
  <a href="#7-setup-and-installation-guide">Run locally</a> ·
  <a href="#8-data-sources">Data sources</a>
</p>

---

## 1. Project Title and Overview

Before approving next year's disaster budget, a local council needs to know which activities are still open, which obligations are outstanding, and what carried forward. Annual fiscal returns can show a recurring spending gap. The explanation sits in work plans, obligation registers, procurement files and ledgers.

TATAG-PONDO uses Bureau of Local Government Finance (BLGF) filings on the Local Disaster Risk Reduction and Management Fund (LDRRMF) to build a pre-budget review queue. In FY2023–FY2024, **213 of 1,686 assessable local government units (LGUs)** reported spending below half of their 70% program appropriation in both years. Their FY2024 appropriation less reported expenditure totaled **₱11.07 billion**. The app lets a reviewer compare those cases, trace figures to their filings, and put specific records and questions on a hearing agenda.

## 2. Team Members

| Member | Degree program | Student organization affiliations |
| --- | --- | --- |
| John Christian D. Linaban | BS Information Technology, 3rd year | Commonwealth Information Technology Society (CommITs), Project Manager, Documentation Officer and Research Writer. Google Developer Groups on Campus PUP, Data Engineering & Analytics Lead. |
| Ralph Vincent I. Reyes | BS Information Technology, 3rd year | CommITs, Business Analyst. Google Developer Groups on Campus PUP, Data Engineering & Analytics Learning Head. |
| Nico B. Cortesiano | BS Information Technology, 3rd year | CommITs, Member. |
| Mae Jasmine T. Masagca | BS Business Administration, Human Resource Management, 4th year | Community of Human Resource Students (CHRS), Member. |

**Faculty adviser** · Royette H. Vergara, IT Faculty, PUP Quezon City Campus

## 3. Policy Overview

We propose adding a standing review item to the **Local Disaster Risk Reduction and Management Council (LDRRMC)** meeting before the annual budget is approved. The council secretariat prepares the cases. The Local DRRM Office and Local Accounting Office bring the supporting records. The council records the explanation, the next action and who owns it.

Section 21 of RA 10121 provides the basis for council monitoring. The 50% threshold is our proposed screening rule. The 30% Quick Response Fund (QRF) has a distinct purpose and is reviewed separately. For carryovers, the hearing should check the Special Trust Fund ledger and the treatment of continuing capital appropriations under COA Circular No. 2012-002 and Section 322 of RA 7160.

National Department of Public Works and Highways (DPWH) flood-control projects have a separate review packet for Project Monitoring Committees and DPWH District Engineering Offices. Screening results in either workflow identify records to verify. Any finding about implementation or use of funds requires those records. [Ethical use policy](ETHICAL_USE.md)

## 4. Technology Stack

| Layer | Tools |
| --- | --- |
| Application | React, TypeScript and Vite for the interface. FastAPI and Uvicorn serve the API, `GZipMiddleware` wire compression, read-only `Cache-Control` headers, and production frontend. |
| Data | Python, pandas and PyArrow read bundled Parquet data with lazy boundary parsing and bounded query caches. `Decimal` arithmetic validates peso amounts and thresholds. DuckDB powers independent checks, bulk PhilGEPS extraction, and runtime queries over all `35,966` DPWH Flood Control & Drainage rows. |
| Maps, charts, motion and agendas | Leaflet renders bundled boundaries with server-side `bbox` and cohort filtering. MUI X Charts renders fiscal comparisons. GSAP drives the startup preloader and reduced-motion-aware transitions. Hearing drafts default to browser local storage with JSON packet import, plus opt-in SQLite WAL server dockets (`TATAG_PONDO_DOCKET_DB`) with RBAC and an immutable audit log. |
| Build and checks | pnpm, TypeScript, `56` Python `unittest` tests, and Playwright. |

## 5. Methodology

1. **Build adjacent-year LGU pairs.** Use the organizer's FY2018–FY2025 LDRRMF panel. Match on region, province, LGU name and type as filed. A missing year, duplicate identity or invalid fiscal record sends the pair to **Unable to assess**. A non-destructive 10-digit PSGC continuity layer (`/api/continuity`) bridges regional reclassifications (such as RA 12000 Negros Island Region transfers) and spelling changes without altering the exact-filing baseline. [Panel code](suri_pondo/panels.py) · [BLGF data dictionary](docs/DATA_DICTIONARY_LDRRMF.md)
2. **Validate and apply the screen.** Check peso units, finite nonnegative amounts, positive program appropriation and agreement between components and reported totals within ₱0.02, retaining explicit zeros. Apply the strict test `reported 70% program expenditure < 0.50 × 70% program appropriation` in each year before display rounding. Surface non-screening data-quality checks (exact `100.0%` execution within ₱0.02 and an indicative `<5%` actual-ARI proxy requiring budget-ordinance verification), plus exact-`Decimal` single-year recovery (`years_required=1`) in the Policy Simulator. [Reproduction queries](analysis/suri_pondo_queries.py)
3. **Rank the cases.** Subtract reported expenditure from appropriation in the ending year. Compare peso gap, share of same-year Annual Regular Income (ARI), and gap per resident using 2024 PSA population (deduplicated across component cities and municipalities inside flagged provinces while retaining HUCs and ICCs). Group queue rows into illustrative triage bands (`Tier 1 · Formal Hearing`, `Tier 2 · Desk Reconciliation`, `Tier 3 · Data/Identity Verification`). [Supplemental joins](suri_pondo/supplemental.py)
4. **Use procurement as documentary context.** The FY2024 PhilGEPS pilot covers ten flagged LGUs and retains 164 direct or related notices after reviewing 9,531. An award notice establishes an award record; funding source, payment and delivery require separate verification. Bulk PhilGEPS extraction runs over gzipped archives via DuckDB alongside optional external Annual Investment Program (`TATAG_PONDO_AIP_PATH`) and PSGC hazard (`TATAG_PONDO_HAZARD_PATH`) connectors. [Connectors](suri_pondo/connectors.py) · [Source registry](data/external/registry.json)
5. **Screen national contracts by contract ID.** The FY2021–FY2024 DPWH pilot checks completion variance above 90 days and Award/Approved Budget for the Contract (ABC) at or above `Q3 + 1.5 × IQR` among eligible contracts of the same work type, surfaces server `peer_median_pct`, flags `>100%` Award/ABC contracts for RA 9184 §31 / RA 12009 verification, and applies queue filters consistently on the regional map (`/api/flood-contracts/regions-map`). A companion DuckDB **Active & Terminated** view queries all `35,966` DPWH Flood Control & Drainage contracts (`7,948` active or terminated). Payment data are unavailable across the snapshot. [Flood contracts API](suri_pondo/flood_contracts.py) · [DuckDB store](suri_pondo/duckdb_store.py) · [Flood contract analysis](analysis/flood_contract_review.md)

## 6. Insights and Analyses

### What the filings show

| Measure | FY2023–FY2024 result |
| --- | ---: |
| Distinct LGU identities observed | 1,723 |
| Assessable in both years | 1,686 |
| Unable to assess (23 missing one year, 14 failed fiscal checks) | 37 |
| Below 50% in both years | 213 (12.6%) |
| Newly below 50% in FY2024 | 131 |
| FY2024 program gap across the 213 recurring cases | ₱11,072,425,110.95 |

The recurring queue would contain **140** LGUs at a strict 40% cutoff and **321** at 60%. The ₱11.07 billion is the difference between reported program appropriation and expenditure. The filings alone cannot establish how much cash is available or how much belongs in the trust fund. [Baseline and sensitivity queries](analysis/suri_pondo_queries.py)

Within the Policy Simulator and Overview diagnostics:
- **Triage & population deduplication:** The 213 baseline cases split into **55** `Tier 1 · Formal Hearing` and **158** `Tier 2 · Desk Reconciliation` LGUs. Deduplicating component cities and municipalities nested inside flagged provinces removes **5,006,434** overlapping residents (`55,482,754` raw -> **50,476,320** net, retaining HUCs and ICCs), while top-25 peso coverage covers **32.95M** deduplicated residents (**65.28%**) and **₱4.31 billion** in modeled 60% paper-appropriation lift.
- **Single-year recovery (`years_required=1`):** Exact `Decimal` FY2024 screening recovers **23** valid FY2024-only filings (`1,709` assessable, **349** below 50%, **₱12.81 billion** gap).
- **Data-quality & statutory proxy checks:** In FY2024, **149 of 1,709** valid filings (`8.7%`) report exact `100.0%` 70% program expenditure (**70 of 120 = 58.3%** in BARMM), and **981 of 1,701** assessable LGUs report total LDRRMF below an indicative `5%` actual-ARI proxy (requiring budget-ordinance verification).
- **NIR temporal continuity:** In preliminary FY2024–FY2025, 10-digit PSGC matching recovers **63** Negros Island Region transfers (`18` flagged -> `1,695` assessable / `217` flagged vs. `1,632 / 199` exact); FY2023–FY2024 recovers **7** pairs (`2` flagged).

A peso-only queue puts Cebu City first at **₱2.83 billion**. Caluya, Antique ranks **43rd** by pesos and **2nd** per resident at **₱1,257**. Boliney, Abra ranks **159th** by pesos and **28th** relative to regular income. A council screening for fiscal strain can move Boliney up its agenda. [Ranking implementation](suri_pondo/web.py)

The national pilot returned **599 of 9,646** contracts for document review (`508` schedule flags, `92` Award/ABC flags, and `22GP0062` in both groups at **116 days** variance and **102.37%** Award/ABC). Separately, **768** pilot contracts show recorded cost exceeding `100%` of posted ABC (**676** outside the Tukey fence totaling **₱40.41 billion**) and carry an RA 9184 §31 / RA 12009 verification check on their dossiers. Across the full **35,966**-row DPWH Flood Control & Drainage extract (`₱1.73 trillion`), the DuckDB **Active & Terminated** pipeline surfaces **7,948** contracts (**₱537.63 billion**: `6,761` On-Going, `118` Not Yet Started, `136` Terminated, `933` For Procurement). [Flood contract analysis](analysis/flood_contract_review.md) · [DuckDB store](suri_pondo/duckdb_store.py)

### Policy recommendations

| Who acts | What to do |
| --- | --- |
| LDRRMC secretariat & Local Finance Committee | Run the two-year screen before the budget hearing. Show peso, ARI and per-resident ranks side by side with triage tiers and keep newly below-threshold cases on a follow-up list. |
| Local DRRM and Accounting Offices | Bring the investment plan and activity status, obligation register and procurement milestones, DRRM trust subsidiary ledger, and five-year reversion status. Reconcile QRF and operating-expense transfers with continuing capital appropriations. |
| BLGF | Require a 10-digit PSGC in LDRRMF, ARI and fiscal filings to preserve history across spelling changes and NIR transfers, and adopt quarterly LIFT obligation-vs.-disbursement validation (`scripts/ingest_quarterly_ldrrmf.py`). [Quarterly engine](suri_pondo/quarterly.py) |
| Regional DRRMC, Sanggunian and BLGF pilot partners | Use the multi-tier convening workflow, JSON packet import/export, and opt-in audited SQLite WAL docket persistence (`TATAG_PONDO_DOCKET_DB`) within an existing budget cycle. Track completeness, timely responses and reconciled items. [Docket store](suri_pondo/docket_store.py) |
| Project Monitoring Committees and DPWH District Engineering Offices | Assign a separate docket for national contract checks across both the FY2021–FY2024 pilot and Active & Terminated pipeline, verifying extensions, variation orders and `>100%` ABC awards against dated source records. |

**Policy Recommendations Document (PDF)** · [ICARE 2026 Policy Hackathon — Team Datum Puti (PDF)](docs/ICARE-2026-Policy-Hackathon-Team-Datum-Puti.pdf)

## 7. Setup and Installation Guide

Use Python 3.12 or later with `venv`, Node.js 22.12 or later, and pnpm 12. From the repository root on macOS or Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
(cd frontend && pnpm install --frozen-lockfile && pnpm run build)
python -m uvicorn suri_pondo.web:app --host 127.0.0.1 --port 8000
```

On Windows PowerShell, activate with `.\.venv\Scripts\Activate.ps1` and run the two pnpm commands from `frontend`, then return to the repository root before running Uvicorn. The bundled datasets are sufficient to run the app after installation. Open [TATAG-PONDO locally](http://127.0.0.1:8000).

### Optional runtime configuration

All institutional persistence and external feed extensions are **opt-in and disabled by default** (zero SQLite files are written unless `TATAG_PONDO_DOCKET_DB` is set):

| Variable | Purpose | Default when unset |
| --- | --- | --- |
| `TATAG_PONDO_DATA_DIR` | External root directory holding `LGF/`, `BetterGov/`, and `external/` (`CURRENT` snapshots) | Bundled `data/` directory |
| `TATAG_PONDO_DOCKET_DB` | Path to SQLite WAL database enabling multi-user `/api/dockets/*` persistence, RBAC, and `audit_log` | Disabled (`503`; browser-local drafts only) |
| `TATAG_PONDO_API_TOKEN` | Required `X-Tatag-Token` header for mutating `/api/dockets/*` requests | No token check when unset |
| `TATAG_PONDO_QUARTERLY_PATH` | Validated quarterly BLGF LIFT Parquet/CSV snapshot for `/api/quarterly/screen` | Disabled (`configured: false`) |
| `TATAG_PONDO_HAZARD_PATH` | PSGC-keyed hazard exposure CSV/Parquet enriching `/api/brief` `hazard_context` | `hazard_context.status = "unavailable"` |
| `TATAG_PONDO_AIP_PATH` | External Annual Investment Program JSON/Parquet registry for `GET /api/aip` | Empty list (`programs: []`) |

### Deploy to Cloud Run

From the repository root, use the same Node.js and pnpm versions as the local build. The staging script builds the frontend from the current checkout, bundles the published runtime snapshots (`--data-mode bundled`, default) or omits large Parquet files for external volume/GCS mounting via `TATAG_PONDO_DATA_DIR` (`--data-mode external`), and prepares the Python source for Google Buildpacks.

```bash
project_id=YOUR_BILLING_ENABLED_PROJECT
stage_dir="$(mktemp -d)/source"
python deploy/stage_cloud_run.py "$stage_dir"

gcloud run deploy tatag-pondo \
  --project="$project_id" --region=asia-southeast1 --source="$stage_dir" \
  --set-build-env-vars='GOOGLE_PYTHON_VERSION=3.14.x,GOOGLE_ENTRYPOINT=python -m uvicorn suri_pondo.web:app --host 0.0.0.0 --port 8080' \
  --port=8080 --cpu=1 --memory=2Gi --concurrency=8 --timeout=120s \
  --min=1 --max=2 --no-invoker-iam-check
```

On first setup, enable the Cloud Run Admin, Cloud Build, and Artifact Registry APIs and grant the Cloud Build service account the Cloud Run Builder role. The demo command makes the service public and keeps one instance ready between requests. Google bills for the warm instance while idle. After judging, use `gcloud run services update tatag-pondo --project="$project_id" --region=asia-southeast1 --min=0` to let the service scale to zero. [Google Cloud setup and permissions](https://docs.cloud.google.com/run/docs/quickstarts/build-and-deploy/deploy-python-service) · [Minimum instances and billing](https://docs.cloud.google.com/run/docs/configuring/min-instances)

### Walk through a budget hearing

1. Open **Decision Overview** (`/`) and keep the FY2023–FY2024 review period. Check how the queue changes at 40%, 50% and 60%, and inspect the PSGC continuity preview under name/region changes (`63` NIR pairs recovered in FY2025).
2. In **Priority Explorer** (`/explore`), select Cebu City, Caluya and Boliney. Open **Compare** to see their ranking changes across peso gap, ARI and population. Open the Cebu City case to trace the two-year result to the BLGF filings and inspect sample PhilGEPS notices and any data-quality callouts.
3. Add cases to **Hearing Agenda** (`/hearing-agenda`), choose a convening authority preset, review their order, key figures and sources, open **Follow-ups** to include suggested questions/records, or import/export Markdown, JSON (`Import JSON`), CSV, and 1-page A4 PDF packets (with optional SQLite WAL server sync when `TATAG_PONDO_DOCKET_DB` is configured).
4. Open **Infrastructure Review** (`/infrastructure`) and search for `22GP0062`. Inspect the contract evidence, `>100%` ABC statutory check, and server peer-median comparison, add it to the **National DPWH Review Packet**, or switch the header toggle to **Active & Terminated** (`7,948` contracts via DuckDB).
5. Use **Policy Simulator** (`/simulator`) to model hearing audit capacity (`5–200` LGUs), single-year recovery (`years_required=1`, recovering `23` FY2024-only filings), deduplicated resident coverage, and utilization scenarios (`20%–95%` modeled paper-appropriation lift), alongside DPWH schedule (`15–365` days), Tukey IQR cutoffs, and `>100%` ABC context. **Map & Fiscal Context** (`/fiscal-context`) shows DBM allotments. **Data & Methods** (`/data-methods`) provides source dates, exclusion reasons and raw filing exports. [Simulator & UI architecture docs](docs/POLICY_SIMULATOR.md)
6. Open **Map & Fiscal Context → Budget Replay** to step through COMPASS NTA allocations or DBM agency release reports and prepare a sourced Hearing Agenda comparison. [Replay sources and snapshot build](docs/BUDGET_REPLAY.md)

### Reproduce the analysis

Run the following from the repository root with the virtual environment active (runs `56` Python unit/integration tests and baseline checks). The supplemental snapshots needed for the default app are already bundled; the helper scripts support rebuilding snapshots cleanly and validating quarterly LIFT / external feeds. [Pipeline audit](analysis/pipeline_audit.md) · [Acquisition script](scripts/acquire_supplemental_data.py) · [Quarterly LIFT ingestion](scripts/ingest_quarterly_ldrrmf.py) · [Feed validation](scripts/sync_agency_feeds.py) · [Cloud Run staging](deploy/stage_cloud_run.py)

```bash
python analysis/suri_pondo_queries.py
python analysis/track_shortlist_checks.py
python -m unittest discover -s tests -v
```

## 8. Data Source(s)

The primary data comes from the ICARE 2026 Policy Hackathon Open Data Repository, published by UP-NCPAG GRIT Labs. [Organizer repository](https://github.com/ncpag-gritlabs-upd/ICARE-2026-Policy-Hackathon)

| Organizer dataset | What we use it for |
| --- | --- |
| [BLGF LDRRMF, FY2018–FY2025](docs/DATA_DICTIONARY_LDRRMF.md) | Paired program appropriations and expenditures, QRF context and filing exclusions. FY2025 is preliminary. |
| [BLGF ARI, FY2009–FY2025](docs/DATA_DICTIONARY_ARI.md) | Same-year fiscal scale and revenue composition. |
| [BetterGov.PH Flood Control Projects](docs/DATA_DICTIONARY_Flood_Control.md) and [DPWH Infrastructure Contracts](docs/DATA_DICTIONARY_DPWH_Projects.md) | Contract ID, recorded dates, contract cost, ABC and work type in the FY2021–FY2024 pilot (`9,646` contracts), plus all `35,966` Flood Control & Drainage rows for the DuckDB Active & Terminated pipeline (`7,948` contracts). |

| Supplemental source | How we use it |
| --- | --- |
| [DBM COMPASS NTA workbook](https://api.compass.gov.ph/api/v1/public/nta/export?fy=2027) and [Local Budget Memorandum No. 92-B](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf) | The FY2026 column provides 43,709 allotment records totaling ₱1,190,509,672,000. Release and receipt evidence is handled separately. |
| [NAMRIA/PSA boundaries via OCHA HDX](https://data.humdata.org/dataset/cod-ab-phl) and [James Faeldon v1.1.1](https://github.com/faeldon/philippines-json-maps/releases/tag/v1.1.1) | Simplified boundaries for the offline maps. |
| [PSA 2024 POPCEN and PSGC via Love the Philippines](https://lovethephilippines.com/open/files/2026-11-02/national/lgu_summaries.parquet) | Per-resident denominators and geographic linkage. |
| [PhilGEPS award notices via Love the Philippines](https://lovethephilippines.com/data/files/agency_awards.csv.gz) | Procurement context for the ten-LGU pilot. |
| [DPWH Transparency via Love the Philippines](https://lovethephilippines.com/open/files/2026-11-02/national/projects.parquet) | November 2, 2026 status and physical-progress context. The pilot has 9,563 unique matches and 83 ambiguous IDs withheld. |
| [Joint Memorandum Circular No. 1, s. 2024](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Joint-Memorandum-Circular/Joint-Memorandum-Circular-DILG-DHSUD-NEDA-DBM-DOF-JMC-No-1-s-2024.pdf), [Molave FY2024 supplemental AIP](https://www.molave.gov.ph/wp-content/uploads/2024/11/Appropriation-Ordinance-No.-11th-15-2024-Supplemental-Budget-No.-5.pdf#page=8) and [La Union CY2025 AIP](https://launion.gov.ph/wp-content/uploads/2025/04/AIP-2025-Signed-Volume%202.pdf#page=33) | Budget-calendar and Annual Investment Program references in the case workspace. |

The source registry records snapshot dates, checksums, match coverage, licenses and limitations. The project code is available under the MIT license. [Source registry](data/external/registry.json) · [Boundary attribution](data/LGF/NTA/BOUNDARY_LICENSE.txt) · [Scalability & policy architecture](docs/datum/scalability-and-policy-architecture.md) · [Architecture audit](docs/datum/audit.md) · [Project license](LICENSE.md)

## 9. Video Pitch Presentation Link

**Unlisted YouTube video (up to 5 minutes)** · [https://youtu.be/boN5kPTavyg](https://youtu.be/boN5kPTavyg)
