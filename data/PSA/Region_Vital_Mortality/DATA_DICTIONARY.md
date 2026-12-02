# REGIONAL VITAL MORTALITY PANEL DATASET (1992–2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `region_vital_mortality_1992_2023` |
| **Version** | 1.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 9: Vital, Health, and Nutrition Statistics (via PSA OpenSTAT) |
| **Coverage** | Calendar/Fiscal Years 1992–2023 (32 annual periods) |
| **Unit of Observation** | Administrative Region (plus National Aggregate `PHL`) × Year |
| **Dimensions** | 576 rows × 9 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
| --- | --- | --- |
| Parquet | `region_vital_mortality_1992_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `region_vital_mortality_1992_2023.csv` | Inspection, Excel fallback |
| Excel | `region_vital_mortality_1992_2023.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer dtypes (`Int64`) and floating-point rates cleanly.

**Source file inventory** (all `.csv`, downloaded from PSA OpenSTAT PX-Web `DB__3S__C9`):

```text
TABLE 9.5 Number of Registered Deaths and Rates by Region (Usual Residence) - 1992 to 2023 (Rate per 1,000 population).csv
TABLE 9.8 Number of Registered Infant Deaths by Usual Residence and Region- 1992 to 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Short, stable variable name in the consolidated output (e.g., `crude_death_rate`) |
| **Raw source** | Original row/column structure in the PSA OpenSTAT CSV export |
| **`<NA>` / `NaN**` | Missing or structurally unavailable value (e.g., `...` in pre-2002 MIMAROPA or pre-1996 Caraga). **Never** interpret as zero |
| **Counts vs. Rates** | `deaths_total` and `infant_deaths` are exact discrete counts (`Int64`); `crude_death_rate` is expressed per 1,000 mid-year population (`float64`) |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Data Type | Description | Valid Range |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar/registration year of the vital statistics record | 1992–2023 |
| `is_national_total` | `Int64` | Flag identifying national summary rows (`1` = Philippines total, `0` = Administrative region) | `0`, `1` |

> **Important Filtering Rule:** Always filter `df[df["is_national_total"] == 0]` before computing regional sums, averages, or rankings. Leaving `is_national_total == 1` (`region == "PHL"`) in aggregations will double-count national totals. Non-regional rows (`"Foreign"`, `"Foreign Countries"`, `"Not Stated"`) were excluded during consolidation.

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

Both source tables record mortality by **usual residence of the deceased** (rather than place of occurrence). PSA OpenSTAT uses `"Total"` in Table 9.5 and `"Philippines"` in Table 9.8 for the national row, as well as inconsistent regional prefixes (`"Region I"` vs. `"I"`, `"MIMA ROPA"` vs. `"MIMAROPA"`). All variants are normalized to canonical codes matching the rest of Dataset 2 and the BLGF datasets.

| Canonical code | Data Type | Description | Example |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (plus `"PHL"` for national aggregate) | `"NCR"`, `"CAR"`, `"Region I"`, `"Region IV-B"`, `"BARMM"`, `"PHL"` |
| `region_name` | String | Full official regional name | `"National Capital Region"`, `"MIMAROPA"`, `"Philippines"` |

**Included Entities (18 total):** `NCR`, `CAR`, `Region I`, `Region II`, `Region III`, `Region IV-A`, `Region IV-B`, `Region V`, `Region VI`, `Region VII`, `Region VIII`, `Region IX`, `Region X`, `Region XI`, `Region XII`, `Region XIII`, `BARMM`, and `PHL` (national aggregate).

---

## 5. CANONICAL VITAL MORTALITY VARIABLES

This panel consolidates civil registration mortality records compiled by the PSA Civil Registration Service.

### 5.1 General Mortality (Table 9.5)

| Canonical code | Raw Source | Data Type | Definition | Coverage |
| --- | --- | --- | --- | --- |
| `deaths_total` | Table 9.5 (`Number`) | `Int64` | Total number of registered deaths by usual residence | 1992–2023 |
| `crude_death_rate` | Table 9.5 (`Rate`) | `float64` | Crude death rate (registered deaths per 1,000 mid-year population) | 1992–2023 |

### 5.2 Infant Mortality (Table 9.8)

| Canonical code | Raw Source | Data Type | Definition | Coverage |
| --- | --- | --- | --- | --- |
| `infant_deaths` | Table 9.8 | `Int64` | Number of registered deaths of infants under one (1) year of age by usual residence | 1992–2023 |

---

## 6. UNITS AND SCALING

* **Counts (`deaths_total`, `infant_deaths`):** Exact unscaled headcounts (`1 unit = 1 registered death`). Note that raw Table 9.5 values are formatted with `.0` decimals in OpenSTAT and cast to `Int64` during consolidation.
* **Rates (`crude_death_rate`):** Expressed as **deaths per 1,000 population** rounded to 1 decimal place in the source publication.
* **Verification example (National Aggregate `PHL`, 2023):** `deaths_total = 694,821`, `crude_death_rate = 6.2` per 1,000 population, and `infant_deaths = 21,593`.

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

The dataset is a balanced `18 entities × 32 years = 576 rows` panel with historical missing entries (`...` parsed as `<NA>`) prior to regional creation:

| Variable Family | Source Table | Coverage | Missing / Notes |
| --- | --- | --- | --- |
| `deaths_total` & `crude_death_rate` | Table 9.5 | **1992–2023** | `<NA>` for `Region IV-B` (1992–2001) and `Region XIII` (1992–1995) |
| `infant_deaths` | Table 9.8 | **1992–2023** | `<NA>` for `Region IV-B` (1992–2001) and `Region XIII` (1992–1995) |
| Derived ratios (§9) | Computed | **1992–2023** | `<NA>` wherever denominator or base count is missing |

**Three analytic discontinuities to flag in time-series work:**

**(a) Historical Regional Reclassifications (1995 & 2002).**

* **Caraga (`Region XIII`)** was established in 1995 (RA 7901); observations for `1992–1995` are `<NA>` (previously recorded under Regions X and XI).
* **MIMAROPA (`Region IV-B`)** was separated from Southern Tagalog in 2002 (EO 103); observations for `1992–2001` are `<NA>` (previously combined with `Region IV-A`). Avoid computing regional totals across pre-2002 vs. post-2002 without accounting for this boundary split.

**(b) 2021 COVID-19 Excess Mortality Spike.** Across every region, `deaths_total` and `crude_death_rate` exhibit a sharp structural spike in `2021`—nationally jumping `+43.2%` from `613,936` (`5.6` per 1,000) in `2020` to `879,429` (`8.0` per 1,000) in `2021`, before returning to `679,766` (`6.1` per 1,000) in `2022`. Include a `2021` pandemic shock dummy in baseline mortality regressions.

**(c) Civil Registration Completeness in BARMM.** `BARMM` (formerly ARMM) exhibits substantially lower registered death counts and infant deaths than peer regions throughout the series (e.g., `187` registered infant deaths in `2023` vs. `1,222` in neighboring Region XI). This reflects lower civil registry birth/death registration coverage rather than lower underlying mortality. Do not interpret raw registered counts in `BARMM` as true epidemiological incidence without adjusting for registration completeness.

---

## 8. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, fiscal_year)`

