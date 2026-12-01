# ICARE 2026 POLICY HACKATHON — OPEN DATA REPOSITORY
**Theme:** Decision Support Systems: Transforming Complex Data into Actionable Policy Tools

Welcome to the official open data repository for the **ICARE 2026 Policy Hackathon**. This repository houses curated, cleaned, and consolidated datasets designed to help participants build automated, evidence-based decision-support tools for policymakers.

*Note: This repository is a living document. We are actively adding new datasets in the run-up to the hackathon. Check back regularly for updates.*

---

## 📊 Included Datasets

### Dataset 1: LGU Fiscal, Disaster, and Education Data (BLGF)
*Status: ✅ Fully Consolidated and Documented*

This dataset consolidates 5 distinct Bureau of Local Government Finance (BLGF) data streams into analysis-ready panels. All datasets share a common `lgu_key` and `fiscal_year` to allow for robust cross-dataset joins. 

| Sub-Dataset | Coverage | Primary Focus |
| :--- | :--- | :--- |
| **1. SRE** (Statement of Receipts and Expenditures) | 1992–2024 | Comprehensive LGU revenues, expenditures (by sector), and fund balance. |
| **2. ARI** (Annual Regular Income) | 2009–2024 | Local revenue effort, NTA/IRA dependency, and fiscal autonomy trajectories. |
| **3. LDRRMF** (Local Disaster Risk Reduction & Mgmt Fund) | 2018–2024 | 70% Pre-disaster mitigation vs. 30% Quick Response Fund (QRF) utilization. |
| **4. SEF** (Special Education Fund) | 2009–2024 | 1% RPT collections for education and breakdown of school-level expenditures. |
| **5. ENRD** (Environment & Natural Resources Data) | 2018–2022 | Extractive industry payments and national wealth shares for mining/quarrying LGUs. |

👉 *See `docs/` for the official Data Dictionary of each sub-dataset.*

### Dataset 2: [Coming Soon]
*Status: ⏳ Under Collection / Cleaning*

### Dataset 3: [Coming Soon]
*Status: ⏳ Under Collection / Cleaning*

---

## 🛠️ Decision Support Applications (The 2026 Goal)

The core objective of the ICARE 2026 Hackathon is to move beyond descriptive analysis and build **Decision Support Tools**. Participants are challenged to use these datasets to build concrete artifacts—scorecards, early-warning flags, index rankings, and peer-comparison engines.

Depending on the datasets you choose to combine, you can build:
*   **Fiscal Autonomy Scorecards:** Classify LGUs by structural dependence on national transfers (Dataset 1).
*   **Disaster Fund Readiness Trackers:** Flag LGUs with frozen Quick Response Funds (Dataset 1).
*   **Education Spending Quality Indexes:** Evaluate if local school boards are spending on admin overhead vs. classrooms (Dataset 1).
*   **Corruption Vulnerability Matrices:** Join fiscal data with infrastructure projects to flag anomalous spending (Dataset 1 + Dataset 2).
*   **Election-Cycle Fiscal Monitors:** Combine fiscal expenditures with electoral competition metrics (Dataset 1 + Dataset 3).

---

## 📂 Repository Structure

```text
├── data/
│   ├── LGF/                  # Dataset 1: BLGF Raw Files (SRE, ARI, LDRRMF, SEF, ENR)
│   └── [Upcoming]/           # Future datasets (COMELEC, DPWH, etc.)
├── scripts/                  # Python pipelines to inspect, clean, and consolidate data
│   ├── consolidate_LGF.py    # (and specific scripts for ARI, SEF, etc.)
│   └── build_tidy_panel.py   # Scripts to merge datasets
├── output/                   # Consolidated datasets (CSV, Parquet, XLSX)
│   ├── lgu_finance_1992_2024.parquet
│   └── ...
├── docs/                     # Official Data Dictionaries & Hackathon Materials
│   ├── LGF_data_dictionary.md
│   └── ETHICAL_USE.md
└── requirements.txt          # Python dependencies
```

## 🚀 Getting Started

1. **Clone the repository and set up the environment:**
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate  # On Windows: .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   ```

2. **Load the Data (Recommended):**
   We strongly recommend using the Parquet files for high-performance analysis in pandas, polars, or DuckDB.
   ```python
   import pandas as pd
   # Load the main SRE panel
   df_sre = pd.read_parquet("output/lgu_finance_1992_2024.parquet")
   ```

3. **Read the Dictionaries:**
   Before building tools, please read the specific Data Dictionary in the `docs/` folder to understand known gaps (e.g., missing FY2021 in ENR, missing FY2023 in LDRRMF) and unit scales.

## ⚖️ Ethical and Responsible Use

*   All data here is aggregated at the LGU level and represents public sector information.
*   Interpret results responsibly and avoid making allegations of wrongdoing against specific individuals or LGUs. 
*   When building predictive or scoring tools (e.g., "Fiscal Stress" or "Corruption Vulnerability"), the **decision rules** (weights, thresholds, baselines) must be transparently published alongside the tool.
*   Please see `docs/ETHICAL_USE.md` for full guidelines.

## 📞 Contact

**UP-NCPAG / GRIT Labs**  
For questions regarding the datasets, consolidation pipeline, or hackathon mechanics, please contact the ICARE 2026 Organizing Committee.
```
