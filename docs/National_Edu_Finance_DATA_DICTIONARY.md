# NATIONAL EDUCATION ENROLMENT, PARITY & FINANCE PANEL (2000–2024)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `national_edu_finance_2000_2024` |
| **Version** | 1.0 |
| **Date of Publication** | 02 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 10: Education and Manpower Development (via PSA OpenSTAT, sourced from DepEd, CHED, TESDA, DBM, and PSA FIES) |
| **Coverage** | Calendar / Opening Fiscal Years `2000` to `2024` (`SY 2000-2001` to `SY 2023-2024`; 25 annual periods) |
| **Unit of Observation** | National Aggregate (`PHL`) × Fiscal / School Year |
| **Dimensions** | 25 rows × 46 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
| --- | --- | --- |
| Parquet | `national_edu_finance_2000_2024.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `national_edu_finance_2000_2024.csv` | Inspection, Excel fallback |
| Excel | `national_edu_finance_2000_2024.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

**Source file inventory** (4 `.csv` files downloaded from PSA OpenSTAT PX-Web `DB__3S__C10`):

```text
TABLE 10.1a Enrolment in Public and Private Schools by Level of Education- 2000-2024.csv
TABLE 10.1b Ratio of Girls to Boys in Primary, Secondary and Tertiary Education- SY 2008-2009 to SY 2023-2024.csv
TABLE 10.27 Budgetary Allocation for Philippine Educational System by Agency- 2016 to 2024 (In thousand PhP).csv
TABLE 10.28 Total and Average Per Capita Family Expenditure in Education- 2006, 2009, 2012, 2015, 2018, 2021, and 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated output (e.g., `enrol_elem_public`, `budget_unified_deped_k_php`) |
| **Level & Sector suffixes** | `_preschool` = Pre-School/Kindergarten; `_elem` = Elementary; `_jhs` = Junior High School; `_shs` = Senior High School; `_total` = All sectors combined; `_public` = Public schools; `_private` = Private schools; `_sucs_lucs` = State/Local Universities and Colleges laboratory/basic ed units; `_pso` = Philippine Schools Overseas |
| **Currency unit suffixes** | `_k_php` = Thousands of Philippine Pesos (`₱1,000`); `_m_php` = Millions of Philippine Pesos (`₱1,000,000`); `_php` = Exact Philippine Pesos (`₱1`) |
| **`<NA>` / `NaN**` | Missing or structurally unavailable value (due to staggered table start/end years, pre-K–12 Senior High School years prior to `2016`, the `2019` DBM cash-budgeting transition, or triennial/biennial FIES survey waves). **Never** interpret as zero |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized national entity identifier | `"PHL"` |
| `region_name` | String | Full entity name | `"Philippines"` |
| `is_national_total` | `Int64` | Flag identifying national summary rows (`1` = Philippines total) | `1` |
| `fiscal_year` | `Int64` | Calendar fiscal year (`2000`–`2024`), aligned with the opening year `YYYY` of `SY YYYY-YYYY` | `2000`–`2024` |
| `school_year` | String | Official DepEd academic school year label (`"2000-2001"` to `"2024-2025"`) | `"2000-2001"` – `"2024-2025"` |
| `budget_basis` | String | Provenance flag indicating the DBM budgeting regime in `Table 10.27` (`"Obligation-based"` for `2016–2018`, `"Cash-based"` for `2019–2024`, `<NA>` for `2000–2015`) | `"Obligation-based"`, `"Cash-based"`, `<NA>` |

---

## 4. CANONICAL MACRO EDUCATION & FINANCE VARIABLES

### 4.1 National Basic Education Enrolment by Level & Sector — Table 10.1a (20 columns)

**Definition:** Total national headcount enrolment by educational level (`Pre-School`, `Elementary`, `Junior High School`, `Senior High School`) and school management sector (`Total`, `Public`, `Private`, `SUCs/LUCs`, `PSO`) from `SY 2000-2001` (`fiscal_year == 2000`) to `SY 2023-2024` (`fiscal_year == 2023`).

| Variable Family (5 columns per level) | Data Type | Units | Educational Level & Coverage |
| --- | --- | --- | --- |
| `enrol_preschool_{total,public,private,sucs_lucs,pso}` | `Int64` | Enrollees | **Pre-School / Kindergarten** (`2000–2023`; `sucs_lucs` from `2006`, `pso` from `2019`) |
| `enrol_elem_{total,public,private,sucs_lucs,pso}` | `Int64` | Enrollees | **Elementary** (`2000–2023`; `sucs_lucs` from `2001`, `pso` from `2019`) |
| `enrol_jhs_{total,public,private,sucs_lucs,pso}` | `Int64` | Enrollees | **Junior High School** (`2000–2023`; `sucs_lucs` from `2001`, `pso` from `2019`) |
| `enrol_shs_{total,public,private,sucs_lucs,pso}` | `Int64` | Enrollees | **Senior High School** (`2016–2023` following K–12 Grade 11/12 rollout; `pso` from `2019`) |

### 4.2 Gender Parity Index (Ratio of Girls to Boys) — Table 10.1b (3 columns)

**Definition:** Ratio of female-to-male enrolment (Gender Parity Index, GPI) across educational stages (`SY 2008-2009` to `SY 2023-2024`, `fiscal_year` `2008`–`2023`). A value of `1.0` indicates exact gender parity; `< 1.0` indicates more boys than girls; `> 1.0` indicates more girls than boys.

| Canonical code | Raw Source Label (`Table 10.1b`) | Data Type | Units | Coverage |
| --- | --- | --- | --- | --- |
| `gpi_primary` | `Primary` | `float64` | Ratio (Girls / Boys) | `2008–2023` (`0.9` across all years) |
| `gpi_secondary` | `Secondary` | `float64` | Ratio (Girls / Boys) | `2008–2023` (`1.0` across all years) |
| `gpi_tertiary` | `Tertiary` | `float64` | Ratio (Girls / Boys) | `2008–2013` (`1.2` in `2008–2013`; `NaN` from `2014–2023`) |

### 4.3 National Government Education Budgetary Allocation by Agency — Table 10.27 (15 columns)

**Definition:** Annual General Appropriations Act (GAA) budgetary allocation for the Philippine educational system by major agency (`2016`–`2024`), expressed in **thousands of Philippine Pesos (`₱1,000`)**.

| Variable Family (5 agency columns each) | Data Type | Units | Description & Coverage |
| --- | --- | --- | --- |
| `budget_unified_{total,deped,ched,tesda,sucs}_k_php` | `Int64` | Thousand PhP | **Continuous unified agency allocation series (`2016–2024`)**, combining Obligation-based allocations (`2016–2018`) and Cash-based allocations (`2019–2024`) |
| `budget_oblig_{total,deped,ched,tesda,sucs}_k_php` | `Int64` | Thousand PhP | **Obligation-based budgetary allocation** (`2016–2018` populated; `<NA>` for `2019–2024`) |
| `budget_cash_{total,deped,ched,tesda,sucs}_k_php` | `Int64` | Thousand PhP | **Cash-based budgetary allocation** (`2019–2024` populated; `<NA>` for `2016–2018`) |

**Agency Suffix Codes:**

* `_total`: Total Philippine Educational System Allocation (`DepEd + CHED + TESDA + SUCs`)
* `_deped`: Department of Education (DepEd)
* `_ched`: Commission on Higher Education (CHED)
* `_tesda`: Technical Education and Skills Development Authority (TESDA)
* `_sucs`: State Universities and Colleges (SUCs)

### 4.4 Household Family Expenditure on Education — Table 10.28 (2 columns)

**Definition:** National household out-of-pocket spending on education from the PSA Family Income and Expenditure Survey (FIES) waves (`2006, 2009, 2012, 2015, 2018, 2021, 2023`).

| Canonical code | Raw Source Indicator (`Table 10.28`) | Data Type | Units | Coverage |
| --- | --- | --- | --- | --- |
| `fam_edu_exp_total_m_php` | `Total family expenditure in Education (In millions)` | `Int64` | Million PhP (`₱1,000,000`) | `2006, 2009, 2012, 2015, 2018, 2021, 2023` |
| `fam_edu_exp_per_capita_php` | `Average per capita family expenditure in Education` | `Int64` | Philippine Pesos (`₱`) | `2006, 2009, 2012, 2015, 2018, 2021, 2023` |

---

## 5. UNITS, ACCOUNTING IDENTITIES & SCALING

* **Enrolment Headcounts (`enrol_*`):** Exact unscaled integer headcounts (`Int64`).
* **Public Education Budgets (`budget_*_k_php`):** Expressed in **thousands of PhP** (`954,508,142` in `2024` = `₱954.51 billion`). Multiply by `1,000` for exact Pesos or divide by `1,000,000` for Billions of PhP.
* **Family Education Expenditure (`fam_edu_exp_total_m_php`):** Expressed in **millions of PhP** (`234,070` in `2023` = `₱234.07 billion`). Multiply by `1,000,000` for exact Pesos.
* **Accounting Identities (Hold Row-Wise):**
* `enrol_{level}_total = enrol_{level}_public + enrol_{level}_private + enrol_{level}_sucs_lucs + enrol_{level}_pso` (treating `<NA>` pre-2019 `pso` / pre-2006 `sucs_lucs` as `0`)
* `budget_unified_total_k_php = budget_unified_deped_k_php + budget_unified_ched_k_php + budget_unified_tesda_k_php + budget_unified_sucs_k_php`


* **2023 Verification Values (`fiscal_year == 2023` / `SY 2023-2024`):** `enrol_elem_total = 13,154,595`, `enrol_jhs_total = 7,749,265`, `enrol_shs_total = 4,130,076`, `budget_unified_total_k_php = 849,466,399` (`₱849.47B`), `fam_edu_exp_total_m_php = 234,070` (`₱234.07B`), `fam_edu_exp_per_capita_php = 2,058`.

---

## 6. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

The dataset spans `25` consecutive fiscal years (`2000`–`2024`):

| Variable Family | Source Table | Coverage (`fiscal_year`) | Rows Populated | Structural Notes |
| --- | --- | --- | --- | --- |
| `enrol_preschool_*`, `enrol_elem_*`, `enrol_jhs_*` | Table 10.1a | **2000–2023** (`SY 00-01` to `23-24`) | `24` | `pso` columns begin in `2019` (`SY 2019-2020`) |
| `enrol_shs_*` | Table 10.1a | **2016–2023** (`SY 16-17` to `23-24`) | `8` | `<NA>` for `2000–2015` prior to Senior High School implementation |
| `gpi_primary`, `gpi_secondary` | Table 10.1b | **2008–2023** (`SY 08-09` to `23-24`) | `16` | `gpi_tertiary` populated only for `2008–2013` (`6` rows) |
| `budget_unified_*` | Table 10.27 | **2016–2024** | `9` | `Obligation-based` (`2016–2018`) $\rightarrow$ `Cash-based` (`2019–2024`) |
| `fam_edu_exp_*` | Table 10.28 | **2006–2023** (7 FIES waves) | `7` | Populated in `2006, 2009, 2012, 2015, 2018, 2021, 2023` |

**Three major structural breaks to flag in macro analysis:**

**(a) `2019` DBM Cash-Based Budgeting Transition (`Table 10.27`).** Starting in FY `2019`, the Philippine government shifted from two-year `Obligation-based` appropriations (`2016–2018`) to one-year `Cash-based` appropriations (`2019–2024`). Use `budget_basis` to control for this accounting regime shift in econometric models.

**(b) Free Higher Education & Pandemic Household Spending Collapse (`Tables 10.27 & 10.28`).** Total household education expenditure dropped from `₱186.32B` (`2015`) to `₱155.56B` (`2018`, following the Universal Access to Quality Tertiary Education Act / RA 10931) and fell further to `₱91.33B` (`₱821` per capita) during the `2021` pandemic school closures, before surging `+156.3%` to `₱234.07B` (`₱2,058` per capita) in `2023` upon full face-to-face reopening.

**(c) `2020` Pandemic Private-to-Public Enrolment Shift (`Table 10.1a`).** Between `SY 2019-2020` and `SY 2020-2021`, private elementary enrolment fell `-34.6%` (`1,256,476` $\rightarrow$ `821,720`) and private pre-school fell `-49.8%` (`250,811` $\rightarrow$ `125,848`), absorbing hundreds of thousands of displaced learners into public schools.

---

## 7. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, fiscal_year)` (where `region == "PHL"`)

