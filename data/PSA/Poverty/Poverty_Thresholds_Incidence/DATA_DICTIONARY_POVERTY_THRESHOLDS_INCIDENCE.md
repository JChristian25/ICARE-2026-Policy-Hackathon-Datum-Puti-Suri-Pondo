# SUBNATIONAL POVERTY THRESHOLDS & INCIDENCE PANEL (2018, 2021, 2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `subnational_poverty_incidence_2018_2023` |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Full Year Official Poverty Statistics (Tables 1, 1a, 2, 2a, derived from the Family Income and Expenditure Survey [FIES]) |
| **Coverage** | FIES Survey Waves: `2018`, `2021`, `2023` (3 benchmark survey years) |
| **Unit of Observation** | Geographic Unit (`National`, `Region`, `NCR District`, `Province`, `HUC`) × `fiscal_year` |
| **Dimensions** | 470 rows × 18 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename (`output/Poverty_Thresholds_Incidence/`) | Recommended Use |
| --- | --- | --- |
| Parquet | `subnational_poverty_incidence_2018_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `subnational_poverty_incidence_2018_2023.csv` | Inspection, Excel fallback |
| Excel | `subnational_poverty_incidence_2018_2023.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

**Source file inventory** (4 `.csv` files in `data/PSA/Poverty/`):

```text
Table 1. Annual Per Capita Poverty Threshold and Poverty Incidence Among Families with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 1a. Annual Per Capita Poverty Threshold and Poverty Incidence Among Families with Measures of Precision.csv
Table 2. Annual Per Capita Poverty Threshold and Poverty Incidence Among Population with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 2a. Annual Per Capita Poverty Threshold and Poverty Incidence Among Population with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `poverty_threshold_php`, `fam_pov_pct`, `pop_pov_cv_pct`) |
| **Population vs. Family prefixes** | `fam_pov_*` = Household / Family-level poverty incidence metrics (`Tables 1 & 1a`); `pop_pov_*` = Individual / Population-level poverty incidence metrics (`Tables 2 & 2a`) |
| **Precision metric suffixes** | `_pct` = Point estimate (`%`); `_cv_pct` = Coefficient of Variation (`%`); `_se` = Standard Error (`percentage points`); `_ci_low` = 90% Confidence Interval lower bound (`%`); `_ci_high` = 90% Confidence Interval upper bound (`%`) |
| **`<NA>` / `NaN**` | Missing or suppressed value (e.g., NCR 1st–4th District aggregate cells in `Tables 1a/2a` where values are disaggregated into constituent HUCs, or suppressed high-variance cells). **Never** interpret as zero |

---

## 3. SYSTEM, HIERARCHY & GEOGRAPHIC IDENTIFIERS (7 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"NIR"`, `"BARMM"` |
| `region_name` | String | Full PSA administrative region name (with footnote markers stripped) | `"Philippines"`, `"National Capital Region (NCR)"`, etc. |
| `geo_name` | String | Clean geographic unit name (National, Region, NCR District, Province, or Highly Urbanized City) | e.g., `"Philippines"`, `"Abra"`, `"City of Manila"`, `"1st District"` |
| `geo_level` | String | Administrative hierarchy tier identifying the spatial unit of the row | `"National"`, `"Region"`, `"NCR District"`, `"Province"`, `"HUC"` |
| `is_national_total` | `Int64` | Binary flag identifying the Philippines national summary row (`1` = National total, `0` = Subnational) | `0`, `1` |
| `is_regional_total` | `Int64` | Binary flag identifying Regional summary rows (`1` = Region total, `0` = Other) | `0`, `1` |
| `fiscal_year` | `Int64` | FIES reference survey year (`2018`, `2021`, or `2023`) | `2018`, `2021`, `2023` |

> **Hierarchy & Aggregation Rule:** Because `National` (`PHL`), `Region`, `NCR District`, `Province`, and `HUC` rows are stacked in one relational table, **always filter by a single `geo_level**` (e.g., `geo_level == "Province"` or `geo_level == "Region"`) before computing summary statistics or cross-unit rankings to avoid double-counting.

---

## 4. CANONICAL POVERTY THRESHOLD & INCIDENCE VARIABLES (11 columns)

