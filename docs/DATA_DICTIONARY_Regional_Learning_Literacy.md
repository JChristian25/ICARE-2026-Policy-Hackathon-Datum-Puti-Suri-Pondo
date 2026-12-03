# REGIONAL LEARNING OUTCOMES & LITERACY PANEL (2013–2024)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `region_learning_literacy_2013_2024` |
| **Version** | 1.0 |
| **Date of Publication** | 02 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 10: Education and Manpower Development (via PSA OpenSTAT, sourced from DepEd BEA and PSA FLEMMS) |
| **Coverage** | Survey & Assessment Waves across `2013–2024` (`fiscal_year` values: `2013, 2016, 2017, 2018, 2019, 2021, 2022, 2024`) |
| **Unit of Observation** | Administrative Region (plus National Aggregate `PHL`) × Assessment/Survey Year |
| **Dimensions** | 144 rows × 29 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
| --- | --- | --- |
| Parquet | `region_learning_literacy_2013_2024.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `region_learning_literacy_2013_2024.csv` | Inspection, Excel fallback |
| Excel | `region_learning_literacy_2013_2024.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`) and floating-point (`float64`) dtypes cleanly.

**Source file inventory** (6 `.csv` files downloaded from PSA OpenSTAT PX-Web `DB__3S__C10`):

```text
TABLE 10.8 National Achievement Test of Grade Six Pupils by Region- SY 2016-2017 to SY 2021-2022.csv
TABLE 10.9a National Achievement Test of Grade Ten Students by Region- SY 2017-2018 to SY 2022-2023.csv
TABLE 10.9b National Achievement Test of Grade 12 Students by Region- SY 2017-2018 to SY 2022-2023.csv
TABLE 10.13 Basic Literacy Rate of the Population 10 Years Old and Over by Region- 2013, 2019 and 2024 (In Percent).csv
TABLE 10.14 Functional Literacy Rate of the Population 10 to 64 Years Old by Region- 2013, 2019, and 2024 (In Percent).csv
TABLE 10.16 Functional Literacy Rate of Population 10 - 64 Years Old by Highest Educational Attainment, Region- 2019 (In Percent).csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated output (e.g., `nat_g6_math`, `func_lit_pct_total`) |
| **Grade & Subject suffixes** | `nat_g6_*` = Grade 6 NAT; `nat_g10_*` = Grade 10 NAT; `nat_g12_*` = Grade 12 NAT; `_overall` = Overall (5 Learning Areas); `_math` = Mathematics; `_english` = English; `_science` = Science |
| **Gender suffixes** | `_total` = Both Sexes; `_male` = Male; `_female` = Female |
| **`NaN` / `<NA>**` | Structurally unadministered or unavailable wave (e.g., NAT grades not tested in a given school year, `"..."` for `NCR` in `SY 2019-2020` Grade 10 NAT, or FLEMMS literacy years where NAT was not administered). **Never** interpret as zero |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar year anchor: opening year `YYYY` of `SY YYYY-YYYY` for National Achievement Test waves (`2016, 2017, 2018, 2019, 2021, 2022`), or survey reference year for FLEMMS literacy waves (`2013, 2019, 2024`) | `2013, 2016, 2017, 2018, 2019, 2021, 2022, 2024` |
| `school_year` | String | Official DepEd academic school year label for NAT rows (`"2016-2017"` – `"2022-2023"`); `<NA>` for FLEMMS household survey-only rows (`2013`, `2024`) | `"2016-2017"`, `"2017-2018"`, `"2018-2019"`, `"2019-2020"`, `"2021-2022"`, `"2022-2023"`, `<NA>` |
| `is_national_total` | `Int64` | Flag identifying national summary rows (`1` = Philippines total, `0` = Administrative region) | `0`, `1` |

> **Important Filtering Rule:** Always filter `df[df["is_national_total"] == 0]` before computing regional averages, distributions, or rankings. Leaving `is_national_total == 1` (`region == "PHL"`) in aggregations will mix the national benchmark with regional units.

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

PSA OpenSTAT prefixes regional rows with two leading dots (`"..NCR"`, `"..I - Ilocos Region"`), varies spacing (`"..IV-A  CALABARZON"`), and formats Negros Island Region as `"..Negros Island Region (NIR)"` in `Tables 10.13–10.14` vs. `"NIR"` in `Tables 10.8–10.9a`. Trailing all-missing `"Unknown"` rows in `Tables 10.8` and `10.9a` are removed, and empty `NIR` rows in NAT tables are dropped so `NIR` appears only in its active `2024` FLEMMS literacy wave.

