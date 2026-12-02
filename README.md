# ICARE 2026 POLICY HACKATHON — OPEN DATA REPOSITORY

**Theme:** Debugging the Bureaucracy: Decision Support Systems for Enhancing Public Sector Accountability

Welcome to the official open data repository for the **ICARE 2026 Policy Hackathon**. This repository houses curated, cleaned, and consolidated datasets designed to help participants build automated, evidence-based decision-support tools for policymakers.

*Note: This repository is a living document. We are actively adding new datasets in the run-up to the hackathon. Check back regularly for updates.*

---

## 📊 Included Datasets

### Dataset 1: LGU Fiscal, Disaster, and Education Data (BLGF)

*Status: ✅ Fully Consolidated and Documented (v2.0)*

This dataset consolidates 5 distinct Bureau of Local Government Finance (BLGF) data streams (`data/LGF/`) into analysis-ready panels. All datasets share a normalized composite `lgu_key` (`province_norm::lgu_norm`) and `fiscal_year` to allow for robust cross-dataset joins. *(Note: FY 2025 figures are preliminary and subject to BLGF audit.)*

| Sub-Dataset | Raw Folder (`data/LGF/`) | File Prefix (`output/`) | Coverage | Dimensions | Primary Focus |
| --- | --- | --- | --- | --- | --- |
| **1. SRE** (Statement of Receipts & Expenditures) | `SRE/` | `lgu_finance_1992_2025` | 1992–2025 | 57,826 × 112 | Comprehensive LGU revenues, expenditures (by sector), and fund balances. |
| **2. ARI** (Annual Regular Income) | `ARI/` | `lgu_ari_2009_2025` | 2009–2025 | 29,107 × 37 | Local revenue effort, IRA/NTA dependency, and 2025 expanded national tax shares. |
| **3. LDRRMF** (Local Disaster Risk Reduction & Mgmt Fund) | `LDRRMF/` | `lgu_ldrrmf_2018_2025` | 2018–2025 | 13,150 × 16 | Appropriations and expenditures across the 70% mitigation fund and 30% Quick Response Fund (QRF). |
| **4. SEF** (Special Education Fund) | `SEF/` | `lgu_sef_2009_2025` | 2009–2025 | 57,848 × 24 | 1% RPT collections for education and school-level/program expenditure breakdowns. |
| **5. ENRD** (Environment & Natural Resources Data) | `ENR/` | `lgu_enr_2018_2023` | 2018–2023 | ~3,000 × ~25 | Extractive industry payments, national wealth shares, and fund utilization for mining/quarrying LGUs. |

---

### Dataset 2: Education and Manpower Development Data (PSA)

*Status: ✅ Fully Consolidated and Documented (v1.0)*

This suite consolidates 21 official tables from **Chapter 10 (Education and Manpower Development)** of the Philippine Statistics Authority (PSA) *Philippine Statistical Yearbook* (`data/PSA/Education/`, sourced from DepEd, CHED, TESDA, PRC, Supreme Court, DBM, and PSA FLEMMS) into 8 analysis-ready regional and national datasets. All regional files share standardized `region` codes (`NCR`, `CAR`, `Region I`–`XIII`, `BARMM`, `NIR`, and `PHL`), `is_national_total`, and `fiscal_year` keys for seamless cross-panel joins.

