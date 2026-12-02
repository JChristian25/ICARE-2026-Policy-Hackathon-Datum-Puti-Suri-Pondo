# REGIONAL BASIC EDUCATION ACCESS, INPUTS & SURVIVAL PANEL (SY 2004–2024)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `region_basic_ed_2004_2023` |
| **Version** | 2.0 (Expanded with Junior High Cohort Survival, Schools, Teachers & Textbooks) |
| **Date of Publication** | 02 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 10: Education and Manpower Development (via PSA OpenSTAT, sourced from the Department of Education) |
| **Coverage** | School Years `SY 2004-2005` to `SY 2023-2024` (`fiscal_year` `2004`–`2023`; 20 annual periods) |
| **Unit of Observation** | Administrative Region (plus National Aggregate `PHL`) × School Year |
| **Dimensions** | 368 rows × 36 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
| --- | --- | --- |
| Parquet | `region_basic_ed_2004_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `region_basic_ed_2004_2023.csv` | Inspection, Excel fallback |
| Excel | `region_basic_ed_2004_2023.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`) and floating-point (`float64`) dtypes cleanly.

**Source file inventory** (9 `.csv` files downloaded from PSA OpenSTAT PX-Web `DB__3S__C10`):

```text
TABLE 10.2a Net Enrolment Rate in Public and Private Kindergarten- SY 2019-2020 to SY 2022-2023 (In Percent).csv
TABLE 10.2b Net Enrolment Rate in Public and Private Elementary Schools- SY 2019-2020 to SY 2022-2023 (In Percent).csv
TABLE 10.3a Net Enrolment Rate in Public and Private Junior High Schools- SY 2018-2019 to SY 2022-2023 (In Percent).csv
TABLE 10.3b Net Enrolment Rate in Public and Private Senior High Schools- SY 2018-2019 to SY 2022-2023 (In Percent).csv
TABLE 10.4 Cohort Survival Rate in Public and Private Elementary Schools- SY 2018-2019 to SY 2022-2023 (In Percent).csv
TABLE 10.5 Cohort Survival Rate in Public and Private Junior High Schools- SY 2018-2019 to SY 2022-2023 (In Percent).csv
TABLE 10.10 Number of Public and Private Schools by Region and Level of Education- SY 2019-2020 to SY 2023-2024.csv
TABLE 10.11 Number of Teachers in Public Schools by Region and Level of Education- SY 2004-2005 to SY 2022-2023.csv
TABLE 10.12 Number of Elementary Textbooks-Learners' Materials Distributed- 2016 to 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated output (e.g., `teachers_public_elem`) |
| **Gender suffixes** | `_total` = Combined (Both Sexes); `_male` = Male learners; `_female` = Female learners |
| **Level & Sector suffixes** | `_kinder` = Kindergarten; `_elem` = Elementary; `_jhs` = Junior High School; `_shs` = Senior High School; `_public` / `_private` / `_total` = School management sector |
| **`<NA>` / `NaN**` | Missing or structurally unavailable value (due to staggered table start/end years, pre-K–12 Senior High School years prior to `SY 2016-2017`, or `"*"` cells for Negros Island Region). **Never** interpret as zero |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Starting calendar year of the DepEd school year (`SY YYYY-YYYY` mapped to opening year `YYYY`, e.g., `"2022-2023"` $\rightarrow$ `2022`; Table 10.12 calendar year `YYYY` mapped directly) | `2004`–`2023` |
| `school_year` | String | Official DepEd academic school year label (`"2004-2005"` to `"2023-2024"`) | `"2004-2005"` – `"2023-2024"` |
| `is_national_total` | `Int64` | Flag identifying national summary rows (`1` = Philippines total, `0` = Administrative region) | `0`, `1` |

> **Important Filtering Rule:** Always filter `df[df["is_national_total"] == 0]` before computing regional sums, averages, or rankings. Leaving `is_national_total == 1` (`region == "PHL"`) in aggregations will double-count national totals.

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

PSA OpenSTAT prefixes regional rows with two leading dots (`"..NCR"`, `"..I - Ilocos Region"`) and varies punctuation across tables (`"..Ilocos Region"` vs. `"..I - Ilocos Region"`, `"..IV-A  CALABARZON"` vs. `"..IV-A - CALABARZON"`). All labels are normalized to canonical codes matching Dataset 1 (BLGF LGU Finance) and Dataset 2 (PSA Health).

| Canonical code | Data Type | Description | Example |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (plus `"PHL"` for national aggregate and `"NIR"` for historical Negros Island Region) | `"NCR"`, `"CAR"`, `"Region I"`, `"Region IV-B"`, `"BARMM"`, `"NIR"`, `"PHL"` |
| `region_name` | String | Full official regional name | `"National Capital Region"`, `"MIMAROPA"`, `"Negros Island Region"`, `"Philippines"` |

