# Reviewer workflows

```mermaid
flowchart LR
    O[Decision Overview] --> B
    O --> NB[National Budget]
    O --> I
    O --> W[Early Warnings]
    O --> E[Priority Explorer]
    E --> L[LGU case]
    E --> C[Compare LGUs]
    C --> L
    L --> H[Local LDRRMF hearing packet]
    I[Infrastructure queue or regional map] --> D[Contract dossier]
    D --> N[National DPWH review packet]
    H --> X[Review and export]
    N --> X
    B[Fiscal Context] --> R[Allotment evidence and reconciliation]
    M[Data and Methods] --> S[Registry, coverage, definitions, and filings]
```

## Local pre-budget review

1. Open Decision Overview (`/decision-overview`) and jump to **Local disaster funds**. Select an adjacent-year period and inspect baseline completeness, priority leads and cutoff sensitivity. The default local period is FY2023–FY2024.
2. In Priority Explorer (`/explore`), filter by period, cohort, region, province and LGU type. Search and sort across matching records. The geographic view shows bundled polygons and counts unmapped records. Use the queue export to take the filtered screening records into a spreadsheet.
3. Open `/case?id=…` for the two-year evidence, eight-year program history, revenue composition, citations, and suggested questions and requests. Use the source lookup or filing history to trace exact records. Population, award notices and the curated AIP cards provide context where available. The app includes Molave FY2024 and La Union FY2025 AIP references.
4. Use `/compare` to inspect 2–4 cases and their rank positions, fiscal history and evidence side by side. Keep mixed fiscal years, source vintages and LGU types visible during interpretation.
5. Add selected cases to the **Local LDRRMF** hearing packet. Record the questions and evidence requests needed for follow-up on the reported amounts and filing exceptions.

[Overview](../../frontend/src/Overview.tsx) · [Priority Explorer](../../frontend/src/PriorityExplorer.tsx) · [LGU brief](../../frontend/src/Brief.tsx) · [AIP references](../../frontend/src/lib/annualInvestmentPrograms.ts) · [Comparison](../../frontend/src/CompareWorkspace.tsx)

## National infrastructure review

1. Open `/infrastructure` to choose a portfolio scope, review either check separately, and adjust schedule sensitivity. The regional map summarizes the pilot by year and work type. Consult the queue for exact office, region, review-signal and text filters.
2. Open `/infrastructure?contract=22GP0062` for an example dossier. Inspect the component dates behind the schedule check, award and ABC evidence, peer definition and availability, and published DPWH cross-source context.
3. Request primary contract records for any unresolved variance. Add selected dossiers to the **National DPWH** review packet. The infrastructure queue CSV includes eligibility and exclusions for audit follow-up.

[Infrastructure queue](../../frontend/src/FloodContracts.tsx) · [Regional map](../../frontend/src/FloodRegionMap.tsx) · [Dossier](../../frontend/src/FloodDossier.tsx)

## Fiscal context and source verification

- **Fiscal Context (`/fiscal-context`)** follows the FY2026 allotment from the table or map to the workbook reference and the record's release, receipt, transfer and evidence status. Choose a city or municipality to load barangay polygons within its geography. Evidence is configured outside the UI with `SURI_PONDO_BUDGET_EVIDENCE`. [Fiscal Context](../../frontend/src/BudgetFlow.tsx) · [Evidence configuration](../../data/LGF/NTA/README.md#supplemental-source-records)
- **Data and Methods (`/data-methods`)** exposes the registry, coverage exclusions, formulas and source filings. The source table can search LGU and province labels as well as workbook and sheet names. Coverage and filing exports support reproducing the screening decision. [Data and Methods](../../frontend/src/DataMethods.tsx) · [Source and coverage API](../../suri_pondo/web.py)

## Hearing preparation and handoff

At `/hearing-agenda`, select Local LDRRMF or National DPWH, then maintain that packet's case shortlist. Add meeting details, select recommended prompts, write custom questions and requests, enter notes, or defer a case. Review the packet and use the browser's A4 print/PDF flow or download Markdown, CSV or JSON. The two packets draw from distinct local case and national contract collections. The meeting fields are shared within the browser draft. Drafts persist in local storage for that origin and browser profile. The interface reports unsuccessful saves and can retain the active draft in memory until the page closes or reloads. [Hearing Agenda](../../frontend/src/HearingAgenda.tsx) · [Draft storage](../../frontend/src/lib/agendaStore.ts)

Existing links for `/agenda`, `/brief`, `/flood-contracts`, `/budget-flow`, `/coverage` and `/sources` open their corresponding workspace views. The URL carries filters or case identifiers where supported. [SPA route dispatch](../../frontend/src/main.tsx) · [Link and state helpers](../../frontend/src/lib/router.ts)
