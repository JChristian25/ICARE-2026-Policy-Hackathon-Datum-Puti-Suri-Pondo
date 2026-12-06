# Suri-Pondo Refinement Contract (Phase B Frozen Baseline)

**Project:** Suri-Pondo (Team Datum Puti — ICARE 2026 Policy Hackathon)  
**Baseline HEAD:** `75a81e3` · **Contract Owner:** `agy-one` (Parent / Sole Integrator)  
**Submission Cutoff:** December 07, 2026 — 2:00 PM PHT (UTC+8) (`HACKATHON_GUIDE.md`)  
**Work Budget Allocation:** ~75% engineering/UI refinement & verification across Wave 1–2; ~25% reserved for final integration, live browser/A4 print inspection, independent `agy-two` audit (Phase D), and the `<5:00` demo script.

---

## 1. Mission, Persona, and Screen Flow

- **Primary Persona:** LDRRMC secretariat or council technical analyst preparing a pre-budget disaster-fund utilization review under **RA 10121 §21** and **COA Circular No. 2012-002**.
- **Primary Journey (Local LDRRMF Review):**  
  `Overview (/)` → `LGU screening queue (/agenda)` → `LGU brief (/brief?id=...)` → `Source verification (/coverage, /sources)` → `1-page A4 printable brief & UTF-8 CSV agenda`.
- **Secondary Companion Journey (National DPWH Flood Contracts — Strictly Separate Authority):**  
  `Flood contracts queue (/flood-contracts)` → `In-place contract inspector` → `Contract dossier (/flood-contracts?contract=...)` → `1-page A4 printable dossier & CSV docket`.
- **Supporting Modules:** `Budget Flow (/budget-flow)` (FY2026 DBM statutory NTA allotments & optional external evidence), `Panel coverage (/coverage)`, `Source filings (/sources)`.
- **Institutional Boundary:** Local LDRRMF (BLGF LIFT/eSRE; LDRRMC hearing) and national DPWH flood-control contracts (BetterGov/DPWH GAA; PMC desk review) must remain visibly distinguished in every header, preview, brief/dossier, and export. Their money, actors, periods, and conclusions must never be combined.
- **Explicit Cuts (Out of Scope):** No SRE / PSA Poverty / PSA Environment ingestion; no stateful review database, login, or write APIs (`FR-09`/`AC-07`); no manual expansion of hardcoded AIP entries; no new LDRRMF/Flood maps; no custom-threshold `/agenda` export workflows.

---

## 2. Supplementary-Data Decision Gate (Frozen: Zero New Data Families)

