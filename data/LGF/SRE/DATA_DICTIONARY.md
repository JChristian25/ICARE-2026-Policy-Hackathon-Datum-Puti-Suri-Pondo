# LGU FINANCE PANEL DATASET (1992–2024)
## Official Data Dictionary

| Metadata | Details |
| :--- | :--- |
| **Dataset Name** | `lgu_finance_1992_2024` |
| **Version** | 1.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Bureau of Local Government Finance (BLGF), Statement of Receipts and Expenditures (SRE), by LGU |
| **Coverage** | Fiscal Years 1992–2024 (33 annual files) |
| **Unit of Observation** | Local Government Unit (LGU) × Fiscal Year |
| **Dimensions** | 56,110 rows × 112 columns |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
|---|---|---|
| Parquet | `lgu_finance_1992_2024.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `lgu_finance_1992_2024.csv` | Inspection, Excel fallback |
| Excel | `lgu_finance_1992_2024.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet is Snappy-compressed and preserves dtypes.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
|---|---|
| **Canonical code** | Short, stable variable name recommended for analysis (e.g., `totlocsrc`). |
| **Raw column** | Original column name as emitted by the consolidation pipeline (e.g., `INCOME \| TAX REVENUE \| Total Tax Revenue`). |
| **`\|` delimiter** | Separates header levels inherited from merged-cell source files. |
| **`NaN`** | Missing value. **Never** interpret as zero. |
| **`In Php Million`** | Declared units in source file title block. See §6 before pooling. |

---

## 3. SYSTEM AND PROVENANCE VARIABLES

| Canonical code | Raw column | Data Type | Description | Valid Range |
|---|---|---|---|---|
| `fiscal_year` | `fiscal_year` | Integer | Fiscal year of the SRE publication | 1992–2024 |
| `source_file` | `source_file` | String | Originating BLGF filename | e.g., `By-LGU-SRE-2018.xlsx` |
| `source_units` | `source_units` | String | Declared units in title block | `In Php Million`, `In Thousand`, `unknown` |

---

## 4. GEOGRAPHIC IDENTIFIER VARIABLES

Geography is identified by **name strings only**. No standardized LGU code is present in the source. Linkage to external datasets requires name normalization (§8).

| Canonical code | Raw column | Data Type | Description | Example |
|---|---|---|---|---|
| `region` | `REGION` | String | Administrative region | `"NCR"`, `"Region I"`, `"I"` |
| `province` | `PROVINCE` | String | Province name | `"Laguna"`, `"Metro Manila"` |
| `lgu` | `LGU NAME` | String | City or municipality name | `"Calamba"`, `"Quezon City"` |
| `lgutype` | `LGU TYPE` | String | Administrative classification | `"City"`, `"Mun"`, `"Prov"` |

> **Caution.** Label spellings vary by year (e.g., `LGU`, `MUNICIPALITY`, `CITY/MUNICIPALITY`). Always match on the **leaf segment** (last `|`-separated component) case-insensitively.

---

## 5. CANONICAL FISCAL VARIABLES

The following table defines the **official short codes** for fiscal variables. Because BLGF changed its reporting taxonomy around 2009, not all variables are available in all years (see §7).

### 5.1 Receipts and Income

| Canonical code | Definition | Units | Coverage |
|---|---|---|---|
| `lgusincome` | Total income / total receipts | PHP millions | 1992–2024 |
| `totlocsrc` | Total locally sourced revenue | PHP millions | 1992–2024 |
| `tottax` | Total tax collections | PHP millions | 1992–2024 |
| `ira` | Internal Revenue Allotment / National Tax Allotment | PHP millions | 1992–2024 |
| `totexsrc` | Total external revenue sources | PHP millions | 1992–2024 |

### 5.2 Expenditures

| Canonical code | Definition | Units | Coverage |
|---|---|---|---|
| `govexp` | Government (administrative) expenditures | PHP millions | ~2009–2024 |
| `pubwelf` | Public welfare expenditures | PHP millions | ~2009–2024 |
| `educexp` | Education expenditures | PHP millions | ~2009–2024 |
| `healthexp` | Health expenditures | PHP millions | ~2009–2024 |
| `laborexp` | Labor sector expenditures | PHP millions | Partial |
| `housingexp` | Housing-related expenditures | PHP millions | Partial |
| `socservexp` | Social services expenditures | PHP millions | ~2009–2024 |
| `econdevexp` | Economic development expenditures | PHP millions | Partial |
| `totexp` | Total expenditures / disbursements | PHP millions | ~2000–2024 |

