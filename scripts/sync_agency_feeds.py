#!/usr/bin/env python3
"""Validate or extract inter-agency feeds (PhilGEPS all-flagged via DuckDB, Quarterly LDRRMF, AIP, Hazards)."""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from suri_pondo.connectors import load_aip_registry, load_hazard_table, philgeps_duckdb_extract
from suri_pondo.quarterly import ingest_quarterly_file


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--validate-quarterly", type=Path, default=None, help="Validate a quarterly LDRRMF CSV/Parquet/XLSX")
    parser.add_argument("--quarterly-out", type=Path, default=None, help="Optional output Parquet for quarterly validation")
    parser.add_argument("--validate-aip", type=Path, default=None, help="Validate an external AIP JSON/Parquet file")
    parser.add_argument("--validate-hazards", type=Path, default=None, help="Validate a PSGC-keyed hazard CSV/Parquet file")
    parser.add_argument("--philgeps-bulk", type=Path, default=None, help="Path to bulk PhilGEPS agency_awards.csv.gz")
    parser.add_argument("--agency", action="append", default=[], help="Target agency slug(s) for PhilGEPS DuckDB extract")
    parser.add_argument("--year", type=int, default=2024, help="Fiscal year for PhilGEPS extract")
    args = parser.parse_args()

    report: dict = {}
    if args.validate_quarterly is not None:
        report["quarterly"] = ingest_quarterly_file(args.validate_quarterly, args.quarterly_out)
    if args.validate_aip is not None:
        programs = load_aip_registry(args.validate_aip)
        report["aip"] = {"programs": len(programs), "activities": sum(len(p["activities"]) for p in programs)}
    if args.validate_hazards is not None:
        hazards = load_hazard_table(args.validate_hazards)
        report["hazards"] = {"psgcs": len(hazards)}
    if args.philgeps_bulk is not None:
        retained, summary = philgeps_duckdb_extract(args.philgeps_bulk, args.agency, fiscal_year=args.year)
        report["philgeps"] = {"retained_rows": len(retained), "summary": summary}

    if not report:
        parser.error("Provide at least one --validate-* or --philgeps-bulk action.")
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
