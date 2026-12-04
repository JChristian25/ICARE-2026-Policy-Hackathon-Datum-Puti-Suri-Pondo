# REGIONAL PALAY & CORN INORGANIC FERTILIZER USE PANEL (2003–2025)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Palay_Corn_Fertilizer` (1 consolidated regional panel dataset) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) OpenSTAT — Crops Statistics Division (Palay Production Survey [PPS] and Corn Production Survey [CPS]) |
| **Coverage** | `2003–2025` (`23` calendar years × `17` administrative regions × `2` commodities) |
| **Unit of Observation** | `commodity` × `region` × `fiscal_year` |
| **Dimensions** | `730 rows × 13 columns` (`782` theoretical cells minus `52` all-missing region-year rows such as pre-reestablishment `NIR` years) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

The two PSA OpenSTAT source tables (`Palay` and `Corn` Estimated Inorganic Fertilizer Use by Region, Grade and Year) share identical regional keys (`17` regions outside NCR) and measurement units (`Area Applied` in hectares; application rates in `50-kg bags per hectare`). They have been pivoted from long grade rows into wide indicator columns, stacked across commodities, and enriched with total volume estimates inside `output/Palay_Corn_Fertilizer/` (exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/Palay_Corn_Fertilizer/`) | Source Files | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `regional_palay_corn_fertilizer_2003_2025` | `Palay- Estimated Inorganic Fertilizer Use by Region, Grade and Year, 2003-2025.csv`; `Corn- Estimated Inorganic Fertilizer Use by Region, Grade and Year, 2003-2025.csv` | `730 × 13` | `commodity` × `region` × `fiscal_year` (`2003–2025`) | Regional fertilizer application intensity (`bags/ha`), NPK grade mix (`Urea`, `Complete`, `Ammophos`, `Ammosul`), and input-yield response modeling |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `area_applied_ha`, `urea_bags_per_ha`, `est_total_fertilizer_mt`) |
| **Unit suffixes** | `*_ha` = Physical fertilized crop area in **Hectares (`ha`)**; `*_bags_per_ha` = Average application rate in **50-kilogram bags per hectare (`bags/ha`)** (`1 bag = 50 kg = 0.05 MT`); `*_bags_50kg` = Total estimated bags (`50 kg`); `*_mt` = Total estimated fertilizer weight in **Metric Tons (`MT`)** |
| **`<NA>` / `NaN**` | Unreported, zero-sample, or non-existent region-year observation (e.g., `NIR` during years when Negros Island Region was dissolved [`2018–2023`], or `2004` CAR Corn). **Never** interpret as zero unless verified |

---

## 3. VARIABLE INVENTORY (`13 columns`)

### 3.1 Commodity, Geographic & Temporal Identifiers (4 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `commodity` | String | Cereal crop surveyed | `"Palay"`, `"Corn"` |
| `region` | String | Standardized administrative region code (17 agricultural regions; `NCR` is excluded from PSA crop fertilizer surveys) | `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"NIR"`, `"BARMM"` |
| `region_name` | String | Clean official region name (leading `..` and PSA footnote markers `1/`, `2/` stripped; raw PSA typo `"REGION XII (CARAGA)"` corrected to `"REGION XIII (CARAGA)"`) | e.g., `"REGION III (CENTRAL LUZON)"`, `"REGION II (CAGAYAN VALLEY)"` |
| `fiscal_year` | `Int64` | Calendar survey year (`2003` through `2025`) | `2003`–`2025` |

### 3.2 Fertilized Area, Grade Application Rates & Derived Volume Metrics (9 columns)

| Canonical code | Raw Source Grade | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `area_applied_ha` | `Area Applied` | `float64` | Hectares (`ha`) | **Estimated crop area applied with inorganic fertilizer** during `fiscal_year`. Note: Can be compared against total `area_harvested_ha` from `subnational_palay_corn_1987_2026` to measure fertilizer adoption coverage (`%`). |
| `all_grades_bags_per_ha` | `All Grades` | `float64` | `50-kg bags/ha` | **Total inorganic fertilizer application rate** across all fertilizer grades per fertilized hectare (`= Urea + Ammosul + Ammophos + Complete + Others`, up to rounding). |
| `urea_bags_per_ha` | `Urea` | `float64` | `50-kg bags/ha` | Application rate of **Urea (`46-0-0`)** — primary high-nitrogen topdressing fertilizer (`46% N`). |
| `ammosul_bags_per_ha` | `Ammosul` | `float64` | `50-kg bags/ha` | Application rate of **Ammonium Sulfate (`21-0-0`)** — nitrogen + sulfur fertilizer (`21% N, 24% S`). |
| `ammophos_bags_per_ha` | `Ammophos` | `float64` | `50-kg bags/ha` | Application rate of **Ammonium Phosphate (`16-20-0`)** — basal nitrogen + phosphorus grade. |
| `complete_bags_per_ha` | `Complete` | `float64` | `50-kg bags/ha` | Application rate of **Complete NPK (`14-14-14`)** — balanced basal nitrogen-phosphorus-potassium grade. |
| `others_bags_per_ha` | `Others` | `float64` | `50-kg bags/ha` | Application rate of **all other inorganic grades** (e.g., Muriate of Potash `0-0-60`, Diammonium Phosphate `18-46-0`, zinc/foliar blends). |
| `est_total_bags_50kg` | Derived (`area_applied_ha * all_grades_bags_per_ha`) | `float64` | `50-kg bags` | **Estimated total 50-kg bags of inorganic fertilizer applied** in the region (`round(area_applied_ha × all_grades_bags_per_ha, 2)`). |
| `est_total_fertilizer_mt` | Derived (`est_total_bags_50kg * 0.05`) | `float64` | Metric Tons (`MT`) | **Estimated total metric tons of inorganic fertilizer applied** in the region (`est_total_bags_50kg × 0.05 MT/bag`). |

---

## 4. AGRONOMIC IDENTITIES & EMPIRICAL BENCHMARKS

### 4.1 Grade Composition & Volume Identities

* **Grade Additivity Identity:**

$$\text{all\_grades\_bags\_per\_ha} \approx \text{urea} + \text{ammosul} + \text{ammophos} + \text{complete} + \text{others}$$


* **Regional Total Nutrient Volume Conversion:**

$$\text{est\_total\_fertilizer\_mt} = \frac{\text{area\_applied\_ha} \times \text{all\_grades\_bags\_per\_ha} \times 50\text{ kg}}{1,000\text{ kg/MT}}$$



### 4.2 Regional Fertilizer Intensity Benchmarks (`2005` $\rightarrow$ `2025`)

* **Central Luzon (`Region III`, Philippines' Rice Granary):** Palay fertilizer intensity climbed steadily from **`5.80 bags/ha`** (`163,600 MT` total) in `2005` to **`7.70 bags/ha`** (`264,750 MT` total) in `2025`, with **Urea (`46-0-0`)** accounting for `40.8%` (`3.14 bags/ha`) of total application.
* **Cagayan Valley (`Region II`):** Palay fertilizer application rose from **`5.45 bags/ha`** (`126,457 MT`) in `2005` to **`6.72 bags/ha`** (`207,131 MT`) in `2025`.

---

## 5. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key:** `(commodity, region, fiscal_year)`
* **Direct foreign-key join with `subnational_palay_corn_1987_2026`:** Join on `(commodity, region, fiscal_year)` where `geo_level == "Region"`, `is_crop_total == 1`, and `period == "Annual"`.

```python
import pandas as pd

fert = pd.read_parquet("output/Palay_Corn_Fertilizer/regional_palay_corn_fertilizer_2003_2025.parquet")
crops = pd.read_parquet("output/Palay_Corn_Production_Area/subnational_palay_corn_1987_2026.parquet")

# Merge Regional Annual Palay Yield with Fertilizer Intensity (2003-2025)
reg_crops = crops[
    (crops["geo_level"] == "Region")
    & (crops["is_crop_total"] == 1)
    & (crops["period"] == "Annual")
    & (crops["fiscal_year"].between(2003, 2025))
][["commodity", "region", "fiscal_year", "production_mt", "area_harvested_ha", "yield_mt_per_ha"]]

panel = fert.merge(reg_crops, on=["commodity", "region", "fiscal_year"], how="left")
panel["fertilized_area_share_pct"] = (panel["area_applied_ha"] / panel["area_harvested_ha"] * 100).round(2)
panel["kg_fertilizer_per_mt_harvest"] = ((panel["est_total_fertilizer_mt"] * 1000) / panel["production_mt"]).round(2)

```

---

## 6. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Negros Island Region (`NIR`) administrative splits** | `NIR` (`Region XVIII`) existed in `2015–2017` and was re-established in `2024`; intermediate years (`2018–2023`) are missing (`NaN`) and folded into `Region VI` & `Region VII` | Account for `NIR` boundary shifts when comparing `Region VI` / `Region VII` pre- and post-`2018`/`2024` |
| **Raw PSA label typo for Caraga** | Raw PSA CSVs mislabeled Caraga as `"..REGION XII (CARAGA)"` alongside `"..REGION XII (SOCCSKSARGEN)"` | Automatically corrected to `region = "Region XIII"` and `region_name = "REGION XIII (CARAGA)"` |
| **No national `"PHILIPPINES"` aggregate row in raw files** | Raw PSA fertilizer tables list only the 17 regions (`CAR` through `BARMM`) | Compute national totals as `sum(est_total_fertilizer_mt)` and national weighted rate as `sum(est_total_bags_50kg) / sum(area_applied_ha)` |
| **No `NCR` row** | Metro Manila has negligible commercial palay/corn cultivation and is excluded from PSA PPS/CPS fertilizer tables | Expect `17` regions rather than `18` |

---

## 7. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_crop_fertilizer.py` (v1) |
| Inspection script | `scripts/inspect_crop_fertilizer.py` (v1) |
| Input files | `data/PSA/Crop/Palay_Corn_Fertilizer/raw/*.csv` (2 files) |
| Normalization & enrichment | Pivots `Area Applied` (`ha`) and 6 fertilizer grades (`50-kg bags/ha`) into wide columns; fixes raw `"REGION XII (CARAGA)"` typo; computes `est_total_bags_50kg` and `est_total_fertilizer_mt` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Palay_Corn_Fertilizer\* -Algorithm MD5` |

---

## 8. POLICY DECISION SUPPORT APPLICATIONS

### 8.1 Fertilizer Price Shock Vulnerability & DA Fertilizer Voucher Targeting

**Decision problem.** During global urea and ammonia price spikes (such as `2021–2023`), regions with high `urea_bags_per_ha` dependency suffer sharp margin compression or under-application that depresses next-season yields.

**Tool output.** Regional Fertilizer Input Cost & Yield Elasticity Simulator linking `urea_bags_per_ha` and `est_total_fertilizer_mt` with `yield_mt_per_ha` (`subnational_palay_corn_1987_2026`) to size DA fertilizer discount vouchers by region.

**Primary user.** Department of Agriculture (DA) National Rice & Corn Programs, Fertilizer and Pesticide Authority (FPA), NEDA.

### 8.2 Balanced Fertilization & Soil Nutrient Efficiency Audit (`Urea` vs. `Complete`/`Ammophos`)

**Decision problem.** Over-reliance on straight nitrogen (`Urea` + `Ammosul`) relative to phosphorus and potassium (`Complete 14-14-14`, `Ammophos 16-20-0`) degrades paddy soil fertility and lowers nitrogen-use efficiency (`kg_fertilizer_per_mt_harvest`).

**Tool output.** Regional NPK Grade Balance & Nutrient Efficiency Scorecard tracking `urea_bags_per_ha / all_grades_bags_per_ha` alongside `yield_mt_per_ha` to guide DA Bureau of Soils and Water Management (BSWM) soil-test-based fertilizer recommendations.

**Primary user.** DA-BSWM, PhilRice, Agricultural Training Institute (ATI).

---

## 9. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional Palay and Corn Estimated Inorganic Fertilizer Use Panel Dataset (2003–2025)* [regional_palay_corn_fertilizer_2003_2025.parquet]. Derived from the Philippine Statistics Authority (PSA) OpenSTAT Crops Statistics Database. [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 10. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Consolidated PSA Palay and Corn Inorganic Fertilizer Use (`730 × 13`, `2003–2025`) with derived total bag and metric ton volumes into `output/Palay_Corn_Fertilizer/`. |

---