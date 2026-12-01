# LGU ANNUAL REGULAR INCOME (ARI) PANEL DATASET (2009–2025)
## Official Data Dictionary

| Metadata | Details |
| :--- | :--- |
| **Dataset Name** | `lgu_ari_2009_2025` |
| **Version** | 2.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Bureau of Local Government Finance (BLGF), Annual Regular Income (ARI) and Dependencies, by LGU |
| **Coverage** | Fiscal Years 2009–2024 (Final), 2025 (Preliminary) |
| **Unit of Observation** | Local Government Unit (LGU) × Fiscal Year |
| **Dimensions** | 29,107 rows × 37 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
|---|---|---|
| Parquet | `lgu_ari_2009_2025.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `lgu_ari_2009_2025.csv` | Inspection, Excel fallback |
| Excel | `lgu_ari_2009_2025.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet is Snappy-compressed and preserves dtypes.

**Source file inventory** (all `.xlsx`):
```
By-LGU-ARI-and-Dependencies-{2009..2024}.xlsx   (16 files)
By-LGU-ARI-and-Dependencies-2025Preliminary.xlsx (1 file)
```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
|---|---|
| **Canonical code** | Short, stable variable name recommended for analysis (e.g., `lsr`) |
| **Raw column** | Original column name as emitted by the consolidation pipeline (e.g., `LOCALLY SOURCED REVENUE (LSR) \| TAX REVENUE \| Real Property Tax \n(General Fund)`) |
| **`\|` delimiter** | Separates header levels inherited from merged-cell source files |
| **`\n` in labels** | Newlines inside leaf labels are preserved verbatim from source |
| **`NaN`** | Missing value. **Never** interpret as zero |
| **"In Php Million"** | Declared units in title block. See §6 — **likely incorrect** |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Raw column | Data Type | Description | Valid Range |
|---|---|---|---|---|
| `fiscal_year` | `fiscal_year` | Integer | Fiscal year of the ARI publication | 2009–2025 |
| `source_file` | `source_file` | String | Originating BLGF filename | `By-LGU-ARI-and-Dependencies-2018.xlsx` |
| `source_sheet` | `source_sheet` | String | Data sheet name in source workbook | `Data`, `FY2022`, `ARI 2025` |
| `source_units` | `source_units` | String | Declared units in title block | `PHP_million`, `unknown` |

**Sheet-name drift** — the data sheet is not consistently named across years:

| Years | Data sheet name | Auxiliary sheets |
|---|---|---|
| 2009–2021 | `Data` | `Metadata`, `Municipality`, `Note` |
| 2022 | `FY2022` | `Metadata` |
| 2023 | `ARI 2023` | `Metadata` |
| 2024 | `ARI 2024` | `Metadata` |
| 2025 | `ARI 2025` | `Metadata` |

The pipeline discovers data sheets by *content* (first row with ≥10 numeric cells), not by name.

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

Geography is identified by **name strings only**. No standardized LGU code is present in the source. Linkage to external datasets requires name normalization (§9).

| Canonical code | Raw column | Data Type | Description | Example |
|---|---|---|---|---|
| `region` | `REGION` | String | Administrative region | `"CAR"`, `"Region I"`, `"NCR"` |
| `province` | `PROVINCE` | String | Province name | `"Abra"`, `"Laguna"` |
| `lgu` | `LGU NAME` | String | City, municipality, or province name | `"Abra"`, `"Quezon City"` |
| `lgutype` | `LGU TYPE` | String | Administrative classification | `"Province"`, `"City"`, `"Mun"` |
| `income_class` | `INCOME CLASS` | String | DOF income classification | `"1st"`, `"2nd"`, `"3rd"`, `"4th"` |

> **Coverage break.** `INCOME CLASS` is **present only in 2009–2022**. The 2023, 2024, and 2025 files dropped this column. See §7.

---

## 5. CANONICAL FISCAL VARIABLES

The ARI is a **revenue-side-only** dataset: it reports *income composition and national-transfer dependence*, but no expenditures, no fund balance, no capital outlay. For expenditure analysis, join to `lgu_finance_1992_2025.parquet` (SRE) via `lgu_key + fiscal_year`.

### 5.1 Core Revenue Components

