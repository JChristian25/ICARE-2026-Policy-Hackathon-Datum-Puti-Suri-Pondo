"""Run from the repo root with Python and duckdb. Uses the published ENR CSV and flood pilot SQL."""
import csv
import json
from collections import Counter
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
if Path.cwd() != ROOT:
    raise SystemExit("Run from the repository root so the flood SQL can resolve its inputs.")

with duckdb.connect() as db:
    pilot = (ROOT / "analysis/flood_contract_review.sql").read_text().strip().rstrip(";")
    totals = db.execute(f"""
        SELECT count(*), count(*) FILTER (WHERE schedule_review),
               count(*) FILTER (WHERE price_review),
               count(*) FILTER (WHERE schedule_review OR price_review)
        FROM ({pilot}) pilot
    """).fetchone()
    print("Flood pilot (contracts, schedule, price, either):", totals)

with (ROOT / "data/LGF/ENR/lgu_enr_2018_2023.csv").open(encoding="utf-8-sig", newline="") as f:
    rows = csv.DictReader(f)
    header = rows.fieldnames
    print("ENR fields", header)
    counts = Counter(row["source_sheet"] for row in rows if row["fiscal_year"] == "2023")
    print("FY2023 ENR disclosure rows by sheet:", json.dumps(counts, sort_keys=True))