### 5.3 Fund Balance

| Canonical code | Definition | Units | Coverage |
|---|---|---|---|
| `fundbal` | Fund balance / ending balance | PHP millions | Most years |

> **Note.** The raw file contains 112 columns including the combined-header originals. The canonical codes above are the **recommended names for analysis** and must be constructed using the mapping recipe in §12.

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

Deflation to real pesos must be performed separately using an official CPI series.

---

## 7. ERA COVERAGE MATRIX

BLGF reporting taxonomy changed materially around 2009. The following matrix indicates the **typical availability** of each variable family. Verification against the actual dataset is required via §9.

| Variable family | Earliest reliable year | Notes |
|---|---|---|
| Income side (tax, non-tax, IRA, total) | 1992 | Most stable across eras |
| Expenditure by object (PS, MOOE, CO) | ~2000 | Sparse in 1990s |
| Expenditure by sector (education, health, social) | ~2009 | Leaf labels differ pre-2009 |
| Capital outlay | ~2000 | — |
| Fund balance | Mixed | Label inconsistency |

> **Do not assume a balanced panel.** For any variable required to span 1992–2024, confirm its `first_year` and `last_year` in §9 before analysis.

---

## 8. PANEL KEYS

**Primary key:** `(lgu_key, fiscal_year)`

The raw SRE does not provide an official LGU identifier. A composite key must be constructed:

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

> **Mandatory.** `LGU NAME` alone is insufficient — many municipalities share names across provinces. Always pair with `province_norm`.

---

## 9. DERIVED VARIABLES (Recommended)

These are not present in the raw file and must be constructed. Definitions follow the ICARE convention.

### 9.1 Ratios

| Canonical code | Formula |
|---|---|
| `loc_tot` | `totlocsrc / lgusincome` |
| `ira_tot` | `ira / lgusincome` |
| `taxtot` | `tottax / lgusincome` |
| `socserv_totexp` | `socservexp / totexp` |
| `govt_totexp` | `govexp / totexp` |
| `edu_totexp` | `educexp / totexp` |
| `health_totexp` | `healthexp / totexp` |

### 9.2 Logarithms

| Canonical code | Formula |
|---|---|
| `logloc` | `ln(totlocsrc)` |
| `logtax` | `ln(tottax)` |
| `logira` | `ln(ira)` |
| `loggovexp` | `ln(govexp)` |
| `logpubwelf` | `ln(pubwelf)` |

> Use `np.log1p()` or guard against zero. Many LGUs report zero in some categories in early years.

### 9.3 Data-quality flags

| Canonical code | Definition |
|---|---|
| `is_total_row` | 1 if `LGU NAME` contains `TOTAL`/`GRAND`; must be dropped before analysis |
| `era` | `pre-2009` or `post-2009` |
| `has_expenditure` | 1 if any expenditure column is non-null |
| `peso_scale` | Multiplier to convert to nominal pesos (1e6 or 1e3) |

---

## 10. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
|---|---|---|
| Total/Grand rows | 1 row contains aggregate labels | Exclude via `is_total_row` |
| Blank trailing rows | Source sheets contain empty rows at bottom | Already dropped during consolidation |
| Merged-cell headers | Multi-level headers flattened with `\|` | Match on leaf segment only |
| Era column drift | Pre-2009 vs post-2009 taxonomy | Use canonical mapping (§11) |
| No official LGU code | Geography keyed by name | Normalize per §8 |
| Name inconsistency | `"City of Manila"` vs `"Manila"` | Normalize per §8 |
| Region renaming | ARMM → BARMM (2019); Region IV split (2002); NIR (2015–2017, 2024–) | Map to stable region code by year |
| LGU reclassification | Municipality upgraded to city | Treat `lgutype` as time-varying |
| Unit inconsistency | `In Php Million` vs `In Thousand` across years | Rescale per §6 |
| Missing administrative data | Some rows lack sector expenditures | Retain as `NaN`; **do not impute as zero** |