| Canonical code | Definition | Coverage |
|---|---|---|
| `rpt` | Real Property Tax (General Fund) | 2009–2025 |
| `tax_business` | Tax on Business | 2009–2025 |
| `tax_other` | Other Taxes | 2009–2025 |
| `tot_tax` | Total Tax Revenue (`rpt + tax_business + tax_other`) | 2009–2025 |
| `reg_fees` | Regulatory Fees | 2009–2025 |
| `service_charges` | Service / User Charges | 2009–2025 |
| `econ_enterprise` | Receipts from Economic Enterprises | 2009–2025 |
| `lsr` | **Total Locally Sourced Revenue** | 2009–2025 |
| `interest_income` | Interest Income | 2009–2025 |
| `nta` | **National Tax Allotment** (formerly IRA) | 2009–2025 |
| `ari` | **Annual Regular Income** (total) | 2009–2025 |

### 5.2 National Transfers & "Other Shares" (Expanded in 2025)

> ⚠️ **CRITICAL 2025 UPDATE:** In 2025, the BLGF significantly expanded the breakdown for "Other Shares from National Tax Collections". Prior to 2025, this was a single aggregated column. In 2025, it is split into 6 distinct components.

| Canonical code | Definition | Coverage |
|---|---|---|
| `tot_other_shares` | **Total Other Shares from National Tax** | 2009–2025 |
| `share_econ_zone` | Share From Economic Zone (RA 7227) | **2025 only** |
| `share_evat` | Share From EVAT | **2025 only** |
| `share_natl_wealth` | Share From National Wealth | **2025 only** |
| `share_pagcor` | Share From Pagcor/PCSO/Lotto | **2025 only** |
| `share_tobacco` | Share From Tobacco Excise Tax (RA 7171) | **2025 only** |
| `share_others` | Others | **2025 only** |

### 5.3 Identity checks (should hold row-wise)

```
tot_tax      = rpt + tax_business + tax_other
lsr          = tot_tax + reg_fees + service_charges + econ_enterprise
ari          = lsr + nta + tot_other_shares + interest_income

# 2025 ONLY:
tot_other_shares = share_econ_zone + share_evat + share_natl_wealth + share_pagcor + share_tobacco + share_others
```

These are the **BLGF-defined identities** (§12 of the metadata sheet). Violations of any identity flag a data-quality issue for that LGU-year — see §10.

### 5.4 Dependency ratios (already in source file)

| Canonical code | Definition | Interpretation |
|---|---|---|
| `lsr_dep` | `lsr / ari` | Share of ARI from local sources — **higher = more fiscally autonomous** |
| `nta_dep` | `nta / ari` | Share of ARI from national transfer — **higher = more transfer-dependent** |
| `osh_dep` | `tot_other_shares / ari` | Share of ARI from other national-tax shares |

These three sum to approximately 1.0 (plus `interest_income / ari`). They are **the** focal variables of the dataset — hence "and Dependencies" in the source filename.

---

## 6. UNITS AND SCALING

> ⚠️ **CRITICAL — READ BEFORE ANY NUMERICAL ANALYSIS.**

Source title blocks declare `"In Php Million"`. **The data values do not match this label.**

**Empirical evidence.** Abra (3rd-class province, population ~250K):

| Year | RPT (raw value) | If "In Php Million" | If "raw pesos" |
|---|---|---|---|
| 2015 | 4,946,349.23 | ₱4.9 trillion *(impossible)* | ₱4.9 million *(plausible)* |
| 2025 | 8,015,124.30 | ₱8.0 trillion *(impossible)* | ₱8.0 million *(plausible)* |

**Conclusion.** Values are **raw nominal pesos**, despite the "In Php Million" banner. The label is stale or was never applied.

**Pre-analysis unit check** — run before using any amount:

```python
import pandas as pd
df = pd.read_parquet("output/lgu_ari_2009_2025.parquet")
# RPT of a small province; if in millions this should be < 100; if raw pesos, ~1e6..1e7
print(df.loc[df.lgu == "Abra", "rpt"].describe())
```

If the median is between 1e5 and 1e8 → values are **raw pesos**. If between 1e-1 and 1e2 → values are millions (label correct).

For cross-year pooling and deflation, see §7. Deflation to real pesos requires an official CPI series (PSA) — not bundled with this dataset.

---

## 7. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

Unlike the SRE, the ARI is short and structurally stable. Three discontinuities matter:

