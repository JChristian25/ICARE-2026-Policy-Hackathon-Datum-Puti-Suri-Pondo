<p align="center">
  <img src="docs/assets/tatag-pondo-mark.svg" width="88" height="88" alt="TATAG-PONDO logo">
</p>

<h1 align="center">TATAG-PONDO</h1>

<p align="center">
  <strong>Targeted Accountability, Transparency, and Administrative Governance for Public Funds</strong>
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
  <a href="#walk-through-a-budget-hearing">Try the workflows</a> ·
  <a href="#8-data-sources">Data sources</a>
</p>

---

## 1. Project Title and Overview

TATAG-PONDO is a decision support system for Philippine public budgets at the local and national levels. Reviewers can trace budget proposals, appropriations, allotments, procurement and spending to their source records, then turn gaps in the evidence into hearing questions and requests for records.

**Badyet para sa Bayan** is the Filipino-language public dashboard for local disaster spending and national budget records. The review workspace includes a nationwide **Public Infrastructure** catalog, procurement early warnings, national budget cases, and Project NOAH hazard exposure. **Map & Fiscal Context** shows dated allotment comparisons, reported LGU receipts and spending, and agency appropriations and actual expenditures.

For local disaster-fund hearings, TATAG-PONDO uses Bureau of Local Government Finance (BLGF) filings on the Local Disaster Risk Reduction and Management Fund (LDRRMF) to build a pre-budget review queue. In FY2023–FY2024, **213 of 1,686 assessable local government units (LGUs)** reported spending below half of their 70% program appropriation in both years. Their FY2024 appropriation less reported expenditure totaled **₱11.07 billion**.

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

Procurement reviewers can document a records request and assign it to a local or national office before the next decision. For national budget hearings, reviewers can track each documented stage from the proposed National Expenditure Program (NEP) and enacted General Appropriations Act (GAA) through allotment releases and any available cash or payment evidence.

## 4. Technology Stack

| Layer | Tools |
| --- | --- |
| Application | React, TypeScript and Vite for the interface. FastAPI and Uvicorn serve the API and built frontend. Read-only API responses use cache headers and GZip compression. |
| Data | Python, pandas and PyArrow read bundled Parquet snapshots with lazy boundary parsing and bounded query caches. `Decimal` arithmetic validates peso amounts and thresholds. DuckDB handles bulk procurement extraction, queries the full `35,966`-row DPWH Flood Control & Drainage snapshot, and supports budget-line search and agency breakdowns. |
| Maps and charts | Leaflet renders bundled boundaries with server-side `bbox` and cohort filtering. MUI X Charts renders fiscal comparisons. GSAP handles reduced-motion-aware transitions. |
| Hearing records | Browser storage keeps review drafts and follow-ups. Hearing Agenda supports editable JSON round trips and printable packets. Optional SQLite WAL server dockets use role-based access and an append-only audit log. |
| Build and checks | pnpm, TypeScript, Python `unittest`, and Playwright. |

## 5. Methodology

