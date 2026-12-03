# SUBNATIONAL POVERTY DEPTH & SEVERITY PANEL (2018, 2021, 2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `subnational_poverty_depth_severity_2018_2023` |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Full Year Official Poverty Statistics (Tables 10, 10a, 11, 11a, 12, 12a, derived from the Family Income and Expenditure Survey [FIES]) |
| **Coverage** | FIES Survey Waves: `2018`, `2021`, `2023` (3 benchmark survey years) |
| **Unit of Observation** | Geographic Unit (`National`, `Region`, `NCR District`, `Province`, `HUC`) × `fiscal_year` |
| **Dimensions** | 467 rows × 19 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename (`output/Poverty_Depth_Severity/`) | Recommended Use |
| --- | --- | --- |
| Parquet | `subnational_poverty_depth_severity_2018_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `subnational_poverty_depth_severity_2018_2023.csv` | Inspection, Excel fallback |
| Excel | `subnational_poverty_depth_severity_2018_2023.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

**Source file inventory** (6 `.csv` files in `data/PSA/Poverty/Poverty_Depth_Severity/`):

```text
Table 10. Income Gap with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 10a. Income Gap with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv
Table 11. Poverty Gap with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 11a. Poverty Gap with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv
Table 12. Severity of Poverty with Measures of Precision, by Region and Province- 2018, 2021, and 2023.csv
Table 12a. Severity of Poverty with Measures of Precision, by Region, Province and Highly Urbanized Cities- 2018, 2021, and 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `income_gap_pct`, `poverty_gap_pct`, `severity_pov_pct`) |
| **Indicator prefixes** | `income_gap_*` = Average income shortfall among poor families (`Tables 10 & 10a`); `poverty_gap_*` = Foster-Greer-Thorbecke $FGT_1$ depth index (`Tables 11 & 11a`); `severity_pov_*` = Foster-Greer-Thorbecke $FGT_2$ squared gap index (`Tables 12 & 12a`) |
| **Precision metric suffixes** | `_pct` = Point estimate (`%`); `_se` = Standard Error (`percentage points`); `_ci_low` = **95% Confidence Interval** lower bound (`%`); `_ci_high` = **95% Confidence Interval** upper bound (`%`) |
| **`<NA>` / `NaN**` | Missing or suppressed value (e.g., NCR 1st–4th District aggregate cells in `Tables 10a–12a` where values are disaggregated into constituent HUCs, or suppressed low-count cells in affluent cities). **Never** interpret as zero without inspecting raw notes |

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

> **Hierarchy & Aggregation Rule:** Because `National` (`PHL`), `Region`, `NCR District`, `Province`, and `HUC` rows coexist in one relational table, **always filter by a single `geo_level**` (e.g., `geo_level == "Province"` or `geo_level == "Region"`) before computing averages, medians, or cross-unit rankings to avoid double-counting.

---

## 4. CANONICAL FOSTER-GREER-THORBECKE (FGT) DEPTH & SEVERITY VARIABLES (12 columns)

### 4.1 Income Gap — Tables 10 & 10a (4 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `income_gap_pct` | `Estimate (%) YYYY` | `float64` | Percent (`%`) | **Income Gap ($I$)**—the average income shortfall of poor families expressed as a percentage of the poverty threshold (`21.7%` in `2018`, `22.5%` in `2021`, `20.6%` in `2023` nationally). A value of `20.6%` means the average poor family's per capita income falls `20.6%` below `poverty_threshold_php` (i.e., earns `79.4%` of the poverty line). |
| `income_gap_se` | `Standard Error YYYY` | `float64` | Percentage pts | **Standard Error (SE)** of `income_gap_pct` (`0.2` percentage points nationally in `2023`). |
| `income_gap_ci_low` | `95% Confidence Interval (Lower Limit) YYYY` | `float64` | Percent (`%`) | Lower bound of the **95% Confidence Interval** for `income_gap_pct` (`20.2%` nationally in `2023`). |
| `income_gap_ci_high` | `95% Confidence Interval (Upper Limit) YYYY` | `float64` | Percent (`%`) | Upper bound of the **95% Confidence Interval** for `income_gap_pct` (`21.0%` nationally in `2023`). |

### 4.2 Poverty Gap ($FGT_1$) — Tables 11 & 11a (4 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `poverty_gap_pct` | `Estimate (%) YYYY` | `float64` | Percent (`%`) | **Poverty Gap ($P_1$ / $FGT_1$)**—the total income shortfall of all poor families aggregated over the *entire* family population (assigning zero shortfall to non-poor families), expressed as a percentage of the poverty threshold (`2.6%` in `2018`, `3.0%` in `2021`, `2.2%` in `2023` nationally). |
| `poverty_gap_se` | `Standard Error YYYY` | `float64` | Percentage pts | **Standard Error (SE)** of `poverty_gap_pct` (`0.0` rounded at 1 decimal place nationally in `2023`). |
| `poverty_gap_ci_low` | `95% Confidence Interval (Lower Limit) YYYY` | `float64` | Percent (`%`) | Lower bound of the **95% Confidence Interval** for `poverty_gap_pct` (`2.2%` nationally in `2023`). |
| `poverty_gap_ci_high` | `95% Confidence Interval (Upper Limit) YYYY` | `float64` | Percent (`%`) | Upper bound of the **95% Confidence Interval** for `poverty_gap_pct` (`2.3%` nationally in `2023`). |

### 4.3 Severity of Poverty ($FGT_2$) — Tables 12 & 12a (4 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `severity_pov_pct` | `Estimate (%) YYYY` | `float64` | Percent (`%`) | **Severity of Poverty ($P_2$ / $FGT_2$, Squared Poverty Gap)**—the average of squared proportional income shortfalls across the total family population (`0.9%` in `2018`, `1.0%` in `2021`, `0.7%` in `2023` nationally). Squaring the shortfall assigns exponentially higher weight to the poorest of the poor, capturing inequality *among* poor households. |
| `severity_pov_se` | `Standard Error YYYY` | `float64` | Percentage pts | **Standard Error (SE)** of `severity_pov_pct` (`0.0` rounded at 1 decimal place nationally in `2023`). |
| `severity_pov_ci_low` | `95% Confidence Interval (Lower Limit) YYYY` | `float64` | Percent (`%`) | Lower bound of the **95% Confidence Interval** for `severity_pov_pct` (`0.7%` nationally in `2023`). |
| `severity_pov_ci_high` | `95% Confidence Interval (Upper Limit) YYYY` | `float64` | Percent (`%`) | Upper bound of the **95% Confidence Interval** for `severity_pov_pct` (`0.7%` nationally in `2023`). |

---

## 5. MATHEMATICAL IDENTITIES & EMPIRICAL BENCHMARKS

* **Foster-Greer-Thorbecke ($FGT_\alpha$) Mathematical Relationship:**

$$P_\alpha = \frac{1}{N} \sum_{i=1}^{q} \left( \frac{z - y_i}{z} \right)^\alpha$$



where $z$ is `poverty_threshold_php`, $y_i$ is family $i$'s per capita income, $q$ is the number of poor families, and $N$ is total families:
* $\alpha = 0 \implies P_0 =$ `fam_pov_pct` (Headcount Ratio)
* $\alpha = 1 \implies P_1 =$ `poverty_gap_pct` $= \left(\frac{\text{fam\_pov\_pct}}{100}\right) \times \text{income\_gap\_pct}$ (e.g., in `2023` nationally: $0.109 \times 20.6\% = 2.245\% \approx 2.2\%$)
* $\alpha = 2 \implies P_2 =$ `severity_pov_pct` (Squared Poverty Gap)


* **Why `CV` Is Omitted by PSA in Tables 10–12a:** Unlike incidence (`Tables 1–4a`) and magnitude (`Tables 5–8a`), PSA publishes `Estimate (%)`, `Standard Error`, and `95% Confidence Interval` directly in `Tables 10–12a` without a separate Coefficient of Variation column. You can compute relative precision directly as `cv_pct = (se / pct) * 100` where `pct > 0`.
* **National Verification Values (`is_national_total == 1`):**
* `2018`: `income_gap_pct = 21.7%`, `poverty_gap_pct = 2.6%`, `severity_pov_pct = 0.9%`
* `2021`: `income_gap_pct = 22.5%`, `poverty_gap_pct = 3.0%`, `severity_pov_pct = 1.0%`
* `2023`: `income_gap_pct = 20.6%`, `poverty_gap_pct = 2.2%`, `severity_pov_pct = 0.7%`



---

## 6. COVERAGE BREAKDOWN & STRUCTURAL NOTES

The dataset contains `467` rows across `3` survey years (`2018`, `2021`, `2023`):

| `geo_level` | Rows | Units Covered per Wave | Notes |
| --- | --- | --- | --- |
| `National` | `3` | `1` (`Philippines`) | National aggregate benchmark |
| `Region` | `53` | `17`–`18` regions | Includes `NIR` in `2023` (`18` regions) vs. `17` regions in `2018`/`2021` |
| `NCR District` | `12` | `4` (`1st`–`4th District`) | Sourced from base `Tables 10–12`; suppressed (`NaN`) in `Tables 10a–12a` |
| `Province` | `294` | `81`–`83` provinces | Includes `2023` split of *Maguindanao del Norte* and *Maguindanao del Sur* alongside *Maguindanao* |
| `HUC` | `105` | `33` HUCs + Pateros | Sourced from `Tables 10a–12a` |

**Three structural caveats to account for in modeling:**

**(a) Near-Zero Rounding & Dash (`-`) Compression in Low-Poverty HUCs.** Because `poverty_gap_pct` and `severity_pov_pct` are population-wide averages of proportional shortfalls rounded to **1 decimal place**, affluent cities and regions with `< 2%` poverty incidence frequently round to `0.1%` or `-` (`NaN`, representing `< 0.05%`), such as NCR's `2023` `severity_pov_pct` (`-` $\rightarrow$ `NaN`). Always distinguish between true missingness (`2023`-only administrative units like `NIR`) and sub-threshold rounding (`-` in affluent HUCs).

**(b) High `income_gap_pct` in Affluent Cities Despite Low Headcount Rates.** A city with very few poor families (`fam_pov_pct < 2%`) can still record a high `income_gap_pct` (`18%–25%`) if those few remaining poor families experience deep urban destitution (e.g., `City of Manila` at `18.0%` in `2023` vs. `2nd District` cities at `10.3%`). Do not confuse conditional depth (`income_gap_pct`) with population-wide depth (`poverty_gap_pct`).

**(c) HUC Exclusion from Provincial Totals.** Provincial depth and severity estimates outside NCR exclude Highly Urbanized Cities (e.g., *Cebu* province excludes *City of Cebu*, *City of Lapu-Lapu*, and *City of Mandaue*).

---

## 7. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, geo_name, geo_level, fiscal_year)`

