# BETTERGOV DPWH INFRASTRUCTURE TRANSPARENCY SUITE (2016–2026)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `BetterGov_DPWH` (2 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Department of Public Works and Highways (DPWH) Transparency Portal (`[https://transparency.dpwh.gov.ph/](https://transparency.dpwh.gov.ph/)`), mirrored & structured by **BetterGov.PH** (`CC0 1.0 Universal`) |
| **Coverage** | `2016–2026` (`11` infrastructure fiscal years across `18` regions / `220` District Engineering Offices & implementing offices) |
| **Unit of Observation** | `contract_id` (`Dataset A`); `region` × `fiscal_year` (`Dataset B`) |
| **Dimensions** | `248,220 rows × 33 columns` (`dpwh_contracts_2016_2026`) and `193 rows × 19 columns` (`dpwh_region_year_panel_2016_2026`) |
| **License** | Public Domain (`CC0 1.0 Universal` — BetterGov.PH / DPWH Transparency Portal). Cite source in all hackathon outputs. |

---

## 1. FILE DISTRIBUTION

The raw nested Parquet export (`dpwh_transparency_data.parquet`, `248,220 × 23`) has been flattened, enriched with parsed PCAB license IDs, normalized region/province keys, macro infrastructure sectors, contract durations, and geospatial validation flags, and distributed inside `output/BetterGov_DPWH/` as **2 relational datasets**:

| Dataset Stem (`output/BetterGov_DPWH/`) | Formats | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `dpwh_contracts_2016_2026` | `.parquet`, `.csv` | `248,220 × 33` | Individual DPWH infrastructure contract (`contract_id`) | Contractor concentration & HHI audits, flood-control vs. road project mapping, delay/termination forensics, and geospatial spatial-joins (`latitude`, `longitude`) |
| `dpwh_region_year_panel_2016_2026` | `.parquet`, `.csv`, `.xlsx` | `193 × 19` | `region` × `fiscal_year` (`2016–2026`) | Cross-panel regional regressions against PSA Poverty (`SAE`/`FIES`), BLGF LGU Fiscal (`SRE`/`ARI`/`LDRRMF`), and Climate/Disaster datasets |

Parquet preserves nullable integer (`Int64`), string (`string`), and floating-point (`float64`) dtypes cleanly (`~26 MB` compressed vs. `~82 MB` CSV).

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `contract_id`, `fiscal_year`, `infra_sector`, `deo_name`, `province_norm`, `pcab_license_no`, `budget_php`) |
| **Unit suffixes** | `*_php` = Nominal Philippine Pesos (**PhP**, exact pesos—not thousands or millions); `*_b_php` = Billions of PhP; `*_pct` = Percentage (`0–100` scale); `*_days` = Calendar days |
| **Binary flags (`Int64`)** | `is_joint_venture`, `is_negative_progress_anomaly`, `has_valid_coords`, `has_satellite_image`, `is_live` (`1` = True / Flagged, `0` = False) |
| **`<NA>` / `NaN**` | Unreported, not yet awarded (`For Procurement` contracts lack `contractor_name`, `source_of_funds`, and `start_date`), or ongoing (`completion_date` is null for active projects) |

---

## 3. DATASET A: `dpwh_contracts_2016_2026` (`248,220 rows × 33 columns`)

