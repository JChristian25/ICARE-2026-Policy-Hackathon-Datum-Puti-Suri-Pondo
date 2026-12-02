# LGU FINANCE PANEL DATASET (1992–2025)
## Official Data Dictionary

| Metadata | Details |
| :--- | :--- |
| **Dataset Name** | `lgu_finance_1992_2025` |
| **Version** | 2.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Bureau of Local Government Finance (BLGF), Statement of Receipts and Expenditures (SRE), by LGU |
| **Coverage** | Fiscal Years 1992–2025 (34 annual files) |
| **Unit of Observation** | Local Government Unit (LGU) × Fiscal Year |
| **Dimensions** | 57,826 rows × 112 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
|---|---|---|
| Parquet | `lgu_finance_1992_2025.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `lgu_finance_1992_2025.csv` | Inspection, Excel fallback |
| Excel | `lgu_finance_1992_2025.xlsx` | Reporting to non-technical reviewers |

**Source file inventory:**
```text
By-LGU-SRE-{1992..2024}.xlsx
By-LGU-SRE-2025.xlsx
```
*(Note: The 1992 file is a legacy `.xls` file, while all others are `.xlsx`)*

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
|---|---|
| **Canonical code** | Short, stable variable name recommended for analysis (e.g., `totlocsrc`) |
| **Raw column** | Original column name as emitted by the consolidation pipeline (e.g., `INCOME \| TAX REVENUE \| Total Tax Revenue`) |
| **`\|` delimiter** | Separates header levels inherited from merged-cell source files |
| **`NaN`** | Missing value. **Never** interpret as zero |
| **`In Php Million`** | Declared units in source file title block. See §6 before pooling |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Raw column | Data Type | Description |
|---|---|---|---|
| `fiscal_year` | `fiscal_year` | Integer | 1992–2025 |
| `source_file` | `source_file` | String | e.g., `By-LGU-SRE-2018.xlsx` |
| `source_units` | `source_units` | String | Declared units in title block (e.g., `In Php Million`) |

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

| Canonical code | Raw column | Data Type | Description |
|---|---|---|---|
| `region` | `REGION` | String | Administrative region |
| `province` | `PROVINCE` | String | Province name |
| `lgu` | `LGU NAME` | String | City or municipality name |
| `lgutype` | `LGU TYPE` | String | Administrative classification |

---

## 5. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

The BLGF completely changed its reporting taxonomy twice over the 34-year span. This is why the final dataset has 112 columns (the union of all eras).

| Year Range | Columns Emitted | Notes |
|---|---|---|
| **1992–1999** | 28 | Legacy layout (Sheet name: `BOS`). |
| **2000–2008** | 34 | Expanded layout (Sheet name: `SIE`). |
| **2009–2025** | 58 | Modern layout (Sheet names vary: `By LGU`, `SRE`, etc.). |

**Critical Analytic Breaks:**
- **Income side:** Available for all years (1992–2025).
- **Sectoral Expenditures:** Only reliable from **~2009 onwards**. Pre-2009 expenditure leaves are mostly `NaN`.
- **2025 Data:** Treat as preliminary (subject to BLGF audit).

---

## 6. UNITS AND SCALING

Source files declare units in the title block. **Do not pool across years without rescaling.**

| Declared units | Multiplier to nominal pesos |
|---|---|
| `In Php Million` | 1 × 10⁶ |
| `In Thousand` | 1 × 10³ |
| `unknown` | Inspect source file manually |

**Pre-aggregation check:**
```python
df.groupby("fiscal_year")["source_units"].agg(lambda s: s.dropna().unique().tolist())
```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
|---|---|---|
| **TOTAL/Grand Rows** | 1 row contains aggregate labels (e.g., "TOTAL"). | Drop rows where `LGU NAME` contains "TOTAL" or "GRAND". |
| **Merged-cell headers** | Multi-level headers flattened with `\|` | Match on leaf segment only (last `\|` split). |
| **Era column drift** | 112 columns total; many are `NaN` depending on the year. | Use canonical mapping (e.g., `LEAF_MAP`) to extract variables. |
| **No official LGU code** | Geography keyed by name only. | Normalize (e.g., `City of Manila` -> `manila`). |
| **Name inconsistency** | Spelling varies by year. | Standardize LGU names before joining with ARI/SEF. |

---

## 8. BUILDING THE CANONICAL TIDY DATASET

To produce a tidy analysis-ready file with canonical codes, use a `LEAF_MAP` similar to the ARI/SEF pipelines:

```python
LEAF_MAP = {
    "lgusincome": ["Total Income", "Total Receipts", "Total Current Operating Income"],
    "totlocsrc":  ["Local Sources", "Total Local Sources"],
    "ira":        ["Internal Revenue Allotment", "National Tax Allotment", "IRA", "NTA"],
    "tottax":     ["Total Tax Revenue", "Total Taxes"],
    "totexp":     ["Total Expenditure", "Total Disbursements"],
    "educexp":    ["Education"],
    "healthexp":  ["Health"],
    "fundbal":    ["Fund Balance", "Ending Balance"],
}

