# NATIONAL HEALTH CARE FINANCING & EXPENDITURE PANEL (2016–2023)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Dataset Name** | `national_health_finance_2016_2023` |
| **Version** | 1.0 |
| **Date of Publication** | 01 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Philippine Statistics Authority (PSA) — Philippine Statistical Yearbook (PSY), Chapter 9: Vital, Health, and Nutrition Statistics / Philippine National Health Accounts (PNHA) (via PSA OpenSTAT) |
| **Coverage** | Calendar/Fiscal Years 2016–2023 (8 annual periods; Table 9.22 starts in 2017) |
| **Unit of Observation** | National (`PHL` — Philippines) × Year |
| **Dimensions** | 8 rows × 62 columns *(65 columns if corporate parent/child disambiguation patch is applied)* |
| **License** | Open Data Repository: For use in the ICARE 2026 Policy Hackathon only. Cite source in all outputs. |

---

## 1. FILE DISTRIBUTION

| Format | Filename | Recommended Use |
| --- | --- | --- |
| Parquet | `national_health_finance_2016_2023.parquet` | **Primary analytical file** (pandas, polars, DuckDB) |
| CSV | `national_health_finance_2016_2023.csv` | Inspection, Excel fallback |
| Excel | `national_health_finance_2016_2023.xlsx` | Reporting to non-technical reviewers |

All three files are content-equivalent. Parquet preserves nullable integer (`Int64`) and floating-point (`float64`) dtypes cleanly.

**Source file inventory** (all `.csv`, downloaded from PSA OpenSTAT PX-Web `DB__3S__C9`):

```text
TABLE 9.22 Health Care Financing Indicators- Target Versus Actual Levels- 2017 to 2023.csv
TABLE 9.23 Total Health Expenditure and Gross Domestic Product- 2016 to 2023.csv
TABLE 9.24 Per Capita Health Expenditure Per Capita and Growth Rate- 2016 to 2023.csv
TABLE 9.25 Current Health Expenditure by Financing Agent- Amount and Growth Rate, 2016 to 2023.csv
TABLE 9.26 Current Health Expenditure by Financing Agent- Percent Share, 2016 to 2023.csv

```

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated output (e.g., `che_php_mil_doh`) |
| **Unit suffixes** | `_php_bil` = Billion Pesos; `_php_mil` = Million Pesos; `_php` = Exact Pesos; `_pct` = Percentage (`0–100` scale, not `0–1`) |
| **`NaN`** | Missing or structurally unavailable value (e.g., `2016` for Table 9.22 indicators, `2016` for annual growth rates in Table 9.25, or `"a/"` negligible share cells in Table 9.26). **Never** interpret as zero |
| **Current prices** | All peso amounts are in **nominal (current) Philippine Pesos**, not inflation-adjusted constant pesos |

---

## 3. SYSTEM AND IDENTIFIER VARIABLES

| Canonical code | Data Type | Description | Valid Values |
| --- | --- | --- | --- |
| `region` | String | Entity identifier code (national scope only) | `"PHL"` |
| `region_name` | String | Entity name | `"Philippines"` |
| `fiscal_year` | `Int64` | Calendar/accounting year of the PNHA series | `2016`–`2023` |

> **Scope Warning:** Unlike the regional health panels (`region_health_infra`, `region_health_workers`, `region_vital_mortality`), this dataset is **national-only** (`region == "PHL"`). Do not attempt to join it on regional codes (`NCR`, `CAR`, etc.); join strictly on `fiscal_year` as a national macroeconomic control or benchmark.

---

## 4. CANONICAL HEALTH FINANCING VARIABLES

### 4.1 Macro Health Expenditure & GDP Aggregates (Table 9.23, 2016–2023)

