# Suri-Pondo Refinement Validation Report

**Repository:** `ICARE-2026-Policy-Hackathon-Datum-Puti-Untitled`  
**Baseline Commit:** `75a81e3` · **Integrated Refinement Base:** `f183e30` (verified test baseline prior to Phase D docs & `agy-two` audit)  
**Submission Cutoff:** December 07, 2026 — 2:00 PM PHT (UTC+8) (`HACKATHON_GUIDE.md`)

---

## 1. Verified Metrics & Baseline Reconciliation

| Scope / Metric | Verified Result | Source / Rule |
|---|---|---|
| FY2023–FY2024 Observed exact keys | **1,723** | Union of `(REGION, PROVINCE, LGU NAME, LGU TYPE)` |
| FY2023–FY2024 Assessable pairs | **1,686** | Valid `PHP` filings in both FY2023 and FY2024 (`<= ₱0.02` sum tolerance) |
| FY2023–FY2024 Recurring `<50%` cases | **213** (`12.6%` of `1,686` assessable) | Exact `Decimal` `< 50%` of `70% LDRRMF` in each adjacent year |
| FY2023–FY2024 Outside rule | **1,473** (`87.4%` of `1,686` assessable) | Assessable pairs with at least one year `>= 50%` |
| FY2023–FY2024 Unable to assess | **37** (`2.1%` of `1,723` observed) | `7` FY2023-only, `16` FY2024-only (`1` also invalid), `14` paired fiscal-check failures |
| FY2023–FY2024 Reported program gap (213 cases) | **₱11,072,425,110.95** | Latest valid `app_70 - exp_70` (not verified cash on hand) |
| Sensitivity scenarios (exploratory, Overview) | **140** (`40%`), **321** (`60%`) | Exact `Decimal` cross-multiplication on the 1,686 assessable pairs |
| Fell below 50% (single-year crossing) | **131** (`₱1,589,890,370.81` FY2024 gap) | Exact `Decimal` cross-multiplication (`earlier >= 50%`, `latest < 50%`) |
| `QRF <30%` statutory allocation (`RA 10121 §21`) | **393 / 1,709** valid FY2024 filings (**389 / 1,686** assessable cohort) | `app_30 < app_total * 0.30 - ₱0.02` (`244` under `<29.5%`, `8` at `0%`) |
| Flood Control FY2021–FY2024 pilot | **9,646** distinct contracts (`9,774` components) | 100% matched `contract_id` join to DPWH records |
| Flood Flagged union (`>90d` or price outlier) | **599** (`508` schedule + `92` price − `1` both) | Disjoint cohort: `507` sched-only, `91` price-only, `1` both, `148` unassessable-only, `8,899` outside rules (`9,646` total) |
| Flood Flagged recorded pilot costs | **₱25,735,890,474.07** | Summed once per contract across pilot components |
| DPWH `amount_paid_php` | **Unavailable (`source_unusable`)** | Literal `0` across all `248,220` DPWH rows; rendered `"Payment data unavailable"` |
| FY2026 Budget Flow NTA allotments | **43,709** entries totaling **₱1,190,509,672,000** | DBM COMPASS / LBM No. 92-B statutory allotments (not confirmed releases) |

---

## 2. Supplementary-Data Decision Gate

