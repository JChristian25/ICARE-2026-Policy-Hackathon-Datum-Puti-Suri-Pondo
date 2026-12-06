"""Reproduce Suri-Pondo's tables and chart values from the repository root.

Install duckdb and openpyxl. Run: python analysis/suri_pondo_queries.py
For offline use, pass --helper /path/to/the/pinned/analyze.py.
The JSON written to stdout contains all published statistics.
"""
import argparse
import hashlib
import json
import subprocess
import sys
import urllib.request
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from statistics import median, quantiles
from tempfile import TemporaryDirectory

SOURCE = Path("data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.csv")
REV = "f064b3f42f336dc316eeac2d0b1579047a90d0c2"
URL = f"https://raw.githubusercontent.com/bytedance/deer-flow/{REV}/skills/public/data-analysis/scripts/analyze.py"
SHA = "fcc2f7886c1aaba1f9528fd189ef70bd1c90301ef9eae1607940238d1bc42ae6"
MONEY = ("program_app", "program_exp", "qrf_app", "qrf_exp", "total_app", "total_exp")
TABLE = SOURCE.stem

# Q1: profile the full panel. Q2: project each field needed for the two-year analysis.
PROFILE = f"SELECT count(*) AS filings, min(fiscal_year) AS first_fy, max(fiscal_year) AS last_fy FROM {TABLE}"
FILINGS = f"""
SELECT fiscal_year AS fy, "REGION" AS region, "PROVINCE" AS province, "LGU NAME" AS lgu,
       coalesce("LGU TYPE", "LGU CODE") AS kind, source_file, source_sheet, source_units,
       "70% LDRRMF | Budget Appropriation" AS program_app,
       "70% LDRRMF | Expenditures" AS program_exp,
       "30% QUICK RESPONSE FUND | Budget Appropriation" AS qrf_app,
       "30% QUICK RESPONSE FUND | Expenditures" AS qrf_exp,
       "TOTAL | Budget Appropriation" AS total_app,
       "TOTAL | Expenditures" AS total_exp
FROM {TABLE} WHERE fiscal_year IN (2023, 2024)
"""


def extract(helper, work):
    if helper is None:
        helper = work / "analyze.py"
        with urllib.request.urlopen(URL, timeout=30) as response:
            helper.write_bytes(response.read())
    if hashlib.sha256(helper.read_bytes()).hexdigest() != SHA:
        raise ValueError("Unexpected DeerFlow helper revision")
    cli = [sys.executable, str(helper), "--files", str(SOURCE), "--action"]
    # Q0: the skill's schema, counts, missingness and sample inspection.
    inspection = subprocess.run(cli + ["inspect"], check=True, capture_output=True, text=True)
    if TABLE not in inspection.stdout:
        raise ValueError("Table missing from the DeerFlow schema inspection")
    outputs = []
    for name, sql in [("profile", PROFILE), ("filings", FILINGS)]:
        dest = work / f"{name}.json"
        subprocess.run(cli + ["query", "--sql", sql, "--output-file", str(dest)],
                       check=True, stdout=subprocess.DEVNULL)
        outputs.append(json.loads(dest.read_text(), parse_float=Decimal))
    return outputs


def valid(row):
    if row["source_units"] != "PHP" or any(row[k] is None for k in MONEY):
        return False
    a, b, c, e, t, u = (Decimal(row[k]) for k in MONEY)
    return (all(v.is_finite() and v >= 0 for v in (a, b, c, e, t, u))
            and a > 0 and t > 0
            and max(abs(a + c - t), abs(b + e - u)) <= Decimal("0.02"))


def rate(row):
    return 100 * Decimal(row["program_exp"]) / Decimal(row["program_app"])


def analyze(profile, rows):
    # Q3: union keys, match consecutive years, and partition exclusions.
    grouped = defaultdict(lambda: defaultdict(list))
    incomplete_identity = 0
    for row in rows:
        key = tuple(row[k] for k in ("region", "province", "lgu", "kind"))
        if not all(key):
            incomplete_identity += 1
            continue
        grouped[key][int(row["fy"])].append(row)
    coverage = Counter()
    pairs = {}
    for key, years in grouped.items():
        if any(len(records) > 1 for records in years.values()):
            coverage["ambiguous"] += 1
        elif len(years) == 1:
            coverage[f"only_{next(iter(years))}"] += 1
        else:
            pair = (years[2023][0], years[2024][0])
            if all(valid(row) for row in pair):
                pairs[key] = pair
            else:
                coverage["failed_fiscal_checks"] += 1
    coverage["assessable"] = len(pairs)
    assert sum(coverage.values()) == len(grouped)

    # Q4: paired status transitions and workload at three strict cutoffs.
    rates = [(rate(first), rate(last)) for first, last in pairs.values()]
    transitions = Counter(("low" if a < 50 else "other") + "_" +
                          ("low" if b < 50 else "other") for a, b in rates)
    sensitivity = {t: sum(a < t and b < t for a, b in rates) for t in (40, 50, 60)}
    # Q5: latest-year peso gap distribution among recurring cases, inclusive quartiles.
    gaps = [p["program_app"] - p["program_exp"] for y, p in pairs.values()
            if rate(y) < 50 and rate(p) < 50]
    q1, mid, q3 = quantiles(gaps, n=4, method="inclusive")
    assert mid == median(gaps) and len(gaps) == sensitivity[50]
    # Q6: obtain the real illustrative hearing brief by its full source key.
    case = pairs[("CAR", "Abra", "Boliney", "Municipality")]
    example = [dict(row, utilization_pct=rate(row),
                    program_gap=row["program_app"] - row["program_exp"]) for row in case]
    return dict(profile=profile[0], source_sha256=hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
                identified_keys=len(grouped), incomplete_identity_rows=incomplete_identity,
                coverage=coverage, transitions=transitions, sensitivity=sensitivity,
                gap_quartiles_php=[q1, mid, q3], example=example,
                flagged_pct={t: 100 * n / len(pairs) for t, n in sensitivity.items()},
                low_in_2023=transitions["low_low"] + transitions["low_other"],
                low_in_2024=transitions["low_low"] + transitions["other_low"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--helper", type=Path)
    args = parser.parse_args()
    with TemporaryDirectory() as folder:
        profile, rows = extract(args.helper, Path(folder))
        print(json.dumps(analyze(profile, rows), default=str, indent=2))