| Canonical code | Raw Source Indicator | Units | Description |
| --- | --- | --- | --- |
| `the_php_bil` | `Total Health Expenditure (in billion pesos, at current prices)` | Billion PHP | Total Health Expenditure (Current Health Expenditure + Capital Formation) |
| `che_php_bil` | `Current Health Expenditure (in billion pesos, at current prices)` | Billion PHP | Current Health Expenditure (final consumption of health goods and services) |
| `gdp_php_bil` | `Gross Domestic Product (GDP, in billion pesos, at current prices)` | Billion PHP | Philippine Gross Domestic Product at current prices |
| `the_pct_gdp` | `Total Health Expenditure as % of GDP` | Percent (`%`) | Ratio of Total Health Expenditure to GDP (`4.4%` in 2016 to `5.9%` in 2023) |
| `che_pct_gdp` | `Current Health Expenditure as % of GDP` | Percent (`%`) | Ratio of Current Health Expenditure to GDP (`4.0%` in 2016 to `5.1%` in 2023) |

### 4.2 Per Capita Health Expenditure (Table 9.24, 2016–2023)

| Canonical code | Raw Source Indicator | Units | Description |
| --- | --- | --- | --- |
| `per_capita_the_php` | `Amount (in pesos, at current prices)` | Exact PHP | Per capita Total Health Expenditure (`₱5,836.93` in 2016 to `₱11,082.68` in 2023) |
| `per_capita_the_growth_pct` | `Growth Rate` (rescaled ×100) | Percent (`%`) | Year-on-year growth rate of per capita health spending (`8.0%` in 2016–2018, peaking at `24.0%` in 2021) |

### 4.3 Policy Target vs. Actual Benchmarks (Table 9.22, 2017–2023)

All `t922_*` variables are `NaN` in `2016` (Table 9.22 begins in `2017`). Note that Table 9.22 uses **Total Health Expenditure (THE)** as its denominator, whereas Table 9.26 uses **Current Health Expenditure (CHE)**.

| Canonical code | Raw Source Indicator | Units | Static Target (Ref) | 2017–2023 Actual Range |
| --- | --- | --- | --- | --- |
| `t922_the_pct_gdp` | `Total health expenditure as percentage of GDP` | Percent (`%`) | `4.5%` | `4.5%` – `6.4%` |
| `t922_gov_health_pct_tot_gov` | `Government spending on health as percentage of total government spending` | Percent (`%`) | `6.0%` | `14.4%` – `19.9%` |
| `t922_oop_pct_the` | `Out-of-pocket health spending as percentage of total health expenditure` | Percent (`%`) | `45.0%` | `38.3%` – `44.4%` |
| `t922_lgu_pct_the` | `Local government spending for public health as percentage of the total health expenditure` | Percent (`%`) | `11.0%` | `6.4%` – `9.1%` |
| `t922_lgu_spending_php_bil` | `Local government spending for public health` | Billion PHP | `29.0` | `47.7` – `115.5` |
| `t922_natl_gov_pct_the` | `National government spending for public health as percentage of the total health expenditure` | Percent (`%`) | `10.0%` | `12.1%` – `26.7%` |
| `t922_natl_gov_spending_php_bil` | `National government spending for public health` | Billion PHP | `10.0` | `99.1` – `331.2` |
| `t922_philhealth_pct_the` | `PhilHealth spending as percentage of the total health expenditure` | Percent (`%`) | `19.0%` | `8.8%` – `15.7%` |

### 4.4 Current Health Expenditure by Financing Agent (Tables 9.25 & 9.26, 2016–2023)

Each financing agent category below appears across **three parallel variable families**:

1. `che_php_mil_<agent_slug>` — Expenditure amount in **Million PHP** at current prices (`2016–2023`, Table 9.25)
2. `che_growth_pct_<agent_slug>` — Year-on-year growth rate in **Percent (`%`)** (`2017–2023`; `NaN` in `2016`, Table 9.25)
3. `che_share_pct_<agent_slug>` — Share of Total Current Health Expenditure in **Percent (`%`)** (`2016–2023`, Table 9.26)