| Canonical code | Data Type | Description | Example |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (plus `"PHL"` for national aggregate and `"NIR"` for Negros Island Region) | `"NCR"`, `"CAR"`, `"Region I"`, `"Region IV-B"`, `"BARMM"`, `"NIR"`, `"PHL"` |
| `region_name` | String | Full official regional name | `"National Capital Region"`, `"MIMAROPA"`, `"Negros Island Region"`, `"Philippines"` |

**Included Entities (19 total):** `NCR`, `CAR`, `Region I`, `Region II`, `Region III`, `Region IV-A`, `Region IV-B`, `Region V`, `Region VI`, `Region VII`, `Region VIII`, `Region IX`, `Region X`, `Region XI`, `Region XII`, `Region XIII`, `BARMM`, `NIR` (populated in `2024` FLEMMS literacy columns only), and `PHL` (national aggregate).

---

## 5. CANONICAL LEARNING & LITERACY VARIABLES

### 5.1 National Achievement Test (NAT) Mean Percentage Scores — Tables 10.8, 10.9a, 10.9b (12 columns)

**Definition:** Regional Mean Percentage Score (MPS, `0–100` scale) achieved by examinees in the Department of Education's standardized National Achievement Test across the overall battery (5 learning areas) and core STEM/literacy subjects.

| Variable Family | Source Table | Data Type | Grade Level & Tested School Years | Columns |
| --- | --- | --- | --- | --- |
| `nat_g6_{overall,math,english,science}` | Table 10.8 | `float64` | **Grade 6** (`SY 2016-2017`, `SY 2017-2018`, `SY 2021-2022`) | `nat_g6_overall`, `nat_g6_math`, `nat_g6_english`, `nat_g6_science` |
| `nat_g10_{overall,math,english,science}` | Table 10.9a | `float64` | **Grade 10** (`SY 2017-2018`, `SY 2019-2020`, `SY 2022-2023`) | `nat_g10_overall`, `nat_g10_math`, `nat_g10_english`, `nat_g10_science` |
| `nat_g12_{overall,math,english,science}` | Table 10.9b | `float64` | **Grade 12** (`SY 2017-2018`, `SY 2018-2019`, `SY 2022-2023`) | `nat_g12_overall`, `nat_g12_math`, `nat_g12_english`, `nat_g12_science` |

### 5.2 Basic & Functional Literacy Rates by Sex — Tables 10.13 & 10.14 (6 columns)

**Definition:** Percentage of the reference population classified as literate in the PSA Functional Literacy, Education and Mass Media Survey (FLEMMS) for survey years `2013`, `2019`, and `2024`.

| Variable Family | Source Table | Data Type | Reference Population & Definition | Coverage |
| --- | --- | --- | --- | --- |
| `basic_lit_pct_{total,male,female}` | Table 10.13 | `float64` | **Population 10 years old and over** (`%`): Ability to read and write with understanding a simple message in any language or dialect | `2013`, `2019`, `2024` |
| `func_lit_pct_{total,male,female}` | Table 10.14 | `float64` | **Population 10 to 64 years old** (`%`): Basic reading/writing plus numeracy and higher-order comprehension skills | `2013`, `2019`, `2024` |

### 5.3 2019 Functional Literacy by Highest Educational Attainment — Table 10.16 (6 columns)

**Definition:** Regional working-age population (`10–64` years old) and functional literacy rate (`%`) stratified by highest educational attainment in the `2019` FLEMMS wave (`fiscal_year == 2019` only; `NaN` in all other years).

| Canonical code | Raw Source Column (`Table 10.16`) | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `pop_10_64_thousands_2019` | `Population 10-64 years old (in thousands)` | `float64` | Thousands | Estimated regional population aged 10–64 in `2019` |
| `func_lit_no_grade_pct` | `No Grade Completed` | `float64` | Percent (`%`) | Functional literacy rate among individuals with no grade completed (`NaN` where `"-"` in source) |
| `func_lit_elem_level_pct` | `Elementary Level` | `float64` | Percent (`%`) | Functional literacy rate among individuals with some elementary schooling |
| `func_lit_elem_grad_pct` | `Elementary Graduate` | `float64` | Percent (`%`) | Functional literacy rate among elementary graduates |
| `func_lit_jhs_level_pct` | `Junior High School Level` | `float64` | Percent (`%`) | Functional literacy rate among individuals with some junior high schooling |
| `func_lit_jhs_comp_or_higher_pct` | `Junior High School Completed/ High School Graduate or Higher` | `float64` | Percent (`%`) | Functional literacy rate among JHS completers / HS graduates or higher (`100.0%` across all regions by FLEMMS definition) |

---

## 6. UNITS AND SCALING