| Sub-Dataset | Raw Folder (`data/PSA/Education/`) | File Prefix (`output/`) | Coverage | Dimensions | Primary Focus |
| --- | --- | --- | --- | --- | --- |
| **2.1 Basic Education Panel** | `Region_Basic_Ed/` | `region_basic_ed_2004_2023` | 2004–2023 | 368 × 36 | Regional Net/Gross Enrolment Rates (Kinder–SHS), public schools, teachers, and textbook distribution (`Tables 10.2a–10.5, 10.10–10.12`). |
| **2.2 Learning Outcomes & Literacy** | `Regional_Learning_Literacy/` | `region_learning_literacy_2013_2024` | 2013–2024 | 144 × 29 | Regional NAT Mean Percentage Scores (G6, G10, G12), Basic & Functional Literacy by sex (`2013, 2019, 2024`), and literacy by attainment (`Tables 10.8–10.9b, 10.13–10.14, 10.16`). |
| **2.3 Regional TVET & Manpower** | `Region_TVET/` | `region_tvet_2016_2024` | 2016–2024 | 168 × 12 | Regional TVET enrollment, graduates, competency assessments, certifications, and trainers trained (`Tables 10.22–10.24, 10.26`). |
| **2.4 National Edu & Finance** | `National_Edu_Finance/` | `national_edu_finance_2000_2024` | 2000–2024 | 25 × 46 | National enrolment by sector/level, Gender Parity Index, GAA agency budgets (DepEd/CHED/TESDA/SUCs), and FIES household education outlays (`Tables 10.1a–10.1b, 10.27–10.28`). |
| **2.5 Functional Literacy by Age** | `National_High_Ed_Skills/` | `national_func_literacy_age_2024` | 2024 | 9 × 13 | 2024 FLEMMS functional literacy headcounts and rates across 8 age cohorts (`10–64`) and sex (`Table 10.15`). |
| **2.6 CHED Disciplines Panel** | `National_High_Ed_Skills/` | `national_ched_disciplines_2010_2020` | 2010–2020 | 242 × 8 | Higher education enrollment and graduates across 21 discipline groups (`Tables 10.17–10.18`). |
| **2.7 Bar Exam & Foreign Students** | `National_High_Ed_Skills/` | `national_high_ed_bar_foreign_1994_2024` | 1994–2024 | 30 × 9 | Supreme Court Bar Exam candidates, passers, and pass rates (`1994–2024`) plus foreign student enrolment (`Tables 10.19, 10.21`). |
| **2.8 PRC Licensure & TVET Sectors** | `National_High_Ed_Skills/` | `national_prc_licensure_2024` & `national_tvet_sectors_2021_2024` | 2021–2024 | 59 × 14 / 100 × 7 | 2024 PRC licensure pass rates by profession/sex (`Table 10.20`) and TVET assessments/certifications across 24 industry sectors (`Table 10.25`). |

---

### Dataset 3: Health and Vital Statistics Data (PSA / DOH)

*Status: ⏳ Under Consolidation & Documentation (`data/PSA/Health/` — PSY Chapter 9: Vital, Health and Nutrition Statistics)*

Raw PSA OpenSTAT tables are staged across 5 thematic sub-folders under `data/PSA/Health/`:

| Module | Raw Folder (`data/PSA/Health/`) | Primary Focus |
| --- | --- | --- |
| **3.1 Health Finance** | `Health_Finance/` | National Health Accounts, PhilHealth benefit payouts, and public/private health expenditure. |
| **3.2 Health Outcomes** | `Health_Outcome/` | Leading causes of morbidity and mortality, nutritional status, and immunization coverage. |
| **3.3 Regional Health Infrastructure** | `Region_Health_Infra/` | Licensed public and private hospitals, hospital beds, Barangay Health Stations (BHS), and Rural Health Units (RHUs) by region. |
| **3.4 Regional Health Workers** | `Region_Health_Workers/` | Regional distribution of government doctors, nurses, midwives, dentists, and medical technologists. |
| **3.5 Regional Vital & Mortality** | `Region_Vital_Mortality/` | Registered live births, deaths, infant/maternal mortality rates, and life expectancy by region. |

---

### Dataset 4: Poverty and Income Statistics Data (PSA)

*Status: ⏳ Under Collection / Cleaning (`data/PSA/Poverty/` — Family Income and Expenditure Survey & Official Poverty Statistics)*

👉 *See the `docs/` folder for the official Data Dictionary of each consolidated sub-dataset before running any analysis.*

---

## 🛠️ Decision Support Applications (The 2026 Goal)

The core objective of the ICARE 2026 Hackathon is to move beyond descriptive analysis and build **Decision Support Tools**. Participants are challenged to use these datasets to build concrete artifacts—scorecards, early-warning flags, index rankings, and peer-comparison engines.

Depending on the datasets you choose to combine, you can build:

- **Fiscal Autonomy & Mandanas-Garcia Scorecards:** Classify LGUs by structural dependence on national transfers and evaluate pre/post-2022 NTA shifts (`ARI` + `SRE`).
- **Disaster Fund Readiness & Compliance Trackers:** Flag LGUs with frozen Quick Response Funds, underutilized mitigation budgets, or below-5% statutory allocations (`LDRRMF` + `ARI`/`SRE`).
- **Education Spending Quality & Learning Outcome Indexes:** Link LGU Special Education Fund (`SEF`) burn rates and public school resource inputs (`teachers`, `schools`) with regional NAT mastery and Senior High/TVET absorption (`SEF` + `region_basic_ed` + `region_learning_literacy` + `region_tvet`).
- **Skills Mismatch & Licensure Quality Monitors:** Benchmark higher education discipline growth and TVET sectoral certifications against PRC licensure pass rates and regional workforce needs (`national_ched_disciplines` + `national_prc_licensure` + `national_tvet_sectors`).
- **Extractive Revenue Transparency & Utilization Audits:** Track national wealth share disclosures and flag unspent or payroll-heavy mining funds (`ENRD` + `ARI`).
- **Health Equity & Service Delivery Trackers:** Combine LGU health spending (`SRE` Health/Nutrition/Population sector) with regional hospital bed capacity, health worker density, and vital mortality outcomes (`Dataset 1` + `Dataset 3`).

---

## 📂 Repository Structure

```text
├── data/
│   ├── LGF/                                  # Dataset 1: Raw BLGF Excel Files
│   │   ├── ARI/
│   │   ├── ENR/
│   │   ├── LDRRMF/
│   │   ├── SEF/
│   │   └── SRE/
│   └── PSA/
│       ├── Education/                        # Dataset 2: Raw PSA Chapter 10 CSV Files
│       │   ├── National_Edu_Finance/
│       │   ├── National_High_Ed_Skills/
│       │   ├── Regional_Learning_Literacy/
│       │   ├── Region_Basic_Ed/
│       │   └── Region_TVET/
│       ├── Health/                           # Dataset 3: Raw PSA Chapter 9 CSV Files
│       │   ├── Health_Finance/
│       │   ├── Health_Outcome/
│       │   ├── Region_Health_Infra/
│       │   ├── Region_Health_Workers/
│       │   └── Region_Vital_Mortality/
│       └── Poverty/                          # Dataset 4: Raw PSA Poverty Statistics (Upcoming)
├── scripts/                                  # Deterministic inspection and panel consolidation scripts
├── output/                                   # Analysis-ready consolidated datasets (Parquet, CSV, XLSX)
│   ├── lgu_finance_1992_2025.parquet
│   ├── lgu_ari_2009_2025.parquet
│   ├── lgu_ldrrmf_2018_2025.parquet
│   ├── lgu_sef_2009_2025.parquet
│   ├── lgu_enr_2018_2023.parquet
│   ├── region_basic_ed_2004_2023.parquet
│   ├── region_learning_literacy_2013_2024.parquet
│   ├── region_tvet_2016_2024.parquet
│   ├── national_edu_finance_2000_2024.parquet
│   ├── national_func_literacy_age_2024.parquet
│   ├── national_ched_disciplines_2010_2020.parquet
│   ├── national_high_ed_bar_foreign_1994_2024.parquet
│   ├── national_prc_licensure_2024.parquet
│   └── national_tvet_sectors_2021_2024.parquet
├── docs/                                     # Official Data Dictionaries & Hackathon Materials
│   ├── DATA_DICTIONARY_SRE.md
│   ├── DATA_DICTIONARY_ARI.md
│   ├── DATA_DICTIONARY_LDRRMF.md
│   ├── DATA_DICTIONARY_SEF.md
│   ├── DATA_DICTIONARY_ENR.md
│   ├── DATA_DICTIONARY_REGION_BASIC_ED.md
│   ├── DATA_DICTIONARY_REGION_LEARNING_LITERACY.md
│   ├── DATA_DICTIONARY_REGION_TVET.md
│   ├── DATA_DICTIONARY_NATIONAL_EDU_FINANCE.md
│   ├── DATA_DICTIONARY_NATIONAL_HIGH_ED_SKILLS.md
│   └── ETHICAL_USE.md
└── requirements.txt                          # Recommended Python dependencies for data analysis

```

---

