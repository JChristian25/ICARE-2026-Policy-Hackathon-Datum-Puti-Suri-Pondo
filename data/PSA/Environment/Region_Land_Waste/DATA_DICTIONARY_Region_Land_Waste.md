# REGIONAL SOLID WASTE & SUBNATIONAL LAND CLASSIFICATION SUITE (2008–2025)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Region_Land_Waste` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) OpenSTAT — Environment Statistics (sourced from DENR Environmental Management Bureau [EMB] and DENR Forest Management Bureau [FMB]) |
| **Coverage** | `2008–2025` (`18` annual waves, Solid Waste); `2021` (cross-sectional baseline, Land Classification) |
| **Unit of Observation** | `region` × `fiscal_year` (`Dataset A`); Geographic Unit (`National`, `Region`, `Province`) × `fiscal_year` (`Dataset B`) |
| **Dimensions** | `342 × 11` (`region_solid_waste_2008_2025`) and `91 × 17` (`subnational_land_classification_2021`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the two source tables differ in temporal scope (`2008–2025` annual regional panel vs. `2021` provincial/regional cross-section), they are distributed as **2 clean datasets** inside `output/Region_Land_Waste/` (each exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/Region_Land_Waste/`) | Source File | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `region_solid_waste_2008_2025` | `Number of Solid Waste Disposal Facilities by Region and Type- 2008 to 2025.csv` | `342 × 11` | `region` × `fiscal_year` (`2008–2025`) | Tracking RA 9003 solid waste compliance, MRF/landfill rollouts, and dumpsite closures |
| `subnational_land_classification_2021` | `Status of Land Classification by Region and by Province- 2021.csv` | `91 × 17` | `geo_name` (`National`, `Region`, `Province`) × `2021` | Forestland vs. Alienable & Disposable (A&D) land ratios, watershed/timberland shares |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`) and string dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `mrf_count`, `sanitary_landfill_count`, `forestland_total_ha`) |
| **Unit suffixes** | `*_count` = Number of physical solid waste facilities (`Int64`); `*_ha` = Land area in **hectares** (`Int64`, where `1 ha = 10,000 m² = 0.01 km²`) |
| **`<NA>` / `NaN**` | Missing, structurally inapplicable, or retired reporting category (e.g., `open_dump_count` and `controlled_dump_count` after DENR's post-2019 reclassification into `illegal_dumpsite_count`, or `forestland_fishpond_ha` in landlocked provinces). **Never** interpret `<NA>` across reporting regimes without reading Section 5(a) |

---

## 3. DATASET A: `region_solid_waste_2008_2025` (`342 rows × 11 columns`)

### 3.1 System & Geographic Identifiers (4 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized administrative region code (join-ready with PSA Education, Health, Poverty, and BLGF panels) | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"BARMM"` |
| `region_name` | String | Full PSA administrative region name (leading dots stripped) | `"PHILIPPINES"`, `"NATIONAL CAPITAL REGION (NCR)"`, etc. |
| `is_national_total` | `Int64` | Binary flag identifying the Philippines national summary row (`1` = National total, `0` = Regional row) | `0`, `1` |
| `fiscal_year` | `Int64` | Calendar reporting year (`2008` through `2025`) | `2008`–`2025` |

> **Aggregation Warning:** Always filter `is_national_total == 0` before summing facility counts across regions so the `"PHL"` summary row is not double-counted.

### 3.2 Solid Waste Disposal Facility Variables (7 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `open_dump_count` | `Open Dump` | `Int64` | Facilities | Number of **open dumpsites** (`673` nationally in `2008`, declining to `350` in `2015`; retired/reclassified to `<NA>` in `2020–2025` following RA 9003 closure enforcement). |
| `controlled_dump_count` | `Controlled Dump` | `Int64` | Facilities | Number of **controlled dumpsites** (`263` nationally in `2008`, `203` in `2015`; retired/reclassified to `<NA>` in `2020–2025`). |
| `illegal_dumpsite_count` | `Illegal Dumpsites` | `Int64` | Facilities | Number of **illegal dumpsites** tracked under DENR-EMB's updated compliance taxonomy (`<NA>` prior to taxonomy introduction; `233` nationally in `2020`, declining to `77` in `2025`). |
| `mrf_count` | `Materials Recovery Facility` | `Int64` | Facilities | Number of operational **Materials Recovery Facilities (MRFs)** established at barangay/municipal levels (`2,428` nationally in `2008` $\rightarrow$ `20,458` in `2025`, an `8.4×` expansion). |
| `sanitary_landfill_count` | `Sanitary Landfill` | `Int64` | Facilities | Number of operational **Sanitary Landfills (SLFs)** (`24` nationally in `2008` $\rightarrow$ `375` in `2025`, a `15.6×` expansion). |
| `compliant_facilities_count` | Derived (`mrf + slf`) | `Int64` | Facilities | Sum of RA 9003-compliant waste management facilities (`mrf_count + sanitary_landfill_count`; `20,833` nationally in `2025`). |
| `noncompliant_dumps_count` | Derived (`open + controlled + illegal`) | `Int64` | Facilities | Sum of active non-compliant disposal sites (`open_dump_count + controlled_dump_count + illegal_dumpsite_count`, treating `<NA>` as `0` within each reporting regime). |

---

## 4. DATASET B: `subnational_land_classification_2021` (`91 rows × 17 columns`)

### 4.1 System, Hierarchy & Geographic Identifiers (6 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Standardized parent administrative region code | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"BARMM"` |
| `geo_name` | String | Clean geographic unit name (National, Region, or Province) | e.g., `"Philippines"`, `"CAR"`, `"Abra"`, `"Apayao and Kalinga"` |
| `geo_level` | String | Administrative hierarchy tier (`"National"`, `"Region"`, or `"Province"`) | `"National"`, `"Region"`, `"Province"` |
| `is_national_total` | `Int64` | Binary flag identifying the Philippines national summary row (`1` = National total, `0` = Subnational) | `0`, `1` |
| `is_regional_total` | `Int64` | Binary flag identifying Regional summary rows (`1` = Region total, `0` = Other) | `0`, `1` |
| `fiscal_year` | `Int64` | Reference classification year (`2021`) | `2021` |

### 4.2 Land Classification Area Variables — in Hectares (11 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `total_land_area_ha` | `Total Land Area` | `Int64` | Hectares (`ha`) | **Total official land area** (`30,000,000 ha` nationally = `300,000 km²`). Equals `alienable_disposable_ha + forestland_total_ha` (up to `±1 ha` rounding). |
| `alienable_disposable_ha` | `Certified Alienable and Disposable Land` | `Int64` | Hectares (`ha`) | **Certified Alienable and Disposable (A&D) land**—public domain lands certified as not needed for forest purposes and open to private titling, agriculture, and urban settlement (`14,194,674 ha` = `47.32%` nationally). |
| `forestland_total_ha` | `Total Forestland` | `Int64` | Hectares (`ha`) | **Total Forestland**—public forest domain (`15,805,325 ha` = `52.68%` nationally). Equals `forestland_unclassified_ha + forestland_classified_ha`. |
| `forestland_unclassified_ha` | `Forestland (Total Unclassified)` | `Int64` | Hectares (`ha`) | Public forestland not yet delimited/classified by sub-use (`755,009 ha` nationally; `<NA>` where `0` or fully classified). |
| `forestland_classified_ha` | `Forestland (Total Classified)` | `Int64` | Hectares (`ha`) | **Classified Forestland** delimited into 6 statutory categories below (`15,050,316 ha` nationally). |
| `forestland_reserves_ha` | `Classifed Forestland (Established Forest Reserves)` | `Int64` | Hectares (`ha`) | **Established Forest Reserves** proclaimed for watershed protection and permanent forest production (`3,270,146 ha` nationally). |
| `forestland_timberland_ha` | `Classifed Forestland (Established Timberland)` | `Int64` | Hectares (`ha`) | **Established Timberland** designated for sustainable forestry and timber management (`10,056,020 ha` nationally—the largest forestland category). |
| `forestland_national_parks_ha` | `Classifed Forestland (National Parks GRBS/WA)` | `Int64` | Hectares (`ha`) | **National Parks, Game Refuge & Bird Sanctuaries, and Wilderness Areas (NIPAS/ENIPAS protected areas)** (`1,340,997 ha` nationally). |
| `forestland_military_naval_ha` | `Classifed Forestland (Military & Naval Reservation)` | `Int64` | Hectares (`ha`) | Forestlands reserved for AFP military and naval installations (`126,130 ha` nationally). |
| `forestland_civil_res_ha` | `Classifed Forestland (Civil Reservation)` | `Int64` | Hectares (`ha`) | Forestlands reserved for specific public/civil uses, ancestral/settlement reservations, or state universities (`165,946 ha` nationally). |
| `forestland_fishpond_ha` | `Classifed Forestland (Fishpond)` | `Int64` | Hectares (`ha`) | Mangrove/coastal forestlands under Fishpond Lease Agreements (FLAs) (`91,077 ha` nationally). |

---

## 5. UNITS, IDENTITIES & STRUCTURAL BREAKS

### 5.1 Accounting Identities

* **Land Partition Identity (`Dataset B`):**

$$\text{total\_land\_area\_ha} \approx \text{alienable\_disposable\_ha} + \text{forestland\_total\_ha}$$


$$\text{forestland\_total\_ha} = \text{forestland\_unclassified\_ha} + \text{forestland\_classified\_ha}$$


$$\text{forestland\_classified\_ha} = \sum (\text{reserves}, \text{timberland}, \text{national\_parks}, \text{military\_naval}, \text{civil\_res}, \text{fishpond})$$



*(Note: In PSA's published table, national `alienable_disposable_ha` [`14,194,674`] + `forestland_total_ha` [`15,805,325`] = `29,999,999 ha`, a `1 ha` rounding difference against `30,000,000 ha`.)*

### 5.2 Structural Breaks & Reporting Nuances

**(a) DENR-EMB Solid Waste Taxonomy Shift (`2008–2019` vs. `2020–2025`).** Under Republic Act No. 9003 (*Ecological Solid Waste Management Act*), DENR-EMB tracked `Open Dump` and `Controlled Dump` sites during the closure transition (`2008–2019`), then retired those two columns (`<NA>` from `2020` onward) once all remaining open/controlled dumps were legally reclassified as `Illegal Dumpsites` (`illegal_dumpsite_count`). When analyzing longitudinal non-compliant sites across `2008–2025`, use `noncompliant_dumps_count` rather than any single dumpsite column alone.

**(b) Composite Province Rows in `subnational_land_classification_2021`.** Because statutory land classification boundaries in DENR-FMB cadastral records predate certain provincial splits, `Dataset B` reports combined pairs for historical cadastral provinces—most notably `"Apayao and Kalinga"` (`CAR`), `"Lanao del Norte"` / `"Lanao del Sur"`, and `"Maguindanao"` (prior to the `2023` Maguindanao split). Keep this in mind when joining `Dataset B` to `2023` provincial poverty or BLGF LGU tables.

**(c) Missing Cells (`..` $\rightarrow$ `<NA>`) in Land Sub-Categories.** In `Dataset B`, `<NA>` in sub-categories (such as `forestland_fishpond_ha` in landlocked `CAR` provinces or `forestland_unclassified_ha` in provinces where 100% of forestland is classified) represents `0` or not applicable.

---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(region, fiscal_year)`
* **Primary key (`Dataset B`):** `(region, geo_name, geo_level, fiscal_year)`

```python
import pandas as pd

waste = pd.read_parquet("output/Region_Land_Waste/region_solid_waste_2008_2025.parquet")
land = pd.read_parquet("output/Region_Land_Waste/subnational_land_classification_2021.parquet")

# 1. Regional Solid Waste Compliance Rate in 2025 (Compliant Facilities Share)
w_2025 = waste[(waste["is_national_total"] == 0) & (waste["fiscal_year"] == 2025)].copy()
w_2025["total_sites"] = w_2025["compliant_facilities_count"] + w_2025["noncompliant_dumps_count"]
w_2025["compliance_rate_pct"] = (
    w_2025["compliant_facilities_count"] / w_2025["total_sites"] * 100
).round(2)

# 2. Provincial Forestland Share & Protected Area Ratio (2021)
prov_land = land[land["geo_level"] == "Province"].copy()
prov_land["forestland_share_pct"] = (
    prov_land["forestland_total_ha"] / prov_land["total_land_area_ha"] * 100
).round(2)
prov_land["protected_area_share_pct"] = (
    prov_land["forestland_national_parks_ha"].fillna(0) / prov_land["total_land_area_ha"] * 100
).round(2)

```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National & Regional summary rows** | `is_national_total == 1` (`Dataset A & B`) and `is_regional_total == 1` (`Dataset B`) coexist with sub-units | Filter `is_national_total == 0` (and `geo_level == "Province"` in `Dataset B`) before aggregating |
| **Dumpsite column regime break (`2020`)** | `open_dump_count` and `controlled_dump_count` become `<NA>` from `2020` onward as DENR switched to `illegal_dumpsite_count` | Use `noncompliant_dumps_count` for continuous `2008–2025` non-compliance tracking |
| **Combined `"Apayao and Kalinga"` row** | DENR-FMB land classification reports Apayao and Kalinga as a single combined cadastral unit (`704,764 ha`) | Aggregate Apayao + Kalinga in BLGF/PSA provincial tables before joining on `geo_name` |
| **Spelling preserved from PSA (`Classifed`)** | Raw PSA headers spelled `"Classifed Forestland"` without the second `i`; canonical column names standardize to `forestland_*_ha` | Use canonical column names (`forestland_classified_ha`, etc.) in code |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_env_land_waste.py` (v1) |
| Inspection script | `scripts/inspect_env_land_waste.py` (v1) |
| Input files | `data/PSA/Environment/Region_Land_Waste/raw/*.csv` (2 files) |
| Region standardization | Maps PSA region strings (`..NATIONAL CAPITAL REGION (NCR)`, `..MIMAROPA REGION`, etc.) to standard codes (`NCR`, `MIMAROPA`, `Region I`–`XIII`, `BARMM`) |
| Missing-value parsing | Converts `".."`, `"-"`, `""` to `<NA>`; stores all facility counts, areas (`ha`), and flags as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Region_Land_Waste\* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 RA 9003 Solid Waste Compliance & Sanitary Landfill Capacity Tracker

**Decision problem.** Despite nationwide closure of open and controlled dumpsites under RA 9003, `77` illegal dumpsites still operated in `2025`, and several regions rely on small barangay MRFs without adequate Sanitary Landfill (`sanitary_landfill_count`) disposal capacity.

**Tool output.** Regional solid waste compliance scorecard combining `region_solid_waste_2008_2025` (`compliant_facilities_count` vs. `illegal_dumpsite_count`) with LGU environmental/general public services spending (`BLGF SRE`) to flag regions needing cluster SLF financing.

**Primary user.** DENR Environmental Management Bureau (EMB), National Solid Waste Management Commission (NSWMC), DILG.

### 9.2 Forestland Fiscal Equity & National Tax Allotment (NTA) Land-Area Distortion Monitor

**Decision problem.** Under the Local Government Code, 25% of a province's National Tax Allotment (`BLGF ARI`) is allocated by total land area (`total_land_area_ha`), yet provinces with `> 75%` public `forestland_total_ha` (e.g., Cordillera, Palawan, Sierra Madre provinces) cannot tax or commercially develop those watershed lands—creating a fiscal-conservation mismatch.

**Tool output.** Provincial **Conservation-Fiscal Burden Index** pairing `forestland_share_pct` and `forestland_national_parks_ha` against `BLGF ARI` real property tax capacity and `BLGF ENRD` national wealth shares to design Ecological Fiscal Transfers (EFT).

**Primary user.** DBM, DENR Forest Management Bureau (FMB), League of Provinces of the Philippines (LPP).

### 9.3 Watershed Protection, Disaster Exposure & LDRRMF Allocation Optimizer

**Decision problem.** Provinces with large shares of unclassified forestland (`forestland_unclassified_ha`) or degraded timberlands face heightened landslide and flash-flood risks during typhoons.

**Tool output.** Vulnerability overlay matching `forestland_unclassified_ha` and `alienable_disposable_ha` against LGU Disaster Risk Reduction and Management Fund (`lgu_ldrrmf_2018_2025`) mitigation spending (`70%` prevention/mitigation fund) to prioritize reforestation and slope-stabilization grants.

**Primary user.** DENR-FMB, National Disaster Risk Reduction and Management Council (NDRRMC), Climate Change Commission (CCC).

---

## 10. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Regional Solid Waste Disposal Facilities (2008–2025) and Subnational Land Classification (2021) Panel Datasets* [region_solid_waste_2008_2025.parquet; subnational_land_classification_2021.parquet]. Derived from the Philippine Statistics Authority (PSA) OpenSTAT Environment Database (DENR-EMB & DENR-FMB). [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Environment solid waste (`342 × 11`, `2008–2025`) and land classification (`91 × 17`, `2021`) tables into `output/Region_Land_Waste/`. |

---