The `(region, fiscal_year)` composite key aligns directly with the other Dataset 2 health panels (`region_health_infra_2006_2024.parquet` and `region_health_workers_2012_2023.parquet`) as well as regionalized BLGF fiscal panels (`SRE`, `ARI`, `LDRRMF`, `SEF`, `ENRD`):

```python
import pandas as pd

mort = pd.read_parquet("output/region_vital_mortality_1992_2023.parquet")
infra = pd.read_parquet("output/region_health_infra_2006_2024.parquet")
workers = pd.read_parquet("output/region_health_workers_2012_2023.parquet")

# Filter out national aggregate rows before joining
m_reg = mort[mort["is_national_total"] == 0]
i_reg = infra[infra["is_national_total"] == 0]
w_reg = workers[workers["is_national_total"] == 0]

# Example: Join all three health panels on (region, fiscal_year) for 2012–2023
health_panel = (
    m_reg.merge(w_reg, on=["region", "region_name", "fiscal_year"], how="inner")
    .merge(i_reg, on=["region", "region_name", "fiscal_year"], how="inner")
)

```

---

## 9. DERIVED VARIABLES (Included in Output)

The consolidation script pre-computes two analytical indicators:

| Canonical code | Formula | Data Type | Interpretation |
| --- | --- | --- | --- |
| `infant_share_of_deaths` | `infant_deaths / deaths_total` | `float64` | Proportion of all registered deaths occurring in infants under age 1 (`0.0`–`1.0`); captures structural demographic and maternal-child health transition over 32 years |
| `implied_pop_thousands` | `deaths_total / crude_death_rate` | `float64` | Implied mid-year regional population (in thousands) recovered from the PSA denominator (`crude_death_rate` is rounded to 1 decimal place, so treat as an approximate denominator for per-capita scaling) |

