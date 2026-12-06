"""Offline data contexts. The API reads local snapshots and performs no acquisition."""
from collections import Counter, defaultdict
from decimal import Decimal
from functools import cached_property, lru_cache
import json
from pathlib import Path

import pandas as pd
import pyarrow.parquet as pq

from .budget_flow import shared_budget_flow
from .panels import AMOUNTS, KEY

EXTERNAL = Path(__file__).resolve().parents[1] / "data/external"
POPULATION_YEAR = 2024
POPULATION_SNAPSHOT = "2026-11-02"
PER_RESIDENT = ("Program gap per resident (PHP)", "Appropriation per resident (PHP)",
                "Expenditure per resident (PHP)")
RANK_BASES = {
    "gap_php": "Program gap (PHP)", "gap_ari": "Gap / ARI (%)", "gap_per_resident": PER_RESIDENT[0],
}
HAZARD_NOTE = "LGU hazard indicators are deferred pending a documented, comparable PSGC-level dataset."
MAP_SOURCE = "NAMRIA and PSA via OCHA and James Faeldon v1.1.1 (CC BY 3.0 IGO)"
PROCUREMENT_QUESTIONS = [
    "Which notices correspond to activities in the approved disaster risk reduction and management plan?",
    "Which fund and subledger financed each activity, and what records establish its current status?",
]
PROCUREMENT_CAVEATS = [
    "Award notices document procurement awards. Confirm funding, payments, expenditure and completion against primary records.",
    "Direct and contextual title keywords indicate documentary relevance.",
]
DPWH_NOTE = "Reported historical DPWH status, physical progress and budget context. Payment data unavailable."


def per_resident(app: Decimal, expenditure: Decimal, population: int | None):
    if population is None or population <= 0:
        return None, None, None
    return (app - expenditure) / population, app / population, expenditure / population


def prompts(prefix, category, texts):
    return [{"id": f"{prefix}-{i}", "category": category, "text": text}
            for i, text in enumerate(texts, 1) if text]


