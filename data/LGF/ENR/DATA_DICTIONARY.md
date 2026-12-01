# LGU ENVIRONMENT AND NATURAL RESOURCES DATA (ENRD) PANEL (2018–2023)
## Official Data Dictionary

| Metadata | Details |
| :--- | :--- |
| **Dataset Name** | `lgu_enr_2018_2023` |
| **Version** | 2.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Bureau of Local Government Finance (BLGF), Environment and Natural Resources Data (ENRD) |
| **Coverage** | Fiscal Years 2018–2023 (6 annual files) |
| **Unit of Observation** | LGU × Fiscal Year × Reporting Sheet |
| **Dimensions** | ~3,000 rows × ~25 columns (Sparse matrix) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
|---|---|---|
| Parquet | `lgu_enr_2018_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `lgu_enr_2018_2023.csv` | Inspection, Excel fallback |
| Excel | `lgu_enr_2018_2023.xlsx` | Reporting to non-technical reviewers |

**Source file inventory:**
```
ENR-FY2018.xlsx, ENR-FY2019.xlsx, ENR-FY2020.xlsx, ENR-FY2021.xlsx, ENR-FY2022.xlsx, ENR-FY2023.xlsx
```

---

## 2. DATASET SCOPE AND STRUCTURE WARNING

> ⚠️ **CRITICAL: This is NOT a general LGU fiscal panel.** 

This dataset is the **ENRD**, a specialized BLGF report tracking **only LGUs with extractive industries** (mining, quarrying, etc.). It monitors the direct payments made to LGUs by extractive industries, their shares from national wealth, and how those funds are utilized. Only ~100 to ~360 LGUs report data per sheet, per year.

**The "Sparse" Long-Format:**
Unlike the SRE or ARI, the raw ENR workbooks contain **5 different data sheets** with completely different column headers (e.g., the "Utilization" sheet has `PS, MOOE, CO`, while the "Shares" sheet has `Amount`). 

During consolidation, these sheets were stacked vertically. Therefore:
1. You **must** filter or group by the `source_sheet` column to analyze specific metrics.
2. **`NaN` is structural.** A row from the "Grants" sheet will naturally have `NaN` for all columns belonging to the "Utilization" sheet.

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Raw column | Data Type | Description |
|---|---|---|---|
| `fiscal_year` | `fiscal_year` | Integer | 2018–2023 |
| `source_file` | `source_file` | String | e.g., `ENR-FY2021.xlsx` |
| `source_sheet` | `source_sheet` | String | The specific metric sheet (see §5) |
| `source_units` | `source_units` | String | Consistently `PHP` (Raw Nominal Pesos) |

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

These columns are shared across all 5 sheets.

| Canonical code | Raw column | Data Type | Example |
|---|---|---|---|
| `region` | `REGION` | String | `"CAR"`, `"Region X"`, `"NCR"` |
| `province` | `PROVINCE` | String | `"Benguet"`, `"Palawan"` |
| `lgu` | `LGU NAME` | String | `"Itogon"`, `"Pasig City"` |
| `lgutype` | `LGU TYPE` | String | `"Province"`, `"City"`, `"Municipality"` |
| `income_class` | `INCOME CLASS` | String | `"1st"`, `"2nd"` (**2020+ only**) |

> **Note on `income_class`:** The 2018 and 2019 files do not contain income class. It was introduced to the report in 2020. This column will be `NaN` for 2018 and 2019 rows.

---

## 5. FISCAL VARIABLES BY `source_sheet`

Because the pipeline prefixes columns with their sheet name to prevent collisions, the raw columns in the Parquet file will look like `General Collections | TOTAL LOCAL COLLECTION` or `Utilization of Collection | PS`.

Here is the breakdown of what exists under each `source_sheet`:

### 5.1 `General Collections`
Local collections derived directly from extractive industries.
| Metric | Description | Coverage |
|---|---|---|
| `GENERAL COLLECTION` / `TOTAL LOCAL COLLECTION` | Total local collection from extractive industries | 2018–2023 |
| `GENERAL COLLECTION (Advance Payment)` | Advance payments received | **2022+ only** |

### 5.2 `Shares from National Wealth`
The LGU's mandated statutory share from the national government's extraction revenues.
| Metric | Description | Coverage |
|---|---|---|
| `SHARES FROM NATIONAL WEALTH` / `Amount` | LGU's share from national wealth | 2018–2023 |

### 5.3 `Utilization of Collection`
How the LGU spent the funds collected in §5.1 and §5.2.
| Metric | Description | Coverage |
|---|---|---|
| `PERSONAL SERVICES` / `PS` | Salaries and wages | 2018–2023 |
| `MAINTENANCE AND OTHER OPERATING EXPENSES` / `MOOE` | Operations | 2018–2023 |
| `CAPITAL OUTLAY` / `CO` | Capital projects | 2018–2023 |
| `TOTAL` / `Total Amount Used` | Total utilization | 2018–2023 |

### 5.4 `Grants and Donations`
External funding received by the LGU related to environmental/extractive programs.
| Metric | Description | Coverage |
|---|---|---|
| `AMOUNT OF CASH DONATIONS` | Cash grants | 2018–2020 only |
| `AMOUNT OF IN KIND DONATIONS` | In-kind grants | 2018–2020 only |
| `TOTAL AMOUNT OF DONATIONS` / `Amount` | Total donations | 2018–2023 |

### 5.5 `Corporate Programs and Projects`
Direct costs of corporate projects funded by these collections.
| Metric | Description | Coverage |
|---|---|---|
| `TOTAL COST OF PROJECTS` / `Total Cost of Project` | Cost of projects | 2018–2023 |

---

## 6. UNITS AND SCALING

Source title blocks declare: `"In Php0.00"`.

**Interpretation:** Values are in **raw nominal pesos**. 
*   *Example:* Benguet's 2018 National Wealth Share is listed as `19,455,837.13`. This means PHP 19.4 million. 
*   Do **not** multiply by 1,000,000. Deflation to real pesos requires an official CPI series (PSA).

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

| Year | File exists? | Notes |
|---|---|---|
| 2018 | ✅ | Standard layout. |
| 2019 | ✅ | Standard layout. |
| 2020 | ✅ | Added `INCOME CLASS` column. Contains a hidden concatenated column A (dropped during consolidation). |
| 2021 | ✅ | **Newly added.** Follows the 2020 structure (includes Income Class). |
| 2022 | ✅ | Drops cash/in-kind donation split. Adds "Advance Payment" to General Collections. Region labels updated (e.g., BARMM instead of ARMM). |
| 2023 | ✅ | **Newly added.** Follows the 2022 structural layout. |

---

## 8. PANEL KEYS & CROSS-LINKING

To link ENR to the SRE or ARI panels, use the standard `lgu_key`:

```python
import re