**Financing Agent Hierarchy & `<agent_slug>` Reference:**

| Hierarchy Level | `<agent_slug>` | Raw PSA Financing Agent Label |
| --- | --- | --- |
| **Root Total** | `total_che` | `Total Current Health Expenditure` |
| **Tier 1 (Public)** | `gen_gov` | `General Government` |
| ├─ Tier 2 | `central_gov` | `Central Government` |
| │  ├─ Tier 3 | `doh` | `Department of Health` |
| │  └─ Tier 3 | `other_central_ministries` | `Other ministries and public units (belonging to central government)` |
| ├─ Tier 2 | `lgu` | `State/Regional/Local government` |
| └─ Tier 2 | `social_security_agency` | `Social security agency` |
| ├─ Tier 3 | `social_health_insurance_agency` | `Social Health Insurance Agency (PHIC)` |
| └─ Tier 3 | `other_social_security_agency` | `Other social security agency (GSIS, SSS)` |
| **Tier 1 (Private Ins.)** | `insurance_corporations` | `Insurance corporations` |
| └─ Tier 2 | `commercial_insurance_companies` | `Commercial insurance companies` |
| **Tier 1 (Corporate)** | `corporations` *(or `corporations_total`)* | `Corporations (Other than insurance corporations)` |
| ├─ Tier 2 | `health_management_and_provider_corporations` | `Health management and provider corporations` *(HMOs)* |
| └─ Tier 2 | `corporations_non_providers` *(if patched)* | `Corporations (Other than providers of health services)` |
| **Tier 1 (Household)** | `households` | `Households` *(Out-of-Pocket payments)* |
| **Tier 1 (External)** | `rest_of_world` | `Rest of the World` *(Foreign grants/ODA)* |

### 4.5 Accounting Identities (Hold Row-Wise)

Do **not** sum all financing-agent `che_php_mil_*` columns together, as Tier 2 and Tier 3 rows are sub-components of Tier 1 totals:

```text
che_php_mil_total_che              ≈ che_php_mil_gen_gov + che_php_mil_insurance_corporations + che_php_mil_corporations_total + che_php_mil_households + che_php_mil_rest_of_world
che_php_mil_gen_gov                ≈ che_php_mil_central_gov + che_php_mil_lgu + che_php_mil_social_security_agency
che_php_mil_central_gov            ≈ che_php_mil_doh + che_php_mil_other_central_ministries
che_php_mil_social_security_agency ≈ che_php_mil_social_health_insurance_agency + che_php_mil_other_social_security_agency

```

---

## 5. UNITS AND SCALING

Pay close attention to differing peso scales across source tables when combining columns:

| Variable Group | Unit Scale | Multiplier to Nominal PHP | 2023 Verification Value |
| --- | --- | --- | --- |
| `the_php_bil`, `che_php_bil`, `gdp_php_bil`, `t922_*_php_bil` | **Billion PHP** | `1 × 10⁹` | `the_php_bil = 1,437.4` (`₱1.4374T`) |
| `che_php_mil_*` (Table 9.25) | **Million PHP** | `1 × 10⁶` | `che_php_mil_total_che = 1,240,289.75` (`₱1.2403T`) |
| `per_capita_the_php` (Table 9.24) | **Exact PHP** | `1.0` | `per_capita_the_php = 11,082.68` (`₱11,082.68`) |
| All `*_pct*` variables | **Percent (`0–100`)** | `0.01` (for proportion) | `the_pct_gdp = 5.9` (`5.9%`) |

---

## 6. ERA COVERAGE MATRIX & STRUCTURAL BREAKS

