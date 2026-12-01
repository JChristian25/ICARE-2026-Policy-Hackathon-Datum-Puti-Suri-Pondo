# LGU SPECIAL EDUCATION FUND (SEF) PANEL (2009–2025)
## Official Data Dictionary

| Metadata | Details |
| :--- | :--- |
| **Dataset Name** | `lgu_sef_2009_2025` |
| **Version** | 2.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Bureau of Local Government Finance (BLGF), LGU Integrated Financial Tools (LIFT) System |
| **Coverage** | Fiscal Years 2009–2025 (17 annual files) |
| **Unit of Observation** | Local Government Unit (LGU) × Fiscal Year |
| **Dimensions** | 57,848 rows × 24 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
|---|---|---|
| Parquet | `lgu_sef_2009_2025.parquet` | **Primary analytical file** |
| CSV | `lgu_sef_2009_2025.csv` | Inspection, Excel fallback |
| Excel | `lgu_sef_2009_2025.xlsx` | Reporting to non-technical reviewers |

---

## 2. DATASET SCOPE & STRUCTURE

The **Special Education Fund (SEF)** consists of monies and resources generated from a **1% tax on the assessed value of real property** (in addition to the basic RPT). By law (Local Government Code of 1991), this fund is strictly dedicated to local school boards to finance the operation of public schools, teacher salaries, and educational facilities.

**The "Long" Format:**
The source BLGF workbooks contain **two separate data sheets** per file: `Income` and `Expenditures`. The consolidation pipeline stacks these vertically. Therefore:
1. You **must** filter or group by the `source_sheet` column.
2. A row from the `Income` sheet will have `NaN` for all `Expenditures | ...` columns, and vice-versa.

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Raw column | Data Type | Description |
|---|---|---|---|
| `fiscal_year` | `fiscal_year` | Integer | 2009–2025 |
| `source_file` | `source_file` | String | e.g., `FY2025-SEF-Income-and-Expenditures.xlsx` |
| `source_sheet` | `source_sheet` | String | `Income` or `Expenditures` |
| `source_units` | `source_units` | String | Consistently `PHP` (Raw Nominal Pesos) |

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

| Canonical code | Raw column | Data Type | Example |
|---|---|---|---|
| `region` | `Region` | String | `"CAR"`, `"Region X"` |
| `province` | `Province` | String | `"Benguet"`, `"Palawan"` |
| `lgu` | `LGU Name` | String | `"Itogon"`, `"Pasig City"` |
| `lgutype` | `LGU Type` | String | `"Province"`, `"City"`, `"Municipality"` |

---

## 5. CANONICAL FISCAL VARIABLES

The dataset has clean column names prefixed by their source sheet.

### 5.1 Income (`source_sheet == "Income"`)
| Canonical code | Raw column | Description |
|---|---|---|
| `rpt_sef` | `Income \| RPT Collections (SEF)` | 1% Real Property Tax collection for SEF |

### 5.2 Expenditures (`source_sheet == "Expenditures"`)
The expenditures are broken down by office/level (the hierarchy below is preserved in the raw columns).

| Canonical code | Raw column | Description |
|---|---|---|
| `exp_gen_admin` | `Expenditures \| General Administration` | Administrative overhead |
| `exp_edu_subsid` | `Expenditures \| Education Subsidiary Services` | Support services |
| `exp_elem` | `Expenditures \| Elementary School` | Elementary education |
| `exp_sec` | `Expenditures \| Secondary School` | Secondary education |
| `exp_voc` | `Expenditures \| Vocational/Technical School` | Vocational training |
| `exp_uni` | `Expenditures \| University/College Education School` | Higher education |
| `exp_adult` | `Expenditures \| Adult Education` | Adult learning programs |
| `exp_sports` | `Expenditures \| Sports` | Sports programs |
| `exp_culture` | `Expenditures \| Culture` | Cultural programs |

