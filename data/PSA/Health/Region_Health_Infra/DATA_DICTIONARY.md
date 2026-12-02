# REGIONAL HEALTH INFRASTRUCTURE & FACILITY CAPACITY PANEL (2006–2024)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `region_health_infra_2006_2024` |
| **Version** | 1.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 9: Vital, Health, and Nutrition Statistics (via PSA OpenSTAT) |
| **Coverage** | Calendar/Fiscal Years 2006–2024 (unbalanced by indicator; full overlap 2020–2023) |
| **Unit of Observation** | Administrative Region (plus National Aggregate `PHL`) × Year |
| **Dimensions** | 342 rows × 14 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
| --- | --- | --- |
| Parquet | `region_health_infra_2006_2024.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `region_health_infra_2006_2024.csv` | Inspection, Excel fallback |
| Excel | `region_health_infra_2006_2024.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer dtypes (`Int64`) and floating-point ratios cleanly.

**Source file inventory** (all `.csv`, downloaded from PSA OpenSTAT PX-Web `DB__3S__C9`):

```text
TABLE 9.17 Number of Authorized Bed Capacity by Type and by Region- 2020 to 2024.csv
TABLE 9.18 Number of Regulated Hospitals by Type and by Region- 2020 to 2024.csv
TABLE 9.19 Number of Barangay Health Stations by Region- 2006 to 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Short, stable variable name in the consolidated output (e.g., `hosp_beds_gov`) |
| **Raw column** | Original header in the PSA OpenSTAT CSV export (e.g., `Government 2020`) |
| **`<NA>` / `NaN**` | Missing or structurally unavailable value (e.g., `-` in Table 9.19, or years outside a sub-table's coverage window). **Never** interpret as zero |
| **Counts** | All facility and bed counts are exact discrete integer counts (`Int64`), not scaled in thousands or millions |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Data Type | Description | Valid Range |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar/reporting year of the PSA publication | 2006–2024 |
| `is_national_total` | `Int64` | Flag identifying national summary rows (`1` = Philippines total, `0` = Administrative region) | `0`, `1` |

> **Important Filtering Rule:** Always filter `df[df["is_national_total"] == 0]` before computing regional sums, averages, or rankings. Leaving `is_national_total == 1` (`region == "PHL"`) in aggregations will double-count national totals.

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

PSA OpenSTAT tables use inconsistent region labels across files (e.g., `"NCR - National Capital Region"` in Tables 9.17–9.18 vs. `"..NCR"` in Table 9.19; `"MIMAROPA Region"` vs. `"..MIMA- ROPA"`). The consolidation pipeline normalizes all variants into canonical codes aligned with the BLGF datasets.

| Canonical code | Data Type | Description | Example |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (plus `"PHL"` for national aggregate) | `"NCR"`, `"CAR"`, `"Region I"`, `"Region IV-A"`, `"BARMM"`, `"PHL"` |
| `region_name` | String | Full official regional name | `"National Capital Region"`, `"CALABARZON"`, `"Philippines"` |

**Included Entities (18 total):** `NCR`, `CAR`, `Region I`, `Region II`, `Region III`, `Region IV-A`, `Region IV-B`, `Region V`, `Region VI`, `Region VII`, `Region VIII`, `Region IX`, `Region X`, `Region XI`, `Region XII`, `Region XIII`, `BARMM`, and `PHL` (national aggregate).

---

## 5. CANONICAL HEALTH INFRASTRUCTURE VARIABLES

This panel consolidates three tiers of physical health service capacity: primary community care (Barangay Health Stations), secondary/tertiary institutional facilities (Regulated Hospitals), and inpatient volume capacity (Authorized Hospital Beds).

### 5.1 Primary Care Facilities (Table 9.19)

| Canonical code | Raw Source | Data Type | Definition | Coverage |
| --- | --- | --- | --- | --- |
| `bhs_count` | Table 9.19 (`2006`..`2023`) | `Int64` | Number of Barangay Health Stations (BHS) providing primary community-level health services | 2006–2023 |

### 5.2 Regulated Hospitals (Table 9.18)

| Canonical code | Raw Source | Data Type | Definition | Coverage |
| --- | --- | --- | --- | --- |
| `hosp_count_gov` | Table 9.18 (`Government YYYY`) | `Int64` | Number of DOH-regulated government hospitals | 2020–2024 |
| `hosp_count_pvt` | Table 9.18 (`Private YYYY`) | `Int64` | Number of DOH-regulated private hospitals | 2020–2024 |
| `hosp_count_total` | Table 9.18 (`Total YYYY`) | `Int64` | Total number of DOH-regulated hospitals (`hosp_count_gov + hosp_count_pvt`) | 2020–2024 |

### 5.3 Authorized Bed Capacity (Table 9.17)

| Canonical code | Raw Source | Data Type | Definition | Coverage |
| --- | --- | --- | --- | --- |
| `hosp_beds_gov` | Table 9.17 (`Government YYYY`) | `Int64` | Authorized inpatient bed capacity in government hospitals | 2020–2024 |
| `hosp_beds_pvt` | Table 9.17 (`Private YYYY`) | `Int64` | Authorized inpatient bed capacity in private hospitals | 2020–2024 |
| `hosp_beds_total` | Table 9.17 (`Total YYYY`) | `Int64` | Total authorized inpatient hospital bed capacity (`hosp_beds_gov + hosp_beds_pvt`) | 2020–2024 |

### 5.4 Identity Checks (Hold Row-Wise for 2020–2024)

```text
hosp_count_total = hosp_count_gov + hosp_count_pvt
hosp_beds_total  = hosp_beds_gov  + hosp_beds_pvt

