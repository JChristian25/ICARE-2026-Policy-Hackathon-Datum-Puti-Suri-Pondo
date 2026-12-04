# MAJOR CROPS & SEASONALLY ADJUSTED CROP PRODUCTION SUITE (2010–2026)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Major_Crops_and_Seasonally_Adjusted` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) OpenSTAT — Crops Statistics Division (Quarterly/Semestral Crops Production Survey & Seasonal Adjustment Program) |
| **Coverage** | `2010–2026` (`17` calendar years × `7` temporal periods across `18` geolocations, Regional Major Crops); `2016 Q1 – 2026 Q3` (`43` quarters for Palay/Corn) and `2025 Q1 – 2026 Q3` (`7` quarters for Onion/Tomato) (National Seasonally Adjusted) |
| **Unit of Observation** | `crop_base` × `crop_product` × `region` × `fiscal_year` × `period` (`Dataset A`); `commodity` × `fiscal_year` × `quarter_num` (`Dataset B`) |
| **Dimensions** | `114,538 rows × 16 columns` (`regional_major_crops_2010_2026`) and `100 rows × 7 columns` (`national_seasonally_adjusted_crops_2016_2026`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the five PSA OpenSTAT source tables span two distinct analytical structures—(1) a **regional multi-metric panel** (`Volume of Production`, `Area Planted/Harvested`, and `Number of Bearing Trees/Hills/Vines` for the Philippines' top commercial, industrial, fruit, and vegetable crops excluding Palay and Corn) and (2) a **national seasonally adjusted quarterly time series** (`Palay`, `Corn`, `Onion, mature bulb`, and `Tomato`)—they are distributed as **2 normalized longitudinal panels** inside `output/Major_Crops_and_Seasonally_Adjusted/` (each exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/Major_Crops_and_Seasonally_Adjusted/`) | Source Files | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `regional_major_crops_2010_2026` | `Major Crops- Volume of Production...csv`; `...Area Planted-Harvested...csv`; `...Number of Bearing Trees-Hills-Vines...csv` | `114,538 × 16` | `crop_base` × `crop_product` × `region` × `fiscal_year` × `period` (`2010–2026`) | Cross-sector regional non-cereal crop benchmarking (`Sugarcane`, `Coconut`, `Banana`, `Pineapple`, `Mango`, `Coffee`, `Cacao`, `Rubber`, `Abaca`, `Tobacco`, `Cassava`, `Onion`, `Tomato`) including `NIR` (`Negros Island Region`) |
| `national_seasonally_adjusted_crops_2016_2026` | `Seasonally Adjusted Volume of Production of Palay and Corn in Metric Tons, by Quarter, 2016-2026.csv`; `Seasonally Adjusted Volume of Other Crops Production in Metric Tons, by Quarter, 2025-2026.csv` | `100 × 7` | `commodity` × `fiscal_year` × `quarter_num` (`2016 Q1 – 2026 Q3`) | Quarter-over-quarter (`QoQ`) agricultural GDP momentum, weather/El Niño/typhoon shock isolation free of harvest seasonality, and CPI food-supply tracking |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `crop_group`, `crop_base`, `crop_product`, `is_crop_total`, `is_primary_product`, `sa_production_mt`, `qoq_growth_pct`) |
| **Unit suffixes** | `*_mt` = Physical harvest volume in **Metric Tons (`MT`)** (`1 MT = 1,000 kg`); `*_ha` = Standing/planted or harvested crop area in **Hectares (`ha`)**; `*_mt_per_ha` = Area yield in **Metric Tons per Hectare (`MT/ha`)**; `kg_per_*` = Per-tree/hill/vine harvest in **Kilograms (`kg`)**; `*_pct` = Percentage change (`%`) |
| **Hierarchical & product flags** | `is_crop_total` (`1` = Aggregate parent commodity group such as `"Banana"`, `"Mango"`, `"Sugarcane"`, `"Tobacco"`, `"Onion, mature bulb"`, `"Cassava, fresh tubers"`, `"Coffee"` that sums cultivar/end-use sub-lines; `0` = Individual cultivar, end-use form, or standalone crop); `is_primary_product` (`1` = Headline commodity form used for yield calculations; `0` = By-product/sub-stage such as `Coconut Mature`, `Coffee (dried berries w/ pulp)`, `Rubber (dry)`); `is_national_total` (`1` = `PHL`) |
| **`<NA>` / `NaN**` | Unreported, non-applicable (e.g., `bearing_trees_hills_vines` and `kg_per_bearing_tree` for annual/herbaceous crops like `Sugarcane`, `Pineapple`, `Onion`, `Tomato`, `Abaca`, `Tobacco`, or `yield_mt_per_ha` on secondary by-product rows), or unharvested quarter (denoted `..` or `...` in raw PSA exports) |

---

## 3. DATASET A: `regional_major_crops_2010_2026` (`114,538 rows × 16 columns`)

### 3.1 Crop Taxonomy & Product Form Identifiers (5 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `crop_group` | String | Top-level parent crop group linking cultivar/end-use sub-lines (`Banana`, `Coffee`, `Mango`, `Sugarcane`, `Tobacco`, `Onion, mature bulb`, `Cassava, fresh tubers`) to their headline crop | e.g., `"Banana"`, `"Coconut"`, `"Sugarcane"`, `"Coffee"`, `"Mango"`, `"Onion, mature bulb"`, `"Cassava, fresh tubers"` |
| `crop_base` | String | Canonical crop species/cultivar linking `Production`, `Area`, and `Bearing Trees` across product forms (`49` base crops) | e.g., `"Abaca (dried raw fiber)"`, `"Banana"`, `"Banana Cavendish"`, `"Coconut"`, `"Coffee"`, `"Coffee Robusta"`, `"Rubber"`, `"Sugarcane"`, `"Sugarcane for Centrifugal Sugar"` |
| `crop_product` | String | Exact PSA harvested product form (`58` product lines from `Volume of Production`, or `crop_base` where only area/trees exist) | e.g., `"Coconut (w/ husk)"`, `"Coconut Mature"`, `"Coconut Young"`, `"Coffee (green coffee beans)"`, `"Coffee (dried berries w/ pulp)"`, `"Rubber (coagulated cup lump)"`, `"Rubber (dry)"` |
| `is_crop_total` | `Int64` | Binary flag identifying parent commodity rollups that aggregate cultivar or end-use sub-lines (`1` = Parent rollup; `0` = Individual cultivar/end-use or standalone crop) | `0`, `1` |
| `is_primary_product` | `Int64` | Binary flag identifying the primary/canonical product form (`1` = Headline commodity form; `0` = Secondary stage/by-product such as `Coconut Mature`, `Coconut Young`, `Coffee (dried berries)`, `Rubber`) | `0`, `1` |

### 3.2 Geographic & Temporal Identifiers (6 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (`"PHL"` + all `17` agricultural regions including `"NIR"`; `NCR` is excluded from PSA Major Crops tables) | `"PHL"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"NIR"`, `"BARMM"` |
| `geo_name` | String | Clean geographic unit name (`18` units; leading dots and PSA footnote markers `1/`, `2/`, `3/` stripped) | e.g., `"PHILIPPINES"`, `"REGION III (CENTRAL LUZON)"`, `"NEGROS ISLAND REGION (NIR)"`, `"REGION XI (DAVAO REGION)"` |
| `is_national_total` | `Int64` | Binary flag identifying the `"PHILIPPINES"` aggregate row (`1` = National total, `0` = Administrative region) | `0`, `1` |
| `fiscal_year` | `Int64` | Calendar reference year (`2010` through `2026`) | `2010`–`2026` |
| `period_type` | String | Temporal aggregation level of the observation | `"Quarter"`, `"Semester"`, `"Annual"` |
| `period` | String | Exact PSA reporting period within `fiscal_year` (normalized with space separator) | `"Quarter 1"`, `"Quarter 2"`, `"Semester 1"`, `"Quarter 3"`, `"Quarter 4"`, `"Semester 2"`, `"Annual"` |

### 3.3 Production, Area, Bearing Trees & Productivity Metrics (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `production_mt` | `Volume of Production` | `float64` | Metric Tons (`MT`) | **Physical harvest volume** in metric tons (`MT`) for `crop_product` during `period`. |
| `area_planted_harvested_ha` | `Area Planted/Harvested` | `float64` | Hectares (`ha`) | **Standing area planted** (for permanent tree/palm/vine crops) or **area harvested** (for temporary crops) at the `crop_base` level. |
| `bearing_trees_hills_vines` | `Number of Bearing Trees/Hills/Vines` | `float64` | Number of Trees / Hills / Vines | **Total productive (fruit/nut/latex-bearing) trees, hills, or vines** across the `22` perennial crops (`Banana` cultivars, `Cacao`, `Calamansi`, `Coconut`, `Coffee` varieties, `Mango` cultivars, `Rubber`). |
| `yield_mt_per_ha` | Derived (`production_mt / area_planted_harvested_ha`) | `float64` | `MT/ha` | **Primary commodity area yield** in metric tons per hectare, computed strictly where `is_primary_product == 1` and `area_planted_harvested_ha > 0`. |
| `kg_per_bearing_tree` | Derived (`production_mt * 1000 / bearing_trees_hills_vines`) | `float64` | `kg / tree` | **Primary commodity harvest per bearing tree/hill/vine** in kilograms, computed strictly where `is_primary_product == 1` and `bearing_trees_hills_vines > 0`. |

---

## 4. DATASET B: `national_seasonally_adjusted_crops_2016_2026` (`100 rows × 7 columns`)

### 4.1 Commodity, Temporal & Seasonally Adjusted Volume Columns (7 columns)

| Canonical code | Data Type | Units | Description | Valid Values |
| --- | --- | --- | --- | --- |
| `crop_category` | String | — | Thematic crop group corresponding to PSA's two seasonally adjusted release tables | `"Palay & Corn"`, `"High-Value Vegetables"` |
| `commodity` | String | — | Crop commodity adjusted for seasonal harvest patterns (via X-13ARIMA-SEATS by PSA) | `"Palay"`, `"Corn"` (`2016 Q1–2026 Q3`); `"Onion, mature bulb"`, `"Tomato"` (`2025 Q1–2026 Q3`) |
| `fiscal_year` | `Int64` | Year | Calendar reference year | `2016`–`2026` (`Palay`/`Corn`); `2025`–`2026` (`Onion`/`Tomato`) |
| `quarter_num` | `Int64` | Quarter (`1–4`) | Calendar quarter number (`1` = Jan–Mar, `2` = Apr–Jun, `3` = Jul–Sep, `4` = Oct–Dec) | `1`, `2`, `3`, `4` |
| `year_quarter` | String | — | ISO-style `YYYY-QN` chronological sort and time-series join key | `"2016-Q1"` through `"2026-Q3"` |
| `sa_production_mt` | `float64` | Metric Tons (`MT`) | **Seasonally adjusted quarterly volume of production** in metric tons (`MT`) at the national (`PHILIPPINES`) level. | Continuous positive float (`MT`) |
| `qoq_growth_pct` | `float64` | Percent (`%`) | **Quarter-over-quarter (`QoQ`) percentage change** in seasonally adjusted production (`(sa_production_mt_t / sa_production_mt_{t-1} - 1) × 100`, rounded to 2 decimal places; `NaN` for the initial observation of each commodity). | Continuous float (`%`) |

---

## 5. AGRONOMIC IDENTITIES & EMPIRICAL BENCHMARKS

### 5.1 Major Crops Hierarchy & Sub-Product Rules (`Dataset A`)

* **Two-Level Double-Counting Guardrail:**
1. **Parent Crop Rollups (`is_crop_total == 1`):** `Banana`, `Coffee`, `Mango`, `Sugarcane`, `Tobacco`, `Onion, mature bulb`, and `Cassava, fresh tubers` aggregate their respective sub-varieties/end-uses. Filter `is_crop_total == 0` when summing across sub-varieties, or filter `is_crop_total == 1` (plus standalone crops) when summing headline crops.
2. **Multi-Product Forms (`is_primary_product == 0`):** `Coconut` (`Coconut Mature`, `Coconut Young`), `Coffee` varieties (`dried berries`), and `Rubber` (`Rubber (coagulated cup lump)`, `Rubber (dry)`) repeat `area_planted_harvested_ha` and `bearing_trees_hills_vines` across product forms. Always deduplicate by `(crop_base, region, fiscal_year, period)` before summing area or bearing trees.


* **Cross-Sector National Benchmarks (`2025`, Annual):**
* **Sugarcane** leads all non-cereal crops in physical harvest tonnage at **`26.27M MT`** across `451,845 ha` (`58.14 MT/ha`), followed by **Coconut (w/ husk)** at **`14.51M MT`** across `3.74M ha` (`347.87M` bearing trees), **Banana** at **`8.61M MT`** (`18.91 MT/ha`), and **Pineapple** at **`2.87M MT`** (`41.37 MT/ha`).



### 5.2 Seasonally Adjusted Momentum Benchmarks (`Dataset B`, `2026 Q3`)

* Removing normal harvest seasonality reveals underlying supply shocks in `2026 Q3`: seasonally adjusted **Palay** output contracted **`-17.04%` QoQ** (from `5.27M MT` in `2026-Q2` to `4.37M MT` in `2026-Q3`), and seasonally adjusted **Corn** output contracted **`-21.25%` QoQ** (from `2.12M MT` to `1.67M MT`), whereas **Tomato** rebounded **`+22.05%` QoQ** (`54,235 MT`).

---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(crop_base, crop_product, region, fiscal_year, period)`
* **Primary key (`Dataset B`):** `(commodity, fiscal_year, quarter_num)`

```python
import pandas as pd

major = pd.read_parquet("output/Major_Crops_and_Seasonally_Adjusted/regional_major_crops_2010_2026.parquet")
sa = pd.read_parquet("output/Major_Crops_and_Seasonally_Adjusted/national_seasonally_adjusted_crops_2016_2026.parquet")

# 1. Regional Sugarcane Production & Yield in 2025 (including Negros Island Region / NIR)
sugar_2025 = (
    major[
        (major["crop_base"] == "Sugarcane")
        & (major["is_national_total"] == 0)
        & (major["period"] == "Annual")
        & (major["fiscal_year"] == 2025)
        & (major["production_mt"] > 0)
    ]
    .sort_values("production_mt", ascending=False)
    [["region", "geo_name", "production_mt", "area_planted_harvested_ha", "yield_mt_per_ha"]]
)

# 2. Seasonally Adjusted Palay & Corn Quarterly Trajectory (2024-2026)
grains_sa = sa[
    (sa["commodity"].isin(["Palay", "Corn"]))
    & (sa["fiscal_year"] >= 2024)
].pivot(index="year_quarter", columns="commodity", values=["sa_production_mt", "qoq_growth_pct"])

```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Presence of `NIR` (`Negros Island Region`) in `Dataset A**` | Unlike the provincial `Fruit_Crops`, `NonFood_Industrial_Crops`, and `Vegetables_Root_Crops` tables (which omit `NIR` as a regional rollup), `regional_major_crops_2010_2026` explicitly includes `NIR` (`2015–2017` and `2024–2026`) | Account for `NIR` administrative shifts when comparing `Region VI` (Western Visayas) and `Region VII` (Central Visayas) across `2015–2026` (especially for `Sugarcane`) |
| **Zero-bearing-tree `Rubber` has `is_primary_product == 0**` | Raw PSA `Volume of Production` reports `Rubber (coagulated cup lump)` and `Rubber (dry)` without an unsplit `Rubber` production row | Compute yield directly (`production_mt / area_planted_harvested_ha`) for `Rubber (coagulated cup lump)` when analyzing rubber productivity |
| **Partial-year coverage in `2026**` | In `Dataset A`, `2026` covers `Semester 1` (`Quarter 1`, `Quarter 2`); in `Dataset B`, `2026` covers `2026-Q1` through `2026-Q3` (`2026 Quarter 4` was `..` in raw PSA releases) | Filter `fiscal_year <= 2025` for full-year totals, or match exact quarters (`Quarter 1`–`Quarter 3`) when evaluating `2026` |
| **Different start years in `Dataset B**` | `Palay` and `Corn` seasonally adjusted series begin in `2016-Q1` (`43` quarters each), whereas `Onion, mature bulb` and `Tomato` begin in `2025-Q1` (`7` quarters each) | Filter by `commodity` before plotting long-horizon seasonally adjusted trends |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_crop_major_sa.py` (v1) |
| Inspection script | `scripts/inspect_crop_major_sa.py` (v1) |
| Input files | `data/PSA/Crop/Major_Crops_and_Seasonally_Adjusted/raw/*.csv` (5 files) |
| Normalization & enrichment | Resolves `58` production lines and `49` area lines into `crop_group` + `crop_base` + `crop_product` with `is_crop_total` and `is_primary_product` flags; cleans region names (`NIR`, `BARMM`, `Region IX` footnotes); computes `yield_mt_per_ha`, `kg_per_bearing_tree`, and `qoq_growth_pct` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Major_Crops_and_Seasonally_Adjusted\* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 Macro-Agricultural Shock & Inflation Early-Warning Tracker (`Dataset B`)

**Decision problem.** Raw quarterly crop statistics conflate normal monsoon/dry-season harvest cycles with genuine climate or pest shocks (e.g., El Niño droughts or Q3 typhoons), delaying fiscal and trade policy responses.

**Tool output.** Quarterly Seasonally Adjusted Agricultural Supply Monitor tracking `sa_production_mt` and `qoq_growth_pct` for `Palay`, `Corn`, `Onion, mature bulb`, and `Tomato` (`2016–2026`) alongside `national_rice_corn_stocks_1980_2026` to flag structural supply contractions early.

**Primary user.** NEDA National Economic Development Board, Department of Agriculture (DA), Bangko Sentral ng Pilipinas (BSP), Department of Finance (DOF).

### 9.2 Regional Agricultural Diversification & Negros Island (`NIR`) Sugar-to-High-Value Transition (`Dataset A`)

**Decision problem.** Regional economies overly concentrated in single export or protected crops—such as `Sugarcane` in `NIR` and `Western Visayas` or `Coconut` in `Bicol`, `Eastern Visayas`, and `BARMM`—face acute income volatility when global commodity prices or climate conditions shift.

**Tool output.** Regional Crop Portfolio Concentration (HHI) & Yield Competitiveness Dashboard comparing `production_mt`, `area_planted_harvested_ha`, and `yield_mt_per_ha` across all `49` major crops (`2010–2026`) to guide DA-HVCDP crop diversification and irrigation investments.

**Primary user.** DA Regional Field Offices, Sugar Regulatory Administration (SRA), Philippine Coconut Authority (PCA), NEDA Regional Development Councils (RDCs).

---

## 10. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional Major Crops (2010–2026) and National Seasonally Adjusted Quarterly Crop Production (2016–2026) Panel Datasets* [regional_major_crops_2010_2026.parquet; national_seasonally_adjusted_crops_2016_2026.parquet]. Derived from the Philippine Statistics Authority (PSA) OpenSTAT Crops Statistics Database. [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Consolidated PSA Regional Major Crops (`114,538 × 16`, `2010–2026`) and National Seasonally Adjusted Quarterly Crop Production (`100 × 7`, `2016–2026`) into `output/Major_Crops_and_Seasonally_Adjusted/`. |

---