| Candidate Dataset | Audited Evidence (`data/` Parquet Inspection) | Decision | UI / Analytical Treatment |
|---|---|---|---|
| **Existing BLGF ARI** (`data/LGF/ARI/lgu_ari_2009_2025.parquet`) | `29,107 × 37`, FY2009–FY2025, 0 exact/normalized key duplicates per audited year. FY2024 coverage: **213/213** flagged (`210 exact + 3 lgu_key`), **1,683/1,686** assessable (`2 unmatched`: Alfonso Castaneda, San Policarpo; `1 zero-ARI`: Pandag). Columns across eras: FY2018–2022 `INTERNAL REVENUE ALLOTMENT (IRA) \| TOTAL LOCALLY - SOURCED REVENUE (LSR)` & `LOCALLY SOURCED REVENUE (LSR) \| TOTAL LOCALLY - SOURCED REVENUE (LSR)`; FY2023 `NATIONAL TAX ALLOTMENT\n(NTA) \| TOTAL LOCALLY - SOURCED REVENUE (LSR)` & same long LSR column; FY2024–2025 `NATIONAL TAX ALLOTMENT\n(NTA) \| TOTAL LSR` & `LOCALLY SOURCED REVENUE (LSR) \| TOTAL LSR` (literal `\n` in NTA header). Raw dependency columns are fractions (`0–1`) with minor disagreements in FY2018 (15/16) & FY2021 (8). | **ACCEPT (Deepen Existing)** | Expose verified same-year `fiscal_composition` on `/api/brief` and `Brief.tsx` using PHP amounts (`component / positive ARI * 100`), never blindly trusting stored fractions or forcing transfer + LSR = 100%. Label strictly as non-screening context; missing/zero-ARI states leave screening intact. |
| **BLGF SRE** (`data/LGF/SRE/lgu_finance_1992_2025.parquet`) | `57,826 × 112`, FY1992–FY2025. Transfer figures match ARI NTA within ₱0.02 on `1,621/1,621` (FY2024 exact), while operating-income & local-source definitions diverge (`4/1,694` and `5/1,694`). Three schema eras, `In Php Million` label vs nominal pesos jump in FY2009, and broad SRE cash is not a verified LDRRMF subledger. | **REJECT** | Do not ingest; high schema/accounting-basis risk with no new hearing question beyond ARI. |
| **PSA Poverty** (`data/PSA/Poverty/Poverty_Thresholds_Incidence/subnational_poverty_incidence_2018_2023.parquet`) | `470 × 18` across `2018`, `2021`, `2023` FIES waves only (no 2024/2025). National/Region/Province/HUC grain only (zero municipal rows); 15 excluding-city dual series; hierarchy defects (`Maguindanao del Norte/Sur` & `Pateros` coded HUC; `Isabela City`/`Lapu-Lapu`/`General Santos` coded Province; replacement chars in Las Piñas/Parañaque). | **REJECT** | Do not ingest; provincial poverty cannot be imputed onto municipalities, and crosswalk repair exceeds budget. |
| **PSA Environment** (`data/PSA/Environment/*`) | 11 tables across 5 folders (GHG, roundwood, NCR pollutants, energy/minerals, national water accounts, regional waste, 2021 land classification, station air/water quality). Zero LGU flood hazard, disaster event, calamity declaration, or damage tables. | **REJECT** | Do not ingest; leave hazard exposure & event-based QRF drawdown verification explicitly as documentary requests. |
| **Existing Selected AIPs** (`frontend/src/lib/annualInvestmentPrograms.ts`) | Contains 2 cited pilot entries (Molave FY2024, La Union FY2025). | **KEEP AS-IS + FIX COPY** | Preserve both pilot entries with caveats (planned ≠ expenditure/delivery; mixed funding ≠ wholly DRRM; partial sample). Demote empty state and state clearly that BLGF filings exclude AIPs (never imply an LGU lacks a plan). |

---

## 3. KPI Dictionary & Arithmetic Invariants

- **Published FY2023–FY2024 LGU Baseline (Preserved):**
  - Observed exact keys: **1,723** (`1,686` assessable; `37` unable to assess = `7` FY2023-only + `16` FY2024-only + `14` matched pairs failing fiscal checks; 1 FY2024-only row also fails fiscal validation).
  - Recurring review cases (`< 50%` strictly in BOTH years via `Decimal` before rounding): **213** (`12.6%` of `1,686` assessable); **1,473** outside rule.
  - Reported program gap (latest valid year `app_70 - exp_70` across 213 cases): **₱11,072,425,110.95** (not verified cash on hand).
  - Sensitivity cutoffs (Overview exploratory only): `40%` → **140** (`8.3%` of assessable); `60%` → **321** (`19.0%` of assessable).
- **Denominator Consistency Rule:**
  - Review rate numerator/denominator is always `meets / assessable` (e.g., `213 / 1,686 = 12.6%`).
  - Unable-to-assess share is always `unable / observed` (e.g., `37 / 1,723 = 2.1%`).
  - On `Agenda`, population counts (`assessable`, `meets`, `outside`, `unable`, `decline_count`) remain scoped strictly to `(year, region, province, lgu_type)`. `result`, `decline`, and text `q` filter ONLY `matched_rows` (`total`).
- **`Fell below 50%` Precision Rule:** Both `/api/overview` and `/api/agenda?decline=1` must classify using exact `Decimal` cross-multiplication (`earlier_exp_70 * 100 >= earlier_app_70 * 50` AND `latest_exp_70 * 100 < latest_app_70 * 50`), never rounded `Latest %` floats.
- **Over-expenditure (`>100%`) & `QRF <30%`:**
  - `>100%` reported utilization must NEVER be clipped in data or styled green (`OK`); use neutral slate across `StatusBadge`, `UtilMeter`, `Gauge`, and `Spotlight`.
  - `QRF <30% (RA 10121 §21)` retains `app_30 < app_total * Decimal("0.30") - Decimal("0.02")`; verified FY2024 counts pinned in tests are **393 of 1,709** valid FY2024 filings (**389 of 1,686** FY2023–FY2024 assessable pairs).
