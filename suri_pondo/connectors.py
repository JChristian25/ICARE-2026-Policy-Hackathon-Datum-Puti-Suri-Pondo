"""Scalable inter-agency data connectors for PhilGEPS (DuckDB), AIP registries, and PSGC hazard tables."""
from collections import defaultdict
from decimal import Decimal, InvalidOperation
import json
import os
from pathlib import Path
import re
from typing import Any

import duckdb
import pandas as pd
from pydantic import BaseModel, Field

DIRECT = re.compile(
    r"\b(?:[clmp]?drrm[cfo]?|disaster|calamit(?:y|ies)|qrf|quick[ -]+response[ -]+fund|"
    r"rescue|evacuation|flood[ -]+(?:control|prevention|mitigation|management)|early[ -]+warning)\b",
    re.I,
)
RELATED = re.compile(
    r"\b(?:drainage|sea[ -]?walls?|slope[ -]+protection|rip[ -]?rap|emergency[ -]+equipment|"
    r"relief[ -]+goods|medical[ -]+response)\b",
    re.I,
)
ORGANIZATION = re.compile(r"\b(?:inc(?:orporated)?|corp(?:oration)?|cooperative|ltd|llc|foundation)\b", re.I)
FUNDING_STATUS = "Unverified in PhilGEPS notice (confirm against LDRRMF subledger)"


def classify_notice_title(title: str) -> tuple[str, str]:
    for kind, pattern in (("verified_direct", DIRECT), ("related_context", RELATED)):
        match = pattern.search(title or "")
        if match:
            return kind, f"Award title contains “{match[0]}”."
    return "ambiguous_or_general", "No direct or contextual disaster-related title keyword."


