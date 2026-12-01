# ICARE 2026 POLICY HACKATHON — OPEN DATA REPOSITORY

**Theme:** Decision Support Systems: Transforming Complex Data into Actionable Policy Tools

Welcome to the official open data repository for the **ICARE 2026 Policy Hackathon**. This repository houses curated, cleaned, and consolidated datasets designed to help participants build automated, evidence-based decision-support tools for policymakers.

*Note: This repository is a living document. We are actively adding new datasets in the run-up to the hackathon. Check back regularly for updates.*

---

## 📊 Included Datasets

### Dataset 1: LGU Fiscal, Disaster, and Education Data (BLGF)

*Status: ✅ Fully Consolidated and Documented (v2.0)*

This dataset consolidates 5 distinct Bureau of Local Government Finance (BLGF) data streams into analysis-ready panels. All datasets share a normalized composite `lgu_key` (`province_norm::lgu_norm`) and `fiscal_year` to allow for robust cross-dataset joins. *(Note: FY 2025 figures are preliminary and subject to BLGF audit.)*

| Sub-Dataset | File Prefix (`output/`) | Coverage | Dimensions | Primary Focus |
| --- | --- | --- | --- | --- |
| **1. SRE** (Statement of Receipts & Expenditures) | `lgu_finance_1992_2025` | 1992–2025 | 57,826 × 112 | Comprehensive LGU revenues, expenditures (by sector), and fund balances. |
| **2. ARI** (Annual Regular Income) | `lgu_ari_2009_2025` | 2009–2025 | 29,107 × 37 | Local revenue effort, IRA/NTA dependency, and 2025 expanded national tax shares. |
| **3. LDRRMF** (Local Disaster Risk Reduction & Mgmt Fund) | `lgu_ldrrmf_2018_2025` | 2018–2025 | 13,150 × 16 | Appropriations and expenditures across the 70% mitigation fund and 30% Quick Response Fund (QRF). |
| **4. SEF** (Special Education Fund) | `lgu_sef_2009_2025` | 2009–2025 | 57,848 × 24 | 1% RPT collections for education and school-level/program expenditure breakdowns. |
| **5. ENRD** (Environment & Natural Resources Data) | `lgu_enr_2018_2023` | 2018–2023 | ~3,000 × ~25 | Extractive industry payments, national wealth shares, and fund utilization for mining/quarrying LGUs. |

👉 *See the `docs/` folder for the official Data Dictionary of each sub-dataset before running any analysis.*

### Dataset 2: [Coming Soon]

*Status: ⏳ Under Collection / Cleaning*

### Dataset 3: [Coming Soon]

*Status: ⏳ Under Collection / Cleaning*

---

## 🛠️ Decision Support Applications (The 2026 Goal)

The core objective of the ICARE 2026 Hackathon is to move beyond descriptive analysis and build **Decision Support Tools**. Participants are challenged to use these datasets to build concrete artifacts—scorecards, early-warning flags, index rankings, and peer-comparison engines.

Depending on the datasets you choose to combine, you can build:

* **Fiscal Autonomy & Mandanas-Garcia Scorecards:** Classify LGUs by structural dependence on national transfers and evaluate pre/post-2022 NTA shifts (`ARI` + `SRE`).
* **Disaster Fund Readiness & Compliance Trackers:** Flag LGUs with frozen Quick Response Funds, underutilized mitigation budgets, or below-5% statutory allocations (`LDRRMF` + `ARI`/`SRE`).
* **Education Spending Quality Indexes:** Evaluate SEF burn rates, administrative overhead ratios, and 1% RPT yield gaps (`SEF` + `ARI`).
* **Extractive Revenue Transparency & Utilization Audits:** Track national wealth share disclosures and flag unspent or payroll-heavy mining funds (`ENRD` + `ARI`).
* **Corruption Vulnerability & Election-Cycle Monitors:** Combine fiscal expenditures with infrastructure projects or electoral metrics (`Dataset 1` + `Future Datasets`).

---

## 📂 Repository Structure

```text
├── data/
│   ├── LGF/                      # Dataset 1: Raw BLGF Excel Files (SRE, ARI, LDRRMF, SEF, ENR)
│   └── [Upcoming]/               # Future raw datasets (COMELEC, DPWH, etc.)
├── output/                       # Analysis-ready consolidated datasets (Parquet, CSV, XLSX)
│   ├── lgu_finance_1992_2025.parquet
│   ├── lgu_ari_2009_2025.parquet
│   ├── lgu_ldrrmf_2018_2025.parquet
│   ├── lgu_sef_2009_2025.parquet
│   └── lgu_enr_2018_2023.parquet
├── docs/                         # Official Data Dictionaries & Hackathon Materials
│   ├── DATA_DICTIONARY_SRE.md
│   ├── DATA_DICTIONARY_ARI.md
│   ├── DATA_DICTIONARY_LDRRMF.md
│   ├── DATA_DICTIONARY_SEF.md
│   ├── DATA_DICTIONARY_ENR.md
│   └── ETHICAL_USE.md
└── requirements.txt              # Recommended Python dependencies for data analysis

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

# Load the main SRE and ARI panels
df_sre = pd.read_parquet("output/lgu_finance_1992_2025.parquet")
df_ari = pd.read_parquet("output/lgu_ari_2009_2025.parquet")

```


3. **Review Critical Data Dictionary Caveats Before Modeling:**
* **Long/Sparse Stacking (`SEF` & `ENRD`):** Both datasets stack multiple source sheets vertically. Always filter by `source_sheet` (e.g., `Income` vs. `Expenditures` in SEF) before aggregating, and avoid blanket `.dropna()` calls.
* **Unit Scaling (`ARI` vs. `SRE`):** `ARI` values are stored in raw nominal pesos despite `"In Php Million"` title headers, whereas `SRE` units vary across eras (`source_units`). Always verify scales per the data dictionaries before pooling or joining.
* **Structural Breaks:** Account for the 2022 IRA-to-NTA transition (Mandanas-Garcia ruling), the 2025 `ARI` taxonomy expansion for "Other Shares from National Tax", and the selective LGU coverage in `ENRD` (mining/quarrying LGUs only).



---

## ⚖️ Ethical and Responsible Use

* All data here is aggregated at the LGU level and represents public sector information.
* Interpret results responsibly and avoid making allegations of wrongdoing against specific individuals or LGUs.
* When building predictive or scoring tools (e.g., "Fiscal Stress" or "Corruption Vulnerability"), the **decision rules** (weights, thresholds, baselines) must be transparently published alongside the tool.
* Please see `docs/ETHICAL_USE.md` for full guidelines.

---

## 📚 Sources & Citation

All sub-datasets in Dataset 1 are derived from official publications of the **Bureau of Local Government Finance (BLGF)** via the eSRE, LIFT System, and ENRD Management Tool (`[https://blgf.gov.ph/lgu-fiscal-data/](https://blgf.gov.ph/lgu-fiscal-data/)`).

When using these datasets in hackathon outputs or research, please cite:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *[Dataset Name] Panel Dataset* `[filename.parquet]`. Derived from the Bureau of Local Government Finance (BLGF). [https://blgf.gov.ph/lgu-fiscal-data/](https://blgf.gov.ph/lgu-fiscal-data/)

---

## 📞 Contact

**UP-NCPAG / GRIT Labs**

For questions regarding the datasets or hackathon mechanics, please contact the ICARE 2026 Organizing Committee.