- **Flood Contracts Baseline (`FY2021–FY2024` Pilot, Preserved):**
  - **9,646** distinct contracts (`9,774` components). **599** flagged = **508** schedule (`>90d`) + **92** price (`>= Q3 + 1.5*IQR`) − **1** overlap (`507` schedule-only, `91` price-only, `1` both); **148** unassessable-only (`155` unassessable total minus `7` overlap with flagged); **8,899** assessed outside rules. Recorded pilot costs for 599 flagged = **₱25,735,890,474.07**.
  - DPWH `amount_paid_php` (`0` across all `248,220` rows) must NEVER display as `₱0` in contract cards/inspectors/dossiers/prints; always render **`Payment data unavailable`** (`source_unusable`).
- **FY2026 Budget Flow Baseline (Preserved):**
  - **43,709** DBM COMPASS / LBM No. 92-B rows summing to **₱1,190,509,672,000** statutory allotments (**NOT** confirmed Treasury releases). Default empty evidence shows unverified status without implying compliance from `0` confirmed non-compliance.

---

## 4. Frozen Backend API Contracts (`Codex-Jh1` Owner)

All additions are backward-compatible and strictly read-only (`GET` only):

1. `GET /api/overview`:
   - Add `screening_rule: { threshold_pct: 50, operator: "lt", years_required: 2 }`.
   - Add `scenario_rule: { threshold_pct: int, operator: "lt", years_required: 2, exploratory: true }`.
   - Add `rates: { flagged_of_assessable_pct: float | null, unable_of_observed_pct: float | null }`.
   - Use exact `Decimal` cross-multiplication in `sharp_declines_count` / `sharp_declines_top`.
2. `GET /api/agenda` & `GET /api/agenda.csv`:
   - Support `result=Assessable` (returns all rows where `Result != "Unable to assess"`).
   - Use exact `Decimal` cross-multiplication in `decline=1`.
   - Add to JSON: `screening_rule`, `scope: { year, region, province, lgu_type }`, `rates: { flagged_of_assessable_pct, unable_of_observed_pct }`, `counts.outside`, and `matched_rows`. Keep CSV headers compatible with `AC-08`.
3. `GET /api/brief`:
   - Add `history_series`: complete `FY2018`..`FY2025` array (`{ fiscal_year, program_utilization_pct, status, reason, above_100_pct, preliminary }`) preserving every year including nulls.
   - Add `fiscal_composition`: same-year ARI composition (`{ fiscal_year, status, reason, match_method, ari_php, transfer_label, transfer_php, local_revenue_php, other_shares_php, interest_php, transfer_share_pct, local_revenue_share_pct, share_basis, preliminary, source }`) with `status` in `"available" | "missing" | "invalid_denominator"`.
   - Add `summary_finding` (concise plain-language finding, compact PHP) and `short_question` (concise hearing question without centavo clutter), retaining `question` for print/test compatibility.
   - Ensure unassessable cases without a spelling match (e.g., Bantayan FY2018–2019) still receive concrete source-verification checks in `checks`.
   - Update QRF caveat phrasing to `"zero or low reported QRF expenditure"`.
4. `GET /api/coverage`:
   - Add `exclusion_reasons` per period (`{ only_earlier, only_latest, failed_fiscal_checks, duplicate_keys, overlap_note }`).
5. `GET /api/source` & `GET /api/source.csv`:
   - Share one query helper so `q` searches case-insensitively across `LGU NAME`, `PROVINCE`, `source_file`, and `source_sheet` on both JSON and CSV.
6. `GET /api/flood-contracts` & `GET /api/flood-contracts/{contract_id}`:
   - Add structured `payment: { value_php: null, status: "source_unusable", reason_code: "DPWH_PAID_ALL_ZERO", label: "Payment data unavailable", detail: str }`.
   - Add nullable boolean `schedule_check: { flagged: bool | null, status: "eligible" | "unavailable", reason: str | null }` and `price_check`.
   - Add `summary.cohort_breakdown: { schedule_only, price_only, both, unassessable_only, assessed_outside_rules, total_contracts }`.
   - Update dossier `caveats` text to state `"Payment data unavailable"` without leading `₱0`; guard price question phrasing on `award_to_abc > 1.0`.
7. `GET /api/budget-flow`:
   - Add `evidence_coverage: { total_records, with_release_evidence, with_receipt_evidence, with_compliance_finding, has_supplemental_evidence }` over the full filtered scope.

---

