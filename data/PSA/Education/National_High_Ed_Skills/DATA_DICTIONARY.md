# NATIONAL HIGHER EDUCATION, LICENSURE, TVET SECTORS & LITERACY SUITE (1994–2024)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `national_high_ed_skills` (5 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 02 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 10: Education and Manpower Development (via PSA OpenSTAT, sourced from CHED, PRC, Supreme Court of the Philippines, TESDA, and PSA FLEMMS) |
| **Coverage** | `1994` to `2024` (varies by analytical table; see File Distribution below) |
| **Unit of Observation** | National Aggregate (`PHL`) × Analytical Grain (`age_group`, `discipline_group`, `fiscal_year`, `profession`, or `sector`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the 7 source tables span distinct analytical grains, they are normalized into **5 clean, non-redundant datasets** (each exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/<stem>.*`) | Source Tables | Dimensions | Analytical Grain | Coverage |
| --- | --- | --- | --- | --- |
| `national_func_literacy_age_2024` | Table 10.15 | `9 × 13` | `PHL` × `age_group` (`2024`) | `2024` (FLEMMS) |
| `national_ched_disciplines_2010_2020` | Tables 10.17, 10.18 | `242 × 8` | `PHL` × `discipline_group` × `academic_year` | `AY 2010-2011` – `2020-2021` |
| `national_high_ed_bar_foreign_1994_2024` | Tables 10.19, 10.21 | `30 × 9` | `PHL` × `fiscal_year` | `1994` – `2024` |
| `national_prc_licensure_2024` | Table 10.20 | `59 × 14` | `PHL` × `profession` (`2024`) | `2024` |
| `national_tvet_sectors_2021_2024` | Table 10.25 | `100 × 7` | `PHL` × `sector` × `fiscal_year` | `2021` – `2024` |

**Source file inventory** (7 `.csv` files downloaded from PSA OpenSTAT PX-Web `DB__3S__C10`):

```text
TABLE 10.15 Number of Literacy of the Population 10 to 64 Years Old by Age Group, and by Sex- 2024.csv
TABLE 10.17 Higher Education Enrollment by Discipline Group- AY 2011-2012 to 2020-2021.csv
TABLE 10.18 Higher Education Graduates by Discipline Group- AY 2010-2021 to 2019-2020.csv
TABLE 10.19 Number of Foreign Students by Academic Year- AY 2000-2001 to AY 2020-2021.csv
TABLE 10.20 Number of Participating Schools, Examinees, Passers and Passing Percentage by Sex in Various Licensure Examination- 2024.csv
TABLE 10.21 Number of Bar Examinees and Passers- 1994 to 2024.csv
TABLE 10.25 Number of TVET Assessed and Certified for Skills by Sector- 2021 to 2024.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs |
| **Summary row flags (`is_total*`)** | Binary flag (`1` = National/All-Category summary row, `0` = Specific subgroup). Always filter `is_total == 0` (or `is_total_all_ages == 0`) before summing across subgroups to avoid double-counting |
| **`<NA>` / `NaN**` | Missing or structurally unavailable value (e.g., `AY 2010-2011` enrollment in `Table 10.17`, `AY 2020-2021` graduates in `Table 10.18`, or zero-activity TVET sectors in specific years). **Never** interpret as zero |

---

## 3. DATASET SCHEMAS & VARIABLE DEFINITIONS

### 3.1 `national_func_literacy_age_2024` (Table 10.15 — `9 rows × 13 columns`)

**Grain:** `PHL` × `age_group` (`All Ages (10-64)` plus 8 age cohorts: `10-14`, `15-19`, `20-24`, `25-29`, `30-39`, `40-49`, `50-59`, `60-64`) in `2024`.

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `region` | String | Code | National identifier (`"PHL"`) |
| `fiscal_year` | `Int64` | Year | Reference survey year (`2024`) |
| `age_group` | String | Cohort | Age bracket (`"All Ages (10-64)"`, `"10-14"`, ..., `"60-64"`) |
| `is_total_all_ages` | `Int64` | Flag | `1` for `"All Ages (10-64)"` summary row, `0` for individual age brackets |
| `pop_thousands_total` | `Int64` | Thousands | Total population aged 10–64 in thousands (`85,002` = `85.002M` overall) |
| `pop_thousands_male` | `Int64` | Thousands | Male population in thousands |
| `pop_thousands_female` | `Int64` | Thousands | Female population in thousands |
| `func_lit_pop_thousands_total` | `Int64` | Thousands | Functionally literate population in thousands (`60,170` overall) |
| `func_lit_pop_thousands_male` | `Int64` | Thousands | Functionally literate male population in thousands (`29,170` overall) |
| `func_lit_pop_thousands_female` | `Int64` | Thousands | Functionally literate female population in thousands (`31,000` overall) |
| `func_lit_rate_pct_total` | `float64` | Percent (`%`) | Derived functional literacy rate: `(func_lit_pop_thousands_total / pop_thousands_total) * 100` (`70.79%` overall) |
| `func_lit_rate_pct_male` | `float64` | Percent (`%`) | Derived male functional literacy rate (`67.57%` overall) |
| `func_lit_rate_pct_female` | `float64` | Percent (`%`) | Derived female functional literacy rate (`74.10%` overall) |

---

### 3.2 `national_ched_disciplines_2010_2020` (Tables 10.17 & 10.18 — `242 rows × 8 columns`)

**Grain:** `PHL` × `discipline_group` (`Total` + `21` CHED discipline groups) × `academic_year` (`2010-2011` to `2020-2021`).

| Canonical code | Source Table | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `region` | System | String | Code | National identifier (`"PHL"`) |
| `discipline_group` | Tables 10.17, 10.18 | String | Category | Standardized CHED discipline group (`"Total"` + 21 disciplines) |
| `is_total` | Derived | `Int64` | Flag | `1` for `"Total"`, `0` for specific discipline groups |
| `fiscal_year` | Derived | `Int64` | Year | Opening year of the academic year (`2010`–`2020`) |
| `academic_year` | Tables 10.17, 10.18 | String | Academic Year | Standardized academic year (`"2010-2011"` to `"2020-2021"`) |
| `ched_enrollment` | Table 10.17 | `Int64` | Students | Higher education enrollment (`AY 2011-2012` to `2020-2021`; `<NA>` in `2010-2011`) |
| `ched_graduates` | Table 10.18 | `Int64` | Graduates | Higher education graduates (`AY 2010-2011` to `2019-2020`; `<NA>` in `2020-2021`) |
| `ched_grad_to_enroll_pct` | Derived | `float64` | Percent (`%`) | Same-year graduate-to-enrollment ratio (`(ched_graduates / ched_enrollment) * 100`, populated `2011-2012` to `2019-2020`) |

---

### 3.3 `national_high_ed_bar_foreign_1994_2024` (Tables 10.19 & 10.21 — `30 rows × 9 columns`)

**Grain:** `PHL` × `fiscal_year` (`1994`–`2024`; `30` rows because the pandemic Bar Exam `2020/21` combines 2020 and 2021 cohorts into a single examination cycle).

| Canonical code | Source Table | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `region` | System | String | Code | National identifier (`"PHL"`) |
| `fiscal_year` | Derived | `Int64` | Year | Reference year (`1994`–`2024`; `"2020/21"` maps to `2020`) |
| `academic_year` | Table 10.19 | String | Academic Year | Academic year label (`"2000-2001"` to `"2020-2021"`; `<NA>` outside `2000–2020`) |
| `bar_exam_year_label` | Table 10.21 | String | Exam Cycle | Official Supreme Court Bar Exam year label (`"1994"`–`"2019"`, `"2020/21"`, `"2022"`–`"2024"`) |
| `bar_candidates_took` | Table 10.21 | `Int64` | Examinees | Candidates who took the Bar Exam (first subject present) |
| `bar_candidates_completed` | Table 10.21 | `Int64` | Examinees | Candidates who completed all Bar Exam subjects |
| `bar_passers` | Table 10.21 | `Int64` | Passers | Successful Bar Exam passers (`3,962` in `2024`) |
| `bar_passing_pct` | Table 10.21 | `float64` | Percent (`%`) | Official Bar passing percentage (`bar_passers / bar_candidates_completed * 100`, `37.8%` in `2024`) |
| `foreign_students` | Table 10.19 | `Int64` | Students | Number of enrolled foreign students in Philippine HEIs (`AY 2000-2001` to `2020-2021`; `14,581` in `AY 2020-2021`) |

---

### 3.4 `national_prc_licensure_2024` (Table 10.20 — `59 rows × 14 columns`)

**Grain:** `PHL` × `profession` (`Total` + `58` PRC-regulated professions) in `2024`.

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `region` | String | Code | National identifier (`"PHL"`) |
| `fiscal_year` | `Int64` | Year | Examination year (`2024`) |
| `profession` | String | Profession | PRC licensure examination title (`"Total"` + 58 professions) |
| `is_total` | `Int64` | Flag | `1` for `"Total"`, `0` for specific professions |
| `prc_participating_schools_total` | `Int64` | Schools | Number of participating schools (`10,192` cumulative across exams) |
| `prc_examinees_total` | `Int64` | Examinees | Total examinees (`both sexes`) |
| `prc_examinees_male` | `Int64` | Examinees | Male examinees |
| `prc_examinees_female` | `Int64` | Examinees | Female examinees |
| `prc_passers_total` | `Int64` | Passers | Total passers (`both sexes`) |
| `prc_passers_male` | `Int64` | Passers | Male passers |
| `prc_passers_female` | `Int64` | Passers | Female passers |
| `prc_passing_pct_total` | `float64` | Percent (`%`) | Overall passing rate (`(prc_passers_total / prc_examinees_total) * 100`) |
| `prc_passing_pct_male` | `float64` | Percent (`%`) | Male passing rate |
| `prc_passing_pct_female` | `float64` | Percent (`%`) | Female passing rate |

---

### 3.5 `national_tvet_sectors_2021_2024` (Table 10.25 — `100 rows × 7 columns`)

**Grain:** `PHL` × `sector` (`Total` + `24` TESDA industry sectors) × `fiscal_year` (`2021`–`2024`).

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `region` | String | Code | National identifier (`"PHL"`) |
| `fiscal_year` | `Int64` | Year | Calendar reporting year (`2021`–`2024`) |
| `sector` | String | Industry Sector | TESDA skills sector (`"Total"` + 24 industry sectors) |
| `is_total` | `Int64` | Flag | `1` for `"Total"`, `0` for specific industry sectors |
| `tvet_assessed` | `Int64` | Examinees | Persons assessed for national competency (`1,302,379` total in `2024`) |
| `tvet_certified` | `Int64` | Persons | Persons certified (`NC` / `COC`) (`1,221,030` total in `2024`) |
| `tvet_percent_certified` | `float64` | Percent (`%`) | Official certification pass rate (`93.8%` overall in `2024`), unifying raw `"Percent 2021–2023"` and `"Percent Certification Rate 2024"` columns |

---

## 4. UNITS, ACCOUNTING IDENTITIES & SCALING

* **Population in Thousands (`national_func_literacy_age_2024`):** `pop_thousands_*` and `func_lit_pop_thousands_*` are scaled in **thousands of persons** (`85,002` = `85,002,000` persons). Multiply by `1,000` before comparing with unscaled headcounts.
* **Exact Unscaled Counts (`Int64`):** `ched_enrollment`, `ched_graduates`, `bar_*`, `foreign_students`, `prc_examinees_*`, `prc_passers_*`, `tvet_assessed`, and `tvet_certified` are exact unscaled headcounts.
* **Cross-Table Reconciliation:** `national_tvet_sectors_2021_2024` (`is_total == 1`) reconciles identically with `region_tvet_2016_2024` (`region == "PHL"`) across `2021–2024` (`tvet_assessed = 1,302,379`, `tvet_certified = 1,221,030`, `tvet_percent_certified = 93.8%` in `2024`).

---

## 5. STRUCTURAL BREAKS & EMPIRICAL NOTES

1. **K–12 Transition Dip in CHED Enrollment (`AY 2016-2017` to `2017-2018`) & `AY 2019-2020` Graduation Drop (`national_ched_disciplines_2010_2020`):** Total CHED enrollment dropped from `4,104,841` (`AY 2015-2016`) to `2,981,803` (`AY 2017-2018`) as the first Grade 11/12 Senior High School cohorts bypassed college entry, before rebounding to `3,638,821` in `AY 2020-2021` under Universal Free Higher Education. Meanwhile, CHED graduates dropped `-38.6%` in `AY 2019-2020` (`799,501` $\rightarrow$ `491,272`) due to the small K–12 transition cohort and early COVID-19 graduation delays.
2. **2020/21 Combined Pandemic Bar Exam (`national_high_ed_bar_foreign_1994_2024`):** Because the 2020 Bar Exam was postponed due to COVID-19 and held jointly in February 2022 (`"2020/21"`), `fiscal_year == 2020` reflects the combined `2020/21` Bar cohort (`11,402` completers, `8,241` passers, `72.3%` pass rate) and `2021` has no separate Bar row (`30` rows total across `1994–2024`).
3. **2024 FLEMMS Functional Literacy Redefinition (`national_func_literacy_age_2024`):** Under the updated PSA 2024 Functional Literacy, Education and Mass Media Survey (FLEMMS) methodology (which requires higher comprehension skills), national functional literacy among 10–64 year olds stands at `70.79%` (`60.17M` of `85.00M`), with females outperforming males (`74.10%` vs. `67.57%`) and youth aged `15–19` (`76.55%`) and `20–24` (`78.32%`) recording the highest functional literacy rates.

---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

```python
import pandas as pd

# Load normalized tables
ched = pd.read_parquet("output/national_ched_disciplines_2010_2020.parquet")
prc = pd.read_parquet("output/national_prc_licensure_2024.parquet")
tvet_sec = pd.read_parquet("output/national_tvet_sectors_2021_2024.parquet")

# 1. Compute gender pass-rate gap across 2024 PRC professions
prc_prof = prc[prc["is_total"] == 0].copy()
prc_prof["female_minus_male_pass_pct"] = (
    prc_prof["prc_passing_pct_female"] - prc_prof["prc_passing_pct_male"]
)

# 2. Compute sector share of 2024 national TVET certifications
tvet_2024 = tvet_sec[(tvet_sec["fiscal_year"] == 2024) & (tvet_sec["is_total"] == 0)].copy()
tvet_2024["share_of_certified_pct"] = (
    tvet_2024["tvet_certified"] / tvet_2024["tvet_certified"].sum() * 100
).round(2)

```

---

## 7. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_national_high_ed_skills.py` (v1) |
| Inspection script | `scripts/inspect_national_high_ed_skills.py` (v1) |
| Input files | `data/PSA/Education/National_High_Ed_Skills/raw/TABLE 10.{15,17,18,19,20,21,25} *.csv` (7 files) |
| Missing-value parsing | Converts `"..."`, `".."`, `"-"` to `NaN` / `<NA>`; stores headcounts as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\national_*.parquet -Algorithm MD5` |

---

## 8. POLICY DECISION SUPPORT APPLICATIONS

### 8.1 Higher Education Discipline-to-Licensure Pipeline & Quality Audit

**Decision problem.** Which degree fields produce large graduate volumes (`national_ched_disciplines_2010_2020`: e.g., `Education Science and Teacher Training` and `Business Administration`), yet suffer low board examination pass rates (`national_prc_licensure_2024`: e.g., `Elementary Teachers` at `46.12%`, `Civil Engineers` at `38.16%`, `CPAs` at `30.5%`), signaling curriculum or institutional quality gaps?

**Tool output.** Discipline-to-licensure conversion dashboard linking CHED graduate supply trends with 2024 PRC school participation and pass rates to inform CHED moratoriums and Center of Excellence grants.

**Primary user.** CHED Office of Programs and Standards Development (OPSD), PRC, EDCOM II.

### 8.2 Industry-Aligned TVET Certification & Skills Demand Allocator

**Decision problem.** TVET assessments doubled between `2021` (`637,659`) and `2024` (`1,302,379`), but `Tourism (Hotel and Restaurant)` (`29.6%` of 2024 assessments) and `Electrical & Electronics` (`12.9%`) dominate volume while high-value digital/industrial sectors like `Information and Communication Technology` (`8,168` assessed, `72.8%` pass rate) remain small.

**Tool output.** Sectoral TVET supply and certification pass-rate monitor (`2021–2024`) guiding TESDA Training Regulations updates and scholarship quota allocation toward high-demand, lower-pass-rate technical trades.

**Primary user.** TESDA Qualifications and Standards Office (QSO), DTI, DOLE Bureau of Local Employment.

### 8.3 Cohort-Targeted Functional Literacy & Adult Upskilling Intervention Map

**Decision problem.** With `29.21%` of Filipinos aged 10–64 (`~24.83M` people) classified as not functionally literate in `2024`—and male functional literacy trailing females by `6.53` percentage points (`67.57%` vs. `74.10%`), with steep drop-offs among children aged `10–14` (`63.76%`) and older workers aged `50–64`—where should DepEd ALS and TESDA community-based training focus?

**Tool output.** Age- and sex-disaggregated functional literacy gap scorecard (`national_func_literacy_age_2024`) targeting remedial reading in early grades (`10–14`) and male-focused adult functional literacy + livelihood programs.

**Primary user.** DepEd Bureau of Alternative Education (BAE), Literacy Coordinating Council (LCC), TESDA.

---

## 9. CITATION

When using any dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *National Higher Education, Licensure, TVET Sectors, and Functional Literacy Datasets (1994–2024)* [national_func_literacy_age_2024.parquet; national_ched_disciplines_2010_2020.parquet; national_high_ed_bar_foreign_1994_2024.parquet; national_prc_licensure_2024.parquet; national_tvet_sectors_2021_2024.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 10: Education and Manpower Development (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true)

---

## 10. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-02 | Initial release: Consolidated PSA PSY Tables 10.15, 10.17, 10.18, 10.19, 10.20, 10.21, and 10.25 into 5 normalized analytical files (`1994–2024`). |

---

**End of Document.**