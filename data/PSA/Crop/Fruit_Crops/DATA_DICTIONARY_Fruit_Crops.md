# SUBNATIONAL FRUIT CROPS PRODUCTION, AREA, BEARING TREES, AND YIELD PANEL (2010–2026)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Fruit_Crops` (1 consolidated multi-metric relational dataset) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) OpenSTAT — Crops Statistics Division (Quarterly/Semestral Crops Production Survey) |
| **Coverage** | `2010–2026` (`17` calendar years × `7` temporal reporting periods: `Quarter 1`–`Quarter 4`, `Semester 1`–`Semester 2`, `Annual`) |
| **Unit of Observation** | `crop` × `geo_name` (`National`, `Region`, `Province`) × `fiscal_year` × `period` |
| **Dimensions** | `489,946 rows × 16 columns` (non-empty observations across `83` fruit species/cultivars and `110` geolocations) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

The three PSA OpenSTAT source tables (`Volume of Production`, `Area Planted/Harvested`, and `Number of Bearing Trees/Hills/Vines`) share an exact `83`-crop taxonomy (`1-to-1` match between Production and Area; `76` perennial tree/vine crops in Bearing Trees after standardizing `'Dragon fruit'` $\rightarrow$ `'Dragon Fruit'`). They have been merged side-by-side, enriched with cultivar rollup flags (`crop_group`, `is_crop_total`) and dual productivity metrics (`yield_mt_per_ha`, `kg_per_bearing_tree`), pruned of all-null cells, and exported inside `output/Fruit_Crops/` in `.parquet`, `.csv`, and `.xlsx`:

| Dataset Stem (`output/Fruit_Crops/`) | Source Files | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `subnational_fruit_crops_2010_2026` | `Fruit Crops- Volume of Production...csv`; `...Area Planted-Harvested...csv`; `...Number of Bearing Trees-Hills-Vines...csv` | `489,946 × 16` | `crop` × `geo_name` × `fiscal_year` × `period` (`2010–2026`) | Provincial/regional export fruit value chains (`Banana Cavendish`, `Pineapple`, `Mango`, `Durian`), domestic food supply (`Banana Saba/Lakatan`, `Calamansi`, `Papaya`), and orchard productivity (`kg/tree`, `MT/ha`) |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly (`~3.6 MB` compressed vs. `~47 MB` CSV).

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `crop_group`, `is_crop_total`, `bearing_trees_hills_vines`, `kg_per_bearing_tree`) |
| **Unit suffixes** | `*_mt` = Physical harvest volume in **Metric Tons (`MT`)** (`1 MT = 1,000 kg`); `*_ha` = Standing orchard/planted or harvested area in **Hectares (`ha`)**; `*_mt_per_ha` = Area yield in **Metric Tons per Hectare (`MT/ha`)**; `kg_per_*` = Tree/hill/vine productivity in **Kilograms (`kg`)** |
| **Hierarchical flags** | `is_crop_total` (`1` = Aggregate parent commodity group such as `"Banana"`, `"Mango"`, `"Citrus"`, `"Melon"` that sums cultivar sub-lines; `0` = Individual species or cultivar); `is_national_total` (`1` = `PHL`); `is_regional_total` (`1` = Administrative region rollup) |
| **`<NA>` / `NaN**` | Unreported, non-applicable (e.g., `bearing_trees_hills_vines` and `kg_per_bearing_tree` for the `7` non-tree herbaceous fruits: `Pineapple`, `Watermelon`, `Strawberry`, `Melon`, `Golden Melon`, `Melon (Honey-dew)`, `Melon (Muskmelon)`), or off-season quarter (denoted `..` or `...` in raw PSA exports) |

---

## 3. VARIABLE INVENTORY (`16 columns`)

