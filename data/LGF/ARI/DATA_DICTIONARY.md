# LGU ANNUAL REGULAR INCOME (ARI) PANEL DATASET (2009–2024)
## Official Data Dictionary

| Metadata | Details |
| :--- | :--- |
| **Dataset Name** | `lgu_ari_2009_2024` |
| **Version** | 1.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Bureau of Local Government Finance (BLGF), Annual Regular Income (ARI) and Dependencies, by LGU |
| **Coverage** | Fiscal Years 2009–2024 (16 annual files) |
| **Unit of Observation** | Local Government Unit (LGU) × Fiscal Year |
| **Dimensions** | 27,391 rows × 43 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
|---|---|---|
| Parquet | `lgu_ari_2009_2024.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `lgu_ari_2009_2024.csv` | Inspection, Excel fallback |
| Excel | `lgu_ari_2009_2024.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet is Snappy-compressed and preserves dtypes.

**Source file inventory** (all `.xlsx`, single-naming convention):

```
By-LGU-ARI-and-Dependencies-{2009..2024}.xlsx   (16 files)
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
| `fiscal_year` | `fiscal_year` | Integer | Fiscal year of the ARI publication | 2009–2024 |
| `source_file` | `source_file` | String | Originating BLGF filename | `By-LGU-ARI-and-Dependencies-2018.xlsx` |
| `source_sheet` | `source_sheet` | String | Data sheet name in source workbook | `Data`, `FY2022`, `ARI 2023`, `ARI 2024` |
| `source_units` | `source_units` | String | Declared units in title block | `PHP_million`, `unknown` |

**Sheet-name drift** — the data sheet is not consistently named across years:

| Years | Data sheet name | Auxiliary sheets |
|---|---|---|
| 2009–2021 | `Data` | `Metadata`, `Municipality`, `Note` |
| 2022 | `FY2022` | `Metadata` |
| 2023 | `ARI 2023` | `Metadata` |
| 2024 | `ARI 2024` | `Metadata` |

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

> **Coverage break.** `INCOME CLASS` is **present only in 2009–2022**. The 2023 and 2024 files dropped this column. See §7.

---

## 5. CANONICAL FISCAL VARIABLES

The ARI is a **revenue-side-only** dataset: it reports *income composition and national-transfer dependence*, but no expenditures, no fund balance, no capital outlay. For expenditure analysis, join to `lgu_finance_1992_2024.parquet` (SRE) via `lgu_key + fiscal_year`.

### 5.1 Revenue components

| Canonical code | Definition | Coverage |
|---|---|---|
| `rpt` | Real Property Tax (General Fund) | 2009–2024 |
| `tax_business` | Tax on Business | 2009–2024 |
| `tax_other` | Other Taxes | 2009–2024 |
| `tot_tax` | Total Tax Revenue (`rpt + tax_business + tax_other`) | 2009–2024 |
| `reg_fees` | Regulatory Fees | 2009–2024 |
| `service_charges` | Service / User Charges | 2009–2024 |
| `econ_enterprise` | Receipts from Economic Enterprises | 2009–2024 |
| `tot_nontax` | Total Non-Tax Revenue | 2009–2024 (may be derived) |
| `lsr` | **Total Locally Sourced Revenue** | 2009–2024 |
| `nta` | **National Tax Allotment** (formerly IRA) | 2009–2024 |
| `other_shares` | Other Shares from National Tax Collections | 2009–2024 |
| `interest_income` | Interest Income | 2009–2024 |
| `ari` | **Annual Regular Income** (total) | 2009–2024 |

### 5.2 Identity checks (should hold row-wise)

```
tot_tax      = rpt + tax_business + tax_other
lsr          = tot_tax + reg_fees + service_charges + econ_enterprise
ari          = lsr + nta + other_shares + interest_income
```

These are the **BLGF-defined identities** (§12 of the metadata sheet). Violations of any identity flag a data-quality issue for that LGU-year — see §10.

### 5.3 Dependency ratios (already in source file)

The source workbook ships three pre-computed dependency columns, per the BLGF definition:

| Canonical code | Definition | Interpretation |
|---|---|---|
| `lsr_dep` | `lsr / ari` | Share of ARI from local sources — **higher = more fiscally autonomous** |
| `nta_dep` | `nta / ari` | Share of ARI from national transfer — **higher = more transfer-dependent** |
| `osh_dep` | `other_shares / ari` | Share of ARI from other national-tax shares |

These three sum to approximately 1.0 (plus `interest_income / ari`). They are **the** focal variables of the dataset — hence "and Dependencies" in the source filename. Verify whether the pipeline preserved them verbatim (check for near-1.0 row sums).

### 5.4 What is **not** in this dataset

- No expenditure variables (total or by sector) → use SRE panel
- No fund balance / ending balance → use SRE panel
- No population, LGU land area, or poverty incidence → join external
- No official LGU code → build `lgu_key` per §9

---

## 6. UNITS AND SCALING

> ⚠️ **CRITICAL — READ BEFORE ANY NUMERICAL ANALYSIS.**

Source title blocks declare `"In Php Million"` (row 4 of the data sheet). **The data values do not match this label.**

**Empirical evidence.** Abra (3rd-class province, population ~250K):

| Year | RPT (raw value) | If "In Php Million" | If "raw pesos" |
|---|---|---|---|
| 2015 | 4,946,349.23 | ₱4.9 trillion *(impossible)* | ₱4.9 million *(plausible)* |
| 2022 | 5,959,150.88 | ₱6.0 trillion *(impossible)* | ₱6.0 million *(plausible)* |

**Conclusion.** Values are **raw nominal pesos**, despite the "In Php Million" banner. The label is stale or was never applied.

**Pre-analysis unit check** — run before using any amount:

```python
import pandas as pd
df = pd.read_parquet("output/lgu_ari_2009_2024.parquet")
# RPT of a small province; if in millions this should be < 100; if raw pesos, ~1e6..1e7
print(df.loc[df.lgu == "Abra", "rpt"].describe())
```

If the median is between 1e5 and 1e8 → values are **raw pesos**. If between 1e-1 and 1e2 → values are millions (label correct).

**Handling in this dictionary.** All variable definitions in §5 use **nominal pesos** (raw). If the diagnostic above contradicts this, switch §5 descriptions to "PHP millions" and multiply downstream analyses by 1e6.

For cross-year pooling and deflation, see §7. Deflation to real pesos requires an official CPI series (PSA) — not bundled with this dataset.

---

## 7. ERA COVERAGE MATRIX

Unlike the SRE, the ARI is short and structurally stable across its 16-year span. Two discontinuities matter:

| Variable family | Coverage | Notes |
|---|---|---|
| All revenue components (§5.1) | 2009–2024 | Structurally stable |
| Dependency ratios (§5.3) | 2009–2024 | Verify row-wise sum ≈ 1.0 |
| `income_class` | **2009–2022 only** | Dropped from 2023 files |
| `municipality` cross-tab sheet | 2009–2021 only | Not consolidated (wide-format, §10) |

**Two analytic discontinuities to flag in any time-series work:**

**(a) IRA → NTA renaming (2022).** The `nta` column has been called "Internal Revenue Allotment" (2009–2021) and "National Tax Allotment" (2022+) under the same legal stream, but the **formula changed in 2022** when the Mandanas-Garcia ruling expanded the base from *national internal revenue taxes* to *all national taxes*. NTA amounts in 2022+ are therefore **not directly comparable** to pre-2022 IRA on the same dollar basis. A clean series requires either (i) treating 2022 as a structural break, or (ii) scaling pre-2022 to a "Mandanas-equivalent" baseline using published BLGF conversion tables.

> The source `Metadata` sheet uses "National Tax Allotment" in its formula across all years, but the `Note` sheet still says "Internal Revenue Allotment" — an unresolved labeling inconsistency in the source itself. Treat `nta` as a single column and annotate its discontinuity, don't split it.

**(b) Coverage gap in 2017.** The 2017 file has **1,649 data rows** versus ~1,717 in adjacent years — a shortfall of ~68 LGU-years. Nearly all other years are within ±11 rows of 1,717. This is consistent with non-submission, not a pipeline bug. **Treat any 2017 region/province aggregate as a lower bound**, and flag LGUs missing 2017 in completeness tools (§14.6).

---

## 8. PANEL KEYS

**Primary key:** `(lgu_key, fiscal_year)`

The raw ARI provides no official LGU code. Construct the composite key from name strings using the same recipe as the SRE dictionary:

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

> **Cross-dataset linkage.** The ARI `lgu_key` is designed to be **identical** to the SRE `lgu_key` so that the two panels can be inner-joined on `(lgu_key, fiscal_year)` for combined revenue + expenditure analysis.

---

## 9. DERIVED VARIABLES (Recommended)

These are not in the raw file and should be constructed in the tidy step.

### 9.1 Ratios

| Canonical code | Formula | Interpretation |
|---|---|---|
| `lsr_dep_calc` | `lsr / ari` | Cross-check against source `lsr_dep` |
| `nta_dep_calc` | `nta / ari` | Cross-check against source `nta_dep` |
| `tax_effort` | `tot_tax / lsr` | How much of local revenue is tax vs. fees |
| `rpt_share` | `rpt / tot_tax` | Property-tax reliance within local taxes |
| `business_tax_share` | `tax_business / tot_tax` | Business-tax reliance |
| `lsr_per_nta` | `lsr / nta` | Local peso raised per national transfer peso |
| `interest_share` | `interest_income / ari` | Non-operating income share |

### 9.2 Logarithms

| Canonical code | Formula |
|---|---|
| `log_lsr` | `np.log1p(lsr)` |
| `log_nta` | `np.log1p(nta)` |
| `log_ari` | `np.log1p(ari)` |
| `log_tot_tax` | `np.log1p(tot_tax)` |

Use `log1p` — many LGUs report zero RPT or zero business tax in individual categories.

### 9.3 Data-quality flags

| Canonical code | Definition |
|---|---|
| `is_subtotal_row` | 1 if `lgu` is empty AND `province` is empty (region subtotal), OR `lgu` equals `province` (province subtotal). Drop before analysis |
| `identity_tax_ok` | 1 if `tot_tax ≈ rpt + tax_business + tax_other` (±0.5%) |
| `identity_ari_ok` | 1 if `ari ≈ lsr + nta + other_shares + interest_income` (±0.5%) |
| `dependency_sum_ok` | 1 if `lsr_dep + nta_dep + osh_dep` is within ±5% of 1.0 |
| `has_all_components` | 1 if none of `rpt, tax_business, tot_tax, lsr, nta, ari` are NaN |
| `mandanas_era` | `pre-2022` or `post-2022` |
| `peso_scale` | Multiplier to nominal pesos — see §6 (likely 1.0, **verify**) |

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
|---|---|---|
| **Unit mislabel** | Title says "In Php Million"; values appear to be raw pesos | Verify via §6 diagnostic before assuming scale |
| **Sheet-name drift** | `Data` / `FY2022` / `ARI 2023` / `ARI 2024` | Detect by content, not name (pipeline does this) |
| **`Municipality` cross-tab sheet** | Wide-format (LGUs × years 2009–2018), 1709×12 | Excluded from consolidation; do not re-inject |
| **INCOME CLASS dropped 2023+** | Column absent from 2023–2024 files | `NaN` for those years — filter or document |
| **Number-as-string cells** | Some numeric cells stored as text (`'0.00'`, `' 123'`) | Coerced to NaN by `sanitize_for_parquet` — count lost values per column and report |
| **Merged-cell headers** | Multi-level parent + leaf labels | Match on leaf segment (last `\|`-split component) case-insensitively |
| **Region subtotal rows** | Row where `region` populated, `province` empty | Filter via `is_subtotal_row` |
| **Province subtotal rows** | Row where `province == lgu` (e.g., Abra Province vs Abra municipality) | Ambiguous; prefer `lgutype == "Province"` filter |
| **IRA→NTA rename** | 2022 structural break | Flag all 2009–2021 vs. 2022+ comparisons |
| **2017 coverage gap** | ~68 fewer LGU rows than adjacent years | Flag 2017 as lower bound in aggregates |
| **No official LGU code** | Geography keyed by name only | Normalize per §9 |
| **Name inconsistency** | `"City of Manila"` vs `"Manila"`, `"Sto. Niño"` vs `"Santo Niño"` | Normalize per §9 |
| **2022 units banner truncated** | Row 4 reads `"In Php "` (missing "Million") | Pipeline returns `source_units = "unknown"` for 2022 only — cosmetic, values still comparable |

---

## 11. BUILDING THE CANONICAL DATASET

```python
LEAF_MAP = {
    # Tax components
    "rpt":             ["Real Property Tax \n(General Fund)",
                        "Real Property Tax (General Fund)"],
    "tax_business":    ["Tax On Business"],
    "tax_other":       ["Other Taxes"],
    "tot_tax":         ["Total Tax Revenue"],

    # Non-tax components
    "reg_fees":        ["Regulatory Fees"],
    "service_charges": ["Service/User Charges"],
    "econ_enterprise": ["Receipts From Economic Enterprises"],

    # Aggregates and national transfers
    "lsr":             ["LOCALLY SOURCED REVENUE (LSR)",
                        "Total Locally Sourced Revenue",
                        "Total Local Sources"],
    "nta":             ["National Tax Allotment",
                        "Internal Revenue Allotment (IRA) CURRENT YEAR",
                        "IRA",
                        "NTA"],
    "other_shares":    ["Other Shares from National Tax Collections"],
    "interest_income": ["Interest Income"],
    "ari":             ["ANNUAL REGULAR INCOME (ARI)",
                        "Annual Regular Income"],

    # Pre-computed dependency ratios
    "lsr_dep":         ["LSR Dependence"],
    "nta_dep":         ["NTA Dependence",
                        "IRA Dependence"],
    "osh_dep":         ["Other Shares from National Tax Dependence"],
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
| Numeric (float) | all revenue amounts (`rpt`, `lsr`, `nta`, `ari`, …), dependency ratios, log transforms |

---

## 13. INTERPRETATION GUIDANCE

- **`lsr_dep` is the headline metric.** High `lsr_dep` = fiscally autonomous; low `lsr_dep` = structurally transfer-dependent. This is the tool BLGF designed the dataset for.
- **`nta_dep + lsr_dep + osh_dep ≈ 1.0`** — these are shares of `ari`. A row where the sum diverges by more than 5% should be flagged (§9.3).
- **Local tax effort** should be read as `tax_effort = tot_tax / lsr`. A province with high `lsr` but low `tax_effort` is raising revenue mostly through fees, not taxes — a different policy problem from a low-`lsr` province.
- **RPT's share of local tax** (`rpt / tot_tax`) is the classic indicator of property-tax reliance. Provinces usually show higher RPT share than cities because business tax is city-concentrated.
- **2022 discontinuity.** Any 2009–2024 time series of `nta` will show a level shift at 2022 from Mandanas-Garcia. Do not read this as "LGUs got richer" — it is a definitional expansion of the transfer base.
- **Zero values are meaningful.** A province reporting `rpt = 0` for a year is not missing data — it is a data-entry fact about the LGU-year. Do not impute.
- **NaN is not zero.** If `interest_income` is NaN, treat as unknown, not as zero. This matters for the `ari` identity check (§5.2).

---

## 14. POLICY DECISION SUPPORT APPLICATIONS

Because the ARI is income-side-only and pre-computes dependency ratios, its natural tool set centres on **fiscal autonomy and revenue effort**. Combine with SRE (§14 of the SRE dictionary) for expenditure-side tools.

### 14.1 Fiscal Autonomy Scorecard — *core application*

**Decision problem.** Which LGUs are structurally exposed to national-transfer shocks, and which have built durable local revenue bases?

**Tool output.**
- Tiered classification from `lsr_dep` and `nta_dep`: **Self-Reliant** (LSR ≥ 60%) / **Balanced** (30–60%) / **Transfer-Dependent** (10–30%) / **Highly Dependent** (< 10%).
- Regional league table of autonomy scores by `lgutype` and `fiscal_year`.
- 16-year trajectory panel: is an LGU climbing out of transfer dependence, or falling in?

**Data inputs.** `lsr`, `nta`, `ari`, `lsr_dep`, `nta_dep`, `region`, `lgutype`, `fiscal_year`.

**Primary user.** DILG and DOF fiscal oversight; BLGF local finance units; Regional Development Councils.

---

### 14.2 Mandanas-Garcia Transition Monitor

**Decision problem.** Did the 2022 NTA expansion actually improve LGU fiscal autonomy, or did it simply raise absolute transfers without changing the local-revenue share?

**Tool output.**
- **Pre/post-2022 comparison** of `lsr_dep`, `nta_dep`, and `ari` growth by LGU, region, and income class.
- **Real vs. nominal comparison** — NTA rose sharply post-2022; LSR growth was slower. Deflate both with CPI and report `lsr_dep` change net of inflation.
- **Flag list** of LGUs where post-2022 `lsr_dep` *fell* despite the transfer windfall — i.e., LGUs that substituted away from own-source revenue.

**Data inputs.** All of §5, plus CPI series (external).

**Primary user.** DOF, DBM, BLGF policy units; Senate and House local-government committees; academic policy researchers.

---

### 14.3 Local Tax Effort Benchmark

**Decision problem.** Is an LGU collecting tax in proportion to its economic base, or is it relying on fees and transfers?

**Tool output.**
- `tax_effort = tot_tax / lsr` per LGU-year, benchmarked against peer-group median (matched on region + `lgutype` + adjacent years).
- **Gap-to-peer estimate** in nominal pesos: how much more tax an LGU would raise at peer-median effort.
- Peer comparison card (used in BLGF-LGU capacity-building sessions).

**Data inputs.** `rpt`, `tax_business`, `tax_other`, `tot_tax`, `lsr`, `region`, `lgutype`, `fiscal_year`.

**Primary user.** BLGF treasury operations; LGU treasurers and assessors; regional local government academies.

---

### 14.4 National-Transfer Dependency Watchlist

**Decision problem.** Which LGUs would be materially destabilized by a reduction or delay in NTA?

**Tool output.**
- **Stress exposure score** per LGU-year: `nta / ari` weighted by `ari` magnitude — so both highly dependent and large-transfer LGUs rank.
- **Watchlist tiers** — an LGU with `nta_dep > 0.85` and `ari` in the top decile is a systemic exposure; `nta_dep > 0.90` at any `ari` is a structural dependency flag.
- **Sensitivity table** — how many LGUs would fall into "Highly Dependent" if NTA were reduced by 10%, 20%, 30%.

**Data inputs.** `nta`, `ari`, `nta_dep`, `region`, `lgutype`.

**Primary user.** DOF fiscal risk unit; BLGF; LGU associations (LCP, LMP, ULAP); NEDA regional offices.

---

### 14.5 Post-1991 LGC Structural Change Explorer

**Decision problem.** Has the 1991 Local Government Code's devolution promise been realized — did LGUs' own-source revenue capacity grow over 2009–2024?

**Tool output.**
- **`lsr_dep` trajectory** by region, 2009–2024.
- **Convergence scatter** — did low-`lsr_dep` LGUs in 2009 catch up by 2024? Requires population join for per-capita figures.
- **Regional typology** grouping regions by 16-year LSR-dependence trajectory shape.

**Data inputs.** `lsr_dep`, `nta_dep`, `ari`, `region`, `fiscal_year`, population series (external).

**Primary user.** NEDA, Congressional oversight, UP-NCPAG and academic research units.

---

### 14.6 Revenue-Side Reporting Completeness Tracker

**Decision problem.** Are all LGUs reporting all ARI components, or are there gaps that undermine the autonomy scores?

**Tool output.**
- **Completeness score** per LGU-year: share of the 13 canonical fiscal variables (§5.1) that are non-null.
- **Coverage heatmap** by year and variable — exposes the 2017 gap (§7b), the 2023–2024 `income_class` loss, and any LGU-specific gaps.
- **Quality gate** usable by downstream tools — exclude low-completeness LGUs from autonomy scores rather than silently imputing.

**Data inputs.** Nullity pattern across all §5.1 variables, `income_class`, `fiscal_year`.

**Primary user.** COA audit planning; BLGF data-quality unit; researchers.

---

### 14.7 Revenue-Side Peer-Finder

**Decision problem.** An LGU planner wants to compare their revenue profile to similar LGUs — not against national averages.

**Tool output.**
- Peer-matching engine using distance on `(lsr_dep, nta_dep, tax_effort, rpt_share, business_tax_share)` + `lgutype` + `region`.
- Side-by-side comparison card.
- Peer-benchmark line overlaid on the target LGU's own time series.

**Data inputs.** All §5 canonical variables and §9.1 ratios.

**Primary user.** LGU planning and budget offices; LGU leagues; BLGF regional capacity-building.

---

### 14.8 Cross-Link to SRE (Expenditure Side)

**Decision problem.** Does higher fiscal autonomy translate into higher service-delivery spending, or is autonomy captured by administration?

**Tool output.**
- Join `lgu_ari_2009_2024.parquet` to `lgu_finance_1992_2024.parquet` on `(lgu_key, fiscal_year)`.
- Scatter of `lsr_dep` (x) vs. `socserv_totexp` (y, from SRE) — does autonomy correlate with service orientation?
- Regression panel of SRE `taxtot` (from SRE panel) on ARI `lsr_dep` — a test of whether "revenue autonomy predicts local tax effort."

**Data inputs.** Both panels.

**Primary user.** Research units; DBM sector offices; academe.

---

### 14.9 Summary Mapping — Decision to Tool

| Decision to be made | Tool | Primary users |
|---|---|---|
| Which LGUs are transfer-dependent? | §14.1 Autonomy Scorecard | DILG, DOF, RDCs |
| Did Mandanas-Garcia improve autonomy? | §14.2 Transition Monitor | DOF, DBM, Congress |
| Which LGUs collect less than peers? | §14.3 Tax Effort Benchmark | BLGF, treasurers |
| Which LGUs would suffer if NTA fell? | §14.4 Watchlist | DOF, LGU associations |
| Did the LGC deliver devolution? | §14.5 Structural Change | NEDA, Congress, academe |
| Which LGUs report incompletely? | §14.6 Completeness Tracker | COA, researchers |
| Who are an LGU's fiscal peers? | §14.7 Peer-Finder | LGU planners, leagues |
| Does autonomy drive service spending? | §14.8 SRE Cross-Link | DBM, research units |

**Notes on implementation** (mirroring SRE dictionary):

- All tools consume the **canonical codes** in §5 and **derived variables** in §9. None require raw columns.
- Every tool must declare a **coverage threshold** (§7) and either exclude or flag LGUs below it.
- Every output carries `lgu_key` and `fiscal_year` for traceability.
- Publish **decision rules** (thresholds, peer-group definitions, baseline windows) alongside every ranking.

---

## 15. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
|---|---|
| Consolidation script | `scripts/consolidate_ARI.py` (v1) |
| Inspection script | `scripts/inspect_ARI.py` (v1) |
| Input files | `data/LGF/ARI/raw/By-LGU-ARI-and-Dependencies-{2009..2024}.xlsx` (16 files) |
| Header detection | Hierarchical — parent rows forward-filled, leaf row literal; delimited by `\|` |
| Data-start detection | First row with ≥10 numeric cells after header block (consistently row 10) |
| Skipped sheets | `Metadata`, `Note`, `Municipality` (matched by keyword) |
| Excel engine | `openpyxl` (all files `.xlsx`) |
| Numeric cleaning | `pd.to_numeric(errors="coerce")` per non-identifier column; `'0.00'` and similar strings → NaN |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\lgu_ari_2009_2024.* -Algorithm MD5` |

---

## 16. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *LGU Annual Regular Income (ARI) and Dependencies Panel Dataset, 2009–2024* [lgu_ari_2009_2024.parquet]. Derived from the Bureau of Local Government Finance (BLGF) eSRE / LIFT System. https://blgf.gov.ph/lgu-timeseries-data/

---

## 17. VERSION HISTORY

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-01 | Initial release: 16 annual files consolidated, hierarchical headers parsed, 27,391 LGU-years × 43 columns |

---

**End of Document.**