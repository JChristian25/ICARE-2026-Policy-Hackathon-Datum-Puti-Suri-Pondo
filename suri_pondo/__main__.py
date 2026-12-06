"""Batch views of the complete panels. Example: python -m suri_pondo agenda > agenda.csv"""
import argparse
import sys

import pandas as pd

from .panels import Panels


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("view", choices=["coverage", "agenda", "ARI", "LDRRMF"])
    parser.add_argument("--year", type=int, help="Source year, or ending fiscal year for a review pair")
    args = parser.parse_args()
    panels = Panels()
    if args.view == "coverage":
        frame = pd.DataFrame(panels.coverage)
        year_field = "FY"
    elif args.view == "agenda":
        if args.year is not None and args.year not in panels.periods:
            parser.error(f"Choose an ending fiscal year from {panels.periods}")
        selected = panels.periods if args.year is None else [args.year]
        frame = pd.concat([panels.agendas[y] for y in selected]).drop(columns="case_id")
        frame.to_csv(sys.stdout, index=False)
        return
    else:
        frame = panels.raw[args.view]
        year_field = "fiscal_year"
    if args.year is not None:
        if args.year not in frame[year_field].unique():
            parser.error("Year outside the selected source coverage")
        frame = frame[frame[year_field] == args.year]
    frame.to_csv(sys.stdout, index=False)


if __name__ == "__main__":
    main()
