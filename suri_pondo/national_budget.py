"""Curated national budget evidence and read-only Open Budget discovery."""

from dataclasses import dataclass
from functools import lru_cache
from hashlib import sha256
import json
import os
from pathlib import Path
from typing import Annotated, Literal

import duckdb
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field


ROOT = Path(__file__).resolve().parents[1] / "data"
REGISTER = Path("national_budget/cases.json")
PACKAGED_REGISTER = Path(__file__).with_name("national_budget_cases.json")
OPEN_BUDGET = Path("BetterGov/Open_Budget_Data")
GAA = OPEN_BUDGET / "open_budget_gaa_2020_2026.parquet"
COMPARISON = OPEN_BUDGET / "open_budget_nep_vs_gaa_fpap_2020_2026.parquet"
STRESS_ID = "__stress_worst_case__"
DERIVED = "derived_lead"
UNAVAILABLE = "Both Open Budget Parquet files are required. Curated cases are available separately."
DISCOVERY_CAVEAT = (
    "Open Budget rows are screening leads. The comparison extract can contain NEP parent subtotals "
    "and reused PAP codes. GAA leaf totals are calculated within the fiscal year, department, "
    "agency and PAP. Appropriations do not establish allotment, obligation, cash authority or payment."
)
RAIL_CAVEAT = (
    "Coverage is the share of four enacted FY2026 DOTr lines represented by selected hearing questions. "
    "Materiality ranks enacted pesos. The reserve guarantees one counterpart question using the largest "
    "enacted counterpart line. Equal enacted amounts are ordered by component ID. "
    "Unprogrammed authority and allotments are outside the denominator."
)
DETAIL_FIELDS = (
    "summary_finding", "caveat", "line_keys", "stages", "legal_events", "identity_warnings",
    "structured_questions", "structured_requests", "missing_evidence",
)
SCOPE = "fiscal_year, department_code, agency_code, prexc_fpap_id"
EXACT_SCOPE = "fiscal_year = ? AND department_code = ? AND agency_code = ? AND prexc_fpap_id = ?"
COMPARISON_SCOPE = (
    "fiscal_year = ? AND department_code IS NOT DISTINCT FROM ? "
    "AND agency_code IS NOT DISTINCT FROM ? AND prexc_fpap_id = ?"
)
COMPARISON_AMOUNTS = """
    nep_amount_thousand_php * 1000 AS nep_php, gaa_amount_thousand_php * 1000 AS gaa_programmed_php,
    congressional_delta_thousand_php * 1000 AS delta_php, congressional_delta_pct AS delta_pct,
    nep_records, gaa_line_items
"""
COMPARISON_FIELDS = (
    "nep_php", "gaa_programmed_php", "delta_php", "delta_pct", "nep_records", "gaa_line_items",
)
UNRECONCILED_FIELDS = ("nep_php", "gaa_programmed_php", "delta_php", "delta_pct")
RAIL_DENOMINATOR = 49_182_088_000
RailPolicy = Literal["materiality", "gop_reserve"]
GRAND_TOTAL_FPAP = "000000000000000"
DEPARTMENT_SPLIT_LABELS = {
    ("01", "New General Appropriations"): "New General Appropriations (Special Purpose Funds)",
}

router = APIRouter(prefix="/api/national-budget", tags=["National budget"])


def data_root() -> Path:
    return Path(os.environ.get("TATAG_PONDO_DATA_DIR") or ROOT)


def scoped_key(fiscal_year: int, department_code: str, agency_code: str, program_code: str) -> str:
    return f"{fiscal_year}:{department_code}:{agency_code}:{program_code}"


@dataclass(frozen=True)
class Register:
    version: str
    digest: str
    cases: dict
    curated_keys: dict
    rail_components: tuple


def normalized_stages(stages):
    """Collapse repeated records of the same stage within one case."""
    stages_by_id = {}
    for stage in stages:
        stage_id = stage["stage_id"]
        prior = stages_by_id.setdefault(stage_id, stage)
        if prior != stage:
            raise ValueError(f"Conflicting national budget stage: {stage_id}")
    return sorted(stages_by_id.values(), key=lambda stage: (stage["stage_order"], stage["stage_id"]))


