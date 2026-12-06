import csv
import io
import unittest
from types import SimpleNamespace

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

    def test_unassessable_exclusions_keep_blank_metrics_and_reasons(self):
        ongoing = self.fc.dossier("24GH0043")
        self.assertFalse(ongoing["schedule"]["eligible"])
        self.assertIsNone(ongoing["schedule"]["max_variance_days"])
        self.assertIn("On-Going", ongoing["schedule"]["ineligible_reason"])

        multi = self.fc.dossier("19I00115")
        self.assertFalse(multi["price"]["eligible"])
        self.assertIsNone(multi["price"]["award_ratio_pct"])
        self.assertIn("3 flood source rows", multi["price"]["ineligible_reason"])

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


if __name__ == "__main__":
    unittest.main()
