# SUBNATIONAL NON-FOOD & INDUSTRIAL CROPS PRODUCTION, AREA, AND BEARING TREES PANEL (2010–2026)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `NonFood_Industrial_Crops` (1 consolidated multi-metric relational dataset) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) OpenSTAT — Crops Statistics Division (Quarterly/Semestral Crops Production Survey) |
| **Coverage** | `2010–2026` (`17` calendar years × `7` temporal reporting periods: `Quarter 1`–`Quarter 4`, `Semester 1`–`Semester 2`, `Annual`) |
| **Unit of Observation** | `crop_base` × `crop_product` × `geo_name` (`National`, `Region`, `Province`) × `fiscal_year` × `period` |
| **Dimensions** | `485,037 rows × 15 columns` (non-empty observations across `149` product forms, `126` base crops, and `110` geolocations) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

The three PSA OpenSTAT source tables (`Volume of Production`, `Area Planted/Harvested`, and `Number of Bearing Trees/Hills/Vines`) report at different taxonomic granularities: `Area` (`126` crops) and `Bearing Trees` (`18` tree/perennial crops) measure **base crop species**, whereas `Production` (`149` items) disaggregates multi-product crops into distinct harvested forms (e.g., `Coconut (w/ husk)`, `Coconut Mature`, `Coconut Young`, `Coconut Sap/Tuba`, `Coir`; `Coffee (green coffee beans)` vs. `Coffee (dried berries w/ pulp)`).

They have been harmonized via a canonical `crop_base` bridge, merged side-by-side, pruned of all-null cells, and exported inside `output/NonFood_Industrial_Crops/` in `.parquet`, `.csv`, and `.xlsx`:

| Dataset Stem (`output/NonFood_Industrial_Crops/`) | Source Files | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `subnational_nonfood_industrial_crops_2010_2026` | `Non-Food and Industrial Crops- Volume of Production...csv`; `...Area Planted-Harvested...csv`; `...Number of Bearing Trees-Hills-Vines...csv` | `485,037 × 15` | `crop_base` × `crop_product` × `geo_name` × `fiscal_year` × `period` (`2010–2026`) | Provincial/regional export crop value chains (`Coconut`, `Abaca`, `Rubber`, `Coffee`, `Cacao`, `Oil Palm`, `Tobacco`, `Sugarcane`) and tree-age/productivity analysis |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly (`~3.4 MB` compressed vs. `~45 MB` CSV).

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `crop_base`, `crop_product`, `is_primary_product`, `bearing_trees_hills_vines`) |
| **Unit suffixes** | `*_mt` = Physical harvest volume in **Metric Tons (`MT`)** (`1 MT = 1,000 kg`); `*_ha` = Standing/planted or harvested crop area in **Hectares (`ha`)**; `*_mt_per_ha` = Primary crop yield in **Metric Tons per Hectare (`MT/ha`)** |
| **Taxonomic & spatial flags** | `is_primary_product` (`1` = Primary/headline commodity form used for yield calculation; `0` = Secondary/by-product or intermediate processing stage); `is_national_total` (`1` = `PHL`); `is_regional_total` (`1` = Administrative region rollup) |
| **`<NA>` / `NaN**` | Unreported, non-applicable (e.g., `bearing_trees_hills_vines` for non-tree fiber/floral crops like `Abaca` or `Tobacco`, or `yield_mt_per_ha` on secondary by-product rows), or unharvested quarter (denoted `..` or `...` in raw PSA exports) |

---

## 3. VARIABLE INVENTORY (`15 columns`)

### 3.1 Crop Taxonomy & Product Form Identifiers (3 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `crop_base` | String | Canonical harmonized crop species or cultivar linking `Production`, `Area`, and `Bearing Trees` across spelling/form differences (`126` base crops) | e.g., `"Abaca"`, `"Cacao"`, `"Coconut"`, `"Coffee"`, `"Coffee Arabica"`, `"Coffee Robusta"`, `"Oil Palm"`, `"Rubber"`, `"Tobacco"`, `"Sugarcane for Centrifugal"` |
| `crop_product` | String | Exact PSA harvested product form (`149` product lines from `Volume of Production`, or `crop_base` where only area/trees exist) | e.g., `"Abaca (dried raw fiber)"`, `"Abaca Leafsheath"`, `"Coconut (w/ husk)"`, `"Coconut Mature"`, `"Coconut Young"`, `"Coir"`, `"Coffee (green coffee beans)"`, `"Rubber (coagulated cup lump)"`, `"Rubber (dry)"` |
| `is_primary_product` | `Int64` | Binary flag identifying the primary/canonical product form (`1` = Headline commodity form; `0` = By-product, intermediate berry/cup-lump stage, or maturity sub-split) | `0`, `1` |