def norm_name(s):
    s = str(s).lower().strip()
    s = s.replace("city of ", "").replace("municipality of ", "")
    s = s.replace("sto.", "santo").replace("sta.", "santa")
    s = re.sub(r"[^a-z0-9 ]", "", s)
    return re.sub(r"\s+", " ", s).strip()

df["lgu_norm"]      = df["lgu"].map(norm_name)
df["province_norm"] = df["province"].map(norm_name)
df["lgu_key"]       = df["province_norm"] + "::" + df["lgu_norm"]
```

> **Join Warning:** Because this dataset only includes LGUs with extractive industries, an inner join with the SRE/ARI panels will **drop ~80% of the LGUs**. If you join ENR to SRE, you are explicitly filtering your analysis down to mining/extractive LGUs.

---

## 9. DERIVED VARIABLES (Recommended)

To analyze this dataset, you will likely want to pivot it or derive utilization rates. 

### 9.1 Utilization Ratios
Filter `df[df.source_sheet == "Utilization of Collection"]` first, then calculate:
| Canonical code | Formula | Interpretation |
|---|---|---|
| `util_rate` | `Total Amount Used / General Collection` | What % of local collections were spent? |
| `ps_share` | `PS / Total Amount Used` | Share of utilization going to salaries |
| `co_share` | `CO / Total Amount Used` | Share of utilization going to capital projects (infrastructure) |

### 9.2 Compliance Flags
| Canonical code | Definition |
|---|---|
| `has_wealth_share` | 1 if `Shares from National Wealth` > 0 |
| `unspent_funds` | `General Collection + National Wealth Share - Total Amount Used` |

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
|---|---|---|
| **Sparse Matrix** | 5 sheets stacked vertically | Always filter by `source_sheet` before aggregating. |
| **`NaN` inflation** | A row from one sheet will be `NaN` for all other sheets' columns. | Do not run blanket `dropna()`. It will delete the whole dataset. |
| **Hidden column A** | 2020, 2021, and 2022 files contain a mashed string of Province+LGU in Column A. | Dropped by the pipeline. |
| **Inconsistent labels** | "Shares from National Wealth" vs "Share from National Wealth". | The pipeline prefixes columns, so both exist, but map carefully. |
| **Trailing NOTE rows** | Some sheets end with a `NOTE:` text row. | Dropped by the pipeline based on empty `LGU NAME`. |
| **Corporate double counting** | `Corporate Programs and Projects` might overlap with `Utilization`. | Treat as distinct reporting streams unless verified with BLGF. |

---

## 11. BUILDING THE CANONICAL TIDY DATASET

Because the metrics are spread across different sheets, the tidy strategy is to **split, clean, and re-join** by `lgu_key` and `fiscal_year`.

```python
import pandas as pd

