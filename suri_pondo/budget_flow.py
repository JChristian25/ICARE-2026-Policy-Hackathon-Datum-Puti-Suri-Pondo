"""FY2026 NTA allotments, reconciliation evidence, and local follow-up."""
from collections import Counter, defaultdict
from datetime import date
from functools import cached_property
import json
import os
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
import pyarrow.parquet as pq

from .budget_destinations import (
    FUND_SPLIT_YEARS, agency_catalog, agency_destinations, agency_directory, agency_history,
    attached_agencies_for, filings_for, resolve_recipient_id,
)

YEAR = 2026
DATA_ROOT = Path(os.environ.get("TATAG_PONDO_DATA_DIR", Path(__file__).resolve().parents[1] / "data"))
BASE = DATA_ROOT / "LGF/NTA"
SOURCE = "https://api.compass.gov.ph/api/v1/public/nta/export?fy=2027"
MEMO = "https://www.dbm.gov.ph/wp-content/uploads/Issuances/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf"
BOUNDARIES = "https://github.com/faeldon/philippines-json-maps/releases/tag/v1.1.1"
PAGE_SIZE = 25
UNKNOWN = "Insufficient evidence"
Kind = Literal["Province", "City", "Municipality", "Barangay", "All LGU types"]
Status = Literal["Compliant", "Confirmed non-compliance", "Insufficient evidence"]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Centavos = Annotated[int, Field(strict=True, ge=0, le=200_000_000_000_000)]


class EvidenceModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class FiscalRecord(EvidenceModel):
    centavos: Centavos
    date: date
    reference: Text


class Finding(EvidenceModel):
    status: Literal["Compliant", "Confirmed non-compliance"]
    rule: Text
    reason: Text
    office: Text
    due: date
    reference: Text


class LGUEvidence(EvidenceModel):
    release: FiscalRecord | None = None
    receipt: FiscalRecord | None = None
    finding: Finding | None = None


class Transfer(FiscalRecord):
    sender: Text
    recipient: Text

    @model_validator(mode="after")
    def check_parties(self):
        if self.sender == self.recipient or self.centavos == 0:
            raise ValueError("Transfers require distinct LGUs and a positive amount.")
        return self


class Evidence(EvidenceModel):
    year: Literal[2026]
    lgu: dict[str, LGUEvidence] = Field(default_factory=dict)
    psgc_lgu: dict[str, LGUEvidence] = Field(default_factory=dict)
    transfers: list[Transfer] = Field(default_factory=list)


class BudgetQuery(BaseModel):
    year: Literal[2026] = YEAR
    kind: Kind = "Province"
    region: str = ""
    province: str = ""
    locality: str = ""
    status: Status | None = None
    search: str = Field(default="", max_length=120)
    bbox: str = ""
    page: int = Field(default=1, ge=1)


def reconciliation(allotment, release, receipt):
    if release is None or receipt is None:
        return "Missing release and receipt evidence" if release is None and receipt is None else (
            "Missing release evidence" if release is None else "Missing receipt evidence"
        )
    if max(release.centavos, receipt.centavos) > allotment * 100:
        return "Amount discrepancy"
    if release.date != receipt.date:
        return "Different statement dates · request matching as-of dates"
    if receipt.centavos > release.centavos:
        return "Amount discrepancy"
    if receipt.centavos < release.centavos:
        return "Partial receipt"
    if release.centavos < allotment * 100:
        return "Partial release"
    return "Reconciled"


