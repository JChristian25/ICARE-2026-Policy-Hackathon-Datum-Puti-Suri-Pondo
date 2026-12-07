#!/usr/bin/env python3
"""Validate and ingest quarterly BLGF LIFT LDRRMF filings into a Parquet snapshot."""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from suri_pondo.quarterly import ingest_quarterly_file


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Quarterly LDRRMF CSV, Parquet, or XLSX input file")
    parser.add_argument("--output", type=Path, default=None, help="Output validated Parquet path")
    parser.add_argument("--report", type=Path, default=None, help="Optional JSON validation report path")
    args = parser.parse_args()

    result = ingest_quarterly_file(args.input, args.output)
    rendered = json.dumps(result, indent=2, ensure_ascii=False)
    if args.report is not None:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)


if __name__ == "__main__":
    main()