```

---

## 6. UNITS AND SCALING

All count variables (`bhs_count`, `hosp_count_*`, `hosp_beds_*`) are reported as **exact unscaled counts** (1 unit = 1 health station, 1 hospital, or 1 authorized bed).

* **Verification example (National Aggregate `PHL`, 2024):** `hosp_count_total = 1,312` hospitals (`456` government + `856` private) and `hosp_beds_total = 114,623` beds (`56,772` government + `57,851` private).
* Derived share metrics (`gov_bed_share`, `gov_hosp_share`) are stored as proportions in `[0.0, 1.0]` rather than percentages `[0, 100]`.

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

Because the three PSA source tables cover different reporting windows, the consolidated panel is balanced across `18 entities × 19 years = 342 rows`, with structural `NaN`s outside each sub-table's publication range:

| Variable Family | Source Table | Coverage | Missing / Notes |
| --- | --- | --- | --- |
| `bhs_count` | Table 9.19 | **2006–2023** | `NaN` in 2024; 6 region-year cells reported as `"-"` in 2009 and 2013 |
| `hosp_count_*` | Table 9.18 | **2020–2024** | `NaN` for 2006–2019 |
| `hosp_beds_*` | Table 9.17 | **2020–2024** | `NaN` for 2006–2019 |
| Derived ratios (§9) | Computed | **2020–2024** | `NaN` for 2006–2019 |

**Three analytic discontinuities to flag in time-series work:**

**(a) NCR Barangay Health Station Reclassification (2019).** In Table 9.19, `NCR` reports `449–587` BHS from 2009–2018, then drops sharply to `32` in 2019 (`25–35` during 2020–2023). This reflects a DOH/PSA classification change distinguishing urban health centers from barangay health stations rather than physical facility closures. Do not interpret the 2018–2019 NCR drop as a loss of primary clinics.

**(b) Region I BHS Spike (2014).** In Table 9.19, `Region I` spikes from `1,217` (2013) to `3,267` (2014) before returning to `1,160` (2015). Treat the 2014 `Region I` BHS observation (and the corresponding `PHL` national total of `21,048`) as a reporting anomaly.

**(c) Missing BHS Submissions in 2009 and 2013.** Table 9.19 records `"-"` (parsed as `<NA>`) for `Region II`, `Region IV-B`, `Region XI`, `Region XII`, and `Region XIII` in `2009`, and for `Region XIII` in `2013`. The `PHL` row in 2009 (`9,813`) reflects only reporting regions and understates the true national total.

---

## 8. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, fiscal_year)`

Unlike the BLGF datasets (which are at the LGU level and keyed by `lgu_key`), this dataset is observed at the **Regional** level. To link it with Dataset 1 (`SRE`, `ARI`, `LDRRMF`, `SEF`, `ENRD`):

1. **Normalize BLGF `region` strings** to match the canonical codes in §4 (`NCR`, `CAR`, `Region I` ... `Region XIII`, `BARMM`).
2. **Aggregate BLGF LGU rows** up to `(region, fiscal_year)` before joining, or broadcast regional infrastructure metrics onto LGU panels as regional context controls:

```python
import pandas as pd

infra = pd.read_parquet("output/region_health_infra_2006_2024.parquet")
infra_reg = infra[infra["is_national_total"] == 0].copy()

# Example: Aggregate SRE health expenditures to Region x Year and join
# sre_reg = sre.groupby(["region_norm", "fiscal_year"], as_index=False)["healthexp"].sum()
# merged = sre_reg.merge(
#     infra_reg,
#     left_on=["region_norm", "fiscal_year"],
#     right_on=["region", "fiscal_year"],
#     how="inner",
# )

```

---

## 9. DERIVED VARIABLES (Included in Output)