### 3.1 Fruit Taxonomy & Cultivar Rollup Identifiers (3 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `crop_group` | String | Parent fruit commodity group linking cultivar sub-lines (`Banana`, `Mango`, `Citrus`, `Melon`) to their aggregate total, or equal to `crop` for standalone species | e.g., `"Banana"`, `"Mango"`, `"Pineapple"`, `"Calamansi"`, `"Durian"`, `"Papaya"` |
| `crop` | String | Exact standardized fruit species or cultivar name (`83` distinct items; case normalized on `"Dragon Fruit"` and `"Arius Fruit"`) | e.g., `"Banana"`, `"Banana Cavendish"`, `"Banana Lakatan"`, `"Banana Saba"`, `"Mango"`, `"Mango Carabao"`, `"Mango Pico"`, `"Pineapple"`, `"Durian"` |
| `is_crop_total` | `Int64` | Binary flag identifying parent commodity totals that aggregate cultivar sub-rows (`1` = Parent rollup like `"Banana"`, `"Mango"`, `"Citrus"`, `"Melon"`; `0` = Individual cultivar or standalone fruit species) | `0`, `1` |

### 3.2 Geographic Hierarchy Identifiers (5 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (join-ready with PSA Palay/Corn, Non-Food/Industrial, Poverty, Environment, Health, and BLGF panels) | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"BARMM"` |
| `geo_name` | String | Clean geographic unit name (`1` National + `17` Regions + `92` Provinces/HUCs = `110` units; leading dots and footnote suffixes stripped) | e.g., `"PHILIPPINES"`, `"REGION XI (DAVAO REGION)"`, `"Davao del Norte"`, `"Bukidnon"` |
| `geo_level` | String | Administrative hierarchy tier | `"National"`, `"Region"`, `"Province"` |
| `is_national_total` | `Int64` | Binary flag identifying the `"PHILIPPINES"` summary row (`1` = National total, `0` = Subnational) | `0`, `1` |
| `is_regional_total` | `Int64` | Binary flag identifying regional summary rows (`1` = Region total, `0` = National or Province) | `0`, `1` |

### 3.3 Temporal & Frequency Identifiers (3 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar reference year (`2010` through `2026`) | `2010`–`2026` |
| `period_type` | String | Temporal aggregation level of the observation | `"Quarter"`, `"Semester"`, `"Annual"` |
| `period` | String | Exact PSA reporting period within `fiscal_year` (normalized with space separator) | `"Quarter 1"`, `"Quarter 2"`, `"Semester 1"`, `"Quarter 3"`, `"Quarter 4"`, `"Semester 2"`, `"Annual"` |

### 3.4 Production, Area, Bearing Trees & Productivity Metrics (5 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `production_mt` | `Volume of Production` | `float64` | Metric Tons (`MT`) | **Physical fruit volume harvested** in metric tons (`MT`) during `period`. |
| `area_planted_harvested_ha` | `Area Planted/Harvested` | `float64` | Hectares (`ha`) | **Standing orchard area planted** (for permanent fruit trees/palms/vines such as `Banana`, `Mango`, `Durian`, `Calamansi`, `Papaya`) or **area harvested** (for temporary crops such as `Pineapple`, `Watermelon`, `Melon`, `Strawberry`). |
| `bearing_trees_hills_vines` | `Number of Bearing Trees/Hills/Vines` | `float64` | Number of Trees / Hills / Vines | **Total productive (fruit-bearing) trees, hills, or vines** across the `76` perennial fruit crops (e.g., `276.25M` banana mats/hills and `9.67M` bearing mango trees nationally in `2025`). `NaN` for `7` non-tree crops (`Pineapple`, `Watermelon`, `Strawberry`, and `Melon` varieties). |
| `yield_mt_per_ha` | Derived (`production_mt / area_planted_harvested_ha`) | `float64` | `MT/ha` | **Area yield** in metric tons per hectare (`production_mt / area_planted_harvested_ha`, rounded to 4 decimal places; `NaN` when `area_planted_harvested_ha <= 0` or missing). |
| `kg_per_bearing_tree` | Derived (`production_mt * 1000 / bearing_trees_hills_vines`) | `float64` | `kg / tree` | **Average fruit harvest per bearing tree, hill, or vine** in kilograms (`(production_mt × 1,000) / bearing_trees_hills_vines`, rounded to 4 decimal places). |

