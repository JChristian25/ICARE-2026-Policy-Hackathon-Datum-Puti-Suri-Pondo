"""DuckDB-backed analytical queries across the full DPWH flood-control portfolio."""
from collections import OrderedDict
from datetime import date
from pathlib import Path
from typing import Any

import duckdb
import numpy as np
import pandas as pd

ACTIVE_PIPELINE_STATUSES = ("On-Going", "For Procurement", "Not Yet Started", "Terminated")
_SUMMARY_CACHE: OrderedDict[tuple[str, int, int | None, str], dict[str, Any]] = OrderedDict()


def _py(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, (float, np.floating)):
        return None if pd.isna(value) else float(value)
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, pd.Timestamp):
        return None if pd.isna(value) else value.strftime("%Y-%m-%d")
    if isinstance(value, date):
        return value.isoformat()
    if pd.isna(value):
        return None
    return value


def _summary_for(dpwh_file: Path, year: int | None, region: str) -> dict[str, Any]:
    mtime = dpwh_file.stat().st_mtime_ns
    cache_key = (str(dpwh_file), mtime, year, region)
    cached = _SUMMARY_CACHE.get(cache_key)
    if cached is not None:
        _SUMMARY_CACHE.move_to_end(cache_key)
        return cached

    path = str(dpwh_file)
    where_clauses = ["infra_sector = 'Flood Control & Drainage'"]
    params: list[Any] = []
    if year is not None:
        where_clauses.append("fiscal_year = ?")
        params.append(year)

    base_where = " AND ".join(where_clauses)
    scoped_clauses = list(where_clauses)
    scoped_params = list(params)
    if region:
        scoped_clauses.append("region = ?")
        scoped_params.append(region)
    scoped_where = " AND ".join(scoped_clauses)

    with duckdb.connect() as db:
        regions = [
            r[0]
            for r in db.execute(
                f"SELECT DISTINCT region FROM read_parquet(?) WHERE {base_where} AND region IS NOT NULL ORDER BY 1",
                [path, *params],
            ).fetchall()
        ]
        years = [
            int(r[0])
            for r in db.execute(
                "SELECT DISTINCT fiscal_year FROM read_parquet(?) "
                "WHERE infra_sector = 'Flood Control & Drainage' AND fiscal_year IS NOT NULL ORDER BY 1 DESC",
                [path],
            ).fetchall()
        ]
        offices = [
            r[0]
            for r in db.execute(
                f"SELECT DISTINCT deo_name FROM read_parquet(?) WHERE {scoped_where} AND deo_name IS NOT NULL ORDER BY 1",
                [path, *scoped_params],
            ).fetchall()
        ]
        status_rows = db.execute(
            f"""
            SELECT
                COALESCE(status, 'Unknown') AS status,
                COUNT(*)::BIGINT AS contracts,
                COALESCE(SUM(budget_php), 0.0) AS budget_php,
                COUNT(*) FILTER (WHERE COALESCE(is_negative_progress_anomaly, FALSE))::BIGINT AS neg_prog
            FROM read_parquet(?)
            WHERE {scoped_where}
            GROUP BY 1
            """,
            [path, *scoped_params],
        ).fetchall()

    status_counts: dict[str, int] = {}
    status_budgets: dict[str, float] = {}
    total_all = 0
    total_budget_all = 0.0
    neg_prog_total = 0
    for st, cnt, bgt, np_cnt in status_rows:
        status_counts[str(st)] = int(cnt)
        status_budgets[str(st)] = round(float(bgt or 0.0), 2)
        total_all += int(cnt)
        total_budget_all += float(bgt or 0.0)
        neg_prog_total += int(np_cnt)

    active_total = sum(status_counts.get(s, 0) for s in ACTIVE_PIPELINE_STATUSES)
    active_budget = round(sum(status_budgets.get(s, 0.0) for s in ACTIVE_PIPELINE_STATUSES), 2)

    result = {
        "total_all_contracts": total_all,
        "total_all_budget_php": round(total_budget_all, 2),
        "active_pipeline_contracts": active_total,
        "active_pipeline_budget_php": active_budget,
        "status_counts": status_counts,
        "status_budgets_php": status_budgets,
        "negative_progress_count": neg_prog_total,
        "options": {
            "regions": regions,
            "years": years,
            "offices": offices,
            "statuses": ["", "all", "On-Going", "Terminated", "Not Yet Started", "For Procurement", "Completed"],
        },
    }
    _SUMMARY_CACHE[cache_key] = result
    if len(_SUMMARY_CACHE) > 64:
        _SUMMARY_CACHE.popitem(last=False)
    return result


