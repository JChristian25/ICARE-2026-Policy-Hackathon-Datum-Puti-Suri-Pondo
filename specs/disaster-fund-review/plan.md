# Implementation plan

Serve the React interface and its data API with FastAPI on the reviewer's computer. The reviewer opens the local URL in a browser. Python uses pandas and PyArrow to read the Parquet panels. Share the screening calculations across the browser views, downloads and batch commands. [System specification](spec.md) · [Launch and batch export instructions](../../README.md#7-setup-and-installation-guide)

A source filing retains its original amounts, fiscal year, LGU identity and provenance. A screening result is computed for an exact LGU key and adjacent year pair, with its assessability, reasons and context. Policy questions and recommended checks follow from those results.

## Delivery slices

| Order | User-visible result | Dependency | Verification |
| --- | --- | --- | --- |
| 1 | The reviewer can select adjacent years in the browser, filter the agenda and inspect the reason for each exclusion. | Supplied Parquet file and [data rules](data-rules.md) | Run AC-01 through AC-04, including both sensitivity checks and the effect of each filter on the population counts. |
| 2 | The reviewer can open and print a cited one-page brief with a specific hearing question. | Slice 1 results | Run AC-05 and inspect print output at normal page size. |
| 3 | Each brief presents source-derived observations and recommended checks. The Budget Flow detail shows allotment evidence and provenance. | Slice 2 and the DBM snapshot | Run AC-06 and AC-07 across the web interface and API. |
| 4 | The reviewer can export the filtered screening list for a meeting. | Slices 1–2 | Run AC-08 and compare the actual downloaded rows with the screen. |
| 5 | The reviewer can browse and export both source panels, inspect annual coverage and filing history, and compare a program gap to income where available. | Both Parquet panels and the screen and brief from slices 1–2 | Run AC-09 across all source years and seven review periods. Check cases with and without matching income. |

## Verification

Run `python -m unittest discover -s tests -v` and the Playwright suite in the project environment. Follow Boliney from the screening list through print and CSV export. Check the Budget Flow map and former write endpoints. [Acceptance scenarios](acceptance.md)

For hackathon delivery, document setup, data sources, the decision rule and policy recommendation in the root README and demonstrate the working flow in the pitch. [Participant guide](../../HACKATHON_GUIDE.md)
