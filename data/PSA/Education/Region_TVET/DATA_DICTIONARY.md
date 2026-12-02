# REGIONAL TVET & MANPOWER DEVELOPMENT PANEL (2016–2024)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `region_tvet_2016_2024` |
| **Version** | 1.0 |
| **Date of Publication** | 02 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 10: Education and Manpower Development (via PSA OpenSTAT, sourced from the Technical Education and Skills Development Authority — TESDA) |
| **Coverage** | Calendar Years `2016` to `2024` (`9` annual periods) |
| **Unit of Observation** | Administrative Region (plus National Aggregate `PHL` and TESDA Central/Special Assessment Channels) × Calendar Year |
| **Dimensions** | 168 rows × 12 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
| --- | --- | --- |
| Parquet | `region_tvet_2016_2024.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `region_tvet_2016_2024.csv` | Inspection, Excel fallback |
| Excel | `region_tvet_2016_2024.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`) and floating-point (`float64`) dtypes cleanly.

**Source file inventory** (4 `.csv` files downloaded from PSA OpenSTAT PX-Web `DB__3S__C10`):

```text
TABLE 10.22 Enrollment of TVET Programs by Region- 2016 to 2024.csv
TABLE 10.23 Graduates of TVET Programs by Region- 2016 to 2024.csv
TABLE 10.24 Number TVET Assessed and Certified by Region- 2020 to 2024.csv
TABLE 10.26 Number of TVET Trainers Trained by Region- 2019 to 2024.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated output (e.g., `tvet_enrollment`, `tvet_percent_certified`) |
| **`<NA>` / `NaN**` | Missing or structurally unavailable value (due to staggered table start years—e.g., `Table 10.26` begins in `2019` and `Table 10.24` begins in `2020`—or inactive assessment channels in specific years). **Never** interpret as zero |
| **Derived variables** | `tvet_grad_to_enroll_pct` is computed during consolidation as `(tvet_graduates / tvet_enrollment) * 100.0` |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar reporting year (`2016`–`2024`) | `2016`–`2024` |
| `is_national_total` | `Int64` | Flag identifying national summary rows (`1` = Philippines total, `0` = Regional or special-channel entity) | `0`, `1` |
| `is_special_channel` | `Int64` | Flag identifying non-regional TESDA Central Office / special assessment channels from `Table 10.24` (`1` = Special channel, `0` = Standard administrative region or `PHL`) | `0`, `1` |

> **Important Filtering Rule:** Always filter `df[(df["is_national_total"] == 0) & (df["is_special_channel"] == 0)]` before computing regional totals, averages, or rankings across the 17 administrative regions. Leaving `is_national_total == 1` (`PHL`) in aggregations will double-count national totals, while `is_special_channel == 1` contains non-regional TESDA Central Office assessment rows.

---

## 4. GEOGRAPHIC & CHANNEL IDENTIFIER VARIABLES

PSA OpenSTAT uses `"Total"` for the national row in `Tables 10.22–10.23` vs. `"Philippines"` in `Tables 10.24` and `10.26`, prefixes regional names with `".."` in `Tables 10.24` and `10.26`, and includes four non-regional assessment rows in `Table 10.24` (`Central Office`, `CO (Onsite/OAP *)`, `CO (RLA *)`, and `Portfolio Assessmemt`). Empty all-`NaN` rows (`CO (Onsite/OAP *)` across `2020–2024`, and inactive years for `CO (RLA *)` and `Portfolio Assessmemt`) are dropped so only populated observations remain.

| Canonical code | Data Type | Description | Example |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (plus `"PHL"` for national aggregate and `"TESDA-*"` codes for non-regional assessment channels) | `"NCR"`, `"CAR"`, `"Region I"`, `"Region IV-B"`, `"BARMM"`, `"PHL"`, `"TESDA-CO"` |
| `region_name` | String | Full official regional or assessment channel name | `"National Capital Region"`, `"MIMAROPA"`, `"Philippines"`, `"TESDA Central Office"` |

**Included Entities (21 total):**

* **National Aggregate (1):** `PHL` (`is_national_total == 1`, `is_special_channel == 0`)
* **Administrative Regions (17):** `NCR`, `CAR`, `Region I`, `Region II`, `Region III`, `Region IV-A`, `Region IV-B`, `Region V`, `Region VI`, `Region VII`, `Region VIII`, `Region IX`, `Region X`, `Region XI`, `Region XII`, `Region XIII`, `BARMM` (`is_national_total == 0`, `is_special_channel == 0`)
* **Non-Regional TESDA Assessment Channels (3 populated):** `TESDA-CO` (`2021–2024`), `TESDA-CO-RLA` (`2020` only), `TESDA-PORTFOLIO` (`2020` only) (`is_national_total == 0`, `is_special_channel == 1`)

---

## 5. CANONICAL TVET & MANPOWER VARIABLES

