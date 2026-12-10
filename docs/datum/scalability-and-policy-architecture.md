# TATAG-PONDO Scalability, Policy Implementability & Governance Architecture

This document records the three-phase architectural, analytical, and institutional remediation completed across TATAG-PONDO to remove cold-start and payload bottlenecks, resolve analytical and temporal blind spots, and support closed-loop multi-tier LDRRMF and flood-control oversight.

---

## 1. Architecture Summary (Phases 1–3)

### Phase 1 — Compute, Memory & Network Scalability
- **Panel pairing optimization ([panels.py](../../suri_pondo/panels.py)):** Replaced inner `df.iterrows()` scans inside `_split_pair` and `_spelling_splits` with pre-bucketed `to_dict("records")` lookups while preserving identical split counts across FY2019–FY2025 (`{2019: 105, 2020: 21, 2021: 99, 2022: 110, 2023: 1, 2024: 7, 2025: 63}`).
- **DuckDB column/filter pushdown ([flood_contracts.py](../../suri_pondo/flood_contracts.py), [duckdb_store.py](../../suri_pondo/duckdb_store.py)):** Eliminated full 248k-row DPWH pandas loading in favor of targeted DuckDB Parquet SQL queries for national context, regional rollups, and the active/terminated flood-control pipeline (`35,966` Flood Control & Drainage rows; `7,948` active/terminated contracts across `6,761` On-Going, `136` Terminated, `118` Not Yet Started, and `933` For Procurement).
- **Bounded LRU & GeoJSON parse caching ([supplemental.py](../../suri_pondo/supplemental.py), [budget_flow.py](../../suri_pondo/budget_flow.py), [web.py](../../suri_pondo/web.py)):** Added `Supplemental.parsed_boundary` lazy geometry parsing, bounded `_EXPLORE_CACHE` keyed on object identities + fiscal year, `BudgetFlow` sorted index caches + lazy `_parsed_geometry`, and bounded `_region_map_cache` in `FloodContracts`.
- **Wire compression, cache policy & server-side map filters ([web.py](../../suri_pondo/web.py), [ExploreMap.tsx](../../frontend/src/ExploreMap.tsx)):** Added `GZipMiddleware(minimum_size=1024)` and `Cache-Control` response headers on read-only endpoints; implemented server-side `decline`, `result`, `q`, and `bbox` filtering on `/api/explore/map` and `/api/budget-flow/map`; removed the multi-request `cohortIds` `/api/agenda` fan-out in `ExploreMap.tsx`.

### Phase 2 — Analytical Integrity & Screening Precision
- **Provincial vs. component LGU population deduplication ([web.py](../../suri_pondo/web.py), [Simulator.tsx](../../frontend/src/Simulator.tsx)):** Added `_deduped_population()` using `city_class` and 5-digit province PSGC prefixes so component cities and municipalities nested inside a flagged province are not double-counted (`5,006,434` overlapping residents removed on FY2024 flagged baseline), while independent cities (`HUC` and `ICC`) are retained.
- The [annual screening API](../../suri_pondo/web.py) uses exact `Decimal` comparisons for one- and two-year scenarios. A one-year screen counts 23 additional usable FY2024 filings and carries the applied rule from the Simulator into Priority Explorer, its map, and CSV export.
- **Triage tiering & data-quality signals ([panels.py](../../suri_pondo/panels.py), [web.py](../../suri_pondo/web.py), [Brief.tsx](../../frontend/src/Brief.tsx)):** Added non-destructive `triage_tier` annotations on `/api/agenda` JSON (preserving exact `/api/agenda.csv` schema) and `/api/simulator`, plus `data_quality_summary(year)` and `data_quality_signals(year, key)` flagging exact 100.0% 70% execution (`149` FY2024 filings nationally; `70/120 = 58.3%` in BARMM) and indicative <5% ARI proxy checks (`981/1,701` assessable LGUs).
- **NIR temporal continuity screening ([supplemental.py](../../suri_pondo/supplemental.py), [web.py](../../suri_pondo/web.py), [Overview.tsx](../../frontend/src/Overview.tsx)):** Added `GET /api/continuity` to bridge `_spelling_splits` pairs across regional transfers (Negros Island Region), recovering `63` pairs (`18` flagged -> `1,695` assessable / `217` flagged) in FY2025 and `7` pairs (`2` flagged) in FY2024 without mutating strict baseline metrics.
- **Regional map filter parity & RA 9184 above-ABC checks ([flood_contracts.py](../../suri_pondo/flood_contracts.py), [FloodDossier.tsx](../../frontend/src/FloodDossier.tsx)):** Replaced `FloodQuery` ignore behavior on `/api/flood-contracts/regions-map` with `FloodRegionMapQuery` applying `region`, `office`, `reason`, and `q`; surfaced server `peer_median_pct` and `above_abc` / `above_abc_note` (`768` pilot contracts with `cost > ABC`).

