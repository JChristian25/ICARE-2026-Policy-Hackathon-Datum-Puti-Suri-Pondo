# GREENHOUSE GAS EMISSIONS, NCR AIR POLLUTANTS & ROUNDWOOD PRODUCTION SUITE (2000–2025)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `National_GHG_Forestry` (3 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 03 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Compendium of Philippine Environment Statistics (CPES), sourced from the Philippine Greenhouse Gas Inventory Management and Reporting System (PGHGIMRS / Climate Change Commission), DENR-EMB, and DENR-FMB |
| **Coverage** | `2000, 2010, 2015, 2020` (National GHG Inventory); `2009, 2013, 2015, 2018, 2021, 2024` (NCR Air Pollutants); `2015–2025` (Roundwood Production) |
| **Unit of Observation** | `fiscal_year` × `sector_source_category` (`Dataset A`); `pollutant_code` × `fiscal_year` (`Dataset B`); `product` × `fiscal_year` (`Dataset C`) |
| **Dimensions** | `177 × 9` (`national_ghg_emissions_2000_2020`), `30 × 7` (`ncr_air_pollutants_share_2009_2024`), and `88 × 7` (`national_roundwood_production_2015_2025`) |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

Because the 4 source tables cover three distinct environmental domains, spatial scopes, and measurement units (`Gigagrams CO2e`, `Percentage Share by Source Type`, and `Thousand Cubic Meters`), they are distributed as **3 normalized datasets** inside `output/National_GHG_Forestry/` (each exported in `.parquet`, `.csv`, and `.xlsx`):

| Dataset Stem (`output/National_GHG_Forestry/`) | Source File(s) | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `national_ghg_emissions_2000_2020` | `Emissions of Greenhouse Gases (Philippines).csv`; `Emissions of Greenhouse Gases, as of 2000 by Sector and Source Categories and Emission type.csv` | `177 × 9` | `fiscal_year` × `sector_source_category` (`2000, 2010, 2015, 2020`) | Sectoral GHG emissions ($\text{CO}_2$, $\text{CH}_4$, $\text{N}_2\text{O}$, $\text{HFCs}$) and national $\text{CO}_2\text{e}$ inventory accounting |
| `ncr_air_pollutants_share_2009_2024` | `Distribution of Pollutants in the National Capital Region (NCR) by Type of Emission and Year.csv` | `30 × 7` | `pollutant_code` × `fiscal_year` (`2009, 2013, 2015, 2018, 2021, 2024`) | Metro Manila air pollution source attribution (`Mobile` vs. `Stationary` vs. `Area` sources) |
| `national_roundwood_production_2015_2025` | `Roundwood Production by Product and Year.csv` | `88 × 7` | `product` × `fiscal_year` (`2015–2025`) | Industrial timber (`Logs`) vs. biomass energy (`Fuelwood/Charcoal`) extraction trends |

All three file formats are content-equivalent. Parquet preserves nullable integer (`Int64`), floating-point (`float64`), and string dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `co2_gg`, `ch4_gg`, `mobile_share_pct`, `production_thousand_cum`) |
| **Unit suffixes** | `*_gg` = Emissions measured in **Gigagrams (`Gg`)** (`1 Gg = 1,000 metric tons = 0.001 million metric tons`); `*_share_pct` = Percentage share (`%`) of total emissions for a given pollutant and year; `*_thousand_cum` = Wood volume in **thousand cubic meters (`'000 m³`)** |
| **`hierarchy_level` flag** | `0` = Top-level sector/grand total row; `1` = Primary sub-sector / product group (`..`); `2` = Granular source category / sub-product (`....`) |
| **`<NA>` / `NaN**` | Structurally inapplicable or unreported cell (e.g., `ch4_gg`, `n2o_gg`, `hfcs_gg` on `TOTAL CO2 EQUIVALENT` summary rows where all gases are already aggregated into `co2_gg`, or post-`2020` sub-categories of `LOGS` in `Dataset C`). **Never** interpret as zero |

---

## 3. DATASET A: `national_ghg_emissions_2000_2020` (`177 rows × 9 columns`)

