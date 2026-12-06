# Architecture and technology stack

The supported web entry point is `uvicorn suri_pondo.web:app`. FastAPI serves the compiled React single-page application and the read-only API from one origin. The runtime reads bundled snapshots and builds in-memory views. Acquisition and refresh run as separate commands. [FastAPI app](../../suri_pondo/web.py) · [Project setup](../../README.md)

```mermaid
flowchart LR
    Raw[Published extracts and cached public snapshots] --> Local[Bundled Parquet and JSON]
    Raw --> Build[Acquisition and snapshot builders]
    Build --> Local
    Local --> Services[Panels, Supplemental, FloodContracts, BudgetFlow]
    Evidence[Optional FY2026 evidence JSON] --> Services
    Services --> API[FastAPI GET endpoints and CSV exports]
    API --> UI[React workspace and offline Leaflet maps]
    UI --> Store[Browser hearing drafts and comparison selection]
    UI --> Packet[Print, Markdown, CSV, and JSON packets]
```

| Layer | Implementation and responsibility |
| --- | --- |
| Runtime | Python, Uvicorn and FastAPI. Pydantic validates typed query parameters and optional NTA evidence. The app mounts Vite assets at `/assets` and serves the SPA shell for screen links. API-like paths are excluded from the SPA fallback. [Entrypoint](../../suri_pondo/web.py) |
| Analytics | pandas and NumPy handle panel transformations and contract aggregation. Python `Decimal` is used for local fiscal validation and strict cutoff comparisons. PyArrow reads and writes Parquet. [Fiscal panels](../../suri_pondo/panels.py) · [Flood review](../../suri_pondo/flood_contracts.py) · [NTA context](../../suri_pondo/budget_flow.py) |
| Offline engineering | DuckDB supports independent SQL and the supplemental DPWH extract. The acquisition CLI uses Requests, pandas and PyArrow. The NTA builder uses openpyxl for workbook data and PyArrow for outputs. [Acquisition](../../scripts/acquire_supplemental_data.py) · [NTA builder](../../analysis/build_budget_flow.py) · [Dependency manifest](../../requirements.txt) |
| Browser | React 19, TypeScript, Vite, TanStack Query and Table, Leaflet, MUI charts, Radix UI, Tailwind and CSS. Motion and GSAP are present in the audited UI. The app uses a small History API router, typed fetch functions, and a React external store for hearing drafts. [Dependencies](../../frontend/package.json) · [React entry](../../frontend/src/main.tsx) · [Router](../../frontend/src/lib/router.ts) · [API client](../../frontend/src/lib/api.ts) · [Draft store](../../frontend/src/lib/agendaStore.ts) |
| Development and checks | Vite proxies `/api` to `127.0.0.1:8000`. The repo includes Python `unittest`, TypeScript, Vite production compilation and Playwright Chromium tests. Browser print tests can use Poppler to inspect PDF output. [Vite config](../../frontend/vite.config.ts) · [Python tests](../../tests) · [Playwright tests](../../frontend/tests) |

FastAPI initializes `Panels` at startup and attaches shared `BudgetFlow` and `FloodContracts` instances. Fiscal coverage and adjacent-year case frames are computed by `Panels`. Flood datasets, allotment rows and supplemental lookups are loaded through cached properties where needed. Caches are per process. Restart the API after replacing data. Filtering, cohort counts, ordered comparisons and analytical exports run on the server. Browser query caching and startup prefetches reduce repeated transfers for matching query keys. [Startup](../../suri_pondo/web.py) · [Supplemental cache](../../suri_pondo/supplemental.py) · [Prefetch](../../frontend/src/lib/preload.ts)

## Read-only API map

| Workspace | GET endpoints | Contract |
| --- | --- | --- |
| Overview and local queue | `/api/overview`, `/api/search`, `/api/agenda`, `/api/explore/map`, `/api/agenda.csv` | Counts, search, filtered queue and mapped subset. The queue CSV includes the full filtered scope across pages. Map and queue share geographic and threshold inputs. |
| Case and comparison | `/api/brief?id=…`, `/api/compare?id=…&id=…`, `/api/history.csv?id=…` | Case ID encodes `[ending_year, region, province, LGU name, LGU type]`. Comparison accepts 2–4 unique cases and returns compatibility notes. |
| Infrastructure | `/api/flood-contracts`, `/api/flood-contracts.csv`, `/api/flood-contracts/regions-map`, `/api/flood-contracts/{contract_id}` | One queue row per pilot contract, a regional summary, and a dossier with component and DPWH evidence. |
| Policy Simulator | `/api/simulator` | Read-only what-if simulation across hearing capacity (`5–200` LGUs), utilization recovery targets (`20%–95%`), and DPWH delay/IQR cutoffs (`15–365d`, `0.5×–3.0×`). [Simulator docs](../POLICY_SIMULATOR.md) |
| Fiscal Context | `/api/budget-flow`, `/api/budget-flow/map`, `/api/budget-flow/lgu/{row_id}` | FY2026 allotments, mapped records and optional release, receipt, transfer and finding evidence. The row ID traces back to a workbook sheet and row. |
| Data and Methods | `/api/registry`, `/api/coverage`, `/api/coverage.csv`, `/api/all-periods.csv`, `/api/source`, `/api/source.csv` | Provenance registry, eligibility and coverage totals, all-period baseline export, and original BLGF filing rows. |

The API routes live in [web.py](../../suri_pondo/web.py), [flood_contracts.py](../../suri_pondo/flood_contracts.py) and [budget_flow.py](../../suri_pondo/budget_flow.py). FastAPI exposes the OpenAPI schema at `/openapi.json`.

## Runtime and state boundaries

- The web deployment consists of Python, `frontend/dist`, and the repository's data files. The documented listener is loopback. Review data and bundled map geometry can be used without network access after installation and compilation. Following external source links requires connectivity. [Setup](../../README.md) · [Boundary provenance](../../data/LGF/NTA/README.md)
- URL parameters carry navigable filters and case IDs. Session storage remembers return selections and comparison picks. Local storage contains the hearing draft, including custom text. The application has no server-side draft database, login, or cross-device synchronization. Browser downloads and print provide portable artifacts. [Router](../../frontend/src/lib/router.ts) · [Draft store](../../frontend/src/lib/agendaStore.ts) · [Export controls](../../frontend/src/HearingAgenda.tsx)
- `python -m suri_pondo` emits baseline coverage, agenda or filing CSV to standard output. `suri_pondo_app.py` is the separate Streamlit implementation. Root `main.py` is an SRE/SEF inspection script. The route and feature descriptions in this handbook refer to the FastAPI/React workspace. [CSV CLI](../../suri_pondo/__main__.py) · [Streamlit app](../../suri_pondo_app.py) · [Inspection script](../../main.py)