df = pd.read_parquet("output/lgu_enr_2018_2023.parquet")

# 1. Extract the sheets
gen = df[df.source_sheet.str.contains("General Collection")].copy()
wealth = df[df.source_sheet.str.contains("Shares from National Wealth")].copy()
util = df[df.source_sheet.str.contains("Utilization")].copy()

# 2. Example: Clean Utilization
util["ps"] = util["Utilization of Collection | PS"] # (match your exact raw name)
util["mooe"] = util["Utilization of Collection | MOOE"]
util["co"] = util["Utilization of Collection | CO"]
util["total_used"] = util["Utilization of Collection | Total"]

# 3. Build keys and join
# ... (build lgu_key per §8) ...
# tidy_enr = gen[['lgu_key', 'fiscal_year', 'General Collection | GENERAL COLLECTION']]
# tidy_enr = tidy_enr.merge(util[['lgu_key', 'fiscal_year', 'total_used']], on=['lgu_key', 'fiscal_year'], how='outer')
```

---

## 12. POLICY DECISION SUPPORT APPLICATIONS

Because this dataset is restricted to extractive-industry LGUs, its policy applications are highly specific to **fiscal transparency, decentralization of wealth, and environmental governance.**

### 12.1 Extractive Revenue Transparency Tracker

**Decision problem:** Are LGUs hosting mining and quarrying operations actually collecting and disclosing the direct payments mandated by the Local Government Code (LGC) and the Mining Act?

**Tool output:** A **Disclosure Scorecard** for extractive LGUs, flagging those that report `National Wealth Shares = 0` despite hosting active mines. Includes a regional heatmap of disclosure compliance.

**Primary user:** Extractive Industries Transparency Initiative (EITI) Philippines; DENR; Bantay Kita (civil society).

### 12.2 Wealth Share Utilization Audit

**Decision problem.** Are LGUs using their national wealth shares to build long-term capital (infrastructure) or just funding salaries?

**Tool output.** A **Utilization Profile** per LGU. LGUs where `PS / Total Amount Used > 50%` are flagged as "Administratively Dependent" (using mining wealth for payroll rather than development).

**Primary user.** DILG, DBM, COA, host community advocacy groups.

### 12.3 Unspent Extractive Funds Alert

**Decision problem.** Which LGUs are hoarding their mining revenues instead of spending them on services?

**Tool output.** An **Underspending Index** calculating `(General Collection + Wealth Share) - Total Amount Used`. A "Red Flag" list of LGUs with high unspent balances, indicating potential bottlenecks in LGU procurement or budgeting.

**Primary user.** BLGF regional offices, DBM.

### 12.4 Extractive LGU Peer Benchmarking

**Decision problem.** How does an LGU's revenue from mining compare to its peers with similar income classes or regional profiles?

**Tool output.** A **Revenue Yield Matrix** comparing the ratio of `Mining Collections` to `Total LGU Revenue` (requires joining with ARI). Identifies LGUs that are over-reliant on extractive revenues.

**Primary user.** Regional Development Councils (RDCs), LGU Leagues, NEDA.

### 12.5 Mandanas-Garcia Impact Analysis (Extractive Subset)

**Decision problem.** Did the 2022 shift to the National Tax Allotment (NTA) change the flow of national wealth shares to extractive LGUs?

**Tool output.** A pre/post 2022 comparison of `Shares from National Wealth` against `General Collections`. Highlights whether LGUs became more reliant on national transfers versus direct corporate payments.

**Primary user.** DOF, Congress, Academe.

---

## 13. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
|---|---|
| Consolidation script | `scripts/consolidate_ENR.py` (v2) |
| Input files | `data/LGF/ENR/raw/ENR-FY{2018..2023}.xlsx` |
| Header detection | Hierarchical, prefixed with sheet name |
| Data-start detection | First row with ≥1 numeric cell after header |
| Skipped sheets | `Metadata` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\lgu_enr_2018_2023.* -Algorithm MD5` |

---

## 14. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *LGU Environment and Natural Resources Data (ENRD) Panel Dataset, 2018–2023* [lgu_enr_2018_2023.parquet]. Derived from the Bureau of Local Government Finance (BLGF) ENRD Management Tool. https://blgf.gov.ph/lgu-fiscal-data/

---

## 15. VERSION HISTORY

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-01 | Initial release: 4 annual files (2018–2020, 2022), sparse matrix consolidation, 5 sub-sheets. |
| 2.0 | 2026-12-01 | Added FY2021 and FY2023 files. Updated coverage to 2018–2023. Removed "Missing 2021" warnings. |

---

**End of Document.**