### 4.1 Monetary Poverty Line — Tables 1, 1a, 2, 2a (1 column)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `poverty_threshold_php` | `Annual Per Capita Poverty Threshold (in PhP) YYYY` | `Int64` | Philippine Pesos (`₱`) | **Annual per capita poverty threshold**—the minimum annual income required by an individual to satisfy basic food and non-food requirements (`₱25,814` in `2018`, `₱28,794` in `2021`, and `₱33,296` in `2023` nationally). Divide by `12` for monthly per capita threshold, or multiply by `5` and divide by `12` for a benchmark family of five (`₱13,873/month` in `2023`). |

### 4.2 Poverty Incidence Among Families & Precision Metrics — Tables 1 & 1a (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `fam_pov_pct` | `Poverty Incidence among Families (%) YYYY` | `float64` | Percent (`%`) | **Poverty incidence among families**—percentage of families whose per capita income falls below `poverty_threshold_php` (`12.1%` in `2018`, `13.2%` in `2021`, `10.9%` in `2023` nationally). |
| `fam_pov_cv_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | **Coefficient of Variation (CV)** of `fam_pov_pct` (`(SE / Estimate) * 100`). PSA reliability standard: `<= 10%` highly reliable; `10.1%–20%` acceptable; `> 20%` high sampling variability. |
| `fam_pov_se` | `Standard Error YYYY` | `float64` | Percentage pts | **Standard Error (SE)** of `fam_pov_pct` (`0.2` percentage points nationally in `2023`). |
| `fam_pov_ci_low` | `90% Confidence Interval (Lower Limit) YYYY` | `float64` | Percent (`%`) | Lower bound of the **90% Confidence Interval** for `fam_pov_pct` (`10.6%` nationally in `2023`). |
| `fam_pov_ci_high` | `90% Confidence Interval (Upper Limit) YYYY` | `float64` | Percent (`%`) | Upper bound of the **90% Confidence Interval** for `fam_pov_pct` (`11.2%` nationally in `2023`). |

### 4.3 Poverty Incidence Among Population & Precision Metrics — Tables 2 & 2a (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `pop_pov_pct` | `Poverty Incidence among Population (%) YYYY` | `float64` | Percent (`%`) | **Poverty incidence among population**—percentage of individuals belonging to families whose per capita income falls below `poverty_threshold_php` (`17.0%` in `2018`, `18.0%` in `2021`, `16.0%` in `2023` in `Table 2a`). |
| `pop_pov_cv_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | **Coefficient of Variation (CV)** of `pop_pov_pct`. |
| `pop_pov_se` | `Standard Error YYYY` | `float64` | Percentage pts | **Standard Error (SE)** of `pop_pov_pct`. |
| `pop_pov_ci_low` | `90% Confidence Interval (Lower Limit) YYYY` | `float64` | Percent (`%`) | Lower bound of the **90% Confidence Interval** for `pop_pov_pct`. |
| `pop_pov_ci_high` | `90% Confidence Interval (Upper Limit) YYYY` | `float64` | Percent (`%`) | Upper bound of the **90% Confidence Interval** for `pop_pov_pct`. |

---

## 5. UNITS, IDENTITIES & EMPIRICAL BENCHMARKS

* **Monetary Thresholds (`poverty_threshold_php`):** Stored as unscaled annual Philippine Pesos per capita (`Int64`). In `2023`, regional per capita poverty thresholds ranged from `₱29,073` in **Region XII (SOCCSKSARGEN)** to `₱37,711` in **National Capital Region (NCR)**—a `29.7%` regional cost-of-living spread.
* **Population vs. Family Incidence Spread:** Across every region and survey wave, `pop_pov_pct` exceeds `fam_pov_pct` (`16.0%` vs. `10.9%` nationally in `2023`) because poor households have larger average family sizes than non-poor households.
* **National Verification Values (`is_national_total == 1`):**
* `2018`: `poverty_threshold_php = 25,814`, `fam_pov_pct = 12.1%` (`90% CI: 11.8%–12.5%`), `pop_pov_pct = 17.0%`
* `2021`: `poverty_threshold_php = 28,794`, `fam_pov_pct = 13.2%` (`90% CI: 12.8%–13.5%`), `pop_pov_pct = 18.0%`
* `2023`: `poverty_threshold_php = 33,296`, `fam_pov_pct = 10.9%` (`90% CI: 10.6%–11.2%`), `pop_pov_pct = 16.0%`



