# SUBNATIONAL FOOD THRESHOLD & SUBSISTENCE INCIDENCE PANEL (2018, 2021, 2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `subnational_subsistence_incidence_2018_2023` |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Full Year Official Poverty Statistics (Tables 3, 3a, 4, 4a, derived from the Family Income and Expenditure Survey [FIES]) |
| **Coverage** | FIES Survey Waves: `2018`, `2021`, `2023` (3 benchmark survey years) |
| **Unit of Observation** | Geographic Unit (`National`, `Region`, `NCR District`, `Province`, `HUC`) × `fiscal_year` |
| **Dimensions** | 467 rows × 18 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename (`output/Subsistence_Food_Poverty/`) | Recommended Use |
| --- | --- | --- |
| Parquet | `subnational_subsistence_incidence_2018_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `subnational_subsistence_incidence_2018_2023.csv` | Inspection, Excel fallback |
| Excel | `subnational_subsistence_incidence_2018_2023.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

**Source file inventory** (4 `.csv` files in `data/PSA/Poverty/`):

```text
Table 3. Annual Per Capita Food Threshold and Subsistence Incidence Among Families with Measures of Precision.csv
Table 3a. Annual Per Capita Food Threshold and Subsistence Incidence Among Families with Measures of Precision.csv
Table 4. Annual Per Capita Food Threshold and Subsistence Incidence Among Population with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 4a. Annual Per Capita Food Threshold and Subsistence Incidence Among Population with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `food_threshold_php`, `fam_sub_pct`, `pop_sub_cv_pct`) |
| **Population vs. Family prefixes** | `fam_sub_*` = Household / Family-level subsistence (food) incidence metrics (`Tables 3 & 3a`); `pop_sub_*` = Individual / Population-level subsistence (food) incidence metrics (`Tables 4 & 4a`) |
| **Precision metric suffixes** | `_pct` = Point estimate (`%`); `_cv_pct` = Coefficient of Variation (`%`); `_se` = Standard Error (`percentage points`); `_ci_low` = 90% Confidence Interval lower bound (`%`); `_ci_high` = 90% Confidence Interval upper bound (`%`) |
| **`<NA>` / `NaN**` | Missing or suppressed value (e.g., NCR 1st–4th District aggregate rows in `Tables 3a/4a` where values are reported at the HUC level, or low-incidence cities where sample counts were zero/suppressed in `2021`). **Never** interpret as zero without inspecting CV/notes |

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

> **Hierarchy & Aggregation Rule:** Because `National` (`PHL`), `Region`, `NCR District`, `Province`, and `HUC` rows are stacked in one relational table, **always filter by a single `geo_level**` (e.g., `geo_level == "Province"` or `geo_level == "Region"`) before computing averages, medians, or cross-unit rankings to avoid double-counting.

---

## 4. CANONICAL FOOD THRESHOLD & SUBSISTENCE INCIDENCE VARIABLES (11 columns)

### 4.1 Monetary Food Threshold — Tables 3, 3a, 4, 4a (1 column)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `food_threshold_php` | `Annual Per Capita Food Threshold (in PhP) YYYY` | `Int64` | Philippine Pesos (`₱`) | **Annual per capita food threshold**—the minimum annual income required by an individual to satisfy basic nutritional requirements (`2,000 kcal` per day plus essential micronutrients) based on regional one-day low-cost menus (`₱18,126` in `2018`, `₱20,046` in `2021`, and `₱22,994` in `2023` nationally). Divide by `365` for daily per capita food cost (`₱63.00/day` in `2023`), or multiply by `5` and divide by `12` for a benchmark family of five (`₱9,581/month` in `2023`). |

### 4.2 Subsistence Incidence Among Families & Precision Metrics — Tables 3 & 3a (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `fam_sub_pct` | `Subsistence Incidence among Families (%) YYYY` | `float64` | Percent (`%`) | **Subsistence (food) incidence among families**—percentage of families whose per capita income falls below `food_threshold_php`, i.e., unable to afford even the basic food basket (`3.4%` in `2018`, `3.9%` in `2021`, `2.7%` in `2023` nationally). |
| `fam_sub_cv_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | **Coefficient of Variation (CV)** of `fam_sub_pct` (`(SE / Estimate) * 100`). PSA reliability threshold: `<= 10%` highly reliable; `10.1%–20%` acceptable; `> 20%` high sampling variability. |
| `fam_sub_se` | `Standard Error YYYY` | `float64` | Percentage pts | **Standard Error (SE)** of `fam_sub_pct` (`0.1` percentage points nationally in `2023`). |
| `fam_sub_ci_low` | `90% Confidence Interval (Lower Limit) YYYY` | `float64` | Percent (`%`) | Lower bound of the **90% Confidence Interval** for `fam_sub_pct` (`2.5%` nationally in `2023`). |
| `fam_sub_ci_high` | `90% Confidence Interval (Upper Limit) YYYY` | `float64` | Percent (`%`) | Upper bound of the **90% Confidence Interval** for `fam_sub_pct` (`2.9%` nationally in `2023`). |

