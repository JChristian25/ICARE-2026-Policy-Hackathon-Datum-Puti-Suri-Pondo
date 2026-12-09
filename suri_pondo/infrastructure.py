"""Search public infrastructure evidence across national agencies and LGUs."""

from functools import lru_cache
from pathlib import Path
import re
from typing import Annotated

import duckdb
from fastapi import APIRouter, HTTPException, Query

from .flood_contracts import DPWH_FILE
from .panels import DATA_ROOT


BUNDLED = Path(__file__).resolve().parents[1] / "data/infrastructure"
AWARDS_FILE = "philgeps_works_awards.parquet"
SELECTED_FILE = "selected_records.json"
PAGE_SIZE = 25
router = APIRouter(prefix="/api/infrastructure", tags=["infrastructure"])

DPWH = r"""
SELECT 'dpwh:' || contract_id AS id, coalesce(description, 'Description unavailable') AS title,
       CASE
           WHEN infra_sector = 'Buildings & Facilities'
                AND regexp_matches(lower(description), '\b(halls? of justice|courthouse|court building)\b')
                THEN 'Justice facilities'
           WHEN infra_sector = 'Buildings & Facilities'
                AND regexp_matches(lower(description), '\b(school buildings?|classrooms?|school facilities)\b')
                THEN 'Schools & classrooms'
           WHEN infra_sector = 'Buildings & Facilities'
                AND regexp_matches(lower(description), '\b(barangay halls?|covered courts?|basketball courts?|municipal halls?|city halls?)\b')
                THEN 'Local civic facilities'
           WHEN infra_sector = 'Buildings & Facilities'
                AND regexp_matches(lower(description), '\b(hospital|health cent(er|re)|health stations?|rural health unit)\b')
                THEN 'Health facilities'
           WHEN infra_sector = 'Buildings & Facilities' THEN 'Other buildings & facilities'
           ELSE coalesce(infra_sector, 'Other Infrastructure')
       END AS sector,
       'DPWH' AS agency, deo_name AS office,
       nullif(concat_ws(', ', nullif(province_norm, ''), nullif(region, '')), '') AS location,
       fiscal_year AS year, NULL::VARCHAR AS record_date, contract_id AS reference,
       CASE WHEN status = 'For Procurement' THEN 'Procurement'
            WHEN status IN ('Completed', 'On-Going', 'Terminated') THEN 'Implementation'
            ELSE 'Contract record' END AS stage,
       nullif(status, '') AS status,
       CASE WHEN isfinite(budget_php) THEN budget_php END AS amount_php,
       'Reported budget' AS amount_label,
       'iCARE / BetterGov · DPWH Transparency' AS source,
       'https://transparency.dpwh.gov.ph/' AS source_url,
       contract_id, NULL::VARCHAR AS case_id, 1 AS priority
FROM read_parquet(?)
"""

AWARDS = """
SELECT id, title, sector, agency, office, location, year, record_date, reference,
       'Award' AS stage, 'Award notice' AS status, amount_php,
       'Reported award amount' AS amount_label,
       'PhilGEPS via Love the Philippines' AS source, source_url,
       NULL::VARCHAR AS contract_id, NULL::VARCHAR AS case_id, 1 AS priority
FROM read_parquet(?)
"""

SELECTED = """
SELECT id, title, sector, agency, office, location, year, record_date, reference, stage,
       status, amount_php,
       CASE WHEN amount_php IS NOT NULL THEN 'Enacted appropriation' END AS amount_label,
       source, source_url,
       NULL::VARCHAR AS contract_id, case_id, 0 AS priority
FROM read_json(?, columns = {
    id: 'VARCHAR', title: 'VARCHAR', sector: 'VARCHAR', agency: 'VARCHAR', office: 'VARCHAR',
    location: 'VARCHAR', year: 'INTEGER', record_date: 'VARCHAR', reference: 'VARCHAR',
    stage: 'VARCHAR', status: 'VARCHAR', amount_php: 'DOUBLE',
    source: 'VARCHAR', source_url: 'VARCHAR', case_id: 'VARCHAR'
})
"""


