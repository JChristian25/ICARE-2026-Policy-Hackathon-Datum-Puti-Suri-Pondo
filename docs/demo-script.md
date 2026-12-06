# Suri-Pondo 5-Minute Demo Script (`04:40` Runtime)

**Target Limit:** Strictly under `05:00` (`HACKATHON_GUIDE.md §2 Deliverable 3`) — timed at **4 minutes 40 seconds** to leave a 20-second safety margin.  
**Setup Before Recording:**  
```bash
PYTHONDONTWRITEBYTECODE=1 .venv/bin/python -m uvicorn suri_pondo.web:app --host 127.0.0.1 --port 8000
```
Open `http://127.0.0.1:8000` at `1366x768` (or `1280x720`) zoom `100%`. Keep Boliney (`LGU brief`) and `22GP0062` (`Contract dossier`) print previews tested cleanly.

---

## Segment 1 (`0:00 – 0:45`): Problem Framing & Priority Reordering (`Overview /`)

- **Screen:** Start on `/` (`Disaster fund overview`, `FY2023–FY2024`).
- **Action:** Point to the authority header (`Local LDRRMF · LDRRMC pre-budget hearing review`), the three headline metrics (`213 LGUs` at `12.6% of 1,686 assessable`, `₱11.07B` reported program gap, `37 LGUs` excluded), and the non-cash evidentiary caveat directly below.
- **Key Interaction:** Click **`Gap / ARI (%)`** in the **Priority flagged LGUs** card to reorder from largest peso gaps (Cebu City, Manila) to regular-income materiality, surfacing smaller municipalities alongside urbanized cities.
- **Narration Cue:** *"Every budget cycle, local disaster councils must review how their 70% mitigation funds were spent before passing next year's budget. Suri-Pondo turns raw BLGF filings into a non-punitive pre-budget review agenda—never confusing an appropriation-to-spending gap with missing cash, and using annual regular income so small municipalities aren't crowded out by mega-cities."*

---

## Segment 2 (`0:45 – 1:40`): Case-First Queue & Filter Discipline (`LGU screening /agenda`)

- **Screen:** Click **`Review 213 LGUs →`** to open `/agenda`.
- **Action:**
  1. Note that actual review rows and the `Selected LGU` preview appear immediately in the first viewport without scrolling.
  2. Filter **Region** = `CAR`, **Province** = `Abra`, **LGU type** = `Municipality` (shows `27` assessable, `1` meeting the rule — **Boliney**, `0` unable to assess).
  3. Briefly toggle **Outside rule** (`26` rows) to show population counts stay fixed at `27` while only matched rows change, then switch back to **Flagged (`1`)**, select **Boliney**, and point to **Export filtered agenda** (UTF-8 CSV).
- **Narration Cue:** *"A council secretariat filters directly to its jurisdiction. Notice how filtering to outside-rule LGUs narrows the table without distorting the underlying cohort denominator, and clicking Export filtered agenda produces the exact ordered docket for the hearing packet."*

---

## Segment 3 (`1:40 – 3:10`): Sourced Hearing Brief, ARI Composition & Outliers (`/brief`)

- **Screen:** Click **`Open hearing brief →`** for **Boliney, Abra**, then visit **Cebu City** (`⌘K` Search LGU or Rank 1 link).
- **Action (Boliney):**
  1. Highlight the concise finding & question, click **`Copy hearing prompt`**, and point to the `24.8%` / `10.6%` 50% threshold bars and exact workbook/sheet table (`FY2023-LDRRMF-by-LGU.xlsx` / `FY2024-LDRRMF-by-LGU.xlsx`).
  2. Show **Fiscal context (same-year ARI composition)**: `99.76%` NTA vs `0.24%` locally-sourced revenue (`3.70%` gap/ARI), contrasted with **Statutory and reconciliation notes**: FY2024 QRF allocation (`26.8% < 30%`, RA 10121 §21) and the **5-year Special Trust Fund reversion check** (FY2019).
  3. Click **`Print brief`** (show 1-page A4 print preview retaining figures, workbook provenance, QRF note, and 5-year STF check).
- **Action (Cebu City, ~25s):** Jump via `⌘K` (`Search LGU (LDRRMF)…`) to **Cebu City** to show `33.69%` NTA / `59.51%` local revenue and scroll to **Program utilization history · FY2018–FY2025**: point out the **visible break at FY2021** (invalid filing, never interpolated) and the **capped `120%` axis + `426.9%` FY2020 Outlier reconciliation** keeping FY2023 (`1.8%`) and FY2024 (`12.0%`) legible.
- **Narration Cue:** *"The brief separates what the filings establish from what requires records—work plans, trust-fund ledgers, and calamity declarations—and fits cleanly onto a single printed hearing sheet."*

---

## Segment 4 (`3:10 – 3:55`): Institutional Separation (`Flood contracts` & `Budget Flow`)

- **Screen:** Click **`Flood contracts`** (`National DPWH`) in the sidebar; open **`Open pilot case (22GP0062)`**.
- **Action:** Point to the `National DPWH · Project Monitoring Committee review` badge, union header (`508 schedule + 92 price − 1 both = 599 unique`), and **`Payment data unavailable`** (explicitly avoiding misleading `₱0` claims). On **`22GP0062`**, show the separate Schedule (`+116 days`) and Award/ABC peer-range dot comparison (`102.37%` vs `100.77%` cutoff across `6,152` peers with a `100% ABC` reference) and records addressed to Capiz 2nd DEO.
- **Quick Stop (`Budget Flow` — 10s):** Click **`Budget Flow`** (`FY2026 NTA`) and point to the `₱1.19T` DBM statutory allotments, tier-specific Province choropleth, and honest `Release & receipt evidence: Not loaded` banner.
- **Narration Cue:** *"Suri-Pondo keeps national DPWH infrastructure contracts and FY2026 DBM NTA allotments strictly separate from local disaster funds—separate authority, separate actors, and explicit unavailable-evidence disclosures."*

---

## Segment 5 (`3:55 – 4:40`): Coverage Transparency & Policy Close (`/coverage`, `/sources`)

- **Screen:** Click **`Panel coverage`** (`/coverage`), briefly show **`Source filings`** (`/sources`).
- **Action:** Point to the **How LGUs are counted** disclosure (`Unable-to-assess records never count as passing`) and per-period exclusion reasons (`37` unable to assess in FY2023–FY2024), plus workbook/sheet provenance lookup in `Source filings`.
- **Closing Line:** *"Suri-Pondo operationalizes RA 10121 §21 and COA Circular 2012-002 into a reproducible, read-only pre-budget agenda—standardizing two-year `<50%` triage, ARI materiality scaling, PSGC key continuity, and documentary accountability without making unverified accusations. Thank you."*

---

## Backup Recovery Cues

- If live navigation stalls during a live floor demo, keep pre-loaded browser tabs for `/`, `/agenda?year=2024&region=CAR&province=Abra&lgu_type=Municipality`, Boliney `/brief`, Cebu City `/brief`, and `22GP0062` dossier.
- Pre-generate `boliney-brief.pdf` and `22gp0062-dossier.pdf` if demonstrating print output without opening the OS print dialog.
