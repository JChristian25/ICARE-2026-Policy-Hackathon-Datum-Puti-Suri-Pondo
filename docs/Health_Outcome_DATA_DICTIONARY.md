# NATIONAL VITAL EVENTS & EPIDEMIOLOGICAL OUTCOMES DATASETS (1992–2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Datasets Covered** | `national_vital_events_1992_2023` (32 rows × 11 cols) & `national_causes_morbidity_mortality_2014_2023` (275 rows × 13 cols) |
| **Version** | 1.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 9: Vital, Health, and Nutrition Statistics (via PSA OpenSTAT) |
| **Coverage** | Vital Events: 1992–2023 (32 years); Cause-Specific Morbidity/Mortality & Notifiable Diseases: 2014–2023 |
| **Unit of Observation** | Dataset A: National (`PHL`) × Year; Dataset B: National (`PHL`) × Epidemiological Domain × Cause × Year |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the five PSA source tables span two distinct analytical structures—a 32-year national vital events series (`Table 9.3`) and cause-specific disease/mortality panels (`Tables 9.7, 9.12, 9.13, 9.15`)—they are published as two complementary datasets:

| Dataset | Parquet (Primary) | CSV | Excel | Dimensions |
| --- | --- | --- | --- | --- |
| **A. National Vital Events** | `national_vital_events_1992_2023.parquet` | `national_vital_events_1992_2023.csv` | `national_vital_events_1992_2023.xlsx` | `32 × 11` |
| **B. Causes of Morbidity, Mortality & Notifiable Diseases** | `national_causes_morbidity_mortality_2014_2023.parquet` | `national_causes_morbidity_mortality_2014_2023.csv` | `national_causes_morbidity_mortality_2014_2023.xlsx` | `275 × 13` |

**Source file inventory** (all `.csv`, downloaded from PSA OpenSTAT PX-Web `DB__3S__C9`):

