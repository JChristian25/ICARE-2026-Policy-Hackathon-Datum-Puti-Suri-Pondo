"""Read DPWH contract imagery metadata from local snapshots."""

from pathlib import Path

import duckdb
import pyarrow.parquet as pq

from .panels import DATA_ROOT

PHOTO_SUMMARY_FILE = DATA_ROOT / "external/derived/dpwh_photo_summary.parquet"


def dpwh_photo_summary(contract_id: str) -> dict | None:
    try:
        rows = pq.read_table(
            PHOTO_SUMMARY_FILE,
            columns=["photo_count", "latest_photo_timestamp"],
            filters=[("contract_id", "=", contract_id.strip().upper())],
        ).to_pylist()
    except FileNotFoundError:
        return None
    if len(rows) != 1 or rows[0]["photo_count"] is None:
        return None
    count, timestamp = rows[0]["photo_count"], rows[0]["latest_photo_timestamp"]
    return {"photo_count": count, "latest_photo_timestamp": timestamp.isoformat() if timestamp else None}


def dpwh_imagery_project(dpwh_file: Path, contract_id: str) -> dict | None:
    """Find any contract in the full DPWH extract by exact normalized ID."""
    with duckdb.connect() as db:
        cursor = db.execute(
            """
            SELECT contract_id, description, fiscal_year, province_norm, region, deo_name, status,
                   CASE WHEN has_valid_coords = 1 THEN latitude END AS latitude,
                   CASE WHEN has_valid_coords = 1 THEN longitude END AS longitude,
                   try_cast(start_date AS DATE) AS start_date,
                   CASE WHEN status = 'Completed' THEN try_cast(completion_date AS DATE) END AS actual_date
            FROM read_parquet(?)
            WHERE upper(trim(contract_id)) = ?
            LIMIT 2
            """,
            [str(dpwh_file), contract_id.strip().upper()],
        )
        names = [column[0] for column in cursor.description]
        rows = cursor.fetchall()
    if len(rows) != 1:
        return None
    project = dict(zip(names, rows[0]))
    return {**project, "photo_summary": dpwh_photo_summary(project["contract_id"])}
