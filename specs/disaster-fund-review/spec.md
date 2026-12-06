# Disaster Fund Utilization Review

Suri-Pondo is a web-based policy decision support system (PDSS). A single reviewer uses a browser to screen LGU filings, prepare a hearing brief and record a council decision. A locally served Python application handles the calculations, downloads and review history. [Data rules](data-rules.md) · [Technical plan](plan.md) · [Acceptance scenarios](acceptance.md)

## Decision and policy

Before a budget hearing, the local disaster risk reduction and management council needs to decide which recurring spending gaps warrant an explanation. The proposed policy is to include these cases in its existing fund-utilization review, reconcile reported figures with the annual work plan and supporting records, and record an office and due date for unresolved actions. Section 21 assigns the council responsibility for monitoring fund use against the local plan and provides for the carryover of unexpended funds. [Republic Act 10121](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/21121)

The secretariat prepares the agenda. The local disaster risk reduction and management office supplies activity status and evidence. The council determines whether an explanation resolves the question. A regional reviewer can use the same list to select LGUs for follow-up. These are workflow roles in a single-reviewer, local application.

The annual filings establish appropriations and reported expenditure. Establishing available cash, a cause for delay, disaster exposure or an individual’s responsibility requires additional evidence. Readiness ratings, allegations of wrongdoing and automatic sanctions fall outside the scope of the fiscal screen. [Ethical use policy](../../ETHICAL_USE.md)

## Functional requirements

| ID | Observable behavior |
| --- | --- |
| FR-01 | Select any two adjacent fiscal years in the supplied panel. Default to FY2023–FY2024. Apply the published matching, validation and screening rules to the union of LGU keys in the pair. |
| FR-02 | Display **Meets review rule**, **Does not meet review rule** or **Unable to assess**. Show the rule, its threshold, assessed population, flagged count and exclusions. Give a reason for each excluded pair. |
| FR-03 | Filter the list by region, province, LGU type and screening result. Show both program rates, the latest program peso gap and current review status. Scope summary counts to the year pair and geographic/type filters. A screening-result filter narrows the rows while keeping that population visible. |
| FR-04 | Open a printable, one-page fiscal brief. Identify the LGU, period and trigger. Show both years’ appropriation, expenditure, utilization and gap for the 70% program component, 30% Quick Response Fund (QRF) and total. Identify source workbook and sheet for each filing. Preserve missing values visibly and give the reason for an unavailable calculation. |
| FR-05 | Generate a hearing question using the filing figures. For a flagged program case, request the work plan, activity status, outstanding obligations and carryover records. Display QRF figures separately. If a reviewer asks about unused QRF, prompt them to establish whether an event called for a drawdown. |
| FR-06 | A reviewer can request evidence or assign follow-up on a flagged case. Require the record requested or action to take, responsible office and due date. Show the current action and a dated history. |
| FR-07 | A reviewer can close a case with a rationale and redacted evidence reference. Retain the original fiscal finding and earlier decisions. Distinguish illustrative reviewer entries from observed source data in every view where they appear. |
| FR-08 | Export the currently filtered list as a UTF-8 CSV meeting agenda. Include LGU identity, period, screening result and reason, program rates, latest program gap in pesos, review status, responsible office, next action, due date and demo label where applicable. Keep local notes and evidence references out of this export. |
| FR-09 | Refreshing, filtering, repeating a save or restarting the app must preserve a single case and its action history. Access the supplied dataset read-only. Use office names and redacted references in review records. |
| FR-10 | Load both complete panels. Browse, filter and export all original fields and years independently. Expose annual row counts, incomplete identities and duplicate keys. |
| FR-11 | Compute every adjacent disaster-period screen, show the exact-key filing history and enrich the latest program gap with same-year ARI where available. Preserve cases without usable ARI. |

## Browser interface

- **Review agenda.** Group the year pair, region, province, LGU type and screening result in the left filter panel. Above the table, keep the assessable population, count meeting the rule and count unable to assess visible together. Place **Export filtered agenda** beside the page title and export the displayed selection in its chosen order. [BetterGov flood-control explorer](https://bettergov.ph/flood-control-projects) · [Table view](https://bettergov.ph/flood-control-projects/table)
- **LGU brief.** Present the latest program gap with the hearing question. Put each year’s source workbook and sheet next to the fiscal figures and give reviewer-entered actions their own heading. The printable brief must retain the figures, provenance and question.
- **Visual treatment.** Use light surfaces, dark text and a primary blue for actions and selection. Give each filter a visible label and spell out each screening result so it remains meaningful in grayscale. BetterGov supplies the interface references. The fiscal values and filing provenance come from the supplied BLGF panels. [BetterGov design guidelines](https://bettergov.ph/design#colour) · [Fiscal data rules](data-rules.md)

## Hearing example

For Boliney, Abra, the FY2024 brief asks, “Which activities were scheduled under the ₱4,719,197.52 program appropriation, and what records explain the ₱4,219,197.52 difference from reported expenditure?” The filing supplies the figures. If the office later documents a procurement delay, the council can assign a revised milestone. If it documents a carryover, the council can record its purpose and timing. Either explanation requires reviewer-entered evidence. [Source panel](../../data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet)