def load_register(path: Path) -> Register:
    raw = path.read_bytes()
    snapshot = json.loads(raw)
    cases = {}
    keys = {}
    for case in snapshot["cases"]:
        case_id = case["case_id"]
        if case_id in cases:
            raise ValueError(f"Duplicate national budget case: {case_id}")
        case["stages"] = normalized_stages(case["stages"])
        cases[case_id] = case
        if case_id != STRESS_ID:
            key = scoped_key(case["fiscal_year"], case["department_code"], case["agency_code"], case["program_code"])
            if case["scoped_key"] != key or key in keys:
                raise ValueError(f"Invalid national budget case scope: {case_id}")
            keys[key] = case_id
    return Register(snapshot["snapshot_version"], sha256(raw).hexdigest(), cases, keys,
                    tuple(snapshot["rail_components"]))


@lru_cache(maxsize=4)
def shared_register(root: Path) -> Register:
    for path in (root / REGISTER, ROOT / REGISTER):
        if path.is_file():
            return load_register(path)
    return load_register(PACKAGED_REGISTER)


def get_register(request: Request) -> Register:
    root = data_root()
    state = request.app.state
    if getattr(state, "national_budget_root", None) == root:
        return state.national_budget
    return shared_register(root)


def discovery_paths() -> tuple[Path, Path]:
    root = data_root()
    return root / COMPARISON, root / GAA


def discovery_available() -> bool:
    return all(path.is_file() for path in discovery_paths())


@router.get("/cases")
def cases(request: Request, fiscal_year: int | None = None, department_code: str = "",
          shift_category: str = "", q: str = ""):
    register = get_register(request)
    needle = q.strip().casefold()
    results = []
    for case in register.cases.values():
        if (case["case_id"] == STRESS_ID or (fiscal_year is not None and case["fiscal_year"] != fiscal_year)
                or (department_code and case["department_code"] != department_code)
                or (shift_category and case["shift_category"] != shift_category)):
            continue
        searchable = [case[field] for field in ("case_id", "project_title", "department_name", "agency_name",
                                               "program_code", "headline_signal", "scoped_key")]
        if not needle or needle in " ".join([*searchable, *case["tags"]]).casefold():
            results.append({key: value for key, value in case.items() if key not in DETAIL_FIELDS})
    return {"snapshot_version": register.version, "snapshot_sha256": register.digest,
            "discovery_available": discovery_available(), "count": len(results), "cases": results,
            "stress_fixture_available": STRESS_ID in register.cases}


@router.get("/cases/{case_id}")
def case_detail(case_id: str, request: Request):
    case = get_register(request).cases.get(case_id)
    if case is None:
        raise HTTPException(404, "National budget case not found.")
    return case


def _file_sig(path: Path) -> tuple[str, int, int]:
    stat = path.stat()
    return (str(path.resolve()), stat.st_mtime_ns, stat.st_size)


def _parse_department_filter(raw: str) -> tuple[str, str]:
    if "::" in raw:
        code, name = raw.split("::", 1)
        return code.strip(), name.strip()
    return raw.strip(), ""


@lru_cache(maxsize=8)
def _cached_years(comp_sig: tuple[str, int, int]) -> list[int]:
    with duckdb.connect(config={"threads": 2}) as db:
        rows = db.execute(
            "SELECT DISTINCT fiscal_year FROM read_parquet(?) "
            "WHERE fiscal_year IS NOT NULL ORDER BY 1",
            [comp_sig[0]],
        ).fetchall()
    return [row[0] for row in rows]


@lru_cache(maxsize=32)
def _cached_departments(gaa_sig: tuple[str, int, int], year: int) -> list[dict[str, str]]:
    with duckdb.connect(config={"threads": 2}) as db:
        rows = db.execute(
            "SELECT department_code, department_name FROM read_parquet(?) "
            "WHERE fiscal_year = ? AND department_code IS NOT NULL AND department_name IS NOT NULL "
            "GROUP BY 1, 2 ORDER BY 1, 2",
            [gaa_sig[0], year],
        ).fetchall()
    by_code: dict[str, list[str]] = {}
    for code, name in rows:
        by_code.setdefault(code, []).append(name)
    departments: list[dict[str, str]] = []
    for code, names in by_code.items():
        if len(names) == 1:
            departments.append({"code": code, "name": names[0]})
        else:
            for name in names:
                label = DEPARTMENT_SPLIT_LABELS.get((code, name), name)
                departments.append({"code": f"{code}::{name}", "name": label})
    return departments