| Variable Family | Source Table | Coverage | Missing / Notes |
| --- | --- | --- | --- |
| Macro THE, CHE, GDP (§4.1) | Table 9.23 | **2016–2023** | Complete 8-year series |
| Per Capita THE (§4.2) | Table 9.24 | **2016–2023** | Complete 8-year series (`2015-16` growth mapped to `2016`) |
| Policy Targets vs. Actual (§4.3) | Table 9.22 | **2017–2023** | `NaN` in `2016` |
| Financing Agent Amounts (§4.4) | Table 9.25 | **2016–2023** | Complete 8-year series |
| Financing Agent Growth (§4.4) | Table 9.25 | **2017–2023** | `NaN` in `2016` (first year of series) |
| Financing Agent % Shares (§4.4) | Table 9.26 | **2016–2023** | `NaN` where source reports `"a/"` (`< 0.05%`, e.g., `other_social_security_agency` and `rest_of_world`) |

**Key analytic patterns & structural breaks to flag:**

**(a) 2020–2021 COVID-19 Public Spending Surge.** Central Government (`che_php_mil_central_gov`) and Department of Health (`che_php_mil_doh`) spending surged dramatically during the pandemic—DOH expenditure jumped `+68.40%` in `2020` (`₱152.8B`) and `+91.09%` in `2021` (`₱291.9B`), pushing `the_pct_gdp` from `4.6%` (2019) to `6.4%` (2021) before normalizing to `5.9%` in `2023`.

**(b) Diverging PhilHealth Share Indicators (`Table 9.22` vs. `Table 9.26`).** In `2023`, Table 9.22 reports `t922_philhealth_pct_the = 8.8%` (PhilHealth as a share of **Total** Health Expenditure, compared against the `19.0%` target), whereas Table 9.26 reports `che_share_pct_social_health_insurance_agency = 10.2%` (PhilHealth as a share of **Current** Health Expenditure). Always cite which denominator (`THE` vs. `CHE`) is used.

**(c) Consistent LGU Health Spending Trajectory (`che_php_mil_lgu`).** Unlike central government spending which spiked in 2021 and contracted in 2022 (`-24.13%`), `che_php_mil_lgu` grew steadily every single year from `₱43,360.04M` (`2016`) to `₱115,452.90M` (`2023`), accelerating after the 2022 Mandanas-Garcia NTA expansion.

---

## 7. PANEL KEYS & CROSS-DATASET LINKAGE

**Primary key:** `(region, fiscal_year)` where `region == "PHL"`

Use this dataset as a national macroeconomic denominator or benchmark when analyzing BLGF LGU health expenditures (`healthexp` in `lgu_finance_1992_2025.parquet`):

```python
import pandas as pd

fin = pd.read_parquet("output/national_health_finance_2016_2023.parquet")
sre = pd.read_parquet("output/lgu_finance_1992_2025.parquet")

# Example: Compare aggregated BLGF LGU health expenditures against PSA PNHA LGU health spending
sre_natl = (
    sre[sre["fiscal_year"].between(2016, 2023)]
    .groupby("fiscal_year", as_index=False)["healthexp"]
    .sum()
)
comparison = fin[["fiscal_year", "che_php_mil_lgu", "t922_lgu_pct_the"]].merge(
    sre_natl, on="fiscal_year", how="inner"
)

```

---

## 8. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **National-only grain** | Only `region == "PHL"` exists (`8` rows total) | Join on `fiscal_year` only; do not join on regional codes |
| **Nested hierarchy** | Table 9.25/9.26 rows include both parent totals and sub-components | Sum only mutually exclusive Tier 1 agents (`gen_gov`, `insurance_corporations`, `corporations_total`, `households`, `rest_of_world`) |
| **Corporate slug collision (v1.0)** | Without the parenthetical check, `Corporations (Other than providers of health services)` overwrites `Corporations (Other than insurance corporations)` | Apply the `slugify_agent()` patch so both `corporations_total` and `corporations_non_providers` are retained (`65` cols) |
| **Mixed peso units** | Table 9.23 is in Billions, Table 9.25 is in Millions, Table 9.24 is in Exact Pesos | Multiply `che_php_mil_*` by `1e6` or `the_php_bil` by `1e9` before comparing against BLGF LGU pesos |
| **`"a/"` negligible cells** | Table 9.26 marks shares `< 0.05%` as `"a/"` (parsed as `NaN`) | Treat `NaN` in `che_share_pct_other_social_security_agency` and `che_share_pct_rest_of_world` as `< 0.05%` |
| **2016 missing growth/targets** | Table 9.22 starts in 2017; Table 9.25 growth rates start in 2017 | Filter `fiscal_year >= 2017` when plotting target gaps or YoY growth rates |

