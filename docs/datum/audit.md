# TATAG-PONDO architecture and data audit

**Scope.** Current working tree based on `605ad08`, including existing frontend and API changes. The review covers the FastAPI/React workspace, bundled analytical data, supplemental builders, and the path from screening to evidence and hearing exports. The refresh findings identify which behavior was reproduced in isolation.

## Reproduced findings

| Priority | Finding and impact | Verification and acceptance check |
| --- | --- | --- |
| High | **The documented frozen Bun install fails.** `gsap` is declared in `frontend/package.json` and the pnpm lockfile. Bun reports that it was added since `bun.lock` was saved. The README and generated registry both tell a new user to run the frozen Bun install. | `bun install --frozen-lockfile --ignore-scripts --lockfile-only` fails from `frontend/`. Align the documented install command, registry command and chosen lockfile. Verify a clean installation using that command. [Manifest](../../frontend/package.json) · [Bun lock](../../frontend/bun.lock) · [pnpm lock](../../frontend/pnpm-lock.yaml) · [Registry generator](../../scripts/acquire_supplemental_data.py) |
| High | **The supported frontend build stops at type checking.** The hearing agenda passes `{ replace: true }` to `navigate`, whose second argument is a boolean. A clean production build runs TypeScript before Vite. | `tsc --noEmit` returns `TS2345` at the call. Verify the supported build and the hearing action's URL replacement with a fresh browser build after correction. [Call site](../../frontend/src/HearingAgenda.tsx#L757) · [Router](../../frontend/src/lib/router.ts) · [Build script](../../frontend/package.json) |
| Medium | **The regional infrastructure endpoint advertises queue filters it does not apply.** It accepts the shared `FloodQuery` but only uses `year`, `typeof_work`, and `threshold_days` to derive its portfolio. The current map is a broader summary than the filtered queue. | Live HTTP returned identical map JSON with and without `region=Region VI`, `reason=schedule`, and `q=22GP0062`. The queue returned one contract with `reason=all&q=22GP0062`. Define and verify a map-specific query contract or apply the queue filters consistently. Label the scope prominently where reviewers move between views. [Regional aggregation and route](../../suri_pondo/flood_contracts.py) · [Map client](../../frontend/src/FloodRegionMap.tsx) |

## Refresh consistency

| Priority | Finding and impact | Verification and acceptance check |
| --- | --- | --- |
| Medium | **Supplemental crosswalks read the flat NTA layout.** The web loaders use the generation selected by `CURRENT`. After changing that generation, rebuilding the crosswalk can retain former workbook row IDs while the API reads new geometry. | In an isolated fixture, the active generation used `active-cebu-city` for Cebu City while the regenerated crosswalk still used `Cities-104` from the flat snapshot. Use the active generation and verify that each mapped ID resolves to active geometry. [Crosswalk builder](../../scripts/acquire_supplemental_data.py) · [NTA snapshot loader](../../suri_pondo/budget_flow.py) · [Supplemental boundary loader](../../suri_pondo/supplemental.py) |
| Medium | **Supplemental outputs switch individually.** The CLI stages all five outputs and publishes them with separate filesystem replacements. An interrupted publication or a first read during refresh can combine a registry and cached tables from different runs. | Identified by code inspection. Test an interrupted publication and a reader opening during publication. The registry and all derived files should resolve to the same complete generation. [Supplemental publication](../../scripts/acquire_supplemental_data.py) · [Cached readers](../../suri_pondo/supplemental.py) |

## Interpretation and lineage limits