The consolidation script pre-computes three structural capacity indicators for 2020–2024:

| Canonical code | Formula | Data Type | Interpretation |
| --- | --- | --- | --- |
| `beds_per_hospital` | `hosp_beds_total / hosp_count_total` | `float64` | Average bed scale per hospital (e.g., `~194.9` in NCR vs. `~53.9` in BARMM in 2024) |
| `gov_bed_share` | `hosp_beds_gov / hosp_beds_total` | `float64` | Share of total inpatient beds operated by government hospitals (`0.0`–`1.0`) |
| `gov_hosp_share` | `hosp_count_gov / hosp_count_total` | `float64` | Share of regulated hospitals operated by the government (`0.0`–`1.0`) |

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National total row** | `region == "PHL"` (`is_national_total == 1`) is included in the file | Always filter `is_national_total == 0` before regional sums or averages |
| **Unbalanced windows** | BHS covers 2006–2023; Hospitals/Beds cover 2020–2024 | Restrict cross-tier comparisons (BHS vs. Hospitals) to the `2020–2023` overlap |
| **2019 NCR BHS break** | NCR BHS drops from `474` (2018) to `32` (2019) due to facility reclassification | Flag or exclude pre-2019 NCR BHS values in longitudinal regressions |
| **2014 Region I BHS spike** | `3,267` reported in 2014 vs. `~1,200` in adjacent years | Winsorize or flag `Region I` 2014 when analyzing BHS growth |
| **2009 & 2013 BHS gaps** | `"-"` entries in 5 regions (2009) and Caraga (2013) | Avoid using `PHL` 2009 total (`9,813`) as a national baseline |
| **No population denominator** | Raw counts are not normalized per 10,000 population | Join with PSA regional population series to compute beds-per-10k ratios |

---

## 11. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_health_infra.py` (v1) |
| Inspection script | `scripts/inspect_health_infra.py` (v1) |
| Input files | `data/PSA/Health_Infra/raw/TABLE 9.{17,18,19} *.csv` (3 files) |
| Header detection | Skips row 0 banner string; parses wide `Sector YYYY` (9.17–9.18) and `YYYY` (9.19) columns |
| Missing-value parsing | Converts `"-"`, `".."`, `"..."` to `NaN`; stores count columns as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\region_health_infra_2006_2024.* -Algorithm MD5` |

---

## 12. POLICY DECISION SUPPORT APPLICATIONS

### 12.1 Regional Hospital Bed Adequacy & Public-Private Mix Tracker

**Decision problem.** Which regions suffer from severe inpatient bed deficits, and where are residents overly reliant on private hospitals due to scarce public hospital beds?

**Tool output.** Regional scorecard ranking `hosp_beds_total`, `beds_per_hospital`, and `gov_bed_share` (2020–2024), flagging regions where `gov_bed_share < 0.35` (such as Region XII at `29.1%` in 2024).

**Primary user.** DOH Health Facility Development Bureau (HFDB), NEDA Regional Development Councils, PhilHealth.

### 12.2 LGU Health Spending vs. Physical Facility Capacity Monitor

**Decision problem.** Does higher LGU health expenditure (`healthexp` from BLGF SRE) translate into expanded primary care stations (`bhs_count`) or government hospital beds (`hosp_beds_gov`)?

**Tool output.** Join `region_health_infra_2006_2024.parquet` with regionalized `lgu_finance_1992_2025.parquet` on `(region, fiscal_year)` to compare cumulative LGU health spending against net additions in BHS and public hospital beds.

**Primary user.** DBM, DOF, DOH Local Health Systems Development teams.

### 12.3 Primary-to-Tertiary Referral Bottleneck Index

**Decision problem.** Which regions have extensive grassroots Barangay Health Station networks (`bhs_count`) but lack downstream regulated hospitals (`hosp_count_total`) and inpatient beds to absorb referrals?

**Tool output.** Ratio of `bhs_count / hosp_count_total` and `bhs_count / hosp_beds_total` across the 2020–2023 overlap window to prioritize DOH Health Facilities Enhancement Program (HFEP) capital grants.

**Primary user.** DOH HFEP, Congressional health appropriations committees.

---

## 13. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional Health Infrastructure and Facility Capacity Panel Dataset, 2006–2024* [region_health_infra_2006_2024.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 9: Vital, Health, and Nutrition Statistics (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true)

---

## 14. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-01 | Initial release: Consolidated PSA PSY Tables 9.17 (Authorized Bed Capacity, 2020–2024), 9.18 (Regulated Hospitals, 2020–2024), and 9.19 (Barangay Health Stations, 2006–2023) into a unified 342 × 14 regional panel. |

---

**End of Document.**