### 3.1 Inventory & Hierarchy Identifiers (5 columns)

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `fiscal_year` | `Int64` | Official Philippine National GHG Inventory reporting year (`2000`, `2010`, `2015`, or `2020`) | `2000`, `2010`, `2015`, `2020` |
| `source_inventory` | String | Distinguishes the `2000` First/Second National Communication baseline (`39` rows) from the `2010–2020` PGHGIMRS inventory (`138` rows) | `"2000 Baseline Inventory"`, `"2010-2020 Inventory"` |
| `sector_source_category` | String | IPCC / PGHGIMRS sector, sub-sector, or emission source category (leading dots stripped) | e.g., `"ENERGY TOTAL EMISSIONS"`, `"Energy Industries"`, `"Road Transport"`, `"TOTAL NATIONAL GHG EMISSIONS (CO2-e)"` |
| `hierarchy_level` | `Int64` | Tree depth parsed from raw dot indentation (`0` = Sector header/total, `1` = Sub-sector `..`, `2` = Source detail `...`) | `0`, `1`, `2` |
| `is_total_row` | `Int64` | Binary flag identifying sector totals, $\text{CO}_2\text{e}$ subtotals, and national totals (`1` = Total row, `0` = Component row) | `0`, `1` |

### 3.2 Greenhouse Gas Emission Variables — in Gigagrams (4 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `co2_gg` | `Carbon Dioxide (CO2)` | `float64` | Gigagrams (`Gg`) | **Carbon Dioxide ($\text{CO}_2$) emissions** in `Gg` (and **total $\text{CO}_2$-equivalent [$\text{CO}_2\text{e}$]** on rows labeled `*TOTAL CO2 EQUIVALENT*` or `*TOTAL NATIONAL GHG EMISSIONS (CO2-e)*`). |
| `ch4_gg` | `Methane (CH4)` | `float64` | Gigagrams (`Gg`) | **Methane ($\text{CH}_4$) emissions** in `Gg` (reported in $\text{CO}_2\text{e}$ in `2010–2020` tables and in physical gas mass `Gg` in the `2000` baseline inventory—see Section 6.1). |
| `n2o_gg` | `Nitrous Oxide (N2O)` | `float64` | Gigagrams (`Gg`) | **Nitrous Oxide ($\text{N}_2\text{O}$) emissions** in `Gg` (reported in $\text{CO}_2\text{e}$ in `2010–2020` tables and in physical gas mass `Gg` in `2000`). |
| `hfcs_gg` | `Hydroflourocarbons (HFCs)` | `float64` | Gigagrams (`Gg`) | **Hydrofluorocarbon ($\text{HFCs}$) emissions** in `Gg` of $\text{CO}_2\text{e}$ (populated in `2010–2020` Industrial Processes & Product Use [IPPU] rows; `<NA>` in `2000`). |

---

## 4. DATASET B: `ncr_air_pollutants_share_2009_2024` (`30 rows × 7 columns`)

### 4.1 Geographic, Pollutant & Emission Source Share Columns (7 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `region` | Derived | String | Region Code | Standardized region code (`"NCR"`, National Capital Region / Metro Manila) |
| `pollutant` | `Pollutants` | String | Pollutant Name | Full criteria air pollutant name (`"Volatile Organic Compound (VOC)"`, `"Carbon Monoxide (CO)"`, `"Oxide Nitrogen (NOx)"`, `"Oxide of Sulfur (SOx)"`, `"Particulate Matter (PM)"`) |
| `pollutant_code` | Derived | String | Chemical Symbol | Short pollutant symbol (`"VOC"`, `"CO"`, `"NOx"`, `"SOx"`, `"PM"`) |
| `fiscal_year` | Column Header Year | `Int64` | Year | DENR-EMB National Capital Region emissions inventory year (`2009`, `2013`, `2015`, `2018`, `2021`, `2024`) |
| `mobile_share_pct` | `Mobile YYYY` | `float64` | Percent (`%`) | Share of NCR emissions for that pollutant originating from **Mobile sources** (cars, jeepneys, buses, trucks, motorcycles) |
| `stationary_share_pct` | `Stationary YYYY` | `float64` | Percent (`%`) | Share of NCR emissions for that pollutant originating from **Stationary sources** (factories, power plants, industrial boilers, backup generators) |
| `area_share_pct` | `Area YYYY` | `float64` | Percent (`%`) | Share of NCR emissions for that pollutant originating from **Area sources** (open burning, construction dust, unpaved roads, residential/commercial cooking) |