* **NAT Scores (`nat_g6_*`, `nat_g10_*`, `nat_g12_*`):** Mean Percentage Score on a **`0–100` scale** (`45.38` = `45.38%` mean score, well below DepEd's `75%` proficiency threshold).
* **Literacy Rates (`basic_lit_pct_*`, `func_lit_pct_*`, `func_lit_*_pct`):** Expressed in **Percent (`0–100` scale)** (`90.0` = `90.0%`).
* **Population (`pop_10_64_thousands_2019`):** Expressed in **thousands of persons** (`79,747.0` = `79,747,000` persons nationally in `2019`).

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

Because NAT assessments and FLEMMS literacy surveys are administered on non-annual, staggered schedules, the `144-row` panel spans 8 distinct years (`18 entities × 8 years`, except `2024` which has `19 entities` including `NIR`, and `2019` where `17` regions have both `SY 2019-2020` Grade 10 NAT and `2019` FLEMMS data on the same row):

| `fiscal_year` | `school_year` | Populated Modules | Missing / Structural Notes |
| --- | --- | --- | --- |
| **2013** | `<NA>` | Basic & Functional Literacy (`Tables 10.13, 10.14`) | NAT series begins in `2016-2017` |
| **2016** | `2016-2017` | Grade 6 NAT (`Table 10.8`) | No Grade 10/12 NAT or FLEMMS in `2016` |
| **2017** | `2017-2018` | Grade 6, Grade 10 & Grade 12 NAT (`Tables 10.8, 10.9a, 10.9b`) | Only year with simultaneous G6, G10, and G12 NAT scores |
| **2018** | `2018-2019` | Grade 12 NAT (`Table 10.9b`) | No Grade 6 or Grade 10 NAT |
| **2019** | `2019-2020` | Grade 10 NAT (`Table 10.9a`) + Basic, Functional & Attainment Literacy (`Tables 10.13, 10.14, 10.16`) | `NCR` Grade 10 NAT (`SY 2019-2020`) is `NaN` (`"..."` in source due to March 2020 lockdown cancellation) |
| **2021** | `2021-2022` | Grade 6 NAT (`Table 10.8`) | Post-pandemic Grade 6 NAT wave |
| **2022** | `2022-2023` | Grade 10 & Grade 12 NAT (`Tables 10.9a, 10.9b`) | Post-pandemic secondary NAT waves |
| **2024** | `<NA>` | Basic & Functional Literacy (`Tables 10.13, 10.14`) | Includes `NIR` (`19` entities total) |

**Two critical methodological breaks to flag in analysis:**

**(a) `2024` FLEMMS Functional Literacy Definition & Measurement Break (`Tables 10.13 & 10.14`).** In the `2024` FLEMMS round, the PSA revised its functional literacy assessment methodology to require higher-level comprehension skills rather than automatically classifying high school graduates as functionally literate. Consequently, national `func_lit_pct_total` dropped sharply from `91.6%` (`2019`) to `70.8%` (`2024`), and `basic_lit_pct_total` moved from `96.5%` (`2019`) to `90.0%` (`2024`). **Do not treat the `2019` $\rightarrow$ `2024` level drop as a pure deterioration in schooling without noting the 2024 FLEMMS methodological revision.**

**(b) Persistent Sub-50% NAT Mastery Across All Grade Levels (`Tables 10.8–10.9b`).** National overall NAT Mean Percentage Scores remained below `50%` across every wave (`39.95` in `2016-2017` and `45.38` in `2021-2022` for Grade 6; `43.07` in `2022-2023` for Grade 10; `41.01` in `2022-2023` for Grade 12), with Mathematics and Science consistently recording the lowest subject scores (`34.88` Grade 10 Science in `2022-2023`).

---

## 8. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, fiscal_year)`

```python
import pandas as pd

learn = pd.read_parquet("output/region_learning_literacy_2013_2024.parquet")
ed = pd.read_parquet("output/region_basic_ed_2004_2023.parquet")

# Filter to the 17 standard administrative regions (excluding PHL and 2024-only NIR)
learn_17 = learn[(learn["is_national_total"] == 0) & (learn["region"] != "NIR")].copy()

# Example 1: Compare 2024 regional functional literacy gender gap (Female minus Male)
lit_2024 = learn_17[learn_17["fiscal_year"] == 2024].assign(
    func_lit_gender_gap_pp=lambda d: d["func_lit_pct_female"] - d["func_lit_pct_male"]
)

# Example 2: Join Grade 10/12 NAT scores (SY 2022-2023) with Basic Ed inputs/enrolment on (region, fiscal_year)
ed_outcomes_2022 = learn_17[learn_17["fiscal_year"] == 2022].merge(
    ed[ed["is_national_total"] == 0], on=["region", "region_name", "is_national_total", "fiscal_year"], how="inner"
)

```

---

## 9. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National total row** | `region == "PHL"` (`is_national_total == 1`) is included in the file | Always filter `is_national_total == 0` before computing regional averages or rankings |
| **2024 FLEMMS methodological break** | PSA tightened functional literacy criteria in `2024`, lowering national `func_lit_pct_total` from `91.6%` to `70.8%` | Compare regions *cross-sectionally* within `2024` rather than computing raw `2019–2024` trend differences |
| **`NCR` missing in `2019-2020` Grade 10 NAT** | `nat_g10_*` is `NaN` for `NCR` in `fiscal_year == 2019` (`"..."` in `Table 10.9a`) | Exclude `NCR` when computing `SY 2019-2020` Grade 10 regional averages |
| **`NIR` appears only in `2024**` | `NIR` was re-established in `2024` and has non-null values only for `2024` basic and functional literacy | Filter `region != "NIR"` when working with balanced 17-region panels |
| **`Table 10.16` `No Grade Completed` dashes** | Regions with small sample sizes (`CAR`, `Region I`, etc.) have `"-"` in `Table 10.16`, parsed as `NaN` | Account for sample-suppression `NaN`s in `func_lit_no_grade_pct` |

---

## 10. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_region_learning_literacy.py` (v1) |
| Inspection script | `scripts/inspect_region_learning_literacy.py` (v1) |
| Input files | `data/PSA/Education/Regional_Learning_Literacy/raw/TABLE 10.{8,9a,9b,13,14,16} *.csv` (6 files) |
| Row filtering | Drops trailing `"Unknown"` rows (`Tables 10.8, 10.9a`) and all-`NaN` historical `NIR` rows (`2016–2022`) |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"`, `"*"` to `NaN` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\region_learning_literacy_2013_2024.* -Algorithm MD5` |

---

## 11. POLICY DECISION SUPPORT APPLICATIONS

### 11.1 Learning Poverty & Functional Literacy Gap Targeting (`2024` FLEMMS)

**Decision problem.** Under the updated `2024` FLEMMS functional literacy standard (`70.8%` national average), which regions and demographic groups (male vs. female) suffer the deepest functional literacy deficits?

**Tool output.** Regional functional literacy diagnostic ranking all 18 administrative regions (including `NIR`) by `func_lit_pct_total` and male-female literacy gap (`func_lit_pct_female - func_lit_pct_male`, `67.6%` vs. `74.1%` nationally) to target Alternative Learning System (ALS) and adult remedial literacy funding.

**Primary user.** DepEd Bureau of Alternative Education, Literacy Coordinating Council (LCC), NEDA.

### 11.2 STEM Mastery & Teacher/Resource Input Elasticity

**Decision problem.** Does higher public school teacher density (`teachers_public_*` from `region_basic_ed_2004_2023`) or higher BLGF Special Education Fund (`SEF`) expenditure translate into higher Grade 6, Grade 10, and Grade 12 NAT Mathematics and Science scores (`nat_g6_math`, `nat_g10_science`, `nat_g12_math`)?

**Tool output.** Cross-panel regression and scatter diagnostic linking `region_learning_literacy_2013_2024` (`fiscal_year == 2021, 2022`) with `region_basic_ed_2004_2023` and BLGF `SEF` spending on `(region, fiscal_year)`.

**Primary user.** EDCOM II (Second Congressional Commission on Education), DepEd Bureau of Education Assessment (BEA), DBM.

### 11.3 Early-Grade vs. Senior High Learning Progression Tracker

**Decision problem.** Which regions successfully improve student achievement from Grade 6 (`nat_g6_overall`) through Grade 10 (`nat_g10_overall`) to Grade 12 (`nat_g12_overall`), and where do learning losses compound?

**Tool output.** Longitudinal cohort-proxy progression scorecard comparing regional NAT trajectories (`2016–2023`) alongside `2019` functional literacy returns to schooling (`func_lit_elem_grad_pct` vs. `func_lit_jhs_level_pct`).

**Primary user.** DepEd Regional Offices, Provincial/City Local School Boards, PIDS education researchers.

---

## 12. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional Learning Outcomes and Literacy Panel Dataset, 2013–2024* [region_learning_literacy_2013_2024.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 10: Education and Manpower Development (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true)

---

## 13. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-02 | Initial release: Consolidated PSA PSY Tables 10.8, 10.9a, 10.9b (NAT Grade 6, 10, 12 scores) and Tables 10.13, 10.14, 10.16 (Basic and Functional Literacy rates) into a `144 × 29` regional panel (`2013–2024`). |

---

**End of Document.**