def resolve_canonical(df):
    out = df.copy()
    for code, leaves in LEAF_MAP.items():
        for leaf in leaves:
            hit = next(
                (c for c in df.columns
                 if c.split(" | ")[-1].strip().lower() == leaf.lower()),
                None,
            )
            if hit:
                out[code] = df[hit]
                break
        if code not in out.columns:
            out[code] = float("nan")
    return out
```

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

The SRE is the foundational dataset for expenditure-side analysis.

### 9.1 Spending Quality Index
**Decision problem.** Is an LGU's budget skewed toward administration rather than service delivery?
**Tool output.** A **Service Orientation Score** derived from social/education/health expenditure shares relative to general administration.
**Primary user.** DBM, sector agencies, LGU budget committees.

### 9.2 Fiscal Stress Early-Warning Dashboard
**Decision problem.** Which LGUs are showing early signs of fiscal distress?
**Tool output.** A composite **Fiscal Stress Index** combining negative fund balances, shrinking expenditures, and rising transfer dependence.
**Primary user.** BLGF, DOF, LGU associations.

### 9.3 Long-Run Structural Change Explorer
**Decision problem.** Has the 1991 Local Government Code shifted LGU spending toward social services?
**Tool output.** A 34-year structural change chart (1992–2025) tracking the social-vs-administrative spending split.
**Primary user.** NEDA, Congress, academe.

### 9.4 Cross-Link to ARI (Revenue Side)
**Decision problem.** Does higher local revenue autonomy translate into higher service-delivery spending?
**Tool output.** Join to `lgu_ari_2009_2025.parquet` on `(lgu_key, fiscal_year)` to regress SRE expenditure shares against ARI autonomy scores.
**Primary user.** Research units, DBM.

---

## 10. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
|---|---|
| Consolidation script | `scripts/consolidate_SRE.py` (v2) |
| Input files | `data/LGF/SRE/raw/` (34 files, 1992–2025) |
| Header detection | Keyword scan (`REGION`/`PROVINCE`/`LGU`) with forward-fill of merged cells |
| Data-start detection | First row with ≥ 10 numeric cells after header block |
| Excel engine | `xlrd` for `.xls` (1992), `openpyxl` for `.xlsx` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\lgu_finance_1992_2025.* -Algorithm MD5` |

---

## 11. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *LGU SRE Panel Dataset, 1992–2025* [lgu_finance_1992_2025.parquet]. Derived from the Bureau of Local Government Finance (BLGF) Statement of Receipts and Expenditures. https://blgf.gov.ph/lgu-fiscal-data/

---

## 12. VERSION HISTORY

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-01 | Initial release: 33 annual files (1992–2024) consolidated, 56,110 rows. |
| 2.0 | 2026-12-01 | Added FY2025 file. Final dataset is 57,826 rows × 112 columns. Coverage extended to 1992–2025. |

---

**End of Document.**