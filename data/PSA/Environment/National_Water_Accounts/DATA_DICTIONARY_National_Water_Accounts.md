# NATIONAL WATER ACCOUNTS: PHYSICAL & MONETARY SUPPLY AND USE SUITE (2010–2025)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `National_Water_Accounts` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Water Accounts of the Philippines (compiled under the UN System of Environmental-Economic Accounting Central Framework [SEEA-CF] and SEEA-Water) |
| **Coverage** | `2010–2025` (`16` annual accounting periods) |
| **Unit of Observation** | `account_table` × `fiscal_year` × `line_item` (`Dataset A`); `fiscal_year` × `line_item` (`Dataset B`) |
| **Dimensions** | `432 × 15` (`national_water_physical_supply_use_2010_2025`) and `32 × 12` (`national_water_monetary_supply_use_2010_2025`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the physical flow tables measure volumetric water exchanges in **Million Cubic Meters (MCM)** while the monetary table measures economic transactions in **Million Philippine Pesos (PhP)**, they are distributed as **2 normalized datasets** inside `output/National_Water_Accounts/` (each exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/National_Water_Accounts/`) | Source File(s) | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `national_water_physical_supply_use_2010_2025` | `Physical Supply Table for Water Resources.csv`; `Physical Use Table for Water Resources.csv` | `432 × 15` | `account_table` × `fiscal_year` × `line_item` | Sectoral water abstraction, distribution vs. own-use, return flows, and water consumption (`MCM`) |
| `national_water_monetary_supply_use_2010_2025` | `Water Accounts of the Philippines- Monetary Supply and Use Table by Year, Items and Sectors.csv` | `32 × 12` | `fiscal_year` × `line_item` | Economic valuation of piped/distributed water supply, industrial intermediate consumption, and household/government final expenditure (`Million PhP`) |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `agriculture_mcm`, `electricity_gas_steam_mcm`, `households_m_php`) |
| **Unit suffixes** | `*_mcm` = Physical water volume in **Million Cubic Meters (`MCM`)** (`1 MCM = 1,000,000 m³ = 1,000 megaliters`); `*_m_php` = Monetary value in **Million Philippine Pesos (`Million PhP`)** at current prices |
| **`is_subtotal_row` flag** | `1` = Uppercase summary/total row in SEEA-Water accounting structure (e.g., `TOTAL SUPPLY ABSTRACTED WATER`, `WATER CONSUMPTION`); `0` = Indented (`..`) detail component row (e.g., `Surface water`, `Ground water`) |
| **`<NA>` / `NaN**` | Structurally blank cell in SEEA-Water supply-use matrix (denoted `.` or `..` in raw PSA exports where a specific sector does not supply or receive that flow category). **Never** treat structural matrix blanks as missing survey data |

---

## 3. DATASET A: `national_water_physical_supply_use_2010_2025` (`432 rows × 15 columns`)

### 3.1 Accounting Structure & Flow Identifiers (5 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `account_table` | String | Identifies whether the row originates from the SEEA-Water Physical Supply Table (`224` rows = `14` items × `16` years) or Physical Use Table (`208` rows = `13` items × `16` years) | `"Physical Supply"`, `"Physical Use"` |
| `fiscal_year` | `Int64` | Calendar accounting year (`2010` through `2025`) | `2010`–`2025` |
| `line_item` | String | Standardized SEEA-Water flow category (leading `..` indentation stripped) | See Section 3.3 |
| `is_subtotal_row` | `Int64` | Binary indicator distinguishing major accounting subtotals (`1`) from indented detail lines (`0`) | `0`, `1` |
| `unit` | String | Physical measurement unit | `"Million Cubic Meters (MCM)"` |

> **Aggregation Warning:** Because `is_subtotal_row == 1` rows equal the sum of their constituent `is_subtotal_row == 0` detail rows (and `Physical Supply` mirrors `Physical Use` in accounting equilibrium), **always filter by a single `account_table` and either `is_subtotal_row == 0` or a specific `line_item**` before summing across rows.

### 3.2 Institutional & Economic Sector Columns — in Million Cubic Meters (10 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `agriculture_mcm` | `Agriculture, Forestry and Fishing` | `float64` | `MCM` | Water flows associated with crop irrigation, livestock, forestry, and aquaculture/fishing (PSIC Section A) |
| `mining_mfg_const_mcm` | `Mining and Quarrying, Manufacturing, and Construction` | `float64` | `MCM` | Water flows associated with mining/quarrying, industrial manufacturing, and construction (PSIC Sections B, C, F) |
| `electricity_gas_steam_mcm` | `Electricity, Gas, Steam, and Airconditioning Supply` | `float64` | `MCM` | Water flows associated with power generation—primarily non-consumptive hydropower turbined water and thermal cooling (PSIC Section D) |
| `water_supply_mcm` | `Water Supply` | `float64` | `MCM` | Water abstracted, treated, distributed, or lost in transit by water utilities/districts (PSIC Division 36) |
| `other_industries_mcm` | `Other Industries` | `float64` | `MCM` | Water flows associated with commercial, institutional, tourism, and services sectors (PSIC Sections E [excl. 36], G–U) |
| `total_industry_mcm` | `TOTAL INDUSTRY` | `float64` | `MCM` | Sum of all 5 economic industry columns (`agriculture` + `mining_mfg_const` + `electricity_gas_steam` + `water_supply` + `other_industries`) |
| `households_mcm` | `Households` | `float64` | `MCM` | Water received/used by residential households (from piped distribution and self-abstraction) and wastewater returned by households |
| `accumulation_mcm` | `Accumulation` | `float64` | `MCM` | Changes in water stored in artificial reservoirs, dams, or water infrastructure during the accounting period |
| `environment_flows_mcm` | `Flows from the environment` / `Flows to the environment` | `float64` | `MCM` | **Physical Supply:** natural water abstracted *from* inland surface/groundwater resources; **Physical Use:** return flows and evaporation discharged *back to* the environment |
| `total_supply_use_mcm` | `Total Supply` / `Total Use` | `float64` | `MCM` | Row horizontal accounting total (`total_industry_mcm + households_mcm + accumulation_mcm + environment_flows_mcm`) |

### 3.3 SEEA-Water Line Item Inventory (`line_item`)

| `account_table` | `line_item` | `is_subtotal_row` | Accounting Meaning |
| --- | --- | --- | --- |
| `Physical Supply` | `Surface water` | `0` | Water abstracted from rivers, lakes, and reservoirs (`Flows from the environment`) |
| `Physical Supply` | `Ground water` | `0` | Water abstracted from underground aquifers and wells (`Flows from the environment`) |
| `Physical Supply` | `TOTAL SUPPLY ABSTRACTED WATER` | `1` | Total water removed from inland water resources (`Surface water + Ground water`) |
| `Physical Supply` | `For distribution` | `0` | Abstracted/treated water supplied by `Water Supply` utilities to other sectors |
| `Physical Supply` | `For own-use` | `0` | Water abstracted directly by industries/households for their own internal production/use |
| `Physical Supply` | `To inland water resources` | `0` | Treated/untreated wastewater and turbined water discharged back into rivers/lakes/groundwater |
| `Physical Supply` | `To other sources` | `0` | Return flows discharged directly to the sea or non-inland sinks |
| `Physical Supply` | `TOTAL RETURN FLOWS` | `1` | Total water returned by the economy to the environment (`To inland water resources + To other sources`) |
| `Physical Supply` | *(Remaining supply rows)* | `0` / `1` | Reused water, losses in distribution, and `TOTAL SUPPLY` balancing check |
| `Physical Use` | `Surface water` | `0` | Sectoral intake of abstracted surface water |
| `Physical Use` | `Ground water` | `0` | Sectoral intake of abstracted groundwater |
| `Physical Use` | `TOTAL USE ABSTRACTED WATER` | `1` | Total abstracted water received by economic industries (mirrors `TOTAL SUPPLY ABSTRACTED WATER`) |
| `Physical Use` | `Distributed water` | `0` | Piped/metered water purchased by industries and households from `Water Supply` utilities |
| `Physical Use` | `Own use of water` | `0` | Self-abstracted water used directly within the abstracting sector |
| `Physical Use` | `Return to inland water resources` | `0` | Water received back by inland water bodies (`Flows to the environment`) |
| `Physical Use` | `Return to other sources` | `0` | Water received back by marine/other environmental sinks (`Flows to the environment`) |
| `Physical Use` | `TOTAL RETURN FLOWS` | `1` | Total return flows absorbed by the environment |
| `Physical Use` | `WATER CONSUMPTION` | `1` | **Consumptive water use**—water abstracted and evaporated, transpired by crops, or incorporated into products/humans rather than returned to inland water resources |

---

## 4. DATASET B: `national_water_monetary_supply_use_2010_2025` (`32 rows × 12 columns`)

### 4.1 Economic Valuation Identifiers & Sector Columns — in Million PhP (12 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `fiscal_year` | `Year` | `Int64` | Year | Calendar accounting year (`2010` through `2025`) |
| `line_item` | `Items` | String | Flow Type | `"SUPPLY OF WATER"` (domestic output of water collection, treatment, and supply) or `"INTERMEDIATE CONSUMPTION AND FINAL USE"` (sectoral expenditure on water services) |
| `unit` | Derived | String | Currency Unit | `"Million Philippine Pesos (PhP)"` |
| `agriculture_m_php` | `Agriculture, Forestry and Fishing` | `float64` | `Million PhP` | Intermediate expenditure on water services by agriculture, forestry, and fishing (`₱1,573.39M` in `2010`) |
| `mining_mfg_const_m_php` | `Mining and Quarrying,Manufacturing, and Construction` | `float64` | `Million PhP` | Intermediate expenditure on water services by mining, manufacturing, and construction (`₱23,126.02M` in `2010`) |
| `electricity_gas_steam_m_php` | `Electricity, Gas, Steam, and Airconditioning Supply` | `float64` | `Million PhP` | Intermediate expenditure on water services by power/steam utilities (`₱851.65M` in `2010`) |
| `water_supply_m_php` | `Water Supply` | `float64` | `Million PhP` | **On `SUPPLY OF WATER`:** total monetary supply of water utilities (`₱65,814.95M` in `2010` $\rightarrow$ `₱221,681.53M` in `2025`); **On `INTERMEDIATE CONSUMPTION...`:** intra-sector water purchases |
| `other_industries_m_php` | `Other Industries` | `float64` | `Million PhP` | Intermediate expenditure on water services by commercial, services, and institutional industries (`₱15,049.47M` in `2010`) |
| `total_industry_m_php` | `Total Industry` | `float64` | `Million PhP` | Total intermediate consumption of water across all industries (`₱40,723.43M` in `2010` $\rightarrow$ `₱130,430.09M` in `2025`) |
| `households_m_php` | `Households` | `float64` | `Million PhP` | Final consumption expenditure on water by households (`₱24,770.86M` in `2010` $\rightarrow$ `₱89,591.74M` in `2025`) |
| `government_m_php` | `Government` | `float64` | `Million PhP` | Final consumption expenditure on water by general government (`₱320.65M` in `2010` $\rightarrow$ `₱1,659.71M` in `2025`) |
| `total_m_php` | `TOTAL` | `float64` | `Million PhP` | Total monetary supply / total intermediate + final use (`₱65,814.95M` in `2010` $\rightarrow$ `₱221,681.53M` in `2025`) |

---

## 5. SEEA-WATER ACCOUNTING IDENTITIES & EMPIRICAL BENCHMARKS

* **Physical Supply–Use Equilibrium Identity:**

$$\text{TOTAL SUPPLY ABSTRACTED WATER}_{\text{Supply}} \equiv \text{TOTAL USE ABSTRACTED WATER}_{\text{Use}}$$



For example, in `2025`, total water abstracted from the environment equaled **`247,012 MCM` (`247.01 billion cubic meters`)**, up `+27.27%` from `194,083 MCM` in `2010`.
* **Sectoral Abstraction Dominance vs. Consumptive Use:**
* In `2025`, **Electricity, Gas, Steam & Airconditioning (`145,483 MCM`, `58.9%`)** and **Agriculture (`67,301 MCM`, `27.2%`)** accounted for `86.1%` of all physical water abstraction. However, nearly `100%` of hydropower water is immediately returned to rivers (`TOTAL RETURN FLOWS`), making **Agriculture** the dominant *consumptive* water user.
* Surface water supplies ~`98%` of national abstraction, while groundwater supplies ~`2%` (primarily for municipal `Water Supply` districts and industrial/household wells).


* **Monetary Supply–Use Equilibrium Identity:**

$$\text{total\_m\_php}_{\text{Supply}} \equiv \text{total\_industry\_m\_php}_{\text{Use}} + \text{households\_m\_php}_{\text{Use}} + \text{government\_m\_php}_{\text{Use}}$$



Between `2010` and `2025`, the monetary value of distributed water supply more than tripled (`+236.8%`), from **`₱65,814.95M`** to **`₱221,681.53M`**, with **Households (`40.4%` in `2025`)** and **Mining/Manufacturing/Construction** driving the largest monetary shares.

---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(account_table, fiscal_year, line_item)`
* **Primary key (`Dataset B`):** `(fiscal_year, line_item)`

```python
import pandas as pd

phys = pd.read_parquet("output/National_Water_Accounts/national_water_physical_supply_use_2010_2025.parquet")
mon = pd.read_parquet("output/National_Water_Accounts/national_water_monetary_supply_use_2010_2025.parquet")

# 1. Compute Implied Unit Cost of Distributed Water (PhP per Cubic Meter) across 2010-2025
dist_vol = phys[
    (phys["account_table"] == "Physical Supply") & (phys["line_item"] == "For distribution")
][["fiscal_year", "total_supply_use_mcm"]].rename(columns={"total_supply_use_mcm": "distributed_mcm"})

mon_sup = mon[mon["line_item"] == "SUPPLY OF WATER"][["fiscal_year", "total_m_php"]]

unit_price = dist_vol.merge(mon_sup, on="fiscal_year")
# 1 Million PhP / 1 Million Cubic Meters = 1 PhP per m³
unit_price["implied_php_per_cubic_meter"] = (
    unit_price["total_m_php"] / unit_price["distributed_mcm"]
).round(2)

# 2. Extract Sectoral Abstraction Shares in 2025
abs_2025 = phys[
    (phys["account_table"] == "Physical Use")
    & (phys["line_item"] == "TOTAL USE ABSTRACTED WATER")
    & (phys["fiscal_year"] == 2025)
].iloc[0]

```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Stacked Supply & Use tables in `Dataset A**` | `Physical Supply` (`224` rows) and `Physical Use` (`208` rows) share `fiscal_year` and `line_item` names | Always filter `account_table == "Physical Supply"` or `account_table == "Physical Use"` before querying |
| **Subtotal vs. detail rows (`is_subtotal_row`)** | Both parent totals (`is_subtotal_row == 1`) and child items (`0`) exist in `line_item` | Filter by `is_subtotal_row` or exact `line_item` string so flows are never summed twice |
| **Structural matrix `<NA>` cells** | SEEA-Water supply-use tables leave cells blank (`.`) where an institutional sector has no flow for a given line item | Treat `<NA>` in sector cells as structural zeros (`0.0`) only when summing across sectors |
| **National-only spatial grain** | PSA compiles SEEA-Water accounts at the national level (`Philippines`) without regional/provincial disaggregation | Join on `fiscal_year` (`2010–2025`) with national macroeconomic, BLGF national LGU aggregates, or climate/GHG panels |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_env_water_accounts.py` (v1) |
| Inspection script | `scripts/inspect_env_water_accounts.py` (v1) |
| Input files | `data/PSA/Environment/National_Water_Accounts/raw/*.csv` (3 files) |
| Hierarchy & column harmonization | Strips leading `..` indentation into `is_subtotal_row`, harmonizes `Flows from/to the environment` and `Total Supply/Use` headers, and normalizes spacing in `Mining and Quarrying, Manufacturing, and Construction` |
| Missing-value parsing | Converts `"."`, `".."`, `"-"` to `NaN`; stores volumes (`MCM`) and values (`Million PhP`) as `float64` and `fiscal_year`/`is_subtotal_row` as `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\National_Water_Accounts\* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 SDG 6.4 Water Use Efficiency & Implied Water Tariff Trajectory Tracker

**Decision problem.** How has the economic value generated per cubic meter of distributed water (`total_m_php / distributed_mcm`) and household water expenditure burden (`households_m_php`) evolved between `2010` and `2025`?

**Tool output.** National Water Productivity & Affordability Scorecard tracking **SDG Indicator 6.4.1** (*Change in water-use efficiency over time*) alongside implied residential water tariffs (`PhP/m³`).

**Primary user.** NEDA Infrastructure Staff (IS), Local Water Utilities Administration (LWUA), National Water Resources Board (NWRB), MWSS Regulatory Office.

### 9.2 Hydropower vs. Irrigation Water Allocation & El Niño Drought Stress Simulator

**Decision problem.** Because Power (`58.9%` of total abstraction) and Agriculture (`27.2%` of total abstraction, and the #1 consumptive user) compete for surface water in major river basins during El Niño dry spells, how much consumptive water buffer exists?

**Tool output.** Sectoral water-balance simulator separating non-consumptive turbined flows (`TOTAL RETURN FLOWS`) from net `WATER CONSUMPTION` across `2010–2025` to model drought rationing trade-offs between food security and grid power stability.

**Primary user.** NWRB, National Irrigation Administration (NIA), Department of Energy (DOE), PAGASA.

### 9.3 Industrial Water Intensity & Non-Revenue Water Loss Benchmark

**Decision problem.** Manufacturing and construction spend over `₱23B–₱70B+` annually on water services while water utilities incur physical distribution losses (`Losses in distribution` in `Physical Supply/Use`).

**Tool output.** Industrial water-intensity and utility distribution-loss diagnostic benchmarking physical water losses (`MCM`) against monetary water supply (`water_supply_m_php`) to justify LWUA water-district rehabilitation grants.

**Primary user.** LWUA, DTI Board of Investments (BOI), DENR-EMB.

---

## 10. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *National Water Accounts: Physical and Monetary Supply and Use Panel Datasets (2010–2025)* [national_water_physical_supply_use_2010_2025.parquet; national_water_monetary_supply_use_2010_2025.parquet]. Derived from the Philippine Statistics Authority (PSA) Water Accounts of the Philippines (SEEA-Water). [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Physical Supply/Use (`432 × 15`) and Monetary Supply/Use (`32 × 12`) Water Accounts (`2010–2025`) into `output/National_Water_Accounts/`. |

---