def _catalog_sources():
    sources = []
    for statement, path in (
        (DPWH, DPWH_FILE),
        (AWARDS, DATA_ROOT / "infrastructure" / AWARDS_FILE),
        (SELECTED, DATA_ROOT / "infrastructure" / SELECTED_FILE),
    ):
        if statement != DPWH and not path.is_file():
            path = BUNDLED / path.name
        if path.is_file():
            sources.append((statement, str(path), path.stat().st_mtime_ns))
    return tuple(sources)


def _catalog_sql(sources):
    return " UNION ALL ".join(statement for statement, _, _ in sources), [path for _, path, _ in sources]


@lru_cache(maxsize=4)
def _catalog_options(sources):
    sql, paths = _catalog_sql(sources)
    with duckdb.connect() as db:
        rows = db.execute(f"""
            SELECT sector, agency, year, stage, count(*) AS records
            FROM ({sql}) GROUP BY ALL
        """, paths).fetchall()
    sectors = {}
    agencies = {}
    for sector, agency, _, _, count in rows:
        sectors[sector] = sectors.get(sector, 0) + count
        agencies[agency] = agencies.get(agency, 0) + count
    return {
        "sectors": dict(sorted(sectors.items())),
        "agencies": dict(sorted(agencies.items())),
        "years": sorted({year for _, _, year, _, _ in rows if year is not None}, reverse=True),
        "stages": sorted({stage for _, _, _, stage, _ in rows}),
    }


@router.get("")
def infrastructure_catalog(
    search: Annotated[str, Query(max_length=180)] = "",
    sector: Annotated[str, Query(max_length=80)] = "",
    agency: Annotated[str, Query(max_length=80)] = "",
    location: Annotated[str, Query(max_length=100)] = "",
    stage: Annotated[str, Query(max_length=40)] = "",
    period: Annotated[int | None, Query(ge=1900, le=2100)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
):
    sources = _catalog_sources()
    if not sources:
        raise HTTPException(503, "Infrastructure data is unavailable.")
    sql, paths = _catalog_sql(sources)
    clauses = []
    args = []
    for column, value in (("sector", sector), ("agency", agency), ("stage", stage), ("year", period)):
        if value:
            clauses.append(f"{column} = ?")
            args.append(value)
    location = location.strip()
    if re.fullmatch(r"region [ivx]+(?:-[a-z])?", location, re.IGNORECASE):
        clauses.append("regexp_matches(lower(location), ?)")
        args.append(r"\b" + re.escape(location.lower()) + r"(?:$|[^a-z0-9-])")
    elif location:
        clauses.append("contains(lower(location), lower(?))")
        args.append(location)
    if search.strip():
        clauses.append("contains(lower(concat_ws(' ', title, reference, office, location)), lower(?))")
        args.append(search.strip())

    where = " WHERE " + " AND ".join(clauses) if clauses else ""
    filtered = f"FROM ({sql}){where}"
    with duckdb.connect() as db:
        total = db.execute(f"SELECT count(*) {filtered}", [*paths, *args]).fetchone()[0]
        page = min(page, max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE))
        result = db.execute(f"""
            SELECT * EXCLUDE (priority) {filtered}
            ORDER BY priority, year DESC NULLS LAST, id
            LIMIT ? OFFSET ?
        """, [*paths, *args, PAGE_SIZE, (page - 1) * PAGE_SIZE])
        columns = [column[0] for column in result.description]
        rows = [dict(zip(columns, row)) for row in result.fetchall()]
    return {
        "rows": rows, "total": total, "page": page, "page_size": PAGE_SIZE,
        "options": _catalog_options(sources),
        "coverage": {
            "dpwh": any(source[0] == DPWH for source in sources),
            "philgeps": any(source[0] == AWARDS for source in sources),
            "selected": any(source[0] == SELECTED for source in sources),
        },
    }
