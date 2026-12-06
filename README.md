# Suri-Pondo: Local Disaster Fund Utilization & Public Accountability PDSS

**ICARE 2026 Policy Hackathon — Team Datum Puti**  
*Theme: “Debugging the Bureaucracy: Decision Support Systems for Enhancing Public Sector Accountability”*

---

## 1. Project Title and Overview

**Suri-Pondo** (*suri* — examine; *pondo* — fund) is a local, web-based **Policy Decision Support System (PDSS)** built to move public officials from scattered financial workbooks to defensible policy decisions across the full review workflow: **Discover → Prioritize → Compare / Explore → Investigate → Deliberate → Act**.

In FY2023 and FY2024, **213** Philippine Local Government Units (LGUs) out of **1,686** assessable pairs reported spending strictly below half of their 70% Local Disaster Risk Reduction and Management Fund (LDRRMF) program appropriation in both years, leaving a reported program gap of **₱11.07 billion** (`₱11,072,425,110.95`). Explaining whether that gap reflects multi-year procurement pipelines, unobligated balances, Special Trust Fund (STF) carryovers, or stalled implementation requires structured documentary verification—not assumptions of wrongdoing.

Suri-Pondo equips Local Disaster Risk Reduction and Management Councils (LDRRMCs), regional oversight teams, and Project Monitoring Committees (PMCs) with:

- **Decision Overview (`/`):** Opens directly with FY2023–FY2024 headline indicators (`213` recurring review cases, `₱11.07B` reported program gap with non-cash caveat, `1,686` assessable LGUs, `37` unable to assess), live priority-basis switching (`Largest reported gap`, `Gap / ARI (%)`, and `Gap per resident (2024 pop.)`), regional concentration bars, exploratory threshold sensitivity (`40% / 50% / 60%`), newly below-50% crossings (`131` LGUs), cross-year identity splits, and multi-year trends (`FY2018–FY2025`).
- **Priority Explorer & Geographic Explorer (`/explore`, legacy `/agenda`):** Server-side full-population prioritization across `Largest reported gap (PHP)`, `Gap / Regular income (%)`, and `Gap per resident (PHP)` (backed by validated PSA 2024 POPCEN & PSGC 3Q 2026 denominators with explicit same-year vs. cross-vintage labels and non-entitlement caveats), exploratory cutoff simulation (`10%–90%`) separated cleanly from the published `50%` baseline, multi-case selection for comparison or agenda drafting, UTF-8 CSV export, and an offline Leaflet choropleth map using bundled PSGC boundaries.
- **Comparison Workspace (`/compare`):** Side-by-side comparison of 2 to 4 LGUs without radar charts or opaque composite scores—highlighting prioritization rank shifts across gap, `Gap / ARI`, and per-resident scale alongside aligned financial bars, population denominators, ARI fiscal composition, 8-year small-multiple trends, PhilGEPS pilot summaries, and missing-context disclosures.
- **LGU Case Workspace (`/case`, legacy `/brief`):** Evidence-first jurisdiction brief leading with the screening result, 2-year utilization bars, exact BLGF workbook/sheet citations, validated 2024 population & per-resident metrics, same-year ARI fiscal composition (`NTA/IRA` vs. locally sourced revenue), multi-year utilization history (`FY2018–FY2025`, preserving null breaks and annotating `>100%` reconciliation outliers), bounded **PhilGEPS** procurement award pilot records (with explicit match-strength classification and non-expenditure caveats), budget calendar & verified public AIP entries, statutory checks (`RA 10121 §21` QRF `<30%` and 5-year STF reversion), and printable 1-page A4 brief.
- **Infrastructure Review & Contract Evidence (`/infrastructure`, legacy `/flood-contracts`):** Redesigned full-width case queue screening **9,646** FY2021–FY2024 national DPWH flood-control contracts (**599** unique flagged = `508` schedule `>90d` + `92` work-type Award/ABC outliers − `1` overlap), explicit **Payment data unavailable** disclosures (never `₱0`), peer-range dot comparisons (`100% ABC` reference), cross-source DPWH Transparency snapshot checks (`2025-11-29` vs `2026-11-02`, without third-party anomaly scores or contractor grades), and 1-page A4 contract evidence dossiers (e.g., `22GP0062`), kept visibly distinct from local LDRRMF funds.
- **Hearing Agenda Builder (`/hearing-agenda`):** Browser-local (`localStorage`) deliberation workspace with strictly separated **Local LDRRMF Hearing Agenda** and **National DPWH Review Packet** tabs (never aggregating local and national figures), case reordering, selectable hearing questions & documentary requests, analyst deliberation notes, live document preview, multi-page A4 PDF printing, and Markdown / JSON / CSV exports.
- **Fiscal Context (`/fiscal-context`, legacy `/budget-flow`) & Data & Methods (`/data-methods`, legacy `/coverage` & `/sources`):** Interactive FY2026 DBM National Tax Allotment accountability view (`43,709` records totaling `₱1,190,509,672,000` with cutoff-matched reconciliation) plus full source registry, checksums, exclusion diagnostics, formulas, and raw filing exports.

