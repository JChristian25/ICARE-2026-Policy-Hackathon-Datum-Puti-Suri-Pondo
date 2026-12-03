# SUBNATIONAL POVERTY & SUBSISTENCE MAGNITUDES PANEL (2018, 2021, 2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `subnational_poverty_magnitudes_2018_2023` |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Full Year Official Poverty Statistics (Tables 5, 5a, 6, 6a, 7, 7a, 8, 8a, derived from the Family Income and Expenditure Survey [FIES]) |
| **Coverage** | FIES Survey Waves: `2018`, `2021`, `2023` (3 benchmark survey years) |
| **Unit of Observation** | Geographic Unit (`National`, `Region`, `NCR District`, `Province`, `HUC`) × `fiscal_year` |
| **Dimensions** | 469 rows × 27 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename (`output/Poverty_Magnitudes/`) | Recommended Use |
| --- | --- | --- |
| Parquet | `subnational_poverty_magnitudes_2018_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `subnational_poverty_magnitudes_2018_2023.csv` | Inspection, Excel fallback |
| Excel | `subnational_poverty_magnitudes_2018_2023.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

**Source file inventory** (8 `.csv` files in `data/PSA/Poverty/Poverty_Magnitudes/`):

```text
Table 5. Magnitude of Poor Families with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 5a. Magnitude of Poor Families with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv
Table 6. Magnitude of Poor Population with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 6a. Magnitude of Poor Population with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv
Table 7. Magnitude of Subsistence Poor Families with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 7a. Magnitude of Subsistence Poor Families with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv
Table 8. Magnitude of Subsistence Poor Population with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 8a. Magnitude of Subsistence Poor Population with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `poor_fam_k`, `poor_pop_k`, `sub_poor_fam_k`, `sub_poor_pop_k`) |
| **Population vs. Subsistence prefixes** | `poor_fam_*` = Total poor families (`Tables 5 & 5a`); `poor_pop_*` = Total poor individuals (`Tables 6 & 6a`); `sub_poor_fam_*` = Subsistence (food) poor families (`Tables 7 & 7a`); `sub_poor_pop_*` = Subsistence (food) poor individuals (`Tables 8 & 8a`) |
| **Scale & precision suffixes** | `_k` = Point estimate in **thousands (`'000`)** of families or individuals; `_cv_pct` = Coefficient of Variation (`%`); `_se` = Standard Error in **thousands (`'000`)**; `_ci_low` = **95% Confidence Interval** lower bound (`'000`); `_ci_high` = **95% Confidence Interval** upper bound (`'000`) |
| **`<NA>` / `NaN**` | Missing or suppressed value (e.g., NCR 1st–4th District aggregate cells in `Tables 5a–8a` where values are disaggregated into constituent HUCs, or suppressed low-count subsistence cells in `2021`). **Never** interpret as zero |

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

> **Hierarchy & Aggregation Rule:** Because `National` (`PHL`), `Region`, `NCR District`, `Province`, and `HUC` rows coexist in one relational table, **always filter by a single `geo_level**` (e.g., `geo_level == "Province"` or `geo_level == "Region"`) before summing headcounts across rows to prevent double-counting.

---

## 4. CANONICAL POVERTY & SUBSISTENCE MAGNITUDE VARIABLES (20 columns)

### 4.1 Magnitude of Poor Families — Tables 5 & 5a (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `poor_fam_k` | `Estimate ('000) YYYY` | `float64` | Thousands (`'000`) of families | **Estimated number of poor families** in thousands (`3,004.61k` in `2018`, `3,481.83k` in `2021`, `2,992.01k` = `2,992,010` families in `2023` nationally). |
| `poor_fam_cv_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | **Coefficient of Variation (CV)** of `poor_fam_k` (`1.64%` nationally in `2023`). |
| `poor_fam_se` | `Standard Error YYYY` | `float64` | Thousands (`'000`) of families | **Standard Error (SE)** of `poor_fam_k` (`49.07k` nationally in `2023`). |
| `poor_fam_ci_low` | `95% Confidence Interval (Lower Limit) YYYY` | `float64` | Thousands (`'000`) of families | Lower bound of the **95% Confidence Interval** for `poor_fam_k` (`2,895.84k` nationally in `2023`). |
| `poor_fam_ci_high` | `95% Confidence Interval (Upper Limit) YYYY` | `float64` | Thousands (`'000`) of families | Upper bound of the **95% Confidence Interval** for `poor_fam_k` (`3,088.19k` nationally in `2023`). |

### 4.2 Magnitude of Poor Population — Tables 6 & 6a (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `poor_pop_k` | `Estimate ('000) YYYY` | `float64` | Thousands (`'000`) of persons | **Estimated number of poor individuals** in thousands (`17,670.21k` in `2018`, `19,902.75k` in `2021`, `17,538.86k` = `17,538,860` individuals in `2023` nationally). |
| `poor_pop_cv_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | **Coefficient of Variation (CV)** of `poor_pop_k` (`1.74%` nationally in `2023`). |
| `poor_pop_se` | `Standard Error YYYY` | `float64` | Thousands (`'000`) of persons | **Standard Error (SE)** of `poor_pop_k` (`305.51k` nationally in `2023`). |
| `poor_pop_ci_low` | `95% Confidence Interval (Lower Limit) YYYY` | `float64` | Thousands (`'000`) of persons | Lower bound of the **95% Confidence Interval** for `poor_pop_k` (`16,940.06k` nationally in `2023`). |
| `poor_pop_ci_high` | `95% Confidence Interval (Upper Limit) YYYY` | `float64` | Thousands (`'000`) of persons | Upper bound of the **95% Confidence Interval** for `poor_pop_k` (`18,137.66k` nationally in `2023`). |

### 4.3 Magnitude of Subsistence Poor Families — Tables 7 & 7a (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `sub_poor_fam_k` | `Estimate ('000) YYYY` | `float64` | Thousands (`'000`) of families | **Estimated number of subsistence (food) poor families** in thousands (`839.54k` in `2018`, `1,032.63k` in `2021`, `741.73k` = `741,730` families in `2023` nationally). |
| `sub_poor_fam_cv_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | **Coefficient of Variation (CV)** of `sub_poor_fam_k` (`3.01%` nationally in `2023`). |
| `sub_poor_fam_se` | `Standard Error YYYY` | `float64` | Thousands (`'000`) of families | **Standard Error (SE)** of `sub_poor_fam_k` (`22.34k` nationally in `2023`). |
| `sub_poor_fam_ci_low` | `95% Confidence Interval (Lower Limit) YYYY` | `float64` | Thousands (`'000`) of families | Lower bound of the **95% Confidence Interval** for `sub_poor_fam_k` (`697.95k` nationally in `2023`). |
| `sub_poor_fam_ci_high` | `95% Confidence Interval (Upper Limit) YYYY` | `float64` | Thousands (`'000`) of families | Upper bound of the **95% Confidence Interval** for `sub_poor_fam_k` (`785.51k` nationally in `2023`). |

### 4.4 Magnitude of Subsistence Poor Population — Tables 8 & 8a (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `sub_poor_pop_k` | `Estimate ('000) YYYY` | `float64` | Thousands (`'000`) of persons | **Estimated number of subsistence (food) poor individuals** in thousands (`5,540.62k` in `2018`, `6,487.53k` in `2021`, `4,837.64k` = `4,837,640` individuals in `2023` nationally). |
| `sub_poor_pop_cv_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | **Coefficient of Variation (CV)** of `sub_poor_pop_k` (`2.90%` nationally in `2023`). |
| `sub_poor_pop_se` | `Standard Error YYYY` | `float64` | Thousands (`'000`) of persons | **Standard Error (SE)** of `sub_poor_pop_k` (`140.08k` nationally in `2023`). |
| `sub_poor_pop_ci_low` | `95% Confidence Interval (Lower Limit) YYYY` | `float64` | Thousands (`'000`) of persons | Lower bound of the **95% Confidence Interval** for `sub_poor_pop_k` (`4,563.07k` nationally in `2023`). |
| `sub_poor_pop_ci_high` | `95% Confidence Interval (Upper Limit) YYYY` | `float64` | Thousands (`'000`) of persons | Upper bound of the **95% Confidence Interval** for `sub_poor_pop_k` (`5,112.21k` nationally in `2023`). |

---

## 5. UNITS, IDENTITIES & EMPIRICAL BENCHMARKS

* **Scaling (`'000`):** All headcount estimates (`*_k`), standard errors (`*_se`), and confidence intervals (`*_ci_low`, `*_ci_high`) are scaled in **thousands of families or persons**. Multiply by `1,000` before computing per-capita peso expenditures against unscaled BLGF LGU pesos (`lgu_finance_1992_2025`).
* **Confidence Interval Width (95% vs. 90%):** Notice that PSA publishes **95% Confidence Intervals** (`±1.96 × SE`) in the Magnitude tables (`Tables 5–8a`), whereas Incidence tables (`Tables 1–4a`) publish **90% Confidence Intervals** (`±1.645 × SE`).
* **Implied Poor Household Size Identity:** Dividing `poor_pop_k / poor_fam_k` yields the average poor household size: `5.88` members per poor family in `2018`, `5.72` in `2021`, and **`5.86` members per poor family** in `2023` (`6.52` members among subsistence-poor families in `2023`).
* **National Verification Values (`is_national_total == 1`):**
* `2018`: `poor_fam_k = 3,004.61`, `poor_pop_k = 17,670.21`, `sub_poor_fam_k = 839.54`, `sub_poor_pop_k = 5,540.62`
* `2021`: `poor_fam_k = 3,481.83`, `poor_pop_k = 19,902.75`, `sub_poor_fam_k = 1,032.63`, `sub_poor_pop_k = 6,487.53`
* `2023`: `poor_fam_k = 2,992.01`, `poor_pop_k = 17,538.86`, `sub_poor_fam_k = 741.73`, `sub_poor_pop_k = 4,837.64`



---

## 6. COVERAGE BREAKDOWN & STRUCTURAL NOTES

The dataset contains `469` rows across `3` survey years (`2018`, `2021`, `2023`):

| `geo_level` | Rows | Units Covered per Wave | Notes |
| --- | --- | --- | --- |
| `National` | `3` | `1` (`Philippines`) | National aggregate benchmark |
| `Region` | `53` | `17`–`18` regions | Includes `NIR` in `2023` (`18` regions) vs. `17` regions in `2018`/`2021` |
| `NCR District` | `12` | `4` (`1st`–`4th District`) | Sourced from base `Tables 5–8`; suppressed (`NaN`) in `Tables 5a–8a` |
| `Province` | `296` | `81`–`83` provinces | Includes `2023` split of *Maguindanao del Norte* and *Maguindanao del Sur* alongside *Maguindanao* |
| `HUC` | `105` | `33` HUCs + Pateros | Sourced from `Tables 5a–8a` |

**Three structural caveats to account for in modeling:**

**(a) Independent Survey Rounding & Additivity.** Because PSA rounds each regional, provincial, and HUC magnitude estimate independently to two decimal places (`'000`) from FIES sample weights, the sum of provincial and HUC headcounts within a region may differ slightly (`±0.01k` to `±0.05k`) from the published `Region` total row.

**(b) HUC Exclusion from Provincial Totals.** Provincial headcounts outside NCR exclude Highly Urbanized Cities (e.g., *Cebu* province's `poor_pop_k` excludes *City of Cebu*, *City of Lapu-Lapu*, and *City of Mandaue*). When computing total provincial-area headcounts (e.g., for province-wide hospital or regional budget planning), explicitly sum `Province` + constituent `HUC` rows; when benchmarking provincial LGU governments, keep `Province` and `HUC` rows separate because HUCs are fiscally independent of provincial governments.

**(c) Suppressed Subsistence Headcounts in Low-Poverty HUCs.** Where zero sample households fell below the food threshold in a given FIES wave (e.g., `City of Manila` in `2021`), `sub_poor_fam_k` and `sub_poor_pop_k` appear as `NaN` (`..` in raw CSVs).

---

## 7. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, geo_name, geo_level, fiscal_year)`

```python
import pandas as pd

pov_mag = pd.read_parquet("output/Poverty_Magnitudes/subnational_poverty_magnitudes_2018_2023.parquet")
pov_inc = pd.read_parquet("output/Poverty_Thresholds_Incidence/subnational_poverty_incidence_2018_2023.parquet")

# 1. Rank Top 10 Provinces + HUCs by Absolute Number of Poor Individuals in 2023
subnat_2023 = pov_mag[
    (pov_mag["geo_level"].isin(["Province", "HUC"])) & (pov_mag["fiscal_year"] == 2023)
].copy()
subnat_2023["poor_pop_exact"] = (subnat_2023["poor_pop_k"] * 1_000).round()
top10_volume = subnat_2023.nlargest(10, "poor_pop_exact")[
    ["region", "geo_name", "geo_level", "poor_fam_k", "poor_pop_exact", "sub_poor_pop_k"]
]

# 2. Compute Regional Share of National Poor Population
reg_2023 = pov_mag[(pov_mag["geo_level"] == "Region") & (pov_mag["fiscal_year"] == 2023)].copy()
nat_poor_2023 = pov_mag.loc[
    (pov_mag["is_national_total"] == 1) & (pov_mag["fiscal_year"] == 2023), "poor_pop_k"
].iloc[0]
reg_2023["share_of_national_poor_pct"] = (reg_2023["poor_pop_k"] / nat_poor_2023 * 100).round(2)

```

---

## 8. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Nested geographies in `geo_name**` | `National`, `Region`, `NCR District`, `Province`, and `HUC` rows are stacked together | Filter by `geo_level` before summing headcounts across geographic units |
| **Thousands (`'000`) scaling** | `*_k`, `*_se`, and `*_ci_*` are in thousands of families/individuals | Multiply by `1,000` before joining with unscaled BLGF peso amounts or DepEd/TESDA headcounts |
| **95% CI vs. 90% CI convention** | Magnitude tables report 95% confidence intervals, whereas Incidence tables report 90% CIs | Label confidence levels accurately (`95% CI`) in visualizations and policy scorecards |
| **`2023`-only administrative units** | `NIR`, `Maguindanao del Norte`, and `Maguindanao del Sur` have `<NA>` in `2018` and `2021` | Use `poor_fam_k.notna()` when calculating `2018–2023` headcount reductions |

---

## 9. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_poverty.py` (v1) |
| Inspection script | `scripts/inspect_poverty_groups.py` (v1) |
| Input files | `data/PSA/Poverty/Poverty_Magnitudes/Table {5,5a,6,6a,7,7a,8,8a}. *.csv` (8 files) |
| Footnote & hierarchy parsing | Strips PSA footnote tags (`r1, 1/, 2/, 3/, a/, b/, c/, **`) and dot indentation (`..`, `....`, `......`) into explicit `region` and `geo_level` columns |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"`, `"**"` to `NaN` / `<NA>`; stores flags and survey years as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Poverty_Magnitudes\subnational_poverty_magnitudes_2018_2023.* -Algorithm MD5` |

---

## 10. POLICY DECISION SUPPORT APPLICATIONS

### 10.1 Social Protection Targeting & Budget Quota Rebalancer (4Ps & AICS)

**Decision problem.** While remote rural provinces have the highest poverty *rates*, densely populated provinces and HUCs harbor huge absolute numbers of poor families (`poor_fam_k`) that are often under-represented in percentage-based targeting formulas.

**Tool output.** Dual-axis targeting engine ranking provinces and HUCs by both absolute headcount volume (`poor_fam_k`, `sub_poor_fam_k`) and incidence rate, enabling DSWD to calibrate household beneficiary quotas for *Pantawid Pamilyang Pilipino Program* (4Ps) and Assistance to Individuals in Crisis Situation (AICS).

**Primary user.** DSWD National Household Targeting Office (Listahanan), DSWD Policy Development and Planning Bureau (PDPB).

### 10.2 Per-Poor-Resident LGU Social & Health Spending Equity Scorecard

**Decision problem.** How much do provincial and HUC local governments actually spend on Health, Social Welfare, and Education (`BLGF SRE` & `SEF`) **per poor resident** (`poor_pop_k * 1,000`)?

**Tool output.** Fiscal equity ratio dividing LGU social-sector expenditures (`lgu_finance_1992_2025`) by `poor_pop_k * 1,000`, highlighting high-burden provinces/HUCs where per-poor-capita public investment lags national medians.

**Primary user.** DBM, DILG, NEDA Regional Development Councils.

### 10.3 Post-Pandemic Poverty Graduation & Re-Entry Tracker (`2018` $\rightarrow$ `2021` $\rightarrow$ `2023`)

**Decision problem.** Between `2018` and `2021`, COVID-19 pushed `+477,220` additional families (`+2.23M` individuals) into poverty before `2023` lifted `489,820` families back out—yet recovery was uneven across provinces and HUCs.

**Tool output.** Headcount net-change tracker identifying which provinces/HUCs still carry *more* poor families in `2023` than in `2018` (`poor_fam_k_2023 > poor_fam_k_2018`), prioritizing them for TESDA scholarship slots (`region_tvet_2016_2024`) and DOLE livelihood grants.

**Primary user.** NAPC (National Anti-Poverty Commission), DOLE Bureau of Workers with Special Concerns (BWSC), TESDA.

---

## 11. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Subnational Poverty and Subsistence Magnitudes Panel Dataset (2018, 2021, 2023)* [subnational_poverty_magnitudes_2018_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Full Year Official Poverty Statistics (Tables 5, 5a, 6, 6a, 7, 7a, 8, 8a). [https://psa.gov.ph/statistics/poverty](https://psa.gov.ph/statistics/poverty)

---

## 12. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Official Poverty Statistics Tables 5, 5a, 6, 6a, 7, 7a, 8, and 8a into a `469 × 27` subnational panel (`2018, 2021, 2023`). |

---