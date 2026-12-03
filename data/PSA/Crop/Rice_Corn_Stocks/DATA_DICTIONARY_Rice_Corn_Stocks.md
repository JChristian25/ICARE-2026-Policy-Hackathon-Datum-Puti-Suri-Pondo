# RICE & CORN MONTHLY TOTAL STOCKS INVENTORY SUITE (1980–2026)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Rice_Corn_Stocks` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) OpenSTAT — Palay and Corn Stocks Survey (PCSS), Commercial Stocks Survey (CSS), and National Food Authority (NFA) Administrative Reports |
| **Coverage** | `January 1980 – October 2026` (`562` active monthly periods across `47` years, National); `January 2026 – October 2026` (`10` active monthly periods across `19` geolocations, Regional) |
| **Unit of Observation** | `commodity` × `fiscal_year` × `month_num` (`Dataset A`); `commodity` × `region` × `geo_name` × `fiscal_year` × `month_num` (`Dataset B`) |
| **Dimensions** | `1,124 rows × 12 columns` (`national_rice_corn_stocks_1980_2026`) and `380 rows × 15 columns` (`regional_rice_corn_stocks_2026`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the two PSA OpenSTAT stock inventory tables operate at distinct temporal horizons (`47-year` national historical time series vs. `2026` subnational regional breakdown), they are distributed as **2 normalized longitudinal panels** inside `output/Rice_Corn_Stocks/` (each exported in `.parquet`, `.csv`, and `.xlsx`). Within each dataset, the 4 holding sectors (`Total`, `Household`, `Commercial`, `NFA`) are pivoted side-by-side in **Metric Tons (`MT`)** alongside computed percentage shares:

| Dataset Stem (`output/Rice_Corn_Stocks/`) | Source File | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `national_rice_corn_stocks_1980_2026` | `Rice and Corn- Monthly Total Stocks Inventory by Sector.csv` | `1,124 × 12` | `commodity` × `fiscal_year` × `month_num` (`1980–2026`) | Long-run seasonal buffer stock cycles, Rice Tariffication Law (`2019`) structural shifts in NFA vs. Commercial stocks, and days-to-consume sufficiency modeling |
| `regional_rice_corn_stocks_2026` | `Rice and Corn- Monthly Total Stocks Inventory by Sector and by Region.csv` | `380 × 15` | `commodity` × `region` × `geo_name` × `fiscal_year` × `month_num` (`2026`) | Spatial distribution of grain inventories across `NCR` and `17` agricultural regions (`Household` vs. `Commercial` warehouses vs. `NFA` depositories) |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `total_stock_mt`, `household_stock_mt`, `commercial_stock_mt`, `nfa_stock_mt`, `nfa_share_pct`) |
| **Unit suffixes** | `*_mt` = Physical grain inventory measured in **Metric Tons (`MT`)** (**milled rice equivalent** for `Rice`, and **shelled corn grain equivalent** for `Corn` as of the first day of each reference month); `*_share_pct` = Sector's percentage share (`%`) of `total_stock_mt` |
| **Reference point** | PSA stock surveys measure physical inventory **as of the 1st day of the reference month** (e.g., `2026 October` represents stock levels on `October 1, 2026`) |
| **`<NA>` / `NaN**` | Unreported or zero-inventory cell (such as `Corn: NFA Stock` in months/regions where NFA held zero corn buffer stock, denoted `..` or `...` in raw PSA exports). **Never** drop rows with `<NA>` in `nfa_stock_mt` without checking `total_stock_mt` |

---

## 3. DATASET A: `national_rice_corn_stocks_1980_2026` (`1,124 rows × 12 columns`)

### 3.1 Commodity & Temporal Identifiers (5 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `commodity` | String | Staple grain commodity | `"Rice"`, `"Corn"` |
| `fiscal_year` | `Int64` | Calendar inventory year (`1980` through `2026`) | `1980`–`2026` |
| `month_num` | `Int64` | Calendar month number (`1` = January … `12` = December) | `1`–`12` |
| `month` | String | Full English month name | `"January"`–`"December"` |
| `year_month` | String | ISO-formatted `YYYY-MM` chronological sort and time-series join key | `"1980-01"` through `"2026-10"` |

### 3.2 Sectoral Inventory Volumes & Shares (7 columns)