---

## 9. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_health_finance.py` (v1) |
| Inspection script | `scripts/inspect_health_finance.py` (v1) |
| Input files | `data/PSA/Health_Finance/raw/TABLE 9.{22,23,24,25,26} *.csv` (5 files) |
| Interval mapping | Maps period growth columns (e.g., `2015-16`, `2022-2023`) to the terminal `fiscal_year` (`2016`, `2023`) |
| Missing-value parsing | Converts `".."`, `"..."`, `"-"`, `"a/"` to `NaN` |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\national_health_finance_2016_2023.* -Algorithm MD5` |

---

## 10. POLICY DECISION SUPPORT APPLICATIONS

### 10.1 Universal Health Care (UHC) Financial Protection Tracker

**Decision problem.** Is the Philippines achieving its UHC goal of reducing household Out-of-Pocket (`OOP`) medical spending while expanding PhilHealth social health insurance coverage?

**Tool output.** Longitudinal gap dashboard comparing `t922_oop_pct_the` (actual `38.3%` vs. `45.0%` target) and `t922_philhealth_pct_the` (actual `8.8%` vs. `19.0%` target), highlighting the post-pandemic drop in PhilHealth's share of total health financing.

**Primary user.** PhilHealth Board, DOH Health Policy Development and Planning Bureau (HPDPB), Congress.

### 10.2 Post-Mandanas LGU vs. National Health Spending Rebalancing Monitor

**Decision problem.** Following the 2022 Mandanas-Garcia ruling, how much of the public health financing burden shifted from the Department of Health (`che_php_mil_doh`) to Local Government Units (`che_php_mil_lgu`)?

**Tool output.** Stacked financing-share decomposition (`che_share_pct_doh`, `che_share_pct_lgu`, `che_share_pct_social_health_insurance_agency`, `che_share_pct_households`) cross-referenced against regional LGU health expenditure growth from BLGF `SRE`.

**Primary user.** DBM, DOF, DILG, League of Provinces/Cities/Municipalities.

### 10.3 Macro Health Investment & GDP Elasticity Benchmark

**Decision problem.** How responsive is national health expenditure (`the_php_bil`, `per_capita_the_php`) to macroeconomic GDP growth (`gdp_php_bil`), and did public health spending sustain its pandemic-era gains?

**Tool output.** Macro-fiscal benchmark series tracking `the_pct_gdp`, `che_pct_gdp`, and `per_capita_the_growth_pct` (`2016–2023`) as baseline context for regional and LGU health budget scorecards.

**Primary user.** NEDA, DOF Fiscal Policy and Planning Office, academic researchers.

---

## 11. CITATION

When using this dataset, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *National Health Care Financing and Expenditure Panel Dataset, 2016–2023* [national_health_finance_2016_2023.parquet]. Derived from the Philippine Statistics Authority (PSA) Philippine Statistical Yearbook, Chapter 9: Vital, Health, and Nutrition Statistics / Philippine National Health Accounts (OpenSTAT). [https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true](https://openstat.psa.gov.ph/PXWeb/pxweb/en/DB/DB__3S__C9/?tablelist=true)

---

## 12. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-01 | Initial release: Consolidated PSA PSY Tables 9.22, 9.23, 9.24, 9.25, and 9.26 into a national annual health financing panel (`2016–2023`). |

---

**End of Document.**