```python
import pandas as pd

nat_ed = pd.read_parquet("output/national_edu_finance_2000_2024.parquet")

# Compute real per-pupil DepEd budget (in PhP) across basic education levels (2016-2023)
nat_ed["total_basic_ed_enrol"] = (
    nat_ed["enrol_preschool_total"]
    + nat_ed["enrol_elem_total"]
    + nat_ed["enrol_jhs_total"]
    + nat_ed["enrol_shs_total"].fillna(0)
)
nat_ed["deped_budget_per_pupil_php"] = (
    nat_ed["budget_unified_deped_k_php"] * 1_000
) / nat_ed["total_basic_ed_enrol"]

# Example: Join with national rows (region == "PHL") of region_basic_ed_2004_2023 on (region, fiscal_year)
# reg_ed = pd.read_parquet("output/region_basic_ed_2004_2023.parquet")
# phl_combined = nat_ed.merge(reg_ed[reg_ed["region"] == "PHL"], on=["region", "region_name", "is_national_total", "fiscal_year", "school_year"], how="left")

```

---

## 8. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Budget basis break at `2019**` | `Table 10.27` switches from `Obligation-based` (`2016–2018`) to `Cash-based` (`2019–2024`) | Include `budget_basis` dummy or note regime break in `2016–2024` time-series comparisons |
| **Different currency multipliers** | `budget_*_k_php` is in **thousands**, while `fam_edu_exp_total_m_php` is in **millions** | Multiply `budget_*_k_php` by `1e3` and `fam_edu_exp_total_m_php` by `1e6` before computing public-vs-private financing shares |
| **Intermittent FIES survey years** | `Table 10.28` is populated only in the 7 FIES survey years (`2006, 2009, 2012, 2015, 2018, 2021, 2023`) | Filter `fam_edu_exp_total_m_php.notna()` when analyzing household education expenditure |
| **`2024` enrolment is `<NA>**` | `Table 10.1a` ends in `SY 2023-2024` (`fiscal_year == 2023`), whereas `Table 10.27` budgets extend through `2024` | Filter `fiscal_year <= 2023` when computing per-pupil public spending |

