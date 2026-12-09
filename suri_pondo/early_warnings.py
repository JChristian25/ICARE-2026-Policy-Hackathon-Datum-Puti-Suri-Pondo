"""Procurement records that can be reconciled before an award or payment decision."""

from datetime import date
from functools import lru_cache
import logging
import math
import os
from pathlib import Path
from typing import Annotated, Literal

import duckdb
from fastapi import APIRouter, HTTPException, Query


ROOT = Path(__file__).resolve().parents[1] / "data"
DPWH_PATH = Path("BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet")
DPWH_SOURCE = "BetterGov / DPWH infrastructure snapshot"
DPWH_URL = "https://transparency.dpwh.gov.ph/"
DPWH_SNAPSHOT = "2025-11-29"
QC_SOURCE = "Quezon City public procurement records"
QC_PROJECT = "HEALTH-26-MSLI-0037"
QC_CASE_ID = "qc-health-26-msli-0037-line-6"
QC_BIDDING = "https://quezoncity.gov.ph/wp-content/uploads/2025/11/INVITATION-TO-BID-GOODS-DEC.-02-2025-ABOVE-EPA.pdf#page=1"
QC_AWARD = "https://quezoncity.gov.ph/wp-content/uploads/2026/02/NOA-GS-E2601102.pdf"
QC_OTHER_LOT = "https://quezoncity.gov.ph/wp-content/uploads/2026/01/NOA-GS-E2601205.pdf"
QC_ORDER = "https://quezoncity.gov.ph/wp-content/uploads/2026/02/PO-GS-E2601102.pdf#page=2"
BILIRAN_INVITATION = "https://dpwh.gov.ph/dpwh/sites/default/files/webform/civil_works/advertisement/itb-es-25ia0118.pdf#page=1"

router = APIRouter(prefix="/api/early-warnings", tags=["early-warnings"])
logger = logging.getLogger(__name__)


def _record(label, reference, source_title, source_url, status, scope,
            *, amount_php=None, amount_label=None, record_date=None):
    return {
        "label": label,
        "reference": reference,
        "source_title": source_title,
        "source_url": source_url,
        "amount_php": amount_php,
        "amount_label": amount_label,
        "record_date": record_date,
        "status": status,
        "scope": scope,
    }


def _qc_case():
    reference = f"{QC_PROJECT} · Line 6"
    return {
        "case_id": QC_CASE_ID,
        "title": "Oral health supplies for Quezon City",
        "entity": "Quezon City Health Department",
        "sector": "Health",
        "fund": "General Fund",
        "fiscal_year": 2026,
        "stage": "award",
        "decision_date": "2026-01-07",
        "snapshot_date": None,
        "historical": True,
        "authority_scope": "local",
        "signal": "Bid and award records match on project number and Line 6.",
        "evidence_status": "documented",
        "review_office": "Quezon City BAC – Goods and Services",
        "question": "Which appropriation and acceptance records support the order for Line 6?",
        "requests": [
            f"Provide the appropriation and obligation references for {reference}.",
            "Provide the delivery and inspection records that identify the accepted quantities for Line 6.",
        ],
        "review_note": (
            "The invitation identifies the General Fund for Line 6. Confirm delivery and payment through "
            "the corresponding inspection and disbursement records."
        ),
        "records": [
            _record(
                "Invitation to bid", reference, "Quezon City Invitation to Bid · page 1",
                QC_BIDDING, "Bid published", "The General Fund and Approved Budget for the Contract (ABC) are listed for Line 6.",
                amount_php=15483558, amount_label="Approved Budget for the Contract",
            ),
            _record(
                "Notice of award", reference, "Quezon City Notice of Award · GS-E2601102",
                QC_AWARD, "Award documented", "The signed notice accepts the bid offer for Line 6.",
                amount_php=15467738, amount_label="Accepted bid offer", record_date="2026-01-07",
            ),
            _record(
                "Purchase order", "GS-E2601102", "Quezon City Purchase Order · GS-E2601102",
                QC_ORDER, "Order documented", "The order repeats the accepted price and itemizes the goods for Line 6.",
                amount_php=15467738, amount_label="Purchase order amount", record_date="2026-01-07",
            ),
            _record(
                "Separate lot", f"{QC_PROJECT} · Line 3", "Quezon City Notice of Award · GS-E2601205",
                QC_OTHER_LOT, "Different lot", "Line 3 has its own award. It is outside the Line 6 amount comparison.",
            ),
        ],
    }