@lru_cache(maxsize=8)
def _cached_gaa_year_summary(gaa_sig: tuple[str, int, int], year: int):
    with duckdb.connect(config={"threads": 2}) as db:
        return db.sql(
            f"""
            SELECT {SCOPE},
                   min(department_name) AS department_name,
                   min(agency_name) AS agency_name,
                   min(description) AS description,
                   sum(amount_php) FILTER (WHERE is_line_item = 1) AS gaa_leaf_php,
                   count(*) FILTER (WHERE is_line_item = 1) AS leaf_count,
                   count(*) FILTER (WHERE is_line_item = 0) AS header_count
            FROM read_parquet(?)
            WHERE fiscal_year = ?
              AND department_code IS NOT NULL AND agency_code IS NOT NULL AND prexc_fpap_id IS NOT NULL
            GROUP BY {SCOPE}
            """,
            params=[gaa_sig[0], year],
        ).to_arrow_table()


DISCOVERY_SQL = f"""
WITH comparison AS (
    SELECT {SCOPE}, department_name, agency_name, description, {COMPARISON_AMOUNTS}
    FROM read_parquet(?)
    WHERE fiscal_year = ? AND (? = '' OR department_code = ?)
      AND prexc_fpap_id IS DISTINCT FROM '{GRAND_TOTAL_FPAP}'
), gaa AS (
    SELECT {SCOPE}, department_name, agency_name, description, gaa_leaf_php, leaf_count, header_count
    FROM gaa_year
    WHERE (? = '' OR department_code = ?)
), scoped AS (
    SELECT fiscal_year, coalesce(department_code, '') AS department_code,
           coalesce(g.department_name, c.department_name, '') AS department_name,
           coalesce(agency_code, '') AS agency_code, coalesce(g.agency_name, c.agency_name, '') AS agency_name,
           coalesce(prexc_fpap_id, '') AS program_code, coalesce(g.description, c.description, '') AS description,
           nep_php, gaa_programmed_php, gaa_leaf_php, delta_php, delta_pct, nep_records, gaa_line_items,
           nep_records IS NOT NULL AND (
               gaa_line_items IS DISTINCT FROM coalesce(leaf_count, 0)
               OR gaa_programmed_php IS DISTINCT FROM coalesce(gaa_leaf_php, 0)
           ) AS comparison_conflict
    FROM comparison AS c FULL OUTER JOIN gaa AS g USING ({SCOPE})
    WHERE NOT (coalesce(leaf_count, 0) = 0 AND coalesce(header_count, 0) > 0)
)
SELECT * REPLACE (
    CASE WHEN NOT comparison_conflict THEN nep_php END AS nep_php,
    CASE WHEN NOT comparison_conflict THEN gaa_programmed_php END AS gaa_programmed_php,
    CASE WHEN NOT comparison_conflict THEN delta_php END AS delta_php,
    CASE WHEN NOT comparison_conflict THEN delta_pct END AS delta_pct
)
FROM scoped
"""

SORT_COLUMNS = {
    "delta_asc": "delta_php ASC NULLS LAST",
    "delta_desc": "delta_php DESC NULLS LAST",
    "nep_desc": "nep_php DESC NULLS LAST",
    "gaa_desc": "gaa_programmed_php DESC NULLS LAST",
}


class DiscoverQuery(BaseModel):
    fiscal_year: int = 2024
    q: str = ""
    department_code: str = ""
    only_cuts: bool = False
    min_nep_php: int = Field(default=0, ge=0)
    sort: Literal["delta_asc", "delta_desc", "nep_desc", "gaa_desc"] = "delta_asc"
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=25, ge=1, le=100)


def query_records(db, sql, args):
    query = db.execute(sql, args)
    columns = [column[0] for column in query.description]
    return [dict(zip(columns, row)) for row in query.fetchall()]


def rollup_warning(row: dict, conflict: bool) -> str | None:
    if not row["department_code"] or not row["agency_code"]:
        return "The comparison extract lacks a department or agency code, so no GAA leaves can be matched."
    if row["nep_records"] is None:
        return "No comparison row is present for this fiscal year, department, agency and PAP."
    if conflict:
        return ("The comparison GAA amount or line count differs from scoped GAA leaves. "
                "The comparison NEP, GAA amount and delta are withheld pending verification against primary schedules.")
    if row["fiscal_year"] not in (2021, 2022) and row["nep_records"] != row["gaa_line_items"]:
        return "Open Budget Data Dictionary §7: unmatched NEP and GAA record counts can indicate NEP subtotal rollups."
    return None