1. **Build adjacent-year LGU pairs.** Use the organizer's FY2018–FY2025 LDRRMF panel. Match on region, province, LGU name and type as filed. A missing year, duplicate identity or invalid fiscal record sends the pair to **Unable to assess**. A non-destructive 10-digit PSGC continuity layer (`/api/continuity`) bridges regional reclassifications (such as RA 12000 Negros Island Region transfers) and spelling changes without altering the exact-filing baseline. [Panel code](suri_pondo/panels.py) · [BLGF data dictionary](docs/DATA_DICTIONARY_LDRRMF.md)
2. **Validate and apply the screen.** Check peso units, finite nonnegative amounts, positive program appropriation and agreement between components and reported totals within ₱0.02, retaining explicit zeros. Apply the strict test `reported 70% program expenditure < 0.50 × 70% program appropriation` in each year before display rounding. Surface non-screening data-quality checks (exact `100.0%` execution within ₱0.02 and an indicative `<5%` actual-ARI proxy requiring budget-ordinance verification), plus exact-`Decimal` single-year recovery (`years_required=1`) in the Policy Simulator. [Reproduction queries](analysis/suri_pondo_queries.py)
3. **Rank the cases.** Subtract reported expenditure from appropriation in the ending year. Compare peso gap, share of same-year Annual Regular Income (ARI), and gap per resident using 2024 PSA population (deduplicated across component cities and municipalities inside flagged provinces while retaining HUCs and ICCs). Group queue rows into illustrative triage bands (`Tier 1 · Formal Hearing`, `Tier 2 · Desk Reconciliation`, `Tier 3 · Data/Identity Verification`). [Supplemental joins](suri_pondo/supplemental.py)
4. **Use procurement as documentary context.** The FY2024 PhilGEPS pilot covers ten flagged LGUs and retains 164 direct or related notices after reviewing 9,531. Early Warnings groups archived DPWH records with the same normalized project title, fiscal year, region and district office when procurement and ongoing or completed records coexist. The Quezon City pilot matches the invitation, award and purchase order by project and lot. Verify funding, delivery and payment with the corresponding records. [Connectors](suri_pondo/connectors.py) · [Early Warnings API](suri_pondo/early_warnings.py) · [Source registry](data/external/registry.json)
5. **Screen national contracts by contract ID.** The FY2021–FY2024 DPWH pilot checks completion variance above 90 days and Award/Approved Budget for the Contract (ABC) at or above `Q3 + 1.5 × IQR` among eligible contracts of the same work type, surfaces server `peer_median_pct`, flags `>100%` Award/ABC contracts for RA 9184 §31 / RA 12009 verification, and applies queue filters consistently on the regional map (`/api/flood-contracts/regions-map`). A companion DuckDB **Active & Terminated** view queries all `35,966` DPWH Flood Control & Drainage contracts (`7,948` active or terminated). Payment data are unavailable across the snapshot. [Flood contracts API](suri_pondo/flood_contracts.py) · [DuckDB store](suri_pondo/duckdb_store.py) · [Flood contract analysis](analysis/flood_contract_review.md)
6. **Add hazard context.** Clip Project NOAH 100-year flood and Storm Surge Advisory 4 polygons to LGU boundaries, measure their union, and assign overlapping areas to the highest severity. Join LGU results by PSGC and compare DPWH contract coordinates with nearby hazard polygons. Show uncovered areas as missing. [NOAH methodology and results](analysis/noah_hazard_insights.md)
7. **Trace national budget lines by fiscal year, department, agency and program code.** The curated register cites each documented stage and distinguishes recorded zeroes, shared funding pools and missing records. Open Budget Discovery searches FY2020–FY2026 NEP and programmed GAA extracts for leads and shows GAA line items within the selected scope. [Case register](data/national_budget/cases.json) · [National Budget API](suri_pondo/national_budget.py)
8. **Compare budget stages with the correct source and period.** Budget Replay uses DBM COMPASS for annual National Tax Allotment (NTA) and dated DBM reports for cumulative agency allotment releases. Budget Breakdown uses BLGF filings for reported LGU receipts and spending, General Appropriations Act extracts for agency appropriations, and the Budget of Expenditures and Sources of Financing (BESF) Table B.9 Actual columns for reported agency expenditure. [Budget Replay and Breakdown methods](docs/BUDGET_REPLAY.md)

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
- **Single-year recovery (`years_required=1`)** adds **23** usable FY2024 filings to the assessable cohort. Of these, **15** have no exact FY2023 filing and **eight** have an unusable FY2023 filing. The single-year screen yields **1,709** assessable LGUs, **349** below 50%, and a **₱12.81 billion** reported gap.
- **Data-quality & statutory proxy checks:** In FY2024, **149 of 1,709** valid filings (`8.7%`) report exact `100.0%` 70% program expenditure (**70 of 120 = 58.3%** in BARMM), and **981 of 1,701** assessable LGUs report total LDRRMF below an indicative `5%` actual-ARI proxy (requiring budget-ordinance verification).
- **NIR temporal continuity:** In preliminary FY2024–FY2025, 10-digit PSGC matching recovers **63** Negros Island Region transfers (`18` flagged -> `1,695` assessable / `217` flagged vs. `1,632 / 199` exact); FY2023–FY2024 recovers **7** pairs (`2` flagged).

