# SUBNATIONAL PALAY & CORN PRODUCTION, AREA HARVESTED, AND YIELD PANEL (1987–2026)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Palay_Corn_Production_Area` (1 consolidated multi-frequency relational dataset) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) OpenSTAT — Crops Statistics Division (Palay Production Survey [PPS] and Corn Production Survey [CPS]) |
| **Coverage** | `1987–2026` (`40` calendar years × `7` temporal reporting periods: `Quarter 1`–`Quarter 4`, `Semester 1`–`Semester 2`, `Annual`) |
| **Unit of Observation** | `ecosystem_croptype` × `geo_name` (`National`, `Region`, `Province`) × `fiscal_year` × `period` |
| **Dimensions** | `183,120 rows × 15 columns` (`6` ecosystem/croptypes × `109` geolocations × `40` years × `7` periods) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

The two PSA OpenSTAT source tables (`Volume of Production in Metric Tons` and `Area Harvested in Hectares`) share identical composite keys (`Ecosystem/Croptype × Geolocation × Year × Period`). They have been harmonized, merged side-by-side, and enriched with computed crop yield (`yield_mt_per_ha`) into **1 consolidated dataset** inside `output/Palay_Corn_Production_Area/` (exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/Palay_Corn_Production_Area/`) | Source Files | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `subnational_palay_corn_1987_2026` | `Palay and Corn- Volume of Production in Metric Tons by Ecosystem-Croptype, Quarter, Semester, Region and Province, 1987-2026.csv`; `Palay and Corn- Area Harvested in Hectares by Ecosystem-Croptype, Quarter, Semester, Region and Province, 1987-2026.csv` | `183,120 × 15` | `ecosystem_croptype` × `geo_name` × `fiscal_year` × `period` (`1987–2026`) | Provincial/regional rice & corn output, irrigation coverage (`Irrigated` vs. `Rainfed`), seasonal cropping intensity, and yield (`MT/ha`) modeling |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly (`~1.2 MB` compressed vs. `~18 MB` CSV).

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `production_mt`, `area_harvested_ha`, `yield_mt_per_ha`) |
| **Unit suffixes** | `*_mt` = Physical harvest volume in **Metric Tons (`MT`)** (`1 MT = 1,000 kg`); `*_ha` = Harvested physical crop area in **Hectares (`ha`)** (`1 ha = 10,000 m²`); `*_mt_per_ha` = Productivity yield in **Metric Tons per Hectare (`MT/ha`)** |
| **Hierarchical flags** | `is_crop_total` (`1` = All Palay / All Corn subtotal; `0` = Ecosystem/variety breakdown); `is_national_total` (`1` = `PHL` summary row); `is_regional_total` (`1` = Administrative region summary row) |
| **`<NA>` / `NaN**` | Unreported, pre-creation province-year (e.g., `Apayao` prior to its `1995` creation from Kalinga-Apayao), or future/unreleased quarter (denoted `..` or `...` in raw PSA exports). **Never** impute `<NA>` as `0.0` (`0.00` already denotes verified zero harvest) |

---

## 3. VARIABLE INVENTORY (`15 columns`)

### 3.1 Commodity & Ecosystem/Croptype Identifiers (4 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `commodity` | String | Major cereal commodity group | `"Palay"`, `"Corn"` |
| `ecosystem_croptype` | String | Exact PSA ecosystem (for Palay) or grain variety (for Corn) classification | `"Irrigated Palay"`, `"Rainfed Palay"`, `"Palay"`, `"White Corn"`, `"Yellow Corn"`, `"Corn"` |
| `croptype_detail` | String | Disaggregated water-regime or corn-type descriptor | `"Irrigated"`, `"Rainfed"`, `"All Ecosystems"`, `"White"`, `"Yellow"`, `"All Croptypes"` |
| `is_crop_total` | `Int64` | Binary flag identifying commodity totals (`1` = `"Palay"` or `"Corn"` total; `0` = `"Irrigated Palay"`, `"Rainfed Palay"`, `"White Corn"`, `"Yellow Corn"`) | `0`, `1` |

### 3.2 Geographic Hierarchy Identifiers (5 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (join-ready with PSA Poverty, Environment, Health, Education, and BLGF panels) | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"BARMM"` |
| `geo_name` | String | Clean geographic unit name (`1` National + `17` Regions + `91` Provinces/HUCs = `109` units; leading dots and footnote codes like `d/` stripped) | e.g., `"PHILIPPINES"`, `"REGION III (CENTRAL LUZON)"`, `"Nueva Ecija"`, `"Isabela"` |
| `geo_level` | String | Administrative hierarchy tier | `"National"`, `"Region"`, `"Province"` |
| `is_national_total` | `Int64` | Binary flag identifying the `"PHILIPPINES"` summary row (`1` = National total, `0` = Subnational) | `0`, `1` |
| `is_regional_total` | `Int64` | Binary flag identifying regional summary rows (`1` = Region total, `0` = National or Province) | `0`, `1` |

### 3.3 Temporal & Frequency Identifiers (3 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar harvest year (`1987` through `2026`) | `1987`–`2026` |
| `period_type` | String | Temporal aggregation level of the observation | `"Quarter"`, `"Semester"`, `"Annual"` |
| `period` | String | Exact PSA reporting period within `fiscal_year` | `"Quarter 1"`, `"Quarter 2"`, `"Semester 1"`, `"Quarter 3"`, `"Quarter 4"`, `"Semester 2"`, `"Annual"` |

### 3.4 Agricultural Production, Area & Yield Metrics (3 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `production_mt` | `Volume of Production in Metric Tons` | `float64` | Metric Tons (`MT`) | **Volume of production** harvested during the reference period (measured in **unmilled palay / rough rice** for Palay, and **shelled corn grain** for Corn). Includes farmer's share, harvester's share, seeds reserved, home consumption, and sold output; excludes unharvested crop. |
| `area_harvested_ha` | `Area Harvested in Hectares` | `float64` | Hectares (`ha`) | **Total physical crop area actually harvested** during the reference period (counting multi-cropped parcels once per harvest season). Excludes planted areas totally damaged before harvest. |
| `yield_mt_per_ha` | Derived (`production_mt / area_harvested_ha`) | `float64` | `MT/ha` | **Average crop yield** in metric tons per hectare (`production_mt / area_harvested_ha`, rounded to 4 decimal places; `NaN` when `area_harvested_ha <= 0` or missing). |

> **Double-Counting Prevention Rule:** Because this table stacks `is_crop_total`, `geo_level`, and `period_type` rollups inside a single tidy structure, **every query MUST filter on 3 dimensions simultaneously**:
> 1. **Crop filter:** `is_crop_total == 1` (for all Palay/Corn) **OR** `is_crop_total == 0` (to sum `Irrigated + Rainfed` or `White + Yellow`).
> 2. **Geography filter:** `geo_level == "Province"` (for provincial totals), `geo_level == "Region"`, or `is_national_total == 1`.
> 3. **Time filter:** `period == "Annual"` (for full-year totals), `period_type == "Semester"`, or `period_type == "Quarter"`.
> 
> 

---

## 4. AGRONOMIC IDENTITIES & EMPIRICAL BENCHMARKS

### 4.1 Accounting & Aggregation Identities

* **Commodity Decomposition Identity:**

$$\text{Palay} \equiv \text{Irrigated Palay} + \text{Rainfed Palay}$$


$$\text{Corn} \equiv \text{White Corn} + \text{Yellow Corn}$$


* **Temporal Aggregation Identity:**

$$\text{Semester 1} \equiv \text{Quarter 1} + \text{Quarter 2}$$


$$\text{Semester 2} \equiv \text{Quarter 3} + \text{Quarter 4}$$


$$\text{Annual} \equiv \text{Semester 1} + \text{Semester 2} \equiv \sum_{q=1}^{4} \text{Quarter } q$$


* **Milled Rice Conversion Factor (PSA Standard):**
To convert unmilled `Palay` (`production_mt`) into **milled rice equivalent** for food-balance and per-capita consumption analysis, apply PSA's official milling recovery rate of **`65.4%`** (`0.654`):

$$\text{Milled Rice (MT)} = \text{Palay Production (MT)} \times 0.654$$



### 4.2 Historical National Trajectory (`1990–2025`, Annual)

* **Palay:** National production more than doubled (`+111.1%`) from **`9.32 million MT`** (`2.81 MT/ha`) in `1990` to **`19.67 million MT`** (`4.14 MT/ha`) in `2025`, driven primarily by yield intensification (`+47.5%` gain in `MT/ha`) and irrigation expansion rather than land area growth (`3.32M ha` $\rightarrow$ `4.75M ha`).
* **Corn:** National production rose `+71.4%` from **`4.85 million MT`** in `1990` to **`8.32 million MT`** in `2025` even as total harvested area contracted by `-36.1%` (`3.82M ha` $\rightarrow$ `2.44M ha`), reflecting a `2.68×` surge in yield (`1.27 MT/ha` $\rightarrow$ `3.41 MT/ha`) led by hybrid **Yellow Corn** for livestock/poultry feed.

---

## 5. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key:** `(ecosystem_croptype, region, geo_name, geo_level, fiscal_year, period)`

```python
import pandas as pd

crops = pd.read_parquet("output/Palay_Corn_Production_Area/subnational_palay_corn_1987_2026.parquet")

# 1. Top 10 Palay-Producing Provinces in 2025 (Annual)
palay_prov_2025 = (
    crops[
        (crops["ecosystem_croptype"] == "Palay")
        & (crops["geo_level"] == "Province")
        & (crops["period"] == "Annual")
        & (crops["fiscal_year"] == 2025)
    ]
    .sort_values("production_mt", ascending=False)
    [["region", "geo_name", "production_mt", "area_harvested_ha", "yield_mt_per_ha"]]
)

# 2. Regional Irrigation Share of Palay Area Harvested (2025 Annual)
reg_irr = (
    crops[
        (crops["commodity"] == "Palay")
        & (crops["geo_level"] == "Region")
        & (crops["period"] == "Annual")
        & (crops["fiscal_year"] == 2025)
    ]
    .pivot(index=["region", "geo_name"], columns="croptype_detail", values="area_harvested_ha")
    .reset_index()
)
reg_irr["irrigated_area_share_pct"] = (
    reg_irr["Irrigated"] / reg_irr["All Ecosystems"] * 100
).round(2)

```

---

## 6. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Multi-level rollups in one table** | `is_crop_total`, `geo_level`, and `period_type` contain both totals and sub-components | Always filter to one level on all 3 axes (`ecosystem_croptype`, `geo_level`, `period`) |
| **Administrative boundary changes (`1987–2026`)** | Newly created provinces (e.g., `Apayao` [1995], `Dinagat Islands` [2006], `Maguindanao del Norte` & `Maguindanao del Sur` [2022]) show `0.00` or `NaN` prior to creation, while parent provinces reflect historical boundaries | Use `geo_level == "Region"` for strictly invariant `1987–2026` spatial panels, or harmonize split provinces when joining cross-sections |
| **Partial-year coverage in `2026**` | As of the `October 2026` PSA release, `2026` contains `Quarter 1` and `Quarter 2` (`Semester 1`) observations while `Quarter 3`, `Quarter 4`, and `Annual` are `NaN` (`..`) | Filter `fiscal_year <= 2025` for full-year annual series, or compare `period == "Semester 1"` when including `2026` |
| **HUC rows inside provincial hierarchy** | PSA includes highly urbanized cities (`Zamboanga City`, `Davao City`, `Butuan City`) at the `....` (`Province`) indentation tier | Keep intact when summing to regional totals (`Sum(Province) == Region`) |

---

## 7. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_crop_palay_corn.py` (v1) |
| Inspection script | `scripts/inspect_crop_palay_corn.py` (v1) |
| Input files | `data/PSA/Crop/Palay_Corn_Production_Area/raw/*.csv` (2 files) |
| Spatial & temporal parsing | Extracts `geo_level` (`National`/`Region`/`Province`) from leading dots (`0`, `2`, `4`), strips PSA footnote suffixes (`d/`), and splits `YYYY Period` headers into `fiscal_year`, `period_type`, and `period` |
| Derived metrics | Computes `yield_mt_per_ha = production_mt / area_harvested_ha` (for `area_harvested_ha > 0`) |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Palay_Corn_Production_Area\* -Algorithm MD5` |

---

## 8. POLICY DECISION SUPPORT APPLICATIONS

### 8.1 Rice Tariffication Law (RA 11203) & RCEF Yield Convergence Evaluator

**Decision problem.** Did provincial palay yields (`yield_mt_per_ha`) in Rice Competitiveness Enhancement Fund (RCEF) target provinces converge toward the `5.0+ MT/ha` irrigated benchmark after `2019`?

**Tool output.** Difference-in-Differences Provincial Yield & Irrigation Tracker comparing `Irrigated Palay` vs. `Rainfed Palay` productivity (`1987–2026`) alongside `regional_palay_corn_fertilizer_2003_2025` input intensity.

**Primary user.** Department of Agriculture (DA), Philippine Rice Research Institute (PhilRice), NEDA Agriculture, Natural Resources and Environment Staff (ANRES).

### 8.2 El Niño / La Niña Climate Shock & Seasonal Harvest Risk Monitor

**Decision problem.** Because `Rainfed Palay` and `Quarter 1 / Quarter 2` dry-season crops depend heavily on reservoir storage and rainfall, El Niño droughts cause sharp, localized quarterly production drops before annual statistics are published.

**Tool output.** Subnational Quarterly Harvest Anomaly Detector flagging provinces where `Quarter 1` or `Semester 1` `production_mt` and `area_harvested_ha` fall `> 15%` below their 5-year rolling average—triggering early NFA buffer stock positioning (`national_rice_corn_stocks_1980_2026`) and LGU `LDRRMF` agricultural relief.

**Primary user.** DA Disaster Risk Reduction and Management Operations Center, National Food Authority (NFA), PAGASA.

### 8.3 Yellow Corn Feed Value-Chain & Livestock Inflation Stabilizer

**Decision problem.** `Yellow Corn` accounts for roughly 60% of commercial livestock and poultry feed costs; regional shortfalls in Cagayan Valley (`Region II`), Northern Mindanao (`Region X`), and SOCCSKSARGEN (`Region XII`) directly drive meat and egg inflation.

**Tool output.** Regional Feed-Corn Surplus/Deficit Map pairing provincial `Yellow Corn` `production_mt` and `yield_mt_per_ha` with regional livestock/poultry inventories.

**Primary user.** DA National Corn Program, Tariff Commission, DTI.

---

## 9. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Subnational Palay and Corn Volume of Production, Area Harvested, and Yield Panel Dataset (1987–2026)* [subnational_palay_corn_1987_2026.parquet]. Derived from the Philippine Statistics Authority (PSA) OpenSTAT Crops Statistics Database. [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 10. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Merged PSA Palay & Corn Production and Area Harvested (`183,120 × 15`, `1987–2026`) with computed `yield_mt_per_ha` into `output/Palay_Corn_Production_Area/`. |

---