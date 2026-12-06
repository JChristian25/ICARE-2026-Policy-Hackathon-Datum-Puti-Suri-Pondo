# Fiscal data and screening rules

These rules define FR-01 through FR-05 in the [system specification](spec.md). The published input is the BLGF LGU × fiscal year LDRRMF panel, FY2018–FY2025. Values are nominal Philippine pesos. [Source panel](../../data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet) · [Data dictionary](../../docs/LDRRMF_DATA_DICTIONARY.md)

## Inputs and identity

- Preserve `source_file`, `source_sheet`, `source_units` and `fiscal_year`. Read the named fiscal columns under the exact parent headings `70% LDRRMF`, `30% QUICK RESPONSE FUND` and `TOTAL`. Each parent has the leaves `Budget Appropriation` and `Expenditures`, joined in the source header by ` | `.
- Match the exact tuple of `REGION`, `PROVINCE`, `LGU NAME` and LGU type in adjacent years. For type use `LGU TYPE`, falling back to `LGU CODE` when missing, as in FY2021. Preserve source spellings. A changed spelling or region can produce two unmatched keys. Exclusion counts describe keys observed in the selected filings.
- Build the population from keys appearing in either year. Require exactly one row in each year for an assessable pair. A duplicate key remains one excluded key, with references to the conflicting filings. Report rows with incomplete identity as data-quality exceptions separately from counts of identified LGUs.

## Fiscal checks and calculations

1. Require a PHP filing with six finite, present, nonnegative numeric amounts. Program and total appropriations must each exceed zero. An explicit zero expenditure is valid.
2. For appropriation and expenditure separately, require the absolute difference between the two component amounts summed and the reported total to be at most ₱0.02. Use decimal comparisons for currency boundaries. An invalid filing makes the pair **Unable to assess**. Display the year and failed check.
3. For each valid filing and each component or total, compute utilization as expenditure divided by appropriation, expressed as a percentage. Display **N/A** when a QRF appropriation is zero. Compute the signed peso gap as appropriation minus expenditure. Preserve a negative gap and a rate above 100% if reported figures yield them.
4. For the operational rule use a strict 50% cutoff. A pair **Meets review rule** only when each year’s 70% program expenditure is strictly below half that year’s program appropriation. All other assessable pairs **Do not meet** the rule (UI label **Does not meet review rule**). Compare before display rounding. Use one decimal place for rates and two for peso amounts on the brief.
5. Treat the 40% and 60% cutoffs as sensitivity checks on the same assessable population. The default agenda and saved review cases use the 50% rule. An empty geography filter result has zero counts and an empty list.

## Published baseline for FY2023–FY2024

| Measure | Expected |
| --- | ---: |
| Distinct exact keys observed in either year | 1,723 |
| Present in both years | 1,700 |
| Present in FY2023 only / FY2024 only | 7 / 16 |
| Matched pairs excluded by fiscal checks | 14 |
| Assessable / unable to assess | 1,686 / 37 |
| Meets / does not meet the 50% rule | 213 / 1,473 |
| Meets the 40% / 60% sensitivity cutoff | 140 / 321 |

The 50% cutoff, two-year window and ₱0.02 reconciliation tolerance are screening choices. The rule prioritizes questions for a reviewer. Interpreting zero QRF spending requires event and reserve context that the annual panel does not supply.


## Full-panel income context

Read all source rows and columns from both datasets. ARI spans FY2009–FY2025 and LDRRMF spans FY2018–FY2025. The screening series starts with FY2018–FY2019. Match the ending fiscal year and exact geographic key to one positive ARI value. Compute 100 × latest program gap / ARI. For FY2022 the source label is unknown; the amount uses the dictionary’s nominal-peso interpretation and the brief flags the unit assumption. Unmatched, duplicate and unusable ARI records leave the income comparison unavailable. Earlier ARI filings and incomplete source identities are accessible in Source filings. [ARI dictionary](../../docs/DATA_DICTIONARY_ARI.md)