### 4.3 Subsistence Incidence Among Population & Precision Metrics — Tables 4 & 4a (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `pop_sub_pct` | `Subsistence Incidence among Population (%) YYYY` | `float64` | Percent (`%`) | **Subsistence (food) incidence among population**—percentage of individuals belonging to families whose per capita income falls below `food_threshold_php` (`5.2%` in `2018`, `5.9%` in `2021`, `4.3%` in `2023` nationally). |
| `pop_sub_cv_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | **Coefficient of Variation (CV)** of `pop_sub_pct`. |
| `pop_sub_se` | `Standard Error YYYY` | `float64` | Percentage pts | **Standard Error (SE)** of `pop_sub_pct`. |
| `pop_sub_ci_low` | `90% Confidence Interval (Lower Limit) YYYY` | `float64` | Percent (`%`) | Lower bound of the **90% Confidence Interval** for `pop_sub_pct`. |
| `pop_sub_ci_high` | `90% Confidence Interval (Upper Limit) YYYY` | `float64` | Percent (`%`) | Upper bound of the **90% Confidence Interval** for `pop_sub_pct`. |

---

## 5. UNITS, IDENTITIES & EMPIRICAL BENCHMARKS

* **Food-to-Poverty Threshold Ratio:** Nationally, `food_threshold_php` accounts for approximately **69%–70%** of the total `poverty_threshold_php` (`₱22,994 / ₱33,296 = 69.06%` in `2023`), with the remaining ~31% representing essential non-food requirements (housing, clothing, health, education, transport).
* **Food Inflation Acceleration (`2021` $\rightarrow$ `2023`):** While `food_threshold_php` rose `+10.6%` over the 3-year period `2018–2021` (`₱18,126` $\rightarrow$ `₱20,046`), it jumped **`+14.7%` in just two years (`2021–2023`)** (`₱20,046` $\rightarrow$ `₱22,994`), reflecting post-pandemic food price shocks.
* **National Verification Values (`is_national_total == 1`):**
* `2018`: `food_threshold_php = 18,126`, `fam_sub_pct = 3.4%` (`90% CI: 3.2%–3.6%`), `pop_sub_pct = 5.2%`
* `2021`: `food_threshold_php = 20,046`, `fam_sub_pct = 3.9%` (`90% CI: 3.7%–4.1%`), `pop_sub_pct = 5.9%`
* `2023`: `food_threshold_php = 22,994`, `fam_sub_pct = 2.7%` (`90% CI: 2.5%–2.9%`), `pop_sub_pct = 4.3%`



---

## 6. COVERAGE BREAKDOWN & STRUCTURAL NOTES

The dataset contains `467` rows across `3` survey years (`2018`, `2021`, `2023`):

| `geo_level` | Rows | Units Covered per Wave | Notes |
| --- | --- | --- | --- |
| `National` | `3` | `1` (`Philippines`) | National aggregate benchmark |
| `Region` | `53` | `17`–`18` regions | Includes `NIR` (Negros Island Region) in `2023` (`18` regions) vs. `17` regions in `2018`/`2021` |
| `NCR District` | `12` | `4` (`1st`–`4th District`) | Sourced from base `Tables 3 & 4`; suppressed (`NaN`) in `Tables 3a & 4a` |
| `Province` | `294` | `81`–`83` provinces | Includes `2023` split of *Maguindanao del Norte* and *Maguindanao del Sur* alongside *Maguindanao* |
| `HUC` | `105` | `33` HUCs + Pateros | Sourced from `Tables 3a & 4a` |

**Three structural caveats to account for in modeling:**

**(a) High Sampling Variability & Suppressed Cells in Low-Subsistence Areas.** Because extreme (food) poverty incidence is relatively rare in metropolitan centers (e.g., NCR at `0.1%` in `2023`), several HUCs and NCR districts exhibit `fam_sub_cv_pct > 20%` or suppressed (`..` / `-` $\rightarrow$ `NaN`) cells in specific survey waves (such as `City of Manila` in `2021` and `City of Mandaluyong` across waves). Always inspect `fam_sub_cv_pct` and `fam_sub_ci_low`–`fam_sub_ci_high` when evaluating low-incidence cities.

**(b) Decimal Precision Consistency.** Unlike `Table 2a`, `Table 4a` (Population Subsistence Incidence with HUCs) preserves **1 decimal place** across `pop_sub_pct`, `pop_sub_cv_pct`, `pop_sub_se`, `pop_sub_ci_low`, and `pop_sub_ci_high`, matching `Table 3a` in precision.

**(c) HUC vs. Province Exclusion Rule.** Provincial figures outside NCR exclude Highly Urbanized Cities (e.g., *Iloilo* province excludes *City of Iloilo*; *Zamboanga del Sur* excludes *City of Zamboanga*). Never sum HUC rows into provincial rows.

---

## 7. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, geo_name, geo_level, fiscal_year)`