---

## 6. COVERAGE BREAKDOWN & STRUCTURAL NOTES

The dataset contains `470` rows across `3` survey years (`2018`, `2021`, `2023`):

| `geo_level` | Rows | Units Covered per Wave | Notes |
| --- | --- | --- | --- |
| `National` | `3` | `1` (`Philippines`) | National aggregate benchmark |
| `Region` | `53` | `17`–`18` regions | Includes `NIR` (Negros Island Region) in `2023` (`18` regions) vs. `17` regions in `2018`/`2021` |
| `NCR District` | `12` | `4` (`1st`–`4th District`) | Sourced from base `Tables 1 & 2`; suppressed (`NaN`) in `Tables 1a & 2a` where NCR is disaggregated into 17 LGUs |
| `Province` | `297` | `81`–`83` provinces | Reflects `2023` creation of *Maguindanao del Norte* and *Maguindanao del Sur* alongside combined *Maguindanao* |
| `HUC` | `105` | `33` HUCs + Pateros | Sourced from `Tables 1a & 2a` (16 NCR HUCs + Pateros + 17 provincial HUCs) |

**Three structural caveats to account for in modeling:**

**(a) `Table 2a` Whole-Integer Rounding in PSA OpenSTAT Export.** In PSA's official CSV release for `Table 2a` (Population Poverty Incidence with HUCs), `pop_pov_pct`, `pop_pov_cv_pct`, `pop_pov_se`, `pop_pov_ci_low`, and `pop_pov_ci_high` are published rounded to the nearest whole integer (e.g., `16` instead of `15.5` for `2023` national population poverty incidence), whereas `Table 1a` (Family Poverty Incidence) is published to 1 decimal place (`10.9`).

**(b) `2023` Negros Island Region (NIR) & Maguindanao Reclassification.** Following Executive Order No. 183 (`NIR`) and RA 11550 (`Maguindanao del Norte` / `Maguindanao del Sur`), `2023` includes separate rows for `NIR`, `Maguindanao del Norte`, and `Maguindanao del Sur` (with `<NA>` in `2018` and `2021`), while retaining historical `2018–2023` comparability series for `Region VI`, `Region VII`, and `Maguindanao`.

**(c) HUC vs. Province Boundary Overlap.** Outside NCR, provincial totals in PSA Poverty Statistics **exclude** Highly Urbanized Cities (e.g., *Cebu* province excludes *City of Cebu*, *City of Lapu-Lapu*, and *City of Mandaue*; *Davao del Sur* excludes *City of Davao*). Do not sum HUCs into their surrounding provinces.

---

## 7. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, geo_name, geo_level, fiscal_year)`

```python
import pandas as pd

pov_inc = pd.read_parquet("output/Poverty_Thresholds_Incidence/subnational_poverty_incidence_2018_2023.parquet")

# 1. Filter to reliable Provincial estimates in 2023 (CV <= 20%)
prov_2023 = pov_inc[
    (pov_inc["geo_level"] == "Province")
    & (pov_inc["fiscal_year"] == 2023)
    & (pov_inc["fam_pov_cv_pct"] <= 20.0)
].sort_values("fam_pov_pct", ascending=False)

# 2. Join Regional Poverty Incidence with Regional Basic Education (2018, 2021, 2023)
reg_pov = pov_inc[pov_inc["geo_level"].isin(["National", "Region"])].copy()
reg_ed = pd.read_parquet("output/region_basic_ed_2004_2023.parquet")
reg_ed_pov = reg_ed.merge(
    reg_pov[["region", "fiscal_year", "poverty_threshold_php", "fam_pov_pct", "pop_pov_pct"]],
    on=["region", "fiscal_year"],
    how="inner",
)

```

---