### Phase 3 — Institutional Scalability, Governance & Connectors
- **Quarterly BLGF LIFT ingestion ([quarterly.py](../../suri_pondo/quarterly.py), [ingest_quarterly_ldrrmf.py](../../scripts/ingest_quarterly_ldrrmf.py)):** Validates quarterly LDRRMF CSV/Parquet/XLSX rows with exact `Decimal` arithmetic (`app_70`, `obligated_70`, `disbursed_70`, `app_30`, `obligated_30`, `disbursed_30`) and powers `GET /api/quarterly/status` + `GET /api/quarterly/screen` separating obligation lag from cash-disbursement lag.
- **Opt-in closed-loop hearing docket persistence ([docket_store.py](../../suri_pondo/docket_store.py), [HearingAgenda.tsx](../../frontend/src/HearingAgenda.tsx), [agendaStore.ts](../../frontend/src/lib/agendaStore.ts)):** When `TATAG_PONDO_DOCKET_DB` is unset, `SURI_PONDO_DB` / `reviews.sqlite3` stays absent and dockets remain purely browser-local (`POST /api/dockets` returns `503`). When `TATAG_PONDO_DOCKET_DB` is configured, activates SQLite WAL persistence, optimistic locking (`expected_version`, `409` on conflict), optional shared-token auth (`TATAG_PONDO_API_TOKEN`), RBAC (`viewer` read-only, `analyst` drafting, `secretariat`/`chair` case closure/escalation), and an immutable `audit_log` table. Added client-side JSON packet import (`Import JSON`) and convening authority presets.
- **PSGC-keyed NTA evidence & bbox filtering ([budget_flow.py](../../suri_pondo/budget_flow.py), [build_budget_flow.py](../../analysis/build_budget_flow.py)):** Added `Evidence.psgc_lgu` with collision/unknown-PSGC validation, `?bbox=` viewport filtering on `/api/budget-flow/map`, and `--fiscal-year` / `--allow-unpinned` flags on `build_budget_flow.py`.
- **Inter-agency connectors, atomic snapshots & decoupled deployment ([connectors.py](../../suri_pondo/connectors.py), [acquire_supplemental_data.py](../../scripts/acquire_supplemental_data.py), [sync_agency_feeds.py](../../scripts/sync_agency_feeds.py), [stage_cloud_run.py](../../deploy/stage_cloud_run.py)):** Implemented DuckDB-backed bulk PhilGEPS extraction (`philgeps_duckdb_extract`), `load_aip_registry`, `load_hazard_table`, atomic `snapshot-<sha256>` + `CURRENT` snapshot publication, and `--data-mode external` staging in `deploy/stage_cloud_run.py`.

---

## 2. Configuration Reference

| Variable / Flag | Purpose | Default / Behavior when unset |
| --- | --- | --- |
| `TATAG_PONDO_DATA_DIR` | Root directory containing `LGF/`, `BetterGov/`, `external/` Parquet and JSON snapshots | Repository `data/` directory |
| `TATAG_PONDO_DOCKET_DB` | Path to opt-in SQLite WAL database for shared hearing dockets & immutable audit logs | Unset (disabled; browser-local drafts only; `GET /api/dockets/status` returns `enabled: false`; no SQLite file created) |
| `TATAG_PONDO_API_TOKEN` | Required `X-Tatag-Token` header for mutating requests on `/api/dockets/*` | Unset (no token header required when docket store enabled) |
| `TATAG_PONDO_QUARTERLY_PATH` | Path to validated quarterly BLGF LIFT Parquet/CSV snapshot for `/api/quarterly/screen` | Unset (`GET /api/quarterly/status` returns `configured: false`) |
| `TATAG_PONDO_HAZARD_PATH` | Path to PSGC-keyed hazard exposure CSV/Parquet file for `/api/brief` `hazard_context` | Unset (`hazard_context.status = "unavailable"`) |
| `TATAG_PONDO_AIP_PATH` | Path to Annual Investment Program JSON/Parquet registry for `GET /api/aip` | Unset (`programs: []`) |
| `deploy/stage_cloud_run.py --data-mode` | Both modes include the curated national budget register. `bundled` copies the other runtime snapshots into the container directory. `external` loads those snapshots from a volume via `TATAG_PONDO_DATA_DIR`. | `bundled` |

---

## 3. Institutional Governance & JMC / SLA Operating Model