---

## 2. Team Members

- **John Christian Linaban** — [Role / Degree Program or Affiliation — verify & complete before submission]
- **Jemar John Lumingkit** — [Role / Degree Program or Affiliation — verify & complete before submission]
- **Francis Miguel Garcia** — [Role / Degree Program or Affiliation — verify & complete before submission]
- *[Add 4th Member Name & Role / Degree Program if competing in Student Track]*
- *[Add Faculty Adviser Name & Department / Institution if competing in Student Track]*

---

## 3. Policy Overview

### Target Public Sector Institutions
- **Primary Decision-Makers:** Local Disaster Risk Reduction and Management Councils (**LDRRMCs**), Local Disaster Risk Reduction and Management Offices (**LDRRMOs**), Local Finance Committees / Accounting Offices, and Local *Sanggunians* (Provincial, City, Municipal).
- **Oversight & Infrastructure Monitoring Bodies:** Regional DRRMCs, Bureau of Local Government Finance (**BLGF**), Department of the Interior and Local Government (**DILG**), Department of Budget and Management (**DBM**), Commission on Audit (**COA**), and Regional/Local Project Monitoring Committees (**RPMES / PMCs**).

### Statutory & Governance Grounding
1. **Republic Act No. 10121, Section 21 (Philippine DRRM Act of 2010):**
   - Mandates LGUs to set aside **not less than 5% of estimated revenue from regular sources** as the LDRRMF, with **30% allocated as a Quick Response Fund (QRF)** for immediate relief/recovery and **70% for pre-disaster prevention, mitigation, preparedness, response, rehabilitation, and recovery**.
   - Designates the **LDRRMC** to monitor and evaluate LDRRMF use and disbursement against the Local DRRM Plan and Annual Work and Financial Plan.
   - Directs that unexpended LDRRMF balances accrue to a **Special Trust Fund (STF)** solely for DRRM activities for **five (5) years**, after which unutilized balances revert to the General Fund for social services identified by the *Sanggunian*.
2. **COA Circular No. 2012-002 (§§4.4, 5.1.10, 5.1.11) & Local Government Code (RA 7160, §322):**
   - Distinguishes accounting treatment by expense class: unexpended/unobligated **QRF and DRRMF-MOOE** transfer to the **Special Trust Fund** (*Trust Liability–DRRM*, §5.1.10), whereas unexpended/unobligated **DRRMF Capital Outlay (CO)** remains a **continuing appropriation** in the General Fund until project completion (§5.1.11; RA 7160 §322). Annual BLGF filings report appropriations and reported expenditures—not verified cash balances or STF/CO splits.
3. **NDRRMC–DBM–DILG Joint Memorandum Circular (JMC) No. 2013-1:**
   - Governs LDRRMF allocation and utilization; QRF drawdowns and inter-LGU calamity assistance require a formal **State of Calamity** declaration by the local *Sanggunian* (or the President) upon recommendation of the LDRRMO/LCE. Zero QRF spending in a peaceful year is legally normal and must never be conflated with underspending of the 70% mitigation program fund.
4. **Local Government Code (RA 7160, §§284–286, §305(a), §324(d), §§451–452), Mandanas–Garcia Ruling, & DBM LBM No. 92-B:**
   - **Section 286(a)** requires the National Tax Allotment (NTA, post-2022 Mandanas–Garcia base) to be released **automatically and directly** to provincial, city, municipal, and barangay treasurers without holdbacks; inter-LGU transfers remain outside primary allotment totals.
   - **Section 305(a)** prohibits disbursements without an appropriation ordinance; reported expenditure exceeding 100% of current-year appropriation requires verification for prior-year STF charges or supplemental appropriations.
   - **Sections 451–452** recognize 38 independent cities (33 Highly Urbanized Cities and 5 Independent Component Cities) fiscally independent of provinces.
