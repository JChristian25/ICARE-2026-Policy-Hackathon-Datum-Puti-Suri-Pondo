# BETTERGOV OPENHALALAN & POLITICAL DYNASTY SUITE (2001–2025)

## Official Data Dictionary

| Metadata | Details |
| --- | --- |
| **Suite Name** | `BetterGov_OpenHalalan` (3 relational output datasets) |
| **Version** | 1.0 |
| **Date of Publication** | 04 December 2026 |
| **Publisher** | ICARE 2026 Policy Hackathon — Data Team |
| **Source Authority** | Commission on Elections (COMELEC) certified election results compiled in **OpenHalalan** (Leung et al., v2.0 / BetterGov.PH) |
| **Coverage** | `2001–2025` (`9` synchronized national and local election cycles: `2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025`) across `18` regions, `88` provincial units, and `1,517` cities/municipalities (`Dataset A` & `C`); `2004–2022` (`7` election cycles) for graph-clustered dynasty networks (`Dataset B`) |
| **Unit of Observation** | Elected official per seat-cycle (`Dataset A` & `B`); `province_norm` × `election_year` (`Dataset C`) |
| **Dimensions** | `157,333 × 23` (`openhalalan_nle_winners_2001_2025`), `122,367 × 16` (`openhalalan_political_dynasty_2004_2022`), and `1,001 × 17` (`openhalalan_province_election_panel_2001_2025`) |
| **License** | Open Database License (`ODbL v1.0`) — OpenHalalan / BetterGov.PH. Cite source in all hackathon outputs. |

---

## 1. FILE DISTRIBUTION

The two raw OpenHalalan CSV releases (`NLE_Winners_2004-2025.csv`, `18.2 MB`, `157,333 × 14`; and `political_dynasty_v8.5.csv`, `11.5 MB`, `122,367 × 11`) have been cleaned, standardized on `region` and `province_norm`, linked via normalized person keys (`person_key`), enriched with longitudinal incumbency/re-election flags and surname Herfindahl-Hirschman Index (`surname_hhi`) concentration metrics, and exported inside `output/BetterGov_OpenHalalan/` as **3 relational datasets**:

| Dataset Stem (`output/BetterGov_OpenHalalan/`) | Formats | Dimensions | Analytical Grain | Recommended Use |
| --- | --- | --- | --- | --- |
| `openhalalan_nle_winners_2001_2025` | `.parquet`, `.csv` | `157,333 × 23` | Individual election winner × `election_year` (`2001–2025`) | Multi-decade incumbency & career-length tracking, gender representation (`sex`), party-switching forensics, and cross-linking 2004–2022 dynasty community IDs |
| `openhalalan_political_dynasty_2004_2022` | `.parquet`, `.csv` | `122,367 × 16` | Subnational winner × `election_year` (`2004–2022`) | Graph-based political family network analysis (`community_id`, `community_year_size`), "fat" concurrent vs. "thin" sequential dynasty measurement, and weighted office power (`position_weight`) |
| `openhalalan_province_election_panel_2001_2025` | `.parquet`, `.csv`, `.xlsx` | `1,001 × 17` | `province_norm` × `election_year` (`2001–2025`) | Direct econometric & scorecard joins against BLGF LGU Fiscal (`SRE`/`ARI`/`LDRRMF`/`SEF`), PSA Poverty (`SAE`/`FIES`), and DPWH infrastructure datasets |

Parquet preserves nullable integer (`Int64`), string (`string`), and floating-point (`float64`) dtypes cleanly.

---

## 2. DOCUMENT CONVENTIONS