def query_active_dpwh_flood_portfolio(
    dpwh_file: Path,
    *,
    year: int | None = None,
    status: str = "",
    region: str = "",
    office: str = "",
    q: str = "",
    negative_progress_only: bool = False,
    page: int = 1,
    page_size: int = 25,
) -> dict[str, Any]:
    """Query DPWH flood contracts across Completed, On-Going, Terminated, and Procurement statuses via DuckDB."""
    summary = _summary_for(dpwh_file, year, region)
    where_clauses = ["infra_sector = 'Flood Control & Drainage'"]
    params: list[Any] = []

    if year is not None:
        where_clauses.append("fiscal_year = ?")
        params.append(year)
    if region:
        where_clauses.append("region = ?")
        params.append(region)
    if office:
        where_clauses.append("deo_name = ?")
        params.append(office)
    if status == "":
        placeholders = ", ".join("?" for _ in ACTIVE_PIPELINE_STATUSES)
        where_clauses.append(f"status IN ({placeholders})")
        params.extend(ACTIVE_PIPELINE_STATUSES)
    elif status != "all":
        where_clauses.append("status = ?")
        params.append(status)
    if negative_progress_only:
        where_clauses.append("COALESCE(is_negative_progress_anomaly, FALSE)")
    needle = q.strip()
    if needle:
        where_clauses.append(
            "("
            "COALESCE(contract_id, '') ILIKE ? OR "
            "COALESCE(description, '') ILIKE ? OR "
            "COALESCE(deo_name, '') ILIKE ? OR "
            "COALESCE(province_norm, '') ILIKE ? OR "
            "COALESCE(contractor_name, '') ILIKE ?"
            ")"
        )
        like = f"%{needle}%"
        params.extend([like] * 5)

    where_sql = " AND ".join(where_clauses)
    path = str(dpwh_file)
    offset = (max(1, page) - 1) * page_size

    with duckdb.connect() as db:
        matched_total, matched_budget = db.execute(
            f"SELECT COUNT(*)::BIGINT, COALESCE(SUM(budget_php), 0.0) FROM read_parquet(?) WHERE {where_sql}",
            [path, *params],
        ).fetchone()
        matched_total = int(matched_total)
        page_count = max(1, (matched_total + page_size - 1) // page_size)
        safe_page = min(max(1, page), page_count)
        offset = (safe_page - 1) * page_size
        df = db.execute(
            f"""
            SELECT
                contract_id,
                fiscal_year,
                status,
                region,
                deo_name,
                province_norm,
                contractor_name,
                description,
                budget_php,
                amount_paid_php,
                progress_pct,
                is_negative_progress_anomaly,
                start_date,
                completion_date,
                duration_days
            FROM read_parquet(?)
            WHERE {where_sql}
            ORDER BY budget_php DESC NULLS LAST, fiscal_year DESC, contract_id ASC
            LIMIT ? OFFSET ?
            """,
            [path, *params, page_size, offset],
        ).fetchdf()

    rows = [
        {k: _py(v) for k, v in rec.items()}
        for rec in df.astype(object).where(df.notna(), None).to_dict("records")
    ]
    return {
        "scope": {
            "year": year,
            "status": status or "active_pipeline",
            "region": region,
            "office": office,
            "q": needle,
            "negative_progress_only": negative_progress_only,
        },
        "summary": {
            **{k: v for k, v in summary.items() if k != "options"},
            "matched_contracts": matched_total,
            "matched_budget_php": round(float(matched_budget or 0.0), 2),
        },
        "options": summary["options"],
        "page": safe_page,
        "page_size": page_size,
        "total": matched_total,
        "rows": rows,
        "payment_note": "Payment data unavailable (raw amount_paid_php is 0 across snapshot).",
    }
