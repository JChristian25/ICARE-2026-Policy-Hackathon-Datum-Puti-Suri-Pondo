# POVERTY TYPOLOGY, URBAN–RURAL THRESHOLDS & MACRO ISLAND SUITE (2018, 2021, 2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Poverty_Typology_UrbanRural_Macro` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Full Year Official Poverty Statistics (Tables 9, 13, 14, 15, 16, derived from the Family Income and Expenditure Survey [FIES]) |
| **Coverage** | FIES Survey Waves: `2018`, `2021`, `2023` (3 benchmark survey years) |
| **Unit of Observation** | Subnational Unit (`National`, `Region`, `NCR District`, `Province`) × `fiscal_year` (`Dataset A`); Major Island Group × `fiscal_year` (`Dataset B`) |
| **Dimensions** | `320 × 17` (`prov_poverty_typology_urban_rural_2018_2023`) and `18 × 8` (`macro_island_poverty_2018_2023`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the 5 source tables span two distinct spatial grains (`Province/Subnational` vs. `Major Island Group`), they are normalized into **2 non-redundant datasets** inside `output/Poverty_Typology_UrbanRural_Macro/` (each exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/Poverty_Typology_UrbanRural_Macro/`) | Source Tables | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `prov_poverty_typology_urban_rural_2018_2023` | Tables 15, 16, 9 | `320 × 17` | Subnational (`National`, `Region`, `NCR District`, `Province`) × `fiscal_year` | Urban–rural cost-of-living spreads, provincial poverty quintile clusters, and CV statistical precision flags |
| `macro_island_poverty_2018_2023` | Tables 13, 14 | `18 × 8` | Major Island Group (`Philippines`, `Luzon`, `NCR`, `Rest of Luzon`, `Visayas`, `Mindanao`) × `fiscal_year` | Macro-island poverty and subsistence incidence comparisons |

**Source file inventory** (5 `.csv` files in `data/PSA/Poverty/Poverty_Typology_UrbanRural_Macro/`):

```text
Table 9. Distribution of the Coefficients of Variation (CVs) of the Poverty Incidence Among Families- 2018, 2021, and 2023.csv
Table 13. Poverty Incidence among Families and Population in Luzon, Visayas and Mindanao- 2018, 2021, and 2023.csv
Table 14. Subsistence Incidence among Families and Population in Luzon, Visayas and Mindanao- 2018, 2021, and 2023.csv
Table 15. Grouping of Provinces based on 2023 Full Year Poverty Incidence among Families, by Province- 2018, 2021, and 2023.csv
Table 16. Annual Per Capita Food and Poverty Threshold, by Province and Urban-Rural Classification- 2018, 2021, and 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `poverty_threshold_urban_php`, `poverty_cluster_group`, `cv_2023_reliability_bracket`) |
| **Urban vs. Rural threshold suffixes** | `*_urban_php` = Annual per capita threshold for **Urban** barangays (`Table 16`); `*_rural_php` = Annual per capita threshold for **Rural** barangays (`Table 16`) |
| **Cluster quintile convention (`Table 15`)** | `poverty_cluster_group` ranks provinces into 5 equal-interval poverty tiers (`1` = **bottom / poorest** provincial cluster; `5` = **top / least poor** provincial cluster) |
| **`<NA>` / `NaN**` | Structurally inapplicable or unpopulated value (e.g., `*_rural_php` in pure-urban NCR and Cotabato City, `poverty_cluster_group` on `Region`/`National` summary rows, or `2018`/`2021` rows for `2023`-created provinces). **Never** interpret as zero |

---

## 3. DATASET A: `prov_poverty_typology_urban_rural_2018_2023` (`320 rows × 17 columns`)

### 3.1 System, Hierarchy & Geographic Identifiers (7 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"NIR"`, `"BARMM"` |
| `region_name` | String | Full PSA administrative region name (with footnote markers stripped) | `"Philippines"`, `"National Capital Region (NCR)"`, etc. |
| `geo_name` | String | Clean geographic unit name (National, Region, NCR District, Province, or Cotabato City) | e.g., `"Philippines"`, `"Abra"`, `"1st District"`, `"Cotabato City"` |
| `geo_level` | String | Administrative hierarchy tier identifying the spatial unit of the row | `"National"`, `"Region"`, `"NCR District"`, `"Province"`, `"HUC"` |
| `is_national_total` | `Int64` | Binary flag identifying the Philippines national summary row (`1` = National total, `0` = Subnational) | `0`, `1` |
| `is_regional_total` | `Int64` | Binary flag identifying Regional summary rows (`1` = Region total, `0` = Other) | `0`, `1` |
| `fiscal_year` | `Int64` | FIES reference survey year (`2018`, `2021`, or `2023`) | `2018`, `2021`, `2023` |

### 3.2 Urban–Rural Food & Poverty Thresholds — Table 16 (4 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `food_threshold_urban_php` | `Annual Per Capita Food Threshold (in PhP) Urban YYYY` | `Int64` | Philippine Pesos (`₱`) | **Annual per capita food threshold in Urban areas** (`₱18,642` in `2018`, `₱21,126` in `2021`, `₱24,183` in `2023` nationally). |
| `food_threshold_rural_php` | `Annual Per Capita Food Threshold (in PhP) Rural YYYY` | `Int64` | Philippine Pesos (`₱`) | **Annual per capita food threshold in Rural areas** (`₱17,949` in `2018`, `₱19,624` in `2021`, `₱22,441` in `2023` nationally; `<NA>` in pure-urban NCR). |
| `poverty_threshold_urban_php` | `Annual Per Capita Poverty Threshold (in PhP) Urban YYYY` | `Int64` | Philippine Pesos (`₱`) | **Annual per capita total poverty threshold in Urban areas** (`₱26,732` in `2018`, `₱30,370` in `2021`, `₱35,362` in `2023` nationally). |
| `poverty_threshold_rural_php` | `Annual Per Capita Poverty Threshold (in PhP) Rural YYYY` | `Int64` | Philippine Pesos (`₱`) | **Annual per capita total poverty threshold in Rural areas** (`₱25,449` in `2018`, `₱28,039` in `2021`, `₱32,161` in `2023` nationally; `<NA>` in pure-urban NCR). |

### 3.3 Provincial Poverty Cluster Classification — Table 15 (4 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `poverty_cluster_group` | `(where Group 1 indicates the bottom (poorest) grouping of provinces) YYYY Group` | `Int64` | Tier (`1`–`5`) | **Provincial poverty cluster tier** (`1` = bottom/poorest grouping of provinces, `5` = top/least poor grouping of provinces). Populated exclusively for provincial rows (plus `Cotabato City` in BARMM); `<NA>` for `National`, `Region`, and `NCR District` rows. |
| `cluster_fam_pov_pct` | `... YYYY Poverty Incidence` | `float64` | Percent (`%`) | Provincial poverty incidence among families (`%`) used for `Table 15` cluster assignment. |
| `cluster_fam_pov_ci_low` | `... YYYY 95% Confidence Interval (Lower Limit)` | `float64` | Percent (`%`) | Lower bound of the **95% Confidence Interval** for `cluster_fam_pov_pct` (`Table 15`). |
| `cluster_fam_pov_ci_high` | `... YYYY 95% Confidence Interval (Upper Limit)` | `float64` | Percent (`%`) | Upper bound of the **95% Confidence Interval** for `cluster_fam_pov_pct` (`Table 15`). |

### 3.4 Survey Precision & CV Reliability Audit — Table 9 (2 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `cv_2023_reliability_bracket` | Section Header in `Table 9` | String | Precision Tier | PSA Coefficient of Variation reliability bracket assigned based on `2023` family poverty incidence CV: `"> 0 but <=10"` (high precision), `">10 but <=20"` (acceptable precision), or `">20"` (high sampling variability—use with caution). |
| `fam_pov_cv_table9_pct` | `Coefficient of Variation YYYY` | `float64` | Percent (`%`) | Family poverty incidence Coefficient of Variation (`%`) recorded in `Table 9` (`1.4%` in `2018`, `1.4%` in `2021`, `1.5%` in `2023` nationally). |

---

## 4. DATASET B: `macro_island_poverty_2018_2023` (`18 rows × 8 columns`)

### 4.1 Macro Island Group Identifiers & Rates — Tables 13 & 14 (8 columns)

| Canonical code | Source Table | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `island_group` | Tables 13, 14 | String | Macro Region | Geographic island grouping: `"Philippines"`, `"Luzon"`, `"NCR"`, `"Rest of Luzon"`, `"Visayas"`, `"Mindanao"` |
| `is_national_total` | Derived | `Int64` | Flag | `1` for `"Philippines"` national summary row, `0` otherwise |
| `is_luzon_subdivision` | Derived | `Int64` | Flag | `1` for `"NCR"` and `"Rest of Luzon"` (sub-components of `"Luzon"`), `0` for top-level island groups (`"Luzon"`, `"Visayas"`, `"Mindanao"`) and `"Philippines"` |
| `fiscal_year` | Tables 13, 14 | `Int64` | Year | FIES reference survey year (`2018`, `2021`, `2023`) |
| `fam_pov_pct` | Table 13 | `float64` | Percent (`%`) | **Poverty incidence among families** (`2023`: Luzon `6.6%`, NCR `1.1%`, Rest of Luzon `8.2%`, Visayas `15.9%`, Mindanao `20.3%`) |
| `pop_pov_pct` | Table 13 | `float64` | Percent (`%`) | **Poverty incidence among population** (`2023`: Luzon `9.8%`, NCR `1.8%`, Rest of Luzon `12.0%`, Visayas `21.4%`, Mindanao `27.9%`) |
| `fam_sub_pct` | Table 14 | `float64` | Percent (`%`) | **Subsistence (food) incidence among families** (`2023`: Luzon `1.3%`, NCR `0.1%`, Rest of Luzon `1.6%`, Visayas `4.4%`, Mindanao `5.7%`) |
| `pop_sub_pct` | Table 14 | `float64` | Percent (`%`) | **Subsistence (food) incidence among population** (`2023`: Luzon `2.1%`, NCR `0.1%`, Rest of Luzon `2.7%`, Visayas `6.7%`, Mindanao `8.9%`) |

---

## 5. UNITS, IDENTITIES & EMPIRICAL BENCHMARKS

* **Urban vs. Rural Cost-of-Living Premium (`Table 16`):** Nationally in `2023`, the urban annual per capita poverty threshold (`₱35,362`) exceeded the rural threshold (`₱32,161`) by **`₱3,201` per person (`+9.95%`)**, while the urban food threshold (`₱24,183`) exceeded the rural food threshold (`₱22,441`) by **`₱1,742` per person (`+7.76%`)**.
* **Luzon vs. Visayas vs. Mindanao Structural Gap (`Tables 13 & 14`):** In `2023`, family poverty incidence in **Mindanao (`20.3%`)** was more than **3.0×** that of **Luzon (`6.6%`)** and **18.5×** that of **NCR (`1.1%`)**, while subsistence incidence among individuals in Mindanao (`8.9%`) was **4.2×** Luzon's rate (`2.1%`).
* **Macro Island Verification Values (`2023`):**
* `Philippines`: `fam_pov_pct = 10.9%`, `pop_pov_pct = 15.5%`, `fam_sub_pct = 2.7%`, `pop_sub_pct = 4.3%`
* `Luzon` (`NCR` + `Rest of Luzon`): `fam_pov_pct = 6.6%` (`1.1%` / `8.2%`), `pop_pov_pct = 9.8%` (`1.8%` / `12.0%`)
* `Visayas`: `fam_pov_pct = 15.9%`, `pop_pov_pct = 21.4%`, `fam_sub_pct = 4.4%`, `pop_sub_pct = 6.7%`
* `Mindanao`: `fam_pov_pct = 20.3%`, `pop_pov_pct = 27.9%`, `fam_sub_pct = 5.7%`, `pop_sub_pct = 8.9%`



---

## 6. COVERAGE BREAKDOWN & STRUCTURAL NOTES

**Three structural caveats to account for in modeling:**

**(a) `Table 15` Quintile Cutoffs & Cotabato City Inclusion.** In `Table 15`, PSA groups all provinces (plus **Cotabato City**, which falls under BARMM) into 5 equal-interval poverty tiers (`Group 1` = poorest through `Group 5` = least poor) based on family poverty incidence. In `prov_poverty_typology_urban_rural_2018_2023`, `Cotabato City` appears with `geo_level == "HUC"` and `poverty_cluster_group` populated, whereas other HUCs are not part of `Table 15` or `Table 16`.

**(b) `2023` Maguindanao Split in `Table 15` & `Table 9`.** Following the division of Maguindanao into *Maguindanao del Norte* and *Maguindanao del Sur*, `2018` and `2021` cluster and CV records appear under `"Maguindanao"`, whereas `2023` disaggregated records appear under `"Maguindanao del Norte"` (`Group 2`) and `"Maguindanao del Sur"` (`Group 3`) alongside the combined `"Maguindanao"` row (`Group 3`).

**(c) Double-Counting Guardrail in `macro_island_poverty_2018_2023`.** Because `"Luzon"` equals `"NCR"` + `"Rest of Luzon"`, always filter `is_national_total == 0` and either `is_luzon_subdivision == 0` (to compare `"Luzon"`, `"Visayas"`, `"Mindanao"`) or exclude `"Luzon"` when comparing the four sub-island blocks (`"NCR"`, `"Rest of Luzon"`, `"Visayas"`, `"Mindanao"`).

---

## 7. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(region, geo_name, geo_level, fiscal_year)`
* **Primary key (`Dataset B`):** `(island_group, fiscal_year)`

```python
import pandas as pd

typ = pd.read_parquet("output/Poverty_Typology_UrbanRural_Macro/prov_poverty_typology_urban_rural_2018_2023.parquet")
isl = pd.read_parquet("output/Poverty_Typology_UrbanRural_Macro/macro_island_poverty_2018_2023.parquet")

# 1. Compute Provincial Urban-vs-Rural Cost-of-Living Premium in 2023
prov_2023 = typ[(typ["geo_level"] == "Province") & (typ["fiscal_year"] == 2023)].copy()
prov_2023["urban_rural_pov_premium_php"] = (
    prov_2023["poverty_threshold_urban_php"] - prov_2023["poverty_threshold_rural_php"]
)
prov_2023["urban_rural_pov_premium_pct"] = (
    prov_2023["urban_rural_pov_premium_php"] / prov_2023["poverty_threshold_rural_php"] * 100
).round(2)

# 2. Filter to Top-Level Island Groups (Luzon, Visayas, Mindanao) across 2018-2023
top_islands = isl[(isl["is_national_total"] == 0) & (isl["is_luzon_subdivision"] == 0)].copy()

```

---

## 8. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Missing rural thresholds in NCR (`<NA>`)** | NCR is 100% urban, so `food_threshold_rural_php` and `poverty_threshold_rural_php` are `<NA>` | Filter `poverty_threshold_rural_php.notna()` when computing urban–rural threshold differentials |
| **`Table 15` 95% CI vs. `Table 1a` 90% CI** | `Table 15` reports 95% confidence intervals (`cluster_fam_pov_ci_*`) for provincial cluster assignments, whereas `Table 1a` reports 90% CIs | Keep confidence interval levels distinct when comparing across tables |
| **High-CV provinces (`>20`) in `Table 9**` | Provinces with very low poverty incidence (e.g., Batanes, Pampanga, Rizal) fall in `cv_2023_reliability_bracket == ">20"` | Surface `cv_2023_reliability_bracket` as a data-confidence badge in decision-support dashboards |
| **Nested `"Luzon"` row in `Dataset B**` | `"Luzon"` aggregates `"NCR"` and `"Rest of Luzon"` | Filter `is_luzon_subdivision == 0` when comparing the 3 major island groups |

---

## 9. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_poverty.py` (v1) |
| Inspection script | `scripts/inspect_poverty_groups.py` (v1) |
| Input files | `data/PSA/Poverty/Poverty_Typology_UrbanRural_Macro/Table {9,13,14,15,16}. *.csv` (5 files) |
| Footnote & hierarchy parsing | Strips PSA footnote tags (`r1, 1/..6/, a/..d/, **`) and dot indentation (`..`, `....`) into explicit `region`, `geo_level`, and `is_luzon_subdivision` columns |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"` to `NaN` / `<NA>`; stores thresholds, cluster quintiles, and flags as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Poverty_Typology_UrbanRural_Macro\* -Algorithm MD5` |

---

## 10. POLICY DECISION SUPPORT APPLICATIONS

### 10.1 Cluster-Stratified Peer Benchmarking Engine for LGU Fiscal & Social Performance

**Decision problem.** Comparing a `Group 1` (poorest quintile) province against a `Group 5` (least poor quintile) province distorts LGU performance evaluations because structural revenue bases and service delivery costs differ dramatically.

**Tool output.** Peer-group benchmarking engine using `poverty_cluster_group` (`1`–`5`) to stratify provinces into fair comparison tiers when evaluating BLGF local revenue effort (`lgu_ari_2009_2025`), SEF utilization (`lgu_sef_2009_2025`), and DepEd learning outcomes (`region_learning_literacy_2013_2024`).

**Primary user.** DILG Seal of Good Local Governance (SGLG) Secretariat, BLGF, NEDA.

### 10.2 Urban–Rural Cost-of-Living & Minimum Wage Differential Analyzer

**Decision problem.** Uniform provincial minimum wages often ignore sharp intra-provincial cost-of-living gaps between urban centers and rural municipalities (`poverty_threshold_urban_php` vs. `poverty_threshold_rural_php`), squeezing urban low-wage workers in rapidly urbanizing provinces.

**Tool output.** Provincial Urban–Rural Threshold Spread Monitor (`2018` $\rightarrow$ `2021` $\rightarrow$ `2023`) highlighting provinces where urban poverty thresholds exceed rural thresholds by `> 12%` and tracking how rapidly urban food thresholds (`food_threshold_urban_php`) are inflating.

**Primary user.** DOLE Regional Tripartite Wages and Productivity Boards (RTWPBs), DHSUD, NEDA.

### 10.3 Automated Statistical Reliability Gatekeeper for Policy Dashboards

**Decision problem.** Hackathon participants and policymakers frequently over-interpret small year-over-year poverty fluctuations in provinces where FIES sample sizes produce high Coefficients of Variation (`CV > 20%`).

**Tool output.** Built-in reliability badge (`cv_2023_reliability_bracket`) that automatically flags estimates in the `">20"` bracket and displays 95% confidence bounds (`cluster_fam_pov_ci_low`–`cluster_fam_pov_ci_high`) before triggering policy alerts.

**Primary user.** All ICARE 2026 Decision Support Systems, PSA, NEDA.

---

## 11. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Poverty Typology, Urban–Rural Thresholds, and Macro Island Group Panel Datasets (2018, 2021, 2023)* [prov_poverty_typology_urban_rural_2018_2023.parquet; macro_island_poverty_2018_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Full Year Official Poverty Statistics (Tables 9, 13, 14, 15, 16). [https://psa.gov.ph/statistics/poverty](https://psa.gov.ph/statistics/poverty)

---

## 12. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Official Poverty Statistics Tables 9, 13, 14, 15, and 16 into `prov_poverty_typology_urban_rural_2018_2023` (`320 × 17`) and `macro_island_poverty_2018_2023` (`18 × 8`). |

---