## 5. Shared Frontend UI, Router & Styling Contracts (`Codex-JCl` Owner)

1. `PageHeader.tsx`: Optional `authority?: ReactNode` and `period?: ReactNode` slots visible on screen and print.
2. `StatusBadge.tsx`: Export `AuthorityTag`, `UnavailableTag`, `ScreeningBadge` (neutral for `Over-expenditure (>100%)`), and `ComplianceBadge`.
3. `UtilMeter.tsx`: Render neutral `util-meter-neutral` fill when `pct > 100`.
4. `router.ts`: Export `rememberAgendaSelection`, `consumeAgendaSelection`, `rememberFloodSelection`, `consumeFloodSelection` via `sessionStorage` (never leaked into CSV URLs).
5. `Spotlight.tsx`: Add `useEffect` dependency array, restore focus to opener on close/Escape, add ARIA combobox attributes, ignore Enter while loading, pass `flags` to `<ScreeningBadge>`, clarify `Search LGU (LDRRMF)…`.
6. `AppShell.tsx`: Group `Local LDRRMF review` (`Overview`, `LGU screening`) visibly separate from `Companion reference modules` (`Flood contracts — National DPWH`, `Budget Flow — FY2026 NTA`, `Panel coverage`, `Source filings`).
7. `styles.css`: Upgrade primary queue/control text to `14px–16px`, reserve `12px–13px` for secondary provenance, strengthen control border contrast, and provide `.queue-inspector-grid`, `.authority-pill`, `.unavailable-chip`, `.util-meter-neutral`, and `@media print` wrapping rules.

---

## 6. Disjoint File Ownership & Phase Status

| Owner | Lane / Wave | Exclusive File Ownership |
|---|---|---|
| `agy-one` (Parent) | Contract, Integration, Release Docs | `docs/refinement-contract.md`, `docs/refinement-validation.md`, `docs/demo-script.md`, `README.md`, `analysis/flood_contract_review.md`, `specs/disaster-fund-review/*` |
| `Codex-Jh1` | Wave 1 — Backend, Metrics & Tests | `suri_pondo/panels.py`, `suri_pondo/web.py`, `suri_pondo/flood_contracts.py`, `suri_pondo/budget_flow.py`, `tests/test_*.py` |
| `Codex-JCl` | Wave 1 — Shell, Primitives, Overview & Queue | `frontend/src/main.tsx`, `components/AppShell.tsx`, `components/ui/*`, `Spotlight.tsx`, `lib/router.ts`, `Overview.tsx`, `Agenda.tsx`, `styles.css`, `overview.css` |
| `Codex-Jh3llo` | Wave 2 — LGU Brief, Timeline & Flood Views | `frontend/src/Brief.tsx`, `BriefTimeline.tsx`, `FloodContracts.tsx`, `FloodDossier.tsx`, `lib/annualInvestmentPrograms.ts`, `brief.css`, `flood-contracts.css` |
| `Codex-Jmlw-a` | Wave 2 / 2.5 — Budget Flow, Coverage, Sources & E2E | `frontend/src/BudgetFlow.tsx`, `BudgetMap.tsx`, `Sources.tsx`, `budget-flow.css`, `frontend/tests/workspace.spec.ts` |

- **Phase Status:** Phase A Audits **DONE** (5/5 verified) → Phase B Contract **FROZEN** → Wave 1 (`Codex-Jh1` + `Codex-JCl`) **DONE** → Wave 2 (`Codex-Jh3llo` + `Codex-Jmlw-a`) **DONE** → Wave 2.5 (`workspace.spec.ts`) **INTEGRATED & VERIFIED** → Phase D Independent Review (`agy-two`) **ACTIVE**.

---

## 7. Remaining Open Submission Items (Deferred to Phase D / Team Pre-Cutoff)

- Team member roles/affiliations (`README.md:26-30`) and Unlisted YouTube pitch URL (`README.md:224`) remain factual placeholders unless supplied by the team prior to Dec 7, 2026 2:00 PM PHT.
- Untracked `suri_pondo/__pycache__/*.pyc` files must be untracked cleanly before final submission; untracked `analysis/*.pdf` / `.html` stay preserved locally and out of commits unless directed otherwise.
- Confirm Organizing Committee external-source disclosure for DBM COMPASS / `philippines-json-maps` and final repo naming convention (`icare2026-[team-name]-[project-name]`) prior to submission.