---

## 9. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_national_edu_finance.py` (v1) |
| Inspection script | `scripts/inspect_national_edu_finance.py` (v1) |
| Input files | `data/PSA/Education/National_Edu_Finance/raw/TABLE 10.{1a,1b,27,28} *.csv` (4 files) |
| Header detection | Explicitly skips row 0 title banner (`skiprows=1`); parses `<Basis> <YYYY>` and `SY YYYY-YYYY` headers |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"` to `NaN` / `<NA>`; stores counts and Pesos as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\national_edu_finance_2000_2024.* -Algorithm MD5` |

---

## 10. POLICY DECISION SUPPORT APPLICATIONS

### 10.1 Public vs. Household Education Financing Burden Tracker

**Decision problem.** How has the balance between national government education spending (`budget_unified_total_k_php`) and household out-of-pocket education expenditure (`fam_edu_exp_total_m_php`) evolved following the K–12 expansion (`2016`), Universal Access to Quality Tertiary Education (`2018`), and post-pandemic reopening (`2023`)?

**Tool output.** Macro education financing dashboard comparing public agency budgets (`DepEd`, `CHED`, `TESDA`, `SUCs`) against FIES household education outlays (`2006–2024`) to evaluate household cost-relief effectiveness.

**Primary user.** DBM, NEDA, Congressional Appropriations & Education Committees, EDCOM II.