def discover_response(query):
    return {"available": False, "unavailable_reason": UNAVAILABLE, "fiscal_year": query.fiscal_year,
            "available_years": [], "departments": [], "total": 0, "page": query.page, "page_size": query.page_size,
            "caveat": DISCOVERY_CAVEAT, "rows": []}


@router.get("/discover")
def discover(request: Request, query: Annotated[DiscoverQuery, Query()]):
    response = discover_response(query)
    comparison, gaa = discovery_paths()
    if not (comparison.is_file() and gaa.is_file()):
        return response

    comp_sig = _file_sig(comparison)
    gaa_sig = _file_sig(gaa)
    year = query.fiscal_year
    dept_code, dept_name = _parse_department_filter(query.department_code)
    years = _cached_years(comp_sig)
    departments = _cached_departments(gaa_sig, year)
    gaa_year = _cached_gaa_year_summary(gaa_sig, year)

    scope = [str(comparison), year, dept_code, dept_code, dept_code, dept_code]
    needle = query.q.strip().lower()
    where = """
        WHERE (? = '' OR department_name = ?)
          AND contains(lower(concat_ws(' ', program_code, description, department_code,
                                         department_name, agency_code, agency_name)), ?)
          AND (NOT ? OR delta_php < 0)
          AND (? = 0 OR nep_php >= ?)
    """
    filters = [dept_name, dept_name, needle, query.only_cuts, query.min_nep_php, query.min_nep_php]
    with duckdb.connect(config={"threads": 2}) as db:
        db.register("gaa_year", gaa_year)
        db.execute(f"CREATE TEMP TABLE matched AS SELECT * FROM ({DISCOVERY_SQL}) {where}", [*scope, *filters])
        total, = db.execute("SELECT count(*) FROM matched").fetchone()
        page = min(query.page, max(1, (total + query.page_size - 1) // query.page_size))
        sort = SORT_COLUMNS[query.sort]
        rows = query_records(db, f"SELECT * FROM matched ORDER BY {sort}, department_code, agency_code, program_code "
                             "LIMIT ? OFFSET ?", [query.page_size, (page - 1) * query.page_size])
    curated = get_register(request).curated_keys
    for row in rows:
        key = scoped_key(year, row["department_code"], row["agency_code"], row["program_code"])
        warning = rollup_warning(row, row.pop("comparison_conflict"))
        row.update(scoped_key=key, verification_tier=DERIVED, curated_case_id=curated.get(key), rollup_warning=warning)
    return response | {"available": True, "unavailable_reason": None, "available_years": years,
                       "departments": departments, "total": total, "page": page, "rows": rows}


@router.get("/discover/detail")
def discover_detail(
    request: Request, fiscal_year: int, department_code: str, agency_code: str, program_code: str,
):
    comparison, gaa = discovery_paths()
    if not (comparison.is_file() and gaa.is_file()):
        raise HTTPException(503, UNAVAILABLE)

    key = scoped_key(fiscal_year, department_code, agency_code, program_code)
    scope = [fiscal_year, department_code or None, agency_code or None, program_code]
    with duckdb.connect(config={"threads": 2}) as db:
        comparisons = query_records(
            db, f"SELECT department_name, agency_name, description, {COMPARISON_AMOUNTS} "
                f"FROM read_parquet(?) WHERE {COMPARISON_SCOPE}",
            [str(comparison), *scope],
        )
        gaa_rows = query_records(
            db, "SELECT gaa_row_id, department_name, agency_name, description, is_line_item, fund_code, "
                "fund_subcat_name AS fund_sub_category, coalesce(operunit_name, operunit_code) AS operating_unit, "
                "region, expense_class_name AS expense_class, object_name AS object_description, amount_php "
                f"FROM read_parquet(?) WHERE {EXACT_SCOPE} ORDER BY gaa_row_id", [str(gaa), *scope],
        )
    if not comparisons and not gaa_rows:
        raise HTTPException(404, "No Open Budget record matches that fiscal year, department, agency and PAP.")

    metadata = (gaa_rows or comparisons)[0]
    leaf_rows = []
    structural_zero_count = 0
    for row in gaa_rows:
        if row["is_line_item"] == 1:
            leaf_rows.append({k: v for k, v in row.items()
                              if k not in {"department_name", "agency_name", "description", "is_line_item"}})
        elif row["is_line_item"] == 0 and row["amount_php"] == 0:
            structural_zero_count += 1
    compared = {field: comparisons[0][field] for field in COMPARISON_FIELDS} if comparisons else None
    leaf_total = sum(row["amount_php"] for row in leaf_rows)
    conflict = compared is not None and compared["nep_records"] is not None and (
        compared["gaa_line_items"] != len(leaf_rows) or compared["gaa_programmed_php"] != leaf_total
    )
    warning = rollup_warning(
        {"fiscal_year": fiscal_year, "department_code": department_code, "agency_code": agency_code,
         "nep_records": None, **(compared or {})}, conflict,
    )
    if conflict:
        compared.update(dict.fromkeys(UNRECONCILED_FIELDS))
    caveat = f"{DISCOVERY_CAVEAT} {warning}" if warning else DISCOVERY_CAVEAT
    return {"scoped_key": key, "fiscal_year": fiscal_year, "department_code": department_code,
            "department_name": metadata["department_name"] or "", "agency_code": agency_code,
            "agency_name": metadata["agency_name"] or "", "program_code": program_code,
            "description": metadata["description"] or "", "comparison": compared, "gaa_leaf_rows": leaf_rows,
            "structural_zero_count": structural_zero_count, "total_leaf_php": leaf_total,
            "curated_case_id": get_register(request).curated_keys.get(key), "verification_tier": DERIVED, "caveat": caveat}


def select_rail(components, slots: int, policy: RailPolicy):
    ranked = sorted(components, key=lambda item: (-item["gaa_php"], item["component_id"]))
    selected = ranked[:slots]
    if policy == "gop_reserve" and not any(item["funding_class"] == "gop_counterpart" for item in selected):
        counterpart = next(item for item in ranked if item["funding_class"] == "gop_counterpart")
        selected[-1] = counterpart
    selected_php = sum(item["gaa_php"] for item in selected)
    return {"selected_ids": [item["component_id"] for item in selected], "selected_php": selected_php,
            "coverage_pct": 100 * selected_php / RAIL_DENOMINATOR}


def agenda_change(component_id, selected, baseline):
    return {
        (True, True): "Retained", (True, False): "Added",
        (False, True): "Deferred", (False, False): "Excluded",
    }[component_id in selected, component_id in baseline]


RAIL_STAGES = {"nep": "nep_php", "house": "house_php", "senate": "senate_php", "gaa": "gaa_php"}
RAIL_CONTEXT = {"sfap-pool", "gop-veto", "saro-rail-announcement", "saro-jica", "saro-adb", "march-agency-report"}


def rail_component_stages(component, case):
    return [
        stage | {
            "funding_class": component["funding_class"],
            "scope_note": component["label"],
            "amount": stage["amount"] | {"centavos": component[RAIL_STAGES[stage["stage_id"]]] * 100},
            "what_it_proves": f"{stage['stage_label']} figure for {component['label']}.",
        }
        for stage in case["stages"] if stage["stage_id"] in RAIL_STAGES
    ]


@router.get("/rail-simulator")
def rail_simulator(request: Request, slots: Annotated[int, Query(ge=1, le=4)] = 2,
                   policy: RailPolicy = "materiality"):
    register = get_register(request)
    sensitivity = [
        {"slots": count, "materiality": select_rail(register.rail_components, count, "materiality"),
         "gop_reserve": select_rail(register.rail_components, count, "gop_reserve")}
        for count in range(1, 5)
    ]
    active = sensitivity[slots - 1]
    selected = active[policy]
    baseline_ids = active["materiality"]["selected_ids"]
    components = []
    for component in register.rail_components:
        case = register.cases[component["curated_case_id"]]
        components.append(component | {"stages": rail_component_stages(component, case),
                                       "agenda_change": agenda_change(component["component_id"],
                                                                      selected["selected_ids"], baseline_ids)})
    nscr = register.cases["fy2026-nscr-system"]
    mmsp = register.cases["fy2026-mmsp-phase1"]
    missing = {item["id"]: item for case in (nscr, mmsp) for item in case["missing_evidence"]}
    return {"fiscal_year": 2026, "slots": slots, "policy": policy, "denominator_php": RAIL_DENOMINATOR,
            **selected, "components": components, "sensitivity": sensitivity,
            "unprogrammed_context": [stage for stage in nscr["stages"] if stage["stage_id"] in RAIL_CONTEXT],
            "missing_evidence": list(missing.values()), "caveat": RAIL_CAVEAT}
