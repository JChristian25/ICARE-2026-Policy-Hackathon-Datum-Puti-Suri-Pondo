# Flood-Control Contract Verification Queue

## Decision and pilot

A Project Monitoring Committee selects flood-control contracts for desk review, requests records from the implementing office, and decides whether the response explains the discrepancy or warrants field validation. Pilot this workflow with the Capiz 2nd District Engineering Office. Its 15 contracts in the pilot extract include two that meet the schedule rule, one of which also meets the price rule. This office illustrates both decisions within a manageable review meeting. Its selection is illustrative.

The proposed policy is to include contract exceptions as an agenda item in an existing monitoring meeting. The committee secretariat prepares the docket. The implementing office supplies the records. *(In Suri-Pondo, the PDSS intentionally serves read-only screening dockets, evidence dossiers, and printable/CSV documentary requests per `FR-09`/`AC-07`; committee disposition and follow-up tracking remain in the PMC's own meeting records rather than a write database inside the PDSS.)* Publish aggregate review outcomes. Keep individual contact details and unredacted supporting documents out of the public interface. This fits the existing choice between desk monitoring and field validation. [Regional Project Monitoring and Evaluation System process](https://dro5.depdev.gov.ph/7-0-process-flow/)

## What the records support

The ICARE BetterGov.PH flood-control extract contains 9,855 component rows. All 9,698 distinct contract IDs match exactly one record in the DPWH contracts extract. FY 2021–2024 accounts for 9,774 component rows, or 99.2% of the extract. The pilot uses those years and reports one result per contract, yielding 9,646 contracts. These are historical records. The flood extract was edited in August 2025 and the DPWH contract snapshot dates to November 2025. The results describe this published portfolio. [Flood-control data dictionary](../docs/DATA_DICTIONARY_Flood_Control.md) · [DPWH data dictionary](../docs/DATA_DICTIONARY_DPWH_Projects.md)

| Review reason | Eligible contracts | Meet rule | Record to request |
| --- | ---: | ---: | --- |
| Actual completion more than 90 days after original target | 9,639 | 508 (5.3%) | Completion certificate and any approved time extension or revised schedule |
| Recorded award-to-budget ratio unusually high for the type of work | 9,498 | 92 (1.0%) | Approved Budget for the Contract (ABC) for the same scope, notice of award and signed contract |

**599 distinct contracts meet at least one rule.** The docket contains 507 schedule-only cases, 91 price-only cases and one case with both reasons. An unavailable check stays blank and carries an explanation. Each contract appears once. The recorded costs of all pilot components belonging to the 599 contracts total ₱25,735,890,474.07. The schedule evidence comes from the component with the largest eligible variance. [Reproducible DuckDB query](flood_contract_review.sql)

### Schedule review

OCP R067 compares delivery milestone dates to their due dates on active contracts. The available Philippine records contain original and actual project completion dates and a later snapshot of contract status. Our adaptation examines completed contracts retrospectively. It uses components with a parseable start, original target on or after the start, and actual completion between the start and the flood snapshot. For each contract use the largest eligible component variance and retain its source ID. The extract lacks approved extensions and intermediate milestones. Only a reviewer with the applicable contract records can determine whether the agreed completion date changed. [OCP guide, R067, p. 90](https://www.open-contracting.org/wp-content/uploads/2024/12/OCP2024-RedFlagProcurement-1.pdf#page=90)

The 90-day threshold is a local workload choice. A threshold of more than 30 days produces 892 cases, more than 60 days produces 686, and more than 90 days produces 508, all from the same 9,639 eligible contracts. The earlier figure of 517 used all available years and date pairs before the pilot and chronology filters.

### Price review

OCP R031 compares a winning bid with the tender estimate. Our proxy uses recorded contract cost divided by ABC in nominal pesos. Compare contracts in the same work type across the pilot years. Flag ratios at or above the third quartile plus 1.5 times the interquartile range. Require positive amounts, one flood source row per contract across the full extract, at least 30 eligible contracts per work type, and a positive interquartile range. The peer-size minimum and pooled years are local design choices. The price screen excludes 109 contracts with multiple source rows and 39 with insufficient peer coverage or spread. [OCP guide, R031, p. 54](https://www.open-contracting.org/wp-content/uploads/2024/12/OCP2024-RedFlagProcurement-1.pdf#page=54)

All 92 price cases have recorded contract cost above the recorded ABC. Grouping by both work type and fiscal year instead gives 60 cases among 9,412 eligible contracts, with 54 cases common to both specifications. Display the work type, peer count and cutoff on every evidence card. Use this screen to reconcile amounts against procurement documents. Bid submissions, price revisions and the reason for the difference are unavailable in these two extracts.

R018 (single bid) needs bid submissions, R068 (excess payments) needs usable transaction or final-payment data, and R073 (physical discrepancy) needs independent evidence of work delivered. The DPWH payment field is zero across all 248,220 records. Physical accomplishment figures and geographic coordinates can inform a visit. A finding about delivery quality requires field or documentary evidence. [OCP guide](https://www.open-contracting.org/resources/red-flags-in-public-procurement-a-guide-to-using-data-to-detect-and-mitigate-risks/) · [DPWH data limitations](../docs/DATA_DICTIONARY_DPWH_Projects.md)

## What to build

1. **Office docket.** Select the implementing office, fiscal year and review reason. Show eligible, flagged and unassessable counts with the threshold and snapshot dates. The default schedule threshold is 90 days. Within each reason, allow sorting by days or amount ratio.
2. **Contract evidence card.** Show the contract and component IDs, original and actual dates, ABC, recorded award, peer cutoff and the documents that would resolve each question. A case with both reasons keeps both requests in one record. The public source numbers remain visible alongside any later explanation.
3. **Read-only documentary request support.** Generate a printable single-page evidence dossier and copyable records request per flagged contract identifying the implementing office, contract/component IDs, snapshot dates, and requested procurement/completion records (`Payment data unavailable`). Disposition tracking remains external to the read-only PDSS (`FR-09`/`AC-07`).

For the five-minute demo, open FY 2022 contract **22GP0062** in Dumarao, Capiz. The extract gives an original target of 15 October 2023 and actual completion of 8 February 2024, a 116-day difference. The recorded cost of ₱43,225,821.07 divided by an ABC of ₱42,225,822.30 gives 102.37%, above its work-type cutoff of 100.77% across 6,152 peers. Open one case, show both source comparisons and record a request for the approved schedule and award documents. Its explanation remains unverified. For historical cases use the guidance applicable to the contract. DPWH's 2024 completion guidelines illustrate the role of approved extensions and inspection records for locally funded projects. [DPWH Department Order 166, s. 2024](https://www.dpwh.gov.ph/dpwh/sites/default/files/issuances/do_166_s2024.pdf)

Evaluate the pilot by measuring reviewer time per case, the share resolved with documentary evidence, time to resolution and referrals accepted for field validation. Sample unflagged contracts from the same office for comparison. Record baseline values during the pilot. For judging, the policy note can present the measured screening workload and proposed review procedure, and the demo can show a human completing the decision. [ICARE judging rubric](https://docs.google.com/document/d/1SLyoWYR0wt7tG4BNC6F-wCt1OeK8kCFqDfYXLrx7HTY/edit?tab=t.0#heading=h.6bsfzjslnl99)

## Reproduce the analysis

From the repository root with the DuckDB CLI, run `duckdb -csv < analysis/flood_contract_review.sql > flood_contract_results.csv`. Each output row represents one contract. Blank flags indicate insufficient data. The analysis was also run using the DeerFlow skill on the original flood-control CSV and a CSV projection of the DPWH Parquet file. Both paths produced identical contract IDs and screening flags. [DeerFlow data-analysis skill](https://github.com/bytedance/deer-flow/blob/main/skills/public/data-analysis/SKILL.md)