---

## 5. DATASET C: `national_roundwood_production_2015_2025` (`88 rows × 7 columns`)

### 5.1 Product Classification & Volume Columns (7 columns)

| Canonical code | Raw Source Header | Data Type | Units | Description |
| --- | --- | --- | --- | --- |
| `product` | `Product` | String | Wood Product | Clean roundwood product name (`"TOTAL"`, `"LOGS"`, `"Sawlog/Veneer Log"`, `"Pulpwood"`, `"Poles and Piles"`, `"FUELWOOD/FIREWOOD"`, `"Upland"`, `"Charcoal"`) |
| `product_group` | Derived | String | Major Group | Parent roundwood category (`"TOTAL"`, `"LOGS"`, `"FUELWOOD/FIREWOOD"`) |
| `hierarchy_level` | Derived | `Int64` | Depth (`0`–`2`) | `0` = `"TOTAL"`, `1` = Major group (`LOGS`, `FUELWOOD/FIREWOOD`), `2` = Sub-product (`Sawlog/Veneer Log`, `Charcoal`, etc.) |
| `is_total_row` | Derived | `Int64` | Flag | `1` for `"TOTAL"` and group subtotals (`LOGS`, `FUELWOOD/FIREWOOD`), `0` for granular sub-products |
| `unit` | Derived | String | Volume Unit | `"Thousand Cubic Meters ('000 m³)"` |
| `fiscal_year` | Column Header Year | `Int64` | Year | Calendar reporting year (`2015` through `2025`) |
| `production_thousand_cum` | Cell Value | `float64` | `'000 m³` | Volume of roundwood produced in thousand cubic meters (`1,317` in `2015` $\rightarrow$ `2,045` in `2024` $\rightarrow$ `1,467` in `2025`) |

---

## 6. UNITS, IDENTITIES & EMPIRICAL BENCHMARKS

### 6.1 Critical Methodological Note on `Dataset A` (`2000` vs. `2010–2020`)

* **Gas Mass (`2000`) vs. $\text{CO}_2$-Equivalent (`2010–2020`) in `ch4_gg` and `n2o_gg`:**
* In the **`2000 Baseline Inventory`**, PSA reports `ch4_gg` and `n2o_gg` in **unweighted physical gas mass (`Gg` of $\text{CH}_4$ and $\text{N}_2\text{O}$)** and converts them to $\text{CO}_2\text{e}$ only on the `Total CO2 Equivalent` rows using IPCC SAR Global Warming Potentials ($\text{GWP}_{\text{CH}_4} = 21$, $\text{GWP}_{\text{N}_2\text{O}} = 310$).
* In the **`2010–2020 Inventory`**, PSA reports `co2_gg`, `ch4_gg`, `n2o_gg`, and `hfcs_gg` **already converted into $\text{Gg CO}_2\text{e}$** on every row, so each sector's `TOTAL CO2 EQUIVALENT` row equals `co2_gg + ch4_gg + n2o_gg + hfcs_gg` directly.


* **National GHG Trajectory (`TOTAL NATIONAL GHG EMISSIONS (CO2-e)`):**
* `2000`: `21,767.41 Gg CO2e` (`21.77 Mt CO2e`, net of FOLU/forestry sinks)
* `2010`: `107,345.00 Gg CO2e` (`107.35 Mt CO2e`)
* `2015`: `232,987.59 Gg CO2e` (`232.99 Mt CO2e`)
* `2020`: `204,325.24 Gg CO2e` (`204.33 Mt CO2e`—reflecting COVID-19 lockdown reductions in transport and energy demand)



### 6.2 NCR Air Pollutant Source Structure (`Dataset B`, `2009–2024`)