> **Note on Infant Mortality Rate (IMR):** True IMR uses **registered live births** (Table 9.4) as the denominator (`infant_deaths / live_births * 1,000`), whereas `infant_share_of_deaths` uses total deaths (`deaths_total`).

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National total row** | `region == "PHL"` (`is_national_total == 1`) is included in the file | Always filter `is_national_total == 0` before regional sums or averages |
| **Pre-1996 / Pre-2002 `<NA>**` | `Region XIII` (1992–1995) and `Region IV-B` (1992–2001) are `<NA>` | Account for regional boundary changes when analyzing 1992–2002 trends |
| **2021 COVID-19 mortality spike** | `deaths_total` jumps ~43% nationally in 2021 | Control for `fiscal_year == 2021` when estimating long-run mortality trends |
| **BARMM under-registration** | Low civil registration coverage depresses recorded death counts in BARMM | Flag `BARMM` in cross-regional comparisons to avoid misinterpreting registration gaps as low mortality |
| **Implied population rounding** | `crude_death_rate` has 1 decimal place in PSA tables | Use `implied_pop_thousands` for approximate per-10k scaling (`hosp_beds_total / implied_pop_thousands * 10`), or join exact PSA Census/projected population where available |

---

## 11. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_vital_mortality.py` (v1) |
| Inspection script | `scripts/inspect_vital_mortality.py` (v1) |
| Input files | `data/PSA/Region_Vital_Mortality/raw/TABLE 9.{5,8} *.csv` (2 files) |
| Header detection | Skips row 0 banner string; melts wide `1992`..`2023` columns and pivots Table 9.5 `Number` / `Rate` |
| Geographic filtering | Excludes non-regional `"Foreign"`, `"Foreign Countries"`, and `"Not Stated"` rows |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"` to `NaN`; stores count columns as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\region_vital_mortality_1992_2023.* -Algorithm MD5` |

---

## 12. POLICY DECISION SUPPORT APPLICATIONS

### 12.1 Pandemic Excess Mortality & Health System Resilience Monitor

**Decision problem.** Which regions experienced the sharpest spikes in `crude_death_rate` during the 2020–2021 COVID-19 shock, and how strongly did pre-pandemic hospital bed capacity (`hosp_beds_total`) and physician density (`doctors_count`) buffer excess mortality?

**Tool output.** Regional excess mortality index comparing `2021` `crude_death_rate` against the `2015–2019` regional baseline, joined with `region_health_infra_2006_2024` and `region_health_workers_2012_2023`.

**Primary user.** DOH Epidemiology Bureau, NDRRMC, NEDA.

### 12.2 Maternal & Infant Health Transition Scorecard

**Decision problem.** Which regions lag behind the national downward trajectory in `infant_deaths` and `infant_share_of_deaths`, and do those regions also suffer from shortages in Barangay Health Stations (`bhs_count`) and government midwives (`midwives_count`)?

**Tool output.** 32-year regional trend panel (`1992–2023`) paired with `midwives_count` and `bhs_count` (`2012–2023`) to flag regions with stalling infant mortality reductions.

**Primary user.** DOH Family Health Office, UNICEF/WHO country teams, Regional Development Councils.

### 12.3 LGU Health Investment vs. Population Mortality Outcomes Analyzer

**Decision problem.** Do regions where LGUs allocate higher per-capita health expenditures (`healthexp` from BLGF SRE divided by `implied_pop_thousands`) achieve lower `crude_death_rate` and `infant_share_of_deaths` over time?

**Tool output.** Join `region_vital_mortality_1992_2023.parquet` with regionalized `lgu_finance_1992_2025.parquet` on `(region, fiscal_year)` to evaluate long-run fiscal-to-health outcome elasticity.

**Primary user.** DBM, DOF, DOH Local Health Systems Development teams.

---

## 13. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional Vital Mortality Panel Dataset, 1992–2023* [region_vital_mortality_1992_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 9: Vital, Health, and Nutrition Statistics (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true)

---

## 14. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-01 | Initial release: Consolidated PSA PSY Tables 9.5 (Registered Deaths and Crude Death Rates, 1992–2023) and 9.8 (Registered Infant Deaths, 1992–2023) into a unified 576 × 9 regional panel. |

---

**End of Document.**