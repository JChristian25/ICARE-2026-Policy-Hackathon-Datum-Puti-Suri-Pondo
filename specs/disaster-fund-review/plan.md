# Implementation plan

Serve the React interface and its data API with FastAPI on the reviewer's computer. The reviewer opens the local URL in a browser. Python uses pandas and PyArrow to read the Parquet panels and SQLite to save council decisions. Share the screening calculations across the browser views, downloads and batch commands. [System specification](spec.md) · [Launch and batch export instructions](../../README.md#suri-pondo-local-review-tool)

## State and persistence

| Record | Identity and contents |
| --- | --- |
| Filing | Read-only source record, identified by fiscal year, LGU fields and filing provenance. Retain source amounts and validation results. |
| Screening result | Computed for one LGU key and adjacent year pair. Retain both source references, assessability, reason, unrounded metrics and displayed trigger. |
| Review case | One local record per exact LGU key and year pair, created on first action. Store the baseline rule and triggering values with it. Opening a brief has no write side effect. |
| Review action | Append a timestamped request, follow-up or closure with the fields required by FR-06 and FR-07. Preserve the entry’s demo indicator. Use an action ID that stays stable across a retry of the same submission. |

Show **Awaiting review** for a flagged case with no action. A request moves it to **Evidence requested**. An assignment moves it to **Follow-up assigned**. Either action may follow an earlier open action. A reviewer may set **Closed** from any open status when the closure fields are complete. Closed cases remain accessible with their evidence history. Rows outside the review rule show **N/A** for review status.

Commit case creation and its action in one SQLite transaction. Enforce a unique case key and a unique action ID. Derive the current status, office, action and due date from the latest committed entry. A failed save leaves the previous state intact and allows a retry. A closure clears the pending action and due date from the meeting agenda. Use synthetic, labeled entries for the pitch.

## Delivery slices

| Order | User-visible result | Dependency | Verification |
| --- | --- | --- | --- |
| 1 | The reviewer can select adjacent years in the browser, filter the agenda and inspect the reason for each exclusion. | Supplied Parquet file and [data rules](data-rules.md) | Run AC-01 through AC-04, including both sensitivity checks and the effect of each filter on the population counts. |
| 2 | The reviewer can open and print a cited one-page brief with a specific hearing question. | Slice 1 results | Run AC-05 and inspect print output at normal page size. |
| 3 | The reviewer can request evidence, assign follow-up and record an evidenced decision that survives restart. | Slice 2 brief and stable case identity | Run AC-06 and AC-07 against a temporary local database. |
| 4 | The reviewer can export the current meeting agenda and demonstrate one complete case. | Slices 1–3 | Run AC-08. Check export columns, privacy and demo labels against the displayed case. |
| 5 | The reviewer can browse and export both source panels, inspect annual coverage and filing history, and compare a program gap to income where available. | Both Parquet panels and the screen and brief from slices 1–2 | Run AC-09 across all source years and seven review periods. Check cases with and without matching income. |

## Verification

Run `python -m unittest discover -s tests -v` in the project environment. For the browser checks, point `SURI_PONDO_DB` at a temporary SQLite file and launch the app using the README command. Follow Boliney from the filtered agenda through print preview, evidence request, follow-up, restart, closure and CSV export. Reuse the same database after restart. Inspect the downloaded files for AC-05, AC-08 and AC-09. [Acceptance scenarios](acceptance.md)

For hackathon delivery, document setup, data sources, the decision rule and policy recommendation in the root README and demonstrate the working flow in the pitch. [Participant guide](../../HACKATHON_GUIDE.md)