### 3.1 Contract, Funding & Sectoral Classification Identifiers (9 columns)

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `contract_id` | `contractId` | `string` | Unique DPWH contract identification code (primary key; `248,220` distinct IDs; first 2 digits encode fiscal year, next 2 encode DEO/implementing office) | e.g., `"21NA0052"`, `"23LF0026"`, `"25DI0029"` |
| `fiscal_year` | `infraYear` | `Int64` | Infrastructure program / General Appropriations Act (`GAA`) budget year | `2016`–`2026` (`2026` has `267` early-procurement entries) |
| `status` | `status` | `string` | Official contract implementation status as of snapshot date (`Nov 29, 2025`) | `"Completed"` (`205,109`), `"On-Going"` (`34,730`), `"For Procurement"` (`6,599`), `"Terminated"` (`929`), `"Not Yet Started"` (`853`) |
| `program_name` | `programName` | `string` | High-level DPWH budget program classification (`<NA>` for `6,599` `For Procurement` contracts) | `"Regular Infra"`, `"Outside Infra"` (e.g., DepEd BEFF, DA Farm-to-Market Roads, DOH/DOT convergence) |
| `source_of_funds` | `sourceOfFunds` | `string` | Exact GAA funding line / sub-program (`161` distinct sources; `<NA>` for `For Procurement`) | e.g., `"Regular Infra - GAA 2024 SSP"`, `"Regular Infra - GAA 2023 CSSP"`, `"Outside Infra - GAA 2021 DA FMR"` |
| `category_raw` | `category` | `string` | Unnormalized DPWH portal category string (`180` distinct values; mixes asset classes with GAA program codes in older records) | e.g., `"Buildings and Facilities"`, `"Roads"`, `"Flood Control and Drainage"`, `"Bridges"`, `"GAA 2025 SSP"` |
| `component_categories` | `componentCategories` | `string` | Standardized DPWH component asset classification (`21` distinct values; `2.66%` null) | e.g., `"Roads"`, `"Buildings and Facilities"`, `"Flood Control and Drainage"`, `"Bridges"`, `"Water Provision and Storage"` |
| `infra_sector` | Derived | `string` | Clean 7-group macro infrastructure classification derived from `component_categories` and `category_raw` | `"Buildings & Facilities"`, `"Roads"`, `"Flood Control & Drainage"`, `"Bridges"`, `"Water Provision & Storage"`, `"GAA Program-Tagged (Unspecified Asset)"`, `"Other Infrastructure"` |
| `description` | `description` | `string` | Official project title, station limits (`K0061 + ...`), and barangay/municipality location text | e.g., `"CONCRETING OF BRGY. MARAIGING FMR, BRGY. MARAIGING, JABONGA, AGUSAN DEL NORTE"` |

### 3.2 Unpacked Geographic & Implementing Office Identifiers (4 columns)

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `region_raw` | `location.region` | `string` | Unpacked raw region string from nested `location` struct | e.g., `"Region XIII"`, `"Region IV-B"`, `"Central Office"` |
| `region` | `location.region` (normalized) | `string` | Standardized administrative region code join-ready with BLGF and PSA panels (`Region IV-B` mapped to `"MIMAROPA"`) | `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"NIR"`, `"BARMM"`, `"Central Office"` |
| `deo_name` | `location.province` | `string` | Implementing DPWH District Engineering Office (`DEO`), Regional Office, or Unified Project Management Office (`UPMO`) (`220` distinct offices) | e.g., `"Agusan del Norte DEO"`, `"Davao Oriental 1st DEO"`, `"Laguna 2nd DEO"` |
| `province_norm` | Derived from `deo_name` | `string` | Normalized province/city name stripped of ordinal DEO suffixes (`1st DEO`, `2nd DEO`, `Sub-DEO`) for provincial panel joins | e.g., `"Agusan del Norte"`, `"Davao Oriental"`, `"Laguna"` |

### 3.3 Contractor & PCAB Licensing Identifiers (4 columns)

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `contractor_raw` | `contractor` | `string` | Raw winning contractor string including parenthetical PCAB license number (`2.66%` null for un-awarded contracts) | e.g., `"C'ZARLES CONSTRUCTION & SUPPLY (23426)"` |
| `contractor_name` | Derived | `string` | Cleaned legal name of winning contractor or joint venture (`11,161` distinct entities) | e.g., `"C'ZARLES CONSTRUCTION & SUPPLY"` |
| `pcab_license_no` | Derived | `string` | Philippine Contractors Accreditation Board (`PCAB`) license number extracted from trailing parentheses | e.g., `"23426"`, `"42245"`, `"29108"` |
| `is_joint_venture` | Derived | `Int64` | Binary flag indicating consortium / Joint Venture (`JV` or `/` separator) awards (`1` = Joint Venture, `0` = Single contractor) | `0`, `1` |

