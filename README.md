# Suri-Pondo: Local Disaster Fund Utilization Review & Budget Flow PDSS

**ICARE 2026 Policy Hackathon — Team Datum Puti**  
*Theme: “Debugging the Bureaucracy: Decision Support Systems for Enhancing Public Sector Accountability”*

---

## 1. Project Title and Overview

**Suri-Pondo** (*suri* — examine; *pondo* — fund) is a local, web-based **Policy Decision Support System (PDSS)** designed to strengthen pre-budget oversight of Philippine Local Government Unit (LGU) disaster funds and explain National Tax Allotment (NTA) distributions through read-only analysis.

In FY2023 and FY2024, 213 LGUs reported spending below half of their 70% disaster program appropriation in both years. A council reviewing those filings needs the activity status, outstanding obligations and carryover records to explain the gap. Suri-Pondo prepares the hearing agenda and flags incomplete filings and changes in LGU identity for review.

Suri-Pondo gives Local Disaster Risk Reduction and Management Councils (LDRRMCs) and regional oversight teams reproducible screening results, source citations, and recommendations for pre-budget review.

- **Triage & Screening (`Overview` & `LGU screening`):** Evaluates every adjacent fiscal-year pair in the BLGF LDRRMF panel (`FY2018–FY2025`), highlights LGUs spending strictly below 50% of their 70% program appropriation across **two consecutive years**, opens with a compact 3-measure decision strip plus live **Program gap (PHP)** vs. **Gap / ARI (%)** priority reordering and an exploratory read-only rule simulator (`40%`, `50%`, `60%`, or `10%–90%`), surfaces LGUs newly below 50% and cross-year identity splits, and delivers a case-first queue with a selected-LGU preview and focus-preserving brief navigation while keeping unmatched/invalid records visible under **Unable to assess**.
- **Cited 1-Page Hearing Brief (`LGU brief`):** Generates a printable, single-page A4 fiscal brief per LGU leading with a concise finding, copyable hearing question, 50%-cutoff comparison bars, exact workbook/sheet provenance, same-year **ARI fiscal composition** (`NTA/IRA` vs. locally sourced revenue shares), multi-year utilization history preserving missing-year gaps and annotating `>100%` reconciliation outliers, statutory reconciliation prompts (RA 10121 §21 QRF `<30%` and 5-year STF reversion checks, COA Circular No. 2012-002, JMC No. 2013-1, RA 7160 §305(a)), and recommended documentary requests.
- **Budget and activity timeline (`LGU brief`):** Shows the reference budget calendar, the selected years of reported BLGF spending, and planned activities where public AIP entries have been verified (with explicit programming caveats and a clear non-BLGF empty-state explanation so missing system entries never imply absence of an LGU plan). For examples, open Molave, Zamboanga del Sur in FY2023–FY2024 or the Province of La Union in FY2024–FY2025 under **All observed**. [Official budget calendar](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Joint-Memorandum-Circular/DILG-DHSUD-NEDA-DBM-DOF-JMC-No-1-s-2024.pdf) · [Molave supplemental AIP](https://www.molave.gov.ph/wp-content/uploads/2024/11/Appropriation-Ordinance-No.-11th-15-2024-Supplemental-Budget-No.-5.pdf#page=8) · [La Union AIP](https://launion.gov.ph/wp-content/uploads/2025/04/AIP-2025-Signed-Volume%202.pdf#page=33)
- **FY2026 NTA Accountability (`Budget Flow`):** Reconciles DBM's official FY2026 National Tax Allotment across 43,709 statutory LGU allotment entries (provinces, cities, municipalities, and barangays) on an offline-ready Leaflet map with tier-specific peso bands, explicitly discloses missing release/receipt coverage (`0` evidenced by default without implying compliance), and reconciles optional supplemental release/receipt/transfer records only across matching statement cutoffs.
- **National Flood-Control Verification Docket (`Flood contracts`):** Screens **9,646** FY2021–FY2024 national DPWH flood-control contracts (**599** distinct flagged = `508` schedule + `92` price − `1` overlap; disjoint cohort summary), labels unusable DPWH payment data explicitly as **Payment data unavailable** (never `Paid ₱0`), presents peer-range dot comparisons (`100%` ABC reference) and printable 1-page A4 contract evidence dossiers (e.g., `22GP0062`), and keeps national GAA infrastructure contracts visibly distinct from local LGU LDRRMF funds.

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
- **Oversight & Support Agencies:** Regional DRRMCs, Bureau of Local Government Finance (**BLGF**), Department of the Interior and Local Government (**DILG**), Department of Budget and Management (**DBM**), and Commission on Audit (**COA**).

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
5. **RA 7924 (MMDA), RA 12000 (Negros Island Region), RA 11993 / Local Barangay Restructuring, & RA 10173 (Data Privacy Act):**
   - Metro Manila's entry on DBM's Provinces sheet represents the **MMDA** share under RA 7924, not a provincial LGU.
   - **RA 12000** reclassified Negros Occidental, Negros Oriental, and Siquijor into the **Negros Island Region (NIR)** in FY2025 BLGF LDRRMF filings while FY2024 filings retained Region VI/VII labels.
   - Suri-Pondo uses read-only fiscal datasets and produces exports from source records and computed screening results.

---

## 4. Technology Stack

- **Backend & Analytics:** Python 3, FastAPI, Uvicorn, pandas, PyArrow, Python `decimal.Decimal` for exact peso comparisons.
- **Frontend Workspace:** React 19, TypeScript, Vite 8, Tailwind CSS 4, MUI X Charts (`@mui/x-charts`), Radix UI Dialog (`@radix-ui/react-dialog`), Lucide icons, Leaflet (`1.9.4`) with bundled Philippine PSGC GeoJSON polygons (`boundaries.parquet`, no external tile server required).
- **Reproducible Analysis & QA:** DuckDB / openpyxl (`analysis/suri_pondo_queries.py`), Python `unittest` (`tests/`), Playwright Chromium E2E + Poppler `pdfinfo`/`pdftotext` (`frontend/tests/workspace.spec.ts`), Bun package manager/build runner.

---

## 5. Methodology

### 5.1 Primary LDRRMF Screening & Fiscal Validation (`suri_pondo/panels.py`)
1. **Identity & Panel Construction:**
   - Reads `data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet` (`13,150 rows × 16 columns`) read-only, mapping `LGU TYPE` with fallback to `LGU CODE` for the FY2021 header anomaly (`DATA_DICTIONARY_LDRRMF.md §4`).
   - Preserves source spellings under the exact 4-tuple `(REGION, PROVINCE, LGU NAME, LGU TYPE)` for every adjacent fiscal-year pair (`FY2018–FY2019` through `FY2024–FY2025`; default reference period **`FY2023–FY2024`**). Incomplete identities and duplicate keys are excluded and counted explicitly.
2. **Fiscal Integrity Checks (`Decimal` precision):**
   - Each filing must report `source_units == "PHP"`, six finite nonnegative values (`app_70`, `exp_70`, `app_30`, `exp_30`, `app_total`, `exp_total`), `app_70 > 0`, `app_total > 0`, and component sums matching reported totals within **`₱0.02`** (`max(|app_70 + app_30 - app_total|, |exp_70 + exp_30 - exp_total|) <= 0.02`).
   - Explicit `0` expenditure is valid; missing (`NaN`) values are never imputed as zero.
3. **Operational Screening Rule & Threshold Simulation:**
   - Utilization rate: `util_70 = 100 * exp_70 / app_70` (computed in exact `Decimal` prior to 1-decimal display rounding).
   - **Meets review rule:** Both adjacent years have `util_70 < 50%` (strict inequality).
   - **Does not meet review rule:** Valid pair in both years where at least one year has `util_70 >= 50%`.
   - **Unable to assess:** Missing in one year, duplicate key, or failed fiscal check in either year (with explicit year + failure reason).
   - **Sensitivity Simulator:** Evaluates strict two-year cutoffs at `40%`, `50%`, `60%`, or any custom integer `10%–90%` using raw peso cross-multiplication (`exp_70 * 100 < app_70 * threshold`).
4. **Cross-Year Identity Splits (Read-Only):**
   - Scans `Unable to assess` single-year rows to flag both **region reclassifications** (matching normalized province + LGU name + type across differing regions, e.g., RA 12000 Negros Island Region in FY2024–FY2025) and **same-region spelling variants** (`SequenceMatcher >= 0.75`, e.g., `Ozamis City` / `Ozamiz City`, `Roseller T. Lim` / `Roseller Lim`) as review suggestions. A spelling suggestion requires a unique candidate on both sides and is suppressed if either fiscal panel lists both exact identities in the same year.

### 5.2 Annual Regular Income (ARI) Context, Composition & Normalization
- Reads `data/LGF/ARI/lgu_ari_2009_2025.parquet` (`29,107 rows × 37 columns`) read-only using nominal pesos per `DATA_DICTIONARY_ARI.md §6` (ignoring the stale `"PHP_million"` title label and flagging FY2022 `source_units == "unknown"`).
- Matches the ending fiscal year's positive ARI (`ANNUAL REGULAR INCOME (ARI) | TOTAL OTHER SHARES FROM NATIONAL TAX COLLECTION`) using exact 4-tuple lookup first, with deterministic fallback to the official Data Dictionary composite key `lgu_key` (`province_norm::lgu_norm` + `lgutype` per `DATA_DICTIONARY_ARI.md §8`) when casing, punctuation, or `REGION` labels differ (recovering 62 of 65 unmatched assessable LGUs in FY2024, including all 3 previously unmatched flagged LGUs).
- Computes `Gap / ARI (%) = 100 * (app_70 - exp_70) / ARI` as a prioritization aid alongside peso gap, and exposes **same-year ARI fiscal composition** (`NTA/IRA` transfer vs. locally sourced revenue shares recomputed directly from validated PHP component amounts across year-specific column aliases; `213/213` flagged cases resolved in FY2024, distinguishing `missing` and `invalid_denominator` states cleanly). Note: Actual ARI provides fiscal context and cannot verify compliance with RA 10121's 5% floor because the statute uses *estimated* regular revenue.
- **Supplementary-Data Gate (`docs/refinement-validation.md`):** BLGF SRE, PSA Poverty (`subnational_poverty_incidence_2018_2023.parquet`), and PSA Environment tables were audited directly and rejected because SRE overlaps ARI transfers while differing in accounting scope, PSA Poverty lacks municipal granularity and has unresolved hierarchy defects, and no LGU hazard/event dataset exists in the repository.

### 5.3 Supplementary Statutory Indicators (Non-Screening Context)
- **Over-expenditure (`>100%`):** Flags valid filings where `exp_70 > app_70` or `exp_total > app_total` (RA 7160 §305(a); `DATA_DICTIONARY_LDRRMF.md §9.3`) with a neutral badge and reconciliation note rather than a green pass badge.
- **QRF Allocation Below 30% (`RA 10121 §21`):** Flags valid latest-year filings where `app_30 < 0.30 * app_total - 0.02` (non-blocking statutory note on the brief and queue).
- **5-Year Special Trust Fund Reversion Check (`RA 10121 §21`):** When `FY(year - 5)` is present in the panel with a positive reported gap (`app_total - exp_total > 0`), prompts the reviewer to verify 5-year STF aging and General Fund reversion.

### 5.4 FY2026 Budget Flow Reconciliation (`suri_pondo/budget_flow.py`)
- Loads `data/LGF/NTA/allotments.parquet` (`43,709` rows from DBM COMPASS FY2027 export, verified to sum exactly to **₱1,190,509,672,000** per DBM LBM No. 92-B) and `data/LGF/NTA/boundaries.parquet`.
- Reconciles optional local release, receipt, transfer, and compliance records (`SURI_PONDO_BUDGET_EVIDENCE` JSON) in exact integer centavos (`Reconciled`, `Partial release`, `Partial receipt`, `Amount discrepancy`, or `Missing release/receipt evidence`). Unsupported compliance assertions are constrained to **`Insufficient evidence`**.

### 5.5 Flood-Control Contract Screening (`suri_pondo/flood_contracts.py`)
- **Verified Exact Join:** Connects all **9,855** component rows (`9,698` distinct contracts) in `data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet` (edited **2025-08-04**) one-to-one with `data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet` (snapshot **2025-11-29**) via `contract_id`, filtered read-only to the **FY2021–FY2024** pilot (`9,774` rows; `9,646` distinct contracts).
- **Schedule Variance (OCP R067 Adaptation):** Among `9,639` Completed contracts with chronological start, original target, and snapshot-bounded actual completion dates (`7` excluded as non-Completed or missing dates), computes the largest component difference (`finished - target`) and retains its source `global_id`. Screens **`>90 days`** by default (`508`, or `5.3%`), alongside **`>60 days`** (`686`) and **`>30 days`** (`892`) sensitivity views. Across the full flood extract, **4,269** component rows show an exact 1-day positive difference, flagged explicitly as a reporting/date-convention artifact.
- **Award-to-ABC Ratio (OCP R031 Proxy):** Evaluates `contract_cost / abc` across single-source-row contracts (`source_rows == 1` across the full extract) within each `typeof_work` peer group having at least `30` eligible contracts and positive IQR, flagging ratios at or above `Q3 + 1.5 × IQR` (`92` of `9,498` eligible contracts; `109` multi-row contracts and `39` in small `<30` peer groups explicitly excluded).
- **Contract costs:** Sum the recorded FY2021–FY2024 component costs once per contract. At the default threshold the 599 flagged contracts total **₱25,735,890,474.07** in recorded pilot costs. A missing component cost makes its contract total and any flagged total containing it unavailable.
- **Data-Quality & Payment Caveats:** DPWH `amount_paid_php` is **₱0 across all 248,220 rows** (unusable for expenditure claims); original flood-file coordinates pass validation on **0 / 9,855** rows (joined DPWH coordinates pass on **9,698 / 9,698** contracts); national DPWH infrastructure contracts remain strictly separate from local LGU LDRRMF funds.

### 5.6 Known Structural Caveats
- **FY2017 ARI gap:** `1,649` rows (~68 fewer LGUs than adjacent years; lower bound).
- **FY2022 Mandanas–Garcia structural break:** IRA renamed to NTA with expanded national-tax base (`DATA_DICTIONARY_ARI.md §7(a)`).
- **FY2025 Preliminary data:** Subject to BLGF audit; reflects RA 12000 Negros Island Region shifts in LDRRMF.
- **Filing gap ≠ verified cash:** Establishing cash availability, implementation delay, or misuse requires work plans, obligation registers, trust-fund ledgers, vouchers, and inspection records.

---

## 6. Insights and Analyses (Policy Recommendations Document)

### Key Empirical Findings

1. **Concentrated, Persistent Underspending (`FY2023–FY2024` Baseline):**
   - Out of **1,723** distinct LGU keys observed in FY2023–FY2024, **1,686** are assessable (`7` appeared only in FY2023, `16` only in FY2024, and `14` matched pairs failed fiscal checks).
   - **213 of 1,686 assessable LGUs (`12.6%`)** spent strictly under 50% of their 70% program appropriation in **both** FY2023 and FY2024 (`140` or `8.3%` under a 40% cutoff; `321` or `19.0%` under a 60% cutoff).
   - Among the 468 LGUs below 50% in FY2023, **45.5% (`213`) stayed below 50%** in FY2024 while `255` moved to `>=50%`; an additional **131** LGUs crossed below the cutoff (`>=50%` in FY2023 → `<50%` in FY2024).
   - Across the 213 recurring cases, the FY2024 program appropriation less reported expenditure totals **₱11.07 billion** (median **₱8.06 million**; interquartile range **₱4.19 million – ₱38.29 million**).
2. **Materiality Scaling via Annual Regular Income (`ARI`) Reorders Priority:**
   - Sorting recurring cases by raw peso gap vs. `Gap / ARI (%)` produces **only 4 overlapping LGUs in the top 10** (`analysis/suri-pondo-dataset-re-audit.pdf`): three smaller municipalities enter the top 10 when scaled by local regular income (among the 210 exact-matched flagged cases in the initial audit, median `Gap / ARI` was **2.56%**).
   - **Illustrative Case — Boliney, Abra (Municipality, CAR):** Program utilization fell from **90.0%** (FY2022) to **24.8%** (FY2023: `₱1,000,000.00 / ₱4,025,000.00`) and **10.6%** (FY2024: `₱500,000.00 / ₱4,719,197.52`), leaving a FY2024 program gap of **₱4,219,197.52** (`3.70%` of its ₱114.03M FY2024 ARI, composed of **99.76%** NTA and **0.24%** locally sourced revenue—contrasting with self-financing HUCs such as Cebu City at **33.69%** NTA and **59.51%** LSR). Its FY2024 QRF allocation (`₱1,729,458.89` of `₱6,448,656.41`, or `26.8%`) is also below the 30% statutory split, with ₱0 QRF spent.
3. **Why Separate 70% Program Screening, Statutory Flags, and Identity Preservation Matter:**
   - **QRF Separation:** In FY2024, **727 of 1,678** assessable LGUs with positive QRF appropriations reported ₱0 QRF spending; **120** were already on the recurring program agenda. Using zero QRF spending as another trigger would add **607** LGUs. Determining whether these additional cases warrant review requires event and declaration records. Conversely, under the statutory tolerance rule (`app_30 < 0.30 * app_total - ₱0.02`), **393 of 1,709** valid FY2024 filings (**389 of 1,686** FY2023–FY2024 assessable pairs; `244` under a stricter `<29.5%` cutoff, `8` allocating `0%`) had QRF shares below 30%, warranting budget verification under RA 10121 §21.
   - **Over-Expenditure (`>100%`) Anomalies:** **22** assessable LGUs in FY2023–FY2024 reported `>100%` 70% program spending (e.g., Parañaque City `221.0%` / `-₱475.29M` gap in FY2024), requiring ledger reconciliation to determine whether prior-year STF disbursements or supplemental budgets explain the difference.
   - **Identity Fragility & RA 12000 (NIR):** Capitalization and spelling discrepancies (`Maguindanao Del Norte` vs `del Norte`, `Laua-An` vs `Laua-an`, `Island Garden City Of Samal` vs `of Samal`, `Ozamis`/`Ozamiz`, `Roseller T. Lim`/`Roseller Lim`) and the FY2025 Negros Island Region reclassification (**66 LGUs**) break exact-string joins across BLGF workbooks unless normalized `lgu_key` / PSGC codes are used.
   - **FY2026 NTA Baseline Integrity:** The DBM COMPASS FY2027 export reconciles cleanly to **₱1,190,509,672,000** across 82 provinces + MMDA (`₱273.82B`), 149 cities (`₱274.10B`), 1,491 municipalities (`₱404.49B`), and 41,986 barangay entries (`₱238.10B`, including 73 superseded ₱0 rows).
4. **National Flood-Control Contract Triage (`FY2021–FY2024` Pilot, [`analysis/flood_contract_review.md`](analysis/flood_contract_review.md)):**
   - Out of **9,646** FY2021–FY2024 flood-control contracts matched one-to-one to DPWH records, **599** meet at least one documentary screening signal (`507` >90-day schedule variance only, `91` work-type award-to-ABC outliers only, and `1` contract meeting both rules).
   - **Illustrative Office & Contract Pilot — Capiz 2nd DEO / `22GP0062`:** Across `15` contracts implemented by Capiz 2nd District Engineering Office, `2` meet the review threshold (`22GP0056` at `+122 days`; and `22GP0062` in Dumarao, Capiz at **`+116 days`** [`2023-10-15` target → `2024-02-08` actual] and **`102.37%`** award-to-ABC [`₱43,225,821.07 / ₱42,225,822.30`] above the `100.77%` cutoff across `6,152` Flood Mitigation Structure peers). Both signals prompt requests for completion certificates, approved extensions (DPWH DO 166, s. 2024), ABC breakdowns, and signed contracts—not conclusions of irregularity.

### Actionable Policy Recommendations

1. **Institutionalize a Two-Year `<50%` Pre-Budget Triage Rule in LDRRMC Hearings (RA 10121 §21):**  
   Adopt recurring two-year `<50%` program utilization as a standardized, non-punitive agenda filter before annual budget approval—focusing council time on persistent gaps (`213` LGUs) rather than single-year fluctuations, while keeping LGUs newly below the cutoff (`131` cases) available for optional referral.
2. **Mandate COA Circular No. 2012-002 Ledger Reconciliation on Flagged Cases:**  
   Require the LDRRMO and Local Accounting Office to submit a 4-item verification packet for every flagged case: (a) LDRRMF Investment Plan & activity status, (b) obligation register / procurement milestones, (c) Trust Liability–DRRM subsidiary ledger separating MOOE/QRF Special Trust Fund transfers (§5.1.10) from General Fund continuing Capital Outlay (§5.1.11), and (d) 5-year STF reversion status under RA 10121 §21.
3. **Prioritize Small-Budget LGUs Using `Gap / ARI (%)` & Separate QRF Legal Checks:**  
   Order regional oversight queues using both peso gap and `Gap / ARI (%)` so high-materiality municipalities are not crowded out by large HUCs. Screen `QRF < 30%` allocations during budget review, and evaluate QRF zero-spending strictly against Sanggunian/Presidential State of Calamity declarations (JMC No. 2013-1).
4. **Standardize 10-Digit PSGC Keys Across BLGF LIFT / eSRE Submissions:**  
   Mandate permanent PSGC codes in BLGF LDRRMF, ARI, and SRE exports so spelling edits (`Ozamis`/`Ozamiz`) and regional reorganizations (`RA 12000` NIR) do not sever longitudinal audit trails.
5. **Pilot Against Existing Regional BLGF/RDRRMC Reviews:**  
   As recommended in [analysis/suri-pondo-merit-review.pdf](analysis/suri-pondo-merit-review.pdf) and [analysis/suri-pondo-policy-brief.pdf](analysis/suri-pondo-policy-brief.pdf), evaluate Suri-Pondo in a live regional pilot measuring dossier preparation time, share of cases closed with documentary evidence by due date, and milestone completion against existing quarterly BLGF utilization briefings.
6. **Integrate Flood-Control Contract Exceptions into Project Monitoring Committee Desk Reviews (Separate from Local Councils):**  
   Adopt contract-level screening (`>90d` completion variance and work-type `Q3 + 1.5·IQR` award outliers) inside RPMES / Project Monitoring Committee dockets addressed strictly to named DPWH District Engineering Offices, paired with mandatory snapshot-date and `amount_paid_php` disclosures so national GAA contracts are never conflated with local LDRRMF balances.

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

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

### Workspace Walkthrough & Worked Example
- **Overview (`/`):** Review the compact 3-measure FY2023–FY2024 hearing strip (`213` recurring cases at `12.6%` of `1,686` assessable, `₱11.07B` reported program gap with non-cash caveat, `37` unable to assess at `2.1%` of `1,723` observed), switch **Priority flagged LGUs** between `Program gap (PHP)` and `Gap / ARI (%)`, explore **Regional screening rates**, test thresholds in the exploratory read-only **Rule simulator** (`40%`, `50%`, `60%`, or `10%–90%`), inspect **Fell below 50%** (`131` LGUs, with the eight largest declines ranked by percentage-point change), **Identity splits** (spelling variants and RA 12000 region transfers), and **Multi-year trend** (`FY2018–FY2025`).
- **LGU screening (`/agenda`):** See review rows and the **Selected LGU** preview directly in the opening viewport; filter by year pair, region, province, LGU type, screening cohort (`Flagged`, `Outside rule`, `Unable to assess`, `Assessable`, `All observed`, `Fell below 50%`), or search text; sort by `Program gap (PHP)`, `Gap / ARI (%)`, or `LGU name`; click **Export filtered agenda** for the filtered meeting docket. Returning from a brief preserves filters, page, selected row, and keyboard focus.
- **Worked Example (Boliney, Abra):** Keep `FY2023–FY2024`, filter **Region** = `CAR`, **Province** = `Abra`, **LGU type** = `Municipality`, **Screening result** = `Meets review rule`, and open **Boliney**. Inspect its concise finding, copyable hearing prompt, `24.8%`/`10.6%` 50% threshold bars, FY2024 program gap (`₱4,219,197.52`, `3.70%` of ARI), **ARI fiscal composition** (`99.76%` NTA / `0.24%` LSR), source workbooks (`FY2023-LDRRMF-by-LGU.xlsx` / `FY2024-LDRRMF-by-LGU.xlsx`), QRF `<30%` and 5-year STF reversion notes, and recommended records to check. Click **Print brief** for the 1-page A4 sheet (also test **Cebu City** for the continuous FY2018–FY2025 history chart with its FY2021 gap break and `426.9%` outlier callout).
- **Budget Flow (`/budget-flow`):** Browse FY2026 NTA statutory allotments across provinces, cities, municipalities, and barangays on the offline Leaflet map (with tier-specific choropleth ranges) and table; drill from provinces to municipalities or cities; view explicit evidence coverage when supplemental evidence is not loaded, or set `SURI_PONDO_BUDGET_EVIDENCE=/abs/path/to/evidence.json` (see [`data/LGF/NTA/README.md`](data/LGF/NTA/README.md)) to reconcile matching-cutoff release, receipt, transfer, and compliance records.
- **Flood Contracts (`/flood-contracts`):** Screen `9,646` FY2021–FY2024 national DPWH flood-control contracts across `30d`/`60d`/`90d` schedule cutoffs and peer price outliers (`508` schedule + `92` price − `1` overlap = `599` unique; `"Payment data unavailable"`), filter to **Capiz 2nd District Engineering Office** (`15` contracts, `2` flagged), open pilot contract **`22GP0062`** (`+116 days`, `102.37%` award/ABC with labeled peer-range dot comparison), and print its 1-page A4 evidence dossier or export CSV.
- **Panel coverage (`/coverage`) & Source filings (`/sources`):** Audit annual row counts, per-period exclusion reasons (`Unable to assess` never counts as passing), all 7 screening periods, search by LGU/province/workbook/sheet, and export raw LDRRMF (`13,150 × 16`) or ARI (`29,107 × 37`) CSVs.

For contract specifications, validation evidence, and the timed walkthrough, see [`docs/refinement-contract.md`](docs/refinement-contract.md), [`docs/refinement-validation.md`](docs/refinement-validation.md), and [`docs/demo-script.md`](docs/demo-script.md).

### Environment Variables & Batch CLI
- `SURI_PONDO_BUDGET_EVIDENCE`: Absolute path to an external FY2026 NTA evidence JSON file.

```bash
python -m suri_pondo coverage
python -m suri_pondo agenda > all-period-screening.csv
python -m suri_pondo agenda --year 2024 > fy2023-2024-screening.csv
python -m suri_pondo ARI > all-ari-filings.csv
python -m suri_pondo LDRRMF > all-disaster-filings.csv
```

### Verification Tests
```bash
python -m unittest discover -s tests -v
cd frontend && bunx playwright install chromium && bun run test:e2e
```

---

## 8. Data Source(s)

### Primary Official ICARE 2026 Datasets
> *ICARE 2026 Policy Hackathon Open Data Repository, UP-NCPAG GRIT Labs.*

1. **LGU Local Disaster Risk Reduction and Management Fund (LDRRMF) Panel (FY2018–2025)** — [`data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet`](data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet) (`13,150 × 16`). Derived from Bureau of Local Government Finance (BLGF) LIFT System (`https://blgf.gov.ph/lgu-fiscal-data/`). See [`docs/DATA_DICTIONARY_LDRRMF.md`](docs/DATA_DICTIONARY_LDRRMF.md). *(FY2025 figures are preliminary.)*
2. **LGU Annual Regular Income (ARI) and Dependencies Panel (FY2009–2025)** — [`data/LGF/ARI/lgu_ari_2009_2025.parquet`](data/LGF/ARI/lgu_ari_2009_2025.parquet) (`29,107 × 37`). Derived from BLGF eSRE / LIFT System (`https://blgf.gov.ph/lgu-fiscal-data/`). See [`docs/DATA_DICTIONARY_ARI.md`](docs/DATA_DICTIONARY_ARI.md). *(Nominal pesos per §6; FY2017 partial coverage; FY2022 IRA→NTA Mandanas–Garcia transition; FY2025 preliminary.)*
3. **BetterGov.PH Flood Control Projects (FY2018–2025)** — [`data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet`](data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet) (`9,855 × 36`, `9,698` distinct contracts; edited `2025-08-04`). See [`docs/DATA_DICTIONARY_Flood_Control.md`](docs/DATA_DICTIONARY_Flood_Control.md). *(0/9,855 original coords pass validation; 4,269 component rows exhibit a 1-day positive target/actual difference.)*
4. **DPWH Infrastructure Contracts (`FY2016–2026`)** — [`data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet`](data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet) (`248,220 × 33`; snapshot `2025-11-29`). See [`docs/DATA_DICTIONARY_DPWH_Projects.md`](docs/DATA_DICTIONARY_DPWH_Projects.md). *(Joined 100% by `contract_id` to provide verified status and map coordinates; `amount_paid_php` is ₱0 across all rows.)*
5. **Full Repository Reference:** Additional curated datasets in `data/LGF/` (`SRE`, `SEF`, `ENR`), `data/PSA/` (`Education`, `Health`, `Poverty`, `Environment`, `Crop`), and `data/BetterGov/` (`OpenHalalan`, `Open_Budget_Data`) were inspected during scope auditing (`analysis/suri_pondo_roster_audit.py`).

### Supplemental Public Data Sources (Budget Flow Module)
Per `HACKATHON_GUIDE.md §4.1`, these publicly available Philippine government portals/APIs and international datasets are cited in both this `README.md` and on the Budget Flow map/interface, and must be disclosed to the ICARE 2026 Organizing Committee:

1. **Department of Budget and Management (DBM) — *Centralized Open Monitoring Platform for Appropriations and Spending Statistics (COMPASS, EO No. 126)* & FY2026 National Tax Allotment (`LBM No. 92-B`):** [`data/LGF/NTA/allotments.parquet`](data/LGF/NTA/allotments.parquet). Portal: `https://compass.gov.ph` · Public FY2027 NTA Workbook Export API: `https://api.compass.gov.ph/api/v1/public/nta/export?fy=2027` · DBM Issuance (`LBM No. 92-B`): `https://www.dbm.gov.ph/wp-content/uploads/Issuances/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf` (reproducible via [`analysis/build_budget_flow.py`](analysis/build_budget_flow.py)). Both are publicly accessible official Philippine government sources permitted under `HACKATHON_GUIDE.md §4.1`.
2. **Philippine Administrative Boundaries (PSGC 3Q 2026):** [`data/LGF/NTA/boundaries.parquet`](data/LGF/NTA/boundaries.parquet). Simplified GeoJSON release `v1.1.1` by James Faeldon (`https://github.com/faeldon/philippines-json-maps/releases/tag/v1.1.1`, MIT License in [`data/LGF/NTA/BOUNDARY_LICENSE.txt`](data/LGF/NTA/BOUNDARY_LICENSE.txt)), derived from **NAMRIA** and **PSA** boundaries via **OCHA HDX** Common Operational Dataset (`https://data.humdata.org/dataset/cod-ab-phl`, `CC BY 3.0 IGO`).

### Ethical Use & Legal Compliance
All findings, risk flags, and thresholds are **exploratory decision-support indicators** for structural accountability—not accusations or proof of wrongdoing against specific LGUs or individuals. See [`ETHICAL_USE.md`](ETHICAL_USE.md) and [`specs/disaster-fund-review/spec.md`](specs/disaster-fund-review/spec.md).

---

## 9. Video Pitch Presentation Link

- `[TODO: Insert Unlisted YouTube URL (max 05:00 runtime) before December 07, 2026, 2:00 PM PHT]`