class BudgetFlow:
    def __init__(self, base=BASE, evidence_path=None):
        self.base = base
        self.evidence_path = evidence_path

    @cached_property
    def snapshot(self):
        try:
            generation = (self.base / "CURRENT").read_text(encoding="ascii").strip()
        except FileNotFoundError:
            return self.base
        if not generation.startswith("snapshot-") or Path(generation).name != generation:
            raise ValueError("Invalid Budget Flow snapshot reference.")
        return self.base / generation

    @cached_property
    def rows(self):
        rows = pq.read_table(self.snapshot / "allotments.parquet").to_pylist()
        return {row["id"]: row for row in rows}

    @cached_property
    def evidence(self):
        if not self.evidence_path:
            return Evidence(year=YEAR)
        data = Evidence.model_validate_json(Path(self.evidence_path).read_text(encoding="utf-8"))
        ids = set(data.lgu)
        seen = set()
        for transfer in data.transfers:
            ids.update((transfer.sender, transfer.recipient))
            key = tuple(transfer.model_dump().values())
            if key in seen:
                raise ValueError("Duplicate Budget Flow transfer.")
            seen.add(key)
        if ids - self.rows.keys():
            raise ValueError("Budget Flow evidence references unknown LGU IDs.")
        if data.psgc_lgu:
            psgc_counts = Counter(row["psgc"] for row in self.rows.values() if row.get("psgc"))
            psgc_to_id = {
                row["psgc"]: row["id"]
                for row in self.rows.values()
                if row.get("psgc") and psgc_counts[row["psgc"]] == 1
            }
            unknown_psgcs = set(data.psgc_lgu) - psgc_to_id.keys()
            if unknown_psgcs:
                raise ValueError("Budget Flow evidence references unknown or ambiguous PSGCs.")
            resolved_ids = {psgc_to_id[psgc] for psgc in data.psgc_lgu}
            if resolved_ids & set(data.lgu):
                raise ValueError("Duplicate Budget Flow evidence for row ID and PSGC.")
        return data

    @cached_property
    def _psgc_evidence_by_id(self):
        if not self.evidence.psgc_lgu:
            return {}
        psgc_counts = Counter(row["psgc"] for row in self.rows.values() if row.get("psgc"))
        psgc_to_id = {
            row["psgc"]: row["id"]
            for row in self.rows.values()
            if row.get("psgc") and psgc_counts[row["psgc"]] == 1
        }
        return {psgc_to_id[psgc]: ev for psgc, ev in self.evidence.psgc_lgu.items()}

    @cached_property
    def transfers_by_lgu(self):
        result = defaultdict(list)
        for transfer in self.evidence.transfers:
            entry = {
                **transfer.model_dump(),
                "sender_name": self.rows[transfer.sender]["name"],
                "recipient_name": self.rows[transfer.recipient]["name"],
            }
            result[transfer.sender].append(entry)
            result[transfer.recipient].append(entry)
        return result

    @cached_property
    def data(self):
        result = {}
        psgc_ev = self._psgc_evidence_by_id
        for row in self.rows.values():
            item = self.evidence.lgu.get(row["id"]) or psgc_ev.get(row["id"])
            release = item.release if item else None
            receipt = item.receipt if item else None
            finding = item.finding if item else None
            result[row["id"]] = {
                **row,
                "release": release.model_dump() if release else None,
                "receipt": receipt.model_dump() if receipt else None,
                "finding": finding.model_dump() if finding else None,
                "status": finding.status if finding else UNKNOWN,
                "reconciliation": reconciliation(row["allotment"], release, receipt),
            }
        return result

    @cached_property
    def _indexes(self):
        sorted_all = sorted(self.data.values(), key=lambda row: (-row["allotment"], row["name"], row["id"]))
        by_kind = defaultdict(list)
        by_kind_region = defaultdict(list)
        by_kind_province = defaultdict(list)
        regions = set()
        provinces_all = set()
        provinces_by_region = defaultdict(set)
        parents_by_scope = defaultdict(set)
        for row in sorted_all:
            kind = row["kind"]
            region = row["region"]
            geo_prov = row["geographic_province"]
            by_kind[kind].append(row)
            by_kind_region[(kind, region)].append(row)
            if geo_prov:
                by_kind_province[(kind, geo_prov)].append(row)
                provinces_all.add(geo_prov)
                provinces_by_region[region].add(geo_prov)
            regions.add(region)
            if row["locality"]:
                parent = (row["locality"], row["province"], region)
                parents_by_scope[("", "")].add(parent)
                parents_by_scope[(region, "")].add(parent)
                if geo_prov:
                    parents_by_scope[("", geo_prov)].add(parent)
                    parents_by_scope[(region, geo_prov)].add(parent)
        return {
            "sorted_all": sorted_all,
            "by_kind": dict(by_kind),
            "by_kind_region": dict(by_kind_region),
            "by_kind_province": dict(by_kind_province),
            "regions": sorted(regions),
            "provinces_all": sorted(provinces_all),
            "provinces_by_region": {r: sorted(p) for r, p in provinces_by_region.items()},
            "parents_by_scope": parents_by_scope,
        }

    def detail(self, row_id):
        row = self.data.get(row_id)
        if row is None:
            raise HTTPException(404, "Budget Flow LGU not found.")
        return {**row, "transfers": self.transfers_by_lgu.get(row_id, [])}

    def matching(self, q):
        idx = self._indexes
        if q.kind == "All LGU types":
            pool = idx["sorted_all"]
        elif q.province and not q.region:
            pool = idx["by_kind_province"].get((q.kind, q.province), [])
        elif q.region:
            pool = idx["by_kind_region"].get((q.kind, q.region), [])
        else:
            pool = idx["by_kind"].get(q.kind, [])

        needle = q.search.strip().casefold()
        rows = []
        for row in pool:
            if q.region and row["region"] != q.region:
                continue
            if q.province and row["geographic_province"] != q.province:
                continue
            if needle and not any(needle in (row[field] or "").casefold()
                                  for field in ("name", "locality", "province", "psgc")):
                continue
            if q.status and row["status"] != q.status:
                continue
            rows.append(row)

        parents = idx["parents_by_scope"].get((q.region, q.province), set()) if (q.region or q.province or q.locality) else set()
        name_counts = Counter(name for name, _, _ in parents)
        province_counts = Counter((name, province) for name, province, _ in parents)
        localities = []
        selected = set()
        for parent in parents:
            name, province, region = parent
            qualified = f"{name} ({province})"
            if province_counts[name, province] > 1:
                qualified = f"{name} ({province}, {region})"
            localities.append(qualified if name_counts[name] > 1 else name)
            if q.locality in (name, qualified):
                selected.add(parent)
        if q.locality:
            if len(selected) > 1:
                raise HTTPException(422, f"Choose a province or a qualified locality for {q.locality}.")
            rows = [row for row in rows if (row["locality"], row["province"], row["region"]) in selected]
        provinces = idx["provinces_by_region"].get(q.region, []) if q.region else idx["provinces_all"]
        options = {
            "regions": idx["regions"],
            "provinces": provinces,
            "localities": sorted(localities) if q.region or q.province else [],
        }
        return rows, options

    @cached_property
    def _boundary_raw(self):
        path = self.snapshot / "boundaries.parquet"
        if not path.is_file():
            return {}
        return {row["id"]: row["geometry"] for row in pq.read_table(path).to_pylist()}

    @cached_property
    def _geometry_cache(self):
        return {}

    def _parsed_geometry(self, row_id):
        cached = self._geometry_cache.get(row_id)
        if cached is not None:
            return cached
        raw = self._boundary_raw.get(row_id)
        if raw is None:
            return None
        geom = json.loads(raw)
        minx = miny = float("inf")
        maxx = maxy = float("-inf")
        rings = (
            geom["coordinates"]
            if geom["type"] == "Polygon"
            else [ring for poly in geom["coordinates"] for ring in poly]
        )
        for ring in rings:
            for x, y in ring:
                if x < minx:
                    minx = x
                if x > maxx:
                    maxx = x
                if y < miny:
                    miny = y
                if y > maxy:
                    maxy = y
        entry = (geom, (minx, miny, maxx, maxy))
        self._geometry_cache[row_id] = entry
        return entry

    def geometry(self, rows, bbox=""):
        bounds = None
        if bbox:
            try:
                parts = [float(p) for p in bbox.split(",")]
                if len(parts) != 4:
                    raise ValueError
                bminx, bminy, bmaxx, bmaxy = parts
                if bminx > bmaxx or bminy > bmaxy:
                    raise ValueError
                bounds = (bminx, bminy, bmaxx, bmaxy)
            except ValueError:
                raise HTTPException(422, "Invalid bbox parameter; expected minLon,minLat,maxLon,maxLat.") from None

        features = []
        for idx, row in enumerate(rows):
            if not row["mapped"]:
                continue
            parsed = self._parsed_geometry(row["id"])
            if parsed is None:
                continue
            geom, (minx, miny, maxx, maxy) = parsed
            if bounds and (maxx < bounds[0] or minx > bounds[2] or maxy < bounds[1] or miny > bounds[3]):
                continue
            features.append({
                "type": "Feature",
                "id": row["id"],
                "geometry": geom,
                "properties": {
                    **{field: row[field] for field in (
                        "name", "kind", "allotment", "release", "receipt", "status", "reconciliation"
                    )},
                    "page": idx // PAGE_SIZE + 1,
                },
            })
        return features