class Supplemental:
    def __init__(self, root=EXTERNAL, boundaries=None):
        self.root = root
        self.boundary_path = boundaries

    def _parquet(self, name):
        path = self.root / "derived" / f"{name}.parquet"
        return pq.read_table(path).to_pylist() if path.is_file() else []

    def _json(self, path):
        file = self.root / path
        return json.loads(file.read_text(encoding="utf-8")) if file.is_file() else {}

    @cached_property
    def populations(self):
        return {tuple(row[k] for k in KEY): row for row in self._parquet("lgu_population")}

    @cached_property
    def procurement(self):
        return {row["psgc"]: row for row in
                self._json("derived/philgeps_pilot_summary.json").get("agencies", [])}

    @cached_property
    def awards(self):
        grouped = defaultdict(list)
        for entry in self._parquet("philgeps_pilot_awards"):
            slug = entry.pop("agency_slug")
            grouped[slug].append(entry)
        return dict(grouped)

    @cached_property
    def dpwh(self):
        return {row["contract_id"]: row for row in self._parquet("dpwh_cross_source")}

    @cached_property
    def boundaries(self):
        path = self.boundary_path or (shared_budget_flow().snapshot / "boundaries.parquet")
        if not path.is_file():
            return {}
        return {row["id"]: row["geometry"] for row in pq.read_table(path).to_pylist()}

    def lgu_fields(self, panels, year, key):
        population_row = self.populations.get(key, {})
        psgc = population_row.get("psgc")
        population = population_row.get("population")
        population_year = population_row.get("population_year") if population else None
        filing, issue = panels.filing(year, key)
        app, spent = (None, None) if issue else (filing[AMOUNTS[0]], filing[AMOUNTS[1]])
        metrics = per_resident(app, spent, population) if not issue else (None, None, None)
        procurement = self.procurement.get(psgc) if year == 2024 else None
        return {
            "Program appropriation (PHP)": float(app) if app is not None else None,
            "Program expenditure (PHP)": float(spent) if spent is not None else None,
            "psgc": psgc, "boundary_id": population_row.get("boundary_id"), "population": population,
            "population_year": population_year,
            "population_vintage": ("same_year" if population_year == year else "cross_vintage")
            if population_year else "unavailable",
            "income_class": population_row.get("income_class"),
            **dict(zip(PER_RESIDENT, metrics)),
            "has_procurement_pilot": procurement is not None,
            "procurement_related_count": procurement["related_count"] if procurement else None,
        }

    def population_context(self, key, selected):
        row = self.populations.get(key, {})
        population = selected["population"]
        available = population is not None and population > 0
        return {
            "status": "available" if available else "unavailable",
            "population": population, "reference_year": selected["population_year"],
            "vintage_match": selected["population_vintage"], "psgc": selected["psgc"],
            "psgc_name": row.get("psgc_name"), "income_class": selected["income_class"],
            "city_class": row.get("city_class"),
            **{field: selected[column] for field, column in zip(
                ("gap_per_resident_php", "app_per_resident_php", "exp_per_resident_php"), PER_RESIDENT)},
            "caveat": ("Resident counts are from 2024 POPCEN. Other fiscal years use a cross-vintage denominator."
                       if available else "A positive, unambiguous population denominator is unavailable."),
            "source": {
                "label": "PSA 2024 POPCEN and PSGC 3Q 2026 via Love the Philippines",
                "url": f"https://lovethephilippines.com/lgu/{selected['psgc']}", "snapshot": POPULATION_SNAPSHOT,
            } if available else None,
        }

    def procurement_context(self, year, psgc):
        row = self.procurement.get(psgc) if year == 2024 else None
        if row is None:
            return {
                "status": "outside_pilot", "agency_slug": None, "agency_name": None,
                "coverage_note": "The notice pilot covers selected FY2024 flagged LGUs.",
                "summary": None, "awards": [], "documentary_questions": [],
                "caveats": PROCUREMENT_CAVEATS, "source": None,
            }
        return {
            "status": "pilot_available" if row["total_entity_awards"] else "no_records",
            "agency_slug": row["agency_slug"], "agency_name": row["agency_name"],
            "coverage_note": ("FY2024 award notices for this pilot buyer. Category totals cover all notices "
                              "in the snapshot. The list displays up to 200 direct or related notices."),
            "summary": {field: row[field] for field in ("total_entity_awards", "direct_count", "direct_total_php",
                                                        "related_count", "related_total_php", "categories")},
            "awards": self.awards.get(row["agency_slug"], []),
            "documentary_questions": PROCUREMENT_QUESTIONS, "caveats": PROCUREMENT_CAVEATS,
            "source": {"label": "PhilGEPS award notices via Love the Philippines",
                       "url": row["source_url"], "retrieved_date": row["retrieved_date"]},
        }

    def coverage(self, frame):
        return {
            "population_matched_in_scope": int(frame.population.notna().sum()),
            "population_total_in_scope": len(frame),
            "population_reference_year": POPULATION_YEAR if self.populations else None,
            "procurement_pilot_lgus_in_scope": int(frame.loc[frame.has_procurement_pilot, "psgc"].nunique()),
            "hazard_status": "unavailable", "hazard_note": HAZARD_NOTE,
        }

    def cross_source_context(self, contract_id):
        row = self.dpwh.get(contract_id, {})
        status = row.get("status", "unmatched")
        return {"status": status, **{field: row.get(field) for field in
                                    ("snapshot_date", "latest_status", "latest_progress_pct", "latest_budget_php",
                                     "source_url")},
                "note": {"matched": DPWH_NOTE,
                         "ambiguous": "Multiple external rows share this ID. External fields are withheld.",
                         "unmatched": "No exact record is available in the bundled DPWH cross-source snapshot."}[status]}

    def cross_source_summary(self, ids):
        counts = Counter(self.dpwh.get(cid, {}).get("status", "unmatched") for cid in ids)
        return {"total": counts.total(), **{name: counts[name] for name in ("matched", "unmatched", "ambiguous")}}

    def registry(self, panels):
        registry = self._json("registry.json")
        if not registry:
            return None
        summary = registry["join_summary"]
        summary["dpwh_cross_source"].update(self.cross_source_summary(self.dpwh))
        summary["procurement"].update(
            pilot_lgus=len(self.procurement),
            lgus_with_notices=sum(row["total_entity_awards"] > 0 for row in self.procurement.values()),
            retained_awards=sum(map(len, self.awards.values())),
        )
        summary["population"].update(
            total=len(self.populations),
            psgc_matched=sum(row["psgc"] is not None for row in self.populations.values()),
            population_matched=sum(row["population"] is not None for row in self.populations.values()),
            boundary_matched=sum(row["boundary_id"] in self.boundaries for row in self.populations.values()),
            by_year={str(year): self.coverage(explore_frame(panels, year, self)) for year in panels.periods},
        )
        registry["reproducibility"]["offline_ready"] = bool(
            self.populations and self.procurement and self.dpwh and self.boundaries
            and (self.root / "derived/philgeps_pilot_awards.parquet").is_file())
        return registry


@lru_cache(maxsize=1)
def shared_supplemental():
    return Supplemental()


def explore_frame(panels, year, supplemental):
    frame = panels.agendas[year]
    fields = pd.DataFrame(
        [supplemental.lgu_fields(panels, year, key) for key in frame[KEY].itertuples(index=False, name=None)],
        index=frame.index, dtype=object,
    )
    return frame.join(fields)