- Regional infrastructure work-type cards attribute each contract's full cost to each work type it belongs to. Their totals can overlap and should be read by category. The national contract total aggregates unique contracts. [Regional aggregation](../../suri_pondo/flood_contracts.py) · [Multi-work-type regression](../../tests/test_flood_contracts.py)
- The published BLGF and BetterGov Parquets are sufficient to replay the analytical checks. A complete upstream rebuild still depends on original deliveries and the consolidation code referenced by the dictionaries. [Earlier lineage audit](../../analysis/pipeline_audit.md#verification-and-reproduction-boundary) · [Repository exclusions](../../.gitignore)
- Regulatory review prompts, award notices, cross-source DPWH context, and local draft text have different evidence standards. Keep the source link, date and limitations with any extracted claim. Supplemental-source notification remains unverified in the registry. [Methodology](methodology.md) · [Registry](../../data/external/registry.json) · [Ethical use policy](../../ETHICAL_USE.md)

## Verification

| Check | Observed result |
| --- | --- |
| `.venv/bin/python -m unittest discover -s tests -v` | 46 tests passed, covering panel validation, source and export endpoints, supplement joins, the flood review and NTA snapshot behavior. |
| `.venv/bin/python analysis/suri_pondo_queries.py` | Reproduced 1,723 FY2023–FY2024 keys, 1,686 assessable, 213 flagged, 37 unable and the 140/213/321 sensitivity counts. |
| `.venv/bin/python analysis/track_shortlist_checks.py` | Independent DuckDB pass reproduced 9,646 flood pilot contracts, 508 schedule flags, 92 price flags and 599 contracts meeting either threshold. |
| Live Uvicorn HTTP smoke | Verified the baseline counters, registry offline readiness, GET-only analytical routes, and the map/queue scope finding. |
| Supplemental acquisition with `--offline` in a temporary workspace | Regenerated all four derived files and the registry byte for byte from the cached inputs. |
| Frozen Bun lockfile check | Failed because the working-tree `gsap` dependency is missing from `bun.lock`. |
| Frontend `tsc --noEmit` | Failed on the hearing agenda navigation argument. Vite bundling alone completed with module directive warnings using installed dependencies and a temporary output directory. |
| Playwright and printing | Browser and print behavior remain unverified on a supported fresh build because the documented build is blocked by TypeScript. |

The earlier [pipeline audit](../../analysis/pipeline_audit.md) records independent NTA input verification, byte-for-byte snapshot regeneration, and fixes for eight defects. The current Python suite exercises those regression cases. This review did not download the original BLGF or BetterGov deliveries or repeat the pinned NTA download and rebuild.

## Remediation status (Scalability & Policy Audit)

| Finding / Extension | Resolution & Verification | Reference |
| --- | --- | --- |
| Documented frozen Bun install mismatch | Aligned `data/external/registry.json` and `scripts/acquire_supplemental_data.py` build command to `pnpm`; verified `(cd frontend && pnpm run build)` (`tsc --noEmit && vite build`) passes cleanly. | [Registry generator](../../scripts/acquire_supplemental_data.py) |
| TypeScript build error on Hearing Agenda navigation | Resolved on `main`; production `tsc --noEmit && vite build` compiles with zero errors. | [Frontend build](../../frontend/package.json) |
| Regional map ignoring queue filters | Implemented `FloodRegionMapQuery` in `suri_pondo/flood_contracts.py` applying `region`, `office`, `reason`, and `q` consistently; verified `q=22GP0062` narrows to 1 contract and `region=Region VI&reason=schedule` filters match queue counts. | [Flood contracts API](../../suri_pondo/flood_contracts.py) |
| Supplemental crosswalk reading flat NTA layout & non-atomic switchover | Fixed NTA `CURRENT` resolution in `acquire_supplemental_data.py` and added atomic `snapshot-<sha256>` + `CURRENT` resolution in `Supplemental.snapshot_root`. | [Supplemental loader](../../suri_pondo/supplemental.py) |
| Cold-start, RSS, payload, and policy implementability gaps | Implemented Phases 1–3 across backend performance, DuckDB active/terminated flood portfolio querying, population deduplication, NIR continuity screening, quarterly LIFT ingestion, opt-in SQLite WAL docket RBAC, and decoupled Cloud Run staging. Verified with 56 Python unit tests (`46` baseline + `10` new), baseline query scripts (`1723 / 1686 / 213 / 37 / 140 / 321`, `9646 / 508 / 92 / 599`), and targeted Playwright checks (14 E2E specs pass incl. microinteractions and two-authority hearing workspace; 9 pre-existing `origin/main` selector-drift tests noted separately). | [Scalability & policy architecture](scalability-and-policy-architecture.md) |