### 3.4 Budget, Progress & Contract Schedule Metrics (7 columns)

| Canonical code | Raw Source Field | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `budget_php` | `budget` | `float64` | PhP | **Approved Contract Amount / Budget Allocation** in exact Philippine Pesos (`mean = ₱25.70M`, `median = ₱9.59M`, `max = ₱13.23B`). |
| `amount_paid_php` | `amountPaid` | `float64` | PhP | Disbursed amount reported in API feed (**uniformly `0.0` across all `248,220` rows** in the upstream DPWH public API snapshot). |
| `progress_pct` | `progress` | `float64` | Percent (`%`) | Reported physical accomplishment percentage (`0.0` to `100.0`; `mean = 92.23%`; `median = 100.0%`). |
| `is_negative_progress_anomaly` | Derived | `Int64` | Flag (`0/1`) | Binary flag identifying rare upstream portal records with `progress_pct < 0` (`1` = Negative progress entry, `0` = Normal `[0, 100]`). |
| `start_date` | `startDate` | `string` | `YYYY-MM-DD` | Official Notice to Proceed / contract effectivity start date (`3.01%` null). |
| `completion_date` | `completionDate` | `string` | `YYYY-MM-DD` | Actual or target contract completion date (`17.00%` null, primarily `On-Going` and `For Procurement` contracts). |
| `duration_days` | Derived | `Int64` | Calendar Days | Elapsed calendar days between `start_date` and `completion_date` (`completion_date - start_date`). |

### 3.5 Geospatial Coordinates & Public Transparency Telemetry (9 columns)

| Canonical code | Raw Source Field | Data Type | Units / Format | Description |
| --- | --- | --- | --- | --- |
| `latitude` | `latitude` | `float64` | Decimal Degrees (WGS84) | Project site latitude (`86.51%` non-null; range `4.67°N` to `21.12°N`). |
| `longitude` | `longitude` | `float64` | Decimal Degrees (WGS84) | Project site longitude (`86.51%` non-null; range `116.97°E` to `126.60°E`). |
| `has_valid_coords` | Derived | `Int64` | Flag (`0/1`) | Binary flag verifying coordinates fall inside the Philippine archipelago bounding box (`4°N–22°N`, `116°E–128°E`; `214,747` valid contracts). |
| `has_satellite_image` | `hasSatelliteImage` | `Int64` | Flag (`0/1`) | Binary flag indicating availability of satellite imagery verification on the transparency portal (`1` = True, `0` = False). |
| `report_count` | `reportCount` | `Int64` | Count | Number of citizen feedback / anomaly reports filed against the contract (`range: 0–12`). |
| `is_live` | `isLive` | `Int64` | Flag (`0/1`) | Active livestream indicator (`0` across all snapshot records). |
| `livestream_url` | `livestreamUrl` | `string` | URL | Cleaned YouTube livestream/monitoring video URL (`184` populated contracts; stray outer quotes stripped). |
| `livestream_video_id` | `livestreamVideoId` | `string` | ID String | Cleaned YouTube 11-character video identifier (`184` populated contracts). |
| `livestream_detected_at` | `livestreamDetectedAt` | `string` | ISO-8601 Timestamp | UTC timestamp when BetterGov's scraper indexed the livestream video (`189` populated contracts). |

---

## 4. DATASET B: `dpwh_region_year_panel_2016_2026` (`193 rows × 19 columns`)