A peso-only queue puts Cebu City first at **₱2.83 billion**. Caluya, Antique ranks **43rd** by pesos and **2nd** per resident at **₱1,257**. Boliney, Abra ranks **159th** by pesos and **28th** relative to regular income. A council screening for fiscal strain can move Boliney up its agenda. [Ranking implementation](suri_pondo/web.py)

Project NOAH overlays show that **103 of the 213** recurring cases have at least 10% of their mapped area in medium- or high-severity 100-year flood zones. Their FY2024 reported program gap totals **₱6.08 billion**. In the separate DPWH pilot, the mapped point for contract `22GP0062` lies inside a high-severity flood zone. Engineering plans and site records establish what the project protects. [NOAH analysis and coverage limits](analysis/noah_hazard_insights.md)

The national pilot returned **599 of 9,646** contracts for document review (`508` schedule flags, `92` Award/ABC flags, and `22GP0062` in both groups at **116 days** variance and **102.37%** Award/ABC). The separate above-ABC check identifies **768** pilot contracts. Of these, **92** meet the Tukey price rule, **674** fall below their work-type upper fence, and **two** have no eligible peer fence. The latter 676 have a combined recorded cost of **₱40.41 billion**. Across the full **35,966**-row DPWH Flood Control & Drainage extract (`₱1.73 trillion`), the DuckDB **Active & Terminated** pipeline surfaces **7,948** contracts (**₱537.63 billion**, including `6,761` On-Going, `118` Not Yet Started, `136` Terminated, and `933` For Procurement). [Flood contract analysis](analysis/flood_contract_review.md) · [DuckDB store](suri_pondo/duckdb_store.py)

### Policy recommendations

| Who acts | What to do |
| --- | --- |
| LDRRMC secretariat & Local Finance Committee | Run the two-year screen before the budget hearing. Show peso, ARI and per-resident ranks side by side with triage tiers and keep newly below-threshold cases on a follow-up list. |
| Local DRRM and Accounting Offices | Bring the investment plan and activity status, obligation register and procurement milestones, DRRM trust subsidiary ledger, and five-year reversion status. Reconcile QRF and operating-expense transfers with continuing capital appropriations. |
| BLGF | Require a 10-digit PSGC in LDRRMF, ARI and fiscal filings to preserve history across spelling changes and NIR transfers, and adopt quarterly LIFT obligation-vs.-disbursement validation (`scripts/ingest_quarterly_ldrrmf.py`). [Quarterly engine](suri_pondo/quarterly.py) |
| Regional DRRMC, Sanggunian and BLGF pilot partners | Use the multi-tier convening workflow, JSON packet import/export, and opt-in audited SQLite WAL docket persistence (`TATAG_PONDO_DOCKET_DB`) within an existing budget cycle. Track completeness, timely responses and reconciled items. [Docket store](suri_pondo/docket_store.py) |
| Project Monitoring Committees and DPWH District Engineering Offices | Assign a separate docket for national contract checks across both the FY2021–FY2024 pilot and Active & Terminated pipeline, verifying extensions, variation orders and `>100%` ABC awards against dated source records. |
| Local bids and awards committees and DPWH district offices | Use procurement leads to request the signed bid, award, obligation or delivery records for the specific project and lot. Record the responsible office, due date and response in the procurement packet. |
| Congressional budget reviewers, DBM and implementing agencies | Reconcile questions about national budget lines with the enacted schedule, signed allotment orders and their annexes. Request the project-level obligation, cash authority and payment records needed to close each case. |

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

The default app uses bundled snapshots and browser-local hearing drafts. Set these variables to use external data or enable server-side docket storage.

| Variable | Purpose | Default when unset |
| --- | --- | --- |
| `TATAG_PONDO_DATA_DIR` | External data root with the same layout as `data/`, including `LGF/`, `BetterGov/`, `external/`, and any `national_budget/` overrides | Bundled `data/` directory |
| `TATAG_PONDO_DOCKET_DB` | Path to SQLite WAL database enabling multi-user `/api/dockets/*` persistence, RBAC, and `audit_log` | Disabled (`503`; browser-local drafts only) |
| `TATAG_PONDO_API_TOKEN` | Required `X-Tatag-Token` header for mutating `/api/dockets/*` requests | No token check when unset |
| `TATAG_PONDO_QUARTERLY_PATH` | Validated quarterly BLGF LIFT Parquet/CSV snapshot for `/api/quarterly/screen` | Disabled (`configured: false`) |
| `TATAG_PONDO_HAZARD_PATH` | PSGC-keyed CSV or Parquet override for LGU hazard context | Bundled Project NOAH LGU snapshot where coverage exists |
| `TATAG_PONDO_AIP_PATH` | External Annual Investment Program JSON/Parquet registry for `GET /api/aip` | Empty list (`programs: []`) |
| `SURI_PONDO_BUDGET_EVIDENCE` | JSON evidence for FY2026 NTA release and receipt reconciliation and documented inter-LGU transfers | Published allotments with status marked as insufficient evidence |