> **Note:** The full set of expenditure columns can be retrieved by filtering `source_sheet == "Expenditures"`. Every column after the geographic identifiers represents a specific school level or program.

---

## 6. UNITS AND SCALING

Source title blocks declare: `"Amounts In Php"`.
**Interpretation:** Raw nominal pesos. (e.g., Abra's 2009 RPT SEF is `2,388,178.5`, meaning PHP 2.38 million).
Do **not** multiply by 1,000,000.

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

| Year | File exists? | Notes |
|---|---|---|
| 2009–2019 | ✅ | Consistent structure. File sizes ~210–220 KB. |
| 2020–2023 | ✅ | File sizes jump to ~326 KB due to broader LGU coverage (more municipalities reporting). Columns are structurally identical. |
| 2024 | ✅ | ~300 KB. |
| 2025 | ✅ | **Newly added.** Standard layout. |
| **Missing** | ❌ | No missing years. Full 2009–2025 coverage. |

---

## 8. PANEL KEYS

Construct the standard composite key for merging with SRE, ARI, ENR, and LDRRMF:

```python
import re

def norm_name(s):
    s = str(s).lower().strip()
    s = s.replace("city of ", "").replace("municipality of ", "")
    s = s.replace("sto.", "santo").replace("sta.", "santa")
    s = re.sub(r"[^a-z0-9 ]", "", s)
    return re.sub(r"\s+", " ", s).strip()

df["lgu_norm"]      = df["LGU Name"].map(norm_name)
df["province_norm"] = df["Province"].map(norm_name)
df["lgu_key"]       = df["province_norm"] + "::" + df["lgu_norm"]
```

---

## 9. DERIVED VARIABLES (Recommended)

Because the data is split by `Income` and `Expenditures`, the tidy step requires pivoting the data.

### 9.1 Aggregating Expenditures
For each LGU-year, sum the individual expenditure columns to get the total SEF spending:
```python
# Filter only expenditure rows
exp = df[df["source_sheet"] == "Expenditures"].copy()

# Sum all columns that start with 'Expenditures |'
exp_cols = [c for c in exp.columns if str(c).startswith("Expenditures |")]
exp["total_sef_spending"] = exp[exp_cols].sum(axis=1, skipna=True)
```

### 9.2 Utilization Rate
| Canonical code | Formula | Interpretation |
|---|---|---|
| `sef_utilization` | `total_sef_spending / rpt_sef` | What proportion of the 1% RPT collection was actually spent? |

### 9.3 Compliance Flags
| Canonical code | Definition |
|---|---|
| `zero_income` | 1 if `rpt_sef == 0` |
| `unspent_funds` | `rpt_sef - total_sef_spending` |
| `admin_heavy` | 1 if `exp_gen_admin > 0.20 * total_sef_spending` (Admin overhead > 20%) |

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
|---|---|---|
| **Sparse Matrix** | Data split across `Income` and `Expenditures` sheets. | Filter by `source_sheet` before analysis. |
| **`NaN` inflation** | Rows from one sheet are `NaN` for the other. | Do not `dropna()` blindly. |
| **Zeroes are meaningful** | Many LGUs report `0` for specific expenditure categories. | Do not impute. Treat `0` as "no budget allocated". |
| **Header indexing** | `Income` data starts row 8; `Expenditures` starts row 9. | Handled by `MIN_NUMERIC_PER_ROW = 1`. |

---

## 11. BUILDING THE CANONICAL TIDY DATASET

```python
import pandas as pd

df = pd.read_parquet("output/lgu_sef_2009_2025.parquet")

# 1. Extract Income
inc = df[df.source_sheet == "Income"].copy()
inc = inc[["fiscal_year", "Region", "Province", "LGU Name", "LGU Type", "Income | RPT Collections (SEF)"]]
inc.columns = ["fiscal_year", "region", "province", "lgu", "lgutype", "rpt_sef"]

# 2. Extract Expenditures and Sum
exp = df[df.source_sheet == "Expenditures"].copy()
exp_cols = [c for c in exp.columns if str(c).startswith("Expenditures |")]
exp["total_spent"] = exp[exp_cols].sum(axis=1, skipna=True)

# 3. Join
tidy = inc.merge(
    exp[["fiscal_year", "Region", "Province", "LGU Name", "total_spent"]],
    on=["fiscal_year", "Region", "Province", "LGU Name"],
    how="outer"
)

# 4. Build keys and utilization
tidy["utilization"] = tidy["total_spent"] / tidy["rpt_sef"]
```

---

## 12. POLICY DECISION SUPPORT APPLICATIONS

The SEF is directly tied to educational outcomes and property tax efficiency.

### 12.1 SEF Utilization & Bottleneck Tracker

**Decision problem.** Are LGUs spending the SEF revenue they collect, or is it accumulating as unspent cash while schools lack resources?

**Tool output.** An **SEF Burn Rate Dashboard**. Flags LGUs where `utilization < 0.5` (spent less than half of collections) or `rpt_sef > 0` but `total_spent == 0`.

**Primary user.** DepEd local school boards, DBM, DILG.

### 12.2 Education Spending Quality Index

**Decision problem.** Is SEF spending skewed toward administrative overhead rather than direct educational delivery (teachers, classrooms)?

**Tool output.** An **Admin Overhead Ratio** (`exp_gen_admin / total_spent`). LGUs in the top quintile of admin overhead are flagged for spending-quality review.

**Primary user.** DepEd, COA, education advocates.

### 12.3 SEF-to-RPT Compliance Analyzer

**Decision problem.** Is the 1% SEF levy being properly assessed and collected relative to the basic RPT?

**Tool output.** A **SEF Yield Gap** calculation (requires joining with the ARI dataset to compare `rpt_sef` to `rpt_gen_fund`). Flags LGUs where the SEF collection is disproportionately low relative to general RPT.

**Primary user.** BLGF, DOF, local assessors.

### 12.4 School Infrastructure Readiness

**Decision problem.** Which LGUs are using SEF primarily for capital outlay (building classrooms) vs. operational expenses?

**Tool output.** A **Capital vs. Operations Profile**. By aggregating specific expenditure categories (e.g., "Elementary School" vs. "General Administration"), it classifies LGUs by their spending orientation.

**Primary user.** DepEd, DPWH, NEDA.

### 12.5 Peer Benchmarking for Local School Boards

**Decision problem.** How does an LGU's SEF spending per school (requires a school count join) compare to its peers?

**Tool output.** A **Peer Comparison Card** using the `lgu_key` and `lgutype` to benchmark SEF collections and utilization against similar LGUs.

**Primary user.** LGU Local School Boards, Regional Development Councils.

---

## 13. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
|---|---|
| Consolidation script | `scripts/consolidate_SEF.py` (v2) |
| Input files | `data/LGF/SEF/raw/FY{2009..2025}-SEF-Income-and-Expenditures.xlsx` |
| Header detection | Hierarchical, prefixed with sheet name (`Income` or `Expenditures`) |
| Data-start detection | First row with ≥1 numeric cell after header block |
| Skipped sheets | `Metadata` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\lgu_sef_2009_2025.* -Algorithm MD5` |

---

## 14. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *LGU Special Education Fund (SEF) Panel Dataset, 2009–2025* [lgu_sef_2009_2025.parquet]. Derived from the Bureau of Local Government Finance (BLGF) LIFT System. https://blgf.gov.ph/lgu-fiscal-data/

---

## 15. VERSION HISTORY

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-01 | Initial release: 16 annual files (2009–2024), Income & Expenditures sheets consolidated. |
| 2.0 | 2026-12-01 | Added FY2025 file. Updated coverage to 2009–2025. Final dataset is 57,848 rows × 24 columns. |

---

**End of Document.**