DPWH_QUERY = """
    WITH scoped AS (
        SELECT trim(contract_id) AS contract_id,
               fiscal_year,
               trim(region) AS region,
               trim(deo_name) AS office,
               trim(description) AS title,
               trim(regexp_replace(lower(description), '[[:space:][:punct:]]+', ' ', 'g')) AS title_key,
               infra_sector AS sector,
               nullif(trim(source_of_funds), '') AS fund,
               status,
               budget_php
        FROM read_parquet(?)
        WHERE nullif(trim(contract_id), '') IS NOT NULL
        QUALIFY count(*) OVER (PARTITION BY upper(trim(contract_id))) = 1
    )
    SELECT fiscal_year, region, office,
           list(struct_pack(id := contract_id, title := title, sector := sector,
               fund := fund, status := status, amount_php := budget_php)
               ORDER BY (status <> 'For Procurement'), contract_id) AS records
    FROM scoped
    WHERE fiscal_year IS NOT NULL AND nullif(region, '') IS NOT NULL AND nullif(office, '') IS NOT NULL
      AND length(title_key) >= 20 AND status IN ('For Procurement', 'On-Going', 'Completed')
    GROUP BY fiscal_year, region, office, title_key
    HAVING count(*) FILTER (WHERE status = 'For Procurement') > 0
       AND count(*) FILTER (WHERE status IN ('On-Going', 'Completed')) > 0
"""


def _dpwh_record(row, fiscal_year, office):
    amount = row["amount_php"]
    amount = round(float(amount), 2) if amount is not None and math.isfinite(amount) and amount > 0 else None
    referenced_fund = f" This record lists {row['fund']} as its funding source." if row["fund"] else ""
    return _record(
        "Procurement listing" if row["status"] == "For Procurement" else "Existing project record",
        row["id"], DPWH_SOURCE, DPWH_URL, row["status"],
        f"FY{fiscal_year} · {office}. Status as recorded on {DPWH_SNAPSHOT}.{referenced_fund}",
        amount_php=amount, amount_label="Recorded contract budget" if amount is not None else None,
    )


def _dpwh_case(fiscal_year, region, office, rows):
    first = rows[0]
    ids = {row["id"] for row in rows}
    records = [_dpwh_record(row, fiscal_year, office) for row in rows]
    if {"25IA0080", "25IA0117"}.issubset(ids) and fiscal_year == 2025 and office == "Biliran DEO":
        records.append(_record(
            "Invitation to bid", "25IA0117", "DPWH Biliran Invitation to Bid · page 1",
            BILIRAN_INVITATION, "Bid published", "The invitation identifies both road segments for 25IA0117.",
            amount_php=77198022.59, amount_label="Approved Budget for the Contract",
        ))
    funds = {row["fund"] for row in rows}
    return {
        "case_id": f"dpwh-{first['id']}",
        "title": first["title"],
        "entity": "Department of Public Works and Highways",
        "sector": first["sector"] or "Infrastructure",
        "fund": next(iter(funds)) if len(funds) == 1 else None,
        "fiscal_year": int(fiscal_year),
        "stage": "pre_award",
        "decision_date": None,
        "snapshot_date": DPWH_SNAPSHOT,
        "historical": True,
        "authority_scope": "national",
        "signal": "Matching scope titles appear under different project IDs.",
        "evidence_status": "needs_records",
        "review_office": f"DPWH {office} · Bids and Awards Committee",
        "question": "Which project ID is active, and how do the procurement records distinguish or link these scopes?",
        "requests": [
            "Provide the dated bid notices, bid outcome, and any cancellation or rebid records for these project IDs.",
            "Provide approved scope of work, location or station limits, and funding references for each ID.",
        ],
        "review_note": (
            f"Titles match after normalizing case, spacing, and punctuation within FY{fiscal_year}, {region}, and {office}. "
            "A changed ID, a rebid, or a distinct package can explain the match. "
            "Check dated primary documents for current status and scope."
        ),
        "records": records,
    }