* Note that in PSA's NCR pollutant table, percentages across rows within a `(Source Type, Year)` column sum to `100%` (i.e., the composition of pollutants *within* Mobile, Stationary, and Area emissions respectively):
* **Mobile emissions (`2024`):** Dominated by **Carbon Monoxide (`CO`, `67.4%`)** and **Volatile Organic Compounds (`VOC`, `20.7%`)**, with **Nitrogen Oxides (`NOx`, `6.7%`)** and **Particulate Matter (`PM`, `5.2%`)**.
* **Stationary emissions (`2024`):** Dominated by **Sulfur Oxides (`SOx`, `57.7%`)** and **Particulate Matter (`PM`, `33.7%`)**.
* **Area emissions (`2024`):** Overwhelmingly **Particulate Matter (`PM`, `94.4%`)**.



### 6.3 Roundwood Production Identity (`Dataset C`, `2015–2025`)

$$\text{TOTAL} = \text{LOGS} + \text{FUELWOOD/FIREWOOD}$$

* Between `2015` and `2025`, `LOGS` stayed relatively steady around `733–948 thousand m³` (`823 thousand m³` in `2025`), whereas `FUELWOOD/FIREWOOD` (driven by household/commercial `Charcoal` production) surged from `281 thousand m³` in `2020` to `1,346 thousand m³` in `2023` before moderating to `644 thousand m³` in `2025`.

---

## 7. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(fiscal_year, source_inventory, sector_source_category, hierarchy_level)`
* **Primary key (`Dataset B`):** `(region, pollutant_code, fiscal_year)`
* **Primary key (`Dataset C`):** `(product, hierarchy_level, fiscal_year)`

```python
import pandas as pd

ghg = pd.read_parquet("output/National_GHG_Forestry/national_ghg_emissions_2000_2020.parquet")
ncr_air = pd.read_parquet("output/National_GHG_Forestry/ncr_air_pollutants_share_2009_2024.parquet")
rw = pd.read_parquet("output/National_GHG_Forestry/national_roundwood_production_2015_2025.parquet")

# 1. Extract Sectoral CO2-Equivalent Totals for 2010, 2015, and 2020
ghg_sectors = ghg[
    (ghg["fiscal_year"].isin([2010, 2015, 2020]))
    & (ghg["sector_source_category"].str.contains("TOTAL CO2 EQUIVALENT", case=False, na=False))
][["fiscal_year", "sector_source_category", "co2_gg"]].rename(columns={"co2_gg": "sector_co2e_gg"})

# 2. Compute Fuelwood/Charcoal Share of Total Roundwood Production (2015-2025)
rw_top = rw[rw["product"].isin(["TOTAL", "LOGS", "FUELWOOD/FIREWOOD"])].pivot(
    index="fiscal_year", columns="product", values="production_thousand_cum"
)
rw_top["fuelwood_share_pct"] = (rw_top["FUELWOOD/FIREWOOD"] / rw_top["TOTAL"] * 100).round(2)

```

---

## 8. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Subtotal & national total rows in `Dataset A**` | `is_total_row == 1` rows sum across sub-categories (`hierarchy_level` `1` & `2`) | Filter `is_total_row == 0` when summing component sources, or filter exact `*TOTAL CO2 EQUIVALENT*` strings |
| **`2000` vs. `2010–2020` GWP basis in `Dataset A**` | `2000` reports physical gas mass for `ch4_gg`/`n2o_gg`, while `2010–2020` reports $\text{CO}_2\text{e}$ across all gas columns | Compare longitudinal sectoral trends using `*TOTAL CO2 EQUIVALENT*` (`co2_gg` column) rather than raw `ch4_gg` across `2000` vs. `2010` |
| **Post-`2020` suppression of `LOGS` sub-products in `Dataset C**` | `Sawlog/Veneer Log`, `Pulpwood`, and `Poles and Piles` are `<NA>` from `2021` to `2025` while parent `LOGS` remains populated | Use `product == "LOGS"` (`hierarchy_level == 1`) for continuous `2015–2025` industrial timber tracking |
| **Original PSA spelling (`Hydroflourocarbons`)** | Raw PSA CSV header spells `"Hydroflourocarbons (HFCs)"`; canonical column is standardized to `hfcs_gg` | Use `hfcs_gg` in all scripts |

