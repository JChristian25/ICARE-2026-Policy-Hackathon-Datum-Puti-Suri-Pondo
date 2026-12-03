# NATIONAL NATURAL CAPITAL: ENERGY & MINERAL ASSET ACCOUNTS SUITE (2000–2025)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `National_Natural_Capital` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Asset Accounts for Energy and Mineral Resources of the Philippines (compiled under the UN System of Environmental-Economic Accounting Central Framework [SEEA-CF], sourced from DOE and DENR-MGB) |
| **Coverage** | `2000–2025` (`26` annual periods, Energy Resources); `2016–2025` (`10` annual periods, Mineral Resources) |
| **Unit of Observation** | `resource` × `resource_class` × `fiscal_year` |
| **Dimensions** | `312 × 30` (`national_energy_asset_accounts_2000_2025`) and `130 × 30` (`national_mineral_asset_accounts_2016_2025`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because energy asset accounts span `2000–2025` (`4` energy commodities) while mineral asset accounts span `2016–2025` (`4` metallic minerals plus a `Total` monetary row), they are distributed as **2 normalized SEEA-CF Asset Account datasets** inside `output/National_Natural_Capital/` (each exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/National_Natural_Capital/`) | Source Files | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `national_energy_asset_accounts_2000_2025` | `Monetary Asset Accounts for Energy Resources.csv`; `Physical Asset Accounts for Energy Resources.csv` | `312 × 30` | `resource` × `resource_class` × `fiscal_year` (`2000–2025`) | Coal, Oil, Natural Gas, and Condensate reserve depletion, discoveries, and Net Present Value (NPV) asset valuation |
| `national_mineral_asset_accounts_2016_2025` | `Monetary Asset Accounts for Mineral Resources.csv`; `Physical Asset Accounts for Mineral Resources.csv` | `130 × 30` | `resource` × `resource_class` × `fiscal_year` (`2016–2025`) | Gold, Copper, Nickel, and Chromite physical ore/metal reserves (`Classes A, B, C`) and `Class A` monetary valuation |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `phys_opening_stock`, `phys_extractions`, `mon_closing_stock`, `mon_revaluations`) |
| **Physical vs. Monetary prefixes** | `phys_*` = Physical stock/flow quantities measured in resource-specific units recorded in `phys_unit`; `mon_*` = Monetary asset values measured in current Philippine Pesos recorded in `mon_unit` |
| **SEEA-CF UNFC Reserve Classes** | **`Class A`:** Commercially recoverable resources (proven/probable reserves viable under current prices and technology—the *only* class valued in Monetary Asset Accounts); **`Class B`:** Potentially commercially recoverable resources (contingent/marginal deposits); **`Class C`:** Non-commercial and other known deposits (sub-economic/inferred resources) |
| **`<NA>` / `NaN**` | Structurally inapplicable or unreported cell (e.g., `mon_*` columns on `Class B` and `Class C` rows because UN SEEA-CF restricts monetary valuation to commercially recoverable `Class A` reserves, or `phys_*` columns on the `Total` monetary row in `Dataset B`). **Never** interpret as zero |

---

## 3. SHARED IDENTIFIERS & METADATA COLUMNS (6 columns in both datasets)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `resource` | String | Subsoil energy or metallic mineral resource name | **Energy (`Dataset A`):** `"Coal"`, `"Condensate"`, `"Natural Gas"`, `"Oil"`; **Mineral (`Dataset B`):** `"Total"`, `"Chromite"`, `"Copper"`, `"Gold"`, `"Nickel"` |
| `resource_class` | String | UN Framework Classification (UNFC) / SEEA-CF commercial viability tier | `"Class A"`, `"Class B"`, `"Class C"` |
| `phys_unit` | String | Physical unit of measurement for all `phys_*` columns in that row | **Energy:** `"metric tons"`, `"barrels"`, `"standard cubic feet of gas"`, `"barrels of oil"`; **Mineral:** `"metric tons (ore)"`, `"metric tons (metal content)"`, `"kilograms (metal content)"`, `"dry metric tons (ore)"`, `<NA>` on `"Total"` |
| `mon_unit` | String | Monetary unit of measurement for all `mon_*` columns in that row | **Energy:** `"Million Philippine Pesos (PhP)"` (`Class A`), `<NA>` (`Classes B, C`); **Mineral:** `"billion pesos"` (`Total`), `"million pesos"` (`Class A` individual minerals), `<NA>` (`Classes B, C`) |
| `fiscal_year` | `Int64` | Calendar accounting year | `2000`–`2025` (`Dataset A`); `2016`–`2025` (`Dataset B`) |
| `is_preliminary_year` | `Int64` | Binary flag indicating preliminary PSA estimate (`1` = `2025P` in `Dataset B`, `0` = final) | `0`, `1` |
| `is_total_row` | `Int64` | Binary flag identifying the aggregate `"Total"` monetary row in `Dataset B` (`1` = Total across all 4 `Class A` minerals, `0` = Individual resource) | `0`, `1` |

> **Critical Unit & Aggregation Rules:**
> 1. **Never sum `phys_*` across different `resource` rows**—Coal is in `metric tons`, Oil/Condensate in `barrels`, Natural Gas in `standard cubic feet`, and Gold in `kilograms` while Nickel is in `dry metric tons`. Always group by `(resource, phys_unit)` or filter to one resource at a time.
> 2. **Watch `mon_unit` scale in `Dataset B`:** Individual minerals (`Chromite`, `Copper`, `Gold`, `Nickel`) are recorded in **`million pesos`**, whereas the aggregate `Total` row (`is_total_row == 1`) is recorded in **`billion pesos`** (divide individual minerals by `1,000` before comparing against `Total`).
> 
> 

---

## 4. CANONICAL SEEA-CF STOCK & FLOW VARIABLES (24 columns in each dataset)

Both datasets share the exact 12-item SEEA-CF Asset Account structure across **Physical (`phys_*`, 12 columns)** and **Monetary (`mon_*`, 12 columns)** domains:

| Canonical Stem (`phys_*` & `mon_*`) | Raw Source Line Item | Data Type | SEEA-CF Stock / Flow Definition |
| --- | --- | --- | --- |
| `*_opening_stock` | `OPENING STOCKS` | `float64` | Stock level / Net Present Value (NPV) of the subsoil resource at the beginning of `fiscal_year` (January 1). Equals prior year's `*_closing_stock`. |
| `*_discoveries` | `...Discoveries` | `float64` | Additions to stock resulting from newly explored and confirmed deposits during `fiscal_year` (`+`). |
| `*_upward_reappraisals` | `...Upward reappraisals` | `float64` | Positive revisions to previously estimated reserve volumes/values due to new geological surveys, improved extraction technology, or higher commodity prices (`+`). |
| `*_add_reclassifications` | `...Addition: Reclassifications` | `float64` | Resources upgraded into the current `resource_class` from another class (e.g., `Class B` reserves reclassified into commercially viable `Class A` reserves) (`+`). |
| `*_total_additions` | `..Total additions to stock` | `float64` | Sum of all positive stock additions: `discoveries + upward_reappraisals + add_reclassifications`. |
| `*_extractions` | `...Extractions` | `float64` | Physical quantity or resource rent value removed from subsoil reserves through mining or oil/gas/coal production during `fiscal_year` (`-`). |
| `*_catastrophic_losses` | `...Catastrophic losses` | `float64` | Rare, large-scale physical destruction of reserves caused by major natural disasters, mine collapses, or blowouts (`-`). |
| `*_downward_reappraisals` | `...Downward reappraisals` | `float64` | Negative revisions to reserve estimates due to geological reassessment or adverse economic feasibility (`-`). |
| `*_red_reclassifications` | `...Reduction: Reclassifications` | `float64` | Resources downgraded out of the current `resource_class` into a lower viability class (`-`). |
| `*_total_reductions` | `..Total reductions in stock` | `float64` | Sum of all stock reductions: `extractions + catastrophic_losses + downward_reappraisals + red_reclassifications`. |
| `*_revaluations` | `..Revaluations` | `float64` | Holding gains or losses in **Monetary Asset Accounts (`mon_revaluations`)** resulting solely from changes in global commodity prices and discount rates between opening and closing dates (`<NA>` in `phys_revaluations` because physical quantities do not experience price revaluations). |
| `*_closing_stock` | `CLOSING STOCKS` | `float64` | Stock level / Net Present Value (NPV) at the end of `fiscal_year` (December 31). |

---

## 5. SEEA-CF ASSET ACCOUNTING IDENTITIES & EMPIRICAL BENCHMARKS

### 5.1 Fundamental Stock–Flow Identities

* **Physical Asset Account Identity (`phys_*`):**

$$\text{phys\_closing\_stock}_t = \text{phys\_opening\_stock}_t + \text{phys\_total\_additions}_t - \text{phys\_total\_reductions}_t$$


* **Monetary Asset Account Identity (`mon_*`, `Class A` only):**

$$\text{mon\_closing\_stock}_t = \text{mon\_opening\_stock}_t + \text{mon\_total\_additions}_t - \text{mon\_total\_reductions}_t + \text{mon\_revaluations}_t$$



*(Note: In SEEA-CF monetary accounts, `mon_revaluations` captures the massive year-to-year swings driven by global coal, oil/gas, nickel, and gold price shocks.)*
* **Inter-Temporal Continuity Identity:**

$$\text{opening\_stock}_t \equiv \text{closing\_stock}_{t-1}$$



### 5.2 Key Empirical Benchmarks

* **Energy Resources (`Dataset A`, `2000–2025`):**
* **Coal (`Class A`):** Opening stock grew from `237.64M metric tons` (`₱19,172M`) in `2000` to `₱247,686M` (`₱247.69B`) opening stock in `2025` following major `2016` discoveries (`212.94M metric tons`) and `2023` reclassifications (`81.67M metric tons`).
* **Natural Gas & Condensate (`Class A`):** Reflects the Malampaya deepwater gas-to-power field lifecycle in Palawan (`standard cubic feet of gas` and `barrels` of condensate), showing steady cumulative extraction depletion across `2001–2025`.


* **Mineral Resources (`Dataset B`, `2016–2025`):**
* **Total `Class A` Metallic Mineral Wealth (`is_total_row == 1`):** Doubled from **`₱246.06 billion`** opening stock in `2016` to **`₱500.20 billion`** opening stock in `2025P` (`+103.3%`), driven primarily by Nickel (`dry metric tons (ore)`), Gold (`kilograms (metal content)`), and Copper (`metric tons (metal content)`).



---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(resource, resource_class, fiscal_year)`
* **Primary key (`Dataset B`):** `(resource, resource_class, fiscal_year)`

```python
import pandas as pd

energy = pd.read_parquet("output/National_Natural_Capital/national_energy_asset_accounts_2000_2025.parquet")
mineral = pd.read_parquet("output/National_Natural_Capital/national_mineral_asset_accounts_2016_2025.parquet")

# 1. Compute Remaining Reserve Life (Years at Current Extraction Rate) for Class A Energy Resources
e_class_a = energy[energy["resource_class"] == "Class A"].copy()
e_class_a["reserve_to_extraction_years"] = (
    e_class_a["phys_closing_stock"] / e_class_a["phys_extractions"].replace(0, pd.NA)
).round(1)

# 2. Harmonize Mineral Monetary Stocks to Billion PhP and Compare Against Total Row (2016-2025)
m_class_a = mineral[(mineral["resource_class"] == "Class A") & (mineral["is_total_row"] == 0)].copy()
m_class_a["mon_closing_stock_b_php"] = (m_class_a["mon_closing_stock"] / 1_000.0).round(2)
m_class_a["mon_extractions_b_php"] = (m_class_a["mon_extractions"] / 1_000.0).round(2)

```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Heterogeneous `phys_unit` across rows** | Each commodity uses its own physical unit (`metric tons`, `barrels`, `standard cubic feet`, `kilograms`, `dry metric tons`) | Never sum `phys_*` columns across different `resource` values |
| **Unit scale difference in `Dataset B` (`million` vs. `billion pesos`)** | Individual mineral `Class A` rows are in `million pesos`, while the `"Total"` row is in `billion pesos` | Divide individual mineral `mon_*` values by `1,000` (or filter `is_total_row == 0` vs. `is_total_row == 1`) before summing |
| **`<NA>` in `mon_*` for `Class B` & `Class C**` | Only commercially viable `Class A` reserves receive monetary NPV valuation under UN SEEA-CF | Filter `resource_class == "Class A"` when analyzing monetary asset values (`mon_*`) |
| **`<NA>` in `phys_revaluations**` | Revaluations represent pure price/discount-rate changes and apply only to monetary accounts (`mon_revaluations`) | Expect `phys_revaluations` to be `NaN` across all rows |
| **Preliminary `2025P` mineral figures** | `Dataset B` `2025` observations carry `is_preliminary_year == 1` (`2025P` in PSA source) | Flag `2025` mineral figures as preliminary (`P`) in published charts and briefs |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_env_natural_capital.py` (v1) |
| Inspection script | `scripts/inspect_env_natural_capital.py` (v1) |
| Input files | `data/PSA/Environment/National_Natural_Capital/raw/*.csv` (4 files) |
| Stock–flow pivoting | Transforms wide `2000–2025` (`Energy`) and `2016–2025P` (`Mineral`) matrices into clean longitudinal panels with 12 physical and 12 monetary SEEA-CF columns |
| Unit extraction | Parses embedded unit strings from resource labels (e.g., `"Coal, in metric tons"` $\rightarrow$ `resource="Coal"`, `phys_unit="metric tons"`) |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\National_Natural_Capital\* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 Malampaya Depletion & Energy Security Transition Monitor

**Decision problem.** As indigenous `Class A` Natural Gas and Condensate reserves decline (`phys_closing_stock` vs. `phys_extractions` in `national_energy_asset_accounts_2000_2025`), how many years of commercially recoverable domestic gas remain, and how exposed is the Luzon power grid to imported LNG/coal price volatility?

**Tool output.** Indigenous Energy Reserve-to-Extraction (`R/P`) Horizon Tracker modeling physical depletion trajectories alongside `mon_revaluations` volatility.

**Primary user.** Department of Energy (DOE), Energy Regulatory Commission (ERC), NEDA Infrastructure Staff.

### 9.2 Mining Fiscal Regime & LGU National Wealth Share Audit (`BLGF ENRD` Linkage)

**Decision problem.** Between `2016` and `2025`, `Class A` metallic mineral asset wealth rose from `₱246.06B` to `₱500.20B`, yet resource-rich provinces often capture a small fraction of resource rent through mining taxes and national wealth shares.

**Tool output.** Resource Rent & Fiscal Capture Comparator pairing annual mineral extractions (`mon_extractions` in `Dataset B`) against LGU national wealth shares and mining revenues (`lgu_enrd_2009_2025` and `lgu_finance_1992_2025`) to evaluate mining royalty reform proposals.

**Primary user.** DOF Fiscal Policy and Monitoring Group (FPMG), DENR Mines and Geosciences Bureau (MGB), Extractive Industries Transparency Initiative (PH-EITI).

### 9.3 Critical Minerals (Nickel, Copper, Chromite) Strategic Supply & Value-Addition Dashboard

**Decision problem.** Global green-energy demand is accelerating extraction of Philippine Nickel (`dry metric tons`) and Copper (`metal content`), raising trade-offs between rapid ore depletion and domestic mineral processing/refining.

**Tool output.** Critical Minerals Stock-Flow Scorecard tracking `Class A` extraction rates against `Class B` $\rightarrow$ `Class A` reclassifications (`phys_add_reclassifications`) and new discoveries (`phys_discoveries`).

**Primary user.** DTI Board of Investments (BOI), DENR-MGB, NEDA.

---

## 10. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *National Natural Capital: Energy (2000–2025) and Mineral (2016–2025) Asset Accounts Panel Datasets* [national_energy_asset_accounts_2000_2025.parquet; national_mineral_asset_accounts_2016_2025.parquet]. Derived from the Philippine Statistics Authority (PSA) Asset Accounts for Energy and Mineral Resources (SEEA-CF). [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Energy (`312 × 30`, `2000–2025`) and Mineral (`130 × 30`, `2016–2025P`) Physical & Monetary Asset Accounts into `output/National_Natural_Capital/`. |

---