@lru_cache(maxsize=4)
def _load_dpwh(path, _mtime_ns, _size):
    with duckdb.connect() as db:
        groups = db.execute(DPWH_QUERY, [path]).fetchall()
    return tuple(_dpwh_case(*group) for group in groups)


def _all_cases():
    data_dir = Path(os.environ.get("TATAG_PONDO_DATA_DIR") or ROOT)
    dpwh_file = data_dir / DPWH_PATH
    try:
        stat = dpwh_file.stat()
        dpwh = _load_dpwh(str(dpwh_file), stat.st_mtime_ns, stat.st_size)
        dpwh_status = "available"
    except FileNotFoundError:
        dpwh, dpwh_status = (), "unavailable"
    except (OSError, duckdb.Error):
        logger.warning("DPWH evidence could not be loaded", exc_info=True)
        dpwh, dpwh_status = (), "unavailable"
    return [*dpwh, _qc_case()], [
        {
            "source": DPWH_SOURCE,
            "status": dpwh_status,
            "case_count": len(dpwh),
            "snapshot_date": DPWH_SNAPSHOT if dpwh_status == "available" else None,
        },
        {"source": QC_SOURCE, "status": "available", "case_count": 1, "snapshot_date": None},
    ]


def _searchable(case):
    return " ".join([
        case["case_id"], case["title"], case["entity"], case["sector"], case["review_office"],
        str(case["fiscal_year"]),
        *(record["reference"] for record in case["records"] if record["status"] != "Different lot"),
    ]).casefold()


def _sort_key(case):
    decision = case["decision_date"]
    upcoming = decision if decision and not case["historical"] and decision >= date.today().isoformat() else None
    return (upcoming is None, upcoming or "", case["case_id"])


@router.get("")
def list_cases(
    q: Annotated[str, Query(max_length=240)] = "",
    stage: Literal["", "all", "pre_award", "award"] = "",
    entity: Annotated[str, Query(max_length=240)] = "",
    fund: Annotated[str, Query(max_length=240)] = "",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
):
    cases, coverage = _all_cases()
    entities = sorted({case["entity"] for case in cases})
    funds = sorted({case["fund"] for case in cases if case["fund"] is not None})
    needle = q.strip().casefold()
    matches = [
        case for case in cases
        if (stage in {"", "all"} or case["stage"] == stage)
        and (entity in {"", "all"} or case["entity"] == entity)
        and (fund in {"", "all"} or (case["fund"] or "unknown") == fund)
        and (not needle or needle in _searchable(case))
    ]
    matches.sort(key=_sort_key)
    safe_page = min(page, max(1, (len(matches) + page_size - 1) // page_size))
    offset = (safe_page - 1) * page_size
    return {
        "items": matches[offset:offset + page_size],
        "total": len(matches),
        "page": safe_page,
        "page_size": page_size,
        "entities": entities,
        "funds": funds,
        "coverage": coverage,
    }


@router.get("/{case_id}")
def get_case(case_id: str):
    cases, _coverage = _all_cases()
    case = next((item for item in cases if item["case_id"] == case_id), None)
    if case is None:
        raise HTTPException(status_code=404, detail="Review case is unavailable or no longer in the source snapshot.")
    return case