### 3.2 Geographic Hierarchy Identifiers (5 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (join-ready with PSA Palay/Corn, Poverty, Environment, Health, and BLGF panels) | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"BARMM"` |
| `geo_name` | String | Clean geographic unit name (`1` National + `17` Regions + `92` Provinces/HUCs = `110` units; leading dots and footnote suffixes stripped) | e.g., `"PHILIPPINES"`, `"REGION XI (DAVAO REGION)"`, `"Davao del Sur"`, `"Leyte"` |
| `geo_level` | String | Administrative hierarchy tier | `"National"`, `"Region"`, `"Province"` |
| `is_national_total` | `Int64` | Binary flag identifying the `"PHILIPPINES"` summary row (`1` = National total, `0` = Subnational) | `0`, `1` |
| `is_regional_total` | `Int64` | Binary flag identifying regional summary rows (`1` = Region total, `0` = National or Province) | `0`, `1` |

### 3.3 Temporal & Frequency Identifiers (3 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Calendar reference year (`2010` through `2026`) | `2010`–`2026` |
| `period_type` | String | Temporal aggregation level of the observation | `"Quarter"`, `"Semester"`, `"Annual"` |
| `period` | String | Exact PSA reporting period within `fiscal_year` (normalized with space separator) | `"Quarter 1"`, `"Quarter 2"`, `"Semester 1"`, `"Quarter 3"`, `"Quarter 4"`, `"Semester 2"`, `"Annual"` |

### 3.4 Production, Area, Bearing Trees & Yield Metrics (4 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `production_mt` | `Volume of Production` | `float64` | Metric Tons (`MT`) | **Physical volume harvested** in metric tons (`MT`) for the specific `crop_product` form during `period`. |
| `area_planted_harvested_ha` | `Area Planted/Harvested` | `float64` | Hectares (`ha`) | **Standing area planted** (for permanent/perennial tree crops such as `Coconut`, `Coffee`, `Cacao`, `Rubber`, `Oil Palm`) or **area harvested** (for temporary crops such as `Tobacco`, `Cotton`, cut flowers) at the `crop_base` level. |
| `bearing_trees_hills_vines` | `Number of Bearing Trees/Hills/Vines` | `float64` | Number of Trees / Hills / Vines | **Total productive (fruit/nut/latex-bearing) trees, hills, or vines** for the `18` perennial/tree crops (`Coconut`, `Coffee`, `Cacao`, `Rubber`, `Oil Palm`, `Pili Nut`, `Cashew`, `Kaong`, `Kapok`, `Betel Nut`, etc.). *Note: Raw PSA header mislabeled unit as "Hectares" in metadata, whereas actual values are physical tree/hill/vine counts (e.g., `347.87M` coconut trees).* |
| `yield_mt_per_ha` | Derived (`production_mt / area_planted_harvested_ha`) | `float64` | `MT/ha` | **Primary commodity yield** in metric tons per hectare, computed strictly where `is_primary_product == 1` and `area_planted_harvested_ha > 0` (`NaN` on secondary by-product rows to prevent distorted ratios). |

> **Critical Aggregation Rule (`area_planted_harvested_ha` & `bearing_trees_hills_vines`):**
> When a `crop_base` has multiple product forms (such as `Coconut` with 6 product lines: `Coconut (w/ husk)`, `Coconut Mature`, `Coconut Young`, `Coconut Leaves`, `Coconut Sap/Tuba`, `Coir`), `area_planted_harvested_ha` (`3,736,387.25 ha` in `2025`) and `bearing_trees_hills_vines` (`347,874,435.27` trees) are repeated across each product row of that `crop_base`. **Never sum `area_planted_harvested_ha` or `bearing_trees_hills_vines` across `crop_product` rows within the same `crop_base`!** Always deduplicate by `(crop_base, geo_name, fiscal_year, period)`—or filter `is_primary_product == 1`—before summing crop area or bearing trees.