Use `/api/health` to check Open Budget Discovery availability and see whether dockets, quarterly inputs, hazards and the AIP feed are configured. Budget-line search needs both Open Budget Parquet extracts in `BetterGov/Open_Budget_Data/`. The GAA line-item extract also supplies agency appropriation breakdowns, and curated cases have their own bundled register. [Scalability and policy architecture](docs/datum/scalability-and-policy-architecture.md)

### Deploy to Cloud Run

From the repository root with the virtual environment active, use the same Node.js and pnpm versions as the local build. The staging script builds the frontend and prepares the Python source for Google Buildpacks. The default `--data-mode bundled` includes the runtime snapshots and both Open Budget Parquets. Add `--no-include-open-budget` to omit those two files from a bundled stage. Use `--data-mode external` to supply the larger snapshots through a volume mounted at `TATAG_PONDO_DATA_DIR`. Both modes package the curated national budget cases and BESF actuals.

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

**Local disaster funds and infrastructure**

1. The home page (`/`) opens **Badyet para sa Bayan**. For the review workflow, open **Decision Overview** (`/decision-overview`) from the sidebar and keep the FY2023–FY2024 review period. Check how the queue changes at 40%, 50% and 60%. **LGU Spending & Progress** shows sustained utilization and rebounds in the reported filings. The PSGC continuity preview recovers `63` Negros Island Region pairs for FY2024–FY2025.
2. In **Priority Explorer** (`/explore`), select Cebu City, Caluya and Boliney. Open **Compare** to see their ranking changes across peso gap, ARI and population. Open the Cebu City case to trace the result to BLGF filings and inspect sample PhilGEPS notices and NOAH exposure. For the geographic view, open **Map & Fiscal Context → Disaster funds → NOAH hazards**.
3. Add cases to **Hearing Agenda** (`/hearing-agenda`), choose a convening authority, and use **Follow-ups** to pick questions and records to request. Open **Review packet** to print an A4 PDF or export Markdown, CSV or JSON. Use **Editable packet JSON** with **Import JSON** to restore an editable draft. Legacy summary JSON opens as a read-only preview.
4. Open **Public Infrastructure** (`/infrastructure`) to search nationwide by asset type, agency, location, evidence stage and year. Open **DPWH Flood Control Review** (`/flood-contracts`) and search for `22GP0062`. Inspect the contract dates, award above ABC, peer comparison and NOAH siting, then add it to the **National DPWH Review Packet**. Switch to **Active & Terminated** for the wider flood-control portfolio.

**National budgets, procurement and spending**

1. Open **National Budget** (`/national-budget`) and select the FY2024 Metro Manila Subway Project Phase I. Follow the NEP, GAA and release evidence, then send missing-record questions to the **National Budget** tab in Hearing Agenda. Use **Budget-line search** to look for other FY2020–FY2026 lines.
2. Open **Early Warnings** (`/early-warnings`) and search for `25IA0080` to compare Biliran procurement records, or `HEALTH-26-MSLI-0037` to inspect Quezon City's Line 6 bid, award and purchase order. Prepare a records request and use the **Procurement Review Packet** to save the responsible office, due date, response and resolution in the browser.
3. Open **Budget Replay** (`/fiscal-context?view=replay`) to compare two NTA years or two agency release dates and save a sourced question to **Budget comparisons** in Hearing Agenda. Open **Budget Breakdown** (`/fiscal-context?view=breakdown`) for LGU receipts, spending and documented investment plans, or to browse agency programs and compare appropriations with published actual expenditure. [Replay sources and snapshot build](docs/BUDGET_REPLAY.md)
4. Use **Policy Simulator** (`/simulator`) to model hearing capacity, local utilization targets and DPWH review cutoffs. **FY2026 Rail Hearing Slots** (`/simulator?tab=rail`) compares which enacted rail funding lines a hearing covers with one to four slots when ranked by amount or when one slot is reserved for a government counterpart question. [Simulator methods](docs/POLICY_SIMULATOR.md)