```python
import pandas as pd

pov_depth = pd.read_parquet("output/Poverty_Depth_Severity/subnational_poverty_depth_severity_2018_2023.parquet")
pov_inc = pd.read_parquet("output/Poverty_Thresholds_Incidence/subnational_poverty_incidence_2018_2023.parquet")
pov_mag = pd.read_parquet("output/Poverty_Magnitudes/subnational_poverty_magnitudes_2018_2023.parquet")

# 1. Estimate Theoretical Minimum Annual Poverty-Elimination Transfer (in Million PhP) per Province (2023)
merged = (
    pov_depth.merge(pov_inc[["region", "geo_name", "geo_level", "fiscal_year", "poverty_threshold_php", "fam_pov_pct"]],
                    on=["region", "geo_name", "geo_level", "fiscal_year"])
    .merge(pov_mag[["region", "geo_name", "geo_level", "fiscal_year", "poor_pop_k"]],
           on=["region", "geo_name", "geo_level", "fiscal_year"])
)

prov_2023 = merged[(merged["geo_level"] == "Province") & (merged["fiscal_year"] == 2023)].copy()
# Average annual peso shortfall per poor person = poverty_threshold_php * (income_gap_pct / 100)
prov_2023["avg_annual_shortfall_per_poor_php"] = (
    prov_2023["poverty_threshold_php"] * (prov_2023["income_gap_pct"] / 100.0)
).round(2)
# Total provincial poverty deficit (in Million PhP)
prov_2023["total_poverty_deficit_m_php"] = (
    prov_2023["avg_annual_shortfall_per_poor_php"] * (prov_2023["poor_pop_k"] * 1_000) / 1_000_000
).round(2)

```

