import csv
import io
import json
import tempfile
import unittest
from datetime import date
from types import SimpleNamespace

from suri_pondo import budget_flow, web
from suri_pondo.budget_flow import BudgetFlow, BudgetReview
from suri_pondo.panels import Panels
from suri_pondo.reviews import Reviews


class WebApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panels = Panels()
        cls.flow = BudgetFlow()

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.reviews = Reviews(f"{self.tmp.name}/reviews.sqlite3")
        web.app.state.panels = self.panels
        web.app.state.budget_flow = self.flow
        web.app.state.reviews = self.reviews
        self.req = SimpleNamespace(app=web.app)

    def tearDown(self):
        self.tmp.cleanup()

    def test_overview_baseline_and_nir_transfers(self):
        ov24 = web.overview(year=2024, threshold=50)
        self.assertEqual((ov24["assessable"], ov24["baseline"], ov24["unable"]), (1686, 213, 37))
        self.assertEqual(len(ov24["spelling_splits"]), 7)

        ov25 = web.overview(year=2025, threshold=50)
        self.assertEqual(len(ov25["spelling_splits"]), 63)
        self.assertTrue(all(s["kind"] == "region_transfer" for s in ov25["spelling_splits"]))

    def test_brief_statutory_flags_stf_and_lgu_key_ari(self):
        boliney_id = json.dumps([2024, "CAR", "Abra", "Boliney", "Municipality"], ensure_ascii=False)
        boliney = web.brief(boliney_id)
        self.assertIn("QRF <30% (RA 10121 §21)", boliney["statutory_flags"])
        self.assertTrue(any("below the 30% statutory allocation" in n for n in boliney["notes"]))
        self.assertIn("5-year STF check (RA 10121 §21)", boliney["stf_reversion_note"])

        mdn_id = json.dumps([2024, "BARMM", "Maguindanao Del Norte", "Maguindanao Del Norte", "Province"], ensure_ascii=False)
        mdn = web.brief(mdn_id)
        self.assertIn("matched via dictionary lgu_key", mdn["context"])
        self.assertTrue(any("By-LGU-ARI-and-Dependencies-2024.xlsx" in s for s in mdn["income_sources"]))

    def test_agenda_csv_redacts_local_notes_and_evidence(self):
        boliney_id = json.dumps([2024, "CAR", "Abra", "Boliney", "Municipality"], ensure_ascii=False)
        web.save_review(web.Decision(
            id=boliney_id,
            token="tok-redact-1",
            status="Closed",
            office="Municipal Accounting Office",
            rationale="Secret internal local note",
            evidence="Confidential voucher 99",
            demo=True,
        ))
        resp = web.export_agenda(web.AgendaQuery(year=2024, region="CAR", province="Abra", lgu_type="Municipality"))
        text = resp.body.decode("utf-8-sig")
        self.assertNotIn("Secret internal local note", text)
        self.assertNotIn("Confidential voucher 99", text)
        rows = list(csv.DictReader(io.StringIO(text)))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["Review status"], "Closed")
        self.assertIn("QRF <30% (RA 10121 §21)", rows[0]["Statutory flags"])

    def test_budget_flow_review_persists_demo_flag(self):
        decision = BudgetReview(
            token="bf-demo-1",
            status="Evidence requested",
            office="Barangay Treasurer",
            instruction="Submit deposit slip",
            due=date(2026, 12, 7),
            demo=True,
        )
        res = budget_flow.save_budget_review(self.req, "Barangays-41", decision)
        self.assertEqual(res, {"status": "saved"})
        detail = budget_flow.get_lgu(self.req, "Barangays-41")
        self.assertEqual(len(detail["actions"]), 1)
        self.assertEqual(detail["actions"][0]["demo"], 1)


if __name__ == "__main__":
    unittest.main()
