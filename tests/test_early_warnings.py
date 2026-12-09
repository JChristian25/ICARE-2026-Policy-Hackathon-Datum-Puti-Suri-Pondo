"""Regression checks for cross-entity procurement evidence and scoped matching."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import urlencode

import pyarrow as pa
import pyarrow.parquet as pq

from suri_pondo import early_warnings as warnings
from test_scalability_and_policy import call_json


API = "/api/early-warnings"
BILIRAN_CASE = "dpwh-25IA0080"


class EarlyWarningsTests(unittest.TestCase):
    def get(self, path=API, expected=200, **params):
        status, _, payload = call_json("GET", path, urlencode(params))
        self.assertEqual(status, expected, payload)
        return payload

    def test_public_queue_routes_biliran_from_either_id_without_inventing_a_budget(self):
        with patch.dict(os.environ, {"TATAG_PONDO_DATA_DIR": str(warnings.ROOT)}):
            result = self.get(q="25IA0080")
            by_existing_id = self.get(q="25IA0117")
            detail = self.get(f"{API}/{BILIRAN_CASE}")

        self.assertEqual(result["total"], 1)
        self.assertEqual(result["items"], [detail])
        self.assertEqual(by_existing_id["items"], [detail])
        self.assertEqual(detail["authority_scope"], "national")
        self.assertEqual(detail["stage"], "pre_award")
        self.assertTrue(detail["historical"])
        self.assertIsNone(detail["decision_date"])
        self.assertIsNone(detail["fund"])
        self.assertEqual([(row["reference"], row["status"], row["amount_php"]) for row in detail["records"]], [
            ("25IA0080", "For Procurement", None),
            ("25IA0117", "On-Going", 77185480.75),
            ("25IA0117", "Bid published", 77198022.59),
        ])
        self.assertEqual(detail["records"][2]["source_url"], warnings.BILIRAN_INVITATION)

    def test_qc_bid_and_award_keep_separate_lot_and_program_totals_out_of_comparison(self):
        with TemporaryDirectory() as folder, patch.dict(os.environ, {"TATAG_PONDO_DATA_DIR": folder}):
            result = self.get(stage="award", entity="Quezon City Health Department", fund="General Fund")
            separate_lot = self.get(q=f"{warnings.QC_PROJECT} · Line 3")
            order = self.get(q="GS-E2601102")

        self.assertEqual(result["total"], 1)
        detail = result["items"][0]
        self.assertEqual(detail["authority_scope"], "local")
        self.assertEqual(detail["evidence_status"], "documented")
        self.assertEqual(detail["decision_date"], "2026-01-07")
        self.assertTrue(detail["historical"])
        self.assertEqual(detail["fund"], "General Fund")
        self.assertEqual(result["funds"], ["General Fund"])
        comparable = [row for row in detail["records"] if row["amount_php"] is not None]
        self.assertEqual([row["reference"] for row in comparable], ["HEALTH-26-MSLI-0037 · Line 6"] * 2 + ["GS-E2601102"])
        self.assertEqual([row["amount_php"] for row in comparable], [15483558, 15467738, 15467738])
        self.assertEqual(
            [row["source_url"] for row in comparable], [warnings.QC_BIDDING, warnings.QC_AWARD, warnings.QC_ORDER],
        )
        self.assertEqual(detail["records"][3]["source_url"], warnings.QC_OTHER_LOT)
        self.assertEqual(separate_lot["items"], [])
        self.assertEqual(order["items"], [detail])

    def test_missing_dpwh_preserves_qc_and_marks_coverage_separately(self):
        with TemporaryDirectory() as folder, patch.dict(os.environ, {"TATAG_PONDO_DATA_DIR": folder}):
            result = self.get(stage="pre_award", page=2)
            self.get(f"{API}/{BILIRAN_CASE}", expected=404)
            self.get(f"{API}/{warnings.QC_CASE_ID}")

        self.assertEqual((result["items"], result["total"], result["page"]), ([], 0, 1))
        self.assertEqual([(row["status"], row["case_count"]) for row in result["coverage"]], [
            ("unavailable", 0), ("available", 1),
        ])

    def test_title_matching_requires_distinct_ids_and_same_year_region_and_office(self):
        title = "Construction of Water Supply System at Barangay Luntian"

        def record(contract_id, status="Completed", **overrides):
            return {
                "contract_id": contract_id,
                "fiscal_year": 2025,
                "region": "Region VIII",
                "deo_name": "Example DEO",
                "description": title,
                "infra_sector": "Water Provision & Storage",
                "source_of_funds": "General Fund",
                "status": status,
                "budget_php": 900000.0,
                **overrides,
            }

        rows = [
            record("25XX0001", "For Procurement", description=f" {title.upper()}! "),
            record("25XX0011"),
            record("24XX0012", fiscal_year=2024),
            record("25YY0013", deo_name="Different DEO"),
            record("25ZZ0014", region="Region IX"),
            record("25XX0015", "Terminated"),
            record("25XX0016"),
            record("25XX0016", "On-Going"),
        ]
        with TemporaryDirectory() as folder, patch.dict(os.environ, {"TATAG_PONDO_DATA_DIR": folder}):
            path = Path(folder) / warnings.DPWH_PATH
            path.parent.mkdir(parents=True)
            pq.write_table(pa.Table.from_pylist(list(reversed(rows))), path)
            result = self.get(stage="pre_award", fund="General Fund", page=99, page_size=1)

        self.assertEqual((result["total"], result["page"], result["funds"]), (1, 1, ["General Fund"]))
        self.assertEqual(
            [record["reference"] for record in result["items"][0]["records"]],
            ["25XX0001", "25XX0011"],
        )


if __name__ == "__main__":
    unittest.main()