> **Double-Counting Prevention Rule (`is_crop_total`):**
> Multi-cultivar fruit groups (`Banana`, `Mango`, `Citrus`, `Melon`) include **both** the aggregate parent total (`is_crop_total == 1`, e.g., `"Banana"`) **and** individual cultivar rows (`is_crop_total == 0`, e.g., `"Banana Cavendish"`, `"Banana Lakatan"`, `"Banana Latundan"`, `"Banana Saba"`, `"Banana Bungulan"`, `"Banana Others"`). When summing across all fruits in a province or region, **filter `is_crop_total == 0**` so parent rollups are not double-counted alongside their cultivars!

---

## 4. AGRONOMIC IDENTITIES & EMPIRICAL BENCHMARKS

### 4.1 Cultivar Decomposition & Orchard Efficiency Identities

* **Banana Cultivar Identity:**

$$\text{Banana} \equiv \text{Banana Cavendish} + \text{Banana Saba} + \text{Banana Lakatan} + \text{Banana Latundan} + \text{Banana Bungulan} + \text{Banana Others}$$



*(Verified in `2025`: `4.30M MT` Cavendish + `2.56M MT` Saba + `0.92M MT` Lakatan + other cultivars = `8.61M MT` total Banana.)*
* **Dual Productivity Decomposition:**

$$\text{yield\_mt\_per\_ha} \equiv \left(\frac{\text{bearing\_trees\_hills\_vines}}{\text{area\_planted\_harvested\_ha}}\right) \times \left(\frac{\text{kg\_per\_bearing\_tree}}{1,000}\right)$$



### 4.2 Commercial vs. Smallholder Productivity Contrasts (`2025`, Annual)

* **Export Plantation Intensity (`Banana Cavendish` & `Pineapple`):** Plantation-driven `Banana Cavendish` achieved **`50.57 MT/ha`** (`37.47 kg/hill` across `1,350` bearing hills/ha), and `Pineapple` achieved **`41.37 MT/ha`** (`2.87M MT` on `69,292 ha`).
* **Smallholder Domestic Cultivars (`Banana Saba`, `Mango`, `Durian`):** Smallholder-dominated `Banana Saba` averaged **`13.42 MT/ha`** (less than one-third of Cavendish), while `Mango` averaged **`3.89 MT/ha`** (`73.55 kg/tree`) and `Durian` averaged **`3.53 MT/ha`** (`34.66 kg/tree`).

---

## 5. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key:** `(crop, region, geo_name, geo_level, fiscal_year, period)`