**Included Entities (19 total):** `NCR`, `CAR`, `Region I`, `Region II`, `Region III`, `Region IV-A`, `Region IV-B`, `Region V`, `Region VI`, `Region VII`, `Region VIII`, `Region IX`, `Region X`, `Region XI`, `Region XII`, `Region XIII`, `BARMM`, `NIR` (appears only in `Table 10.12`, `2016–2023`), and `PHL` (national aggregate).

---

## 5. CANONICAL BASIC EDUCATION VARIABLES

### 5.1 Net Enrolment Rates (NER) — Tables 10.2a, 10.2b, 10.3a, 10.3b (12 columns)

**Definition:** Ratio of enrolment for the official age group corresponding to a given level of education (public and private combined) to the population of the same age group, expressed in percent (`%`).

| Variable Family | Source Table | Data Type | Level & Official Age Group | Coverage |
| --- | --- | --- | --- | --- |
| `ner_kinder_{total,male,female}` | Table 10.2a | `float64` | **Kindergarten** (Age 5) | `SY 2019-2020` – `SY 2022-2023` |
| `ner_elem_{total,male,female}` | Table 10.2b | `float64` | **Elementary** (Grades 1–6, Ages 6–11) | `SY 2019-2020` – `SY 2022-2023` |
| `ner_jhs_{total,male,female}` | Table 10.3a | `float64` | **Junior High School** (Grades 7–10, Ages 12–15) | `SY 2018-2019` – `SY 2022-2023` |
| `ner_shs_{total,male,female}` | Table 10.3b | `float64` | **Senior High School** (Grades 11–12, Ages 16–17) | `SY 2018-2019` – `SY 2022-2023` |

### 5.2 Cohort Survival Rates (CSR) — Tables 10.4 & 10.5 (6 columns)

**Definition:** Percentage of enrollees at the beginning grade of a level who reached the final grade of that level in the required number of years (public and private combined, `%`).

| Variable Family | Source Table | Data Type | Level & Transition Span | Coverage |
| --- | --- | --- | --- | --- |
| `csr_elem_{total,male,female}` | Table 10.4 | `float64` | **Elementary** (Grade 1 to Grade 6) | `SY 2018-2019` – `SY 2022-2023` |
| `csr_jhs_{total,male,female}` | Table 10.5 | `float64` | **Junior High School** (Grade 7 to Grade 10) | `SY 2018-2019` – `SY 2022-2023` |

### 5.3 School Infrastructure Counts — Table 10.10 (9 columns)

**Definition:** Number of operational schools offering each level of education (`SY 2019-2020` to `SY 2023-2024`). Note that integrated schools offering multiple levels are counted under each level they offer.

| Variable Family | Source Table | Data Type | Level & Sector Breakdown | Coverage |
| --- | --- | --- | --- | --- |
| `schools_elem_{total,public,private}` | Table 10.10 | `Int64` | **Elementary** schools (`Total`, `Public`, `Private`) | `SY 2019-2020` – `SY 2023-2024` |
| `schools_jhs_{total,public,private}` | Table 10.10 | `Int64` | **Junior High** schools (`Total`, `Public`, `Private`) | `SY 2019-2020` – `SY 2023-2024` |
| `schools_shs_{total,public,private}` | Table 10.10 | `Int64` | **Senior High** schools (`Total`, `Public`, `Private`) | `SY 2019-2020` – `SY 2023-2024` |

### 5.4 Public School Teacher Workforce & Learning Materials — Tables 10.11 & 10.12 (4 columns)

| Canonical code | Source Table | Data Type | Units | Description & Coverage |
| --- | --- | --- | --- | --- |
| `teachers_public_elem` | Table 10.11 | `Int64` | Headcount | Number of teachers in **public elementary** schools (`SY 2004-2005` – `SY 2022-2023`) |
| `teachers_public_jhs` | Table 10.11 | `Int64` | Headcount | Number of teachers in **public junior high** schools (`SY 2004-2005` – `SY 2022-2023`) |
| `teachers_public_shs` | Table 10.11 | `Int64` | Headcount | Number of teachers in **public senior high** schools (`SY 2016-2017` – `SY 2022-2023`; `<NA>` prior to K–12 SHS rollout in `2016`) |
| `elem_textbooks_distributed` | Table 10.12 | `Int64` | Copies | Number of elementary textbooks and learners' materials distributed (`2016` – `2023`) |

---

## 6. UNITS, ACCOUNTING IDENTITIES & SCALING