---

## 4. AGRONOMIC IDENTITIES & EMPIRICAL BENCHMARKS

### 4.1 Multi-Product & Tree Productivity Identities

* **Coconut Decomposition Identity (PSA Standard):**

$$\text{Coconut (w/ husk)}_{\text{MT}} \equiv \text{Coconut Mature}_{\text{MT}} + \text{Coconut Young}_{\text{MT}}$$



*(Verified in `2025`: `14,076,251.33 MT` Mature + `430,355.75 MT` Young = `14,506,607.08 MT` $\approx$ `14,506,607.09 MT` Coconut w/ husk.)*
* **Tree Planting Density & Per-Tree Productivity:**

$$\text{Bearing Trees per Hectare} = \frac{\text{bearing\_trees\_hills\_vines}}{\text{area\_planted\_harvested\_ha}}, \qquad \text{Yield per Bearing Tree (kg)} = \frac{\text{production\_mt} \times 1,000}{\text{bearing\_trees\_hills\_vines}}$$



*(In `2025`: Coconut averaged `93.1` bearing trees/ha and `41.7 kg` per tree; Coffee averaged `678.8` bearing trees/ha and `0.42 kg` green beans per tree; Cacao averaged `230.5` bearing trees/ha and `1.31 kg` per tree.)*

### 4.2 Semestral vs. Quarterly Reporting Cadence

Unlike Palay and Corn (which report every quarter), many perennial and industrial crops in PSA's survey system are enumerated **semestrally** (`Semester 1`, `Semester 2`, `Annual`), so `Quarter 1`–`Quarter 4` cells are omitted (`NaN` in raw files and excluded from the pruned panel) for semestral-only crops while `Semester 1`, `Semester 2`, and `Annual` contain full data.

---

## 5. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key:** `(crop_base, crop_product, region, geo_name, geo_level, fiscal_year, period)`

```python
import pandas as pd

ind = pd.read_parquet("output/NonFood_Industrial_Crops/subnational_nonfood_industrial_crops_2010_2026.parquet")

# 1. Provincial Coconut Production, Area, Bearing Trees, and Yield in 2025 (Annual)
coco_prov_2025 = (
    ind[
        (ind["crop_product"] == "Coconut (w/ husk)")
        & (ind["geo_level"] == "Province")
        & (ind["period"] == "Annual")
        & (ind["fiscal_year"] == 2025)
    ]
    .sort_values("production_mt", ascending=False)
    [["region", "geo_name", "production_mt", "area_planted_harvested_ha", "bearing_trees_hills_vines", "yield_mt_per_ha"]]
)

# 2. Deduplicated National Area & Bearing Trees Across Perennial Industrial Crops (2025 Annual)
perennial_2025 = (
    ind[
        (ind["is_national_total"] == 1)
        & (ind["period"] == "Annual")
        & (ind["fiscal_year"] == 2025)
        & (ind["bearing_trees_hills_vines"].notna())
    ]
    .drop_duplicates(subset=["crop_base"])
    [["crop_base", "area_planted_harvested_ha", "bearing_trees_hills_vines"]]
)
perennial_2025["trees_per_ha"] = (
    perennial_2025["bearing_trees_hills_vines"] / perennial_2025["area_planted_harvested_ha"]
).round(1)

```

---