| Dataset Inspected (`data/`) | Actual File Findings | Gate Decision |
|---|---|---|
| **Existing BLGF ARI** (`data/LGF/ARI/lgu_ari_2009_2025.parquet`) | `29,107 × 37`, FY2009–FY2025, zero duplicate keys per audited year. FY2024 matches **213/213** flagged (`210 exact + 3 lgu_key`) and **1,683/1,686** assessable (`2` unmatched: Alfonso Castaneda, San Policarpo; `1` zero-ARI: Pandag). Recomputed shares from validated PHP component amounts across year-specific aliases (`IRA`/`NTA`/`LSR` with literal `\n`). | **ACCEPTED (Deepened)** — Exposed verified same-year `fiscal_composition` (`NTA`/`IRA` vs locally-sourced revenue shares) on `/api/brief` and LGU Brief as non-causal context. |
| **BLGF SRE** (`data/LGF/SRE/lgu_finance_1992_2025.parquet`) | `57,826 × 112`, FY1992–FY2025. Transfers match ARI NTA within ₱0.02 (`1,621/1,621`), while operating income and local-source definitions match only `4/1,694` and `5/1,694`. Mixed era headers (`In Php Million` label vs nominal pesos from FY2009); cash balances are not an LDRRMF subledger. | **REJECTED** — High schema/accounting-basis risk without new hearing signal beyond ARI. |
| **PSA Poverty** (`data/PSA/Poverty/Poverty_Thresholds_Incidence/subnational_poverty_incidence_2018_2023.parquet`) | `470 × 18` across `2018/2021/2023` waves only (no 2024/2025). National/Region/Province/HUC grain only (zero municipal rows); 15 excluding-city dual series; hierarchy defects (split Maguindanao & Pateros coded HUC; Isabela City/Lapu-Lapu/General Santos coded Province). | **REJECTED** — Provincial estimates cannot proxy municipal spending; hierarchy crosswalk exceeds budget. |
| **PSA Environment** (`data/PSA/Environment/*`) | 11 tables across 5 folders (GHG, water/energy accounts, waste, 2021 land class, air/water station quality). Zero LGU flood hazard, event, declaration, or damage tables. | **REJECTED** — No valid hazard/event dataset exists in repository. |
| **Existing Selected AIPs** (`frontend/src/lib/annualInvestmentPrograms.ts`) | 2 cited pilot entries (`Molave` FY2024, `La Union` FY2025). | **KEPT + REWORDED** — Retained pilot entries with caveats; updated empty state copy so unindexed LGUs never imply lack of an AIP. |

---

## 3. Executed Checks on Integrated `main` (`f183e30`)

| Check | Command | Outcome | Notes |
|---|---|---|---|
| TypeScript check | `cd frontend && bunx tsc --noEmit` | **Exit 0** (0 errors) | Clean across all `frontend/src` modules |
| Production build | `cd frontend && bun run build` | **Exit 0** (`3,364` modules) | Built `frontend/dist` (dependency `"use client"` warnings only) |
| Backend unit tests | `PYTHONDONTWRITEBYTECODE=1 .venv/bin/python -m unittest discover -s tests -v` | **37 / 37 OK** (`64.462s`) | Includes Decimal `49.99%` boundary, `QRF <30%` counts, ARI composition aliases & Pandag/unmatched states, 8-year history gap/outlier, Coverage exclusion reasons, Sources CSV/JSON parity, Flood disjoint cohort & payment unavailable, Budget Flow evidence coverage |
| Browser E2E + Print PDFs | `cd frontend && PYTHON=.../.venv/bin/python PYTHONDONTWRITEBYTECODE=1 bun run test:e2e` | **12 / 12 passed** (`1.6m`) | Covered desktop `1366x768` & mobile `390x844` overflow, Overview toggle & viewport-1 Queue, filter/sort/focus restoration, Agenda/Flood/Sources CSV parity, Boliney/Goa/Parañaque/Bantayan/Sagada/Cebu City states, Budget Flow map-off fallback & cutoff gating, Spotlight Escape focus, and `pdfinfo`+`pdftotext` A4 1-page print verification for Boliney, `22GP0062`, and `21K00294` |

---

## 4. Visual Capture & Print Outputs