TATAG-PONDO acts as a multi-agency decision-support and hearing triage workstation under Joint Memorandum Circular (JMC) review workflows (RA 10121 §21, COA Circular 2012-002, RA 7160 §322, and RA 9184 §31 / RA 12009):

| Institutional Actor | Operational Scope | Access Role (`X-Tatag-Role`) | SLA / Deliverable |
| --- | --- | --- | --- |
| **BLGF Regional Offices** | Ingest quarterly LIFT LDRRMF CSV/XLSX via `ingest_quarterly_ldrrmf.py`; verify exact 100.0% execution & 5% ARI anomalies | `analyst` | Quarterly submission validation within T+15 days of LIFT cutoff |
| **LDRRMC & Sanggunian Finance** | Export local Priority / Brief packets; file LGU response explaining obligation lag vs. Special Trust Fund carryovers | `analyst` | Formal written explanation & AIP subledger reconciliation within **30 calendar days** |
| **RDRRMC Secretariat** | Convene multi-LGU hearings (`HearingAgenda`), track `requested` / `responded` dispositions, audit JSON/CSV packet trails | `secretariat` | Issue Notice to Explain; verify submitted documentary evidence |
| **RDRRMC Chair / COA Audit Liaison** | Final `verified_closed` resolution or `escalated` referral for persistent non-compliance or `>100% ABC` contracts | `chair` | **90-day corrective action review**; statutory audit escalation |
| **DPWH District Engineering Offices & DEPDev/RDC** | Reconcile On-Going/Terminated flood portfolio (`active-portfolio`) and variation orders against PCMA/GAA records | `viewer` / `analyst` | Variation-order & target-extension verification on flagged dossiers |
| **Public / Civil Society Observers** | Read-only analytical inspection across overview, explorer, flood contracts, and fiscal maps (all public GET routes) | `viewer` | Zero write privileges; `GET`-only analytical endpoints |

---

## 4. Empirical Performance & Payload Benchmarks

Measured locally on this workspace comparing pre-remediation baseline observations against post-remediation execution using a clean Python 3.14 `.venv` subprocess and ASGI test calls (`Accept-Encoding: gzip`):

| Metric / Endpoint | Baseline (Pre-Remediation) | Post-Remediation (Observed) | Change / Wire Reduction |
| --- | --- | --- | --- |
| `Panels()` cold load time | `17.91s` | **`3.99s`–`4.02s`** | **4.45×–4.49× faster** (`-77.7%`) |
| Full eager backend load (`Panels` + `BudgetFlow` + `Supplemental` + `FloodContracts`) | `19.82s` | **`6.30s`** (`3.99s` + `0.25s` + `0.14s` + `1.93s`) | **3.15× faster** (`-68.2%`) |
| Eager startup peak RSS | `967.4 MB` | **`828.7 MB`** (`461.8 MB` after `Panels()`; `944.2 MB` peak after full map JSON) | **`-138.7 MB`** startup RSS |
| `/api/overview?year=2024` | Uncompressed JSON | `178.14 ms` warm · `27.0 KB` raw -> **`5.5 KB` gzipped** | **`-79.6%` bytes on wire** |
| `/api/explore/map?year=2024` | `2.81 MB` uncompressed · `715–1228 ms` map range | `1321.33 ms` warm (incl. live gzip of `2,837.1 KB`) -> **`563.2 KB` gzipped** (+ server `decline`/`result`/`q`/`bbox` filters) | **`-80.1%` bytes on wire** |
| `/api/budget-flow/map` | `715–1228 ms` map range, uncompressed | `511.5 ms` warm · `597.6 KB` raw -> **`205.3 KB` gzipped** (+ `?bbox=` filter) | **`-65.6%` bytes on wire** |
| `/api/flood-contracts/regions-map` | `715–1228 ms` map range, ignoring queue filters | `495.33 ms` warm · `630.3 KB` raw -> **`208.6 KB` gzipped** (+ working `FloodRegionMapQuery` filters) | **`-66.9%` bytes on wire** |
| `/api/flood-contracts/active-portfolio` | Unavailable (pilot Completed subset only) | **`148.7 ms`** warm · `20.1 KB` raw -> **`4.5 KB` gzipped** (DuckDB over `35,966` Flood Control rows) | **`-77.6%` bytes on wire** |
| `/api/simulator?year=2024` | Uncompressed JSON | **`137.36 ms`** warm · `22.2 KB` raw -> **`5.1 KB` gzipped** | **`-77.0%` bytes on wire** |
| `/api/registry` | Uncompressed JSON | **`18.5 ms`** warm · `14.5 KB` raw -> **`4.3 KB` gzipped** | **`-70.3%` bytes on wire** |
