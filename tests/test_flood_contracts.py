import csv
import io
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch
import pandas as pd

from fastapi import HTTPException

from suri_pondo import flood_contracts, web
from suri_pondo.flood_contracts import FloodContracts, FloodQuery


class FloodContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fc = FloodContracts()

    def setUp(self):
        web.app.state.flood_contracts = self.fc
        self.req = SimpleNamespace(app=web.app)

    def test_portfolio_audit_and_dpwh_join_counts(self):
        audit = self.fc.portfolio_audit
        self.assertEqual(audit["flood_rows"], 9855)
        self.assertEqual(audit["distinct_contracts"], 9698)
        self.assertEqual(audit["dpwh_matched_contracts"], 9698)
        self.assertEqual(audit["dpwh_total_rows"], 248220)
        self.assertEqual(audit["dpwh_nonzero_paid"], 0)
        self.assertEqual(audit["flood_valid_coords"], 0)
        self.assertEqual(audit["dpwh_valid_coords"], 9698)
        self.assertEqual(audit["one_day_diff_rows"], 4269)
        self.assertEqual(audit["flood_snapshot_date"], "2025-08-04")
        self.assertEqual(audit["dpwh_snapshot_date"], "2025-11-29")

    def test_pilot_screening_and_threshold_sensitivity(self):
        payload = self.fc.list_payload(FloodQuery())
        s = payload["summary"]
        self.assertEqual(s["total_contracts"], 9646)
        self.assertEqual(s["schedule_eligible"], 9639)
        self.assertEqual(s["schedule_unassessable"], 7)
        self.assertEqual(s["schedule_flagged"], 508)
        self.assertEqual(s["price_eligible"], 9498)
        self.assertEqual(s["price_flagged"], 92)
        self.assertEqual(s["price_unassessable"], 148)
        self.assertEqual(s["flagged_any"], 599)
        self.assertEqual(s["flagged_both"], 1)
        self.assertEqual(s["flagged_schedule_only"], 507)
        self.assertEqual(s["flagged_price_only"], 91)
        cohort = s["cohort_breakdown"]
        self.assertEqual(cohort, {"schedule_only": 507, "price_only": 91, "both": 1,
                                  "unassessable_only": 148, "assessed_outside_rules": 8899,
                                  "total_contracts": 9646})
        self.assertEqual(sum(count for name, count in cohort.items() if name != "total_contracts"), 9646)

        sensitivity = {row["days"]: row["schedule_flagged"] for row in s["threshold_sensitivity"]}
        self.assertEqual(sensitivity, {30: 892, 60: 686, 90: 508})

        s30 = self.fc.list_payload(FloodQuery(threshold_days=30))["summary"]
        self.assertEqual(s30["schedule_flagged"], 892)
        s60 = self.fc.list_payload(FloodQuery(threshold_days=60))["summary"]
        self.assertEqual(s60["schedule_flagged"], 686)

    def test_capiz_pilot_office_and_22gp0062_dossier(self):
        office = "Capiz 2nd District Engineering Office"
        payload = self.fc.list_payload(FloodQuery(office=office, reason="flagged"))
        self.assertEqual(payload["summary"]["total_contracts"], 15)
        self.assertEqual(payload["summary"]["flagged_any"], 2)
        self.assertEqual(payload["total"], 2)
        by_id = {row["contract_id"]: row for row in payload["rows"]}
        self.assertEqual(set(by_id), {"22GP0056", "22GP0062"})
        self.assertEqual(by_id["22GP0056"]["max_variance_days"], 122)
        self.assertEqual(by_id["22GP0056"]["signal"], "Schedule variance")

        dossier = flood_contracts.get_flood_contract_dossier(self.req, "22gp0062")
        self.assertEqual(dossier["signal"], "Both rules")
        self.assertEqual(dossier["schedule"]["target_date"], "2023-10-15")
        self.assertEqual(dossier["schedule"]["actual_date"], "2024-02-08")
        self.assertEqual(dossier["schedule"]["max_variance_days"], 116)
        self.assertAlmostEqual(dossier["price"]["award_ratio_pct"], 102.368216, places=4)
        self.assertAlmostEqual(dossier["price"]["peer_fence_pct"], 100.772707, places=4)
        self.assertEqual(dossier["price"]["peer_count"], 6152)
        self.assertEqual(dossier["office_context"]["total_contracts"], 15)
        self.assertEqual(dossier["office_context"]["flagged_contracts"], 2)
        self.assertEqual(dossier["contract"]["amount_paid_php"], 0)
        self.assertEqual(dossier["contract"]["has_valid_coords"], 0)
        self.assertEqual(dossier["contract"]["has_valid_coords_dpwh"], 1)
        payment = {
            "value_php": None, "status": "source_unusable", "reason_code": "DPWH_PAID_ALL_ZERO",
            "label": "Payment data unavailable",
            "detail": "This DPWH snapshot provides no usable payment amounts (raw amount_paid_php is unpopulated across all 248,220 rows).",
        }
        self.assertEqual(dossier["payment"], payment)
        self.assertEqual(by_id["22GP0062"]["payment"], payment)
        self.assertEqual(dossier["schedule_check"], {"flagged": True, "status": "eligible", "reason": None})
        self.assertEqual(by_id["22GP0062"]["price_check"], dossier["price_check"])
        self.assertTrue(any(caveat.startswith("Payment data unavailable:") for caveat in dossier["caveats"]))
        self.assertNotIn("₱0", " ".join(dossier["caveats"]))
        self.assertIn("above the posted", dossier["review_questions"][1])

    def test_price_question_at_or_below_abc_asks_about_peers(self):
        contract_id = "22GP0062"
        frame = self.fc.contracts.copy()
        selector = frame["contract_id"].eq(contract_id)
        frame.loc[selector, "peer_fence"] = 0.98
        for ratio in (0.99, 1.0):
            with self.subTest(ratio=ratio):
                frame.loc[selector, "award_to_abc"] = ratio
                with patch.dict(self.fc._dataset, {"contracts": frame}):
                    dossier = self.fc.dossier(contract_id)
                self.assertTrue(dossier["price_check"]["flagged"])
                self.assertIn("relative to peer contracts", " ".join(dossier["review_questions"]))
                self.assertNotIn("above the posted", " ".join(dossier["review_questions"]))

    def test_contract_and_portfolio_costs_include_all_pilot_components(self):
        queue = self.fc.list_payload(FloodQuery(q="21K00294"))
        self.assertEqual(queue["rows"][0]["contract_cost"], 85_228_745.40)
        self.assertEqual(round(queue["summary"]["total_flagged_cost"], 2), 25_735_890_474.07)
        exported = self.fc.export_frame(FloodQuery(reason="flagged")).set_index("Contract ID")
        for cid, expected in [("21K00294", 85_228_745.40), ("21K00295", 84_259_219.84)]:
            dossier = self.fc.dossier(cid)
            self.assertEqual(round(sum(c["contract_cost"] for c in dossier["components"]), 2), expected)
            self.assertEqual(dossier["contract"]["contract_cost"], expected)
            self.assertEqual(exported.loc[cid, "Contract cost (PHP)"], expected)
            self.assertFalse(dossier["price"]["eligible"])

    def test_unassessable_exclusions_keep_blank_metrics_and_reasons(self):
        ongoing = self.fc.dossier("24GH0043")
        self.assertFalse(ongoing["schedule"]["eligible"])
        self.assertIsNone(ongoing["schedule"]["max_variance_days"])
        self.assertIn("On-Going", ongoing["schedule"]["ineligible_reason"])
        expected = {"flagged": None, "status": "unavailable", "reason": ongoing["schedule"]["ineligible_reason"]}
        self.assertEqual(ongoing["schedule_check"], expected)
        rows = self.fc.list_payload(FloodQuery(q="24GH0043", reason="all"))["rows"]
        self.assertEqual(rows[0]["schedule_check"], expected)

        multi = self.fc.dossier("19I00115")
        self.assertFalse(multi["price"]["eligible"])
        self.assertIsNone(multi["price"]["award_ratio_pct"])
        self.assertIn("3 flood source rows", multi["price"]["ineligible_reason"])
        self.assertIsNone(multi["price_check"]["flagged"])
        self.assertEqual(multi["price_check"]["status"], "unavailable")

        low_peer = self.fc.dossier("21GF0125")
        self.assertFalse(low_peer["price"]["eligible"])
        self.assertIsNone(low_peer["price"]["peer_fence_pct"])
        self.assertIn("minimum 30 required", low_peer["price"]["ineligible_reason"])

    def test_csv_export_unknown_404_and_get_only_routes(self):
        resp = flood_contracts.export_flood_contracts(
            self.req, FloodQuery(office="Capiz 2nd District Engineering Office", reason="flagged")
        )
        rows = list(csv.DictReader(io.StringIO(resp.body.decode("utf-8-sig"))))
        self.assertEqual(len(rows), 2)
        self.assertEqual({r["Contract ID"] for r in rows}, {"22GP0056", "22GP0062"})
        self.assertIn("Award / ABC (%)", rows[0])

        with self.assertRaises(HTTPException) as ctx:
            self.fc.dossier("DOES-NOT-EXIST")
        self.assertEqual(ctx.exception.status_code, 404)

        methods = {
            method
            for route in flood_contracts.router.routes
            for method in (route.methods or ())
        }
        self.assertEqual(methods, {"GET"})

    def test_export_preserves_unavailable_flags_and_reasons(self):
        response = flood_contracts.export_flood_contracts(self.req, FloodQuery(reason="all"))
        rows = list(csv.DictReader(io.StringIO(response.body.decode("utf-8-sig"))))
        for flag, rule, count in (("Schedule review (>90d)", "Schedule", 7), ("Price review", "Price", 148)):
            unavailable = [r for r in rows if r[flag] == ""]
            self.assertEqual(len(unavailable), count)
            self.assertTrue(all(r[rule + " eligible"] == "False" and r[rule + " exclusion"] for r in unavailable))
            self.assertTrue(any(r[flag] == "False" and r[rule + " eligible"] == "True" for r in rows))

    def test_all_component_work_types_find_the_same_contract(self):
        cid = "21FA0059"
        types = {r["typeof_work"] for r in self.fc.dossier(cid)["components"]}
        self.assertEqual(len(types), 2)
        for kind in types:
            filtered, meta = self.fc.matching(FloodQuery(reason="all", typeof_work=kind, q=cid))
            self.assertIn(kind, meta["options"]["work_types"])
            self.assertEqual(filtered["contract_id"].tolist(), [cid])
            self.assertIn(kind, filtered.iloc[0]["typeof_work"])

    def test_conflicting_dpwh_records_are_excluded_in_both_orders(self):
        cid = "22GP0062"
        unaffected = "22GP0056"
        filters = [("contract_id", "in", [cid, unaffected])]
        with TemporaryDirectory() as tmp:
            flood, dpwh = Path(tmp) / "flood.parquet", Path(tmp) / "dpwh.parquet"
            pd.read_parquet(self.fc.flood_file, filters=filters).to_parquet(flood)
            actual = pd.read_parquet(self.fc.dpwh_file, filters=filters)
            conflict = actual.loc[actual["contract_id"] == cid].assign(status="On-Going")
            for order in ([actual, conflict], [conflict, actual]):
                pd.concat(order, ignore_index=True).to_parquet(dpwh)
                data = FloodContracts(flood, dpwh)
                result = data.dossier(cid)
                self.assertEqual(data.portfolio_audit["dpwh_ambiguous_ids"], [cid])
                self.assertEqual(data.dossier(unaffected)["schedule"]["max_variance_days"], 122)
                for rule in ("schedule", "price"):
                    self.assertFalse(result[rule]["eligible"])
                    self.assertIn("Multiple DPWH records", result[rule]["ineligible_reason"])


if __name__ == "__main__":
    unittest.main()