**Data & Methods** (`/data-methods`) lists source dates, exclusion reasons and raw filing exports.

### Reproduce the analysis

Run the following from the repository root with the virtual environment active to reproduce the local fiscal and DPWH baselines, check the NOAH overlays, and run the Python suite.

```bash
python analysis/suri_pondo_queries.py
python analysis/track_shortlist_checks.py
python analysis/noah_hazard_insights.py
python -m unittest discover -s tests -v
```

The NOAH analysis command regenerates the findings report from the bundled Parquets. To rebuild the Parquets from the source archives, run `python scripts/build_noah_hazards.py` with Cargo installed and the DuckDB Spatial extension available. Pass `--archive-dir` to reuse downloaded archives at their source paths. [NOAH findings report](analysis/noah_hazard_insights.md)

The other snapshot tools cover supplemental acquisition, replay rebuilding, quarterly LIFT ingestion, and feed validation. [Pipeline audit](analysis/pipeline_audit.md) · [Acquisition script](scripts/acquire_supplemental_data.py) · [Replay and BESF rebuilds](docs/BUDGET_REPLAY.md) · [Quarterly LIFT ingestion](scripts/ingest_quarterly_ldrrmf.py) · [Feed validation](scripts/sync_agency_feeds.py) · [Cloud Run staging](deploy/stage_cloud_run.py)

## 8. Data Source(s)