| Canonical code | Source Table | Data Type | Units | Description & Coverage |
| --- | --- | --- | --- | --- |
| `tvet_enrollment` | Table 10.22 | `Int64` | Enrollees | Total number of enrollees in Technical and Vocational Education and Training (TVET) programs (`2016`–`2024`) |
| `tvet_graduates` | Table 10.23 | `Int64` | Graduates | Total number of graduates from TVET programs (`2016`–`2024`) |
| `tvet_grad_to_enroll_pct` | Derived (`10.23 / 10.22`) | `float64` | Percent (`%`) | Ratio of same-year TVET graduates to TVET enrollees (`(tvet_graduates / tvet_enrollment) * 100`, `2016`–`2024`) |
| `tvet_assessed` | Table 10.24 | `Int64` | Examinees | Number of TVET graduates/workers who underwent national competency assessment (`2020`–`2024`) |
| `tvet_certified` | Table 10.24 | `Int64` | Persons | Number of assessed candidates who passed and were awarded National Certificates (NC) or Certificates of Competency (COC) (`2020`–`2024`) |
| `tvet_percent_certified` | Table 10.24 | `float64` | Percent (`%`) | Official TESDA certification pass rate (`(tvet_certified / tvet_assessed) * 100`, rounded to 1 decimal place, `2020`–`2024`) |
| `tvet_trainers_trained` | Table 10.26 | `Int64` | Trainers | Number of TVET trainers trained under TESDA Trainers Methodology / capability-building programs (`2019`–`2024`) |

---

## 6. UNITS, ACCOUNTING IDENTITIES & SCALING

* **Count Variables (`tvet_enrollment`, `tvet_graduates`, `tvet_assessed`, `tvet_certified`, `tvet_trainers_trained`):** Exact unscaled integer headcounts stored as nullable `Int64`.
* **Rate Variables (`tvet_grad_to_enroll_pct`, `tvet_percent_certified`):** Expressed in **Percent (`0–100` scale)** (`93.8` = `93.8%`).
* **Additive Regional Identities (Hold Across All Years):**
* `PHL tvet_enrollment` = $\sum_{r \in \text{17 regions}} \text{tvet\_enrollment}_r$
* `PHL tvet_graduates` = $\sum_{r \in \text{17 regions}} \text{tvet\_graduates}_r$
* `PHL tvet_assessed` = $\sum_{r \in \text{17 regions}} \text{tvet\_assessed}_r + \sum_{c \in \text{special channels}} \text{tvet\_assessed}_c$
* `PHL tvet_trainers_trained` = $\sum_{r \in \text{17 regions}} \text{tvet\_trainers\_trained}_r$


* **2024 National Verification Values (`PHL`, `fiscal_year == 2024`):** `tvet_enrollment = 1,613,772`, `tvet_graduates = 1,450,008` (`tvet_grad_to_enroll_pct = 89.85%`), `tvet_assessed = 1,302,379`, `tvet_certified = 1,221,030` (`tvet_percent_certified = 93.8%`), `tvet_trainers_trained = 12,575`.

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

The dataset contains `168 rows` (`18 core entities × 9 years = 162 rows` plus `6` populated non-regional assessment channel rows in `2020–2024`):

| Variable Family | Source Table | Coverage (`fiscal_year`) | Rows Populated | Structural Notes |
| --- | --- | --- | --- | --- |
| `tvet_enrollment`, `tvet_graduates`, `tvet_grad_to_enroll_pct` | Tables 10.22, 10.23 | **2016–2024** | `162` (`18 × 9`) | Complete 9-year series across `PHL` and all 17 regions |
| `tvet_trainers_trained` | Table 10.26 | **2019–2024** | `108` (`18 × 6`) | `<NA>` for `2016–2018` |
| `tvet_assessed`, `tvet_certified`, `tvet_percent_certified` | Table 10.24 | **2020–2024** | `96` (`18 × 5` + `6` special rows) | `<NA>` for `2016–2019`; includes `TESDA-CO`, `TESDA-CO-RLA`, and `TESDA-PORTFOLIO` rows |

**Two empirical patterns & structural breaks to flag:**

**(a) `2020` COVID-19 TVET Delivery Contraction & Incomplete Post-Pandemic Volume Recovery.** National TVET enrollment fell by `-67.8%` in `2020` (from `2,488,922` in `2019` to `802,218` in `2020`) due to restrictions on hands-on workshop training. By `2024`, enrollment recovered to `1,613,772`—still `35.2%` below the `2019` pre-pandemic peak—even as national competency assessments surged from `493,018` (`2020`) to `1,302,379` (`2024`).

**(b) Same-Year Graduation Ratios Exceeding 100% (`tvet_grad_to_enroll_pct`).** Because short-cycle TVET courses span calendar year-ends, cohorts enrolled late in year $t-1$ frequently graduate in year $t$. Consequently, `tvet_grad_to_enroll_pct` occasionally exceeds `100.0%` in specific region-years (e.g., `Region III` in `2016` at `100.29%` and `BARMM` in `2020` at `102.61%`) and should be interpreted as an annual throughput ratio rather than a closed-cohort completion rate.

