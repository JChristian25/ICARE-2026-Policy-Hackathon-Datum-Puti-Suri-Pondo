# Budget Flow data

The **Budget Flow** workspace starts with FY2026 National Tax Allotment (NTA) shares. DBM releases each LGU's share directly. Province and region filters describe geographic browsing. The detail view lists inter-LGU transfers when the evidence file supplies both parties, an amount, a date, and a supporting reference. The transfer amounts remain outside the NTA allotment, release, and receipt totals. [Local Government Code, Section 286](https://www.lawphil.net/statutes/repacts/ra1991/ra_7160_1991.html)

## Bundled snapshots

- `allotments.parquet` uses the **FY 2026** column in the province, city, municipality, and barangay sheets of DBM COMPASS's active FY2027 export. Each record retains its worksheet and row number. The four level totals reconcile to the final FY2026 DBM memorandum and sum to **₱1,190,509,672,000**. The export has 73 barangay rows reporting zero in FY2026. The view preserves those workbook values. The Metro Manila entry in the province sheet represents the MMDA share, as explained in the memorandum. [DBM workbook](https://api.compass.gov.ph/api/v1/public/nta/export?fy=2027) · [DBM Local Budget Memorandum No. 92B](https://www.dbm.gov.ph/wp-content/uploads/Issuances/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf)
- `boundaries.parquet` uses James Faeldon's simplified GeoJSON maps from release v1.1.1, with PSGC codes from 3Q 2026. The underlying boundaries are by NAMRIA and PSA via OCHA's Common Operational Dataset, licensed CC BY 3.0 IGO. The app joins barangays on their 10-digit PSGC codes and matches upper-level workbook rows by LGU name and type, using the province to disambiguate same-name entries. The Metro Manila province-sheet entry and 74 barangay records have no matched polygon. They remain searchable in the table. Barangay polygons load after selecting a city or municipality within a region or province. The map uses these bundled polygons and needs no basemap service. [GeoJSON release](https://github.com/faeldon/philippines-json-maps/releases/tag/v1.1.1) · [OCHA boundaries](https://data.humdata.org/dataset/cod-ab-phl) · [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/) · [MIT license](BOUNDARY_LICENSE.txt)

To regenerate the snapshot, download the workbook and the release asset `geojson-lowres.zip` listed below. Run `python analysis/build_budget_flow.py <workbook.xlsx> <geojson-lowres.zip>` from the repository root. The builder verifies both input hashes, the four fiscal totals, boundary coverage, and the mapped row IDs. A changed source requires reviewing these controls and checking supplemental evidence against the workbook's sheet and row identifiers.

The builder stages both Parquet files before publishing them. A fresh destination uses the flat layout. When replacing an existing pair, the builder can publish a complete `snapshot-…` directory and atomically switch the `CURRENT` file to that directory. Consumers read both files from the directory named in `CURRENT`, or from the snapshot root when the marker is absent. The API pins one directory per instance. Restart it to load a replacement.

| Input | SHA-256 |
| --- | --- |
| COMPASS FY2027 export used for the FY2026 snapshot | `ac2edac55189f974f446a375cb92648834e88bfae6694ed56b2800c2ed5caba0` |
| v1.1.1 `geojson-lowres.zip` | `a98f5a29bebac0708526d08d9452bbbe90b4bf72d28cb53e6535664e28e26086` |

## Supplemental source records

To include separately documented records in the read-only analysis, set `SURI_PONDO_BUDGET_EVIDENCE` to an absolute JSON file path before starting the Python API. Keep this file outside the repository. Restart the API after replacing it. Use the `lgu` value from the selected record's URL as the key in the evidence file.

- The top-level object takes `year` (2026), an optional `lgu` object keyed by record ID, and an optional `transfers` array.
- Each LGU entry accepts optional `release`, `receipt`, and `finding` objects. Each release or receipt object takes the documented cumulative FY2026 amount as integer `centavos`, an as-of `date` in YYYY-MM-DD format, and a redacted `reference`. Use an explicit zero only for evidence that records zero. An omitted value appears as **No record**. Comparing release and receipt requires matching as-of dates. An amount above the annual allotment can be identified independently of the other statement's cutoff.
- Each `finding` takes a `status` of `Compliant` or `Confirmed non-compliance`, plus `rule`, `reason`, `office`, `due`, and a redacted `reference`. Use verified findings from supporting records. The app calculates financial discrepancies and labels unsupported findings **Insufficient evidence**.
- Each transfer takes `sender` and `recipient` using their record IDs, positive integer `centavos`, a YYYY-MM-DD `date`, and a redacted `reference`.
