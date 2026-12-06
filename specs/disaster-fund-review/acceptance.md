# Acceptance scenarios

These are implementation acceptance targets. The reference figures below were checked against the supplied Parquet panel. The [delivery plan](plan.md) maps the user-facing checks.

| ID | Requirements | Setup and expected outcome |
| --- | --- | --- |
| AC-01 | FR-01, FR-02 | Load the unfiltered FY2023–FY2024 pair. The three labels account for all 1,723 identified keys. Expect 213 meeting the rule, 1,473 assessable below the review priority (at least one year at or above the cutoff), and 37 unable to assess. Recalculate at 40% and 60% and reproduce 140 and 321 flagged pairs respectively. |
| AC-02 | FR-01, FR-02 | With otherwise valid test filings, a program rate of exactly 50% in either year clears the flag. Rates of 49.99% in both years trigger it even if rounded display reads 50.0%. Two zero program expenditures with positive program appropriations trigger it. With both program rates at 75%, zero QRF spending alone leaves the pair outside the rule. A zero QRF appropriation displays an N/A QRF rate. |
| AC-03 | FR-01, FR-02, FR-04 | Exercise a missing year, duplicate key, missing or negative amount, zero program appropriation and discrepancy of ₱0.03. Each produces a visible reason and exclusion from the denominator. An otherwise valid ₱0.02 discrepancy passes. A missing identity is reported separately. A filing whose type is present only under the FY2021 alias matches on that type. |
| AC-04 | FR-01, FR-02, FR-03 | Open the local browser app. The left panel offers only adjacent published years. With all geographies and LGU types in the default period, the three summary counts are 1,686 assessable, 213 meeting the rule and 37 unable to assess. Select CAR, Abra and Municipality. Expect 27 assessable, one meeting the rule (Boliney) and zero unable to assess. Switch to **Does not meet review rule**. Expect 26 rows and the same three summary counts. Each result has a readable text label. |
| AC-05 | FR-04, FR-05 | Open Boliney’s brief in the browser. Find the FY2024 program gap beside the hearing question and each workbook and sheet beside the filing figures. Print the brief at normal scale. Verify the figures below, both workbook and sheet references, the QRF figures, the rule and the hearing question on one page. The brief requests supporting records and leaves the cause unresolved. |
| AC-06 | FR-05, FR-09 | Inspect a flagged LGU, a filing exception and a single-year decline. Each brief shows the source-derived observation and relevant checks. Use the Budget Flow map and confirm the LGU detail shows allotment evidence and provenance. |
| AC-07 | FR-09 | Launch the app with a temporary legacy database path. Exercise the overview, screening list, LGU brief and Budget Flow detail. Confirm no database is created and the former decision and follow-up write endpoints reject POST requests. |
| AC-08 | FR-03, FR-08 | Download the **Export filtered agenda** CSV and compare the row selection, order, trigger, latest gap and income context with the screen. An empty selection exports the same headers and zero rows. |
| AC-09 | FR-10, FR-11 | Load 13,150 disaster rows (16 columns) and 29,107 income rows (37 columns). Source exports include all 8 and 17 fiscal years respectively. Evaluate all seven adjacent pairs. For FY2023–FY2024, preserve 213 flagged records with exact-first + dictionary `lgu_key` ARI recovery (all 213 flagged cases resolved in FY2024, while preserving unmatched cases where ARI is absent such as FY2024–FY2025). Verify Boliney’s gap/ARI rounds to 3.70%. |

## Reference brief for Boliney, Abra

| Fiscal year | Program appropriated | Program spent | Program utilization | Program gap | QRF appropriated | QRF spent | Total appropriated | Total spent |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2023 | ₱4,025,000.00 | ₱1,000,000.00 | 24.8% | ₱3,025,000.00 | ₱1,725,000.00 | ₱835,000.19 | ₱5,750,000.00 | ₱1,835,000.19 |
| 2024 | ₱4,719,197.52 | ₱500,000.00 | 10.6% | ₱4,219,197.52 | ₱1,729,458.89 | ₱0.00 | ₱6,448,656.41 | ₱500,000.00 |

The corresponding source references are `FY2023-LDRRMF-by-LGU.xlsx`, sheet `By LGU`, and `FY2024-LDRRMF-by-LGU.xlsx`, sheet `FY2024`. These are provenance values carried in the [supplied panel](../../data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet). The [data rules](data-rules.md) define how to reproduce all rates and the fiscal brief’s eligibility.