---

## 8. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Nested geographies in `geo_name**` | `National`, `Region`, `NCR District`, `Province`, and `HUC` rows coexist in `geo_name` | Filter by a single `geo_level` before ranking or computing summary statistics |
| **1-decimal truncation (`-` $\rightarrow$ `NaN`)** | Values `< 0.05%` in `poverty_gap_pct` and `severity_pov_pct` are exported as `-` by PSA and parsed as `NaN` | Treat `NaN` in affluent HUCs (where `income_gap_pct` is populated) as `< 0.05%` rather than missing data |
| **Zero-rounded `Standard Error` (`0.0`)** | National/regional `poverty_gap_se` and `severity_pov_se` below `0.05` display as `0.0` | Use `ci_low` and `ci_high` (`95% CI`) rather than `se` when testing statistical significance |
| **`2023`-only administrative units** | `NIR`, `Maguindanao del Norte`, and `Maguindanao del Sur` have `<NA>` in `2018` and `2021` | Filter `income_gap_pct.notna()` when measuring longitudinal `2018–2023` shifts |

---

## 9. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_poverty.py` (v1) |
| Inspection script | `scripts/inspect_poverty_groups.py` (v1) |
| Input files | `data/PSA/Poverty/Poverty_Depth_Severity/Table {10,10a,11,11a,12,12a}. *.csv` (6 files) |
| Footnote & hierarchy parsing | Strips PSA footnote tags (`r1, 1/, 2/, 3/, a/, b/, c/, **`) and dot indentation (`..`, `....`, `......`) into explicit `region` and `geo_level` columns |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"`, `"**"` to `NaN` / `<NA>`; stores flags and survey years as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Poverty_Depth_Severity\subnational_poverty_depth_severity_2018_2023.* -Algorithm MD5` |