## 8. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Nested geographies in single column** | `National`, `Region`, `NCR District`, `Province`, and `HUC` rows coexist in `geo_name` | Always filter by `geo_level` before aggregating or ranking |
| **Integer rounding in `pop_pov_***` | `Table 2a` exports population poverty rates rounded to whole numbers (`0` decimals) | Prefer `fam_pov_pct` (`1` decimal place) for fine-grained regression or ranking precision |
| **High CV in low-poverty HUCs** | Some NCR/provincial cities with `< 2%` poverty have `fam_pov_cv_pct > 20%` | Check `fam_pov_ci_low`–`fam_pov_ci_high` overlap before declaring statistically significant year-over-year changes |
| **`2023`-only administrative units** | `NIR`, `Maguindanao del Norte`, and `Maguindanao del Sur` have `<NA>` in `2018` and `2021` | Use balanced-panel filters (`fam_pov_pct.notna()`) when computing `2018–2023` change scores |

---

## 9. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_poverty.py` (v1) |
| Inspection script | `scripts/inspect_poverty_groups.py` (v1) |
| Input files | `data/PSA/Poverty/Table {1,1a,2,2a}. *.csv` (4 files) |
| Footnote & hierarchy parsing | Strips PSA footnote tags (`r1, 1/, 2/, 3/, a/, b/, c/, **`) and dot indentation (`..`, `....`, `......`) into explicit `region` and `geo_level` columns |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"` to `NaN` / `<NA>`; stores thresholds and flags as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Poverty_Thresholds_Incidence\subnational_poverty_incidence_2018_2023.* -Algorithm MD5` |

---

## 10. POLICY DECISION SUPPORT APPLICATIONS

### 10.1 Subnational Poverty Reduction & Regional Cost-of-Living Benchmark Tracker

**Decision problem.** Which provinces and Highly Urbanized Cities experienced persistent or worsening family poverty incidence (`fam_pov_pct`) between `2018` and `2023`, and where is rapid poverty threshold inflation (`poverty_threshold_php` rising `+29.0%` nationally from `₱25,814` to `₱33,296`) outpacing local wage adjustments?

**Tool output.** Interactive provincial and HUC poverty trajectory scorecard with 90% confidence-interval significance flags (`fam_pov_ci_low`–`fam_pov_ci_high`) for NEDA Regional Development Councils and Regional Tripartite Wages and Productivity Boards (RTWPBs).

**Primary user.** NEDA Regional Offices, DOLE National Wages and Productivity Commission (NWPC), DSWD.

### 10.2 LGU Fiscal Capacity vs. Poverty Burden Equity Monitor

**Decision problem.** Under the Mandanas-Garcia National Tax Allotment (NTA) expansion, are high-poverty provinces and HUCs (`fam_pov_pct > 25%`) allocating commensurate local revenues and social welfare expenditures (`BLGF SRE` & `ARI`) compared to low-poverty peers?

**Tool output.** Fiscal-poverty alignment quadrant matching `subnational_poverty_incidence_2018_2023` against `lgu_finance_1992_2025` and `lgu_ari_2009_2025` to flag under-investing high-poverty LGUs.

**Primary user.** DBM, DILG Bureau of Local Government Supervision (BLGS), Congressional Oversight Committees.

### 10.3 Poverty-Adjusted Education Dropout & Learning Loss Early-Warning System

**Decision problem.** How strongly does regional and provincial family poverty incidence (`fam_pov_pct`) drive Senior High School non-completion (`region_basic_ed_2004_2023`) and low NAT Mean Percentage Scores (`region_learning_literacy_2013_2024`)?

**Tool output.** Socioeconomic vulnerability overlay identifying regions/provinces where high poverty incidence compounds low school resource ratios, guiding targeted DepEd voucher and DSWD 4Ps education grant top-ups.

**Primary user.** DepEd Planning Service, DSWD Pantawid Pamilyang Pilipino Program (4Ps), EDCOM II.

---

## 11. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Subnational Poverty Thresholds and Incidence Panel Dataset (2018, 2021, 2023)* [subnational_poverty_incidence_2018_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Full Year Official Poverty Statistics (Tables 1, 1a, 2, 2a). [https://psa.gov.ph/statistics/poverty](https://psa.gov.ph/statistics/poverty)

---

## 12. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Official Poverty Statistics Tables 1, 1a, 2, and 2a into a `470 × 18` subnational panel (`2018, 2021, 2023`). |

---