---

## 8. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, fiscal_year)` (when filtered to `is_special_channel == 0`)

```python
import pandas as pd

tvet = pd.read_parquet("output/region_tvet_2016_2024.parquet")

# Filter to the 17 standard administrative regions
tvet_17 = tvet[(tvet["is_national_total"] == 0) & (tvet["is_special_channel"] == 0)].copy()

# Compute Trainer-to-Enrollee Capacity Ratio (Enrollees per Trained TVET Trainer, 2019-2024)
tvet_17["enrollees_per_trained_trainer"] = (
    tvet_17["tvet_enrollment"] / tvet_17["tvet_trainers_trained"]
)

# Example: Join with Basic Education Panel (e.g., Senior High School NER) on (region, fiscal_year)
# ed = pd.read_parquet("output/region_basic_ed_2004_2023.parquet")
# merged = tvet_17.merge(ed[ed["is_national_total"] == 0], on=["region", "region_name", "is_national_total", "fiscal_year"], how="inner")

```

---

## 9. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National total & special channels** | `PHL` (`is_national_total == 1`) and 3 `TESDA-*` assessment channels (`is_special_channel == 1`) are included | Filter `(is_national_total == 0) & (is_special_channel == 0)` for 17-region analysis |
| **Staggered start years** | Enrollment/Graduates start in `2016`, Trainers in `2019`, and Assessment/Certification in `2020` | Filter `fiscal_year >= 2020` when jointly analyzing all four TVET pipeline stages |
| **Cross-year cohort overlap** | `tvet_graduates` in year $t$ includes enrollees from year $t-1$ | Expect `tvet_grad_to_enroll_pct > 100%` during enrollment contraction years (such as `2020`) |
| **Source typo in `Table 10.24**` | Raw OpenSTAT label `"Portfolio Assessmemt"` is standardized to `"Portfolio Assessment"` (`TESDA-PORTFOLIO`) | Handled automatically in consolidation |

---

## 10. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_region_tvet.py` (v1) |
| Inspection script | `scripts/inspect_region_tvet.py` (v1) |
| Input files | `data/PSA/Education/Region_TVET/raw/TABLE 10.{22,23,24,26} *.csv` (4 files) |
| Entity standardization | Maps `"Total"` and `"Philippines"` $\rightarrow$ `"PHL"`; flags non-regional `Table 10.24` channels via `is_special_channel = 1` |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"`, `"*"` to `NaN` / `<NA>`; stores counts as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\region_tvet_2016_2024.* -Algorithm MD5` |

---

## 11. POLICY DECISION SUPPORT APPLICATIONS

### 11.1 Out-of-School Youth & Senior High-to-TVET Absorption Tracker

**Decision problem.** In regions with low Senior High School Net Enrolment (`ner_shs_total` in `region_basic_ed_2004_2023`, especially `BARMM` at `17.41%` and `Region IX` / `Region XII`), is TESDA's regional TVET system (`tvet_enrollment`) absorbing out-of-school youth, or are low-SHS regions also underserved in TVET seats?

**Tool output.** Regional youth human-capital absorption map joining `region_tvet_2016_2024` with `region_basic_ed_2004_2023` on `(region, fiscal_year)` to guide TESDA scholarship voucher (TWSP/STEP/PESFA) reallocation.

**Primary user.** TESDA Planning Office, DepEd, NEDA Social Development Staff.

### 11.2 TVET Assessment Bottleneck & Certification Quality Monitor

**Decision problem.** What share of regional TVET graduates (`tvet_graduates`) actually sit for national competency assessment (`tvet_assessed`), and where do certification pass rates (`tvet_percent_certified`) lag national benchmarks (`93.8%` in `2024`)?

**Tool output.** Regional assessment-to-graduation coverage and certification pass-rate scorecard identifying regions needing accredited assessment centers and assessor expansion.

**Primary user.** TESDA Certification Office, Regional Operations Management Office (ROMO).

### 11.3 TVET Trainer Capacity & Post-Pandemic Training Recovery Index

**Decision problem.** Has TVET trainer upskilling (`tvet_trainers_trained`) scaled proportionally with the post-2020 rebound in TVET enrollment (`tvet_enrollment`) and assessment demand across regions?

**Tool output.** Regional trainer-to-enrollee workload tracker (`2019–2024`) flagging regions experiencing instructional bottlenecks as enrollment rebounds.

**Primary user.** TESDA National Institute for Technical Education and Skills Development (NITESD), DBM.

---

## 12. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional TVET and Manpower Development Panel Dataset, 2016–2024* [region_tvet_2016_2024.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 10: Education and Manpower Development (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true)

---

## 13. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-02 | Initial release: Consolidated PSA PSY Tables 10.22, 10.23, 10.24, and 10.26 into a `168 × 12` regional TVET panel (`2016–2024`). |

---

**End of Document.**