5. **RA 7924 (MMDA), RA 12000 (Negros Island Region), RA 11993 / Barangay Restructuring, & RA 10173 (Data Privacy Act):**
   - Metro Manila's entry on DBM's Provinces sheet represents the **MMDA** share under RA 7924, not a provincial LGU.
   - **RA 12000** reclassified Negros Occidental, Negros Oriental, and Siquijor into the **Negros Island Region (NIR)** in FY2025 BLGF LDRRMF filings while FY2024 filings retained Region VI/VII labels.
   - Suri-Pondo uses read-only public fiscal datasets and redacts personal awardee names from public exports where flagged by upstream providers.

---

## 4. Technology Stack

- **Backend & Data Pipeline:** Python 3, FastAPI, Uvicorn, pandas, PyArrow, DuckDB, `requests`, and Python `decimal.Decimal` for exact peso comparisons (`suri_pondo/`, `scripts/acquire_supplemental_data.py`).
- **Frontend PDSS Workspace:** React 19, TypeScript, Vite 8, Tailwind CSS 4, `@tanstack/react-table`, `@tanstack/react-query`, `motion`, Radix UI primitives (`dialog`, `tabs`, `popover`, `collapsible`, `tooltip`, `slot`), `@fontsource-variable/inter`, Lucide icons, MUI X Charts (`@mui/x-charts`), and Leaflet (`1.9.4`) using bundled offline PSGC GeoJSON polygons (`boundaries.parquet`).
- **Verification & QA:** Python `unittest` (`tests/`), TypeScript compiler (`tsc --noEmit`), Bun build runner, Playwright Chromium E2E (`frontend/tests/`), and Poppler (`pdfinfo`, `pdftotext`) for A4 print output verification.

---

## 5. Methodology

### 5.1 Primary LDRRMF Screening & Fiscal Validation (`suri_pondo/panels.py`)
1. **Identity & Panel Construction:**
   - Reads `data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet` (`13,150 rows × 16 columns`) read-only, mapping `LGU TYPE` with fallback to `LGU CODE` for the FY2021 header anomaly (`docs/DATA_DICTIONARY_LDRRMF.md §4`).
   - Preserves source spellings under the exact 4-tuple `(REGION, PROVINCE, LGU NAME, LGU TYPE)` for every adjacent fiscal-year pair (`FY2018–FY2019` through `FY2024–FY2025`; default reference period **`FY2023–FY2024`**). Incomplete identities and duplicate keys are excluded and counted explicitly.
2. **Fiscal Integrity Checks (`Decimal` precision):**
   - Each filing must report `source_units == "PHP"`, six finite nonnegative values (`app_70`, `exp_70`, `app_30`, `exp_30`, `app_total`, `exp_total`), `app_70 > 0`, `app_total > 0`, and component sums matching reported totals within **`₱0.02`** (`max(|app_70 + app_30 - app_total|, |exp_70 + exp_30 - exp_total|) <= 0.02`).
   - Explicit `0` expenditure is valid; missing (`NaN`) values are never imputed as zero.
3. **Operational Screening Rule & Exploratory Scenarios:**
   - Utilization rate: `util_70 = 100 * exp_70 / app_70` (computed in exact `Decimal` prior to 1-decimal display rounding).
   - **Meets review rule:** Both adjacent years have `util_70 < 50%` (strict inequality).
   - **Does not meet review rule:** Valid pair in both years where at least one year has `util_70 >= 50%`.
   - **Unable to assess:** Missing in one year, duplicate key, or failed fiscal check in either year (with explicit year + failure reason).
   - **Exploratory Threshold Sensitivity:** Evaluates strict two-year cutoffs at `40%`, `50%`, `60%`, or any custom integer `10%–90%` using raw peso cross-multiplication (`exp_70 * 100 < app_70 * threshold`) while clearly keeping the `50%` rule as the published baseline.
4. **Cross-Year Identity Splits (Read-Only):**
   - Scans `Unable to assess` single-year rows to flag both **region reclassifications** (matching normalized province + LGU name + type across differing regions, e.g., RA 12000 Negros Island Region in FY2024–FY2025) and **same-region spelling variants** (`SequenceMatcher >= 0.75`, e.g., `Ozamis City` / `Ozamiz City`, `Roseller T. Lim` / `Roseller Lim`) as verification suggestions, suppressed whenever both exact keys coexist in either source dataset.