The primary data comes from the ICARE 2026 Policy Hackathon Open Data Repository, published by UP-NCPAG GRIT Labs. [Organizer repository](https://github.com/ncpag-gritlabs-upd/ICARE-2026-Policy-Hackathon)

| Organizer dataset | What we use it for |
| --- | --- |
| [BLGF LDRRMF, FY2018–FY2025](docs/DATA_DICTIONARY_LDRRMF.md) | Paired program appropriations and expenditures, QRF context and filing exclusions. FY2025 is preliminary. |
| [BLGF ARI, FY2009–FY2025](docs/DATA_DICTIONARY_ARI.md) | Same-year fiscal scale and revenue composition. |
| [BLGF Statement of Receipts and Expenditures](data/LGF/SRE/DATA_DICTIONARY.md) and [Special Education Fund](data/LGF/SEF/DATA_DICTIONARY.md) | FY2024–FY2025 reported LGU receipts and spending, including operating expenses and education fund reporting. FY2025 is preliminary. |
| [BetterGov.PH Flood Control Projects](docs/DATA_DICTIONARY_Flood_Control.md) and [DPWH Infrastructure Contracts](docs/DATA_DICTIONARY_DPWH_Projects.md) | Contract ID, recorded dates, contract cost, ABC and work type in the FY2021–FY2024 pilot (`9,646` contracts), plus all `35,966` Flood Control & Drainage rows for the DuckDB Active & Terminated pipeline (`7,948` contracts). |
| [BetterGov.PH Open Budget Data, FY2020–FY2026](data/BetterGov/Open_Budget_Data/DATA_DICTIONARY_Open_Budget_Data.md) | NEP and programmed GAA comparison leads, agency directory, and appropriation breakdowns by program, expense class, object and region. |

| Supplemental source | How we use it |
| --- | --- |
| [DBM COMPASS NTA workbook](https://api.compass.gov.ph/api/v1/public/nta/export?fy=2027) and [Local Budget Memorandum No. 92-B](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf) | Replay uses FY2025–FY2027 NTA, with FY2027 indicative. The FY2026 column provides 43,709 allotment records totaling ₱1,190,509,672,000. |
| [DBM FY2026 allotment release reports](docs/BUDGET_REPLAY.md#source-and-accounting-rules) and [BESF Table B.9](https://www.dbm.gov.ph/wp-content/uploads/BESF/BESF2027/B9.pdf) | January, June and October cumulative allotment releases for selected departments, and annual actual expenditure by recipient and expense class. |
| [National budget case citations](data/national_budget/cases.json) | Page-level references to DBM NEP and GAA schedules, publicly released Special Allotment Release Order (SARO) records and other oversight evidence. |
| [NAMRIA/PSA boundaries via OCHA HDX](https://data.humdata.org/dataset/cod-ab-phl) and [James Faeldon v1.1.1](https://github.com/faeldon/philippines-json-maps/releases/tag/v1.1.1) | Simplified boundaries for the offline maps. |
| [PSA 2024 POPCEN and PSGC via Love the Philippines](https://lovethephilippines.com/open/files/2026-11-02/national/lgu_summaries.parquet) | Per-resident denominators and geographic linkage. |
| [PhilGEPS award notices via Love the Philippines](https://lovethephilippines.com/data/files/agency_awards.csv.gz) | Procurement context for the ten-LGU pilot. |
| [Public Infrastructure award snapshot](data/infrastructure/philgeps_works_awards.parquet) from [PhilGEPS via Love the Philippines](https://lovethephilippines.com/data) | Selected non-DPWH civil-works awards dated 2020 or later. Uses the same local bulk archive as the ten-LGU pilot. The [rebuild script](scripts/build_infrastructure_awards.py) matches the published office, works description and title and retains one row per award ID. Reported delivery areas may be missing or differ from project sites. Award notices establish the reported award only. |
| [Public Infrastructure selected records](data/infrastructure/selected_records.json) | FY2026 GAA appropriations and selected primary procurement, award and implementation documents. The source URL and reference travel with each record. The catalog combines these records with the full iCARE DPWH snapshot and selected works awards. Counts refer to records, and multiple records may describe one project. |
| [DPWH Transparency via Love the Philippines](https://lovethephilippines.com/open/files/2026-11-02/national/projects.parquet) | November 2, 2026 status and physical-progress context. The pilot has 9,563 unique matches and 83 ambiguous IDs withheld. |
| [UP NOAH, DOST, UP NIGS and PAGASA via BetterGov.PH](https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps) | Modeled 100-year flood and Storm Surge Advisory 4 exposure and contract siting context. ODC-ODbL attribution and coverage are in the source registry. |
| [DPWH Biliran invitation to bid](https://dpwh.gov.ph/dpwh/sites/default/files/webform/civil_works/advertisement/itb-es-25ia0118.pdf#page=1), [Quezon City invitation to bid](https://quezoncity.gov.ph/wp-content/uploads/2025/11/INVITATION-TO-BID-GOODS-DEC.-02-2025-ABOVE-EPA.pdf#page=1), [notice of award](https://quezoncity.gov.ph/wp-content/uploads/2026/02/NOA-GS-E2601102.pdf) and [purchase order](https://quezoncity.gov.ph/wp-content/uploads/2026/02/PO-GS-E2601102.pdf#page=2) | Primary procurement records for the illustrated Early Warnings cases. |
| [Joint Memorandum Circular No. 1, s. 2024](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Joint-Memorandum-Circular/Joint-Memorandum-Circular-DILG-DHSUD-NEDA-DBM-DOF-JMC-No-1-s-2024.pdf), [Molave FY2024 supplemental AIP](https://www.molave.gov.ph/wp-content/uploads/2024/11/Appropriation-Ordinance-No.-11th-15-2024-Supplemental-Budget-No.-5.pdf#page=8) and [La Union CY2025 AIP](https://launion.gov.ph/wp-content/uploads/2025/04/AIP-2025-Signed-Volume%202.pdf#page=33) | Budget-calendar and Annual Investment Program references in the case workspace. |

The source registry records snapshot dates, checksums, match coverage, licenses and limitations. The project code is available under the MIT license. [Source registry](data/external/registry.json) · [Boundary attribution](data/LGF/NTA/BOUNDARY_LICENSE.txt) · [Scalability & policy architecture](docs/datum/scalability-and-policy-architecture.md) · [Architecture audit](docs/datum/audit.md) · [Project license](LICENSE.md)

## 9. Video Pitch Presentation Link

**Unlisted YouTube video (up to 5 minutes)** · [https://youtu.be/boN5kPTavyg](https://youtu.be/boN5kPTavyg)
