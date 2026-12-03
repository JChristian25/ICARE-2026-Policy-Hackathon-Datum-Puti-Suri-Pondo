# LGU LOCAL DISASTER RISK REDUCTION AND MANAGEMENT FUND (LDRRMF) PANEL (2018–2025)
## Official Data Dictionary

| Metadata | Details |
| :--- | :--- |
| **Dataset Name** | `lgu_ldrrmf_2018_2025` |
| **Version** | 2.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Bureau of Local Government Finance (BLGF), LGU Integrated Financial Tools (LIFT) System |
| **Coverage** | Fiscal Years 2018–2025 (8 annual files) |
| **Unit of Observation** | Local Government Unit (LGU) × Fiscal Year |
| **Dimensions** | 13,150 rows × 16 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
|---|---|---|
| Parquet | `lgu_ldrrmf_2018_2025.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `lgu_ldrrmf_2018_2025.csv` | Inspection, Excel fallback |
| Excel | `lgu_ldrrmf_2018_2025.xlsx` | Reporting to non-technical reviewers |

**Source file inventory:**
```
FY2018-LDRRMF-by-LGU.xlsx
FY2019-LDRRMF-by-LGU.xlsx
FY2020-LDRRMF-by-LGU.xlsx
FY2021-LDRRMF-by-LGU.xlsx
FY2022-LDRRMF-by-LGU.xlsx
FY2023-LDRRMF-by-LGU.xlsx
FY2024-LDRRMF-by-LGU.xlsx
FY2025-LDRRMF-by-LGU.xlsx
```

---

## 2. DATASET SCOPE

The **LDRRMF** is mandated by Republic Act No. 10121 (Philippine Disaster Risk Reduction and Management Act of 2010). LGUs are required to set aside at least **five percent (5%)** of their estimated revenue from regular sources to support disaster risk management activities. 

The dataset tracks the **Budget Appropriation** (the amount programmed/allocated) and the **Expenditures** (the amount actually spent) for two distinct purposes:
1. **70% LDRRMF:** Allocated for disaster prevention, mitigation, preparedness, response, rehabilitation, and recovery (pre-disaster activities, equipment, training, etc.).
2. **30% QRF (Quick Response Fund):** A lump-sum allocation for immediate relief and recovery during and after a disaster.

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Raw column | Data Type | Description |
|---|---|---|---|
| `fiscal_year` | `fiscal_year` | Integer | 2018–2025 |
| `source_file` | `source_file` | String | e.g., `FY2021-LDRRMF-by-LGU.xlsx` |
| `source_sheet` | `source_sheet` | String | `FY2018 LDRRMF`, `By LGU`, `FY2025` |
| `source_units` | `source_units` | String | Consistently `PHP` (Raw Nominal Pesos) |

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

Geography is identified by name strings. 

| Canonical code | Raw column | Data Type | Description | Example |
|---|---|---|---|---|
| `region` | `REGION` | String | Administrative region | `"CAR"`, `"Region I"` |
| `province` | `PROVINCE` | String | Province name | `"Abra"`, `"Laguna"` |
| `lgu` | `LGU NAME` | String | City or municipality name | `"Abra"`, `"Quezon City"` |
| `lgutype` | `LGU TYPE` / `LGU CODE` | String | Administrative classification | `"Province"`, `"City"`, `"Municipality"` |

> **Header Anomaly (2021):** In the FY2021 file, the column is mislabeled as `LGU CODE` in the raw Excel sheet, but the values inside are actually the LGU Type (e.g., "Province"). The consolidated dataset maps this to `LGU CODE | ...` based on the header. When building the tidy file, map both `LGU TYPE` and `LGU CODE` to `lgutype`.

---

## 5. CANONICAL FISCAL VARIABLES

The dataset has a clean structure with 6 numeric columns, representing the 2-tier appropriation and expenditure for the 70% and 30% splits.

### 5.1 70% LDRRMF (Pre-Disaster & Mitigation)
| Canonical code | Raw column (Leaf) | Description |
|---|---|---|
| `app_70` | `Budget Appropriation` | Allocated budget for 70% LDRRMF |
| `exp_70` | `Expenditures` | Actual spending for 70% LDRRMF |

### 5.2 30% Quick Response Fund (QRF)
| Canonical code | Raw column (Leaf) | Description |
|---|---|---|
| `app_30` | `Budget Appropriation` | Allocated budget for 30% QRF |
| `exp_30` | `Expenditures` | Actual spending for 30% QRF |

### 5.3 Totals
| Canonical code | Raw column (Leaf) | Description |
|---|---|---|
| `app_total` | `Budget Appropriation` | Total LDRRMF Allocation (`app_70 + app_30`) |
| `exp_total` | `Expenditures` | Total LDRRMF Spent (`exp_70 + exp_30`) |

> **Identity Checks (Should hold row-wise):**
> `app_total = app_70 + app_30`
> `exp_total = exp_70 + exp_30`

---

## 6. UNITS AND SCALING

Source title blocks declare: `"In Php"` (or `"Amounts In Php"`).
**Interpretation:** Raw nominal pesos. (e.g., Abra's 2018 Total LDRRMF Budget is `53,396,761.03`, meaning PHP 53.4 million). 
Do **not** multiply by 1,000,000.

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

| Year | File exists? | Notes |
|---|---|---|
| 2018 | ✅ | Standard layout. |
| 2019 | ✅ | Standard layout. |
| 2020 | ✅ | Column order changed: `LGU TYPE` appears before `REGION`. |
| 2021 | ✅ | `LGU TYPE` header mislabeled as `LGU CODE`. |
| 2022 | ✅ | Column order changed: `LGU TYPE` before `REGION`. |
| 2023 | ✅ | **Newly added.** Follows the standard layout (`REGION` first). |
| 2024 | ✅ | Reverted to standard layout (`REGION` first). |
| 2025 | ✅ | **Newly added.** Follows the standard layout. |

---

## 8. PANEL KEYS

Construct the standard composite key for merging with SRE, ARI, and ENR:

```python
import re