```text
TABLE 9.3 Registered Live Births, Deaths, Deaths Under One Year, Maternal Deaths, and Fetal Deaths- 1992 to 2023.csv
TABLE 9.7 Mortality- Ten Leading Causes, Number (by Sex), and Rates- 2021 to 2023 (Rate per 100,000 population).csv
TABLE 9.12 Ten Leading Causes of Infant Deaths, Number and Rates- 2021 to 2023 (Rate per 1,000 live births).csv
TABLE 9.13 Ten Leading Causes of Morbidity, Number and Rates- 2021 to 2023 (Rate per 100,000 population).csv
TABLE 9.15 Selected Notifiable Diseases Reported Cases by Cause- 2014 to 2021.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` column or cause slug in the consolidated output |
| **`<NA>` / `NaN**` | Missing or unranked value (e.g., causes outside a specific year's top 10 in `Tables 9.7` and `9.13`, or `"..."` cells in `Table 9.15`). **Never** interpret as zero |
| **Scope** | Both datasets are national-level aggregates (`region == "PHL"`). For regional mortality counts (`1992–2023`), use `region_vital_mortality_1992_2023.parquet` |

---

## 3. DATASET A: `national_vital_events_1992_2023` (Table 9.3)

### 3.1 Schema & Variable Definitions

| Canonical code | Raw Source / Formula | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `region` | Derived | String | Code | National entity identifier (`"PHL"`) |
| `region_name` | Derived | String | Label | Entity name (`"Philippines"`) |
| `fiscal_year` | Column header | `Int64` | Year | Civil registration year (`1992`–`2023`) |
| `live_births` | `Live Births` | `Int64` | Count | Total registered live births in the Philippines |
| `deaths_total` | `Total Deaths` | `Int64` | Count | Total registered deaths across all ages |
| `infant_deaths` | `Deaths under 1 year` | `Int64` | Count | Registered deaths of infants under 1 year of age |
| `maternal_deaths` | `Maternal Deaths` | `Int64` | Count | Registered deaths due to pregnancy, childbirth, and the puerperium |
| `fetal_deaths` | `Fetal Deaths` | `Int64` | Count | Registered fetal deaths (stillbirths) |
| `infant_mortality_rate_per_1k` | `(infant_deaths / live_births) * 1000` | `float64` | Per 1,000 live births | Derived national Infant Mortality Rate (IMR) |
| `maternal_mortality_ratio_per_100k` | `(maternal_deaths / live_births) * 100000` | `float64` | Per 100,000 live births | Derived national Maternal Mortality Ratio (MMR) |
| `fetal_death_ratio_per_1k` | `(fetal_deaths / live_births) * 1000` | `float64` | Per 1,000 live births | Derived national Fetal Death Ratio |

### 3.2 Cross-Check Against Regional Panel (`region_vital_mortality_1992_2023`)

National `deaths_total` and `infant_deaths` in `national_vital_events_1992_2023` match the `"PHL"` rows in `region_vital_mortality_1992_2023` across all 32 years (e.g., in `2023`: `deaths_total = 694,821`, `infant_deaths = 21,593`). `Table 9.3` adds the national `live_births` (`1,448,522`), `maternal_deaths` (`1,868`), and `fetal_deaths` (`7,389`) denominators required to compute official IMR (`14.91` per 1,000 live births) and MMR (`128.96` per 100,000 live births).

---

## 4. DATASET B: `national_causes_morbidity_mortality_2014_2023` (Tables 9.7, 9.12, 9.13, 9.15)

### 4.1 Domain Breakdown

| `domain` Value | `source_table` | Coverage | Rows | Rate Denominator (`rate_unit`) | Description |
| --- | --- | --- | --- | --- | --- |
| `leading_mortality` | `Table 9.7` | `2021–2023` | `36` | `per 100,000 population` | Leading causes of death nationwide with Male/Female breakdown (12 distinct causes across 3 years) |
| `leading_infant_mortality` | `Table 9.12` | `2021–2023` | `30` | `per 1,000 live births` | Ten leading causes of infant deaths (10 causes × 3 years) |
| `leading_morbidity` | `Table 9.13` | `2021–2023` | `33` | `per 100,000 population` | Leading causes of outpatient/clinical morbidity (11 distinct causes across 3 years) |
| `notifiable_diseases` | `Table 9.15` | `2014–2021` | `176` | `count only` | Reported cases for 22 DOH-monitored notifiable infectious diseases (22 diseases × 8 years) |

### 4.2 Schema & Variable Definitions

| Canonical code | Data Type | Description | Valid Values / Notes |
| --- | --- | --- | --- |
| `region` | String | National entity identifier | `"PHL"` |
| `region_name` | String | Entity name | `"Philippines"` |
| `domain` | String | Epidemiological classification domain | `"leading_mortality"`, `"leading_infant_mortality"`, `"leading_morbidity"`, `"notifiable_diseases"` |
| `source_table` | String | PSA PSY table identifier | `"Table 9.7"`, `"Table 9.12"`, `"Table 9.13"`, `"Table 9.15"` |
| `fiscal_year` | `Int64` | Calendar reporting year | `2014`–`2023` (varies by `domain`) |
| `source_rank` | `Int64` | Numerical list position printed in the PSA source table (`1`–`12`); `<NA>` for `notifiable_diseases` | `1`–`12` or `<NA>` (note: reflects table row order, not necessarily re-sorted annual rank) |
| `cause_code` | String | Standardized `snake_case` disease/cause slug | e.g., `"ischaemic_heart_diseases"`, `"hypertension"`, `"measles"` |
| `cause_name` | String | Clean disease/cause label with numeric rank prefix stripped | e.g., `"Ischaemic heart diseases"`, `"Hypertension"`, `"Measles"` |
| `cases_or_deaths_total` | `Int64` | Total registered deaths (`Tables 9.7, 9.12`) or reported morbidity/disease cases (`Tables 9.13, 9.15`) | Exact unscaled count |
| `deaths_male` | `Int64` | Male death count (populated only for `domain == "leading_mortality"`) | Exact count or `<NA>` |
| `deaths_female` | `Int64` | Female death count (populated only for `domain == "leading_mortality"`) | Exact count or `<NA>` |
| `rate_value` | `float64` | Official PSA incidence or mortality rate (`<NA>` for `notifiable_diseases`) | See `rate_unit` |
| `rate_unit` | String | Denominator scale for `rate_value` | `"per 100,000 population"`, `"per 1,000 live births"`, `"count only"` |

> **Identity Check (for `domain == "leading_mortality"`):**
> `cases_or_deaths_total = deaths_male + deaths_female` holds across all non-null rows.

---

## 5. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

| Dataset / Domain | Source Table | Coverage | Missing / Structural Notes |
| --- | --- | --- | --- |
| National Vital Events (§3) | Table 9.3 | **1992–2023** | Complete 32-year series; zero `<NA>` cells |
| Leading Mortality Causes (§4) | Table 9.7 | **2021–2023** | `COVID-19 Virus identified` and `COVID-19 Virus not identified` are `<NA>` in `2022–2023` after dropping out of the top 10 |
| Leading Infant Mortality (§4) | Table 9.12 | **2021–2023** | Complete 10 × 3 matrix |
| Leading Morbidity Causes (§4) | Table 9.13 | **2021–2023** | One cause (`row 10` in source) is `<NA>` in `2023` while another enters in `2023` (11 total rows per year) |
| Notifiable Diseases (§4) | Table 9.15 | **2014–2021** | `Red tide` is `<NA>` in `2016` and `2019–2021` (`"..."` in source); series ends in `2021` |

**Key epidemiological breaks to flag in analysis:**

**(a) 2020–2021 Pandemic Birth Drop & Maternal Mortality Surge (`Table 9.3`).** Registered `live_births` fell sharply from `1,673,923` (`2019`) to `1,364,739` (`2021`), while `maternal_deaths` rose from `1,458` (`2019`) to `2,478` (`2021`)—pushing `maternal_mortality_ratio_per_100k` from `87.1` to `181.6` per 100,000 live births (`+108.5%`). Meanwhile, `infant_mortality_rate_per_1k` rose steadily from `11.05` (`2020`) to `14.91` (`2023`).

**(b) COVID-19 Exit from Top 10 Mortality Causes (`Table 9.7`).** In `2021`, `COVID-19 Virus identified` (`79,423` deaths; `72` per 100,000) and `COVID-19 Virus not identified` (`33,349` deaths; `30` per 100,000) ranked #3 and #8 nationally, before dropping out of the top 10 (`<NA>`) in `2022–2023`, while chronic non-communicable diseases (`Ischaemic heart diseases`, `Neoplasms`, `Cerebrovascular diseases`, `Diabetes mellitus`) remained the dominant mortality drivers.

**(c) 2020–2021 Facility Utilization Drop in Notifiable Diseases (`Table 9.15`).** Reported cases for endemic infectious diseases dropped sharply during pandemic mobility restrictions—for example, `Diarrhea (Acute watery and bloody)` fell from `203,799` (`2019`) to `60,041` (`2021`), and `Acute Lower Respiratory Tract Infection and Pneumonia` fell from `312,436` (`2019`) to `150,924` (`2021`). Treat `2020–2021` declines partly as reduced outpatient care-seeking/reporting rather than pure epidemiological decline.

---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

* **`national_vital_events_1992_2023` Primary Key:** `(region, fiscal_year)`
* **`national_causes_morbidity_mortality_2014_2023` Primary Key:** `(region, domain, cause_code, fiscal_year)`

```python
import pandas as pd

vital = pd.read_parquet("output/national_vital_events_1992_2023.parquet")
causes = pd.read_parquet("output/national_causes_morbidity_mortality_2014_2023.parquet")
fin = pd.read_parquet("output/national_health_finance_2016_2023.parquet")

# Example 1: Filter Dataset B to 2023 Leading Causes of Mortality and compute share of total national deaths
mort_2023 = causes[(causes["domain"] == "leading_mortality") & (causes["fiscal_year"] == 2023)].dropna(
    subset=["cases_or_deaths_total"]
)
tot_deaths_2023 = vital.loc[vital["fiscal_year"] == 2023, "deaths_total"].iloc[0]
mort_2023 = mort_2023.assign(pct_of_all_deaths=mort_2023["cases_or_deaths_total"] / tot_deaths_2023 * 100)

# Example 2: Join national vital ratios with national health spending (2016–2023)
macro_outcomes = vital.merge(fin, on=["region", "region_name", "fiscal_year"], how="inner")

```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National-only grain** | Both datasets contain only `region == "PHL"` | Join on `fiscal_year` only; use `region_vital_mortality_1992_2023` for regional analysis |
| **Mixed `rate_unit` in Dataset B** | `Table 9.7` & `9.13` are per 100,000 pop; `Table 9.12` is per 1,000 live births; `Table 9.15` has no rates | Always filter by `domain` before aggregating or comparing `rate_value` |
| **Top-10 censoring (`<NA>`)** | Causes falling out of the top 10 in a given year appear as `<NA>`, not `0` | Do not impute `<NA>` in `leading_mortality` or `leading_morbidity` as zero deaths/cases |
| **`source_rank` vs. annual rank** | `source_rank` reflects the printed row order (anchored to 2021 ranking), not re-sorted 2022/2023 rank | Compute annual rank dynamically via `.rank(ascending=False)` on `cases_or_deaths_total` within `(domain, fiscal_year)` |
| **Spelling preservation** | Source spelling `"Diptheria"` (`Table 9.15`) is preserved in `cause_name` / `cause_code` for 1:1 traceability | Match against `cause_code == "diptheria"` when querying diphtheria |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_health_outcomes.py` (v1) |
| Inspection script | `scripts/inspect_health_outcomes.py` (v1) |
| Input files | `data/PSA/Health_Outcome/raw/TABLE 9.{3,7,12,13,15} *.csv` (5 files) |
| Derived rates | Computes national IMR (`per 1k`), MMR (`per 100k`), and Fetal Death Ratio (`per 1k`) directly from `Table 9.3` live births |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"` to `NaN`; stores discrete counts and ranks as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\national_vital_events_1992_2023.* output\national_causes_morbidity_mortality_2014_2023.* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 Non-Communicable Disease (NCD) & Sex-Disaggregated Mortality Burden Monitor

**Decision problem.** Which chronic conditions drive preventable adult mortality in the Philippines, and how do male vs. female mortality burdens diverge across leading causes?

**Tool output.** Sex-disaggregated mortality comparison (`deaths_male` vs. `deaths_female` from `leading_mortality`) tracking ischaemic heart disease, cerebrovascular disease, neoplasms, and diabetes alongside national out-of-pocket health spending (`t922_oop_pct_the`).

**Primary user.** DOH Disease Prevention and Control Bureau (DPCB), PhilHealth Benefits Development teams.

### 9.2 Maternal & Neonatal Survival Recovery Scorecard

**Decision problem.** Has the Philippines reversed the 2020–2021 pandemic spike in `maternal_mortality_ratio_per_100k` (`181.6` per 100,000 live births), and which perinatal conditions (`Table 9.12`) account for the rising `infant_mortality_rate_per_1k` (`14.91` in `2023`)?

**Tool output.** Integrated maternal-neonatal dashboard pairing `national_vital_events_1992_2023` (`MMR`, `IMR`, `fetal_death_ratio_per_1k`) with `leading_infant_mortality` causes (`bacterial_sepsis_of_newborn`, `respiratory_distress_of_newborn`, `congenital_malformations_of_the_heart`).

**Primary user.** DOH Family Health Office, Safe Motherhood Program, NEDA Social Development Staff.

### 9.3 Primary Care Morbidity & Infectious Disease Surveillance Benchmark

**Decision problem.** How are primary care clinics (`BHS` / `RHU`) loaded by acute respiratory infections, hypertension, animal bites, and vaccine-preventable notifiable diseases (`measles`, `whooping_cough`, `diptheria`)?

**Tool output.** Longitudinal surveillance tracker combining `leading_morbidity` (`2021–2023`) and `notifiable_diseases` (`2014–2021`) to guide LGU procurement of essential medicines, rabies post-exposure prophylaxis, and routine immunization campaigns.

**Primary user.** DOH Epidemiology Bureau, Provincial/City Health Offices, LGU Local Health Boards.

---

## 10. CITATION

When using these datasets, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *National Vital Events (1992–2023) and Epidemiological Outcomes (2014–2023) Datasets* [national_vital_events_1992_2023.parquet; national_causes_morbidity_mortality_2014_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 9: Vital, Health, and Nutrition Statistics (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true)

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-01 | Initial release: Consolidated PSA PSY Table 9.3 (`national_vital_events_1992_2023`, 32 × 11) and Tables 9.7, 9.12, 9.13, and 9.15 (`national_causes_morbidity_mortality_2014_2023`, 275 × 13). |

---

**End of Document.**