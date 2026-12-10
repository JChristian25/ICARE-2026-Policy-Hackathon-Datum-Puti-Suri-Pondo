# Policy Simulator, Preloader & Motion Architecture

This document covers the interactive **Policy Simulator** (`/simulator`), the startup **dataset preloader**, and the **GSAP + Apple-HIG UI layer** in TATAG-PONDO.

---

## 1. Policy Simulator (`/simulator`)

The Policy Simulator presents scenario results from reported filings and budget records. The first three modules use `GET /api/simulator` from [web.py](../suri_pondo/web.py) and the DPWH screening logic in [flood_contracts.py](../suri_pondo/flood_contracts.py). The rail module uses `GET /api/national-budget/rail-simulator` from [national_budget.py](../suri_pondo/national_budget.py). [Simulator.tsx](../frontend/src/Simulator.tsx) keeps each result tied to the parameters echoed by its response and shows **Updating scenario…** while a request is in flight.

### Module 1 — Audit Capacity & Coverage

Compares the reported program gap and deduplicated population represented by modeled hearing queues, given a fixed number of slots and a ranking rule.

| Parameter | Range / Options | Default |
|---|---|---|
| `year` | Published adjacent-year periods (`2019`–`2025`) | `2024` (`FY2023–FY2024`) |
| `capacity` | `5`–`200` LGUs (`10`, `25`, `50`, `100` presets) | `25` |
| `threshold` | `10%`–`90%` spending cutoff | `50%` |
| `years_required` | `2` consecutive years or `1` latest year | `2` |
| `basis` | `gap_php` \| `gap_ari` \| `gap_per_resident` | `gap_php` |
| `region` | All regions or a single region | All |

- The count of LGUs matching the simulated rule is compared with the published two-year, 50% rule in the same assessable cohort.
- Ranking cards compare the reported gap represented in the modeled queue and the deduplicated population of selected LGUs against their respective totals across matching LGUs.
- The curve shows the share of the reported gap represented by queue size at 5, 10, 15, 25, 40, 50, 75, 100, 150, and 200 slots.
- The queue previews up to 25 LGUs selected for review, with their reported program gap and case links. **Open in Priority Explorer** carries the displayed scenario’s review period, number of required filings, cutoff, ranking basis, and region. The Explorer table, map and CSV use that rule alongside the published two-year classification.

### Module 2 — Utilization What-If

Estimates the additional expenditure implied by a hypothetical utilization target for a specified group of LGUs.

| Parameter | Range / Options | Default |
|---|---|---|
| `target_utilization` | `20%`–`95%` (`50%`, `65%`, `75%`, `85%` presets) | `60%` |
| `recovery_scope` | `top_n` (selected for review) or `all_flagged` (all matching LGUs) | `top_n` |

For each LGU in scope, modeled additional expenditure equals `max(0, reported appropriation × target utilization ÷ 100 − reported expenditure)`. The model assumes that LGUs with a positive increase reach the target share of reported appropriation. It compares scenario expenditure with reported expenditure, and the modeled gap after the scenario with the reported gap. The mean modeled increase includes only LGUs with a positive increase.

The chart ranks regions by modeled additional expenditure at the applied utilization target. The regional table shows reported appropriation less reported expenditure and modeled additional expenditure. Cash and trust-fund balances require ledger evidence.

### Module 3 — DPWH Flood-Control Cutoffs

Reports the count and recorded award value of contracts matching the simulated cutoffs. The count is compared with the standard 90-day schedule cutoff and 1.5× IQR price screen in the same scope.

| Parameter | Range / Options | Default |
|---|---|---|
| `threshold_days` | `15`–`365` days (`30d`, `60d`, `90d`, `180d` presets) | `90` |
| `price_iqr_mult` | `0.5`–`3.0` (`1.0×`, `1.5×`, `2.0×` IQR presets) | `1.5` |
| `fc_region` | All DPWH regions or a single region | All |

- The schedule screen uses completion variance vs original target. The price screen compares award/ABC with the peer fence, `Q3 + price_iqr_mult × (Q3 − Q1)`, among eligible work-type peers. At `1.5×`, it uses the published `price_review` result.
- **Above ABC across scoped contracts** counts every scoped award with award/ABC above 100%. The price screen count uses the work-type peer fence.
- The chart compares matches over schedule variance cutoffs from 15 to 365 days while holding the applied price fence fixed. The table shows the highest recorded awards among matches, including recorded award amount and completion variance vs original target. **Open in Infrastructure Review** carries the applied region and schedule cutoff.

### Module 4 — FY2026 Rail Hearing Slots

Models which questions fit into one to four hearing slots across four enacted DOTr lines for NSCR System and MMSP Phase I loan proceeds and GOP counterpart funding. Open the default scenario at `/simulator?tab=rail`.

| URL parameter | Options | Default |
|---|---|---|
| `rail_slots` | `1` through `4` (presets for `1`, `2`, and `4`) | `2` |
| `rail_policy` | `materiality` or `gop_reserve` | `materiality` |

**Financial Materiality** ranks components by enacted pesos. **Reserve 1 GOP Counterpart Slot** selects the largest enacted counterpart component if the financial ranking would otherwise select none, replacing the final selection at that slot count. The comparison marks each component Added, Deferred, Retained, or Excluded relative to Financial Materiality. Reset removes default-valued parameters from the URL and keeps the current tab open.

Agenda coverage is enacted pesos represented divided by the four lines’ **₱49,182,088,000** enacted programmed total. The model compares pesos and percentage points at the same slot count. The sensitivity view includes exact pesos and coverage for all four slot counts under both rules. Unprogrammed authority and allotments are outside the denominator.

The agenda table shows exact NEP, House, Senate, and GAA amounts, FPAP codes, GAA row IDs, and funding breakdowns. **Inspect evidence** opens the component stages, unprogrammed context, and missing records. **Add to Hearing Agenda** saves the curated project case to the National Budget packet. A single project case can support multiple component questions in the scenario.

**Review draft agenda** opens a print view with the applied rule and slot count, selected components and enacted amounts, source citations, and missing evidence. **Print A4 PDF** opens the browser print dialog. Appropriations establish enacted amounts. Evidence of allotment, obligation, cash authority, or payment requires the corresponding records.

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
