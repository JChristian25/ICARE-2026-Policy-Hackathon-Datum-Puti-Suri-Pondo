# REGIONAL GOVERNMENT HEALTH WORKFORCE PANEL (2012–2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `region_health_workers_2012_2023` |
| **Version** | 1.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 9: Vital, Health, and Nutrition Statistics (via PSA OpenSTAT) |
| **Coverage** | Calendar/Fiscal Years 2012–2023 (12 annual periods) |
| **Unit of Observation** | Administrative Region (plus National Aggregate `PHL`) × Year |
| **Dimensions** | 216 rows × 11 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
| --- | --- | --- |
| Parquet | `region_health_workers_2012_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `region_health_workers_2012_2023.csv` | Inspection, Excel fallback |
| Excel | `region_health_workers_2012_2023.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer dtypes (`Int64`) and floating-point ratios cleanly.

**Source file inventory** (downloaded from PSA OpenSTAT PX-Web `DB__3S__C9`):

```text
TABLE 9.14 Number of Government Medical Practitioners by Region- 2012 to 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Short, stable variable name in the consolidated output (e.g., `doctors_count`) |
| **Raw category** | Original row value under the `Professionals` column in the PSA OpenSTAT CSV export (e.g., `Doctors`) |
| **`<NA>` / `NaN**` | Missing value. **Never** interpret as zero |
| **Counts** | All practitioner counts are exact discrete headcounts (`Int64`), not scaled in thousands or millions |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Data Type | Description | Valid Range |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar/reporting year of the PSA publication | 2012–2023 |
| `is_national_total` | `Int64` | Flag identifying national summary rows (`1` = Philippines total, `0` = Administrative region) | `0`, `1` |

> **Important Filtering Rule:** Always filter `df[df["is_national_total"] == 0]` before computing regional sums, averages, or rankings. Leaving `is_national_total == 1` (`region == "PHL"`) in aggregations will double-count national totals.

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

PSA OpenSTAT Table 9.14 prefixes regional labels with double dots (e.g., `"..NCR"`, `"..IV-A"`, `"..CARAGA"`). The consolidation pipeline normalizes all labels into canonical codes aligned with `region_health_infra_2006_2024` and the BLGF datasets.

| Canonical code | Raw Source Value | Data Type | Description | Example |
| --- | --- | --- | --- | --- |
| `region` | `Region` (normalized) | String | Standardized administrative region code (plus `"PHL"` for national aggregate) | `"NCR"`, `"CAR"`, `"Region I"`, `"Region IV-A"`, `"BARMM"`, `"PHL"` |
| `region_name` | Derived | String | Full official regional name | `"National Capital Region"`, `"CALABARZON"`, `"Philippines"` |

**Included Entities (18 total):** `NCR`, `CAR`, `Region I`, `Region II`, `Region III`, `Region IV-A`, `Region IV-B`, `Region V`, `Region VI`, `Region VII`, `Region VIII`, `Region IX`, `Region X`, `Region XI`, `Region XII`, `Region XIII`, `BARMM`, and `PHL` (national aggregate).

---

## 5. CANONICAL HEALTH WORKFORCE VARIABLES

This panel tracks public-sector medical personnel employed or deployed across government health facilities (DOH, LGU health offices, and public hospitals). It does **not** include private-sector practitioners.

### 5.1 Government Medical Practitioners by Cadre (Table 9.14)

| Canonical code | Raw `Professionals` Label | Data Type | Definition | Coverage |
| --- | --- | --- | --- | --- |
| `doctors_count` | `Doctors` | `Int64` | Number of government physicians/doctors | 2012–2023 |
| `dentists_count` | `Dentists` | `Int64` | Number of government dentists | 2012–2023 |
| `nurses_count` | `Nurses` | `Int64` | Number of government nurses (including DOH Nurse Deployment Program personnel from 2019 onward) | 2012–2023 |
| `midwives_count` | `Midwives` | `Int64` | Number of government midwives | 2012–2023 |
| `practitioners_total` | Derived sum | `Int64` | Total government medical practitioners across all 4 cadres (`doctors_count + dentists_count + nurses_count + midwives_count`) | 2012–2023 |

### 5.2 Identity Check (Holds Row-Wise)

```text
practitioners_total = doctors_count + dentists_count + nurses_count + midwives_count