def norm_name(s):
    s = str(s).lower().strip()
    s = s.replace("city of ", "").replace("municipality of ", "")
    s = s.replace("sto.", "santo").replace("sta.", "santa")
    s = re.sub(r"[^a-z0-9 ]", "", s)
    return re.sub(r"\s+", " ", s).strip()

df["lgu_norm"]      = df["LGU NAME"].map(norm_name)
df["province_norm"] = df["PROVINCE"].map(norm_name)
df["lgu_key"]       = df["province_norm"] + "::" + df["lgu_norm"]
```

---

## 9. DERIVED VARIABLES (Recommended)

These are critical for analyzing disaster preparedness and fiscal compliance.

### 9.1 Utilization Rates (Burn Rate)
| Canonical code | Formula | Interpretation |
|---|---|---|
| `util_70` | `exp_70 / app_70` | Burn rate for pre-disaster funds |
| `util_30` | `exp_30 / app_30` | Burn rate for the Quick Response Fund |
| `util_total` | `exp_total / app_total` | Overall LDRRMF utilization rate |

### 9.2 Allocation Shares
| Canonical code | Formula | Interpretation |
|---|---|---|
| `qrf_share` | `app_30 / app_total` | Should be ~0.30 (30%) |
| `pre_disaster_share` | `app_70 / app_total` | Should be ~0.70 (70%) |

### 9.3 Compliance & Quality Flags
| Canonical code | Definition |
|---|---|
| `qrf_zero_spend` | 1 if `exp_30 == 0` (Did not touch the QRF — good if no disasters, bad if there was a calamity) |
| `underutilized` | 1 if `util_total < 0.50` (Spent less than half the fund) |
| `overbudget` | 1 if `exp_total > app_total` |

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
|---|---|---|
| **Column order drift** | 2020 & 2022 place `LGU TYPE` first. 2024 & 2025 place `REGION` first. | Handled automatically by the header-flattening pipeline. |
| **"LGU CODE" mislabel** | 2021 file labels the type column as `LGU CODE`. | Map `LGU CODE` to `lgutype` in the tidy step. |
| **Zero QRF Spending** | Many LGUs report `exp_30` as 0. | `NaN` is not zero. A reported `0` means allocated but unspent. Retain as `0`. |
| **Header indexing** | Data starts on row 8 (index 7). | Handled by `MIN_NUMERIC_PER_ROW = 6`. |

---

## 11. BUILDING THE CANONICAL TIDY DATASET

Because the column names are hierarchical, map the leaves based on their parent group.

```python
# The raw columns will look like:
# "70% LDRRMF | Budget Appropriation"
# "70% LDRRMF | Expenditures"
# "30% QUICK RESPONSE FUND | Budget Appropriation"
# etc.

