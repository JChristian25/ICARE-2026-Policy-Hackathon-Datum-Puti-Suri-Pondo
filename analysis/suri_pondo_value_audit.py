"""Compare historical review rules using only pre-outcome filings to select cases.

Run from repository root: python analysis/suri_pondo_value_audit.py
Uses the BLGF LDRRMF CSV and the existing standard-library validation functions.
Outcome is another filing below 50% on the 70% program component. No intervention
outcomes, audit findings or staff workload observations enter this test.
"""
import json
from suri_pondo_history_audit import eligible_by_year
from suri_pondo_queries import rate


def check(years, end):
    prior, latest, future = (years[y] for y in (end - 2, end - 1, end))
    known = prior.keys() & latest.keys()
    by_latest = sorted(known, key=lambda k: (rate(latest[k]), k))
    low = [k for k in by_latest if rate(latest[k]) < 50]
    recurring = [k for k in low if rate(prior[k]) < 50]
    rules = {"below_latest": low, "below_both": recurring,
             "lowest_latest_equal_slots": low[:len(recurring)]}
    result = {}
    for name, keys in rules.items():
        observed = [k for k in keys if k in future]
        hits = sum(rate(future[k]) < 50 for k in observed)
        result[name] = {"selected": len(keys), "observed_next": len(observed),
                        "below_next": hits, "unknown": len(keys)-len(observed),
                        "observed_below_pct": round(100 * hits / len(observed), 1)}
    return result


if __name__ == "__main__":
    filings, _ = eligible_by_year()
    print(json.dumps({year: check(filings, year) for year in (2022, 2023, 2024)}, indent=2))