### 5.2 Annual Regular Income (ARI) Context & Composition
- Reads `data/LGF/ARI/lgu_ari_2009_2025.parquet` (`29,107 rows × 37 columns`) read-only using nominal pesos per `docs/DATA_DICTIONARY_ARI.md §6` (ignoring stale `"PHP_million"` headers and flagging FY2022 `source_units == "unknown"`).
- Matches the ending fiscal year's positive ARI (`ANNUAL REGULAR INCOME (ARI) | TOTAL OTHER SHARES FROM NATIONAL TAX COLLECTION`) via exact 4-tuple lookup first, falling back deterministically to the official composite key `lgu_key` (`province_norm::lgu_norm` + `lgutype`) when casing, punctuation, or `REGION` labels differ (`213/213` flagged cases and `1,683/1,686` assessable cases matched in FY2024).
- Computes `Gap / ARI (%) = 100 * (app_70 - exp_70) / ARI` and exposes **same-year ARI fiscal composition** (`NTA/IRA` transfers vs. locally sourced revenue shares recomputed directly from validated PHP component amounts across year-specific column aliases).

### 5.3 PSA 2024 Population, PSGC-3Q-2026 & Per-Resident Scaling (`suri_pondo/supplemental.py`)
- Crosswalks every distinct BLGF `(REGION, PROVINCE, LGU NAME, LGU TYPE)` identity (`2,122` total across FY2018–FY2025) to 10-digit string `psgc` identifiers (`Province → Prov`, `City → City`, `Municipality → Mun`), ensuring component cities/municipalities are never double-counted into provincial totals and independent cities retain distinct populations (`2,113 / 2,122` matched; **1,723 / 1,723** FY2023–FY2024 rows matched to both validated population and offline GeoJSON boundary IDs; `9` historical/ambiguous identities remain `Unavailable` and are never imputed as `0`).
- Uses exact `Decimal` division where `population > 0`:
  - `Program gap per resident (PHP) = (app_70 - exp_70) / population`
  - `Appropriation per resident (PHP) = app_70 / population`
  - `Expenditure per resident (PHP) = exp_70 / population`
- Tags FY2024 metrics as **`Same-year`** and all other fiscal periods as **`Cross-vintage`** (2024 POPCEN against prior/preliminary fiscal years). Per-resident reported gaps convey municipal scale only and do not measure household entitlements, benefits, or disaster losses.

### 5.4 Bounded PhilGEPS Award Notice Pilot (`FY2024`, 10 Flagged LGUs)
- Integrates checksum-verified PhilGEPS award notice records for 10 representative FY2024 flagged LGUs (spanning Cities, Municipalities, and Provinces) to generate concrete documentary prompts (`9,531` FY2024 notices processed; `44` `verified_direct` + `120` `related_context` notices retained alongside full category rollups).
- Classifies notices transparently by title/category criteria (`verified_direct`, `related_context`, and general entity rollups) and labels `funding_source_status` explicitly as unverified against the LDRRMF subledger. **Guardrail:** Suri-Pondo never equates procurement awards with actual expenditure, disbursement, delivery, or 70% LDRRMF funding, and never computes an invalid procurement-to-expenditure ratio.

### 5.5 Statutory Context, Budget Flow & Infrastructure Review (`FY2021–FY2024` Pilot)
- **Statutory Review Prompts:** Flags `>100%` reported program expenditure (RA 7160 §305(a); styled neutrally), `QRF <30%` allocations (`app_30 < 0.30 * app_total - 0.02`, **393 / 1,709** valid FY2024 filings, **389 / 1,686** assessable pairs), and 5-year STF reversion prompts (`FY(year - 5)` positive gap).
- **FY2026 Budget Flow (`suri_pondo/budget_flow.py`):** Reconciles `data/LGF/NTA/allotments.parquet` (`43,709` rows summing exactly to **`₱1,190,509,672,000`** per DBM LBM No. 92-B) and optional cutoff-matched release/receipt/transfer records (`SURI_PONDO_BUDGET_EVIDENCE`).
- **Flood-Control Contract Review (`suri_pondo/flood_contracts.py`):** Matches all **9,855** flood component rows (**9,646** FY2021–FY2024 pilot contracts) one-to-one with DPWH records by `contract_id`, screens `>90 days` completion variance (`508` of `9,639` eligible) and single-row work-type `>= Q3 + 1.5·IQR` Award/ABC outliers (`92` of `9,498` eligible; `1` contract meets both rules → **599** unique contracts totaling **₱25,735,890,474.07**), explicitly marks DPWH `amount_paid_php` (`0` across all `248,220` rows) as **Payment data unavailable**, and cross-checks **9,563 / 9,646** exact contract matches against the `2026-11-02` DPWH Transparency snapshot (withholding `83` ambiguous IDs and importing zero third-party anomaly scores or contractor grades).
- **Hazard Context Deferral (P2):** Public portals (`UP NOAH`, `HazardHunterPH / GeoRiskPH`) were reviewed and deferred because no direct, comparably licensed nationwide LGU-level bulk tabular hazard-exposure dataset with a consistent PSGC key was verified without imposing bespoke GIS raster processing or inventing risk scores.