## 6. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Repeated `area_planted_harvested_ha` & `bearing_trees_hills_vines` on multi-product crops** | Crops like `Coconut` (6 forms), `Coffee` (2 forms per variety), and `Abaca` (2 forms) share a single base area and tree count across product rows | Deduplicate by `(crop_base, geo_name, fiscal_year, period)` before summing area or bearing trees |
| **Zero-bearing-tree crops (`Oil Palm`, `Rubber`) lack `is_primary_product = 1**` | Raw PSA `Volume of Production` reports `Oil Palm (fresh fruit bunch)`, `Rubber (coagulated cup lump)`, and `Rubber (dry)` without an unsplit `Oil Palm` or `Rubber` production row | Compute yield directly (`production_mt / area_planted_harvested_ha`) for `Oil Palm (fresh fruit bunch)` (`9.40 MT/ha`) or `Rubber (coagulated cup lump)` (`1.78 MT/ha`) |
| **Pruned all-null rows (`485,037` rows retained)** | Cells that were `..` / `...` across all three source files (e.g., quarterly cells for semestral-only crops, or crops not grown in a given province) were dropped to prevent a `2.1M`-row sparse table | Use `.reindex(...)` on `(geo_name, fiscal_year)` if a balanced rectangular panel is needed for fixed-effects regressions |
| **Partial-year coverage in `2026**` | As of the `November 27, 2026` PSA release, `2026` covers `Semester 1` (`Quarter 1`, `Quarter 2`), whereas `Semester 2` and `Annual` are not yet published | Filter `fiscal_year <= 2025` for complete annual series, or compare `period == "Semester 1"` when including `2026` |

---

## 7. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_crop_nonfood_industrial.py` (v1) |
| Inspection script | `scripts/inspect_crop_nonfood_industrial.py` (v1) |
| Input files | `data/PSA/Crop/NonFood_Industrial_Crops/raw/*.csv` (3 files) |
| Taxonomic & spatial harmonization | Maps `149` production items and `126` area items to canonical `crop_base` names (`Bogainvillea` $\rightarrow$ `Bougainvillea`, `Gotocola (Takip-Kuhol)` $\rightarrow$ `Gotocola`, `Zanzibar Gem (Welcome Plant)` $\rightarrow$ `Zanzibar Gem`), parses `National`/`Region`/`Province` hierarchy (`110` geolocations), and computes `yield_mt_per_ha` on primary product rows |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\NonFood_Industrial_Crops\* -Algorithm MD5` |

---

## 8. POLICY DECISION SUPPORT APPLICATIONS

### 8.1 Philippine Coconut Industry Modernization & Replanting Priority Index (CFIDP / RA 11524)

**Decision problem.** Under the Coconut Farmers and Industry Trust Fund Act (`RA 11524`), the Philippine Coconut Authority (PCA) allocates billions of pesos for hybrid replanting, fertilization, and intercropping (`Cacao`, `Coffee`), yet senile coconut stands in aging provinces suffer declining per-tree yields (`production_mt / bearing_trees_hills_vines`).

**Tool output.** Provincial Coconut & Intercrop Productivity Scorecard ranking all coconut-producing provinces by `yield_mt_per_ha`, `bearing_trees_hills_vines / area_planted_harvested_ha`, and `Cacao`/`Coffee` intercrop momentum (`2010–2025`) to target PCA replanting grants.

**Primary user.** Philippine Coconut Authority (PCA), Department of Agriculture (DA), Department of Finance (DOF).

### 8.2 Mindanao Agro-Industrial Value Chain & Poverty Convergence (`Rubber`, `Cacao`, `Coffee`, `Oil Palm`)

**Decision problem.** Mindanao provinces (`BARMM`, `Region IX`, `Region X`, `Region XI`, `Region XII`, `Region XIII`) produce over `85%` of Philippine `Rubber`, `Cacao`, `Coffee`, and `Oil Palm` while simultaneously recording the highest rural poverty incidence.

**Tool output.** Subnational Industrial Crop Value-Chain & Rural Poverty Overlay joining provincial `production_mt` and `yield_mt_per_ha` (`2010–2025`) with PSA Small Area Poverty Estimates (`SAE`) and BLGF LGU economic enterprise revenues to prioritize farm-to-market roads and post-harvest processing hubs.

**Primary user.** Mindanao Development Authority (MinDA), DA High Value Crops Development Program (HVCDP), DTI.

---

## 9. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Subnational Non-Food and Industrial Crops Volume of Production, Area Planted/Harvested, and Bearing Trees Panel Dataset (2010–2026)* [subnational_nonfood_industrial_crops_2010_2026.parquet]. Derived from the Philippine Statistics Authority (PSA) OpenSTAT Crops Statistics Database. [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 10. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Harmonized and merged PSA Non-Food & Industrial Crops Production, Area Planted/Harvested, and Bearing Trees/Hills/Vines (`485,037 × 15`, `2010–2026`) into `output/NonFood_Industrial_Crops/`. |

---