def philgeps_duckdb_extract(
    bulk_csv_gz_path: str | Path,
    target_agencies: dict[str, dict[str, Any]] | list[str] | set[str],
    *,
    fiscal_year: int = 2024,
    max_per_agency: int = 200,
    source_url_override: str | None = None,
    retrieved_date: str = "2026-10-28",
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Extract and classify PhilGEPS awards over bulk gzipped CSVs using DuckDB SQL."""
    path = Path(bulk_csv_gz_path)
    if not path.is_file():
        raise FileNotFoundError(f"PhilGEPS bulk archive not found: {path}")

    if isinstance(target_agencies, dict):
        slugs = sorted(target_agencies)
    else:
        slugs = sorted(set(target_agencies))
    if not slugs:
        return [], {"fiscal_year": fiscal_year, "agencies": []}

    with duckdb.connect() as db:
        db.register("target_slugs", pd.DataFrame({"agency": slugs}))
        schema_cols = {
            row[0]
            for row in db.execute(
                "DESCRIBE SELECT * FROM read_csv(?, header=true, all_varchar=true, comment='#')",
                [str(path)],
            ).fetchall()
        }
        has_fy = "fiscal_year" in schema_cols
        fy_expr = (
            "COALESCE(NULLIF(trim(r.fiscal_year), ''), substr(trim(r.award_date), 1, 4))"
            if has_fy
            else "substr(trim(r.award_date), 1, 4)"
        )
        amt_expr = "r.award_amount_php" if "award_amount_php" in schema_cols else (
            "r.amount_php" if "amount_php" in schema_cols else "NULL"
        )
        proc_expr = "r.procuring_entity" if "procuring_entity" in schema_cols else (
            "r.procuring_office" if "procuring_office" in schema_cols else "''"
        )
        award_id_expr = "r.award_id" if "award_id" in schema_cols else "NULL"
        df = db.execute(
            f"""
            SELECT
                r.agency AS agency_slug,
                r.reference_id,
                {"r.contract_no" if "contract_no" in schema_cols else "NULL"} AS contract_no,
                r.title,
                {proc_expr} AS procuring_entity,
                r.award_date,
                {fy_expr} AS fy_str,
                {amt_expr} AS raw_amount,
                {"r.category" if "category" in schema_cols else "NULL"} AS category,
                {"r.business_category" if "business_category" in schema_cols else "NULL"} AS business_category,
                {"r.infra_type" if "infra_type" in schema_cols else "NULL"} AS infra_type,
                {"r.awardee_name" if "awardee_name" in schema_cols else "''"} AS raw_awardee,
                {"r.source_url" if "source_url" in schema_cols else "NULL"} AS source_url,
                {award_id_expr} AS award_id
            FROM read_csv(?, header=true, all_varchar=true, comment='#') AS r
            JOIN target_slugs AS t ON r.agency = t.agency
            WHERE {fy_expr} = ?
            """,
            [str(path), str(fiscal_year)],
        ).fetchdf()

    rows_by_slug: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for raw in df.to_dict("records"):
        title = str(raw.get("title") or "")
        kind, reason = classify_notice_title(title)
        parsed_date = pd.to_datetime(raw.get("award_date"), errors="coerce")
        raw_amount = str(raw.get("raw_amount") or "").strip()
        amount: Decimal | None = None
        if raw_amount:
            try:
                cand = Decimal(raw_amount)
                if cand.is_finite():
                    amount = cand
            except InvalidOperation:
                amount = None
        awardee = str(raw.get("raw_awardee") or "").strip()
        src_url = raw.get("source_url") or None
        if not src_url and raw.get("award_id"):
            src_url = f"https://lovethephilippines.com/agency-awards/{raw['award_id']}"

        rows_by_slug[raw["agency_slug"]].append({
            "agency_slug": raw["agency_slug"],
            "reference_id": raw.get("reference_id") or None,
            "contract_no": raw.get("contract_no") or None,
            "title": title,
            "procuring_entity": str(raw.get("procuring_entity") or ""),
            "award_date": parsed_date.date().isoformat() if pd.notna(parsed_date) else None,
            "fiscal_year": fiscal_year,
            "award_amount_php": amount,
            "category": raw.get("category") or None,
            "business_category": raw.get("business_category") or None,
            "infra_type": raw.get("infra_type") or None,
            "awardee_name": awardee if ORGANIZATION.search(awardee) else None,
            "source_url": src_url,
            "match_strength": kind,
            "relevance_reason": reason,
            "funding_source_status": FUNDING_STATUS,
        })

    def _sum_php(items: list[dict[str, Any]]) -> float | None:
        vals = [item["award_amount_php"] for item in items if item["award_amount_php"] is not None]
        return float(sum(vals, Decimal(0))) if vals else None

    retained: list[dict[str, Any]] = []
    summaries: list[dict[str, Any]] = []
    for slug in slugs:
        meta = target_agencies.get(slug, {}) if isinstance(target_agencies, dict) else {}
        items = rows_by_slug[slug]
        groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for item in items:
            groups[item["business_category"] or item["category"] or "Unspecified"].append(item)
        direct = [item for item in items if item["match_strength"] == "verified_direct"]
        related = [item for item in items if item["match_strength"] == "related_context"]
        candidates = sorted(
            direct + related,
            key=lambda item: (
                item["match_strength"] == "verified_direct",
                item["award_date"] or "",
                item["reference_id"] or "",
                item["title"],
            ),
            reverse=True,
        )[:max_per_agency]
        for cand in candidates:
            row_copy = dict(cand)
            if row_copy["award_amount_php"] is not None:
                row_copy["award_amount_php"] = float(row_copy["award_amount_php"])
            retained.append(row_copy)
        summaries.append({
            **meta,
            "agency_slug": slug,
            "retrieved_date": retrieved_date,
            "source_url": source_url_override or str(path),
            "total_entity_awards": len(items),
            "direct_count": len(direct),
            "direct_total_php": _sum_php(direct),
            "related_count": len(related),
            "related_total_php": _sum_php(related),
            "ambiguous_or_general_count": len(items) - len(direct) - len(related),
            "retained_count": len(candidates),
            "categories": [
                {"category": cat, "count": len(grp), "total_php": _sum_php(grp)}
                for cat, grp in sorted(groups.items())
            ],
        })

    return retained, {"fiscal_year": fiscal_year, "agencies": summaries}


class AipActivity(BaseModel):
    reference: str
    name: str
    office: str = ""
    starts: str = ""
    ends: str = ""
    plannedPhp: float = Field(ge=0)
    funding: str = ""


class AipProgram(BaseModel):
    region: str
    province: str
    lgu: str
    type: str
    year: int
    psgc: str | None = None
    document: str
    source: str
    activities: list[AipActivity] = Field(default_factory=list)


def load_aip_registry(path: str | Path | None = None) -> list[dict[str, Any]]:
    """Load and validate an optional external Annual Investment Program JSON/Parquet registry."""
    raw_path = str(path) if path is not None else os.environ.get("TATAG_PONDO_AIP_PATH", "").strip()
    if not raw_path:
        return []
    target = Path(raw_path)
    if not target.is_file():
        return []
    if target.suffix.lower() == ".parquet":
        rows = pd.read_parquet(target).to_dict("records")
    else:
        payload = json.loads(target.read_text(encoding="utf-8"))
        rows = payload if isinstance(payload, list) else payload.get("programs", [])
    return [AipProgram.model_validate(item).model_dump() for item in rows]


class HazardEntry(BaseModel):
    psgc: str = Field(pattern=r"^\d{10}$")
    indicator_label: str = Field(min_length=1)
    value: float
    unit: str = Field(min_length=1)
    source_label: str = Field(min_length=1)
    source_url: str = Field(min_length=1)
    note: str = ""
    lgu_name: str | None = None
    province: str | None = None
    lgu_kind: str | None = None
    lgu_area_km2: float | None = None
    flood_100yr_covered: bool | None = None
    flood_100yr_high_pct: float | None = None
    flood_100yr_med_pct: float | None = None
    flood_100yr_low_pct: float | None = None
    flood_100yr_high_med_pct: float | None = None
    flood_100yr_any_pct: float | None = None
    flood_100yr_high_km2: float | None = None
    flood_100yr_med_km2: float | None = None
    flood_100yr_low_km2: float | None = None
    storm_surge_ssa4_covered: bool | None = None
    storm_surge_ssa4_high_pct: float | None = None
    storm_surge_ssa4_med_pct: float | None = None
    storm_surge_ssa4_low_pct: float | None = None
    storm_surge_ssa4_any_pct: float | None = None
    exposure_tier: str | None = None


def _clean_record(raw: dict[str, Any]) -> dict[str, Any]:
    return {k: (None if pd.isna(v) else v) for k, v in raw.items()}


def load_hazard_table(path: str | Path | None = None) -> dict[str, dict[str, Any]]:
    """Load and validate an optional PSGC-keyed hazard exposure CSV/Parquet table."""
    raw_path = str(path) if path is not None else os.environ.get("TATAG_PONDO_HAZARD_PATH", "").strip()
    if not raw_path:
        return {}
    target = Path(raw_path)
    if not target.is_file():
        return {}
    if target.suffix.lower() == ".parquet":
        df = pd.read_parquet(target)
    else:
        df = pd.read_csv(target, dtype={"psgc": str})
    out: dict[str, dict[str, Any]] = {}
    for raw in df.to_dict("records"):
        clean = _clean_record(raw)
        if clean.get("psgc") is not None:
            clean["psgc"] = str(clean["psgc"]).strip().zfill(10)
        if clean.get("note") is None:
            clean["note"] = ""
        validated = HazardEntry.model_validate(clean).model_dump()
        out[validated["psgc"]] = validated
    return out


class ContractHazardEntry(BaseModel):
    contract_id: str = Field(min_length=1)
    longitude: float | None = None
    latitude: float | None = None
    has_valid_coords: int | None = None
    flood_100yr_covered: bool
    flood_100yr_exact_level: int | None = None
    flood_100yr_buf250_level: int | None = None
    flood_100yr_buf500_level: int | None = None
    nearest_flood_m: float | None = None
    nearest_high_flood_m: float | None = None
    storm_surge_ssa4_exact_level: int | None = None
    storm_surge_ssa4_buf250_level: int | None = None
    siting_class: str = Field(min_length=1)


def load_contract_hazard_table(path: str | Path | None = None) -> dict[str, dict[str, Any]]:
    """Load and validate an optional DPWH flood-control NOAH spatial siting Parquet/CSV table."""
    if path is None:
        return {}
    target = Path(path)
    if not target.is_file():
        return {}
    df = pd.read_parquet(target) if target.suffix.lower() == ".parquet" else pd.read_csv(target, dtype={"contract_id": str})
    out: dict[str, dict[str, Any]] = {}
    for raw in df.to_dict("records"):
        clean = _clean_record(raw)
        validated = ContractHazardEntry.model_validate(clean).model_dump()
        out[validated["contract_id"]] = validated
    return out