| Canonical code | Raw Source Sector | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `total_stock_mt` | `Rice: Total Stock` / `Corn: Total Stock` | `float64` | Metric Tons (`MT`) | **Total national grain inventory** across all three holding sectors (`= household_stock_mt + commercial_stock_mt + nfa_stock_mt`) as of the 1st day of the month. |
| `household_stock_mt` | `Rice: Household Stock` / `Corn: Household Stock` | `float64` | Metric Tons (`MT`) | **On-farm and non-farm household inventory** held for home consumption, seed, or future sale (estimated via PSA Monthly Palay and Corn Situation Reporting System / PCSS). |
| `commercial_stock_mt` | `Rice: Commercial Stock` / `Corn: Commercial Stock` | `float64` | Metric Tons (`MT`) | **Private commercial warehouse inventory** held by registered wholesalers, retailers, millers, and feed manufacturers. |
| `nfa_stock_mt` | `Rice: NFA Stock` / `Corn: NFA Stock` | `float64` | Metric Tons (`MT`) | **Public buffer stock inventory** held in National Food Authority (`NFA`) warehouses and depositories. |
| `household_share_pct` | Derived | `float64` | Percent (`%`) | Household share of total stocks (`household_stock_mt / total_stock_mt × 100`). |
| `commercial_share_pct` | Derived | `float64` | Percent (`%`) | Commercial sector share of total stocks (`commercial_stock_mt / total_stock_mt × 100`). |
| `nfa_share_pct` | Derived | `float64` | Percent (`%`) | NFA public buffer share of total stocks (`nfa_stock_mt / total_stock_mt × 100`). |

---

## 4. DATASET B: `regional_rice_corn_stocks_2026` (`380 rows × 15 columns`)

### 4.1 Commodity, Geographic & Temporal Identifiers (8 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `commodity` | String | Staple grain commodity | `"Rice"`, `"Corn"` |
| `region` | String | Standardized administrative region code (`"PHL"` + all `18` regions including `"NCR"` and `"NIR"`) | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"NIR"`, `"BARMM"` |
| `geo_name` | String | Clean official geolocation name (leading `..` stripped; raw PSA spelling `"ZAMBOANGAN"` standardized to `"REGION IX (ZAMBOANGA PENINSULA)"`) | e.g., `"PHILIPPINES"`, `"NATIONAL CAPITAL REGION (NCR)"`, `"REGION III (CENTRAL LUZON)"` |
| `is_national_total` | `Int64` | Binary flag identifying the `"PHILIPPINES"` aggregate row (`1` = National total, `0` = Administrative region) | `0`, `1` |
| `fiscal_year` | `Int64` | Calendar inventory year | `2026` |
| `month_num` | `Int64` | Calendar month number (`1` = January … `10` = October) | `1`–`10` |
| `month` | String | Full English month name | `"January"`–`"October"` |
| `year_month` | String | ISO-formatted `YYYY-MM` chronological key | `"2026-01"` through `"2026-10"` |

### 4.2 Regional Sectoral Inventory Volumes & Shares (7 columns)

Contains the exact same 7 inventory and share columns as `Dataset A` (`total_stock_mt`, `household_stock_mt`, `commercial_stock_mt`, `nfa_stock_mt`, `household_share_pct`, `commercial_share_pct`, `nfa_share_pct`) measured in **Metric Tons (`MT`)** at the regional level.

---

## 5. INVENTORY IDENTITIES & EMPIRICAL BENCHMARKS

### 5.1 Sectoral & Spatial Accounting Identities

* **Sectoral Stock Decomposition Identity:**

$$\text{total\_stock\_mt} \equiv \text{household\_stock\_mt} + \text{commercial\_stock\_mt} + \text{nfa\_stock\_mt}$$



*(Note: When `nfa_stock_mt` or `commercial_stock_mt` is `<NA>` in sparsely stocked corn regions, treat `<NA>` as `0` only when summing across sectors to match `total_stock_mt`.)*
* **Spatial Summation Identity (`Dataset B`):**

$$\text{total\_stock\_mt}_{\text{PHL}} \equiv \sum_{r \in \text{18 Regions}} \text{total\_stock\_mt}_r$$


* **National Rice Sufficiency Conversion (PSA Standard):**
Using PSA's official national daily rice consumption benchmark of **`37,000 MT/day`** (`~13.5 million MT/year`), national rice inventory in days-to-last (`days_of_supply`) is:

$$\text{Days of National Rice Supply} = \frac{\text{total\_stock\_mt}_{\text{Rice}}}{37,000}$$



### 5.2 Structural & Seasonal Patterns (`1980–2026`)

* **Lean Season Trough vs. Main Harvest Peak:** National rice stocks reliably trough in **August–September** (the pre-harvest lean season) and peak in **November–January** following the wet-season main harvest.
* **Post-2019 Rice Tariffication Law (`RA 11203`) Regime Shift:** Prior to `2019`, NFA buffer stocks frequently accounted for `30%–39%` of January national rice inventory (`38.53%` in `1980`, `37.32%` in `2010`). Following `RA 11203` (which restricted NFA to emergency buffer stocking from local palay procurement), commercial warehouses assumed the dominant share (`858,877 MT` Commercial vs. `438,753 MT` NFA in `January 2026`).
* **Regional Storage Specialization (`October 2026`):** Surplus grain-producing regions hold predominantly **Commercial** warehouse stocks (`Central Luzon`: `222,849 MT` Commercial vs. `81,010 MT` Household), whereas net-consuming **Metro Manila (`NCR`)** holds `81.3%` of its `143,575 MT` rice inventory inside **Households** (`116,762 MT`).

---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(commodity, fiscal_year, month_num)`
* **Primary key (`Dataset B`):** `(commodity, region, fiscal_year, month_num)`