---

## 9. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_env_ghg_forestry.py` (v1) |
| Inspection script | `scripts/inspect_env_ghg_forestry.py` (v1) |
| Input files | `data/PSA/Environment/National_GHG_Forestry/raw/*.csv` (4 files) |
| Hierarchy & wide-to-long parsing | Converts leading dot depth (`..`, `...`, `....`) into integer `hierarchy_level`; melts wide year columns (`2009–2024` NCR pollutants and `2015–2025` roundwood) into longitudinal panels |
| Missing-value parsing | Converts `"."`, `".."`, `"..."` to `NaN`; stores years and flags as nullable `Int64` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\National_GHG_Forestry\* -Algorithm MD5` |

---

## 10. POLICY DECISION SUPPORT APPLICATIONS

### 10.1 Philippine Nationally Determined Contribution (NDC) Sectoral Decarbonization Tracker

**Decision problem.** The Philippines committed to a `75%` GHG emission reduction and avoidance target by `2030` across Energy, Transport, Industrial Processes, Waste, and Agriculture—requiring transparent sectoral baselines (`2000` $\rightarrow$ `2010` $\rightarrow$ `2015` $\rightarrow$ `2020`).

**Tool output.** Sectoral GHG Trajectory & Intensity Monitor pairing `national_ghg_emissions_2000_2020` (`Energy Industries`, `Road Transport`, `Agriculture`, `Waste`) with energy asset extraction (`national_energy_asset_accounts_2000_2025`) to quantify sectoral abatement priorities.

**Primary user.** Climate Change Commission (CCC), NEDA, Department of Energy (DOE), DOTr.

### 10.2 Metro Manila Clean Air Act (RA 8749) & PUV Modernization Targeting Tool

**Decision problem.** Metro Manila's air quality policy debate often conflates vehicular exhaust (`Mobile`) with industrial smokestacks (`Stationary`) and open burning/construction dust (`Area`).

**Tool output.** Source-Specific Pollutant Profile (`ncr_air_pollutants_share_2009_2024`) demonstrating why jeepney/vehicle fleet modernization targets `CO` (`67.4%`) and `VOC` (`20.7%`), whereas industrial boiler stack enforcement (`SOx` `57.7%`) and LGU solid-waste open-burning bans (`PM` `94.4%` in Area sources) require distinct regulatory instruments.

**Primary user.** DENR-EMB National Capital Region, MMDA, DOTr Land Transportation Franchising and Regulatory Board (LTFRB).

### 10.3 Household Biomass Energy Transition & Forest Degradation Early-Warning Indicator

**Decision problem.** Between `2020` and `2023`, `Charcoal` and `FUELWOOD/FIREWOOD` roundwood extraction nearly quintupled (`281` $\rightarrow$ `1,346 thousand m³`), signaling heightened rural reliance on woodfuel during inflation shocks and potential pressure on forestlands (`subnational_land_classification_2021`).

**Tool output.** Woodfuel-to-LPG Substitution Monitor linking spikes in `FUELWOOD/FIREWOOD` (`national_roundwood_production_2015_2025`) with rural food/poverty inflation (`subnational_poverty_incidence_2018_2023`) to target clean cooking subsidies.

**Primary user.** DENR Forest Management Bureau (FMB), DOE, DSWD.

---

## 11. CITATION

When using any dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *National Greenhouse Gas Emissions (2000–2020), NCR Air Pollutants (2009–2024), and Roundwood Production (2015–2025) Panel Datasets* [national_ghg_emissions_2000_2020.parquet; ncr_air_pollutants_share_2009_2024.parquet; national_roundwood_production_2015_2025.parquet]. Derived from the Philippine Statistics Authority (PSA) Compendium of Philippine Environment Statistics (PGHGIMRS, DENR-EMB, DENR-FMB). [https://openstat.psa.gov.ph](https://openstat.psa.gov.ph)

---

## 12. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-03 | Initial release: Consolidated PSA National GHG Inventory (`177 × 9`), NCR Air Pollutants (`30 × 7`), and Roundwood Production (`88 × 7`) into `output/National_GHG_Forestry/`. |

---