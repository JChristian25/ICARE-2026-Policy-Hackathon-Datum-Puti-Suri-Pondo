import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi import HTTPException
import pyarrow.parquet as pq

from analysis.build_budget_flow import build, publish_snapshot

from suri_pondo.budget_flow import BudgetFlow, BudgetQuery, FiscalRecord, list_budget, reconciliation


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

    def test_evidence_coverage_counts_filtered_records_beyond_first_page(self):
        def response(flow, query):
            request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(budget_flow=flow)))
            return list_budget(request, query)

        provinces = BudgetQuery(kind="Province")
        empty = {"total_records": 83, "with_release_evidence": 0, "with_receipt_evidence": 0,
                 "with_compliance_finding": 0, "has_supplemental_evidence": False}
        self.assertEqual(response(self.flow, provinces)["evidence_coverage"], empty)
        rows, _ = self.flow.matching(provinces)
        record = {"centavos": 0, "date": "2026-06-30", "reference": "Ledger"}
        finding = {"status": "Compliant", "reason": "Reconciled", "rule": "Test rule", "office": "Treasury",
                   "due": "2026-06-30", "reference": "Finding"}
        evidence = {"year": 2026, "lgu": {
            rows[-1]["id"]: {"release": record, "finding": finding},
            rows[-2]["id"]: {"receipt": record},
        }}
        with TemporaryDirectory() as directory:
            path = Path(directory) / "evidence.json"
            path.write_text(json.dumps(evidence))
            flow = BudgetFlow(evidence_path=path)
            result = response(flow, provinces)
            self.assertTrue(set(evidence["lgu"]).isdisjoint(row["id"] for row in result["rows"]))
            expected = empty | {"with_release_evidence": 1, "with_receipt_evidence": 1,
                                "with_compliance_finding": 1, "has_supplemental_evidence": True}
            self.assertEqual(result["evidence_coverage"], expected)
            compliant = response(flow, BudgetQuery(kind="Province", status="Compliant"))
            self.assertEqual(compliant["evidence_coverage"],
                             expected | {"total_records": 1, "with_receipt_evidence": 0})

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

    def test_burgos_region_selection_requires_a_single_municipality(self):
        q = BudgetQuery(kind="Barangay", region="Region I (Ilocos Region)")
        _, options = self.flow.matching(q)
        for province, count in (("Ilocos Norte", 11), ("Ilocos Sur", 26), ("La Union", 12), ("Pangasinan", 14)):
            label = f"Burgos ({province})"
            self.assertIn(label, options["localities"])
            rows, _ = self.flow.matching(q.model_copy(update={"locality": label}))
            self.assertEqual({row["province"] for row in rows}, {province})
            self.assertEqual(len(rows), count)
            self.assertEqual({f["id"] for f in self.flow.geometry(rows)}, {r["id"] for r in rows})
        with self.assertRaises(HTTPException) as error:
            self.flow.matching(q.model_copy(update={"locality": "Burgos"}))
        self.assertEqual(error.exception.status_code, 422)

    def test_reconciliation_needs_comparable_cutoffs(self):
        march = FiscalRecord(centavos=0, date="2026-03-31", reference="March ledger")
        december = FiscalRecord(centavos=200, date="2026-12-31", reference="December ledger")
        self.assertIn("Different statement dates", reconciliation(2, march, december))
        self.assertEqual(reconciliation(1, march, december), "Amount discrepancy")

    def test_rebuild_publishes_pairs_and_keeps_readers_on_one_generation(self):
        def pair(version):
            return ([{"id": "one", "version": version}], [{"id": "one", "version": version}])

        with TemporaryDirectory() as tmp:
            output = Path(tmp) / "nta"
            publish_snapshot(output, *pair(1))
            original = BudgetFlow(output)
            self.assertEqual(original.rows["one"]["version"], 1)
            publish_snapshot(output, *pair(2))
            current = BudgetFlow(output)
            self.assertEqual(current.rows["one"]["version"], 2)
            self.assertEqual(pq.read_table(original.snapshot / "boundaries.parquet")["version"][0].as_py(), 1)
            self.assertEqual(pq.read_table(current.snapshot / "boundaries.parquet")["version"][0].as_py(), 2)
            with patch("analysis.build_budget_flow.pq.write_table", side_effect=[None, OSError("interrupted")]):
                with self.assertRaises(OSError):
                    publish_snapshot(output, *pair(3))
            self.assertEqual(BudgetFlow(output).snapshot, current.snapshot)
            publish_snapshot(output, *pair(2))
            self.assertEqual(BudgetFlow(output).snapshot, current.snapshot)

    def test_changed_archive_fails_before_publication(self):
        with TemporaryDirectory() as tmp:
            workbook = Path(tmp) / "workbook"
            workbook.write_bytes(b"")
            archive = Path(tmp) / "partial.zip"
            archive.write_bytes(b"partial")
            output = Path(tmp) / "nta"
            with patch("analysis.build_budget_flow.WORKBOOK_SHA256",
                       "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"):
                with self.assertRaisesRegex(ValueError, r"partial.zip: SHA-256"):
                    build(workbook, archive, output)
            self.assertFalse(output.exists())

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