router = APIRouter(prefix="/api/budget-flow")


def get_budget(request):
    return request.app.state.budget_flow


@router.get("")
def list_budget(request: Request, q: Annotated[BudgetQuery, Query()]):
    budget = get_budget(request)
    rows, options = budget.matching(q)
    release_count = sum(row["release"] is not None for row in rows)
    receipt_count = sum(row["receipt"] is not None for row in rows)
    finding_count = sum(row["finding"] is not None for row in rows)
    has_evidence = bool(release_count or receipt_count or finding_count
                        or any(row["id"] in budget.transfers_by_lgu for row in rows))
    page = min(q.page, max(1, (len(rows) + PAGE_SIZE - 1) // PAGE_SIZE))
    start = (page - 1) * PAGE_SIZE
    return {
        "rows": rows[start:start + PAGE_SIZE], "options": options,
        "page": page, "page_size": PAGE_SIZE, "total": len(rows),
        "allotment": sum(row["allotment"] for row in rows),
        "statuses": Counter(row["status"] for row in rows),
        "evidence_coverage": {
            "total_records": len(rows),
            "with_release_evidence": release_count,
            "with_receipt_evidence": receipt_count,
            "with_compliance_finding": finding_count,
            "has_supplemental_evidence": has_evidence,
        },
        "unmapped": sum(not row["mapped"] for row in rows),
        "source": SOURCE, "memo": MEMO, "boundaries": BOUNDARIES,
    }


@router.get("/map")
def map_budget(request: Request, q: Annotated[BudgetQuery, Query()]):
    rows, _ = get_budget(request).matching(q)
    # Keep the national barangay search available in the table while scoping polygons.
    needs_locality = q.kind == "Barangay" and not (q.locality and (q.region or q.province))
    map_rows = rows
    if q.kind == "All LGU types" and not (q.locality or q.search.strip()):
        # Exclude 42k+ barangays at national/regional level; layer Province -> Municipality -> City.
        tier_order = {"Province": 0, "Municipality": 1, "City": 2}
        map_rows = [row for row in rows if row["kind"] in tier_order]
        map_rows.sort(key=lambda row: tier_order.get(row["kind"], 3))
    return {
        "type": "FeatureCollection",
        "features": [] if needs_locality else get_budget(request).geometry(map_rows, bbox=q.bbox),
        "needs_locality": needs_locality, "needs_kind": False,
    }


@router.get("/lgu/{row_id}")
def get_lgu(request: Request, row_id: str):
    detail = get_budget(request).detail(row_id)
    detail["source"] = SOURCE
    return detail


@router.get("/lgu/{row_id}/filings")
def get_lgu_filings(request: Request, row_id: str):
    budget = get_budget(request)
    row = budget.rows.get(row_id)
    if row is None:
        raise HTTPException(404, "Budget Flow LGU not found.")
    return filings_for(budget.base.parent.parent, row)


def _budget_recipient(request, recipient_id):
    root = get_budget(request).base.parent.parent
    catalog = agency_catalog(root)
    if catalog is None:
        raise HTTPException(503, "The bundled GAA line-item dataset is unavailable.")
    resolved = resolve_recipient_id(root, recipient_id)
    if resolved is None or resolved not in catalog:
        raise HTTPException(404, "Budget recipient not found.")
    return root, catalog[resolved]


@router.get("/agencies")
def list_agencies(request: Request):
    recipients = agency_directory(get_budget(request).base.parent.parent)
    if recipients is None:
        raise HTTPException(503, "The bundled GAA line-item dataset is unavailable.")
    return {"recipients": recipients}


@router.get("/agency/{recipient_id}/history")
def get_agency_history(request: Request, recipient_id: str):
    root, recipient = _budget_recipient(request, recipient_id)
    events = []
    if recipient["kind"] in ("department", "agency"):
        from .national_budget import STRESS_ID, get_register

        dept_stems = {raw.split(" (", 1)[0].casefold() for raw in recipient["source_department_names"]}
        for case in get_register(request).cases.values():
            if (case["case_id"] == STRESS_ID or case["department_code"] != recipient["department_code"]
                    or case["department_name"].split(" (", 1)[0].casefold() not in dept_stems):
                continue
            if recipient["parent_id"] is not None and case["agency_code"] != recipient["agency_code"]:
                continue
            for stage in case["stages"]:
                if (stage["scope_type"] == "project_specific" and stage["document_date"]
                        and stage["verification_tier"] != "derived_lead"):
                    events.append({
                        "id": f"{case['case_id']}:{stage['stage_id']}",
                        "case_id": case["case_id"],
                        "project": case["project_title"],
                        "label": stage["stage_label"],
                        "date": stage["document_date"],
                        "fiscal_year": stage["fiscal_year"],
                        "amount_centavos": stage["amount"]["centavos"] if stage["amount"]["status"] == "documented" else None,
                        "instrument": stage["instrument_ref"],
                        "source_url": stage["citations"][0]["url"] if stage["citations"] else None,
                    })
    events.sort(key=lambda event: (event["date"], event["id"]))
    return {
        "canonical_id": recipient["id"],
        "years": agency_history(root, recipient),
        "project_events": events,
        "attached_agencies": attached_agencies_for(root, recipient),
    }


@router.get("/agency/{recipient_id}")
def get_agency_destinations(
    request: Request, recipient_id: str, q: Annotated[str, Query(max_length=160)] = "",
    page: Annotated[int, Query(ge=1)] = 1, program: Annotated[str, Query(max_length=24)] = "",
    scope: Literal["all", "new", "automatic"] | None = None,
    fiscal_year: Annotated[int, Query(ge=2020, le=2026)] | None = None,
):
    root, recipient = _budget_recipient(request, recipient_id)
    year = fiscal_year if fiscal_year is not None else max(recipient["totals"])
    if year not in recipient["totals"]:
        raise HTTPException(404, "No GAA line items for this recipient and fiscal year.")
    if scope is None:
        scope = "new" if year in FUND_SPLIT_YEARS else "all"
    if year not in FUND_SPLIT_YEARS and scope != "all":
        raise HTTPException(422, "This GAA extract uses a different fund classification for the selected year.")
    result = agency_destinations(root, recipient, year, scope, q, page, program)
    if result is None:
        raise HTTPException(503, "The bundled GAA line-item dataset is unavailable.")
    if program and result["detail"] is None:
        raise HTTPException(404, "Appropriation line not found.")
    return result


def shared_budget_flow():
    return BudgetFlow(evidence_path=os.environ.get("SURI_PONDO_BUDGET_EVIDENCE"))