### 10.2 Per-Learner Public Budget Adequacy & Sub-Sector Allocation Monitor

**Decision problem.** Are real per-pupil DepEd allocations (`budget_unified_deped_k_php` divided by public enrolment `enrol_*_public`) and TESDA/CHED budgets keeping pace with enrolment shifts across Pre-School, Elementary, Junior High, and Senior High School?

**Tool output.** Sub-sector per-enrollee budget trajectory (`2016–2024`) highlighting resource shifts between basic education (`79.8%` of total education budget in `2024`), SUCs (`13.9%`), CHED (`4.0%`), and TESDA (`2.3%`).

**Primary user.** DepEd Finance Service, CHED, TESDA, PIDS fiscal policy analysts.

### 10.3 Private Basic Education Recovery & Voucher Policy Monitor

**Decision problem.** Have private elementary and secondary schools recovered the enrolment share lost during the `SY 2020-2021` pandemic shock (`enrol_elem_private` dropping from `1.26M` in `2019` to `787K` in `2021`, recovering only to `954K` by `2023`), and how reliant is Senior High School on private providers (`35.8%` private share in `2023`)?

**Tool output.** Public-private enrolment share monitor (`SY 2000-2001` to `SY 2023-2024`) informing DepEd Education Service Contracting (ESC) and Senior High School Voucher Program (SHS VP) subsidy rates.

**Primary user.** DepEd Government Assistance and Subsidies Service (GASS), Private Education Assistance Committee (PEAC).

---

## 11. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *National Education Enrolment, Parity, and Finance Panel Dataset, 2000–2024* [national_edu_finance_2000_2024.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 10: Education and Manpower Development (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true)

---

## 12. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-02 | Initial release: Consolidated PSA PSY Tables 10.1a, 10.1b, 10.27, and 10.28 into a `25 × 46` national education enrolment and finance panel (`2000–2024`). |

---

**End of Document.**