* **Rate Variables (`ner_*`, `csr_*`):** Expressed in **Percent (`0–100` scale)** rounded to 2 decimal places (`1.0` = `1.0%`, not `100%`).
* **Count Variables (`schools_*`, `teachers_public_*`, `elem_textbooks_distributed`):** Exact unscaled integer headcounts/counts stored as nullable `Int64`.
* **Accounting Identities (Hold Row-Wise):**
* `schools_elem_total = schools_elem_public + schools_elem_private`
* `schools_jhs_total = schools_jhs_public + schools_jhs_private`
* `schools_shs_total = schools_shs_public + schools_shs_private`


* **2022 National Verification Values (`PHL`, `fiscal_year == 2022` / `SY 2022-2023`):** `ner_elem_total = 87.66%`, `csr_jhs_total = 93.63%`, `schools_elem_total = 49,374` (`39,336` public + `10,038` private), `teachers_public_elem = 511,866`, `teachers_public_jhs = 291,135`, `teachers_public_shs = 78,476`, `elem_textbooks_distributed = 1,872,559`.

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

Because the nine source tables span different reporting windows, the consolidated panel (`368 rows`) has staggered column coverage:

| Variable Family | Source Table | Coverage (`fiscal_year`) | Rows Populated | Structural Notes |
| --- | --- | --- | --- | --- |
| `teachers_public_elem`, `teachers_public_jhs` | Table 10.11 | **2004–2022** (`SY 04-05` to `22-23`) | `342` (`18 × 19`) | Longest continuous regional input series (19 school years) |
| `teachers_public_shs` | Table 10.11 | **2016–2022** (`SY 16-17` to `22-23`) | `126` (`18 × 7`) | `<NA>` for `2004–2015` prior to Senior High School implementation |
| `elem_textbooks_distributed` | Table 10.12 | **2016–2023** | `145` | Includes `NIR` (`282,224` in `2016`; `<NA>`/`"*"` in `2017–2023` after NIR dissolution) |
| `ner_jhs_*`, `ner_shs_*`, `csr_elem_*`, `csr_jhs_*` | Tables 10.3a–10.5 | **2018–2022** (`SY 18-19` to `22-23`) | `90` (`18 × 5`) | Complete 5-year access & survival window |
| `ner_kinder_*`, `ner_elem_*` | Tables 10.2a–10.2b | **2019–2022** (`SY 19-20` to `22-23`) | `72` (`18 × 4`) | Starts in `SY 2019-2020` |
| `schools_*` (Elem, JHS, SHS) | Table 10.10 | **2019–2023** (`SY 19-20` to `23-24`) | `90` (`18 × 5`) | Extends one year later (`SY 2023-2024`) than NER/teacher series |

**Key empirical patterns & structural breaks to flag:**

**(a) Pandemic Contraction of Private Elementary Schools (`Table 10.10`).** Between `SY 2019-2020` and `SY 2023-2024`, private elementary schools nationwide declined by `-18.2%` (from `12,136` to `9,924`), with the sharpest closures in `NCR` (`2,099` to `1,797`), `Central Luzon` (`1,485` to `1,263`), and `CALABARZON` (`2,685` to `2,243`), shifting enrolment pressure onto public schools.

**(b) `SY 2020-2021` Cohort Survival Shock (`Tables 10.4 & 10.5`).** Both Elementary (`csr_elem_total`: `97.18%` $\rightarrow$ `83.02%`) and Junior High (`csr_jhs_total`: `86.99%` $\rightarrow$ `82.82%`) cohort survival rates dipped sharply during the first pandemic school year before rebounding to `99.74%` and `93.63%` by `SY 2022-2023`.

**(c) Negros Island Region (`NIR`) Historical Artifact (`Table 10.12`).** `NIR` appears only in `Table 10.12` with `282,224` textbooks distributed in `2016` and `"*"` (parsed as `<NA>`) from `2017` to `2023` following Executive Order No. 38 (2017) revoking NIR. Those `8` rows exist solely for `NIR` in `2016–2023`.

---

## 8. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, fiscal_year)`

```python
import pandas as pd

ed = pd.read_parquet("output/region_basic_ed_2004_2023.parquet")

# Filter out national summary (PHL) and historical NIR artifact for clean 17-region panel analysis
ed_17 = ed[(ed["is_national_total"] == 0) & (ed["region"] != "NIR")].copy()

# Example 1: Compute Public School Teacher-to-School Ratio (SY 2019-2020 to SY 2022-2023)
ed_17["elem_teachers_per_public_school"] = (
    ed_17["teachers_public_elem"] / ed_17["schools_elem_public"]
)

# Example 2: Join with regionalized BLGF Special Education Fund (SEF) spending on (region, fiscal_year)
# merged = ed_17.merge(sef_regional, on=["region", "fiscal_year"], how="inner")

```

