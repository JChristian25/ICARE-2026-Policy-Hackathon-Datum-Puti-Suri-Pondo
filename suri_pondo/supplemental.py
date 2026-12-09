"""Offline data contexts. The API reads local snapshots and performs no acquisition."""
from collections import Counter, OrderedDict, defaultdict
from decimal import Decimal
from functools import cached_property, lru_cache
import json
import os
from pathlib import Path

import pandas as pd
import pyarrow.parquet as pq

from .budget_flow import shared_budget_flow
from .panels import AMOUNTS, DATA_ROOT, KEY, MEETS, UNABLE, program_below, ratio

EXTERNAL = DATA_ROOT / "external"
POPULATION_YEAR = 2024
POPULATION_SNAPSHOT = "2026-11-02"
PER_RESIDENT = ("Program gap per resident (PHP)", "Appropriation per resident (PHP)",
                "Expenditure per resident (PHP)")
RANK_BASES = {
    "gap_php": "Program gap (PHP)", "gap_ari": "Gap / ARI (%)", "gap_per_resident": PER_RESIDENT[0],
}
HAZARD_NOTE = "LGU hazard indicators are deferred pending a documented, comparable PSGC-level dataset."
HAZARD_ACTIVE_NOTE = (
    "UP NOAH 100-year flood and Storm Surge Advisory 4 (>5m) modeled hazard exposure intersected against "
    "NAMRIA/PSA boundaries (4 provinces uncovered in NOAH 100-yr flood: Guimaras, Siquijor, Sulu, and Tawi-Tawi)."
)
NOAH_PORTAL_URL = "https://noah.up.edu.ph/"
NOAH_SOURCE = {
    "label": "UP NOAH / DOST / PAGASA via BetterGov.PH (ODC-ODbL)",
    "url": "https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps",
}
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
    def __init__(self, root=None, boundaries=None):
        self.root = Path(root) if root is not None else EXTERNAL
        self.boundary_path = boundaries
        self._parsed_boundaries: dict[str, tuple[str, dict]] = {}
        self._override_hazards_cache: tuple[str, int, dict[str, dict]] | None = None

    @cached_property
    def snapshot_root(self):
        current = self.root / "CURRENT"
        try:
            generation = current.read_text(encoding="ascii").strip()
        except FileNotFoundError:
            return self.root
        if not generation.startswith("snapshot-") or Path(generation).name != generation:
            raise ValueError("Invalid Supplemental snapshot reference.")
        candidate = self.root / generation
        return candidate if candidate.is_dir() else self.root

    def _resolve_file(self, relative_path):
        candidates = (
            self.snapshot_root / relative_path,
            self.snapshot_root / Path(relative_path).name,
            self.root / relative_path,
        )
        for path in candidates:
            if path.is_file():
                return path
        return None

    def _parquet(self, name):
        path = self._resolve_file(f"derived/{name}.parquet")
        return pq.read_table(path).to_pylist() if path is not None else []

    def _json(self, path):
        file = self._resolve_file(path)
        return json.loads(file.read_text(encoding="utf-8")) if file is not None else {}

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
    def bundled_hazards(self):
        path = self._resolve_file("derived/lgu_hazards.parquet")
        if path is None:
            return {}
        from .connectors import load_hazard_table

        return load_hazard_table(path)

    @cached_property
    def contract_hazards(self):
        path = self._resolve_file("derived/flood_contract_hazards.parquet")
        if path is None:
            return {}
        from .connectors import load_contract_hazard_table

        return load_contract_hazard_table(path)

    def _active_hazards(self):
        override = os.environ.get("TATAG_PONDO_HAZARD_PATH", "").strip()
        if not override:
            return self.bundled_hazards
        target = Path(override)
        if not target.is_file():
            return {}
        mtime_ns = target.stat().st_mtime_ns
        cached = self._override_hazards_cache
        if cached is not None and cached[0] == override and cached[1] == mtime_ns:
            return cached[2]
        from .connectors import load_hazard_table

        loaded = load_hazard_table(target)
        self._override_hazards_cache = (override, mtime_ns, loaded)
        return loaded

    @cached_property
    def boundaries(self):
        path = self.boundary_path or (shared_budget_flow().snapshot / "boundaries.parquet")
        if not path.is_file():
            return {}
        return {row["id"]: row["geometry"] for row in pq.read_table(path).to_pylist()}

    def parsed_boundary(self, boundary_id):
        if not boundary_id:
            return None
        raw = self.boundaries.get(boundary_id)
        if raw is None:
            return None
        cached = self._parsed_boundaries.get(boundary_id)
        if cached is not None and cached[0] == raw:
            return cached[1]
        parsed = json.loads(raw)
        self._parsed_boundaries[boundary_id] = (raw, parsed)
        return parsed

    def lgu_fields(self, panels, year, key):
        population_row = self.populations.get(key, {})
        psgc = population_row.get("psgc")
        population = population_row.get("population")
        population_year = population_row.get("population_year") if population else None
        filing, issue = panels.filing(year, key)
        app, spent = (None, None) if issue else (filing[AMOUNTS[0]], filing[AMOUNTS[1]])
        metrics = per_resident(app, spent, population) if not issue else (None, None, None)
        procurement = self.procurement.get(psgc) if year == 2024 else None
        hazard = self._active_hazards().get(psgc) if psgc else None
        return {
            "Program appropriation (PHP)": float(app) if app is not None else None,
            "Program expenditure (PHP)": float(spent) if spent is not None else None,
            "psgc": psgc, "boundary_id": population_row.get("boundary_id"), "population": population,
            "population_year": population_year,
            "population_vintage": ("same_year" if population_year == year else "cross_vintage")
            if population_year else "unavailable",
            "income_class": population_row.get("income_class"),
            "city_class": population_row.get("city_class"),
            **dict(zip(PER_RESIDENT, metrics)),
            "has_procurement_pilot": procurement is not None,
            "procurement_related_count": procurement["related_count"] if procurement else None,
            "hazard_flood_high_med_pct": hazard.get("flood_100yr_high_med_pct") if hazard else None,
            "hazard_flood_high_pct": hazard.get("flood_100yr_high_pct") if hazard else None,
            "hazard_flood_any_pct": hazard.get("flood_100yr_any_pct") if hazard else None,
            "hazard_storm_surge_pct": hazard.get("storm_surge_ssa4_any_pct") if hazard else None,
            "hazard_exposure_tier": hazard.get("exposure_tier") if hazard else None,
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

    def hazard_context(self, psgc=None):
        records = self._active_hazards()
        if records and psgc:
            entry = records.get(psgc)
            if entry:
                flood_cov = entry.get("flood_100yr_covered")
                surge_cov = entry.get("storm_surge_ssa4_covered")
                # Explicitly surface unavailability when a province has neither NOAH 100-yr flood nor SSA4 coverage
                if flood_cov is False and not surge_cov:
                    return {
                        "status": "unavailable",
                        "note": entry.get("note") or HAZARD_NOTE,
                        "source": {
                            "label": entry["source_label"],
                            "url": entry["source_url"],
                        },
                        "noah_portal_url": NOAH_PORTAL_URL,
                    }
                payload = {
                    "status": "available",
                    "indicator_label": entry["indicator_label"],
                    "value": entry["value"],
                    "unit": entry["unit"],
                    "note": entry.get("note") or f"PSGC {psgc} hazard exposure record.",
                    "source": {
                        "label": entry["source_label"],
                        "url": entry["source_url"],
                    },
                    "noah_portal_url": NOAH_PORTAL_URL,
                }
                if flood_cov is not None:
                    payload["flood_100yr"] = {
                        "covered": bool(flood_cov),
                        "high_pct": entry.get("flood_100yr_high_pct"),
                        "med_pct": entry.get("flood_100yr_med_pct"),
                        "low_pct": entry.get("flood_100yr_low_pct"),
                        "high_med_pct": entry.get("flood_100yr_high_med_pct"),
                        "any_pct": entry.get("flood_100yr_any_pct"),
                        "high_km2": entry.get("flood_100yr_high_km2"),
                        "med_km2": entry.get("flood_100yr_med_km2"),
                        "low_km2": entry.get("flood_100yr_low_km2"),
                    }
                if surge_cov is not None:
                    payload["storm_surge_ssa4"] = {
                        "covered": bool(surge_cov),
                        "high_pct": entry.get("storm_surge_ssa4_high_pct"),
                        "med_pct": entry.get("storm_surge_ssa4_med_pct"),
                        "low_pct": entry.get("storm_surge_ssa4_low_pct"),
                        "any_pct": entry.get("storm_surge_ssa4_any_pct"),
                    }
                if entry.get("exposure_tier") is not None:
                    payload["exposure_tier"] = entry["exposure_tier"]
                if entry.get("lgu_area_km2") is not None:
                    payload["lgu_area_km2"] = entry["lgu_area_km2"]
                return payload
        return {"status": "unavailable", "note": HAZARD_NOTE}

    def contract_hazard_context(self, contract_id: str):
        row = self.contract_hazards.get(contract_id)
        if not row:
            return {
                "status": "unavailable",
                "siting_class": "NOAH Layer Unavailable",
                "note": "Project NOAH spatial siting cross-check is unavailable for this contract.",
                "source": NOAH_SOURCE,
                "noah_portal_url": NOAH_PORTAL_URL,
            }
        covered = bool(row.get("flood_100yr_covered"))
        siting_class = row["siting_class"]
        if not covered:
            note = (
                "Project NOAH 100-year flood polygons are unavailable for this province; "
                "Storm Surge Advisory 4 and engineering plans should be verified locally."
            )
        elif siting_class == "Inside High/Med Flood Zone":
            note = (
                "Published DPWH coordinates plot directly inside a mapped UP NOAH 100-year High/Medium flood zone "
                "(scenario hazard model; verify project alignment and design return period against engineering plans)."
            )
        elif siting_class == "Inside Low Flood Zone":
            note = (
                "Published DPWH coordinates plot inside a mapped UP NOAH 100-year Low flood zone."
            )
        elif siting_class in ("Within 250m of Flood Zone", "250m–500m from Flood Zone"):
            dist = row.get("nearest_flood_m")
            dist_str = f"{dist:.0f}m" if dist is not None else "nearby"
            note = (
                f"Published DPWH coordinates sit {dist_str} from the nearest mapped UP NOAH 100-year flood polygon "
                "(riverbank/road-pin offsets within ~500m are common; verify stationing in project plans)."
            )
        else:
            ssa4_hit = (row.get("storm_surge_ssa4_exact_level") or 0) > 0 or (row.get("storm_surge_ssa4_buf250_level") or 0) > 0
            if ssa4_hit:
                note = (
                    "Published DPWH coordinates sit more than 500m outside mapped UP NOAH 100-year riverine flood polygons, "
                    "but plot inside or within 250m of a UP NOAH Storm Surge Advisory 4 (>5m) coastal zone."
                )
            else:
                note = (
                    "Published DPWH coordinates sit more than 500m outside mapped UP NOAH 100-year flood polygons "
                    "(may reflect upland drainage, slope protection, or coordinate pin offset; verify project site coordinates)."
                )
        return {
            "status": "available" if covered else "unavailable",
            "siting_class": siting_class,
            "flood_100yr_covered": covered,
            "flood_100yr_exact_level": row.get("flood_100yr_exact_level"),
            "flood_100yr_buf250_level": row.get("flood_100yr_buf250_level"),
            "flood_100yr_buf500_level": row.get("flood_100yr_buf500_level"),
            "nearest_flood_m": row.get("nearest_flood_m"),
            "nearest_high_flood_m": row.get("nearest_high_flood_m"),
            "storm_surge_ssa4_exact_level": row.get("storm_surge_ssa4_exact_level"),
            "storm_surge_ssa4_buf250_level": row.get("storm_surge_ssa4_buf250_level"),
            "note": note,
            "source": NOAH_SOURCE,
            "noah_portal_url": NOAH_PORTAL_URL,
        }

    def continuity_screen(self, panels, year, threshold=50):
        """Link exact-key split filings across adjacent years via unambiguous 10-digit PSGCs."""
        frame = panels.agendas[year]
        exact_assessable = int(frame.Result.ne(UNABLE).sum())
        exact_unable = int(frame.Result.eq(UNABLE).sum())
        if threshold == 50:
            exact_meets = int(frame.Result.eq(MEETS).sum())
        else:
            exact_meets = sum(
                1 for key in frame.loc[frame.Result.ne(UNABLE), KEY].itertuples(index=False, name=None)
                if panels.scenario_meets(year, key, threshold) is True
            )

        exact_assessable_keys = set(
            frame.loc[frame.Result.ne(UNABLE), KEY].itertuples(index=False, name=None)
        )
        by_year_psgc = {}
        for fy in (year - 1, year):
            buckets = defaultdict(list)
            for key, rows in panels.index["LDRRMF"].get(fy, {}).items():
                if len(rows) != 1 or rows[0]["issue"]:
                    continue
                psgc = self.populations.get(key, {}).get("psgc")
                if psgc:
                    buckets[psgc].append((key, rows[0]))
            by_year_psgc[fy] = {
                psgc: entries[0] for psgc, entries in buckets.items() if len(entries) == 1
            }

        recovered_items = []
        for psgc in sorted(set(by_year_psgc[year - 1]) & set(by_year_psgc[year])):
            earlier_key, earlier_row = by_year_psgc[year - 1][psgc]
            latest_key, latest_row = by_year_psgc[year][psgc]
            if earlier_key == latest_key:
                continue
            if earlier_key in exact_assessable_keys or latest_key in exact_assessable_keys:
                continue
            # Also require each side to have no filing under the other's exact key in its year.
            if panels.lookup("LDRRMF", year, earlier_key) or panels.lookup("LDRRMF", year - 1, latest_key):
                continue
            earlier_pct = ratio(earlier_row[AMOUNTS[1]], earlier_row[AMOUNTS[0]])
            latest_pct = ratio(latest_row[AMOUNTS[1]], latest_row[AMOUNTS[0]])
            latest_gap = float(latest_row[AMOUNTS[0]] - latest_row[AMOUNTS[1]])
            meets_rule = bool(
                program_below(earlier_row, threshold) and program_below(latest_row, threshold)
            )
            kind = "region_transfer" if earlier_key[0] != latest_key[0] else "spelling_variant"
            recovered_items.append({
                "psgc": psgc,
                "kind": kind,
                "earlier_region": earlier_key[0],
                "latest_region": latest_key[0],
                "province": latest_key[1],
                "earlier_name": earlier_key[2],
                "latest_name": latest_key[2],
                "lgu_type": latest_key[3],
                "earlier_case_id": json.dumps([year, *earlier_key], ensure_ascii=False),
                "latest_case_id": json.dumps([year, *latest_key], ensure_ascii=False),
                "earlier_pct": earlier_pct,
                "latest_pct": latest_pct,
                "latest_gap_php": round(latest_gap, 2),
                "meets_rule": meets_rule,
            })

        recovered_items.sort(
            key=lambda item: (not item["meets_rule"], -(item["latest_gap_php"] or 0.0), item["latest_name"])
        )
        recovered_meets = sum(1 for item in recovered_items if item["meets_rule"])
        return {
            "year": year,
            "period": f"FY{year - 1}–FY{year}",
            "threshold": threshold,
            "exact_assessable": exact_assessable,
            "exact_meets": exact_meets,
            "exact_unable": exact_unable,
            "recovered_pairs_count": len(recovered_items),
            "recovered_meets_count": recovered_meets,
            "continuity_assessable": exact_assessable + len(recovered_items),
            "continuity_meets": exact_meets + recovered_meets,
            "note": (
                "Links cross-year region reclassifications (e.g., RA 12000 Negros Island Region) and "
                "spelling changes via unambiguous 10-digit PSGCs without mutating the exact-filing baseline."
            ),
            "recovered_items": recovered_items,
        }

    def coverage(self, frame):
        hazards = self._active_hazards()
        if hazards and "psgc" in frame.columns:
            matched_psgcs = {
                psgc for psgc in frame["psgc"].dropna().unique()
                if psgc in hazards
                and (hazards[psgc].get("flood_100yr_covered") is not False or hazards[psgc].get("storm_surge_ssa4_covered"))
            }
            hazard_matched = int(frame["psgc"].isin(matched_psgcs).sum())
            hazard_status = "available" if matched_psgcs or hazards else "unavailable"
            hazard_note = HAZARD_ACTIVE_NOTE if hazard_status == "available" else HAZARD_NOTE
        else:
            hazard_matched = 0
            hazard_status = "unavailable"
            hazard_note = HAZARD_NOTE
        return {
            "population_matched_in_scope": int(frame.population.notna().sum()),
            "population_total_in_scope": len(frame),
            "population_reference_year": POPULATION_YEAR if self.populations else None,
            "procurement_pilot_lgus_in_scope": int(frame.loc[frame.has_procurement_pilot, "psgc"].nunique()),
            "hazard_matched_in_scope": hazard_matched,
            "hazard_status": hazard_status,
            "hazard_note": hazard_note,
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
        hazards = self._active_hazards()
        if hazards:
            summary.setdefault("hazards", {}).update(
                lgu_total=len(hazards),
                flood_100yr_covered=sum(1 for r in hazards.values() if r.get("flood_100yr_covered") is True),
                storm_surge_covered=sum(1 for r in hazards.values() if r.get("storm_surge_ssa4_covered") is True),
                contracts_checked=len(self.contract_hazards),
            )
        derived_awards = self._resolve_file("derived/philgeps_pilot_awards.parquet")
        registry["reproducibility"]["offline_ready"] = bool(
            self.populations and self.procurement and self.dpwh and self.boundaries
            and derived_awards is not None and self.bundled_hazards and self.contract_hazards)
        return registry


@lru_cache(maxsize=1)
def shared_supplemental():
    return Supplemental()


_EXPLORE_CACHE: OrderedDict[tuple[int, int, int, int], pd.DataFrame] = OrderedDict()


def explore_frame(panels, year, supplemental):
    agenda = panels.agendas[year]
    cache_key = (id(agenda), id(panels.index["LDRRMF"].get(year)), id(supplemental), year)
    cached = _EXPLORE_CACHE.get(cache_key)
    if cached is not None:
        _EXPLORE_CACHE.move_to_end(cache_key)
        return cached
    fields = pd.DataFrame(
        [supplemental.lgu_fields(panels, year, key) for key in agenda[KEY].itertuples(index=False, name=None)],
        index=agenda.index, dtype=object,
    )
    enriched = agenda.join(fields)
    _EXPLORE_CACHE[cache_key] = enriched
    if len(_EXPLORE_CACHE) > 32:
        _EXPLORE_CACHE.popitem(last=False)
    return enriched