```python
import pandas as pd

sub_inc = pd.read_parquet("output/Subsistence_Food_Poverty/subnational_subsistence_incidence_2018_2023.parquet")
pov_inc = pd.read_parquet("output/Poverty_Thresholds_Incidence/subnational_poverty_incidence_2018_2023.parquet")

# 1. Compute Food-to-Total Poverty Ratio & Extreme-to-Total Poor Ratio across Provinces (2023)
combined = pov_inc.merge(
    sub_inc[["region", "geo_name", "geo_level", "fiscal_year", "food_threshold_php", "fam_sub_pct", "pop_sub_pct"]],
    on=["region", "geo_name", "geo_level", "fiscal_year"],
    how="inner",
)
prov_2023 = combined[(combined["geo_level"] == "Province") & (combined["fiscal_year"] == 2023)].copy()
prov_2023["food_share_of_pov_threshold_pct"] = (
    prov_2023["food_threshold_php"] / prov_2023["poverty_threshold_php"] * 100
).round(2)
prov_2023["extreme_share_of_poor_fam_pct"] = (
    prov_2023["fam_sub_pct"] / prov_2023["fam_pov_pct"] * 100
).round(2)

```

---

## 8. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Nested geographies in `geo_name**` | `National`, `Region`, `NCR District`, `Province`, and `HUC` rows are stacked together | Filter by a single `geo_level` before computing regional/national aggregations |
| **Suppressed cells (`..` / `-`) in HUCs** | Very low sample counts of food-poor households in affluent cities yield `NaN` in `2021` or `2023` | Do not impute `NaN` as `0.0` without checking raw PSA footnote indicators (`**` / `-`) |
| **High CV (`> 20%`) in low-incidence units** | Rare-event estimation inflates CVs in cities with `< 0.5%` subsistence incidence | Use 90% confidence intervals (`fam_sub_ci_low`, `fam_sub_ci_high`) for statistical comparisons |
| **`2023`-only administrative units** | `NIR`, `Maguindanao del Norte`, and `Maguindanao del Sur` have `<NA>` in `2018` and `2021` | Filter `fam_sub_pct.notna()` when running `2018–2023` longitudinal deltas |

