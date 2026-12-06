"""Audit Suri-Pondo history options. Run: python analysis/suri_pondo_history_audit.py

Reads the distributed CSV with Python's standard library. Reuses the baseline's
fiscal validation and rate functions. Outputs counts by denominator as JSON.
"""
import csv
import json
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path

from suri_pondo_queries import MONEY, SOURCE, rate, valid

ROOT = Path(__file__).resolve().parents[1]
COLUMNS = [
    f"{component} | {measure}"
    for component in ("70% LDRRMF", "30% QUICK RESPONSE FUND", "TOTAL")
    for measure in ("Budget Appropriation", "Expenditures")
]


def eligible_by_year():
    # H1: exact source keys, per-year fiscal validation, duplicate exclusion.
    groups = defaultdict(list)
    source_counts = Counter()
    with (ROOT / SOURCE).open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            year = int(row["fiscal_year"])
            source_counts[year] += 1
            key = (row["REGION"], row["PROVINCE"], row["LGU NAME"],
                   row["LGU TYPE"] or row["LGU CODE"])
            if all(key):
                values = {field: Decimal(row[col]) if row[col] else None
                          for field, col in zip(MONEY, COLUMNS)}
                values["source_units"] = row["source_units"]
                groups[year, key].append(values)
    kept = defaultdict(dict)
    for (year, key), filings in groups.items():
        if len(filings) == 1 and valid(filings[0]):
            kept[year][key] = filings[0]
    return kept, source_counts


def audit():
    years, source_counts = eligible_by_year()
    # H2: same operational screen on each adjacent pair, with its own denominator.
    pairs = {}
    for year in sorted(years):
        if year - 1 not in years:
            continue
        eligible = years[year].keys() & years[year - 1].keys()
        recurring = {key for key in eligible if rate(years[year - 1][key]) < 50
                     and rate(years[year][key]) < 50}
        pairs[year] = (eligible, recurring)
    eligible, flagged = pairs[2024]
    assert len(eligible) == 1686 and len(flagged) == 213

    # H3: add one older valid filing to cases already selected in the baseline.
    # No new LGUs enter the queue and missing prior filing is explicitly unknown.
    history = {}
    for year in (2022, 2025):
        observed = flagged & years[year].keys()
        low = sum(rate(years[year][key]) < 50 for key in observed)
        history[year] = {"original_flagged": len(flagged), "with_valid_filing": len(observed),
                         "still_or_already_below_50": low, "at_or_above_50": len(observed) - low,
                         "unassessable": len(flagged - observed)}
    # H4: estimate the incremental workload of treating a zero QRF draw as a flag.
    qrf_allocated = {key for key in eligible if years[2024][key]["qrf_app"] > 0}
    qrf_unused = {key for key in qrf_allocated if years[2024][key]["qrf_exp"] == 0}
    # H5: check the feasibility of a 2022–2024 sequence on the demonstration case.
    case_key = ("CAR", "Abra", "Boliney", "Municipality")
    case = {}
    for year in (2022, 2023, 2024):
        filing = years[year].get(case_key)
        case[year] = {"program_appropriation": filing["program_app"],
                      "program_expenditure": filing["program_exp"],
                      "utilization_pct": rate(filing).quantize(Decimal("0.1"))} if filing else None
    # H6: repeated published amounts can warrant source reconciliation. Compare
    # cents to tolerate floating-point tails from the distributed source CSV.
    repeated = {}
    for name, cohort in [("all_assessable", eligible), ("flagged", flagged)]:
        equal = sum(
            all(years[2023][key][field].quantize(Decimal("0.01")) ==
                years[2024][key][field].quantize(Decimal("0.01")) for field in MONEY)
            for key in cohort
        )
        repeated[name] = {"denominator": len(cohort), "all_six_amounts_equal_to_cent": equal}
    return {
        "unchanged_amounts_between_filings": repeated,
        "source_filing_counts": dict(sorted(source_counts.items())),
        "adjacent_pairs": {f"{year - 1}-{year}": {"exact_assessable": len(keys),
                                                   "below_both": len(low)}
                           for year, (keys, low) in pairs.items()},
        "context_for_2023_2024_cases": history,
        "qrf_2024_in_assessable_pair_cohort": {
            "positive_qrf_appropriation": len(qrf_allocated),
            "zero_qrf_expenditure_given_positive": len(qrf_unused),
            "also_on_existing_program_agenda": len(qrf_unused & flagged),
            "additional_cases_if_zero_qrf_used_as_trigger": len(qrf_unused - flagged)},
        "boliney_case_program_history": case,
    }


if __name__ == "__main__":
    print(json.dumps(audit(), indent=2, default=str))