- **Baseline Screenshots (`75a81e3`, T3 `preview_*` at `1366x768`):**
  - `/` (`browser-screenshot-localhost-mxbu3p2e-e1c7f4b1.png`) — showed squished blank sparklines, 4 equal-weight KPI cards, clipped `MIMAROPA Regi...`.
  - `/agenda` (`browser-screenshot-localhost-mxbu3zde-4bfcc594.png`) — showed stacked charts pushing queue rows to `y=691`, `12.4%` observed vs `12.6%` assessable mismatch.
  - `/brief` (`browser-screenshot-localhost-mxbu49fg-34de737f.png`) — centavo-cluttered prose & gauges.
  - `/flood-contracts` (`browser-screenshot-localhost-mxbu4i08-869b2788.png`) — `Paid ₱0 (unavailable)` and colliding arc gauge text.
  - `/budget-flow` (`browser-screenshot-localhost-mxbu4rip-71849d24.png`) — `"Direct LGU releases"` subtitle, 100%-grey donut, flat Province map legend, clipped Allotment table columns.
  - `/coverage` (`browser-screenshot-localhost-mxbu50h9-df76712f.png`), `/sources` (`browser-screenshot-localhost-mxbu5cyq-4d26c6bb.png`) — clipped `202...` axis & 25-row page distribution bar chart.
- **After-Refinement Screenshots (`b0d957b`, T3 `preview_*` + `agent-browser` fallback after background-tab frame error):**
  - `/` (`browser-screenshot-localhost-mxbvqy41-961a0d2c.png`): 3-measure strip, visible non-cash caveat, `Program gap (PHP)` | `Gap / ARI (%)` toggle, `Review 213 LGUs`, unclipped `MIMAROPA Region`.
  - `/agenda` (`browser-screenshot-localhost-mxbvrcpr-f973667d.png`): compact cohort strip (`12.6% of assessable`), synchronized tabs/select, 6+ rows + `Selected LGU` preview in viewport 1.
  - `/brief` Boliney (`browser-screenshot-localhost-mxbvrt8z-f4df78e5.png`) & Cebu City (`browser-screenshot-localhost-mxbvsihv-7f3e9c1d.png`, `browser-screenshot-localhost-mxbvt65g-b758722d.png`): concise finding + `Copy hearing prompt`, `UtilMeter` 50% bars, ARI fiscal composition (`33.69%` NTA / `59.51%` LSR), continuous FY2018–FY2025 axis with FY2021 null break & `426.9%` capped outlier reconciliation.
  - `/flood-contracts` (`browser-screenshot-localhost-mxbvtnjn-21baeadb.png`) & `22GP0062` dossier (`after-22gp0062-dossier.png`, `after-22gp0062-dotplot.png`): union arithmetic, clean metric bars, labeled peer-range dot comparison (`100% ABC` ref), `"Payment data unavailable"`.
  - `/budget-flow` (`after-budget-flow.png`), `/coverage` (`after-coverage.png`), `/sources` (`after-sources.png`): statutory allotments title, evidence-coverage banner, tier-specific legend, unclipped Allotment column, exclusion definitions, and clean source lookup.
  - *Tool note:* T3 `preview_snapshot` returned `The browser is not producing screenshot frames. For a desktop tab, show or restore the T3 Code window and try again.` twice on `22GP0062`; remaining after-captures switched to `mcp_agent-browser` (`suri-after-capture`) per browser-fallback policy.

---

## 5. Known Limitations & Pre-Submission Items

- **Read-only boundary:** Annual BLGF filings report appropriations and reported expenditure, not verified cash balances, trust-fund subledgers, work-plan status, or calamity declarations.
- **Unverified external evidence:** Default Budget Flow ships with `0 / 43,709` supplemental release/receipt proofs unless `SURI_PONDO_BUDGET_EVIDENCE` is supplied; DPWH `amount_paid_php` is unusable across the snapshot.
- **Remaining submission placeholders:** Team member roles/affiliations (`README.md` §2), Unlisted YouTube pitch URL (`README.md` §9, max `05:00`), Organizing Committee supplemental-source notification for DBM COMPASS / `philippines-json-maps`, and final repository naming check (`icare2026-[team-name]-[project-name]`) remain for final submission prep before **December 07, 2026, 2:00 PM PHT**.