---

## 10. POLICY DECISION SUPPORT APPLICATIONS

### 10.1 Minimum Poverty-Deficit & Cash Transfer Adequacy Calculator

**Decision problem.** Standard headcount metrics (`fam_pov_pct`) treat a family `₱100` below the poverty line identically to a family `₱15,000` below the poverty line, obscuring how much fiscal transfer is actually required to close the poverty gap.

**Tool output.** Provincial and HUC **Total Poverty Deficit Estimator** combining `income_gap_pct`, `poverty_threshold_php`, and `poor_pop_k` to calculate the exact annual peso shortfall (`total_poverty_deficit_m_php`) and benchmark it against LGU social welfare budgets (`BLGF SRE`) and 4Ps grant payouts.

**Primary user.** DSWD Pantawid Pamilyang Pilipino Program (4Ps), DBM, NEDA Social Development Staff (SDS).

### 10.2 Deep-Poverty vs. Near-Poor Policy Instrument Differentiator

**Decision problem.** Provinces with identical `20%` poverty incidence can require radically different interventions depending on whether poor households sit just below the threshold (low `income_gap_pct` & `severity_pov_pct`) or suffer severe chronic destitution (high `income_gap_pct` & `severity_pov_pct`).

**Tool output.** Two-dimensional policy matrix pairing `fam_pov_pct` against `severity_pov_pct` to route high-severity provinces toward unconditional cash/food assistance and low-severity/high-incidence provinces toward TESDA skills training (`region_tvet_2016_2024`) and MSME credit.

**Primary user.** NAPC (National Anti-Poverty Commission), DTI, TESDA, Provincial Social Welfare Offices.

### 10.3 Post-Shock Recovery Resilience Monitor (`2018` $\rightarrow$ `2021` $\rightarrow$ `2023`)

**Decision problem.** Did provinces that recovered in headcount poverty by `2023` also reduce inequality among their poorest residents (`severity_pov_pct`), or were the poorest households left behind while only near-poor households graduated?

**Tool output.** Longitudinal `FGT_1` / `FGT_2` divergence tracker flagging provinces where `fam_pov_pct` fell between `2021` and `2023` but `income_gap_pct` remained elevated or worsened.

**Primary user.** NEDA Regional Development Councils, DSWD Policy Development and Planning Bureau.

---

## 11. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Subnational Poverty Depth and Severity Panel Dataset (2018, 2021, 2023)* [subnational_poverty_depth_severity_2018_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Full Year Official Poverty Statistics (Tables 10, 10a, 11, 11a, 12, 12a). [https://psa.gov.ph/statistics/poverty](https://psa.gov.ph/statistics/poverty)

---

## 12. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Official Poverty Statistics Tables 10, 10a, 11, 11a, 12, and 12a into a `467 × 19` subnational panel (`2018, 2021, 2023`). |

---