---

## 11. BUILDING THE CANONICAL DATASET

To produce a tidy analysis-ready file with the canonical codes in §5 and derived variables in §9:

```python
LEAF_MAP = {
    "lgusincome": ["Total Income", "Total Receipts", "Total Current Operating Income"],
    "totlocsrc":  ["Local Sources", "Total Local Sources"],
    "ira":        ["Internal Revenue Allotment", "National Tax Allotment", "IRA"],
    "tottax":     ["Total Tax Revenue", "Total Taxes"],
    "totexsrc":   ["External Sources"],
    "govexp":     ["General Public Services"],
    "pubwelf":    ["Public Welfare"],
    "educexp":    ["Education"],
    "healthexp":  ["Health"],
    "laborexp":   ["Labor"],
    "housingexp": ["Housing"],
    "socservexp": ["Social Welfare", "Social Services"],
    "econdevexp": ["Economic Development", "Economic Services"],
    "totexp":     ["Total Expenditure", "Total Disbursements"],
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

df = resolve_canonical(pd.read_parquet("lgu_finance_1992_2024.parquet"))
df["peso_scale"] = df["source_units"].map({
    "In Php Million": 1e6,
    "In Thousand":    1e3,
}).fillna(1.0)

for c in ["lgusincome","totlocsrc","ira","tottax","totexp",
          "educexp","healthexp","socservexp","govexp","fundbal"]:
    df[c] = df[c] * df["peso_scale"]

df["loc_tot"]        = df["totlocsrc"] / df["lgusincome"]
df["ira_tot"]        = df["ira"] / df["lgusincome"]
df["taxtot"]         = df["tottax"] / df["lgusincome"]
df["socserv_totexp"] = df["socservexp"] / df["totexp"]

df.to_parquet("lgu_finance_tidy.parquet", index=False)
```

Output: `lgu_finance_tidy.parquet` — approximately 30 columns, ready for analysis.

---

## 12. DATA TYPES SUMMARY

| Type | Variables |
|---|---|
| String / Categorical | `region`, `province`, `lgu`, `lgutype`, `source_file`, `source_units` |
| Integer | `fiscal_year`, `is_total_row`, `has_expenditure` |
| Numeric (float) | all fiscal amounts, ratios, logarithms |
| Binary / Indicator | `is_total_row`, `has_expenditure` |

---

## 13. INTERPRETATION GUIDANCE

- **Election-cycle fiscal spikes** may indicate strategic spending around electoral periods. Merge with electoral calendar to test.
- **High `ira_tot`** indicates internal revenue dependence; **low `loc_tot`** indicates weak local revenue autonomy. The two typically move inversely.
- **High `govexp / totexp` with low `socservexp / totexp`** is a conventional flag for administrative-heavy, service-light spending.
- **Declining `taxtot` over time** suggests eroding local tax effort.
- **Negative `fundbal`** or negative net income indicates fiscal stress.
- **Coverage gaps** in a variable (per §7) can proxy for administrative capacity or reporting transparency.

---

# Revised Section 14 — Policy Decision Support Applications

The previous version read as a list of **analytical exercises**. For a hackathon building **decision support tools**, this section should instead describe **what the tool produces**, **what decision it informs**, and **who uses it**. Below is the replacement for §14.

---

## 14. POLICY DECISION SUPPORT APPLICATIONS

Each subsection specifies: (a) the **decision problem**, (b) the **tool output** (a concrete artifact — scorecard, flag, index, chart), (c) the **data inputs** from this dataset, and (d) the **intended user** in the policy process.

### 14.1 Fiscal Autonomy Scorecard

**Decision problem.** Which LGUs are structurally dependent on national transfers and therefore exposed to fiscal shocks (e.g., NTA changes, revenue shortfalls)?

**Tool output.**
- An **Autonomy Score** per LGU-year, built from `loc_tot` and `ira_tot`, mapped to tiers: *Self-Reliant / Balanced / Transfer-Dependent / Highly Dependent*.
- A ranked **dependency league table** by region and `lgutype`.
- A time-series panel showing whether an LGU's tier improved or deteriorated over 1992–2024.

