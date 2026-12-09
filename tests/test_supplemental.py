import asyncio
from collections import Counter
from decimal import Decimal
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import urlencode

import pyarrow.parquet as pq

from scripts.acquire_supplemental_data import FUNDING_STATUS, award_rows, classify
from suri_pondo import web
from suri_pondo.flood_contracts import shared_flood_contracts
from suri_pondo.panels import AMOUNTS, KEY, MEETS, Panels
from suri_pondo.supplemental import (
    EXTERNAL, PER_RESIDENT, RANK_BASES, Supplemental, explore_frame, per_resident, shared_supplemental,
)


class SupplementalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panels = Panels()
        cls.supplemental = shared_supplemental()

    def setUp(self):
        web.app.state.panels = self.panels
        web.app.state.flood_contracts = shared_flood_contracts()

    def get(self, path, params=(), expected=200):
        # Call the actual ASGI entry point so query parsing and JSON serialization are exercised.
        async def request():
            messages = []

            async def receive():
                return {"type": "http.request", "body": b"", "more_body": False}

            async def send(message):
                messages.append(message)

            await web.app({
                "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "GET",
                "scheme": "http", "path": path, "root_path": "", "headers": [],
                "query_string": urlencode(params, doseq=True).encode(),
                "client": ("127.0.0.1", 20000), "server": ("localhost", 80),
            }, receive, send)
            return messages

        start, *body = asyncio.run(request())
        content = b"".join(message.get("body", b"") for message in body)
        self.assertEqual(start["status"], expected, content[:500])
        return json.loads(content)

    def case(self, year, lgu):
        rows = self.panels.agendas[year]
        return rows.loc[rows["LGU NAME"].eq(lgu), "case_id"].item()

    def test_population_crosswalk_controls_and_missing(self):
        snapshot = self.supplemental.populations
        keys = set().union(*(index.keys() for index in self.panels.index["LDRRMF"].values()))
        self.assertEqual(set(snapshot), keys)
        city = snapshot["Region VII", "Cebu", "Cebu City", "City"]
        province = snapshot["Region VII", "Cebu", "Cebu", "Province"]
        ilocos = snapshot["Region I", "Ilocos Norte", "Ilocos Norte", "Province"]
        self.assertEqual((city["population"], province["population"], ilocos["population"]),
                         (965332, 3400522, 618850))
        self.assertEqual((city["psgc"], province["psgc"]), ("0730600000", "0702200000"))
        self.assertNotEqual(city["boundary_id"], province["boundary_id"])
        for row in snapshot.values():
            if row["psgc"]:
                self.assertRegex(row["psgc"], r"^\d{10}$")
                self.assertGreater(row["population"], 0)
                self.assertIn(row["boundary_id"], self.supplemental.boundaries)
            else:
                self.assertIsNone(row["population"])
        psgc = {r["psgc"] for key, r in snapshot.items() if key[1:] == ("Siquijor", "Siquijor", "Province")}
        self.assertEqual(psgc, {"1806100000"})
        unmatched = ("NCR", "Metro Manila", "Pateros", "City")
        self.assertIsNone(snapshot[unmatched]["psgc"])

    def test_per_resident_decimal_and_vintage(self):
        app, spent, population = Decimal("100.02"), Decimal("20.01"), 3
        self.assertEqual(per_resident(app, spent, population),
                         (Decimal("26.67"), Decimal("33.34"), Decimal("6.67")))
        for missing in (None, 0):
            self.assertEqual(per_resident(app, spent, missing), (None, None, None))
        for year, vintage in ((2024, "same_year"), (2025, "cross_vintage")):
            case_id = self.case(year, "Boliney")
            _, *key = json.loads(case_id)
            filing, _ = self.panels.filing(year, tuple(key))
            fields = self.supplemental.lgu_fields(self.panels, year, tuple(key))
            expected = per_resident(filing[AMOUNTS[0]], filing[AMOUNTS[1]], fields["population"])
            self.assertEqual(tuple(fields[field] for field in PER_RESIDENT), expected)
            self.assertTrue(all(isinstance(fields[field], Decimal) for field in PER_RESIDENT))
            brief = self.get("/api/brief", {"id": case_id})
            self.assertEqual(brief["population_context"]["vintage_match"], vintage)
            self.assertEqual(brief["population_context"]["gap_per_resident_php"], float(expected[0]))
            self.assertEqual(brief["population_context"]["reference_year"], 2024)

        missing = Supplemental(root=Path("/nonexistent-supplemental-snapshot"))
        _, *key = json.loads(self.case(2024, "Boliney"))
        fields = missing.lgu_fields(self.panels, 2024, tuple(key))
        self.assertIsNone(fields["population"])
        self.assertEqual(fields["population_vintage"], "unavailable")
        self.assertIsNone(fields[PER_RESIDENT[0]])

    def test_overview_and_agenda_scope_scenario_and_sort(self):
        overview = self.get("/api/overview")
        self.assertEqual((overview["baseline"], overview["assessable"], overview["unable"]), (213, 1686, 37))
        self.assertAlmostEqual(overview["gap"], 11072425110.95, places=2)
        self.assertEqual(set(overview["top_cases_by_basis"]), set(RANK_BASES))
        for basis, rows in overview["top_cases_by_basis"].items():
            self.assertEqual(len(rows), 6)
            self.assertTrue(all(row["Result"] == MEETS and {"psgc", "boundary_id", "Reason"}.issubset(row)
                                for row in rows))
            rank_values = [row[RANK_BASES[basis]] for row in rows]
            self.assertEqual(rank_values, sorted(rank_values, reverse=True))
        params = {"threshold": 60, "sort": "Gap per resident (PHP)", "page_size": 10}
        first = self.get("/api/agenda", params)
        second = self.get("/api/agenda", {**params, "page": 2})
        self.assertEqual(first["baseline_counts"]["meets"], 213)
        self.assertEqual(first["counts"]["meets"], 321)
        self.assertEqual(first["total"], 321)
        self.assertTrue(first["is_scenario"])
        self.assertEqual(first["rows"] + second["rows"],
                         self.get("/api/agenda", {**params, "page_size": 20})["rows"])
        first_twenty = first["rows"] + second["rows"]
        self.assertTrue(all(row["scenario_meets"] is True for row in first_twenty))
        per_resident_values = [row[PER_RESIDENT[0]] for row in first_twenty]
        self.assertEqual(per_resident_values, sorted(per_resident_values, reverse=True))
        scoped = {"region": "CAR", "province": "Abra", "lgu_type": "Municipality", "threshold": 60}
        base = self.get("/api/agenda", scoped)
        empty = self.get("/api/agenda", {**scoped, "q": "no such lgu"})
        self.assertEqual(empty["counts"], base["counts"])
        self.assertEqual(empty["total"], 0)
        self.assertEqual(base["supplemental_coverage"]["population_total_in_scope"], 27)
        for field, value in (("page_size", 9), ("page_size", 101), ("threshold", 91), ("threshold", 9)):
            self.get("/api/agenda", {field: value}, expected=422)

    def test_threshold_uses_original_decimal_amounts(self):
        key = ("R", "P", "L", "Municipality")
        amount = Decimal("100")
        below = Decimal("59.99999999999999999")
        self.assertEqual(float(below), 60.0)
        rows = [{AMOUNTS[0]: amount, AMOUNTS[1]: value} for value in (below, Decimal("60"))]
        with patch.object(self.panels, "filing", side_effect=[(rows[0], ""), (rows[0], "")]):
            self.assertIs(self.panels.scenario_meets(2024, key, 60), True)
        with patch.object(self.panels, "filing", side_effect=[(rows[0], ""), (rows[1], "")]):
            self.assertIs(self.panels.scenario_meets(2024, key, 60), False)

    def test_map_scope_serialization_and_unmapped(self):
        result = self.get("/api/explore/map", {
            "region": "Region VII", "province": "Cebu", "lgu_type": "City",
            "layer": "gap_per_resident_php", "threshold": 60,
        })
        self.assertEqual((result["type"], result["layer"]), ("FeatureCollection", "gap_per_resident_php"))
        self.assertEqual(result["layer_meta"]["hazard_status"], "available")
        self.assertEqual(result["mapped_count"], len(result["features"]))
        feature = next(feature for feature in result["features"] if feature["properties"]["name"] == "Cebu City")
        props = feature["properties"]
        self.assertEqual((props["psgc"], props["population"], props["population_vintage"]),
                         ("0730600000", 965332, "same_year"))
        self.assertIsNotNone(props["hazard_flood_high_med_pct"])
        self.assertIs(props["scenario_meets"], True)
        self.assertIn(feature["geometry"]["type"], ("Polygon", "MultiPolygon"))
        self.assertEqual(feature["geometry"], json.loads(self.supplemental.boundaries[props["boundary_id"]]))
        national = self.get("/api/explore/map", {"layer": "hazard"})
        self.assertEqual(national["mapped_count"] + national["unmapped_count"], 1723)
        historical = self.get("/api/explore/map", {"layer": "hazard", "year": 2019, "region": "NCR"})
        self.assertTrue(any(row["name"] == "Pateros" for row in historical["unmapped_lgus"]))

    def test_compare_brief_and_validation(self):
        cases = [self.case(2024, "Cebu City"), self.case(2025, "Boliney")]
        result = self.get("/api/compare", {"id": cases})
        self.assertEqual([item["case_id"] for item in result["items"]], cases)
        self.assertTrue(result["mixed_types"])
        self.assertTrue(result["mixed_years"])
        cebu = result["items"][0]
        self.assertEqual(cebu["rank_positions"]["gap_php_rank"], 1)
        self.assertEqual(cebu["rank_positions"]["gap_php_total"], 213)
        self.assertEqual(set(cebu["rank_positions"]), {f"{basis}_{kind}" for basis in RANK_BASES
                                                       for kind in ("rank", "total")})
        brief = self.get("/api/brief", {"id": cases[0]})
        for field in ("fiscal_composition", "history_series", "population_context", "hazard_context",
                      "procurement_context", "structured_questions", "structured_requests"):
            self.assertEqual(cebu[field], brief[field])
        self.assertEqual(cebu["procurement_context"]["status"], "pilot_available")
        self.assertEqual(result["items"][1]["procurement_context"]["status"], "outside_pilot")
        self.get("/api/compare", {"id": cases[:1]}, expected=422)
        self.get("/api/compare", {"id": cases * 3}, expected=422)
        self.get("/api/compare", {"id": [cases[0], json.dumps(json.loads(cases[0]), separators=(",", ":"))]},
                 expected=422)
        self.get("/api/compare", {"id": [cases[0], "bad"]}, expected=404)

    def test_procurement_taxonomy_and_privacy(self):
        for title, expected in (
            ("Purchase of PDRRMO rescue and medical response kits", "verified_direct"),
            ("Construction of sea-wall and drainage", "related_context"),
            ("Civil service training", "ambiguous_or_general"),
        ):
            self.assertEqual(classify(title)[0], expected)
        with TemporaryDirectory() as directory:
            csv = Path(directory) / "agency.csv"
            csv.write_text("# Source note\n# Pilot export\n"
                           "reference_id,title,award_date,awardee_name,amount_php\n"
                           "00001,Rescue #1,2024-01-01,Juan Dela Cruz,10.01\n"
                           "00002,Drainage,2025-01-01,Example Corp.,9.00\n", encoding="utf-8")
            award, = award_rows(csv, {"sample"}, "sample")
        self.assertEqual(award["reference_id"], "00001")
        self.assertEqual(award["title"], "Rescue #1")
        self.assertEqual(award["award_amount_php"], Decimal("10.01"))
        self.assertIsNone(award["awardee_name"])
        self.assertEqual(award["funding_source_status"], FUNDING_STATUS)

        self.assertEqual(len(self.supplemental.procurement), 10)
        for entry in self.supplemental.procurement.values():
            self.assertEqual(entry["total_entity_awards"], sum(row["count"] for row in entry["categories"]))
            self.assertEqual(entry["total_entity_awards"],
                             sum(entry[f"{kind}_count"] for kind in ("direct", "related", "ambiguous_or_general")))
            awards = self.supplemental.awards.get(entry["agency_slug"], [])
            self.assertEqual(len(awards), entry["retained_count"])
            self.assertLessEqual(len(awards), 200)
            self.assertTrue(all(a["fiscal_year"] == 2024 and a["funding_source_status"] == FUNDING_STATUS
                                and a["match_strength"] in ("verified_direct", "related_context") for a in awards))

    def test_dpwh_cross_source_coverage_and_facts(self):
        table = pq.read_table(EXTERNAL / "derived/dpwh_cross_source.parquet")
        self.assertEqual(set(table.column_names), {"contract_id", "status", "latest_status", "latest_progress_pct",
                                                  "latest_budget_php", "source_url", "snapshot_date"})
        self.assertEqual(table.num_rows, 9646)
        contracts = self.supplemental.dpwh
        self.assertEqual(len(contracts), 9646)
        self.assertEqual(Counter(row["status"] for row in contracts.values()), {"matched": 9563, "ambiguous": 83})
        listing = self.get("/api/flood-contracts", {"reason": "all"})
        summary = listing["cross_source_summary"]
        self.assertEqual(summary["total"], listing["total"])
        self.assertEqual(summary["total"], sum(summary[k] for k in ("matched", "ambiguous", "unmatched")))
        matched = self.get("/api/flood-contracts/22GP0062")
        context = matched["cross_source_context"]
        self.assertEqual(context["status"], "matched")
        self.assertEqual(context["snapshot_date"], "2026-11-02")
        self.assertIn("Payment data unavailable", context["note"])
        self.assertTrue(matched["structured_questions"])
        self.assertTrue(matched["structured_requests"])
        ambiguous = self.get("/api/flood-contracts/21DO0055")["cross_source_context"]
        self.assertEqual(ambiguous["status"], "ambiguous")
        self.assertIsNone(ambiguous["latest_budget_php"])
        self.assertIsNone(ambiguous["source_url"])
        self.assertEqual(self.supplemental.cross_source_context("absent")["status"], "unmatched")

    def test_registry_lists_sources_and_live_coverage(self):
        result = self.get("/api/registry")
        self.assertEqual(set(result), {"primary_datasets", "supplemental_datasets", "join_summary", "formulas",
                                       "reproducibility", "organizer_disclosures"})
        datasets = result["primary_datasets"] + result["supplemental_datasets"]
        fields = {"id", "dataset_name", "category", "original_agency", "intermediary", "source_url",
                  "reference_year", "retrieval_date", "snapshot_version", "license_and_attribution", "sha256",
                  "fields_used", "join_methodology", "match_coverage", "known_limitations",
                  "reason_for_integration", "required_disclosure_or_approval", "status"}
        self.assertTrue(all(set(dataset) == fields for dataset in datasets))
        self.assertEqual(next(d for d in datasets if d["id"] == "hazards")["status"], "integrated")
        self.assertTrue(result["organizer_disclosures"]["required_for_hackathon"])
        self.assertTrue(result["reproducibility"]["offline_ready"])
        expected = self.supplemental.coverage(explore_frame(self.panels, 2024, self.supplemental))
        self.assertEqual(result["join_summary"]["population"]["by_year"]["2024"], expected)

    def test_noah_hazards_integration_and_degradation(self):
        lgu_tbl = pq.read_table(EXTERNAL / "derived/lgu_hazards.parquet")
        self.assertEqual(lgu_tbl.num_rows, 1722)
        hazards = self.supplemental.bundled_hazards
        self.assertEqual(len(hazards), 1722)
        covered_cnt = sum(1 for row in hazards.values() if row["flood_100yr_covered"])
        self.assertGreater(covered_cnt, 1650)

        for psgc, expected in (("0500501000", 9.93), ("0500516000", 7.84)):
            self.assertAlmostEqual(hazards[psgc]["flood_100yr_high_med_pct"], expected, places=2)
        for row in hazards.values():
            if row["flood_100yr_covered"]:
                self.assertLessEqual(row["flood_100yr_any_pct"], 100)
                self.assertLessEqual(
                    sum(row[f"flood_100yr_{level}_km2"] for level in ("high", "med", "low")),
                    row["lgu_area_km2"] * 1.00005 + 0.007,
                )

        # Uncovered provinces must stay explicitly uncovered (never imputed as 0%)
        for psgc in ("0607900000", "1806100000", "0906600000", "1907000000"):
            entry = hazards[psgc]
            self.assertFalse(entry["flood_100yr_covered"])
            self.assertIsNone(entry["flood_100yr_high_med_pct"])

        con_tbl = pq.read_table(EXTERNAL / "derived/flood_contract_hazards.parquet")
        self.assertEqual(con_tbl.num_rows, 9698)
        self.assertEqual(self.supplemental.contract_hazards["22GP0062"]["siting_class"], "Inside High/Med Flood Zone")

        cebu = self.get("/api/brief", {"id": self.case(2024, "Cebu City")})
        self.assertEqual(cebu["hazard_context"]["status"], "available")
        self.assertTrue(cebu["hazard_context"]["flood_100yr"]["covered"])
        self.assertGreater(cebu["hazard_context"]["flood_100yr"]["high_med_pct"], 0)

        boliney = self.get("/api/brief", {"id": self.case(2024, "Boliney")})
        self.assertEqual(boliney["hazard_context"]["status"], "available")
        self.assertFalse(boliney["hazard_context"]["storm_surge_ssa4"]["covered"])

        pilot = self.get("/api/flood-contracts/22GP0062")
        self.assertEqual(pilot["hazard_siting"]["status"], "available")
        self.assertEqual(pilot["hazard_siting"]["siting_class"], "Inside High/Med Flood Zone")

        outside_contract = self.get("/api/flood-contracts/21F00008")
        self.assertEqual(outside_contract["hazard_siting"]["siting_class"], "Outside 500m of Mapped Flood Zone")
        self.assertTrue(any(q["category"] == "Hazard siting" for q in outside_contract["structured_questions"]))

        with TemporaryDirectory() as empty_dir:
            empty_supp = Supplemental(root=Path(empty_dir))
            self.assertEqual(empty_supp.hazard_context("0730600000")["status"], "unavailable")
            self.assertEqual(empty_supp.contract_hazard_context("22GP0062")["status"], "unavailable")


if __name__ == "__main__":
    unittest.main()
