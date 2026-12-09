#!/usr/bin/env python3
"""Build a small offline index of DPWH photo counts and reported timestamps."""

from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb
import pyarrow.parquet as pq

from acquire_supplemental_data import Downloader, EXTERNAL, RAW, sha256

NAME = "dpwh_transparency_data_all_details.parquet"
SOURCE = (
    "https://huggingface.co/datasets/bettergovph/dpwh-transparency-data/resolve/"
    f"9617fe6833de522e7151947b2ca7529a4e46273c/{NAME}"
)
CHECKSUM = "953f0bf99d162c062210219cc5f75c22df85049c24c0dae602c1f4dc976a7c97"


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Use a previously downloaded original Parquet")
    args = parser.parse_args()
    if args.source:
        source = args.source
        if sha256(source) != CHECKSUM:
            parser.error("Original DPWH Parquet checksum mismatch")
    else:
        RAW.mkdir(parents=True, exist_ok=True)
        source = Downloader().fetch(NAME, SOURCE, expected=CHECKSUM)

    with duckdb.connect() as db:
        table = db.sql(
            """
            SELECT
                upper(trim(contractId)) AS contract_id,
                totalImages AS photo_count,
                try_cast(latestImageDate AS TIMESTAMP) AS latest_photo_timestamp
            FROM read_parquet(?)
            WHERE nullif(trim(contractId), '') IS NOT NULL
            QUALIFY count(*) OVER (PARTITION BY upper(trim(contractId))) = 1
            ORDER BY contract_id
            """,
            params=[str(source)],
        ).to_arrow_table()

    destination = EXTERNAL / "derived" / "dpwh_photo_summary.parquet"
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=destination.parent) as temp:
        staged = Path(temp) / destination.name
        pq.write_table(table, staged, compression="zstd")
        staged.replace(destination)
    print(f"Indexed {table.num_rows:,} contracts in {destination}")


if __name__ == "__main__":
    main()