| Variable family | Coverage | Notes |
|---|---|---|
| Core revenue components (§5.1) | 2009–2025 | Structurally stable |
| `tot_other_shares` | 2009–2025 | Aggregated total is stable |
| 2025 Sub-components (§5.2) | **2025 only** | EVAT, Wealth, Econ Zone, etc. |
| Dependency ratios (§5.4) | 2009–2025 | Verify row-wise sum ≈ 1.0 |
| `income_class` | **2009–2022 only** | Dropped from 2023+ files |

**Three analytic discontinuities to flag in any time-series work:**

**(a) IRA → NTA renaming (2022).** The `nta` column has been called "Internal Revenue Allotment" (2009–2021) and "National Tax Allotment" (2022+) under the same legal stream, but the **formula changed in 2022** when the Mandanas-Garcia ruling expanded the base from *national internal revenue taxes* to *all national taxes*. NTA amounts in 2022+ are therefore **not directly comparable** to pre-2022 IRA on the same dollar basis. Treat 2022 as a structural break.

**(b) Coverage gap in 2017.** The 2017 file has **1,649 data rows** versus ~1,717 in adjacent years — a shortfall of ~68 LGU-years. This is consistent with non-submission, not a pipeline bug. **Treat any 2017 region/province aggregate as a lower bound**.

**(c) 2025 Taxonomy Expansion.** The 2025 file introduces 6 new columns breaking down `tot_other_shares`. This means you can perform much deeper analyses for 2025, but any time-series chart of `share_evat` or `share_natl_wealth` will have `NaN` for 2009–2024.

---

## 8. PANEL KEYS

**Primary key:** `(lgu_key, fiscal_year)`

The raw ARI provides no official LGU code. Construct the composite key from name strings:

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

> **Cross-dataset linkage.** The ARI `lgu_key` is designed to be **identical** to the SRE `lgu_key` so that the two panels can be inner-joined on `(lgu_key, fiscal_year)`.

---

## 9. DERIVED VARIABLES (Recommended)

### 9.1 Ratios

| Canonical code | Formula | Interpretation |
|---|---|---|
| `lsr_dep_calc` | `lsr / ari` | Cross-check against source `lsr_dep` |
| `nta_dep_calc` | `nta / ari` | Cross-check against source `nta_dep` |
| `tax_effort` | `tot_tax / lsr` | How much of local revenue is tax vs. fees |
| `rpt_share` | `rpt / tot_tax` | Property-tax reliance within local taxes |
| `business_tax_share` | `tax_business / tot_tax` | Business-tax reliance |
| `lsr_per_nta` | `lsr / nta` | Local peso raised per national transfer peso |

### 9.2 Data-quality flags

| Canonical code | Definition |
|---|---|
| `is_subtotal_row` | 1 if `lgu` is empty AND `province` is empty (region subtotal), OR `lgu` equals `province` (province subtotal). Drop before analysis |
| `identity_tax_ok` | 1 if `tot_tax ≈ rpt + tax_business + tax_other` (±0.5%) |
| `identity_ari_ok` | 1 if `ari ≈ lsr + nta + tot_other_shares + interest_income` (±0.5%) |
| `mandanas_era` | `pre-2022` or `post-2022` |
| `peso_scale` | Multiplier to nominal pesos — see §6 (likely 1.0, **verify**) |

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
|---|---|---|
| **Unit mislabel** | Title says "In Php Million"; values are raw pesos | Verify via §6 diagnostic before assuming scale |
| **2025 Taxonomy** | 2025 file expands `tot_other_shares` into 6 new columns | Use `share_evat`, etc., only for 2025 analysis. They are `NaN` for all prior years. |
| **2025 Formula Row** | 2025 file has an extra row (`a`, `b`, `c`, `e = sum(...)`) under headers | Dropped automatically by the pipeline's header detection logic. |
| **Sheet-name drift** | `Data` / `FY2022` / `ARI 2024` / `ARI 2025` | Detect by content, not name (pipeline does this) |
| **INCOME CLASS dropped 2023+** | Column absent from 2023, 2024, 2025 files | `NaN` for those years — filter or document |
| **Merged-cell headers** | Multi-level parent + leaf labels | Match on leaf segment (last `\|`-split component) case-insensitively |
| **Region/Province subtotals** | Rows where `region` populated but `province` empty, or `province == lgu` | Filter via `is_subtotal_row` |
| **IRA→NTA rename** | 2022 structural break | Flag all 2009–2021 vs. 2022+ comparisons |
| **2017 coverage gap** | ~68 fewer LGU rows than adjacent years | Flag 2017 as lower bound in aggregates |
| **No official LGU code** | Geography keyed by name only | Normalize per §8 |
| **Name inconsistency** | `"City of Manila"` vs `"Manila"`, `"Sto. Niño"` vs `"Santo Niño"` | Normalize per §8 |

