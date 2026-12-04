# STATION-LEVEL AIR & WATER QUALITY MONITORING SUITE (2010–2025)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `Station_Air_Water_Quality` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Compendium of Philippine Environment Statistics (CPES), sourced from the Laguna Lake Development Authority (LLDA) and DENR Environmental Management Bureau (EMB) |
| **Coverage** | `2014–2025` (`12` annual waves, Laguna de Bay & Major Tributaries); `2010–2024` (`15` annual waves, Ambient Air Quality Stations) |
| **Unit of Observation** | `water_body_group` × `station_name` × `substance` × `fiscal_year` (`Dataset A`); `region` × `station_name` × `pollutant_code` × `fiscal_year` (`Dataset B`) |
| **Dimensions** | `1,464 × 6` (`laguna_lake_water_quality_2014_2025`) and `1,200 × 8` (`station_air_pollutants_2010_2024`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the two station-level monitoring tables cover distinct environmental media (freshwater nutrient concentrations in Laguna de Bay vs. ambient air criteria pollutants across regional airshed stations), geographic networks, and reporting horizons, they are distributed as **2 normalized longitudinal panels** inside `output/Station_Air_Water_Quality/` (each exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/Station_Air_Water_Quality/`) | Source File | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `laguna_lake_water_quality_2014_2025` | `Concentration Level of Substances In Laguna de Bay and Its Major Tributaries by Station.csv` | `1,464 × 6` | `water_body_group` × `station_name` × `substance` × `fiscal_year` (`2014–2025`) | Tracking eutrophication (`Nitrate` & `Phosphate`) across Laguna de Bay lake stations vs. tributary river mouths |
| `station_air_pollutants_2010_2024` | `Concentration Levels of Pollutants.csv` | `1,200 × 8` | `region` × `station_name` × `pollutant_code` × `fiscal_year` (`2010–2024`) | Station-level ambient air quality (`CO`, `NO2`, `O3`, `SO2`) across Metro Manila (`NCR`) and regional urban centers |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `concentration_value`, `pollutant_code`, `water_body_group`, `footnote_flag`) |
| **Unit conventions** | **Laguna Lake (`Dataset A`):** Annual mean concentration in **milligrams per liter (`mg/L`)** (`1 mg/L = 1 ppm` in freshwater); **Ambient Air (`Dataset B`):** Recorded in `unit` (`"parts per million"` for `CO`; `"micrograms per normal cubic meter"` [$\mu\text{g/Ncm}$] for `NO2`, `O3`, and `SO2`) |
| **`footnote_flag`** | Preserves non-numeric PSA/DENR-EMB cell annotations (such as `"a/"` indicating stations not yet operational, under calibration, or superseded before DOAS/automated station commissioning) |
| **`<NA>` / `NaN**` | Missing, unmonitored, or pre-commissioning station-year observation (denoted `.`, `..`, `...`, or `a/` in raw PSA exports). **Never** impute `<NA>` as `0.0` (zero concentration) |

---

## 3. DATASET A: `laguna_lake_water_quality_2014_2025` (`1,464 rows × 6 columns`)

### 3.1 Water Body, Station & Nutrient Concentration Columns (6 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `water_body_group` | Section Header in `Station` | String | Group Name | Distinguishes main lake monitoring stations (`"LAGUNA DE BAY"`) from inflowing river mouth stations (`"MAJOR TRIBUTARIES"`) |
| `station_name` | `Station` | String | Station ID & Name | Clean LLDA water quality monitoring station identifier and location (leading `..` stripped; e.g., `"Stn I - West Bay"`, `"Stn V - West Bay near Pasig River"`, `"Stn. XIII (Taytay)"`) |
| `substance` | `Substance` | String | Nutrient Parameter | Dissolved eutrophication nutrient monitored by LLDA: `"Nitrate"` ($\text{NO}_3^-\text{-N}$) or `"Phosphate"` ($\text{PO}_4^{3-}\text{-P}$), measured in **`mg/L`** |
| `fiscal_year` | Column Header Year | `Int64` | Year | Calendar monitoring year (`2014` through `2025`) |
| `concentration_value` | Cell Value | `float64` | `mg/L` | Annual average concentration of `substance` at `station_name` in milligrams per liter (`mg/L`) |
| `footnote_flag` | Cell Annotation | String | Flag / `<NA>` | Preserves any non-numeric footnote marker if present (`<NA>` when numeric or standard missing) |

> **Regulatory Reference Benchmark (DENR DAO 2016-08 & DAO 2021-19):** Laguna de Bay is classified as **Class C** water (for fishery propagation, recreation, and agriculture/irrigation). Under **DENR Administrative Order (DAO) No. 2016-08**, the Class C Water Quality Guideline (WQG) for **Nitrate** is **$\le 7.0\text{ mg/L}$**. For **Phosphate**, the Class C WQG was **$\le 0.5\text{ mg/L}$** (ambient WQG under DAO 2016-08, updated to **$\le 0.025\text{ mg/L}$** for lakes/reservoirs or evaluated alongside DAO 2021-19 effluent standards). Tributary inflows exceeding these thresholds drive algal blooms and fish kills in West and Central Bay.

---

## 4. DATASET B: `station_air_pollutants_2010_2024` (`1,200 rows × 8 columns`)

### 4.1 Geographic, Station & Criteria Pollutant Columns (8 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `region` | Inferred from `Station` | String | Region Code | Standardized PSA administrative region code inferred from station municipality/province (`"NCR"` [6 stations], `"Region III"` [3], `"Region I"` [2], `"Region IV-A"` [2], `"CAR"` [1], `"Region IX"` [1], `"Region XI"` [1], `"Region XII"` [1], `"Region XIII"` [1], `"Unspecified"` [2]) |
| `station_name` | `Station` | String | Monitoring Site | Clean DENR-EMB air quality monitoring station location (trailing `**` footnote markers stripped; e.g., `"NAMRIA Compound, Lawton Avenue, Taguig City"`, `"DLSU, 2401 Taft Ave., Manila"`, `"Plaza Garden, Lower Session, Baguio City"`) |
| `pollutant` | `Pollutant` (prefix) | String | Pollutant Name | Full criteria pollutant name (`"Carbon Monoxide (CO)"`, `"Nitrogen Dioxide (NO2)"`, `"Ozone (O3)"`, `"Sulfur Dioxide (SO2)"`) |
| `pollutant_code` | Derived | String | Chemical Symbol | Standardized chemical formula (`"CO"`, `"NO2"`, `"O3"`, `"SO2"`) |
| `unit` | `Pollutant` (suffix) | String | Concentration Unit | `"parts per million"` (`ppm`) for `CO`; `"micrograms per normal cubic meter"` ($\mu\text{g/Ncm}$) for `NO2`, `O3`, and `SO2` |
| `fiscal_year` | Column Header Year | `Int64` | Year | Calendar monitoring year (`2010` through `2024`) |
| `concentration_value` | Cell Value | `float64` | See `unit` | Annual ambient concentration recorded at `station_name` (`<NA>` when unmonitored or flagged) |
| `footnote_flag` | Cell Annotation | String | Flag / `<NA>` | Preserves raw DENR-EMB footnote codes such as `"a/"` (e.g., pre-commissioning years prior to `2020` for continuous DOAS stations at NAMRIA Taguig and Manila Observatory) |

> **Regulatory Reference Benchmark (RA 8749 / DENR DAO 2000-81):** Under the Philippine Clean Air Act of 1999 (RA 8749) and **DENR DAO No. 2000-81**, National Ambient Air Quality Guideline Values (NAAQGV) set annual arithmetic mean limits of **$150\ \mu\text{g/Ncm}$ for $\text{NO}_2$** and **$80\ \mu\text{g/Ncm}$ for $\text{SO}_2$** (and 8-hour/1-hour short-term limits for $\text{O}_3$ and $\text{CO}$).

---

## 5. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(water_body_group, station_name, substance, fiscal_year)`
* **Primary key (`Dataset B`):** `(region, station_name, pollutant_code, fiscal_year)`

```python
import pandas as pd

laguna = pd.read_parquet("output/Station_Air_Water_Quality/laguna_lake_water_quality_2014_2025.parquet")
air = pd.read_parquet("output/Station_Air_Water_Quality/station_air_pollutants_2010_2024.parquet")

# 1. Compare Mean Nitrate & Phosphate in Laguna de Bay Main Lake vs. Major Tributaries (2014-2025)
lake_summary = (
    laguna.dropna(subset=["concentration_value"])
    .groupby(["water_body_group", "substance", "fiscal_year"], as_index=False)["concentration_value"]
    .mean()
    .rename(columns={"concentration_value": "mean_mg_l"})
)

# 2. Aggregate Station Air Pollutants to Regional Annual Mean (e.g., NCR vs. Outside NCR)
reg_air = (
    air[air["region"] != "Unspecified"]
    .dropna(subset=["concentration_value"])
    .groupby(["region", "pollutant_code", "unit", "fiscal_year"], as_index=False)["concentration_value"]
    .mean()
    .rename(columns={"concentration_value": "regional_mean_conc"})
)

```

---

## 6. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Sparse station-year panels (`<NA>`)** | Continuous ambient air stations (`Dataset B`) and tributary stations (`Dataset A`) were commissioned, relocated, or upgraded across different years (`a/`, `..`, `...`) | Check sample coverage (`notna().sum()`) per station before computing multi-year trend slopes |
| **Different units across pollutants in `Dataset B**` | `CO` is measured in `parts per million`, while `NO2`, `O3`, and `SO2` are in `micrograms per normal cubic meter` | Always group or filter by `(pollutant_code, unit)`—never average across different pollutants |
| **Unbalanced station counts per region in `Dataset B**` | `NCR` has `6` monitoring stations while provincial regions have `1–3` stations (and `2` stations have `"Unspecified"` region due to generic site names) | Weight or inspect individual station series (`station_name`) rather than treating a single provincial station as a full-region population average |
| **Section banner rows removed in `Dataset A**` | Pure section-header rows (`LAGUNA DE BAY`, `MAJOR TRIBUTARIES` with `.` across all years) were converted into the `water_body_group` column | Every row in `Dataset A` represents a concrete monitoring station (`station_name`) |

---

## 7. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_env_station_quality.py` (v1) |
| Inspection script | `scripts/inspect_env_station_quality.py` (v1) |
| Input files | `data/PSA/Environment/Station_Air_Water_Quality/raw/*.csv` (2 files) |
| Hierarchy & metadata extraction | Extracts `water_body_group` from unindented headers in `Dataset A`; parses `pollutant`, `pollutant_code`, `unit`, `footnote_flag`, and standardized `region` codes from station addresses in `Dataset B` |
| Missing-value parsing | Converts `"."`, `".."`, `"..."`, and footnote codes (`"a/"`) to `NaN` in `concentration_value` while preserving `"a/"` in `footnote_flag` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\Station_Air_Water_Quality\* -Algorithm MD5` |

---

## 8. POLICY DECISION SUPPORT APPLICATIONS

### 8.1 Laguna de Bay Nutrient Loading & Tributary Pollution Hotspot Ranking

**Decision problem.** Over 16 million residents and thousands of industrial/agricultural establishments surround the Laguna de Bay watershed (`NCR`, `Region IV-A`), discharging nitrogen and phosphorus through tributary rivers (`MAJOR TRIBUTARIES`) into the main lake (`LAGUNA DE BAY`).

**Tool output.** Tributary-vs.-Lake Nutrient Divergence Dashboard (`laguna_lake_water_quality_2014_2025`) identifying which sub-basins breach DENR Class C `Nitrate` and `Phosphate` thresholds so LLDA and surrounding LGUs (`BLGF SRE` environmental budgets) can target sewerage and septage investments.

**Primary user.** Laguna Lake Development Authority (LLDA), DENR-EMB, Metro Manila & CALABARZON LGUs.

### 8.2 Urban Airshed Health Burden & Respiratory Morbidity Overlay (`Health` + `Air Quality`)

**Decision problem.** Elevated ambient `NO2`, `O3`, and `SO2` in high-density corridors (Taft Ave. Manila, EDSA Quezon City, Taguig, Valenzuela, Baguio, San Fernando Pampanga) exacerbate asthma, COPD, and cardiovascular hospitalizations.

**Tool output.** Regional Urban Air Quality & Health Risk Monitor joining `station_air_pollutants_2010_2024` (`region`, `pollutant_code`) with `ncr_air_pollutants_share_2009_2024` and PSA/DOH Health morbidity datasets to evaluate Clean Air Act airshed compliance.

**Primary user.** DENR-EMB Air Quality Management Section, Department of Health (DOH), MMDA, DOTr.

### 8.3 Ambient Monitoring Network Coverage & Capital Outlay Gap Audit

**Decision problem.** Several regions (`Region II`, `Region V`, `Region VI`, `Region VII`, `Region VIII`, `Region X`, `MIMAROPA`, `BARMM`) lack continuous multi-pollutant station coverage in the national PSA reporting table, limiting evidence-based local air quality management.

**Tool output.** Airshed Monitoring Equity Map contrasting regional urban population/industrial density against active station-years in `station_air_pollutants_2010_2024` to guide DENR-EMB station expansion budgets.

**Primary user.** DENR-EMB, DBM, NEDA.

---

## 9. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *Station-Level Laguna de Bay Water Quality (2014–2025) and Ambient Air Pollutant Concentrations (2010–2024) Panel Datasets* [laguna_lake_water_quality_2014_2025.parquet; station_air_pollutants_2010_2024.parquet]. Derived from the Philippine Statistics Authority (PSA) Compendium of Philippine Environment Statistics (LLDA & DENR-EMB). [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 10. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA Laguna de Bay Water Quality (`1,464 × 6`, `2014–2025`) and Station Ambient Air Pollutants (`1,200 × 8`, `2010–2024`) into `output/Station_Air_Water_Quality/`. |

---