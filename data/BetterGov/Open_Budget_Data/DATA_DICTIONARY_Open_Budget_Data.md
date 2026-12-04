# BETTERGOV OPEN BUDGET DATA SUITE (FY 2020–2026)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `BetterGov_Open_Budget` (4 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 05 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Department of Budget and Management (`DBM`) General Appropriations Act (`GAA`) & National Expenditure Program (`NEP`) UACS line-item datasets, compiled by **BetterGov.PH** (`CC0 1.0 Universal`) |
| **Coverage** | `FY 2020–2026` (`7` fiscal years across `39` UACS department/special-purpose groups, `136` agency codes / `423` agency descriptions, `12,322` operating units, `209,261` PREXC FPAP codes, and `18` administrative regions + `Central/Nationwide`) |
| **Unit of Observation** | UACS appropriation line item (`gaa_row_id`, `Dataset A`); `fiscal_year × department × agency × region` (`Dataset B`); `region × fiscal_year` (`Dataset C`); `fiscal_year × prexc_fpap_id` (`Dataset D`) |
| **Dimensions** | `4,538,396 × 26` (`open_budget_gaa_2020_2026`), `7,342 × 14` (`open_budget_gaa_agency_region_panel_2020_2026`), `127 × 12` (`open_budget_gaa_region_panel_2020_2026`), and `835,987 × 13` (`open_budget_nep_vs_gaa_fpap_2020_2026`) |
| **License** | Public Domain (`CC0 1.0 Universal` — BetterGov.PH / DBM / COA UACS). Cite source in all hackathon outputs. |

---

## 1. FILE DISTRIBUTION

The raw BetterGov Open Budget archive (`gaa.parquet`, `79.7 MB`, `4,538,396 × 22`; `47` `nep_*.json` batch extracts; and `7` `budget-mapping*.json` metadata files) has been cleaned, mapped to standardized UACS region names, flagged to separate structural PREXC rollups (`is_line_item == 0`) from true appropriation line items (`is_line_item == 1`), pivoted across UACS Expense Classes (`PS`, `MOOE`, `FinEx`, `CO`), and linked with NEP executive budget proposals inside `output/BetterGov_Open_Budget/` as **4 relational datasets**:

| Dataset Stem (`output/BetterGov_Open_Budget/`) | Formats | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `open_budget_gaa_2020_2026` | `.parquet` | `4,538,396 × 26` | Individual UACS GAA record (`gaa_row_id`) | Granular line-item keyword searches (e.g., `4Ps`, `TUPAD`, `AICS`, `MAIFIP`, `FMR`, `Flood Control`), UACS object-code audits (`501*`, `502*`, `506*`), and operating-unit forensics |
| `open_budget_gaa_agency_region_panel_2020_2026` | `.parquet`, `.csv`, `.xlsx` | `7,342 × 14` | `fiscal_year × department × agency × region` | Department and bureau regional distribution tracking (e.g., DPWH, DepEd, DOH, DSWD, DA regional allocations by `PS`, `MOOE`, `FinEx`, `CO`) |
| `open_budget_gaa_region_panel_2020_2026` | `.parquet`, `.csv`, `.xlsx` | `127 × 12` | `region × fiscal_year` (`2020–2026`) | Cross-panel regional regressions against PSA Poverty (`SAE`/`FIES`), BLGF LGU Fiscal (`SRE`/`ARI`), and `BetterGov_DPWH` regional panels |
| `open_budget_nep_vs_gaa_fpap_2020_2026` | `.parquet` | `835,987 × 13` | `fiscal_year × prexc_fpap_id` | Program-level comparison of Executive `NEP` proposals vs. Enacted `GAA` appropriations (see Section 7 unit & rollup rules) |

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated outputs (e.g., `fiscal_year`, `department_code`, `prexc_fpap_id`, `expense_class_short`, `amount_thousand_php`, `amount_php`) |
| **Currency units** | DBM UACS tables natively report figures in **Thousands of Philippine Pesos (`*_thousand_php`, $\text{₱'000}$)**; `*_php` columns multiply by `1,000` to express exact nominal Philippine Pesos (`PhP`) |
| **PREXC rollup vs. line item (`is_line_item`)** | In DBM GAA UACS files, `816,258` rows are hierarchical program/sub-program headers (`prexc_level` `1–6`, `expense_class_code = <NA>`, `amount_thousand_php = 0.0`), while `3,722,138` rows are actual object-level appropriations (`is_line_item == 1`). Always filter `is_line_item == 1` when summing `Dataset A` |
| **Region mapping (`region`)** | Maps UACS 2-digit region codes (`01`–`19`) to standardized region names (`NCR`, `CAR`, `Region I`–`Region XIII`, `MIMAROPA`, `NIR`, `BARMM`); nationwide/central-office items with null `uacs_region_id` are labeled `"Central/Nationwide"` |

---

## 3. DATASET A: `open_budget_gaa_2020_2026` (`4,538,396 rows × 26 columns`)

### 3.1 Program, Department & Agency Hierarchy (10 columns)

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `gaa_row_id` | `id` | `Int64` | Sequential primary key (`1` to `4,538,396`) | `1`–`4538396` |
| `fiscal_year` | `year` | `Int64` | General Appropriations Act (`GAA`) fiscal year (`7` years) | `2020`, `2021`, `2022`, `2023`, `2024`, `2025`, `2026` |
| `department_code` | `department` | `string` | 2-digit UACS Department / Special Purpose Fund code (`39` codes) | e.g., `"01"` (Congress), `"04"` (Automatic Appropriations), `"07"` (DepEd), `"18"` (DPWH) |
| `department_name` | `uacs_dpt_dsc` | `string` | Official UACS Department or Special Purpose Fund title (`44` descriptions across 2020–2026 renames) | e.g., `"Department of Public Works and Highways (DPWH)"` |
| `agency_code` | `agency` | `string` | 3-digit UACS Agency / Bureau / SUC code (`136` codes) | e.g., `"001"` (Office of the Secretary / Senate) |
| `agency_name` | `uacs_agy_dsc` | `string` | Official UACS Agency, Bureau, or State University title (`423` descriptions) | e.g., `"Office of the Secretary"`, `"Senate"` |
| `prexc_fpap_id` | `prexc_fpap_id` | `string` | 15-digit Program Expenditure Classification (`PREXC`) Funding Source / Program / Activity / Project (`FPAP`) code (`209,261` unique codes) | e.g., `"100000100001000"` |
| `prexc_level` | `prexc_level` | `string` | Hierarchical tree depth in PREXC structure (`7` = lowest leaf/project level; `24.06%` null in 2020–2021) | `"1"`–`"7"`, `<NA>` |
| `sorder` | `sorder` | `string` | Sub-order sequence code (`68.89%` null) | `"1"`, `"2"`, `<NA>` |
| `description` | `dsc` | `string` | Official GAA program, sub-program, activity, or project line-item description (`472,109` unique strings) | e.g., `"General management and supervision"` |

### 3.2 Operating Unit & Geographic UACS Identifiers (6 columns)

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `operunit_code` | `operunit` | `string` | 7-digit UACS Operating Unit code (schools, hospitals, DEOs, regional offices; `12,322` codes) | e.g., `"0000000"` |
| `operunit_name` | `uacs_oper_dsc` | `string` | Official Operating Unit name (`12,502` descriptions; `<NA>` for central-office items) | e.g., `"Palawan 3rd District Engineering Office"` |
| `operdiv_code` | `uacs_operdiv_id` | `string` | Operating Division / Sub-unit ID (`67.29%` null) | `242` distinct IDs, `<NA>` |
| `operdiv_name` | `uacs_div_dsc` | `string` | Operating Division description (`67.29%` null) | `218` distinct labels, `<NA>` |
| `uacs_region_code` | `uacs_reg_id` | `string` | Zero-padded 2-digit UACS Region code (`"01"`–`"19"`; `<NA>` for central/nationwide lump sums) | `"01"`–`"19"`, `<NA>` |
| `region` | Derived | `string` | Standardized administrative region name join-ready with BLGF, PSA, and BetterGov panels | `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"NIR"`, `"BARMM"`, `"Central/Nationwide"` |

### 3.3 Funding Source, Object of Expenditure & Appropriation Amounts (10 columns)

| Canonical code | Raw Source Field | Data Type | Units / Format | Description |
| --- | --- | --- | --- | --- |
| `fund_code` | `fundcd` | `string` | UACS Code | 8-digit UACS Funding Source code (`377` codes; e.g., `"01101101"` = Specific Budgets of NGAs) |
| `fund_subcat_name` | `uacs_fundsubcat_dsc` | `string` | Text | UACS Fund Sub-Category description (`97` categories) |
| `expense_class_code` | `uacs_exp_cd` | `string` | UACS Code | 1-digit UACS Expense Class code (`"1"`, `"2"`, `"3"`, `"6"`, or `<NA>` for header rows) |
| `expense_class_name` | `uacs_exp_dsc` | `string` | Text | Full Expense Class label (`"Personnel Services"`, `"Maintenance and Other Operating Expenses"`, `"Financial Expenses"`, `"Capital Outlays"`) |
| `expense_class_short` | Derived | `string` | Acronym | Standardized short expense class (`"PS"`, `"MOOE"`, `"FinEx"`, `"CO"`, or `<NA>`) |
| `object_code` | `uacs_sobj_cd` | `string` | UACS Code | 10-digit UACS Object of Expenditure code (`485` codes; e.g., `"5010101001"` = Basic Salary - Civilian) |
| `object_name` | `uacs_sobj_dsc` | `string` | Text | Detailed UACS Object of Expenditure description (`437` labels) |
| `amount_thousand_php` | `amt` | `float64` | `₱'000` | Enacted GAA appropriation in **Thousands of Philippine Pesos** (exact DBM unit) |
| `amount_php` | Derived | `float64` | PhP | Enacted GAA appropriation converted to **exact nominal Philippine Pesos** (`amount_thousand_php × 1,000`) |
| `is_line_item` | Derived | `Int64` | Flag (`0/1`) | `1` = Valid appropriation line item (`expense_class_code` non-null; `3,722,138` rows); `0` = PREXC structural header/rollup row (`816,258` rows) |

---

## 4. DATASET B: `open_budget_gaa_agency_region_panel_2020_2026` (`7,342 rows × 14 columns`)

Aggregated `fiscal_year × department × agency × region` panel (`is_line_item == 1` only) for tracking agency-by-region budget allocations:

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Year | GAA fiscal year (`2020`–`2026`) |
| `department_code` | `string` | — | 2-digit UACS Department code |
| `department_name` | `string` | — | UACS Department / Special Purpose Fund name |
| `agency_code` | `string` | — | 3-digit UACS Agency / Bureau code |
| `agency_name` | `string` | — | UACS Agency / Bureau name |
| `region` | `string` | — | Standardized region (`NCR`, `CAR`, `Region I`–`XIII`, `MIMAROPA`, `NIR`, `BARMM`, `Central/Nationwide`) |
| `line_item_count` | `int64` | Line Items | Number of appropriation line items (`is_line_item == 1`) |
| `unique_fpap_programs` | `int64` | Programs | Count of distinct `prexc_fpap_id` programs/projects |
| `gaa_total_thousand_php` | `float64` | `₱'000` | Total GAA appropriation (`PS + MOOE + FinEx + CO`) in Thousands of PhP |
| `ps_thousand_php` | `float64` | `₱'000` | Personnel Services (`PS`) appropriation in Thousands of PhP |
| `mooe_thousand_php` | `float64` | `₱'000` | Maintenance and Other Operating Expenses (`MOOE`) in Thousands of PhP |
| `finex_thousand_php` | `float64` | `₱'000` | Financial Expenses (`FinEx`) in Thousands of PhP |
| `co_thousand_php` | `float64` | `₱'000` | Capital Outlays (`CO`) appropriation in Thousands of PhP |
| `gaa_total_php` | `float64` | PhP | Total GAA appropriation in exact Philippine Pesos |

---

## 5. DATASET C: `open_budget_gaa_region_panel_2020_2026` (`127 rows × 12 columns`)

Macro-regional `region × fiscal_year` longitudinal panel (`18` regional units + `Central/Nationwide` across `2020–2026`):

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `region` | `string` | — | Standardized region code (note: `"Central/Nationwide"` captures central-office lump sums, Debt Service, and National Tax Allotment / Automatic Appropriations) |
| `fiscal_year` | `Int64` | Year | GAA fiscal year (`2020`–`2026`) |
| `line_item_count` | `int64` | Line Items | Total GAA appropriation line items in `region`-`fiscal_year` |
| `active_departments` | `int64` | Departments | Distinct departments with line items tagged to `region`-`fiscal_year` |
| `active_agencies` | `int64` | Agencies | Distinct agencies/bureaus with line items tagged to `region`-`fiscal_year` |
| `gaa_total_thousand_php` | `float64` | `₱'000` | Total regional GAA appropriation in Thousands of PhP |
| `ps_thousand_php` | `float64` | `₱'000` | Regional Personnel Services (`PS`) in Thousands of PhP |
| `mooe_thousand_php` | `float64` | `₱'000` | Regional `MOOE` in Thousands of PhP |
| `finex_thousand_php` | `float64` | `₱'000` | Regional Financial Expenses (`FinEx`) in Thousands of PhP |
| `co_thousand_php` | `float64` | `₱'000` | Regional Capital Outlays (`CO`) in Thousands of PhP |
| `gaa_total_php` | `float64` | PhP | Total regional GAA appropriation in exact PhP |
| `co_share_pct` | `float64` | Percent (`%`) | Capital Outlays share of total regional GAA (`(co_thousand_php / gaa_total_thousand_php) × 100`) |

---

## 6. DATASET D: `open_budget_nep_vs_gaa_fpap_2020_2026` (`835,987 rows × 13 columns`)

Program-level (`fiscal_year × prexc_fpap_id`) comparison between the President's proposed **National Expenditure Program (`NEP`)** and the enacted **General Appropriations Act (`GAA`)**:

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Year | Budget fiscal year (`2020`–`2026`) |
| `department_code` | `string` | — | 2-digit UACS Department code (matched from GAA metadata; `<NA>` for NEP-only programs dropped in GAA) |
| `department_name` | `string` | — | UACS Department name |
| `agency_code` | `string` | — | 3-digit UACS Agency code |
| `agency_name` | `string` | — | UACS Agency name |
| `prexc_fpap_id` | `string` | — | 15-digit PREXC Program/Activity/Project identifier |
| `description` | `string` | — | Program/project title |
| `nep_records` | `Int64` | Records | Number of NEP rows under `prexc_fpap_id` in `fiscal_year` |
| `gaa_line_items` | `Int64` | Line Items | Number of enacted GAA object-level line items (`is_line_item == 1`) under `prexc_fpap_id` |
| `nep_amount_thousand_php` | `float64` | `₱'000` | Sum of `amount` across NEP batch rows for `prexc_fpap_id` (see Section 7 rollup caveat) |
| `gaa_amount_thousand_php` | `float64` | `₱'000` | Enacted GAA appropriation (`is_line_item == 1`) for `prexc_fpap_id` |
| `congressional_delta_thousand_php` | `float64` | `₱'000` | `gaa_amount_thousand_php - nep_amount_thousand_php` |
| `congressional_delta_pct` | `float64` | Percent (`%`) | Percentage change from NEP proposal to enacted GAA (`(delta / nep_amount_thousand_php) × 100`) |

---

## 7. DATA QUALITY, EMPIRICAL BENCHMARKS & KNOWN ISSUES

| Issue / Benchmark | Description | Required Handling |
| --- | --- | --- |
| **Exact reconciliation of Enacted GAA totals (`2020–2026`)** | Filtering `is_line_item == 1` in `Dataset A` reproduces official DBM GAA enacted budgets exactly: **`₱4.100T` (`2020`)**, **`₱4.506T` (`2021`)**, **`₱5.024T` (`2022`)**, **`₱5.268T` (`2023`)**, **`₱5.768T` (`2024`)**, **`₱6.326T` (`2025`)**, and **`₱6.793T` (`2026`)**. | Always filter `is_line_item == 1` when querying `open_budget_gaa_2020_2026.parquet` directly. |
| **NEP batch JSONs (`2020`, `2023–2026`) include PREXC sub-total rollup rows (`2×` raw sum)** | In `items/nep_*.json` (and `budget-mapping*.json`), the 2021 and 2022 NEP files contain only leaf items (`₱4,506.00B` and `₱5,023.60B`), whereas the 2020 and 2023–2026 NEP JSON extracts embed parent PREXC subtotal rows alongside leaf items, causing raw sums (`₱8,200B`, `₱10,536B`, `₱11,535.2B`, `₱12,704.8B`, `₱13,586.3B`) to equal roughly `2×` the enacted GAA (`₱4,100B`, `₱5,268B`, `₱5,767.6B`, `₱6,352.4B`, `₱6,793.2B`). | In `Dataset D` (`open_budget_nep_vs_gaa_fpap_2020_2026`), examine `congressional_delta_thousand_php` primarily for **`2021` and `2022**` (where NEP and GAA share identical leaf-only granularity), or for `2020` and `2023–2026` compare within leaf-level `prexc_fpap_id` codes where `nep_records == gaa_line_items`. |
| **Central/Nationwide vs. Regional Tagging (`uacs_reg_id`)** | National lump-sum programs (e.g., Debt Service under `Automatic Appropriations`, National Tax Allotment (`NTA`), Unprogrammed Appropriations, and Central Office procurements) carry `uacs_reg_id = <NA>` and map to `"Central/Nationwide"` in `Dataset C`. | When comparing regional GAA shares (`Dataset C`), exclude `region == "Central/Nationwide"` so percentages reflect regionally disaggregated agency budgets. |
| **Negative `amt` entries (`min = -301,259.0` $\text{₱'000}$)** | A small number of UACS rows contain negative adjustment entries representing budgetary transfers or technical adjustments in the DBM extract. | Keep intact when summing net appropriations by agency or region. |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_bettergov_open_budget.py` (v1) |
| Inspection script | `scripts/inspect_bettergov_open_budget.py` (v1) |
| Input files | `data/BetterGov/Open_Budget_Data/raw/gaa.parquet` (`4,538,396 × 22`), `items/nep_*.json` (`47` files), and `budget-mapping*.json` (`7` files) |
| Normalization & enrichment | Converts UACS `amt` ($\text{₱'000}$) to `amount_php`, standardizes `uacs_reg_id` (`01`–`19`) to `region`, flags `is_line_item`, pivots `PS`/`MOOE`/`FinEx`/`CO` into `open_budget_gaa_agency_region_panel_2020_2026` and `open_budget_gaa_region_panel_2020_2026`, and links `nep_2020–2026` vs. `gaa_2020–2026` by `prexc_fpap_id` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\BetterGov_Open_Budget\* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 Regional Capital Outlays (`CO`) vs. Poverty & Human Capital Equity Monitor

**Decision problem.** National agency budgets (`DepEd`, `DPWH`, `DOH`, `DSWD`, `DA`) vary widely across regions in their mix of recurring payroll (`PS`), operating transfers (`MOOE`), and physical infrastructure (`CO`), raising questions over whether poorer regions receive commensurate capital investment.

**Tool output.** Regional Fiscal Equity & Sectoral Appropriation Scorecard joining `open_budget_gaa_agency_region_panel_2020_2026` (`PS`, `MOOE`, `CO`) with PSA `SAE` poverty incidence, `FIES` household income, and BLGF LGU own-source revenue capacity.

**Primary user.** DBM Fiscal Policy & Planning Bureau, NEDA Regional Development Councils, Congressional Budget & Appropriations Committees.

### 9.2 DPWH GAA Appropriations vs. Contract Execution Reconciliation Engine

**Decision problem.** Reconciling legislative appropriations enacted in the GAA (`department_code == "18"`, `₱5.58T` across `2020–2026` in `open_budget_gaa_2020_2026`) against actual procured civil-works contracts (`dpwh_contracts_2016_2026.parquet`) reveals absorption gaps, un-awarded balances, and regional implementation bottlenecks.

**Tool output.** GAA-to-Contract Absorption & Obligational Tracking Dashboard matching `open_budget_gaa_agency_region_panel_2020_2026` (`department_code == "18"`) with `dpwh_region_year_panel_2016_2026` by `(region, fiscal_year)`.

**Primary user.** DBM Infrastructure Bureau, COA Public Works Audit Sector, civil society budget watchdogs.

---

## 10. CITATION

When using any dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *BetterGov Open Budget GAA Line-Item, Agency-Region Panel, Regional Panel, and NEP-vs-GAA Comparison Datasets (FY 2020–2026)* [open_budget_gaa_2020_2026.parquet; open_budget_gaa_agency_region_panel_2020_2026.parquet; open_budget_gaa_region_panel_2020_2026.parquet; open_budget_nep_vs_gaa_fpap_2020_2026.parquet]. Derived from BetterGov.PH (`CC0 1.0`), the Department of Budget and Management (`DBM`), and the Commission on Audit (`COA` UACS).

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-05 | Initial release: Cleaned and enriched `gaa.parquet` (`4,538,396 × 26`), generated `open_budget_gaa_agency_region_panel_2020_2026` (`7,342 × 14`), `open_budget_gaa_region_panel_2020_2026` (`127 × 12`), and `open_budget_nep_vs_gaa_fpap_2020_2026` (`835,987 × 13`) in `output/BetterGov_Open_Budget/`. |

---