```python
import pandas as pd

nat_stocks = pd.read_parquet("output/Rice_Corn_Stocks/national_rice_corn_stocks_1980_2026.parquet")
reg_stocks = pd.read_parquet("output/Rice_Corn_Stocks/regional_rice_corn_stocks_2026.parquet")

# 1. Compute National Days-of-Supply for Rice (assuming 37,000 MT daily consumption)
rice_nat = nat_stocks[nat_stocks["commodity"] == "Rice"].copy()
rice_nat["est_days_supply"] = (rice_nat["total_stock_mt"] / 37000).round(1)

# 2. Compare Regional Rice Inventory Composition in October 2026 (Exclude PHL total)
oct_2026 = reg_stocks[
    (reg_stocks["commodity"] == "Rice")
    & (reg_stocks["is_national_total"] == 0)
    & (reg_stocks["month_num"] == 10)
].sort_values("total_stock_mt", ascending=False)

```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Partial-year coverage in `2026**` | As of the `November 5, 2026` PSA release, `2026` covers `January` through `October` (`10` months); `November` and `December` rows are omitted from the melted panels because all values were `..` | Filter `fiscal_year <= 2025` for complete 12-month annual averages, or compare `month_num <= 10` for year-over-year `2026` comparisons |
| **Missing (`<NA>`) values in minor corn sectors** | `Corn: NFA Stock` is `<NA>` (`..` / `...`) in most years and regions because NFA rarely maintains corn buffer stocks | Use `.fillna(0)` on `nfa_stock_mt` when computing sector sums, while keeping `<NA>` intact to distinguish unstocked periods |
| **Spelling & pluralization differences across raw files** | `Dataset A` uses `"Rice: Total Stock"` (singular) while `Dataset B` uses `"Rice: Total Stocks"` (plural) and `"..REGION IX (ZAMBOANGAN PENINSULA)"` | Both normalized automatically in the consolidated outputs (`total_stock_mt` and `"REGION IX (ZAMBOANGA PENINSULA)"`) |
| **Includes `NIR` (`Negros Island Region`) in `2026**` | `Dataset B` contains `18` regions (`NCR`, `CAR`, `Regions I–XIII`, `MIMAROPA`, `NIR`, `BARMM`) plus `PHL` (`19` total) | Filter `is_national_total == 0` before summing across regions to avoid double-counting `PHL` |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_crop_stocks.py` (v1) |
| Inspection script | `scripts/inspect_crop_stocks.py` (v1) |
| Input files | `data/PSA/Crop/Rice_Corn_Stocks/raw/*.csv` (2 files) |
| Normalization & enrichment | Standardizes singular/plural sector names, fixes `"ZAMBOANGAN"` typo, maps regions (`PHL` + `18` regions), pivots sector volumes side-by-side (`MT`), and computes `household_share_pct`, `commercial_share_pct`, and `nfa_share_pct` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Rice_Corn_Stocks\* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 NFA Buffer Stock Sufficiency & Lean-Season Price Spike Early-Warning System

**Decision problem.** Under the Rice Tariffication Law (`RA 11203`), NFA is mandated to maintain an optimal emergency rice buffer stock (typically equivalent to `9–15 days` of national consumption, or `330,000–555,000 MT`) sourced from local farmers. When NFA stocks dip below threshold entering the **July–September lean season**, retail rice inflation accelerates.

**Tool output.** Monthly Rice Buffer Stock & Lean-Season Alert Dashboard tracking `nfa_stock_mt`, `commercial_stock_mt`, and `est_days_supply` (`1980–2026`) alongside `subnational_palay_corn_1987_2026` quarterly harvests.

**Primary user.** National Food Authority (NFA) Council, Department of Agriculture (DA), Department of Finance (DOF), BSP Monetary Policy staff.

### 9.2 Regional Food Security & Disaster Pre-Positioning Logistics Planner

**Decision problem.** Typhoon-prone regions (`Region V` Bicol, `Region VIII` Eastern Visayas, `Region II` Cagayan Valley) require pre-positioned NFA and commercial rice stocks ahead of the Q3–Q4 typhoon season.

**Tool output.** Regional Stock-to-Population Sufficiency Map (`regional_rice_corn_stocks_2026`) comparing per-capita regional `nfa_stock_mt` and `total_stock_mt` against regional population and typhoon exposure to optimize inter-regional NFA stock transfers.

**Primary user.** NFA Regional Offices, DSWD Disaster Response Management Bureau (DRMB), Office of Civil Defense (OCD).

---

## 10. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *National (1980–2026) and Regional (2026) Monthly Rice and Corn Stocks Inventory Panel Datasets* [national_rice_corn_stocks_1980_2026.parquet; regional_rice_corn_stocks_2026.parquet]. Derived from the Philippine Statistics Authority (PSA) OpenSTAT Crops Statistics Database. [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Consolidated PSA Monthly Rice & Corn Stocks Inventory (`1,124 × 12` National `1980–2026`; `380 × 15` Regional `2026`) with sector shares into `output/Rice_Corn_Stocks/`. |

---