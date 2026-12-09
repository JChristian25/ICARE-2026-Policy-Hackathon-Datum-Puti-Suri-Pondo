from copy import deepcopy
from hashlib import sha256
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import urlencode

import duckdb
import pyarrow.parquet as pq

from suri_pondo import national_budget as budget
from test_scalability_and_policy import call_json


API = "/api/national-budget"
MMSP_2024 = "fy2024-mmsp-phase1"
DPWH_2022 = "fy2022-mmfmp-dpwh"
MMDA_2022 = "fy2022-mmfmp-mmda"
MMSP_2026 = "fy2026-mmsp-phase1"
NSCR_2026 = "fy2026-nscr-system"
DPWH_PAP = "320101300001000"
MMDA_PAP = "310100300002000"
MMSP_PAP = "310102300004000"
NSCR_PAP = "310102300008000"
DPWH_ORDER = "SARO-BMB-A-22-0005313"
MMDA_ORDERS = {"SARO-NCR-22-0000541", "SARO-NCR-22-0000542", "SARO-NCR-22-0000543"}
DENOMINATOR = 49_182_088_000
AMOUNT_FIELDS = {"status", "centavos", "display_override", "reason", "unit_note"}
STAGE_FIELDS = {
    "stage_id", "stage_order", "stage_label", "fiscal_year", "funding_class", "scope_type", "scope_note", "amount",
    "document_date", "first_verified_public_date", "instrument_ref", "empowered_office", "what_it_proves",
    "what_remains_unknown", "verification_tier", "citations",
}
CITATION_FIELDS = {
    "issuer", "document_title", "fiscal_year", "section", "page_or_table", "url", "document_date",
    "first_verified_public_date", "as_of_date", "retrieved_at", "verification_tier",
}
SUMMARY_FIELDS = {
    "case_id", "fiscal_year", "project_title", "department_code", "department_name", "agency_code", "agency_name",
    "operating_unit_code", "operating_unit_name", "program_code_system", "program_code", "scoped_key",
    "headline_signal", "shift_category", "earliest_public_date", "earliest_public_note", "empowered_office",
    "proposed_amount", "enacted_programmed_amount", "verified_allotment_amount", "payment_evidence_amount",
    "verification_tier", "related_case_ids", "tags",
}


class NationalBudgetTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {"TATAG_PONDO_DATA_DIR": str(budget.ROOT)})
        env.start()
        self.addCleanup(env.stop)

    def get(self, path, expected_status=200, **query):
        status, _, body = call_json("GET", path, urlencode(query))
        self.assertEqual(status, expected_status, body)
        return body

    def case(self, case_id):
        return self.get(f"{API}/cases/{case_id}")

    def detail(self, department, program, year=2022, agency="001", expected_status=200):
        return self.get(f"{API}/discover/detail", expected_status, fiscal_year=year, department_code=department,
                        agency_code=agency, program_code=program)

    def assert_amount(self, value, status, centavos):
        self.assertEqual(set(value), AMOUNT_FIELDS)
        self.assertEqual((value["status"], value["centavos"]), (status, centavos))
        if centavos is not None:
            self.assertIs(type(value["centavos"]), int)
        if status == "unknown":
            self.assertTrue(value["reason"])

    def assert_case_contract(self, item):
        self.assertEqual(set(item), SUMMARY_FIELDS | set(budget.DETAIL_FIELDS))
        for key in ("proposed_amount", "enacted_programmed_amount", "verified_allotment_amount", "payment_evidence_amount"):
            self.assertEqual(set(item[key]), AMOUNT_FIELDS)
        for line_key in item["line_keys"]:
            self.assertEqual(set(line_key), {
                "appropriation_fy", "department_code", "agency_code", "operating_unit_code", "program_code_system",
                "program_code", "fund_code", "appropriation_type", "scoped_key",
            })
            self.assertTrue(line_key["scoped_key"].startswith(f"{item['scoped_key']}:"))
        self.assertEqual(len({key["scoped_key"] for key in item["line_keys"]}), len(item["line_keys"]))
        for stage in item["stages"]:
            self.assertEqual(set(stage), STAGE_FIELDS)
            self.assertEqual(set(stage["amount"]), AMOUNT_FIELDS)
            for citation in stage["citations"]:
                self.assertEqual(set(citation), CITATION_FIELDS)
        for event in item["legal_events"]:
            self.assertEqual(set(event), {
                "event_id", "event_date", "case_title", "docket_numbers", "status", "summary", "relevance_to_case",
                "citations",
            })
            for citation in event["citations"]:
                self.assertEqual(set(citation), CITATION_FIELDS)
        for item_key in ("structured_questions", "structured_requests"):
            for prompt in item[item_key]:
                self.assertEqual(set(prompt), {"id", "category", "text", "rationale", "authority", "custodian", "legal_basis"})
        for item in item["missing_evidence"]:
            self.assertEqual(set(item), {"id", "title", "custodian_office", "legal_basis", "why_needed"})

    def test_case_contract_filters_health_and_hidden_stress_fixture(self):
        result = self.get(f"{API}/cases")
        self.assertEqual(set(result), {"snapshot_version", "snapshot_sha256", "discovery_available", "count", "cases",
                                       "stress_fixture_available"})
        self.assertEqual(result["snapshot_sha256"], sha256((budget.ROOT / budget.REGISTER).read_bytes()).hexdigest())
        self.assertTrue(result["snapshot_version"])
        self.assertTrue(result["stress_fixture_available"])
        self.assertTrue(result["discovery_available"])
        self.assertEqual(result["count"], 5)
        self.assertEqual({item["case_id"] for item in result["cases"]},
                         {MMSP_2024, DPWH_2022, MMDA_2022, MMSP_2026, NSCR_2026})
        for item in result["cases"]:
            with self.subTest(case_id=item["case_id"]):
                self.assertEqual(set(item), SUMMARY_FIELDS)
                detail = self.case(item["case_id"])
                self.assert_case_contract(detail)
                self.assertEqual(item, {key: detail[key] for key in SUMMARY_FIELDS})
        filtered = self.get(f"{API}/cases", fiscal_year=2022, department_code="18", shift_category="programmed_cut",
                            q=" fLOOD ")
        self.assertEqual([item["case_id"] for item in filtered["cases"]], [DPWH_2022])
        self.assertEqual(self.get(f"{API}/cases", q="synthetic")["count"], 0)
        stress = self.case(budget.STRESS_ID)
        self.assert_case_contract(stress)
        self.assertIn("🧾", stress["project_title"])
        self.assertEqual({stage["amount"]["status"] for stage in stress["stages"]}, {"unknown", "documented", "modeled"})
        self.get(f"{API}/cases/not-a-case", 404)
        health = self.get("/api/health")
        self.assertEqual(health["national_budget_cases"], 5)
        self.assertTrue(health["discovery_available"])

    def test_curated_fy2022_case_identities_and_duplicate_saro_isolation(self):
        original = {case_id: self.case(case_id) for case_id in (DPWH_2022, MMDA_2022)}
        snapshot = json.loads((budget.ROOT / budget.REGISTER).read_bytes())
        snapshot["cases"].reverse()
        for case in snapshot["cases"]:
            case["stages"].reverse()
            for stage in list(case["stages"]):
                if stage["instrument_ref"] in {DPWH_ORDER, *MMDA_ORDERS}:
                    case["stages"].append(deepcopy(stage))
        with TemporaryDirectory() as temp, patch.dict(os.environ, {"TATAG_PONDO_DATA_DIR": temp}):
            register = Path(temp) / budget.REGISTER
            register.parent.mkdir()
            register.write_text(json.dumps(snapshot), encoding="utf-8")
            self.assertEqual(original, {case_id: self.case(case_id) for case_id in original})
        dpwh, mmda = original[DPWH_2022], original[MMDA_2022]
        self.assertEqual((dpwh["scoped_key"], mmda["scoped_key"]), (f"2022:18:001:{DPWH_PAP}", f"2022:36:001:{MMDA_PAP}"))
        self.assertEqual((dpwh["related_case_ids"], mmda["related_case_ids"]), ([MMDA_2022], [DPWH_2022]))
        self.assert_amount(dpwh["proposed_amount"], "documented", 250_000_000_000)
        self.assert_amount(dpwh["enacted_programmed_amount"], "documented", 10_000_000_000)
        self.assert_amount(dpwh["verified_allotment_amount"], "documented", 91_500_000_000)
        self.assert_amount(mmda["proposed_amount"], "documented", 71_452_100_000)
        self.assert_amount(mmda["enacted_programmed_amount"], "documented", 71_452_100_000)
        self.assert_amount(mmda["verified_allotment_amount"], "documented", 71_452_100_000)
        for case, expected_orders in ((dpwh, {DPWH_ORDER}), (mmda, MMDA_ORDERS)):
            self.assert_amount(case["payment_evidence_amount"], "unknown", None)
            orders = [stage for stage in case["stages"] if stage["stage_id"].startswith("saro-")]
            self.assertEqual({stage["instrument_ref"] for stage in orders}, expected_orders)
            self.assertEqual(len(orders), len(expected_orders))
            self.assertTrue(all(stage["verification_tier"] == "primary_listing_verified" for stage in orders))
            self.assertEqual(sum(stage["amount"]["centavos"] for stage in orders),
                             case["verified_allotment_amount"]["centavos"])
        dpwh_stages = {stage["stage_id"]: stage for stage in dpwh["stages"]}
        self.assertIn("Charging appropriation", dpwh_stages[f"saro-{DPWH_ORDER.lower()}"]["what_remains_unknown"])
        self.assert_amount(dpwh_stages["nca-receipts"]["amount"], "documented", 165_018_106_949)
        self.assertIn("Safe Philippines Phase I", " ".join(mmda["identity_warnings"]))
        self.assertIn("14/001", " ".join(mmda["identity_warnings"]))

    def test_fy2022_wrong_agency_weak_join_control_and_scoped_asgi_results(self):
        gaa_path, comparison_path = str(budget.ROOT / budget.GAA), str(budget.ROOT / budget.COMPARISON)
        with duckdb.connect(config={"threads": 2}) as db:
            weak = db.execute(
                "SELECT DISTINCT g.department_code FROM read_parquet(?) AS c JOIN read_parquet(?) AS g "
                "USING (fiscal_year, agency_code, prexc_fpap_id) WHERE c.fiscal_year = 2022 "
                "AND c.department_code = '14' AND c.agency_code = '001' AND c.prexc_fpap_id = ? "
                "AND g.is_line_item = 1 ORDER BY 1",
                [comparison_path, gaa_path, MMDA_PAP],
            ).fetchall()
        self.assertEqual(weak, [("14",), ("36",)])  # The weak join admits the wrong agency's money rows.
        findings = self.get(f"{API}/discover", fiscal_year=2022, q=MMDA_PAP)
        self.assertTrue(findings["available"])
        self.assertEqual(findings["available_years"], list(range(2020, 2027)))
        self.assertIn("36", {dept["code"] for dept in findings["departments"]})
        rows = {row["department_code"]: row for row in findings["rows"]}
        self.assertEqual(rows["14"]["description"], "Safe Philippines Phase I")
        self.assertEqual(rows["14"]["gaa_leaf_php"], 0)
        self.assertIsNone(rows["14"]["curated_case_id"])
        self.assertIsNone(rows["14"]["nep_php"])
        self.assertIsNone(rows["14"]["gaa_programmed_php"])
        self.assertIsNone(rows["14"]["delta_php"])
        self.assertIn("differs from scoped GAA leaves", rows["14"]["rollup_warning"])
        self.assertEqual(rows["36"]["gaa_leaf_php"], 714_521_000)
        self.assertEqual(rows["36"]["curated_case_id"], MMDA_2022)
        self.assertIsNone(rows["36"]["nep_php"])
        self.assertEqual(self.get(f"{API}/discover", fiscal_year=2022, q=MMDA_PAP, only_cuts=True)["total"], 0)
        dpwh, mmda, dilg = self.detail("18", DPWH_PAP), self.detail("36", MMDA_PAP), self.detail("14", MMDA_PAP)
        self.assertEqual([row["gaa_row_id"] for row in dpwh["gaa_leaf_rows"]], [1655012, 1655013])
        self.assertEqual([row["gaa_row_id"] for row in mmda["gaa_leaf_rows"]], [1708279, 1708280, 1708281])
        self.assertEqual((dpwh["total_leaf_php"], mmda["total_leaf_php"], dilg["total_leaf_php"]),
                         (100_000_000, 714_521_000, 0))
        self.assertEqual((dpwh["curated_case_id"], mmda["curated_case_id"], dilg["curated_case_id"]),
                         (DPWH_2022, MMDA_2022, None))
        self.assertEqual(dpwh["comparison"]["delta_php"], -2_400_000_000)
        self.assertIsNone(mmda["comparison"])
        self.assertIsNone(dilg["comparison"]["nep_php"])
        self.assertIsNone(dilg["comparison"]["gaa_programmed_php"])
        self.assertIn("withheld", dilg["caveat"])
        self.assertEqual(mmda["structural_zero_count"], 0)
        for pap in ("310100300001000", "310100300003000"):
            sibling = self.detail("36", pap)
            self.assertEqual((sibling["total_leaf_php"], sibling["structural_zero_count"]), (0, 1))
        self.detail("18", DPWH_PAP, agency="002", expected_status=404)
        self.detail("", MMDA_PAP, expected_status=404)

    def test_discovery_results_survive_parquet_row_reversal(self):
        baseline = [self.detail(dep, pap) for dep, pap in (("18", DPWH_PAP), ("36", MMDA_PAP), ("14", MMDA_PAP))]
        with TemporaryDirectory() as temp, duckdb.connect(config={"threads": 2}) as db:
            root = Path(temp)
            (root / budget.OPEN_BUDGET).mkdir(parents=True)
            for source in (budget.GAA, budget.COMPARISON):
                original = str(budget.ROOT / source)
                table = db.sql(
                    "SELECT * FROM read_parquet(?) WHERE fiscal_year = 2022 AND prexc_fpap_id IN (?, ?) "
                    "ORDER BY department_code DESC, prexc_fpap_id DESC, description DESC",
                    params=[original, DPWH_PAP, MMDA_PAP],
                ).to_arrow_table()
                pq.write_table(table.take(list(reversed(range(table.num_rows)))), root / source)
            with patch.dict(os.environ, {"TATAG_PONDO_DATA_DIR": temp}):
                self.assertEqual(baseline, [self.detail(dep, pap) for dep, pap in
                                            (("18", DPWH_PAP), ("36", MMDA_PAP), ("14", MMDA_PAP))])
                rows = self.get(f"{API}/discover", fiscal_year=2022, department_code="36", q=MMDA_PAP)["rows"]
                self.assertEqual([(row["curated_case_id"], row["gaa_leaf_php"]) for row in rows], [(MMDA_2022, 714_521_000)])

    def test_fy2024_contract_year_conflict_does_not_supply_fy2022_payment_or_leaf_identity(self):
        contracts = budget.ROOT / "BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet"
        flood = budget.ROOT / "BetterGov/Flood_Control/bettergov_flood_control_projects.parquet"
        with duckdb.connect(config={"threads": 2}) as db:
            weak, = db.execute(
                "SELECT DISTINCT f.fiscal_year, d.fiscal_year FROM read_parquet(?) f JOIN read_parquet(?) d "
                "USING (contract_id) WHERE contract_id = '24IF0023'", [str(flood), str(contracts)],
            ).fetchall()
        self.assertEqual(weak, (2022, 2024))
        dpwh = self.case(DPWH_2022)
        self.assertIn("24IF0023", " ".join(dpwh["identity_warnings"]))
        self.assertTrue(all(key["appropriation_fy"] == 2022 for key in dpwh["line_keys"]))
        self.assertNotIn("24IF0023", {stage["instrument_ref"] for stage in dpwh["stages"]})
        self.assert_amount(dpwh["payment_evidence_amount"], "unknown", None)
        self.assertIsNone(self.detail("18", DPWH_PAP, year=2024)["curated_case_id"])
        self.detail("18", "24IF0023", expected_status=404)

    def test_fy2024_subway_zero_shared_orders_and_dated_legal_evidence(self):
        item = self.case(MMSP_2024)
        self.assertEqual(item["earliest_public_date"], "2023-12-23")
        self.assertEqual(item["scoped_key"], f"2024:38:001:{MMSP_PAP}")
        self.assert_amount(item["proposed_amount"], "documented", 6_837_441_800_000)
        self.assert_amount(item["enacted_programmed_amount"], "documented", 0)
        self.assert_amount(item["verified_allotment_amount"], "unknown", None)
        self.assert_amount(item["payment_evidence_amount"], "unknown", None)
        stages = {stage["stage_id"]: stage for stage in item["stages"]}
        self.assertEqual(stages["nep"]["document_date"], "2023-08-02")
        self.assertEqual(stages["bicam"]["document_date"], "2023-12-11")
        self.assertEqual(stages["gaa"]["document_date"], "2023-12-20")
        self.assertEqual(stages["gaa"]["first_verified_public_date"], "2023-12-23")
        self.assertEqual(stages["sfap-pool"]["scope_type"], "shared_pool")
        self.assert_amount(stages["sfap-pool"]["amount"], "unknown", None)
        self.assertIn("₱178,805,063,000", stages["sfap-pool"]["amount"]["reason"])
        orders = {stage["instrument_ref"]: stage for stage in stages.values() if stage["scope_type"] == "multi_project_order"}
        self.assertEqual({number: stage["amount"]["centavos"] for number, stage in orders.items()},
                         {"SARO-BMB-A-24-0004290": 1_682_450_300_000, "SARO-BMB-A-24-0008131": 385_455_983_300,
                          "SARO-BMB-A-24-0015538": 875_515_865_300})
        self.assertTrue(all(stage["verification_tier"] == "primary_listing_verified" for stage in orders.values()))
        self.assertIn("₱15.74B", orders["SARO-BMB-A-24-0004290"]["what_it_proves"])
        self.assert_amount(stages["annual-reconciliation"]["amount"], "documented", 1_735_390_000_000)
        self.assert_amount(stages["lender-drawdown"]["amount"], "documented", 1_477_000_000_000)
        self.assert_amount(stages["payment"]["amount"], "unknown", None)
        legal = {event["event_date"]: event for event in item["legal_events"]}
        self.assertEqual(set(legal), {"2025-12-03", "2026-10-07", "2026-11-04"})
        self.assertEqual(legal["2025-12-03"]["docket_numbers"], ["274778", "275405", "276233"])
        self.assertEqual(legal["2026-10-07"]["docket_numbers"], ["271059", "271347", "E-02472", "E-04036"])
        self.assertIn("2026-12-09", legal["2026-11-04"]["status"])
        derived = self.detail("38", MMSP_PAP, year=2024)
        self.assertEqual((derived["total_leaf_php"], derived["structural_zero_count"]), (0, 0))
        self.assertEqual([row["gaa_row_id"] for row in derived["gaa_leaf_rows"]], [3043572, 3043573])

    def test_discover_paging_filtering_and_rollup_warning(self):
        result = self.get(f"{API}/discover", fiscal_year=2024, department_code="38", only_cuts=True, page_size=1)
        next_page = self.get(f"{API}/discover", fiscal_year=2024, department_code="38", only_cuts=True, page_size=1, page=2)
        self.assertGreater(result["total"], 1)
        self.assertEqual(next_page["total"], result["total"])
        self.assertNotEqual(result["rows"][0]["scoped_key"], next_page["rows"][0]["scoped_key"])
        self.assertLessEqual(result["rows"][0]["delta_php"], next_page["rows"][0]["delta_php"])
        filtered = self.get(f"{API}/discover", fiscal_year=2024, department_code="38", q=MMSP_PAP, min_nep_php=68_374_418_001)
        self.assertEqual((filtered["total"], filtered["rows"]), (0, []))
        rail = self.get(f"{API}/discover", fiscal_year=2024, department_code="38", q=NSCR_PAP)["rows"][0]
        self.assertIn("§7", rail["rollup_warning"])
        self.assertEqual(rail["verification_tier"], "derived_lead")
        self.get(f"{API}/discover", 422, page_size=0)

    def test_discovery_unavailable_with_missing_or_partial_external_data(self):
        with TemporaryDirectory() as temp, patch.dict(os.environ, {"TATAG_PONDO_DATA_DIR": temp}):
            for present in (False, True):
                with self.subTest(one_parquet_present=present):
                    if present:
                        link = Path(temp) / budget.COMPARISON
                        link.parent.mkdir(parents=True)
                        link.symlink_to(budget.ROOT / budget.COMPARISON)
                    result = self.get(f"{API}/discover")
                    self.assertEqual((result["available"], result["total"], result["rows"]), (False, 0, []))
                    self.assertTrue(result["unavailable_reason"])
                    self.assertFalse(self.get(f"{API}/cases")["discovery_available"])
                    self.assertEqual(self.get(f"{API}/cases")["count"], 5)
                    self.assertFalse(self.get("/api/health")["discovery_available"])
                    self.detail("36", MMDA_PAP, expected_status=503)
                    self.get(f"{API}/rail-simulator")

    def test_rail_sensitivity_exact_pesos_and_same_slot_agenda_changes(self):
        materiality = [21_675_843_000, 38_736_907_000, 45_854_674_000, DENOMINATOR]
        reserve = [7_117_767_000, 28_793_610_000, 45_854_674_000, DENOMINATOR]
        expected_order = ["nscr-lp", "mmsp-lp", "nscr-gop", "mmsp-gop"]
        reserve_slots = [["nscr-gop"], ["nscr-lp", "nscr-gop"], expected_order[:3], expected_order]
        for policy, expected_totals in (("materiality", materiality), ("gop_reserve", reserve)):
            for slots in range(1, 5):
                with self.subTest(policy=policy, slots=slots):
                    result = self.get(f"{API}/rail-simulator", slots=slots, policy=policy)
                    self.assertEqual(result["denominator_php"], DENOMINATOR)
                    self.assertIs(type(result["selected_php"]), int)
                    self.assertEqual(result["selected_php"], expected_totals[slots-1])
                    self.assertEqual(result["selected_ids"], expected_order[:slots] if policy == "materiality" else reserve_slots[slots-1])
                    self.assertEqual(result["coverage_pct"], 100 * result["selected_php"] / DENOMINATOR)
                    self.assertEqual([row["slots"] for row in result["sensitivity"]], [1, 2, 3, 4])
                    self.assertEqual([row["materiality"]["selected_php"] for row in result["sensitivity"]], materiality)
                    self.assertEqual([row["gop_reserve"]["selected_php"] for row in result["sensitivity"]], reserve)
                    states = {component["component_id"]: component["agenda_change"] for component in result["components"]}
                    for code in expected_order:
                        expected = {(True, True): "Retained", (True, False): "Added",
                                    (False, True): "Deferred", (False, False): "Excluded"}[
                            code in result["selected_ids"], code in expected_order[:slots]]
                        self.assertEqual(states[code], expected)
        for query in ({"slots": 0}, {"slots": 5}, {"policy": "other"}):
            self.get(f"{API}/rail-simulator", 422, **query)

    def test_rail_exact_tie_is_stable_after_row_reversal(self):
        components = [
            {"component_id": "z-loan", "gaa_php": 1001, "funding_class": "loan_proceeds"},
            {"component_id": "a-loan", "gaa_php": 1001, "funding_class": "loan_proceeds"},
            {"component_id": "z-gop", "gaa_php": 1000, "funding_class": "gop_counterpart"},
            {"component_id": "a-gop", "gaa_php": 1000, "funding_class": "gop_counterpart"},
        ]
        for rows in (components, list(reversed(components))):
            self.assertEqual(budget.select_rail(rows, 1, "materiality")["selected_ids"], ["a-loan"])
            self.assertEqual(budget.select_rail(rows, 2, "gop_reserve")["selected_ids"], ["a-loan", "a-gop"])

    def test_rail_stage_funding_context_and_leaf_ids(self):
        body = self.get(f"{API}/rail-simulator")
        expected = {
            "nscr-lp": (NSCR_2026, NSCR_PAP, [4527029, 4527030], [67_145_270_000, 48_675_843_000, 28_675_843_000, 21_675_843_000]),
            "mmsp-lp": (MMSP_2026, MMSP_PAP, [4527024], [40_217_540_000, 34_061_064_000, 20_061_064_000, 17_061_064_000]),
            "nscr-gop": (NSCR_2026, NSCR_PAP, [4527028], [8_945_141_000, 8_945_141_000, 8_945_141_000, 7_117_767_000]),
            "mmsp-gop": (MMSP_2026, MMSP_PAP, [4527023], [5_155_414_000, 5_155_414_000, 5_155_414_000, 3_327_414_000]),
        }
        for component in body["components"]:
            case_id, pap, row_ids, values = expected[component["component_id"]]
            self.assertEqual((component["curated_case_id"], component["program_code"], component["gaa_row_ids"]),
                             (case_id, pap, row_ids))
            self.assertEqual([component[key] for key in ("nep_php", "house_php", "senate_php", "gaa_php")], values)
            self.assertEqual([stage["amount"]["centavos"] for stage in component["stages"]], [v*100 for v in values])
            exact_leaves = {leaf["gaa_row_id"]: leaf["amount_php"] for leaf in self.detail("38", pap, year=2026)["gaa_leaf_rows"]}
            for fund in component["gaa_breakdown"]:
                self.assertEqual(fund["amount_php"], exact_leaves[fund["gaa_row_id"]])
            self.assertEqual(sum(exact_leaves[row_id] for row_id in row_ids), component["gaa_php"])
        context = {row["stage_id"]: row for row in body["unprogrammed_context"]}
        self.assertEqual({key: row["amount"]["centavos"]//100 for key, row in context.items()},
                         {"sfap-pool": 97_305_671_000, "gop-veto": 35_769_481_000,
                          "saro-rail-announcement": 44_170_000_000, "saro-jica": 21_280_000_000,
                          "saro-adb": 22_880_000_000, "march-agency-report": 44_901_902_000})
        self.assertEqual(context["gop-veto"]["document_date"], "2026-01-05")
        self.assertEqual(context["saro-jica"]["scope_type"], "multi_project_order")
        self.assertEqual(context["saro-jica"]["document_date"], "2026-03-23")
        self.assertEqual(context["saro-jica"]["first_verified_public_date"], "2026-03-25")
        self.assertEqual(context["saro-adb"]["scope_type"], "project_specific")
        self.assertEqual(context["march-agency-report"]["scope_type"], "agency_level")
        self.assertTrue(body["missing_evidence"])

    def test_discovery_excludes_grand_total_headers_and_splits_colliding_departments(self):
        for sort in ("delta_asc",):
            findings = self.get(f"{API}/discover", fiscal_year=2024, sort=sort)
            paps = {row["program_code"] for row in findings["rows"]}
            self.assertNotIn("000000000000000", paps)
            self.assertNotIn("320101104029000", paps)
        cuts = self.get(f"{API}/discover", fiscal_year=2024, sort="delta_asc", only_cuts=True)
        cut_paps = {row["program_code"] for row in cuts["rows"]}
        self.assertNotIn("000000000000000", cut_paps)
        self.assertNotIn("320101104029000", cut_paps)

        by_nep = self.get(f"{API}/discover", fiscal_year=2024, sort="nep_desc")
        self.assertNotIn(
            ("01", "001", "310100100001000"),
            {(row["department_code"], row["agency_code"], row["program_code"]) for row in by_nep["rows"][:10]},
        )
        congress_row = self.get(f"{API}/discover", fiscal_year=2024, department_code="01", q="310100100001000")["rows"][0]
        self.assertIsNone(congress_row["nep_php"])
        self.assertIn("withheld", congress_row["rollup_warning"])

        depts = {dept["code"]: dept["name"] for dept in findings["departments"]}
        self.assertIn("01::Congress of the Philippines (CONGRESS)", depts)
        self.assertIn("01::New General Appropriations", depts)
        self.assertIn("04::Automatic Appropriations", depts)
        self.assertIn("04::Department of Agrarian Reform (DAR)", depts)

        dar = self.get(
            f"{API}/discover",
            fiscal_year=2024,
            department_code="04::Department of Agrarian Reform (DAR)",
            sort="gaa_desc",
        )
        self.assertGreater(dar["total"], 0)
        self.assertTrue(all(
            row["department_code"] == "04" and row["department_name"] == "Department of Agrarian Reform (DAR)"
            for row in dar["rows"]
        ))
        self.assertNotIn("401900000000000", {row["program_code"] for row in dar["rows"]})


if __name__ == "__main__":
    unittest.main()
