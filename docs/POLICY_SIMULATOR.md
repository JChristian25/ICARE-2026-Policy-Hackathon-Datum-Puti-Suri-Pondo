# Policy Simulator, Preloader & Motion Architecture

This document covers the interactive **Policy Simulator** (`/simulator`), the startup **dataset preloader**, and the **GSAP + Apple-HIG UI layer** in TATAG-PONDO.

---

## 1. Policy Simulator (`/simulator`, `GET /api/simulator`)

The Policy Simulator is a read-only what-if workbench powered by [web.py](../suri_pondo/web.py) (`SimulatorQuery`, `simulator`) and [flood_contracts.py](../suri_pondo/flood_contracts.py) (`FloodContracts.simulate_cutoffs`), rendered in [Simulator.tsx](../frontend/src/Simulator.tsx).

### Module 1 — Audit Capacity & Coverage
Answers: *"Given limited committee capacity (e.g., 10, 25, or 50 LGUs per hearing cycle), which prioritization rule captures the largest share of unspent disaster funds and population?"*

| Parameter | Range / Options | Default |
|---|---|---|
| `year` | Published adjacent-year periods (`2019`–`2025`) | `2024` (`FY2023–FY2024`) |
| `capacity` | `5`–`200` LGUs (`10`, `25`, `50`, `100` presets) | `25` |
| `threshold` | `10%`–`90%` spending cutoff | `50%` |
| `years_required` | `2` consecutive years or `1` latest year | `2` |
| `basis` | `gap_php` \| `gap_ari` \| `gap_per_resident` | `gap_php` |
| `region` | All regions or a single region | All |

- **Outputs:**
  - Side-by-side `basis_comparison` cards showing exact `gap_covered_php`, `gap_coverage_pct`, `population_covered`, and `population_coverage_pct` at `N = capacity`.
  - **Marginal Coverage Curve** (`coverage_curve` across `N ∈ {5, 10, 15, 25, 40, 50, 75, 100, 150, 200}`).
  - **Simulated Review Queue** preview (`top_queue`, up to 25 rows) with direct case links and an **Open in Priority Explorer** link carrying the simulated filters.

### Module 2 — Utilization Recovery "What-If"
Answers: *"How much disaster-mitigation funding would be mobilized if flagged LGUs lifted their reported spending to a target utilization rate?"*

| Parameter | Range / Options | Default |
|---|---|---|
| `target_utilization` | `20%`–`95%` (`50%`, `65%`, `75%`, `85%` presets) | `60%` |
| `recovery_scope` | `top_n` (Top-*N* reviewed) \| `all_flagged` | `top_n` |

- **Calculation per LGU in scope:**
  $$\text{unlocked\_php} = \max\left(0,\ \text{appropriation} \times \frac{\text{target\_utilization}}{100} - \text{expenditure}\right)$$
- **Caveat:** Modeled recovery figures measure hypothetical incremental expenditure against reported appropriations; they do not establish verified cash balances or obligated trust-fund availability.
- **Outputs:** Total funds unlocked, projected spending, remaining gap, average percentage-point lift, a horizontal regional mobilization chart, and a regional breakdown table.

### Module 3 — DPWH Flood-Control Cutoffs
Answers: *"How do flagged contract counts and peso exposure shift when the completion-delay cutoff or Tukey price-outlier multiplier changes?"*

| Parameter | Range / Options | Default |
|---|---|---|
| `threshold_days` | `15`–`365` days (`30d`, `60d`, `90d`, `180d` presets) | `90` |
| `price_iqr_mult` | `0.5`–`3.0` (`1.0×`, `1.5×`, `2.0×` IQR presets) | `1.5` |
| `fc_region` | All DPWH regions or a single region | All |

- **Price fence formula:** `Q3 + price_iqr_mult × (Q3 − Q1)` among eligible work-type peers (preserving exact `price_review` at `1.5×`).
- **Outputs:** Flagged contract counts and peso exposure with baseline deltas (`90d`, `1.5× IQR`), a `15d–365d` sensitivity bar chart, top exposed contracts, and an **Open in Infrastructure Review** link.
- **Inline Infrastructure Review Slider:** [FloodContracts.tsx](../frontend/src/FloodContracts.tsx) also exposes the `15–365` day schedule-variance slider inside its **Filters** popover.

---

## 2. Startup Dataset Preloading & Preloader

On every full page load (`onpageload()`), [main.tsx](../frontend/src/main.tsx) starts `startDatasetPreload()` ([preload.ts](../frontend/src/lib/preload.ts)) immediately while [Preloader.tsx](../frontend/src/components/Preloader.tsx) plays the **TATAG-PONDO** liquid-fill curtain animation:

- **Preloaded payloads (2-worker concurrency queue):**
  - `/api/overview?year=2024&threshold=50` (plus active `?year=` if present)
  - `/api/agenda?year=2024`
  - `/api/explore/map?year=2024&lgu_type=Province`
  - `/api/budget-flow?` and `/api/budget-flow/map?`
  - `/api/flood-contracts?` and `/api/flood-contracts/regions-map?threshold_days=90`
  - `/api/coverage` and `/api/registry`
  - Default `/api/simulator` scenario
  - `document.fonts.ready`
- **Cache reuse:** TanStack Query views and [BudgetFlow.tsx](../frontend/src/BudgetFlow.tsx) (`useData` checking `queryClient.getQueryData`) read directly from the warmed cache so switching routes is immediate.
- **Accessibility & Print:** Driven via GSAP `gsap.matchMedia()`; under `prefers-reduced-motion: reduce`, wave oscillation and zoom scaling are skipped while waiting cleanly for datasets, and `@media print` hides `.tatag-preloader`.

---

## 3. GSAP Motion & Apple-HIG UI Polish

- **Workspace Motion ([gsapMotion.ts](../frontend/src/lib/gsapMotion.ts)):**
  - `useWorkspaceMotion` observes `.main-stage` via a `requestAnimationFrame`-batched `MutationObserver` + `WeakSet` once the preloader begins its reveal.
  - Animates page headers, KPI strips, cards, utilization meters (`scaleX`), table rows (capped at 18 rows per batch), and MUI X Charts SVG marks (`BarChart` bars, `LineChart` stroke draw-in + marks, `PieChart` arcs), clearing inline transform/opacity properties on completion and disabling all motion under `(prefers-reduced-motion: reduce)`.
- **Material Layering ([apple-polish.css](../frontend/src/apple-polish.css)):**
  - **Functional layer:** Translucent blur (`-webkit-backdrop-filter` + `backdrop-filter`) on `.mobile-topbar`, `.ui-popover`, `.spotlight-overlay`, and sticky table headers (`.explore-table`, `.flood-queue-table`, `.bf-table`, `.table-wrap`), with opaque fallbacks for `prefers-reduced-transparency: reduce`, `prefers-contrast: more`, and `@media print`.
  - **Content layer:** Opaque alabaster cards, `14px` containers, tabular numerals, and hairline borders.