def resolve_canonical(df):
    out = df.copy()
    # Match by parent + leaf combo
    out["app_70"] = df["70% LDRRMF | Budget Appropriation"]
    out["exp_70"] = df["70% LDRRMF | Expenditures"]
    out["app_30"] = df["30% QUICK RESPONSE FUND | Budget Appropriation"]
    out["exp_30"] = df["30% QUICK RESPONSE FUND | Expenditures"]
    out["app_total"] = df["TOTAL | Budget Appropriation"]
    out["exp_total"] = df["TOTAL | Expenditures"]
    
    out["lgutype"] = df["LGU TYPE"].fillna(df["LGU CODE"])
    
    return out
```

---

## 12. POLICY DECISION SUPPORT APPLICATIONS

Disaster risk financing is a highly relevant policy area. This dataset directly supports the following tools:

### 12.1 QRF Liquidity & Readiness Tracker

**Decision problem.** Are LGUs maintaining a functional Quick Response Fund to respond to sudden calamities, and are they actually spending it when needed?

**Tool output.** A **Readiness Scorecard**. Flags LGUs where `qrf_share < 0.30` (non-compliant allocation) or `app_30 > 0` but `exp_30 == 0` (frozen QRF). Identifies LGUs whose QRF was fully depleted by mid-year.

**Primary user.** NDRRMC, DILG, DBM, Local Disaster Risk Reduction and Management Offices (LDRRMO).

### 12.2 Pre-Disaster Investment Audit

**Decision problem.** Are LGUs using the 70% allocation for long-term resilience (infrastructure, early warning systems) or just administrative overhead?

**Tool output.** A **Mitigation Investment Profile**. Compares the utilization rate (`util_70`) against the LGU's actual disaster exposure (requires an external geo-hazard mapping join). Identifies LGUs in high-risk areas that are severely under-spending their 70% allocation.

**Primary user.** DENR-MGB, climate finance watchdogs, NEDA.

### 12.3 LDRRMF Utilization League Table

**Decision problem.** Which LGUs are systematically failing to utilize their disaster funds, leaving communities vulnerable?

**Tool output.** A regional ranking of LGUs by `util_total`. Highlights the bottom 20% (LGUs that spend less than 30% of their allocated LDRRMF). Serves as a basis for capacity-building interventions for local treasurers.

**Primary user.** DILG regional offices, BLGF, COA.

### 12.4 Revenue-to-Disaster Fund Compliance

**Decision problem.** Are LGUs actually setting aside the full 5% mandated by RA 10121 relative to their total revenue?

**Tool output.** **Compliance Ratio** = `app_total / Total Regular Revenue` (requires an inner join with the ARI or SRE dataset). Flags LGUs where the ratio falls below 0.05.

**Primary user.** DILG, DBM, Congress, LGU Leagues.

### 12.5 Calamity-Triggered Spending Analyzer

**Decision problem.** How much did LGUs spend from their QRF during major disaster years (e.g., 2020 Taal Volcano, 2020-2021 COVID-19, 2022 Typhoon Odette)?

**Tool output.** A time-series spike analysis of `exp_30` across 2018–2025. Cross-referenced with a list of Presidential Disaster Declarations. Shows the elasticity of LGU spending to major shocks.

**Primary user.** NDRRMC, NEDA, academic researchers.

---

## 13. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
|---|---|
| Consolidation script | `scripts/consolidate_LDRRMF.py` (v2) |
| Input files | `data/LGF/LDRRMF/raw/FY{2018..2025}-LDRRMF-by-LGU.xlsx` |
| Header detection | Hierarchical merged-cell detection (rows 7–8) |
| Data-start detection | First row with ≥6 numeric cells after header block |
| Skipped sheets | `Metadata` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\lgu_ldrrmf_2018_2025.* -Algorithm MD5` |

---

## 14. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *LGU Local Disaster Risk Reduction and Management Fund (LDRRMF) Panel Dataset, 2018–2025* [lgu_ldrrmf_2018_2025.parquet]. Derived from the Bureau of Local Government Finance (BLGF) LIFT System. https://blgf.gov.ph/lgu-fiscal-data/

---

## 15. VERSION HISTORY

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-01 | Initial release: 6 annual files (2018–2022, 2024), hierarchical headers parsed, 70/30/QRF splits consolidated. |
| 2.0 | 2026-12-01 | Added FY2023 and FY2025 files. Updated coverage to 2018–2025. Final dataset is 13,150 rows × 16 columns. |

---

**End of Document.**