## 🚀 Getting Started

1. **Clone the repository and install the recommended data science libraries:**

```bash
python3 -m venv .venv
source .venv/bin/activate  # On Windows: .\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt

```

2. **Load the Data (Recommended):**
Each sub-dataset is distributed in `.parquet`, `.csv`, and `.xlsx` formats in `output/`. Use Parquet for high-performance analysis in pandas, polars, or DuckDB:

```python
import pandas as pd

# Dataset 1: BLGF LGU Fiscal Panels
df_sre = pd.read_parquet("output/lgu_finance_1992_2025.parquet")
df_sef = pd.read_parquet("output/lgu_sef_2009_2025.parquet")

# Dataset 2: PSA Education & Manpower Panels
df_ed = pd.read_parquet("output/region_basic_ed_2004_2023.parquet")
df_lit = pd.read_parquet("output/region_learning_literacy_2013_2024.parquet")
df_tvet = pd.read_parquet("output/region_tvet_2016_2024.parquet")

```

3. **Review Critical Data Dictionary Caveats Before Modeling:**

* **Summary Row Filtering (`is_national_total` / `is_total`):** All PSA Education panels include national/category summary rows (`region == "PHL"` with `is_national_total == 1`, or `is_total == 1` in discipline/sector/profession tables). Always filter `is_national_total == 0` (and `is_special_channel == 0` in `region_tvet`) before computing regional aggregations.
* **Long/Sparse Stacking (`SEF` & `ENRD`):** Both BLGF datasets stack multiple source sheets vertically. Always filter by `source_sheet` (e.g., `Income` vs. `Expenditures` in SEF) before aggregating, and avoid blanket `.dropna()` calls.
* **Unit Scaling (`ARI` vs. `SRE` & PSA Currency Scales):** `ARI` values are stored in raw nominal pesos despite `"In Php Million"` title headers, whereas `SRE` units vary across eras (`source_units`). In `national_edu_finance`, public budgets (`budget_*_k_php`) are in **thousands of PhP** while household education outlays (`fam_edu_exp_total_m_php`) are in **millions of PhP**.
* **Structural Breaks:** Account for the 2022 IRA-to-NTA transition (Mandanas-Garcia ruling), the 2025 `ARI` taxonomy expansion, the 2016–2017 K–12 Senior High School rollout, the 2019 DBM cash-budgeting shift (`Table 10.27`), and the 2024 FLEMMS functional literacy methodological revision (`Tables 10.13–10.15`).

---

## ⚖️ Ethical and Responsible Use

* All data here is aggregated at the LGU, regional, or national level and represents public sector information.
* Interpret results responsibly and avoid making allegations of wrongdoing against specific individuals, schools, or LGUs.
* When building predictive or scoring tools (e.g., "Fiscal Stress", "Learning Poverty Risk", or "Corruption Vulnerability"), the **decision rules** (weights, thresholds, baselines) must be transparently published alongside the tool.
* Please see `docs/ETHICAL_USE.md` for full guidelines.

---

## 📚 Sources & Citation

* **Dataset 1 (BLGF):** Derived from official publications of the **Bureau of Local Government Finance (BLGF)** via the eSRE, LIFT System, and ENRD Management Tool (`https://blgf.gov.ph/lgu-fiscal-data/`).
* **Dataset 2 (PSA Education):** Derived from the **Philippine Statistics Authority (PSA)** *Philippine Statistical Yearbook, Chapter 10: Education and Manpower Development* via OpenSTAT (`https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C10/?tablelist=true`).
* **Dataset 3 (PSA Health):** Derived from the **Philippine Statistics Authority (PSA)** *Philippine Statistical Yearbook, Chapter 9: Vital, Health and Nutrition Statistics* via OpenSTAT (`https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C09/?tablelist=true`).

When using these datasets in hackathon outputs or research, please cite:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *[Dataset Name] Panel Dataset* `[filename.parquet]`. Derived from the [Bureau of Local Government Finance (BLGF) / Philippine Statistics Authority (PSA)].

---

## 📞 Contact

**UP-NCPAG / GRIT Labs**

For questions regarding the datasets or hackathon mechanics, please contact the ICARE 2026 Organizing Committee.
