import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from suri_pondo.budget_flow import BudgetFlow, BudgetQuery, FiscalRecord, reconciliation


class BudgetFlowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.flow = BudgetFlow()

    def test_snapshot_reconciles_to_dbm_memo(self):
        for kind, count, total, unmapped in (
            ("Province", 83, 273_817_224_560, 1),
            ("City", 149, 274_103_597_953, 0),
            ("Municipality", 1491, 404_486_915_087, 0),
            ("Barangay", 41_986, 238_101_934_400, 74),
        ):
            with self.subTest(kind=kind):
                rows, _ = self.flow.matching(BudgetQuery(kind=kind))
                self.assertEqual(len(rows), count)
                self.assertEqual(sum(row["allotment"] for row in rows), total)
                self.assertEqual(sum(not row["mapped"] for row in rows), unmapped)
                self.assertEqual({row["status"] for row in rows}, {"Insufficient evidence"})

    def test_independent_city_and_namesake_barangays(self):
        rows, _ = self.flow.matching(BudgetQuery(kind="City", search="Angeles"))
        city, = rows
        self.assertEqual(city["geographic_province"], "")
        self.assertTrue(city["mapped"])
        rows, _ = self.flow.matching(BudgetQuery(
            kind="Barangay", province="Abra", locality="Boliney", search="Poblacion",
        ))
        barangay, = rows
        self.assertEqual(barangay["psgc"], "1400102007")
        features = self.flow.geometry(rows)
        self.assertEqual([item["id"] for item in features], [barangay["id"]])
        self.assertEqual(features[0]["properties"]["allotment"], 3_403_658)

    def test_reconciliation_preserves_zero_and_mismatches(self):
        def record(centavos):
            return FiscalRecord(centavos=centavos, date="2026-06-30", reference="Local ledger")
        for release, receipt, expected in (
            (None, None, "Missing release and receipt evidence"),
            (record(0), None, "Missing receipt evidence"),
            (None, record(0), "Missing release evidence"),
            (record(200), record(0), "Partial receipt"),
            (record(100), record(100), "Partial release"),
            (record(100), record(200), "Amount discrepancy"),
            (record(201), record(201), "Amount discrepancy"),
            (record(200), record(200), "Reconciled"),
        ):
            self.assertEqual(reconciliation(2, release, receipt), expected)

    def test_transfers_stay_outside_nta_totals_and_need_known_parties(self):
        sender, recipient = "Barangays-41", "Barangays-42"
        evidence = {"year": 2026, "transfers": [{
            "sender": sender, "recipient": recipient, "centavos": 1500, "date": "2026-06-30", "reference": "Voucher 1",
        }]}
        with TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            path.write_text(json.dumps(evidence))
            flow = BudgetFlow(evidence_path=path)
            for row_id in (sender, recipient):
                detail = flow.detail(row_id)
                self.assertEqual(len(detail["transfers"]), 1)
                self.assertEqual(detail["allotment"], self.flow.detail(row_id)["allotment"])
                self.assertEqual(detail["status"], "Insufficient evidence")
            evidence["transfers"][0]["recipient"] = "Unresolved"
            path.write_text(json.dumps(evidence))
            with self.assertRaisesRegex(ValueError, "unknown LGU IDs"):
                BudgetFlow(evidence_path=path).detail(sender)