---

## 11. BUILDING THE CANONICAL DATASET

```python
LEAF_MAP = {
    # Core Tax components
    "rpt":             ["Real Property Tax \n(General Fund)", "Real Property Tax (General Fund)"],
    "tax_business":    ["Tax On Business"],
    "tax_other":       ["Other Taxes"],
    "tot_tax":         ["Total Tax Revenue"],

    # Non-tax components
    "reg_fees":        ["Regulatory Fees"],
    "service_charges": ["Service/User Charges"],
    "econ_enterprise": ["Receipts From Economic Enterprises"],

    # Aggregates and national transfers
    "lsr":             ["LOCALLY SOURCED REVENUE (LSR)", "TOTAL LSR", "Total Locally Sourced Revenue"],
    "nta":             ["National Tax Allotment", "NATIONAL TAX ALLOTMENT (NTA)", "Internal Revenue Allotment (IRA) CURRENT YEAR", "IRA"],
    "interest_income": ["Interest Income", "INTEREST INCOME"],
    "ari":             ["ANNUAL REGULAR INCOME (ARI)", "Annual Regular Income"],

    # 2025 Expanded Taxonomy for Other Shares
    "share_econ_zone": ["Share From Economic Zone (RA 7227)"],
    "share_evat":      ["Share From EVAT"],
    "share_natl_wealth": ["Share From National Wealth"],
    "share_pagcor":    ["Share From Pagcor/PCSO/Lotto"],
    "share_tobacco":   ["Share From Tobacco Excise Tax (RA 7171)"],
    "share_others":    ["Others"],
    "tot_other_shares": ["TOTAL OTHER SHARES FROM NATIONAL TAX COLLECTION", "Other Shares from National Tax Collections"],

    # Pre-computed dependency ratios
    "lsr_dep":         ["LSR Dependence", "LSR DEPENDENCY"],
    "nta_dep":         ["NTA Dependence", "NTA DEPENDENCY", "IRA Dependence"],
    "osh_dep":         ["Other Shares from National Tax Dependence", "OTHER SHARES FROM NATIONAL TAX DEPENDENCY"],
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

> **Do not multiply by 1e6 by default.** §6 shows values are likely already in nominal pesos. Set `peso_scale = 1.0` unless the diagnostic proves otherwise.

---

## 12. DATA TYPES SUMMARY

| Type | Variables |
|---|---|
| String / Categorical | `region`, `province`, `lgu`, `lgutype`, `income_class`, `source_file`, `source_sheet`, `source_units` |
| Integer | `fiscal_year`, `is_subtotal_row`, `identity_tax_ok`, `identity_ari_ok`, `dependency_sum_ok`, `has_all_components` |
| Numeric (float) | all revenue amounts, dependency ratios, log transforms |

---

## 13. INTERPRETATION GUIDANCE

- **`lsr_dep` is the headline metric.** High `lsr_dep` = fiscally autonomous; low `lsr_dep` = structurally transfer-dependent.
- **`nta_dep + lsr_dep + osh_dep ≈ 1.0`** — these are shares of `ari`. A row where the sum diverges by more than 5% should be flagged.
- **2022 discontinuity.** Any 2009–2025 time series of `nta` will show a level shift at 2022 from Mandanas-Garcia. Do not read this as "LGUs got richer" — it is a definitional expansion of the transfer base.
- **2025 Preliminary Data.** Treat the 2025 figures as preliminary. They are subject to audit and revision by the BLGF.
- **Zero values are meaningful.** A province reporting `rpt = 0` for a year is not missing data. Do not impute.

---

## 14. POLICY DECISION SUPPORT APPLICATIONS

Because the ARI is income-side-only and pre-computes dependency ratios, its natural tool set centres on **fiscal autonomy and revenue effort**. Combine with SRE (§14 of the SRE dictionary) for expenditure-side tools.

### 14.1 Fiscal Autonomy Scorecard — *core application*

**Decision problem.** Which LGUs are structurally exposed to national-transfer shocks, and which have built durable local revenue bases?
**Tool output.** Tiered classification from `lsr_dep` and `nta_dep`: **Self-Reliant** (LSR ≥ 60%) / **Balanced** (30–60%) / **Transfer-Dependent** (10–30%) / **Highly Dependent** (< 10%). 17-year trajectory panel.
**Primary user.** DILG and DOF fiscal oversight; BLGF local finance units; Regional Development Councils.

### 14.2 Mandanas-Garcia Transition Monitor

**Decision problem.** Did the 2022 NTA expansion actually improve LGU fiscal autonomy, or did it simply raise absolute transfers without changing the local-revenue share?
**Tool output.** Pre/post-2022 comparison of `lsr_dep`, `nta_dep`, and `ari` growth. Flag list of LGUs where post-2022 `lsr_dep` *fell* despite the transfer windfall.
**Primary user.** DOF, DBM, BLGF policy units; Congress; academic researchers.

### 14.3 National Wealth Distribution Tracker *(New for 2025!)*

**Decision problem.** Are LGUs hosting mining, geothermal, and other extractive operations actually receiving their mandated share from national wealth?
**Tool output.** A focused dashboard filtering `share_natl_wealth > 0` for 2025. Cross-reference this map against DENR's geographic locations of extractive industries to flag LGUs that are under-reporting. 
**Primary user.** DENR, Extractive Industries Transparency Initiative (EITI), Bantay Kita.

### 14.4 Local Tax Effort Benchmark

**Decision problem.** Is an LGU collecting tax in proportion to its economic base, or is it relying on fees and transfers?
**Tool output.** `tax_effort = tot_tax / lsr` per LGU-year, benchmarked against peer-group median. **Gap-to-peer estimate** in nominal pesos.
**Primary user.** BLGF treasury operations; LGU treasurers; regional local government academies.

### 14.5 National-Transfer Dependency Watchlist

**Decision problem.** Which LGUs would be materially destabilized by a reduction or delay in NTA?
**Tool output.** Stress exposure score: `nta / ari` weighted by `ari` magnitude. Sensitivity table showing how many LGUs fall into "Highly Dependent" if NTA were reduced by 10%, 20%, 30%.
**Primary user.** DOF fiscal risk unit; BLGF; LGU associations.

### 14.6 Revenue-Side Peer-Finder

**Decision problem.** An LGU planner wants to compare their revenue profile to similar LGUs.
**Tool output.** Peer-matching engine using distance on `(lsr_dep, nta_dep, tax_effort, rpt_share, business_tax_share)` + `lgutype` + `region`.
**Primary user.** LGU planning and budget offices; LGU leagues.

### 14.7 Cross-Link to SRE (Expenditure Side)

**Decision problem.** Does higher fiscal autonomy translate into higher service-delivery spending?
**Tool output.** Join `lgu_ari_2009_2025.parquet` to `lgu_finance_1992_2025.parquet` on `(lgu_key, fiscal_year)`. Scatter of `lsr_dep` (x) vs. `socserv_totexp` (y, from SRE).
**Primary user.** Research units; DBM sector offices; academe.

---

## 15. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
|---|---|
| Consolidation script | `scripts/consolidate_ARI.py` (v2) |
| Inspection script | `scripts/inspect_ARI.py` (v2) |
| Input files | `data/LGF/ARI/raw/By-LGU-ARI-and-Dependencies-{2009..2025}.xlsx` (17 files) |
| Header detection | Hierarchical — parent rows forward-filled, leaf row literal. Drops "formula rows" (e.g., `e = sum(a,b,c,d)`). |
| Data-start detection | First row with ≥10 numeric cells after header block |
| Skipped sheets | `Metadata`, `Note`, `Municipality` |
| Excel engine | `openpyxl` |
| Numeric cleaning | `pd.to_numeric(errors="coerce")` per non-identifier column; `'0.00'` and similar strings → NaN |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\lgu_ari_2009_2025.* -Algorithm MD5` |

---

## 16. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *LGU Annual Regular Income (ARI) and Dependencies Panel Dataset, 2009–2025* [lgu_ari_2009_2025.parquet]. Derived from the Bureau of Local Government Finance (BLGF) eSRE / LIFT System. https://blgf.gov.ph/lgu-fiscal-data/

---

## 17. VERSION HISTORY

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-01 | Initial release: 16 annual files (2009-2024) consolidated, 27,391 LGU-years. |
| 2.0 | 2026-12-01 | Added FY2025 Preliminary file. Expanded taxonomy to include EVAT, National Wealth, and Economic Zone shares. Updated to 29,107 rows × 37 columns. Added `National Wealth Distribution Tracker` decision support tool. |

---

**End of Document.**