Aggregated `region` × `fiscal_year` longitudinal panel (`18` regional/central units × `11` years = `193` active cells) for direct macro-regional joins:

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `region` | `string` | — | Standardized region code (`NCR`, `CAR`, `Region I`–`XIII`, `MIMAROPA`, `NIR`, `BARMM`, `Central Office`) |
| `fiscal_year` | `Int64` | Year | Infrastructure budget year (`2016`–`2026`) |
| `contract_count` | `int64` | Contracts | Total DPWH contracts recorded in `region` during `fiscal_year` |
| `completed_count` | `int64` | Contracts | Contracts with `status == "Completed"` |
| `ongoing_count` | `int64` | Contracts | Contracts with `status == "On-Going"` |
| `terminated_count` | `int64` | Contracts | Contracts with `status == "Terminated"` |
| `for_procurement_count` | `int64` | Contracts | Contracts with `status == "For Procurement"` |
| `unique_contractors` | `int64` | Contractors | Distinct `contractor_name` entities awarded projects in `region`-`fiscal_year` |
| `total_budget_php` | `float64` | PhP | Sum of `budget_php` across all contracts in `region`-`fiscal_year` |
| `median_budget_php` | `float64` | PhP | Median contract size in `region`-`fiscal_year` |
| `mean_progress_pct` | `float64` | Percent (`%`) | Mean physical accomplishment percentage across contracts |
| `geotagged_contracts` | `int64` | Contracts | Count of contracts with `has_valid_coords == 1` |
| `completion_rate_pct` | `float64` | Percent (`%`) | `(completed_count / contract_count) × 100` |
| `geotag_coverage_pct` | `float64` | Percent (`%`) | `(geotagged_contracts / contract_count) × 100` |
| `budget_roads_php` | `float64` | PhP | Total budget allocated to `Roads` |
| `budget_buildings_php` | `float64` | PhP | Total budget allocated to `Buildings & Facilities` |
| `budget_flood_php` | `float64` | PhP | Total budget allocated to `Flood Control & Drainage` |
| `budget_bridges_php` | `float64` | PhP | Total budget allocated to `Bridges` |
| `budget_water_php` | `float64` | PhP | Total budget allocated to `Water Provision & Storage` |

---

## 5. EMPIRICAL BENCHMARKS & INTEGRITY CHECKS

* **Cumulative Decade Footprint (`2016–2025`):** Across `247,953` funded contracts (`2016–2025`), DPWH infrastructure budgets total **`₱6.38 Trillion`**, peaking in **`FY 2024`** at **`₱1,059.30 Billion`** (`30,569` contracts).
* **Flood Control Concentration (`2016–2026`):** `Region III` leads all regions in cumulative DPWH budget (**`₱668.09B`** across `25,407` contracts), with **`41.5%` (`₱277.59B`)** concentrated in `Flood Control & Drainage`—exceeding `NCR` (`₱167.51B`) and `Region V` (`₱166.96B`).
* **2026 Early-Procurement Snapshot:** All `267` rows with `fiscal_year == 2026` have `status == "For Procurement"` and `budget_php == 0.0` (pre-award pipeline entries captured in the November 29, 2025 portal scrape).

---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `contract_id`
* **Primary key (`Dataset B`):** `(region, fiscal_year)`