**Data inputs.** `totlocsrc`, `ira`, `lgusincome`, `loc_tot`, `ira_tot`, `region`, `lgutype`, `fiscal_year`.

**Intended user.** DILG and DOF fiscal oversight units; regional development councils; LGU planning offices preparing budget strategy.

---

### 14.2 Election-Cycle Fiscal Monitor

**Decision problem.** Are LGUs accelerating spending in the run-up to elections, and which LGUs show the largest deviations from their own trend?

**Tool output.**
- A **pre-election spending anomaly flag** for each LGU-election cycle, comparing actual `totexp`, `socservexp`, `educexp`, and `healthexp` to a rolling baseline.
- A **cycle-vs-trend chart** per LGU, highlighting deviations greater than a configurable threshold (e.g., ±1.5 SD of the LGU's own pre-election baseline).
- A **red-flag list** for oversight agencies, ranked by anomaly magnitude.

**Data inputs.** `totexp`, `socservexp`, `educexp`, `healthexp`, `govexp`, `fiscal_year`, plus an external election calendar.

**Intended user.** COA and Ombudsman monitoring units; budget oversight committees; civic watchdogs and media.

---

### 14.3 Spending Quality Index

**Decision problem.** Is an LGU's budget skewed toward administration rather than service delivery, and how does that skew change over time?

**Tool output.**
- A **Service Orientation Score** per LGU-year, derived from `socserv_totexp`, `edu_totexp`, and `health_totexp` relative to `govt_totexp`.
- A **four-quadrant classification**: *Service-Led / Balanced / Admin-Heavy / Both-Low*, with LGU counts and fiscal weight per quadrant.
- A **persistent outlier register** — LGUs flagged in the bottom quintile for three consecutive years.

**Data inputs.** `socservexp`, `educexp`, `healthexp`, `govexp`, `totexp`, and the four ratios above.

**Intended user.** DBM regional offices; sector agencies (DepEd, DOH, DSWD) allocating counterpart funds; LGU budget committees.

---

### 14.4 Fiscal Stress Early-Warning Dashboard

**Decision problem.** Which LGUs are showing early signs of fiscal distress that warrant closer monitoring or technical assistance?

**Tool output.**
- A **Fiscal Stress Index** combining `fundbal < 0`, declining `totlax` trend, rising `ira_tot`, and shrinking `totexp` in real terms (after CPI deflation).
- A **traffic-light classification** (Green / Amber / Red) per LGU-year.
- A **transition map** showing LGUs that moved from Green to Red across consecutive years.

**Data inputs.** `fundbal`, `tottax`, `ira_tot`, `totexp`, `fiscal_year`, plus a CPI series for deflation.

**Intended user.** BLGF and DOF fiscal monitoring units; LGU associations (LCP, LMP, ULAP) providing peer technical support.

---

### 14.5 Local Revenue Effort Benchmark

**Decision problem.** Is an LGU collecting what it plausibly could, given its economic base and `lgutype`?

**Tool output.**
- A **Revenue Effort Score** per LGU-year, benchmarking `taxtot` against peer-group medians (matched on region, `lgutype`, and adjacent years).
- A **gap-to-peer estimate** quantifying untapped revenue potential.
- A **peer comparison card** usable in LGU-to-LGU learning sessions.

**Data inputs.** `tottax`, `taxtot`, `lgusincome`, `region`, `lgutype`, `fiscal_year`.

**Intended user.** BLGF local finance units; LGU treasurers; regional local government academies.

---

### 14.6 Transparency & Reporting Coverage Tracker

**Decision problem.** Which LGUs report the full set of expenditure categories, and where are gaps that obscure accountability analysis?

**Tool output.**
- A **Reporting Completeness Score** per LGU-year, based on the share of canonical fiscal variables with non-null values.
- A **coverage heat map** by year and variable, exposing where era changes or LGU-level gaps appear.
- A **reporting-quality tier list** usable as a precondition filter for other tools (e.g., exclude low-coverage LGUs from stress scoring).

**Data inputs.** Nullity pattern across `educexp`, `healthexp`, `socservexp`, `econdevexp`, `laborexp`, `housingexp`, `fundbal`, and all expenditure variables.

**Intended user.** COA audit planning; BLGF data quality unit; researchers consuming LGU fiscal data.

---

### 14.7 Long-Run Structural Change Explorer

**Decision problem.** Has the 1991 Local Government Code and subsequent reforms shifted LGU spending toward social services, and how widely does the shift vary across regions?

**Tool output.**
- A **structural change chart** per region, tracking the social-vs-administrative spending split across 1992–2024.
- A **convergence scatter** showing whether low-spending LGUs in early years caught up by 2024 (requires population join).
- A **regional typology** grouping LGUs by their 30-year trajectory shape.

**Data inputs.** `socservexp`, `govexp`, `totexp`, `fiscal_year`, `region`, `lgutype`, plus a population series.

**Intended user.** NEDA regional development staff; academic and policy research units; Congressional oversight committees.

---

### 14.8 LGU Peer-Finder Tool

**Decision problem.** An LGU planner wants to compare their fiscal profile against the most similar peers — not against national averages.

**Tool output.**
- A **peer-matching engine** that, given a target LGU and year, returns the N most similar LGUs based on fiscal profile distance (using `loc_tot`, `ira_tot`, `taxtot`, `socserv_totexp`, `govt_totexp`, and `lgutype`).
- A **side-by-side comparison card** with the target LGU and its top peers across all canonical fiscal indicators.
- A **peer benchmark line** overlaid on the LGU's own time series.

**Data inputs.** All canonical fiscal variables and ratios, `region`, `lgutype`, `fiscal_year`.

**Intended user.** LGU planning and budget offices; LGU leagues; regional capacity-building programs.

---

### 14.9 Summary Mapping — Decision to Tool

| Decision to be made | Tool | Primary users |
|---|---|---|
| Which LGUs are transfer-dependent? | §14.1 Autonomy Scorecard | DILG, DOF, RDCs |
| Which LGUs show pre-election anomalies? | §14.2 Election-Cycle Monitor | COA, Ombudsman, media |
| Which LGUs under-serve vs over-administer? | §14.3 Spending Quality Index | DBM, sector agencies |
| Which LGUs face fiscal distress? | §14.4 Early-Warning Dashboard | BLGF, DOF, LGU associations |
| Which LGUs are under-collecting? | §14.5 Revenue Effort Benchmark | BLGF, treasurers |
| Which LGUs report incompletely? | §14.6 Transparency Tracker | COA, researchers |
| Has decentralization changed spending? | §14.7 Structural Explorer | NEDA, Congress, academe |
| Who are an LGU's closest peers? | §14.8 Peer-Finder | LGU planners, leagues |

---

### Notes on implementation

- All tools consume the **canonical codes** in §5 and **derived variables** in §9. None require access to the 112 raw columns.
- Tools should declare an **explicit coverage threshold** (per §7) and either exclude or flag LGUs/years below it. Silent `NaN` substitution is not acceptable in a policy tool.
- Every output should carry the LGU's `lgu_key` and `fiscal_year` so that any displayed result can be traced back to the underlying source row.
- Where tools produce rankings or flags, publish the **decision rule** (thresholds, peer groups, baselines) alongside the output. A policymaker must be able to see *why* an LGU was flagged.

---

## 15. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
|---|---|
| Consolidation script | `scripts/consolidate_lgu_finance.py` (v2) |
| Input files | `data/SRE/By-LGU-SRE-{1992..2024}.{xls,xlsx}` (33 files) |
| Header detection | Keyword scan (`REGION`/`PROVINCE`/`LGU`) with forward-fill of merged cells |
| Data-start detection | First row with ≥ 10 numeric cells after header block |
| Excel engine | `xlrd` for `.xls` (1992), `openpyxl` for `.xlsx` |
| Excluded sheets | Any sheet name containing `metadata`, `meta`, `notes`, `readme`, `definitions` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\*.parquet -Algorithm MD5` |

---

## 16. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *LGU SRE Panel Dataset, 1992–2024* [lgu_finance_1992_2024.parquet]. Derived from the Bureau of Local Government Finance (BLGF) Statement of Receipts and Expenditures. https://blgf.gov.ph/lgu-timeseries-data/

---

## 17. VERSION HISTORY

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-01 | Initial release: 33 annual files consolidated, hierarchical headers parsed, 56,110 LGU-years × 112 columns |

---

**End of Document.**