| Convention | Meaning |
| --- | --- |
| **Canonical code** | Standardized `snake_case` variable name in the consolidated Parquet/CSV/XLSX outputs (e.g., `election_year`, `person_key`, `province_norm`, `community_id`, `surname_hhi`) |
| **Person matching key (`person_key`)** | Deterministic uppercase string `LAST_NAME::FIRST_NAME::MIDDLE_INITIAL` used to track individuals across election cycles and join `NLE_Winners` with `political_dynasty_v8.5` |
| **Binary flags (`Int64`)** | `is_national_office`, `is_reelected_same_office`, `is_dynasty_network` (`1` = True, `0` = False) |
| **Percentage & HHI units** | `*_pct` = Percentage (`0–100` scale); `surname_hhi` = Herfindahl-Hirschman Index on a `0–10,000` scale ($\sum s_i^2 \times 10,000$, where $s_i$ is surname $i$'s share of provincial seats) |

---

## 3. DATASET A: `openhalalan_nle_winners_2001_2025` (`157,333 rows × 23 columns`)

*(Note: Despite the raw filename `NLE_Winners_2004-2025.csv`, the table spans **all 9 election cycles from `2001` through `2025**`.)*

### 3.1 Election Cycle, Office & Party Identifiers (6 columns)

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `election_year` | `Year` | `Int64` | Synchronized Philippine National and Local Election (`NLE`) cycle year (`9` cycles) | `2001`, `2004`, `2007`, `2010`, `2013`, `2016`, `2019`, `2022`, `2025` |
| `position` | `Position` | `string` | Standardized elected office title (`10` distinct offices) | `"COUNCILOR"` (`118,203`), `"VICE MAYOR"` (`14,419`), `"MAYOR"` (`14,398`), `"PROVINCIAL BOARD MEMBER"` (`6,737`), `"MEMBER, HOUSE OF REPRESENTATIVES"` (`2,108`), `"VICE GOVERNOR"` (`714`), `"GOVERNOR"` (`702`), `"SENATOR"` (`48`), `"PRESIDENT"` (`2`), `"VICE PRESIDENT"` (`2`) |
| `office_tier` | Derived | `string` | 4-tier administrative hierarchy grouping of `position` | `"National"`, `"Congressional"`, `"Provincial"`, `"City/Municipal"` |
| `is_national_office` | Derived | `Int64` | Binary flag identifying nationwide races (`PRESIDENT`, `VICE PRESIDENT`, `SENATOR`; `52` total records across `2016–2025`) | `0`, `1` |
| `party` | `Party` | `string` | Certified political party or coalition acronym (`421` distinct parties; `0.08%` null) | e.g., `"LP"`, `"NPC"`, `"IND"`, `"LAKAS-CMD"`, `"NP"`, `"PDPLBN"`, `"NUP"`, `"PFP"` |
| `region` | `Region` (normalized) | `string` | Standardized administrative region code join-ready with BLGF, PSA, and BetterGov suites (`"PHL"` assigned to national offices) | `"PHL"`, `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"NIR"`, `"BARMM"` |

### 3.2 Candidate Identity, Demographics & Provenance (10 columns)

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `person_key` | Derived | `string` | Standardized person matching key (`LAST_NAME::FIRST_NAME::MIDDLE_INITIAL`) for longitudinal tracking | e.g., `"ACNAM::CARMELO::M"` |
| `last_name` | `Last Name` | `string` | Cleaned uppercase family surname (`24,444` unique surnames) | e.g., `"ACNAM"`, `"AFOS"` |
| `first_name` | `First Name` | `string` | Cleaned uppercase given name (`19,165` unique given names; `0.05%` null) | e.g., `"CARMELO"`, `"DOMINADOR"` |
| `middle_name` | `Middle Name` | `string` | Cleaned uppercase maternal/middle name (`11.09%` null; recovered via COMELEC/DILG/panel matching for post-2013 cycles) | e.g., `"MANUBE"`, `"SIGABO"` |
| `middle_name_source` | `Middle Name Source` | `string` | Provenance of `middle_name` recovery in OpenHalalan pipeline (`17.57%` null) | `"original"`, `"comelec_lec"`, `"dilg"`, `"self-prior"`, `"v8.5"` |
| `honorific_title` | `Title` | `string` | Extracted honorific, professional, or traditional title (`1,140` non-null records) | e.g., `"ATTY."`, `"DOC"`, `"DATU"`, `"HADJI"`, `"BAI"`, `"PASTOR"`, `"ENGR."` |
| `full_name` | `Full Name` | `string` | Official ballot/canvass full name formatted `LAST, FIRST MIDDLE` (`88,280` distinct strings) | e.g., `"ACNAM, CARMELO MANUBE"` |
| `sex` | `Sex` | `string` | Candidate biological sex (`94.50%` populated; `8,652` missing) | `"M"` (`120,171`), `"F"` (`28,510`), `<NA>` |
| `sex_source` | `Sex Source` | `string` | Provenance of `sex` inference/records in OpenHalalan (`94.50%` populated) | `"prior"`, `"comelec_lec"`, `"self-prior"`, `"given-name"` |
| `province_norm` | `Province` | `string` | Uppercase normalized province or NCR/HUC jurisdiction (`88` distinct units; `<NA>` for `52` national-office rows) | e.g., `"ABRA"`, `"BULACAN"`, `"CEBU"`, `"METRO MANILA"` |
| `city_municipality` | `City` | `string` | Uppercase city or municipality name (`1,517` distinct localities; `<NA>` for provincial-level offices such as Governor/Board Member) | e.g., `"DANGLAS"`, `"LA PAZ"` |

### 3.3 Longitudinal Career & Linked Dynasty Attributes (6 columns)

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `terms_won_cum` | Derived | `Int64` | Cumulative election victories recorded for `person_key` across `2001–2025` (`1` = first observed win in dataset) | `1`–`9` |
| `is_reelected_same_office` | Derived | `Int64` | Binary flag (`1` = `person_key` won the exact same `position` and jurisdiction in the immediately preceding 3-year election cycle `t - 3`) | `0`, `1` |
| `community_id` | Linked from `Dataset B` | `Int64` | Graph-clustered political family network ID matched from `political_dynasty_v8.5` (`2004–2022` subnational races; `<NA>` for `2001`, `2025`, and unmatched records) | `0`–`653`, `<NA>` |
| `community_year_size` | Linked from `Dataset B` | `Int64` | Total elected officials belonging to `community_id` during `election_year` | `1`–`450+`, `<NA>` |
| `position_weight` | Linked from `Dataset B` | `Int64` | Hierarchical power weight assigned to the office in `political_dynasty_v8.5` (`5` = Executive/Congressional, `3` = Vice-Executive/Board, `2` = Councilor) | `2`, `3`, `5`, `<NA>` |
| `is_dynasty_network` | Linked from `Dataset B` | `Int64` | Binary flag (`1` = official shares an active `community_id` cluster with $\ge 2$ elected officials in that election cycle) | `0`, `1`, `<NA>` |

---

## 4. DATASET B: `openhalalan_political_dynasty_2004_2022` (`122,367 rows × 16 columns`)

Subnational elected officials across `7` election cycles (`2004, 2007, 2010, 2013, 2016, 2019, 2022`) with graph-based kinship/surname community clustering:

| Canonical code | Raw Source Field | Data Type | Description | Valid Values / Examples |
| --- | --- | --- | --- | --- |
| `election_year` | `Year` | `Int64` | Election cycle year (`7` cycles) | `2004`, `2007`, `2010`, `2013`, `2016`, `2019`, `2022` |
| `region` | `Region` (repaired) | `string` | Standardized region code (all `18,134` missing `2019` `Region` entries backfilled via `Province` lookup) | `"NCR"`, `"CAR"`, `"Region I"`–`"Region XIII"`, `"MIMAROPA"`, `"BARMM"` |
| `province_norm` | `Province` | `string` | Normalized uppercase province or NCR jurisdiction (`86` distinct units) | e.g., `"PALAWAN"`, `"ZAMBOANGA DEL NORTE"`, `"PANGASINAN"` |
| `position` | `Position` | `string` | Subnational elected office (`7` offices: `COUNCILOR`, `MAYOR`, `VICE MAYOR`, `PROVINCIAL BOARD MEMBER`, `MEMBER, HOUSE OF REPRESENTATIVES`, `GOVERNOR`, `VICE GOVERNOR`) | See left |
| `office_tier` | Derived | `string` | 3-tier subnational grouping | `"Congressional"`, `"Provincial"`, `"City/Municipal"` |
| `position_weight` | `Position Weight` | `Int64` | Office power weight (`5` = Governor / House Rep / Mayor; `3` = Vice Governor / Board Member / Vice Mayor; `2` = Councilor) | `2`, `3`, `5` |
| `party` | `Party` | `string` | Political party acronym (`431` distinct values; `0.92%` null) | e.g., `"LP"`, `"NPC"`, `"LAKAS-CMD"`, `"IND"` |
| `person_key` | Derived | `string` | Standardized matching key `LAST_NAME::FIRST_NAME::MIDDLE_INITIAL` | e.g., `"ACOSTA::CHERRY PIE::B"` |
| `last_name` | `Last Name` | `string` | Cleaned uppercase surname (`21,796` distinct surnames) | e.g., `"ACOSTA"`, `"OLVIS"` |
| `first_name` | `First Name` | `string` | Cleaned uppercase given name (`18,543` distinct given names) | e.g., `"CHERRY PIE"`, `"ANACLETO"` |
| `middle_name` | `Middle Name` | `string` | Cleaned uppercase middle name (`10.87%` null) | e.g., `"BALLESTEROS"`, `"HAMOY"` |
| `full_name_raw` | `Full Name` | `string` | Original `FIRST MIDDLE LAST` name string from `political_dynasty_v8.5.csv` | e.g., `"CHERRY PIE BALLESTEROS ACOSTA"` |
| `full_name_std` | Derived | `string` | Standardized `LAST, FIRST MIDDLE` string matching `Dataset A` | e.g., `"ACOSTA, CHERRY PIE BALLESTEROS"` |
| `community_id` | `Community` | `Int64` | Connected-component / Louvain kinship network cluster ID (`654` distinct clusters `0`–`653`; `0` denotes isolated singletons) | `0`–`653` |
| `community_year_size` | Derived | `Int64` | Number of elected officials in the same `community_id` during `election_year` | `1`–`450+` |
| `is_dynasty_network` | Derived | `Int64` | Binary flag (`1` = `community_year_size >= 2`, i.e., active multi-member political family network in that cycle) | `0`, `1` |

---

## 5. DATASET C: `openhalalan_province_election_panel_2001_2025` (`1,001 rows × 17 columns`)

Pre-aggregated `province_norm` × `election_year` longitudinal governance panel (`88` provincial/HUC units across `9` cycles, excluding `52` nationwide executive/senatorial records) for direct panel regressions:

| Canonical code | Data Type | Units | Description |
| --- | --- | --- | --- |
| `region` | `string` | — | Standardized administrative region code |
| `province_norm` | `string` | — | Normalized uppercase province/HUC name (`88` units) |
| `election_year` | `Int64` | Year | Election cycle (`2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025`) |
| `total_winners` | `int64` | Seats | Total subnational elected winners in `province_norm`-`election_year` |
| `municipalities_covered` | `int64` | LGUs | Distinct cities/municipalities represented in `province_norm`-`election_year` |
| `female_winners` | `int64` | Seats | Elected winners with `sex == "F"` |
| `known_sex_winners` | `int64` | Seats | Elected winners with non-null `sex` (`M` or `F`) |
| `reelected_incumbents` | `int64` | Seats | Winners re-elected to the exact same office from cycle `t - 3` |
| `dynasty_network_winners` | `int64` | Seats | Winners belonging to an active `community_id` dynasty network (`2004–2022`) |
| `unique_dynasty_communities` | `int64` | Clusters | Distinct `community_id` networks holding seats in `province_norm`-`election_year` |
| `unique_surnames` | `int64` | Surnames | Distinct `last_name` values among winning officials |
| `surname_hhi` | `float64` | HHI (`0–10,000`) | Provincial surname concentration Herfindahl-Hirschman Index ($\sum s_i^2 \times 10,000$), valid consistently across all 9 cycles (`2001–2025`) |
| `dominant_party` | `string` | — | Political party winning the plurality of seats in `province_norm`-`election_year` |
| `female_share_pct` | `float64` | Percent (`%`) | `(female_winners / known_sex_winners) × 100` |
| `reelection_rate_pct` | `float64` | Percent (`%`) | `(reelected_incumbents / total_winners) × 100` (`<NA>` for `2001` baseline cycle) |
| `dominant_party_share_pct` | `float64` | Percent (`%`) | Seat share (`%`) held by `dominant_party` |
| `dynasty_seat_share_pct` | `float64` | Percent (`%`) | `(dynasty_network_winners / total_winners) × 100` (`2004–2022`; `<NA>` for `2001` and `2025`) |

---

## 6. PANEL KEYS & CROSS-DATASET LINKAGE

* **Primary key (`Dataset A`):** `(election_year, position, region, province_norm, city_municipality, person_key)`
* **Primary key (`Dataset B`):** `(election_year, position, province_norm, person_key)`
* **Primary key (`Dataset C`):** `(province_norm, election_year)`

```python
import pandas as pd

winners = pd.read_parquet("output/BetterGov_OpenHalalan/openhalalan_nle_winners_2001_2025.parquet")
dynasty = pd.read_parquet("output/BetterGov_OpenHalalan/openhalalan_political_dynasty_2004_2022.parquet")
prov_panel = pd.read_parquet("output/BetterGov_OpenHalalan/openhalalan_province_election_panel_2001_2025.parquet")

# 1. Join Provincial Dynasty Concentration with BLGF LGU Fiscal Data (map fiscal_year to election term)
sre = pd.read_parquet("output/lgu_finance_1992_2025.parquet")
# Map each fiscal_year (e.g., 2022, 2023, 2024) to the governing election_year (2022)
sre["election_year"] = ((sre["fiscal_year"] - 2001) // 3) * 3 + 2001

```

---

## 7. DATA QUALITY AND KNOWN ISSUES

| Issue | Description | Required Handling |
| --- | --- | --- |
| **Surname/network matching is probabilistic, not genealogical** | Shared surnames or Louvain `community_id` links capture surname and middle-name co-occurrence; common surnames (e.g., `CRUZ`, `REYES`, `SANTOS`) can create false positives, while married women changing surnames may be under-linked | Interpret `is_dynasty_network` and `surname_hhi` as statistical structural indicators rather than legal proof of kinship, and avoid attributing wrongdoing to specific individuals |
| **Lower `community_id` match rate in `2016–2022` (`~36%–48%` vs. `~87%` in `2004–2013`)** | Because COMELEC post-2013 ballot records omitted middle names natively (`Middle Name` recovered heuristically in `NLE_Winners`), strict `LAST::FIRST::MI` joins match fewer records in `2016–2022` than in `2004–2013` | Use `openhalalan_political_dynasty_2004_2022` directly for `2004–2022` dynasty network counts, or match on `(election_year, province_norm, position, last_name, first_name)` when middle names are missing |
| **`2001` baseline & `2025` cycle boundaries** | `is_reelected_same_office` is `0` in `2001` (first observed cycle in the series), and `community_id` covers `2004–2022` only | Use `surname_hhi` from `Dataset C` when running regressions across all `9` cycles (`2001–2025`) |
| **National-level rows (`52` records in `Dataset A`)** | `PRESIDENT`, `VICE PRESIDENT`, and `SENATOR` winners (`2016–2025`) have `province_norm = <NA>` and `region = "PHL"` | Filter `is_national_office == 0` before computing regional or provincial aggregates (already applied in `Dataset C`) |

---

## 8. PROVENANCE AND REPRODUCIBILITY

| Item | Detail |
| --- | --- |
| Consolidation script | `scripts/consolidate_bettergov_openhalalan.py` (v1) |
| Inspection script | `scripts/inspect_bettergov_openhalalan.py` (v1) |
| Input files | `data/BetterGov/OpenHalalan/raw/NLE_Winners_2004-2025.csv` (`157,333 × 14`) and `data/BetterGov/OpenHalalan/raw/political_dynasty_v8.5.csv` (`122,367 × 11`) |
| Normalization & enrichment | Standardizes `region` (`18` regions + `PHL`), repairs `18,134` null `2019` `Region` rows in `political_dynasty_v8.5.csv`, generates `person_key`, computes longitudinal `terms_won_cum` and `is_reelected_same_office`, links `community_id` networks, and aggregates `openhalalan_province_election_panel_2001_2025` (`1,001 × 17`) |
| Determinism | Fully deterministic; no random components |
| Checksums | `Get-FileHash output\BetterGov_OpenHalalan\* -Algorithm MD5` |

---

## 9. POLICY DECISION SUPPORT APPLICATIONS

### 9.1 Political Competition, Dynasty Concentration & LGU Fiscal Performance Index

**Decision problem.** Empirical research on Philippine local governance examines how political concentration and multi-term incumbency affect local revenue mobilization, infrastructure allocation, and poverty reduction.

**Tool output.** Provincial Governance & Fiscal Accountability Scorecard linking `openhalalan_province_election_panel_2001_2025` (`dynasty_seat_share_pct`, `surname_hhi`, `reelection_rate_pct`) with BLGF `ARI`/`SRE` local revenue effort, `LDRRMF` utilization, and PSA `SAE` poverty incidence.

**Primary user.** DILG Bureau of Local Government Supervision, DBM, NEDA, academic & civil society governance researchers.

### 9.2 Women's Political Representation & Party System Stability Tracker

**Decision problem.** While female local representation rose from `16.93%` (`2004`) to `21.58%` (`2019`), subnational representation remains uneven across regions (`5.45%` in Mountain Province vs. `24.14%` in La Union in `2022`) and executive vs. legislative tiers.

**Tool output.** Subnational Gender Representation & Party Turnover Monitor tracking female share by `office_tier` (`Mayor`/`Governor` vs. `Councilor`/`Board Member`) and party switching across `2001–2025`.

**Primary user.** Philippine Commission on Women (PCW), COMELEC, parliamentary & electoral reform advocates.

---

## 10. CITATION

When using any dataset in this suite, cite as:

> ICARE 2026 Policy Hackathon — UP-NCPAG GRIT Labs. (2026). *BetterGov OpenHalalan Election Winners (2001–2025), Political Dynasty Network (2004–2022), and Provincial Governance Panel Datasets* [openhalalan_nle_winners_2001_2025.parquet; openhalalan_political_dynasty_2004_2022.parquet; openhalalan_province_election_panel_2001_2025.parquet]. Derived from OpenHalalan (Leung et al., v2.0, `ODbL v1.0`) and BetterGov.PH.

---

## 11. VERSION HISTORY

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-04 | Initial release: Normalized `NLE_Winners_2004-2025.csv` (`157,333 × 23`), repaired and normalized `political_dynasty_v8.5.csv` (`122,367 × 16`), and generated `openhalalan_province_election_panel_2001_2025` (`1,001 × 17`) in `output/BetterGov_OpenHalalan/`. |

---