---

## 6. Insights and Analyses (Policy Recommendations Document)

### Key Empirical Findings

1. **Concentrated, Persistent Underspending (`FY2023–FY2024` Baseline):**
   - Out of **1,723** distinct LGU keys observed in FY2023–FY2024, **1,686** are assessable (`7` appeared only in FY2023, `16` only in FY2024, and `14` matched pairs failed fiscal checks).
   - **213 of 1,686 assessable LGUs (`12.6%`)** spent strictly under 50% of their 70% program appropriation in **both** FY2023 and FY2024 (`140` or `8.3%` under a 40% cutoff; `321` or `19.0%` under a 60% cutoff).
   - Across the 213 recurring cases, the FY2024 program appropriation less reported expenditure totals **₱11.07 billion** (`₱11,072,425,110.95`), while an additional **131** LGUs newly fell below 50% (`>=50%` in FY2023 → `<50%` in FY2024).
2. **Prioritization Basis Materially Shifts Oversight Queues:**
   - Comparing **Cebu City**, **Caluya** (Antique), and **Boliney** (Abra) across the 213 recurring FY2024 review cases demonstrates why a single ranking metric is insufficient:
     - **Cebu City** (`965,332` residents) ranks **#1** across all three views (`₱2.83B` gap, `32.85%` of ARI, `₱2,930.17 / resident`).
     - **Caluya** (`42,895` residents) ranks **#43** by absolute peso gap (`₱53.94M`) and **#178** by `Gap / ARI` (`1.96%`), yet rises to **#2** nationwide by reported gap per resident (`₱1,257.47 / resident`).
     - **Boliney** (`3,778` residents) ranks **#159** by absolute peso gap (`₱4.22M`), yet rises to **#28** by `Gap / ARI` (`3.70%`) and **#4** nationwide by reported gap per resident (`₱1,116.78 / resident`, alongside a `26.8%` QRF allocation `<30%` statutory check and `99.76%` NTA dependence).
3. **Why Separate 70% Program Screening, Statutory Flags, and Identity Preservation Matter:**
   - **QRF Separation:** In FY2024, **727 of 1,678** assessable LGUs with positive QRF appropriations reported ₱0 QRF spending; **120** were already on the recurring program agenda. Evaluating zero QRF spending requires calamity declaration records (`JMC No. 2013-1`). Conversely, **393 of 1,709** valid FY2024 filings (**389 of 1,686** assessable pairs) had QRF appropriations below `30%` (`RA 10121 §21`).
   - **Over-Expenditure (`>100%`) Anomalies:** **22** assessable LGUs in FY2023–FY2024 reported `>100%` 70% program spending (e.g., Parañaque City `221.0%` in FY2024), requiring ledger reconciliation for prior-year STF charges or supplemental appropriations.
   - **Identity Fragility & RA 12000 (NIR):** Spelling differences (`Ozamis`/`Ozamiz`) and the FY2025 Negros Island Region transition break exact-string joins unless standardized 10-digit PSGC keys are preserved.
4. **National Flood-Control Contract Triage (`FY2021–FY2024` Pilot):**
   - Out of **9,646** matched flood-control contracts, **599** meet at least one screening signal (`507` schedule-only `>90d`, `91` price-only outliers, `1` meeting both rules—e.g., `22GP0062` in Dumarao, Capiz under **Capiz 2nd DEO** at `+116 days` and `102.37%` Award/ABC vs. `100.77%` cutoff across `6,152` peers). Both prompts request extension orders, completion certificates, ABC breakdowns, and signed contracts rather than assuming wrongdoing.