---

## 9. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_poverty.py` (v1) |
| Inspection script | `scripts/inspect_poverty_groups.py` (v1) |
| Input files | `data/PSA/Poverty/Table {3,3a,4,4a}. *.csv` (4 files) |
| Footnote & hierarchy parsing | Strips PSA footnote tags (`r1, 1/, 2/, 3/, a/, b/, c/, **`) and dot indentation (`..`, `....`, `......`) into explicit `region` and `geo_level` columns |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"`, `"**"` to `NaN` / `<NA>`; stores `food_threshold_php` and flags as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Subsistence_Food_Poverty\subnational_subsistence_incidence_2018_2023.* -Algorithm MD5` |

---

## 10. POLICY DECISION SUPPORT APPLICATIONS

### 10.1 Zero-Hunger & School-Based Feeding Program (SBFP) Priority Allocator

**Decision problem.** Which provinces and HUCs face the highest concentration of food-poor populations (`pop_sub_pct`) alongside steep food-basket inflation (`food_threshold_php` growth `2018–2023`), yet have high elementary school enrollment (`region_basic_ed_2004_2023`)?

**Tool output.** Nutrition vulnerability ranking combining `pop_sub_pct` and `food_threshold_php` with DepEd basic education enrolment and PSA child stunting/wasting indicators to prioritize DSWD *Walang Gutom* food stamps and DepEd SBFP budgets.

**Primary user.** DSWD Food Stamp Program Office, DepEd Bureau of Learner Support Services (BLSS), National Nutrition Council (NNC).

### 10.2 Regional Food Inflation vs. Minimum Wage Adequacy Monitor

**Decision problem.** In which regions and provinces did the annual per capita food threshold (`food_threshold_php`) rise fastest between `2021` and `2023` (eroding real purchasing power for a 5-person household), and how does that compare to local agricultural production and LGU economic enterprise spending?

**Tool output.** Provincial food-basket inflation tracker (`2018` $\rightarrow$ `2021` $\rightarrow$ `2023`) benchmarking daily family food requirements against regional wage orders.

**Primary user.** DOLE National Wages and Productivity Commission (NWPC), DA Agribusiness and Marketing Assistance Service (AMAS), NEDA.

### 10.3 Extreme Poverty Concentration Index (Subsistence-to-Total Poverty Ratio)

**Decision problem.** Among poor provinces (`fam_pov_pct > 20%`), which ones have the highest proportion of poor families trapped *below the food line* (`fam_sub_pct / fam_pov_pct`) versus those clustered just below the non-food poverty threshold?

**Tool output.** Two-tier poverty stratification scorecard separating acute food-insecure provinces (requiring immediate food/cash transfers) from near-threshold provinces (suited for livelihood and TVET upskilling).

**Primary user.** DSWD Pantawid Pamilyang Pilipino Program (4Ps), NAPC (National Anti-Poverty Commission), LGU Social Welfare and Development Offices (LSWDOs).

---

## 11. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Subnational Food Threshold and Subsistence Incidence Panel Dataset (2018, 2021, 2023)* [subnational_subsistence_incidence_2018_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Full Year Official Poverty Statistics (Tables 3, 3a, 4, 4a). [https://psa.gov.ph/statistics/poverty](https://psa.gov.ph/statistics/poverty)

---

## 12. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Official Poverty Statistics Tables 3, 3a, 4, and 4a into a `467 × 18` subnational panel (`2018, 2021, 2023`). |

---