---

## 9. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National total row** | `region == "PHL"` (`is_national_total == 1`) is included in the file | Always filter `is_national_total == 0` before computing regional totals or averages |
| **Historical `NIR` rows** | `region == "NIR"` has `8` rows (`2016–2023`) populated only for `elem_textbooks_distributed` (`2016`) | Filter `region != "NIR"` when working with balanced 17-region panels |
| **Staggered table start/end years** | Teacher counts cover `2004–2022`, NER/CSR cover `2018–2022`, and school counts cover `2019–2023` | Filter to the overlapping window (`fiscal_year.between(2019, 2022)`) when jointly modeling NER, CSR, schools, and teachers |
| **NER values `> 100%**` | Population denominator drift causes occasional NER values slightly above `100.0` (e.g., `100.03`) | Retain exact PSA values for fidelity; cap at `100.0` only if required by bounded index formulas |
| **Calendar vs. School Year alignment** | `Table 10.12` reports calendar years (`2016`–`2023`), mapped to `fiscal_year` (`2016`–`2023`) | Note that calendar-year textbook deliveries support the school year opening in that calendar year |

---

## 10. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_region_basic_ed.py` (v2) |
| Inspection script | `scripts/inspect_region_basic_ed.py` (v2) |
| Input files | `data/PSA/Education/Region_Basic_Ed/raw/TABLE 10.{2a,2b,3a,3b,4,5,10,11,12} *.csv` (9 files) |
| Header detection | Skips row 0 title banner; melts `<Gender> <YYYY-YYYY>` and multi-year columns into canonical `(region, fiscal_year, school_year)` keys |
| Missing-value parsing | Converts `"*"`, `"..."`, `".."`, `"-"` to `NaN` / `<NA>`; stores counts as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\region_basic_ed_2004_2023.* -Algorithm MD5` |

---

## 11. POLICY DECISION SUPPORT APPLICATIONS

### 11.1 Special Education Fund (SEF) & Public School Capacity Stress Index

**Decision problem.** Which regions experienced the sharpest private elementary school closures (`schools_elem_private` declining `-18.2%` nationally) without proportional expansion in public schools (`schools_elem_public`) or public teachers (`teachers_public_elem`)?

**Tool output.** Regional basic education capacity stress scorecard joining `region_basic_ed_2004_2023` with BLGF `SEF` expenditures on `(region, fiscal_year)` to prioritize LGU classroom construction and DepEd teacher item allocation.

**Primary user.** DepEd Planning Service, Provincial/City Local School Boards, DBM.

### 11.2 Secondary School Attrition & Gender Parity Diagnostic

**Decision problem.** Where do male learners drop out most severely between Elementary (`csr_elem_male`), Junior High (`ner_jhs_male`, `csr_jhs_male`), and Senior High School (`ner_shs_male`)?

**Tool output.** Regional K–12 retention funnel tracking male-female enrolment gaps (`ner_shs_female - ner_shs_male`) and cohort survival drops to target conditional cash transfers (4Ps education grants) and TESDA youth pathways.

**Primary user.** DepEd Bureau of Secondary Education, DSWD 4Ps National Program Management Office, NEDA.

### 11.3 Instructional Materials Equity & BARMM Catch-Up Monitor

**Decision problem.** Are textbook distributions (`elem_textbooks_distributed`) and public teacher deployments (`teachers_public_*`) keeping pace with enrolment recovery in underserved regions such as `BARMM` (`ner_shs_total = 17.41%` vs. `63.85%` national)?

**Tool output.** Per-school and per-teacher instructional resource equity dashboard tracking `2016–2023` textbook distribution volatility (`48.4M` in `2017` down to `1.9M` in `2022`) across all 17 regions.

**Primary user.** DepEd Bureau of Learning Resources, BARMM MBHTE, Congressional Committee on Basic Education.

---

## 12. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional Basic Education Access, Inputs, and Survival Panel Dataset, SY 2004–2024* [region_basic_ed_2004_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 10: Education and Manpower Development (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true)

---

## 13. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-02 | Initial release covering Tables 10.2a, 10.2b, 10.3a, 10.3b, and 10.4 (`90 × 20`, `SY 2018-2019` to `SY 2022-2023`). |
| 2.0 | 2026-12-02 | Expanded panel with Table 10.5 (Junior High Cohort Survival), Table 10.10 (Public/Private Schools), Table 10.11 (Public Teachers, `SY 2004-2005` to `SY 2022-2023`), and Table 10.12 (Elementary Textbooks, `2016–2023`), yielding a `368 × 36` regional panel. |

---

**End of Document.**