```python
import pandas as pd

contracts = pd.read_parquet("output/BetterGov_DPWH/dpwh_contracts_2016_2026.parquet")
reg_panel = pd.read_parquet("output/BetterGov_DPWH/dpwh_region_year_panel_2016_2026.parquet")

# 1. Top 15 Contractors by Cumulative Flood Control Contract Value (2016-2025)
top_flood_contractors = (
    contracts[
        (contracts["infra_sector"] == "Flood Control & Drainage")
        & (contracts["fiscal_year"] <= 2025)
        & (contracts["contractor_name"].notna())
    ]
    .groupby(["pcab_license_no", "contractor_name"], as_index=False)
    .agg(
        contracts=("contract_id", "count"),
        regions=("region", "nunique"),
        total_budget_b_php=("budget_php", lambda s: round(s.sum() / 1e9, 2)),
        terminated=("status", lambda s: int((s == "Terminated").sum())),
    )
    .sort_values("total_budget_b_php", ascending=False)
    .head(15)
)

# 2. Join Regional DPWH Flood Control Spending with BLGF LGU LDRRMF Disaster Spending
ldrrmf = pd.read_parquet("output/lgu_ldrrmf_2018_2025.parquet")
# Aggregate LDRRMF by region & fiscal_year, then merge on ["region", "fiscal_year"]

```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **`amount_paid_php` is uniformly `0.0**` | The upstream DPWH Transparency API endpoint populated `0` for `amountPaid` across all `248,220` records | Use `budget_php` + `progress_pct` + `status` (or join with DBM COMPASS `SAAODB` / `NCA` for DPWH) rather than `amount_paid_php` |
| **GAA program codes inside `category_raw**` | In ~`8,000` records, `category_raw` contains GAA fund tags (e.g., `"GAA 2025 SSP"`) rather than physical asset types | Use the cleaned `infra_sector` column (or `component_categories`) for asset-class breakdowns |
| **DEO-level vs. Province-level granularity (`deo_name` vs. `province_norm`)** | Large provinces are split across multiple District Engineering Offices (e.g., `Laguna 1st DEO`, `Laguna 2nd DEO`, `Laguna 3rd DEO`) | Aggregate by `province_norm` when joining with provincial PSA datasets, or keep `deo_name` for congressional/district-level analysis |
| **2026 pre-award pipeline (`budget_php == 0.0`)** | The `267` rows in `fiscal_year == 2026` are `For Procurement` entries without awarded contract amounts | Filter `fiscal_year <= 2025` (or `status != "For Procurement"`) for financial totals and completion rate calculations |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_bettergov_dpwh.py` (v1) |
| Inspection script | `scripts/inspect_bettergov_dpwh.py` (v1) |
| Input file | `data/BetterGov/DPWH_Projects/raw/dpwh_transparency_data.parquet` (`248,220 × 23`) |
| Normalization & enrichment | Unpacks `location` struct (`region`, `deo_name`, `province_norm`), extracts `pcab_license_no` and `is_joint_venture`, maps `infra_sector`, computes `duration_days`, validates Philippine coordinates (`has_valid_coords`), and builds `dpwh_region_year_panel_2016_2026` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\BetterGov_DPWH\* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 Flood Control Allocation vs. Climate Hazard & Poverty Equity Audit

**Decision problem.** Flood-control infrastructure (`₱1.4+ Trillion` across `33,866+` contracts) has grown rapidly, raising policy questions over whether allocations target high-flood-risk, high-poverty provinces or concentrate disproportionately in specific districts.

**Tool output.** Provincial Flood-Control Equity & Spatial Overlay Index joining `dpwh_contracts_2016_2026` (`latitude`, `longitude`, `budget_php`) with PSA `SAE` poverty incidence, BLGF `LDRRMF` utilization, and PAGASA cyclone/rainfall exposure.

**Primary user.** DBM Infrastructure Review staff, NEDA Investment Coordination Committee (ICC), Senate/House Appropriations Committees, civil society monitors.

### 9.2 Contractor Market Concentration (HHI) & Project Delay Early-Warning Engine

**Decision problem.** Repeated contract awards to single contractors or joint ventures within a DEO—coupled with multi-year `On-Going` stalls or `Terminated` contracts—signal procurement concentration and execution bottlenecks.

**Tool output.** DEO Procurement Competitiveness & Execution Risk Scorecard computing contractor Herfindahl-Hirschman Index (`HHI`) by `pcab_license_no`, median `duration_days`, and stalled-contract shares (`status == "On-Going"` in prior budget years).

**Primary user.** DPWH Procurement Service, GPPB (Government Procurement Policy Board), COA infrastructure auditors.

---

## 10. CITATION

When using either dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *BetterGov DPWH Infrastructure Transparency Contracts and Regional Panel Datasets (2016–2026)* [dpwh_contracts_2016_2026.parquet; dpwh_region_year_panel_2016_2026.parquet]. Derived from BetterGov.PH (`CC0 1.0`) and the Department of Public Works and Highways (DPWH) Transparency Portal (`[https://transparency.dpwh.gov.ph/](https://transparency.dpwh.gov.ph/)`).

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Flattened and enriched BetterGov DPWH Infrastructure Transparency dataset (`248,220 × 33`) and generated `dpwh_region_year_panel_2016_2026` (`193 × 19`) in `output/BetterGov_DPWH/`. |

---