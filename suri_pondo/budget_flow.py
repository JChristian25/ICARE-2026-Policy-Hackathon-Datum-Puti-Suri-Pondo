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

YEAR = 2026
BASE = Path(__file__).resolve().parents[1] / "data/LGF/NTA"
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
    transfers: list[Transfer] = Field(default_factory=list)


class BudgetQuery(BaseModel):
    year: Literal[2026] = YEAR
    kind: Kind = "Province"
    region: str = ""
    province: str = ""
    locality: str = ""
    status: Status | None = None
    search: str = Field(default="", max_length=120)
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
        return data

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
        for row in self.rows.values():
            item = self.evidence.lgu.get(row["id"])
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

    def detail(self, row_id):
        row = self.data.get(row_id)
        if row is None:
            raise HTTPException(404, "Budget Flow LGU not found.")
        return {**row, "transfers": self.transfers_by_lgu.get(row_id, [])}

    def matching(self, q):
        regions, provinces, parents = set(), set(), set()
        rows = []
        needle = q.search.strip().casefold()
        for row in self.data.values():
            regions.add(row["region"])
            if q.region and row["region"] != q.region:
                continue
            if row["geographic_province"]:
                provinces.add(row["geographic_province"])
            if q.province and row["geographic_province"] != q.province:
                continue
            if row["locality"]:
                parents.add((row["locality"], row["province"], row["region"]))
            if q.kind != "All LGU types" and row["kind"] != q.kind:
                continue
            if needle and not any(needle in (row[field] or "").casefold()
                                  for field in ("name", "locality", "province", "psgc")):
                continue
            if q.status and row["status"] != q.status:
                continue
            rows.append(row)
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
        rows.sort(key=lambda row: (-row["allotment"], row["name"], row["id"]))
        options = {"regions": sorted(regions), "provinces": sorted(provinces),
                   "localities": sorted(localities) if q.region or q.province else []}
        return rows, options

    def geometry(self, rows):
        ids = {row["id"] for row in rows if row["mapped"]}
        if not ids:
            return []
        shapes = pq.read_table(self.snapshot / "boundaries.parquet",
                               filters=[("id", "in", sorted(ids))]).to_pylist()
        selected = {row["id"]: (row, idx // PAGE_SIZE + 1) for idx, row in enumerate(rows)}
        return [{
            "type": "Feature", "id": shape["id"],
            "geometry": json.loads(shape["geometry"]),
            "properties": {
                **{field: selected[shape["id"]][0][field] for field in (
                    "name", "kind", "allotment", "release", "receipt", "status", "reconciliation"
                )},
                "page": selected[shape["id"]][1],
            },
        } for shape in shapes]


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
        "features": [] if needs_locality else get_budget(request).geometry(map_rows),
        "needs_locality": needs_locality, "needs_kind": False,
    }


@router.get("/lgu/{row_id}")
def get_lgu(request: Request, row_id: str):
    detail = get_budget(request).detail(row_id)
    detail["source"] = SOURCE
    return detail


def shared_budget_flow():
    return BudgetFlow(evidence_path=os.environ.get("SURI_PONDO_BUDGET_EVIDENCE"))
