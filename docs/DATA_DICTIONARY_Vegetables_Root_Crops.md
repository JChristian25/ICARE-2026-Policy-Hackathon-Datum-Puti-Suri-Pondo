# SUBNATIONAL VEGETABLES & ROOT CROPS PRODUCTION, AREA, AND YIELD PANEL (2010–2026)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Vegetables_Root_Crops` (1 consolidated multi-metric relational dataset) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) OpenSTAT — Crops Statistics Division (Quarterly/Semestral Crops Production Survey) |
| **Coverage** | `2010–2026` (`17` calendar years × `7` temporal reporting periods: `Quarter 1`–`Quarter 4`, `Semester 1`–`Semester 2`, `Annual`) |
| **Unit of Observation** | `crop` × `geo_name` (`National`, `Region`, `Province`) × `fiscal_year` × `period` |
| **Dimensions** | `1,652,081 rows × 16 columns` (non-empty observations across `142` vegetable/root crop lines and `110` geolocations) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

The two PSA OpenSTAT source tables (`Volume of Production` across `142` items and `Area Planted/Harvested` across `120` items) encode a 3-tier taxonomic indentation hierarchy (`0` dots = primary crop/parent group, `2` dots = sub-variety, `4` dots = cultivar) alongside a 4-tier geographic hierarchy (`National`, `Region`, `Province`, and `6`-dot BARMM successor sub-provinces). They have been parsed, merged side-by-side, enriched with `yield_mt_per_ha`, pruned of all-null cells, and exported inside `output/Vegetables_Root_Crops/` in `.parquet` and `.csv` (omitting `.xlsx` because `1,652,081` rows exceeds Excel's `1,048,576`-row worksheet ceiling):

| Dataset Stem (`output/Vegetables_Root_Crops/`) | Source Files | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `subnational_vegetables_root_crops_2010_2026` | `Vegetables and Root Crops- Volume of Production...csv`; `...Area Planted-Harvested...csv` | `1,652,081 × 16` | `crop` × `geo_name` × `fiscal_year` × `period` (`2010–2026`) | Provincial/regional food inflation drivers (`Onion`, `Garlic`, `Tomato`, `Cabbage`, `Potato`, `Eggplant`), staple root-crop food security (`Cassava`, `Camote`), and quarterly seasonality modeling |

Both file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly (`~11.8 MB` compressed vs. `~156 MB` CSV).

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV outputs (e.g., `crop_group`, `crop_hierarchy_level`, `is_crop_total`, `is_subprovince_split`, `yield_mt_per_ha`) |
| **Unit suffixes** | `*_mt` = Physical harvest volume in **Metric Tons (`MT`)** (`1 MT = 1,000 kg`); `*_ha` = Area planted or harvested in **Hectares (`ha`)**; `*_mt_per_ha` = Crop yield in **Metric Tons per Hectare (`MT/ha`)** |
| **Hierarchical flags** | `crop_hierarchy_level` (`0` = Top-level crop/parent group, `1` = `..` sub-variety, `2` = `....` cultivar); `is_crop_total` (`1` = Aggregate parent row followed by indented child varieties in the raw table; `0` = Leaf crop or standalone crop); `is_national_total` (`1` = `PHL`); `is_regional_total` (`1` = Administrative region rollup); `is_subprovince_split` (`1` = `6`-dot BARMM successor sub-province under `Maguindanao`) |
| **`<NA>` / `NaN**` | Unreported, non-applicable (`area_planted_harvested_ha` and `yield_mt_per_ha` for the `22` harvested leaves/shoots/tops/flowers such as `Ampalaya leaves`, `Camote tops`, `Malunggay leaves`, `Bamboo shoots`, `Mushroom`), or unharvested quarter (denoted `..` or `...` in raw PSA exports) |

---

## 3. VARIABLE INVENTORY (`16 columns`)

### 3.1 Crop Taxonomy & Indentation Hierarchy Identifiers (4 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `crop_group` | String | Top-level parent vegetable or root crop linking indented sub-varieties (`..`, `....`) to their headline crop (`128` distinct top-level groups) | e.g., `"Cassava, fresh tubers"`, `"Camote [Sweet potato]"`, `"Onion, mature bulb"`, `"Cowpea"`, `"Kidney beans"`, `"Pepper"`, `"Tomato"`, `"Eggplant"` |
| `crop` | String | Exact standardized vegetable, root crop, or leafy/shoot product name (`142` distinct lines; leading dots stripped) | e.g., `"Onion, mature bulb"`, `"Onion, Bermuda"`, `"Onion, red creole (Bermuda red)"`, `"Cassava for food, fresh tubers"`, `"Ampalaya leaves"` |
| `crop_hierarchy_level` | `Int64` | Indentation depth in the raw PSA crop taxonomy (`0` = Top-level crop; `1` = `..` sub-variety; `2` = `....` cultivar) | `0`, `1`, `2` |
| `is_crop_total` | `Int64` | Binary flag identifying rows directly followed by deeper indented sub-varieties in the raw PSA table (`1` = Parent rollup; `0` = Leaf/standalone item) | `0`, `1` |

> **Important Note on `is_crop_total` vs. `crop_hierarchy_level == 0`:**
> Notice in the verification output that `"Onion, mature bulb"` has `crop_hierarchy_level == 0` and `is_crop_total == 0` because in PSA's alphabetical sort, `"....Onion, red creole (Bermuda red)"` and `"..Onion, Bermuda"` appear at the top of the file before `"Onion, mature bulb"`. Therefore, **always filter `crop_hierarchy_level == 0**` when querying top-level whole-crop totals across all vegetables and root crops without double-counting indented sub-varieties (`crop_hierarchy_level > 0`)!

### 3.2 Geographic Hierarchy Identifiers (6 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (join-ready with PSA Palay/Corn, Non-Food/Industrial, Fruit, Poverty, Environment, Health, and BLGF panels) | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"BARMM"` |
| `geo_name` | String | Clean geographic unit name (`1` National + `17` Regions + `92` Provinces/sub-provinces = `110` units; leading dots stripped) | e.g., `"PHILIPPINES"`, `"REGION I (ILOCOS REGION)"`, `"Nueva Ecija"`, `"Benguet"`, `"Maguindanao del Norte"` |
| `geo_level` | String | Administrative hierarchy tier | `"National"`, `"Region"`, `"Province"` |
| `is_national_total` | `Int64` | Binary flag identifying the `"PHILIPPINES"` summary row (`1` = National total, `0` = Subnational) | `0`, `1` |
| `is_regional_total` | `Int64` | Binary flag identifying regional summary rows (`1` = Region total, `0` = National or Province) | `0`, `1` |
| `is_subprovince_split` | `Int64` | Binary flag identifying `6`-dot sub-province rows (`"Maguindanao del Norte"` and `"Maguindanao del Sur"`, `1` = Sub-province split, `0` = Standard province/region/national) | `0`, `1` |

### 3.3 Temporal & Frequency Identifiers (3 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar reference year (`2010` through `2026`) | `2010`–`2026` |
| `period_type` | String | Temporal aggregation level of the observation | `"Quarter"`, `"Semester"`, `"Annual"` |
| `period` | String | Exact PSA reporting period within `fiscal_year` (normalized with space separator) | `"Quarter 1"`, `"Quarter 2"`, `"Semester 1"`, `"Quarter 3"`, `"Quarter 4"`, `"Semester 2"`, `"Annual"` |

### 3.4 Production, Area & Yield Metrics (3 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `production_mt` | `Volume of Production` | `float64` | Metric Tons (`MT`) | **Physical harvest volume** in metric tons (`MT`) during `period`. |
| `area_planted_harvested_ha` | `Area Planted/Harvested` | `float64` | Hectares (`ha`) | **Area harvested** (for temporary vegetables/root crops) or **area planted** (for perennial culinary/leaf crops such as `Malunggay`, `Bamboo`, `Achuete`). `NaN` for the `22` harvested leaf/top/shoot by-products. |
| `yield_mt_per_ha` | Derived (`production_mt / area_planted_harvested_ha`) | `float64` | `MT/ha` | **Crop yield** in metric tons per hectare (`production_mt / area_planted_harvested_ha`, rounded to 4 decimal places; `NaN` when `area_planted_harvested_ha <= 0` or missing). |

---

## 4. AGRONOMIC IDENTITIES & EMPIRICAL BENCHMARKS

### 4.1 Multi-Tier Cultivar & End-Use Decompositions

* **Onion Cultivar Hierarchy (`2025`, Annual):**

$$\text{Onion, mature bulb } (308,661.17\text{ MT}) \supset \text{Onion, Bermuda } (267,269.64\text{ MT}) \supset \text{Onion, red creole } (234,021.42\text{ MT})$$


* **Cassava End-Use Split:**

$$\text{Cassava, fresh tubers} \equiv \text{Cassava for food, fresh tubers} + \text{Cassava for industrial use, fresh tubers}$$


* **High-Intensity Highland Vegetables vs. Staple Root Crops (`2025`, Annual):**
* Temperate/highland vegetables (`Potato`: **`16.10 MT/ha`**, `Cabbage`: **`15.59 MT/ha`**, `Tomato`: **`14.86 MT/ha`**) generate more than double the tonnage per hectare of staple root crops (`Cassava, fresh tubers`: **`8.46 MT/ha`**, `Camote [Sweet potato]`: **`5.79 MT/ha`**).
* `Garlic, dried bulb` records the lowest national yield among major culinary crops at **`2.55 MT/ha`** (`5,503.28 MT` total domestic harvest on `2,155.92 ha`), underscoring the Philippines' high import dependency on garlic.



---

## 5. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key:** `(crop, region, geo_name, geo_level, fiscal_year, period)`

```python
import pandas as pd

veg = pd.read_parquet("output/Vegetables_Root_Crops/subnational_vegetables_root_crops_2010_2026.parquet")

# 1. Provincial Onion Production & Yield in 2025 (Annual, excluding sub-province double-counts)
onion_prov_2025 = (
    veg[
        (veg["crop"] == "Onion, mature bulb")
        & (veg["geo_level"] == "Province")
        & (veg["is_subprovince_split"] == 0)
        & (veg["period"] == "Annual")
        & (veg["fiscal_year"] == 2025)
        & (veg["production_mt"] > 0)
    ]
    .sort_values("production_mt", ascending=False)
    [["region", "geo_name", "production_mt", "area_planted_harvested_ha", "yield_mt_per_ha"]]
)

# 2. Aggregate Top-Level Vegetable & Root Crop Tonnage by Province Without Double-Counting Varieties
prov_veg_totals = (
    veg[
        (veg["crop_hierarchy_level"] == 0)
        & (veg["geo_level"] == "Province")
        & (veg["is_subprovince_split"] == 0)
        & (veg["period"] == "Annual")
        & (veg["fiscal_year"] == 2025)
    ]
    .groupby(["region", "geo_name"], as_index=False)[["production_mt", "area_planted_harvested_ha"]]
    .sum()
    .sort_values("production_mt", ascending=False)
)

```

---

## 6. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Preventing double-counting across crop indentation levels** | Indented sub-varieties (`crop_hierarchy_level` `1` and `2`, e.g., `Onion, Bermuda`, `Cassava for food`) are subsets of `crop_hierarchy_level == 0` parent crops | Filter `crop_hierarchy_level == 0` when summing total vegetable/root crop output across commodities |
| **Preventing double-counting on `Maguindanao` (`is_subprovince_split`)** | `Maguindanao` (`4` dots) and its two successor provinces `Maguindanao del Norte` / `Maguindanao del Sur` (`6` dots, `is_subprovince_split == 1`) coexist in `geo_level == "Province"` | Filter `is_subprovince_split == 0` when summing across provinces prior to `2023`, or inspect `is_subprovince_split == 1` for post-split `2023–2026` BARMM sub-provinces |
| **Zero-filled non-producing provinces retained (`production_mt == 0.0`)** | Unlike `Fruit_Crops` and `NonFood_Industrial_Crops` (which used `..` for non-producing provinces), PSA's `Vegetables_Root_Crops` CSVs explicitly populated `0.00` across non-producing province-quarters, resulting in `1,652,081` rows | Filter `production_mt > 0` (or `area_planted_harvested_ha > 0`) when computing active-producer provincial averages or ranking producing provinces |
| **Partial-year coverage in `2026**` | As of the `November 27, 2026` PSA release, `2026` covers `Semester 1` (`Quarter 1`, `Quarter 2`), whereas `Semester 2` and `Annual` are not yet published | Filter `fiscal_year <= 2025` for complete annual series, or compare `period == "Semester 1"` when including `2026` |

---

## 7. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_crop_vegetables_root.py` (v1) |
| Inspection script | `scripts/inspect_crop_vegetables_root.py` (v1) |
| Input files | `data/PSA/Crop/Vegetables_Root_Crops/raw/*.csv` (2 files) |
| Normalization & enrichment | Parses 3-tier leading-dot crop hierarchy (`crop_group`, `crop_hierarchy_level`, `is_crop_total`), parses 4-tier geographic hierarchy including `6`-dot BARMM sub-provinces (`is_subprovince_split`), merges `production_mt` and `area_planted_harvested_ha`, and computes `yield_mt_per_ha` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Vegetables_Root_Crops\* -Algorithm MD5` |

---

## 8. POLICY DECISION SUPPORT APPLICATIONS

### 8.1 High-Value Vegetable Inflation & Cold-Chain Buffer Forecasting (`Onion`, `Garlic`, `Tomato`)

**Decision problem.** Seasonal supply troughs in `Onion, mature bulb` (harvest concentrated in `Quarter 1`–`Quarter 2` in `Nueva Ecija`, `Occidental Mindoro`, and `Ilocos`) and `Tomato` trigger sharp CPI food spikes and emergency import timing controversies.

**Tool output.** Quarterly Provincial Vegetable Harvest & Cold-Storage Deficit Monitor tracking `Quarter 1`–`Quarter 4` `production_mt` and `yield_mt_per_ha` (`2010–2026`) to guide DA import-permit timing (`SPSIC`) and cold-storage warehouse allocation.

**Primary user.** Department of Agriculture (DA-HVCDP), Bureau of Plant Industry (BPI), NEDA, BSP Monetary Policy staff.

### 8.2 Cassava & Sweet Potato (`Camote`) Food Security & Feed-Substitution Strategy

**Decision problem.** `Cassava, fresh tubers` (`2.33M MT` in `2025`) and `Camote` (`448,554 MT`) serve as critical calorie buffers in Visayas/Mindanao (`BARMM`, `Region X`, `Region V`, `Region VIII`) and as domestic industrial starch/animal-feed substitutes for imported yellow corn.

**Tool output.** Provincial Root-Crop Yield Gap & Food-vs.-Industrial Allocation Tracker comparing `Cassava for food` vs. `Cassava for industrial use` and provincial `yield_mt_per_ha` against `Palay`/`Corn` production.

**Primary user.** DA National Corn & Cassava Program, PhilRootcrops, Provincial Agriculture Offices.

---

## 9. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Subnational Vegetables and Root Crops Volume of Production, Area Planted/Harvested, and Yield Panel Dataset (2010–2026)* [subnational_vegetables_root_crops_2010_2026.parquet]. Derived from the Philippine Statistics Authority (PSA) OpenSTAT Crops Statistics Database. [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 10. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Harmonized and merged PSA Vegetables & Root Crops Production and Area Planted/Harvested (`1,652,081 × 16`, `2010–2026`) with crop/geographic hierarchy flags and `yield_mt_per_ha` into `output/Vegetables_Root_Crops/`. |

---