### Actionable Policy Recommendations

1. **Institutionalize a Two-Year `<50%` Pre-Budget Triage Rule in LDRRMC Hearings (RA 10121 §21):**  
   Adopt recurring two-year `<50%` program utilization as a standardized, non-punitive agenda filter before annual budget approval while preserving newly below-50% crossings (`131` cases) for early follow-up.
2. **Mandate COA Circular No. 2012-002 Ledger Reconciliation on Flagged Cases:**  
   Require the LDRRMO and Local Accounting Office to submit a 4-item verification packet: (a) LDRRMF Investment Plan & activity status, (b) obligation register / PhilGEPS procurement milestones, (c) Trust Liability–DRRM subsidiary ledger separating MOOE/QRF STF transfers (§5.1.10) from General Fund continuing Capital Outlay (§5.1.11), and (d) 5-year STF reversion status.
3. **Evaluate Priority Across Absolute Gap, Fiscal Materiality (`Gap / ARI`), and Per-Resident Scale:**  
   Enable councils and regional oversight teams to pair absolute peso gap with `Gap / ARI (%)` and validated per-resident context so smaller municipalities (`Boliney`, `Caluya`) are reviewed alongside large HUCs.
4. **Standardize 10-Digit PSGC Keys Across BLGF LIFT / eSRE Submissions:**  
   Mandate permanent PSGC identifiers in BLGF LDRRMF, ARI, and SRE filings so spelling variants and regional transfers (`RA 12000`) do not sever multi-year accountability trails.
5. **Pilot Suri-Pondo Hearing Agendas Against Regional BLGF / RDRRMC Briefings:**  
   Measure dossier preparation time, documentary closure rates by due date, and STF carryover reconciliation across pilot LGUs using standardized A4 hearing packets.
6. **Keep National DPWH Infrastructure Screening Separate inside PMC Dockets:**  
   Route schedule-variance and Award/ABC outliers strictly to Project Monitoring Committees and DPWH District Engineering Offices, retaining mandatory snapshot-date and `Payment data unavailable` disclosures.

---

## 7. Setup and Installation Guide