```

---

## 6. UNITS AND SCALING

All count variables (`doctors_count`, `dentists_count`, `nurses_count`, `midwives_count`, `practitioners_total`) are reported as **exact unscaled headcounts** (1 unit = 1 practitioner).

* **Verification example (National Aggregate `PHL`, 2023):** `doctors_count = 4,416`, `dentists_count = 1,889`, `nurses_count = 19,042`, `midwives_count = 22,394`, summing to `practitioners_total = 47,741`.
* Derived skill-mix metrics (`nurse_to_doctor_ratio`, `midwife_to_doctor_ratio`) are expressed as direct headcount ratios per 1 government doctor (e.g., `4.31` nurses per doctor nationally in 2023).

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

The dataset is a **balanced panel** (`18 entities × 12 years = 216 rows`) with zero missing (`NaN`) cells in the raw CSV, though several reporting discontinuities must be accounted for in time-series modeling:

| Variable Family | Source Table | Coverage | Notes |
| --- | --- | --- | --- |
| Core practitioner headcounts (§5.1) | Table 9.14 | **2012–2023** | Complete 12-year series; contains zero-value reporting gaps in select region-years |
| Derived skill-mix ratios (§9) | Computed | **2012–2023** | `NaN` only where `doctors_count == 0` (`Region XIII` in 2013) |

**Three analytic discontinuities to flag in time-series work:**

**(a) 2019 Nurse Deployment Surge (Scope Expansion).** Nationally, `nurses_count` jumps by `+152.9%` in a single year—from `5,975` (2018) to `15,111` (2019), peaking at `22,719` (2022)—driven by the inclusion of DOH Nurse Deployment Program (NDP) / HRH deployment personnel alongside permanent LGU/DOH plantilla positions. Treat 2019 as a structural level shift when modeling nursing trends.

**(b) Region XIII (Caraga) Zero-Reporting in 2012–2013.** In Table 9.14, `Region XIII` reports `0` across all four cadres (`doctors_count = 0`, `dentists_count = 0`, `nurses_count = 0`, `midwives_count = 0`) in `2013`, and `midwives_count = 0` in `2012`. These zeros reflect non-submission in the PSA source table rather than an absence of health workers. Filter or impute `Region XIII` (`2012–2013`) before computing minimum bounds or growth rates.

**(c) Localized Annual Reporting Drops (`Region I` in 2020; `Region XII` in 2021).** `Region I` drops sharply across all cadres in `2020` (`doctors_count` falls from `187` in 2019 to `51` in 2020 before rebounding to `204` in 2021), and `Region XII` experiences a similar one-year dip in `2021` (`doctors_count` drops from `152` to `60`, rebounding to `197` in 2022). These reflect incomplete regional LGU/DOH submissions during COVID-19 reporting cycles.

---

## 8. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, fiscal_year)`

The `(region, fiscal_year)` composite key is identical to `region_health_infra_2006_2024.parquet` and compatible with regionalized BLGF fiscal panels (`SRE`, `ARI`, `LDRRMF`, `SEF`, `ENRD`):

```python
import pandas as pd

workers = pd.read_parquet("output/region_health_workers_2012_2023.parquet")
infra = pd.read_parquet("output/region_health_infra_2006_2024.parquet")

# Filter out national aggregate rows before joining
w_reg = workers[workers["is_national_total"] == 0]
i_reg = infra[infra["is_national_total"] == 0]

# Inner join on (region, fiscal_year) for 2012–2023
health_combined = w_reg.merge(i_reg, on=["region", "region_name", "fiscal_year"], how="inner")

```

---

## 9. DERIVED VARIABLES (Included in Output)

The consolidation script pre-computes two clinical skill-mix indicators:

| Canonical code | Formula | Data Type | Interpretation |
| --- | --- | --- | --- |
| `nurse_to_doctor_ratio` | `nurses_count / doctors_count` | `float64` | Number of government nurses per government physician (higher values indicate nurse-led primary/community care delivery) |
| `midwife_to_doctor_ratio` | `midwives_count / doctors_count` | `float64` | Number of government midwives per government physician (captures maternal/barangay-level staffing reliance) |

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National total row** | `region == "PHL"` (`is_national_total == 1`) is included in the file | Always filter `is_national_total == 0` before regional sums or averages |
| **Caraga 2012–2013 zeros** | `Region XIII` has `0` for all cadres in 2013 and `0` midwives in 2012 | Treat as non-submission; exclude or recode to `NaN` in longitudinal models |
| **2019 NDP nursing jump** | `nurses_count` more than doubles in 2019 due to DOH HRH program inclusion | Add a post-2019 indicator variable (`fiscal_year >= 2019`) in time-series regressions |
| **2020–2021 reporting dips** | `Region I` (2020) and `Region XII` (2021) show single-year reporting troughs | Flag or smooth single-year reporting drops during pandemic years |
| **Public sector only** | Excludes private hospital doctors, nurses, and dentists | Pair with `hosp_count_pvt` / `hosp_beds_pvt` (`region_health_infra`) to contextualize private-sector share |
| **No population denominator** | Raw headcounts are not adjusted for regional population size | Join with PSA regional population data to compute doctors/nurses per 10,000 population |

---

## 11. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_health_workers.py` (v1) |
| Input file | `data/PSA/Region_Health_Workers/raw/TABLE 9.14 Number of Government Medical Practitioners by Region- 2012 to 2023.csv` |
| Header detection | Skips row 0 banner string; melts wide `2012`..`2023` year columns and pivots `Professionals` |
| Missing-value parsing | Converts `"-"`, `".."`, `"..."` to `NaN`; stores headcounts as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\region_health_workers_2012_2023.* -Algorithm MD5` |

---

## 12. POLICY DECISION SUPPORT APPLICATIONS

### 12.1 Human Resources for Health (HRH) Maldistribution Scorecard

**Decision problem.** Which regions suffer from acute shortages of government physicians relative to nursing/midwifery staff and physical bed capacity?

**Tool output.** Regional staffing matrix combining `doctors_count`, `nurse_to_doctor_ratio`, and `midwife_to_doctor_ratio`, cross-linked with `hosp_beds_gov` (`region_health_infra_2006_2024`) to compute **government beds per government doctor** (`hosp_beds_gov / doctors_count`).

**Primary user.** DOH Health Human Resource Development Bureau (HHRDB), NEDA, Regional Development Councils.

### 12.2 LGU Personal Services & Health Spending vs. Workforce Retention Monitor

**Decision problem.** Do regions where LGUs allocate higher health expenditures (`healthexp` from BLGF SRE) maintain stronger government physician and midwife headcounts?

**Tool output.** Join `region_health_workers_2012_2023.parquet` with regionalized `lgu_finance_1992_2025.parquet` on `(region, fiscal_year)` to evaluate health spending per public practitioner and track post-Mandanas-Garcia (2022–2023) hiring expansion.

**Primary user.** DBM, DOF, DOH Local Health Systems Development teams, LGU Leagues.

### 12.3 Grassroots Maternal & Primary Care Staffing Index

**Decision problem.** Are Barangay Health Stations (`bhs_count`) adequately staffed with government midwives (`midwives_count`) across regions?

**Tool output.** Join with `region_health_infra_2006_2024.parquet` across the `2012–2023` overlap window to calculate **government midwives per Barangay Health Station** (`midwives_count / bhs_count`), flagging regions with understaffed primary care networks.

**Primary user.** DOH Field Implementation and Coordination Team (FICT), provincial health offices.

---

## 13. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional Government Health Workforce Panel Dataset, 2012–2023* [region_health_workers_2012_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 9: Vital, Health, and Nutrition Statistics (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true)

---

## 14. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-01 | Initial release: Consolidated PSA PSY Table 9.14 (Government Medical Practitioners by Region, 2012–2023) into a 216 × 11 regional panel covering Doctors, Dentists, Nurses, and Midwives. |

---

**End of Document.**