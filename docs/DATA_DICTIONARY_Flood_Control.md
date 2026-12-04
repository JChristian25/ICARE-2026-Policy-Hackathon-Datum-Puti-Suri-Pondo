# BETTERGOV FLOOD CONTROL PROJECTS SUITE (2018–2025)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `BetterGov_Flood_Control` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Department of Public Works and Highways (DPWH) ArcGIS Geospatial Service (`dpwh_view`), mirrored & structured by **BetterGov.PH** (`CC0 1.0 Universal`) |
| **Coverage** | `2018–2025` (`8` infrastructure budget years across `16` regions, `98` provincial/city units, `1,197` municipalities/cities, `252` legislative districts, and `203` implementing offices) |
| **Unit of Observation** | Individual flood-control project component (`object_id` / `global_id`, `Dataset A`); `region` × `fiscal_year` (`Dataset B`) |
| **Dimensions** | `9,855 rows × 36 columns` (`bettergov_flood_control_projects`) and `89 rows × 6 columns` (`bettergov_flood_control_region_panel`) |
| **License** | Public Domain (`CC0 1.0 Universal` — BetterGov.PH / DPWH). Cite source in all hackathon outputs. |

---

## 1. FILE DISTRIBUTION

The raw Esri ArcGIS FeatureSet export (`flood_control.json`, `17.2 MB`, `9,855` features across `33` attribute fields + Web Mercator `WKID 3857` point geometry) has been unpacked, decoded from Esri epoch-millisecond timestamps, standardized to `snake_case`, normalized on `region`, and exported inside `output/BetterGov_Flood_Control/` as **2 relational datasets** (each available in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/BetterGov_Flood_Control/`) | Formats | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `bettergov_flood_control_projects` | `.parquet`, `.csv`, `.xlsx` | `9,855 × 36` | Individual flood-control project component (`global_id` / `object_id`) | ABC-to-contract discount audits (`abc` vs. `contract_cost`), schedule variance (`completion_date_actual` vs. `completion_date_original`), legislative-district & municipal targeting, and direct joins to `dpwh_contracts_2016_2026` via `contract_id` |
| `bettergov_flood_control_region_panel` | `.parquet`, `.csv`, `.xlsx` | `89 × 6` | `region` × `fiscal_year` (`2018–2025`) | Regional longitudinal benchmarking against BLGF `LDRRMF`/`SRE`, PSA `SAE` poverty, and climate/disaster panels |

Parquet preserves nullable integer (`Int64`), string (`string`), and floating-point (`float64`) dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `fiscal_year`, `contract_id`, `abc`, `contract_cost`, `completion_date_original`, `completion_date_actual`) |
| **Currency units** | `abc` and `contract_cost` are in exact **Nominal Philippine Pesos (`PhP`)** (`total_cost_b_php` in `Dataset B` is in Billions of PhP) |
| **Date formats** | Decoded Esri `esriFieldTypeDate` fields (`completion_date_original`, `creation_date`, `edit_date`) are formatted as ISO `YYYY-MM-DD`; upstream string date columns (`completion_date_actual`, `start_date`) preserve their cleaned portal strings (`YYYY-MM-DD` and `MM/DD/YYYY` respectively) |
| **Binary flags (`Int64`)** | `has_valid_coords` (`1` = WGS84 coordinate falls inside Philippine bounding box `4°N–22°N, 116°E–128°E`, `0` = Quantized/grid coordinate outside box) |

---

## 3. DATASET A: `bettergov_flood_control_projects` (`9,855 rows × 36 columns`)

### 3.1 Project, Contract & Asset Classification Identifiers (9 columns)

| Canonical code | Raw Esri Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `object_id` | `ObjectId` | `int64` | Esri ArcGIS sequential object primary key (`1` to `9,855`) | `1`–`9855` |
| `global_id` | `GlobalID` | `string` | Globally unique UUID for each project component row (`9,855` distinct UUIDs) | e.g., `"79e8be69-90ab-488d-bf10-9204d41338ab"` |
| `project_id` | `ProjectID` | `string` | DPWH MyProject / Multi-Year Obligational Authority (`MYOA`) project identifier (`9,827` unique projects; multi-component projects share a `project_id`) | e.g., `"P00824759LZ"` |
| `project_component_id` | `ProjectComponentID` | `string` | Project component identifier (`project_id` + `-CW1` / `-CW2` suffix; `9,827` unique values) | e.g., `"P00824759LZ-CW1"` |
| `contract_id` | `ContractID` | `string` | Official DPWH contract ID (`9,698` unique IDs; join key to `dpwh_contracts_2016_2026.contract_id`) | e.g., `"24EG0058"` |
| `project_description` | `ProjectDescription` | `string` | Official project title describing river/waterway, barangay, and municipality (`9,713` unique descriptions) | e.g., `"Construction of Babuyan River Flood Control Strucure Downstream..."` |
| `project_component_description` | `ProjectComponentDescription` | `string` | Specific engineering scope for the civil works component (`9,721` unique descriptions) | e.g., `"Construction of Flood Mitigation Structure - Construction of..."` |
| `typeof_work` | `TypeofWork` | `string` | Standardized flood-control engineering work classification (`18` distinct categories) | e.g., `"Construction of Flood Mitigation Structure"`, `"Construction of Drainage Structure"`, `"Construction of Revetment"` |
| `infra_type` | `InfraType` | `string` | High-level DPWH infrastructure asset class (`100%` populated as `"Flood Control Structures"`) | `"Flood Control Structures"` |
| `program` | `Program` | `string` | Upstream Esri attribute field (`100%` null across all `9,855` rows) | `<NA>` |

### 3.2 Geographic, Legislative District & Implementing Office Identifiers (9 columns)

| Canonical code | Raw Esri Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `region_raw` | `Region` | `string` | Unnormalized Esri region label (`16` distinct values) | e.g., `"Region IV-B"`, `"National Capital Region"`, `"Region III"` |
| `region` | `Region` (normalized) | `string` | Standardized administrative region code join-ready with BLGF, PSA, and `BetterGov_DPWH` (`Region IV-B` mapped to `"MIMAROPA"`) | `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"` (`16` regions; `BARMM` and `NIR` do not appear separately in this extract) |
| `province` | `Province` | `string` | Province or highly urbanized city (`98` distinct geographic units) | e.g., `"PALAWAN"`, `"BULACAN"`, `"PAMPANGA"`, `"METRO MANILA"` |
| `municipality` | `Municipality` | `string` | City or municipality name with province qualifier (`1,197` unique values; `6.76%` null for province-wide/regional river basin works) | e.g., `"PUERTO PRINCESA CITY (CAPITAL) (PALAWAN)"` |
| `legislative_district` | `LegislativeDistrict` | `string` | Congressional legislative district (`252` distinct districts) | e.g., `"PALAWAN (THIRD LEGISLATIVE DISTRICT)"` |
| `implementing_office` | `ImplementingOffice` | `string` | Executing DPWH office (`203` offices, including DEOs, Regional Offices, and UPMOs) | e.g., `"Palawan 3rd District Engineering Office"` |
| `district_engineering_office` | `DistrictEngineeringOffice` | `string` | Associated DPWH District Engineering Office (`199` distinct DEOs) | e.g., `"Palawan 3rd District Engineering Office"` |
| `contractor` | `Contractor` | `string` | Winning contractor or joint venture name (`2,409` unique entities; does not include trailing PCAB number) | e.g., `"AZARRAGA CONSTRUCTION"` |

### 3.3 Budget, Contract Cost & Schedule Telemetry (10 columns)

| Canonical code | Raw Esri Field | Data Type | Units / Format | Description |
| --- | --- | --- | --- | --- |
| `infra_year` | `InfraYear` | `int64` | Year | Raw infrastructure program year (`2018`–`2025`) |
| `fiscal_year` | Derived from `InfraYear` | `Int64` | Year | Standardized `Int64` fiscal year key (`2018`–`2025`) |
| `funding_year` | `FundingYear` | `string` | Year String | GAA funding source year string (`2018`–`2025`) |
| `abc` | `ABC` | `float64` | PhP | **Approved Budget for the Contract (`ABC`)** in exact Philippine Pesos (`4,807` distinct values) |
| `abc_string` | `ABC_String` | `string` | PhP String | Raw text representation of `ABC` from Esri feed |
| `contract_cost` | `ContractCost` | `float64` | PhP | **Awarded Contract Cost** in exact Philippine Pesos (`7,999` distinct values; cumulative total **`₱563.28 Billion`** across `2018–2025`) |
| `contract_cost_string` | `ContractCost_String` | `string` | PhP String | Raw text representation of `ContractCost` from Esri feed |
| `start_date` | `StartDate` | `string` | `MM/DD/YYYY` | Contract start / effectivity date (`100%` non-null) |
| `completion_date_original` | `CompletionDateOriginal` | `string` | `YYYY-MM-DD` | Target completion date per original contract schedule (`99.96%` non-null; decoded from Esri epoch ms) |
| `completion_date_actual` | `CompletionDateActual` | `string` | `YYYY-MM-DD` | Actual recorded completion date (`100%` non-null) |
| `completion_year` | `CompletionYear` | `int64` | Year | Calendar year of project completion (`4` distinct years) |

### 3.4 Spatial Coordinates & Esri Audit Metadata (7 columns)

| Canonical code | Raw Esri Field | Data Type | Units / Format | Description |
| --- | --- | --- | --- | --- |
| `longitude` | `geometry.x` (transformed) | `float64` | Degrees | Transformed longitude (`55` distinct snapped grid values from quantized Esri `transform`) |
| `latitude` | `geometry.y` (transformed) | `float64` | Degrees | Transformed latitude (`78` distinct snapped grid values; see Section 6 note on Esri quantized coordinates) |
| `has_valid_coords` | Derived | `Int64` | Flag (`0/1`) | Bounding-box check (`0` across rows because upstream Esri `transform` stores coarse quantized tile coordinates rather than exact GPS points) |
| `creation_date` | `CreationDate` | `string` | `YYYY-MM-DD` | Feature service snapshot creation date (`2025-08-04`) |
| `creator` | `Creator` | `string` | Username | ArcGIS feature service publisher (`"dpwh_view"`) |
| `edit_date` | `EditDate` | `string` | `YYYY-MM-DD` | Last ArcGIS feature edit date (`2025-08-04`) |
| `editor` | `Editor` | `string` | Username | ArcGIS editor account (`"dpwh_view"`) |

---

## 4. DATASET B: `bettergov_flood_control_region_panel` (`89 rows × 6 columns`)

Aggregated `region` × `fiscal_year` longitudinal panel (`16` regions across `2018–2025` = `89` active region-year cells) for cross-panel regressions:

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `region` | `string` | — | Standardized region code (`NCR`, `CAR`, `Region I`–`Region XIII`, `MIMAROPA`) |
| `fiscal_year` | `Int64` | Year | Infrastructure budget year (`2018`–`2025`) |
| `project_count` | `int64` | Projects | Number of flood-control project components in `region`-`fiscal_year` |
| `geotagged_projects` | `Int64` | Projects | Count of projects passing exact GPS bounding-box validation (`0`; see Section 6) |
| `total_cost_php` | `float64` | PhP | Sum of `contract_cost` across all flood-control projects in `region`-`fiscal_year` |
| `median_cost_php` | `float64` | PhP | Median `contract_cost` per project component in `region`-`fiscal_year` |

---

## 5. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `global_id` (or `object_id`)
* **Contract join key (`Dataset A` $\leftrightarrow$ `dpwh_contracts_2016_2026`):** `contract_id` (enriches flood-control records with exact GPS coordinates `latitude`/`longitude`, `pcab_license_no`, `status`, and `progress_pct`)
* **Primary key (`Dataset B`):** `(region, fiscal_year)`

```python
import pandas as pd

fc = pd.read_parquet("output/BetterGov_Flood_Control/bettergov_flood_control_projects.parquet")
dpwh = pd.read_parquet("output/BetterGov_DPWH/dpwh_contracts_2016_2026.parquet")

# 1. Enrich Flood Control projects with exact GPS coordinates & PCAB license from DPWH Contracts
fc_geo = fc.merge(
    dpwh[["contract_id", "latitude", "longitude", "has_valid_coords", "pcab_license_no", "status", "progress_pct"]],
    on="contract_id",
    how="left",
    suffixes=("_esri", "_dpwh"),
)

# 2. Compute ABC-to-Contract Bid Discount (%) and Schedule Slippage (Days)
fc["bid_discount_pct"] = ((fc["abc"] - fc["contract_cost"]) / fc["abc"] * 100).round(3)
fc["schedule_slip_days"] = (
    pd.to_datetime(fc["completion_date_actual"], errors="coerce")
    - pd.to_datetime(fc["completion_date_original"], errors="coerce")
).dt.days

```

---

## 6. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Quantized Esri `transform` coordinates (`has_valid_coords == 0`)** | The upstream ArcGIS `dpwh_view` export serialized quantized tile coordinates (`55` unique X / `78` unique Y grid values, yielding latitudes around `84.1°N`) rather than exact project GPS points | Join `bettergov_flood_control_projects` to `dpwh_contracts_2016_2026` on `contract_id` to retrieve exact WGS84 `latitude` and `longitude`, or aggregate spatially via `municipality`, `province`, and `legislative_district` |
| **Multi-component contracts (`project_id` vs. `contract_id`)** | `9,855` rows span `9,827` unique `project_id`s and `9,698` unique `contract_id`s because multi-phase civil works (`-CW1`, `-CW2`) appear as separate rows | Sum `contract_cost` across all `9,855` rows for total component cost (`₱563.28B`), or deduplicate by `contract_id` when comparing contract counts against `dpwh_contracts_2016_2026` |
| **Mixed date formats (`YYYY-MM-DD` vs. `MM/DD/YYYY`)** | `completion_date_original` is formatted `YYYY-MM-DD`, whereas `start_date` is formatted `MM/DD/YYYY` | Parse `start_date` with `pd.to_datetime(df["start_date"], format="%m/%d/%Y", errors="coerce")` before computing contract duration |
| **Concentration in `2021–2024` (`99.2%` of records)** | Only `7`, `3`, `36`, and `35` rows appear in `2018`, `2019`, `2020`, and `2025` respectively; `9,774` rows (`99.2%`) are from `2021–2024` (`₱557.99B`) | Use `dpwh_contracts_2016_2026` (`infra_sector == "Flood Control & Drainage"`, `33,866` contracts) for full `2016–2025` longitudinal coverage, and use `bettergov_flood_control_projects` for `ABC` bid discounts, `legislative_district` breakdowns, and `completion_date_original` vs. `completion_date_actual` slippage |

---

## 7. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_bettergov_flood_control.py` (v1) |
| Inspection script | `scripts/inspect_bettergov_flood_control.py` (v1) |
| Input file | `data/BetterGov/Flood_Control/raw/flood_control.json` (`17.2 MB`, `9,855` features) |
| Normalization & enrichment | Unpacks Esri FeatureSet `features` (`attributes` + `geometry`), decodes Esri epoch-ms timestamps (`completion_date_original`, `creation_date`, `edit_date`), normalizes `region`, and generates `bettergov_flood_control_region_panel` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\BetterGov_Flood_Control\* -Algorithm MD5` |

---

## 8. POLICY DECISION SUPPORT APPLICATIONS

### 8.1 Flood-Control Bid Competitiveness (`ABC` vs. `ContractCost`) & District Concentration Audit

**Decision problem.** Near-zero bid discounts (`contract_cost ≈ abc`, e.g., `₱17,961,569` vs. `₱17,963,475` = `0.01%` discount) repeated across specific `legislative_district`s or `district_engineering_office`s indicate weak bidding competition or pre-aligned cost estimates.

**Tool output.** Legislative District & DEO Bid-Discount Anomaly Scorecard ranking all `252` congressional districts and `203` implementing offices by median `(abc - contract_cost) / abc`, contractor concentration, and per-capita flood-control spend (`bettergov_flood_control_projects` + PSA `SAE` poverty).

**Primary user.** DBM Budget & Management Bureaus, GPPB, COA Fraud Audit Office, Senate/House Oversight Committees.

### 8.2 Schedule Slippage & Pre-Monsoon Completion Readiness Monitor

**Decision problem.** Flood mitigation structures delayed past their original target completion dates (`completion_date_actual > completion_date_original`) leave downstream municipalities exposed during peak Q3–Q4 typhoon seasons.

**Tool output.** Regional & River-Basin Flood Infrastructure Delivery Tracker measuring on-time completion rates, median slippage days (`completion_date_actual - completion_date_original`), and multi-component bottlenecks joined with PAGASA rainfall/typhoon exposure and BLGF `LDRRMF` QRF activations.

**Primary user.** DPWH Unified Project Management Offices (UPMO), NDRRMC / Office of Civil Defense (OCD), NEDA Regional Development Councils.

---

## 9. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *BetterGov Flood Control Projects and Regional Panel Datasets (2018–2025)* [bettergov_flood_control_projects.parquet; bettergov_flood_control_region_panel.parquet]. Derived from BetterGov.PH (`CC0 1.0`) and the Department of Public Works and Highways (DPWH) Geospatial Service (`dpwh_view`).

---

## 10. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Unpacked Esri FeatureSet (`9,855 × 36`) and generated `bettergov_flood_control_region_panel` (`89 × 6`) in `output/BetterGov_Flood_Control/`. |

---