### Prerequisites
- Python 3.11+ (with `venv`)
- [Bun](https://bun.sh/) (for frontend build and Playwright E2E tests)
- Optional for PDF print verification in E2E tests: Poppler utilities (`pdfinfo`, `pdftotext`)

### Installation & Launch
From the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate  # On Windows: .\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
(cd frontend && bun install --frozen-lockfile && bun run build)
python -m uvicorn suri_pondo.web:app --host 127.0.0.1 --port 8000
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser. All derived analytical extracts are bundled so the workspace runs completely offline after installation.

### Reproducible Supplemental Data Acquisition
To re-download raw external snapshots (stored in gitignored `data/external/raw/`), verify SHA-256 checksums, and deterministically regenerate `data/external/derived/*` and `data/external/registry.json`:

```bash
PYTHONDONTWRITEBYTECODE=1 .venv/bin/python scripts/acquire_supplemental_data.py
```

### Workspace Walkthrough
- **Decision Overview (`/`):** Review the FY2023–FY2024 baseline (`213` recurring cases, `₱11.07B` gap, `1,686` assessable, `37` unable), switch priority leads across peso gap / `Gap / ARI` / gap per resident, and test exploratory `40% / 50% / 60%` thresholds.
- **Priority Explorer (`/explore`, legacy `/agenda`):** Re-rank across the full population server-side, inspect Geographic Explorer choropleth polygons, filter by period/cohort/region/province/LGU type or custom cutoff, select 2–4 LGUs to **Compare**, or add cases directly to the **Hearing Agenda**.
- **Comparison Workspace (`/compare`):** Compare 2–4 LGUs across rank shifts, financial scale, population denominators, fiscal composition, 8-year utilization trends, and PhilGEPS pilot coverage.
- **LGU Case Workspace (`/case?id=...`, legacy `/brief?id=...`):** Inspect a single jurisdiction (e.g., **Cebu City** for PSA 2024 population + PhilGEPS pilot notices + 8-year history outlier, **Boliney** for QRF `<30%` + 5-year STF reversion, **Molave** or **La Union** for verified AIP entries) and print a 1-page A4 brief.
- **Infrastructure Review (`/infrastructure`, legacy `/flood-contracts`):** Screen `9,646` national DPWH flood-control contracts in a full-width queue, open spacious dossiers (e.g., `22GP0062`), inspect DPWH cross-source snapshot comparisons, and add contracts to the separate National DPWH Review Packet.
- **Hearing Agenda (`/hearing-agenda`):** Customize locally persisted (`localStorage`) hearing packets for Local LDRRMF and National DPWH separately, toggle/author hearing questions and documentary requests, add deliberation notes, and export multi-page A4 PDFs, Markdown, JSON, or CSV.
- **Fiscal Context (`/fiscal-context`, legacy `/budget-flow`) & Data & Methods (`/data-methods`, legacy `/coverage` & `/sources`):** Inspect FY2026 DBM NTA distributions, complete source registry with SHA-256 checksums, coverage exclusions, formulas, and raw filing CSV exports.

### Verification Tests
```bash
PYTHONDONTWRITEBYTECODE=1 .venv/bin/python -m unittest discover -s tests -v
cd frontend && bunx tsc --noEmit && bun run build
cd frontend && bunx playwright install chromium && PYTHON=/abs/path/to/.venv/bin/python bun run test:e2e
```

---

## 8. Data Source(s)

### Primary Official ICARE 2026 Datasets
> *ICARE 2026 Policy Hackathon Open Data Repository, UP-NCPAG GRIT Labs.*

1. **LGU Local Disaster Risk Reduction and Management Fund (LDRRMF) Panel (`FY2018–2025`)** — [`data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet`](data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet) (`13,150 × 16`). Original agency: BLGF LIFT System (`https://blgf.gov.ph/lgu-fiscal-data/`). See [`docs/DATA_DICTIONARY_LDRRMF.md`](docs/DATA_DICTIONARY_LDRRMF.md). *(FY2025 preliminary.)*
2. **LGU Annual Regular Income (ARI) and Dependencies Panel (`FY2009–2025`)** — [`data/LGF/ARI/lgu_ari_2009_2025.parquet`](data/LGF/ARI/lgu_ari_2009_2025.parquet) (`29,107 × 37`). Original agency: BLGF eSRE / LIFT System (`https://blgf.gov.ph/lgu-fiscal-data/`). See [`docs/DATA_DICTIONARY_ARI.md`](docs/DATA_DICTIONARY_ARI.md). *(Nominal pesos per §6; FY2017 partial coverage; FY2022 IRA→NTA transition; FY2025 preliminary.)*
3. **BetterGov.PH Flood Control Projects (`FY2018–2025`)** — [`data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet`](data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet) (`9,855 × 36`, `9,698` distinct contracts; edited `2025-08-04`). See [`docs/DATA_DICTIONARY_Flood_Control.md`](docs/DATA_DICTIONARY_Flood_Control.md).
4. **DPWH Infrastructure Contracts (`FY2016–2026`)** — [`data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet`](data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet) (`248,220 × 33`; snapshot `2025-11-29`). See [`docs/DATA_DICTIONARY_DPWH_Projects.md`](docs/DATA_DICTIONARY_DPWH_Projects.md). *(`amount_paid_php` is ₱0 across all rows.)*

### Supplemental Public Data Registry
Per `HACKATHON_GUIDE.md §4.1`, all supplemental datasets below come from public Philippine government sources and documented open-data intermediaries, are cited here and in the application interface/charts, and require Organizing Committee notification prior to final judging:

| Dataset | Original Agency | Intermediary | Exact Source URL | Ref. Year & Retrieval Date | Snapshot / License | SHA-256 Checksum | Join & Match Coverage | Limitations & Required Disclosure |
|---|---|---|---|---|---|---|---|---|
| **DBM National Tax Allotment (`FY2026`)** | DBM (COMPASS / LBM No. 92-B) | — | `https://api.compass.gov.ph/api/v1/public/nta/export?fy=2027` · [LBM 92-B](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf) | `FY2026` · `2026-12-07` | COMPASS FY2027 export; Public gov data | `ac2edac55189f974f446a375cb92648834e88bfae6694ed56b2800c2ed5caba0` | Exact PSGC & workbook sheet/row; **43,709** records (`₱1,190,509,672,000`) | Statutory allocations only (not Treasury releases); notify Organizing Committee |
| **Philippine Administrative Boundaries** | NAMRIA & PSA | OCHA HDX & James Faeldon | `https://data.humdata.org/dataset/cod-ab-phl` · [v1.1.1](https://github.com/faeldon/philippines-json-maps/releases/tag/v1.1.1) | `PSGC 3Q 2026` · `2026-12-07` | v1.1.1 GeoJSON; `CC BY 3.0 IGO` / `MIT` ([License](data/LGF/NTA/BOUNDARY_LICENSE.txt)) | `a98f5a29bebac0708526d08d9452bbbe90b4bf72d28cb53e6535664e28e26086` | Bundled NTA boundary ID; **43,634** polygons | Simplified reference polygons; some NTA rows unmapped; notify Organizing Committee |
| **PSA 2024 POPCEN & PSGC** | Philippine Statistics Authority (PSA) | Love the Philippines | `https://lovethephilippines.com/open/files/2026-11-02/national/lgu_summaries.parquet` (`lgu_stats.csv.gz`) | `2024 POPCEN / PSGC 3Q 2026` · `2026-12-07` | `2026-11-02`; Cite PSA + `lovethephilippines.com` (`CC BY 4.0`) | `fc0c90dc889ec59157100567ba5bc318bb4ab878510aa7feafb14a34ff099d5a` (`60d9b1aac72afb0bbba683b688577fbae6e62347a077df9acc5bc224634128e`) | Exact type + normalized province/name + 28 scoped aliases; **2,113 / 2,122** BLGF IDs (**1,723 / 1,723** FY2024) | 2024 denominator marked cross-vintage on non-2024 periods; 9 historical IDs null; notify Organizing Committee |
| **PhilGEPS Award Notice Pilot (`FY2024`)** | PhilGEPS | Love the Philippines | `https://lovethephilippines.com/data/files/agency_awards.csv.gz` | `FY2024` · `2026-12-07` | `2026-10-28` snapshot; Cite PhilGEPS + `lovethephilippines.com` (`CC BY 4.0`) | `4d1e60f3b065f33e2185e0ade39f5913fc39b84fb349675ef92597fdae33e1b4` | Validated agency slugs across **10 / 10** pilot flagged LGUs (**9,531** notices; **164** DRRM-direct/related retained) | Pilot coverage only; award ≠ payment/expenditure/completion; funding source unverified; notify Organizing Committee |
| **DPWH Transparency Cross-Source Snapshot** | DPWH | Love the Philippines | `https://lovethephilippines.com/open/files/2026-11-02/national/projects.parquet` | `FY2021–FY2024` · `2026-12-07` | `2026-11-02`; Cite DPWH + `lovethephilippines.com` (`CC BY 4.0`) | `ae7d2415c5afc16ff871777ab0e16fa96550e10cfc44f06524390c0b8f2a3f99` | Exact `contract_id` join; **9,563** matched, **0** unmatched, **83** ambiguous withheld | Factual status/progress/budget context only (zero anomaly/grade imports); payments unavailable; notify Organizing Committee |
| **Hazard Assessment Indicators *(Deferred)*** | UP NOAH & GeoRiskPH | — | `https://noah.up.edu.ph/` · `https://hazardhunter.georisk.gov.ph/faqs` | `Unavailable` · `2026-12-07` | Source review only | `—` | **Deferred** (no hazard join executed) | No comparable nationwide PSGC-level bulk table verified; disclose deferral openly |

Also includes cited public Budget Calendar and Annual Investment Program (AIP) ordinance sources for Molave (`FY2024`) and La Union (`FY2025`): [DILG-DHSUD-NEDA-DBM-DOF JMC No. 1 s. 2024](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Joint-Memorandum-Circular/DILG-DHSUD-NEDA-DBM-DOF-JMC-No-1-s-2024.pdf), [Molave 5th Supplemental AIP](https://www.molave.gov.ph/wp-content/uploads/2024/11/Appropriation-Ordinance-No.-11th-15-2024-Supplemental-Budget-No.-5.pdf#page=8), and [La Union CY 2025 AIP](https://launion.gov.ph/wp-content/uploads/2025/04/AIP-2025-Signed-Volume%202.pdf#page=33).

### Ethical Use & Legal Compliance
All findings, screening indicators, and thresholds are **exploratory decision-support signals** for structural accountability—not accusations or proof of wrongdoing against specific LGUs, contractors, or individuals. See [`ETHICAL_USE.md`](ETHICAL_USE.md).

---

## 9. Video Pitch Presentation Link

- `[TODO: Insert Unlisted YouTube URL (max 05:00 runtime) before December 07, 2026, 2:00 PM PHT]`