```python
import pandas as pd

fruit = pd.read_parquet("output/Fruit_Crops/subnational_fruit_crops_2010_2026.parquet")

# 1. Top 10 Cavendish Banana Producing Provinces in 2025 (Annual)
cav_2025 = (
    fruit[
        (fruit["crop"] == "Banana Cavendish")
        & (fruit["geo_level"] == "Province")
        & (fruit["period"] == "Annual")
        & (fruit["fiscal_year"] == 2025)
    ]
    .sort_values("production_mt", ascending=False)
    [["region", "geo_name", "production_mt", "area_planted_harvested_ha", "yield_mt_per_ha", "kg_per_bearing_tree"]]
)

# 2. Total Provincial Fruit Output Without Double-Counting Parent Groups (2025 Annual)
prov_fruit_totals = (
    fruit[
        (fruit["is_crop_total"] == 0)
        & (fruit["geo_level"] == "Province")
        & (fruit["period"] == "Annual")
        & (fruit["fiscal_year"] == 2025)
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
| **Parent totals (`is_crop_total == 1`) alongside cultivar rows** | `Banana`, `Mango`, `Citrus`, and `Melon` appear both as aggregate totals and as individual cultivars | Filter `is_crop_total == 0` when summing across all fruit crops; filter `crop == "Banana"` (or `is_crop_total == 1`) when querying whole-commodity totals |
| **`Papaya` is standalone (`is_crop_total == 0`)** | Unlike `Banana` or `Mango`, PSA reports `Papaya` as a single unsplit series without separate cultivar rows (`is_crop_total == 0`) | Query `crop == "Papaya"` directly rather than filtering `is_crop_total == 1` |
| **Non-tree herbaceous crops have `<NA>` bearing trees** | `Pineapple`, `Watermelon`, `Strawberry`, `Melon`, `Golden Melon`, `Melon (Honey-dew)`, and `Melon (Muskmelon)` are not included in PSA's bearing-trees survey | Use `yield_mt_per_ha` (rather than `kg_per_bearing_tree`) for cross-fruit productivity comparisons |
| **Partial-year coverage in `2026**` | As of the `November 27, 2026` PSA release, `2026` covers `Semester 1` (`Quarter 1`, `Quarter 2`), whereas `Semester 2` and `Annual` are not yet published | Filter `fiscal_year <= 2025` for complete annual series, or compare `period == "Semester 1"` when including `2026` |

---

## 7. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_crop_fruit.py` (v1) |
| Inspection script | `scripts/inspect_crop_fruit.py` (v1) |
| Input files | `data/PSA/Crop/Fruit_Crops/raw/*.csv` (3 files) |
| Normalization & enrichment | Standardizes `'Dragon fruit'` $\rightarrow$ `'Dragon Fruit'`, classifies parent commodity rollups (`crop_group`, `is_crop_total`), parses `National`/`Region`/`Province` hierarchy (`110` geolocations), and computes `yield_mt_per_ha` and `kg_per_bearing_tree` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Fruit_Crops\* -Algorithm MD5` |

---

## 8. POLICY DECISION SUPPORT APPLICATIONS

### 8.1 Davao & Northern Mindanao Export Fruit Competitiveness & Panama Disease (`Fusarium TR4`) Resilience Monitor

**Decision problem.** Philippine `Banana Cavendish` (`4.30M MT` in `2025`) and `Pineapple` (`2.87M MT`) generate over `$2.5 billion` in annual agricultural exports, but Fusarium wilt (`TR4`) and climate extremes threaten yields (`yield_mt_per_ha`, `kg_per_bearing_tree`) in core Mindanao provinces (`Davao del Norte`, `Davao de Oro`, `Bukidnon`, `South Cotabato`).

**Tool output.** Provincial Export Orchard Productivity & Area Contraction Tracker (`2010–2026`) flagging provinces experiencing multi-year drops in `bearing_trees_hills_vines` or `kg_per_bearing_tree` to target DA-HVCDP resistant-variety tissue culture and biosecurity grants.

**Primary user.** Department of Agriculture (DA-HVCDP), Bureau of Plant Industry (BPI), Mindanao Development Authority (MinDA), DTI Export Marketing Bureau.

### 8.2 Domestic Nutrition Security & Post-Harvest Cold-Chain Infrastructure Siting

**Decision problem.** High spoilage rates (`25%–40%`) in perishable domestic fruits (`Mango`, `Banana Lakatan`, `Papaya`, `Calamansi`, `Durian`) depress farmgate incomes during peak harvest quarters (`Quarter 2` for Mango; `Quarter 3` for Durian) and inflate urban retail prices.

**Tool output.** Seasonal Provincial Fruit Surplus & Cold-Storage Siting Optimizer combining quarterly `production_mt` seasonality (`Quarter 1`–`Quarter 4`) with provincial road network access and BLGF LGU capital outlay capacity.

**Primary user.** DA Philippine Center for Postharvest Development and Mechanization (PHilMech), NEDA Regional Development Councils (RDCs), Provincial LGUs.

---

## 9. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Subnational Fruit Crops Volume of Production, Area Planted/Harvested, Bearing Trees, and Yield Panel Dataset (2010–2026)* [subnational_fruit_crops_2010_2026.parquet]. Derived from the Philippine Statistics Authority (PSA) OpenSTAT Crops Statistics Database. [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 10. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Harmonized and merged PSA Fruit Crops Production, Area Planted/Harvested, and Bearing Trees/Hills/Vines (`489,946 × 16`, `2010–2026`) with `yield_mt_per_ha` and `kg_per_bearing_tree` into `output/Fruit_Crops/`. |

---