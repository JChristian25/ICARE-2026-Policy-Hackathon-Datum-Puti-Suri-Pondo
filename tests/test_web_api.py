import csv
import io
import json
import unittest
from types import SimpleNamespace

from suri_pondo import budget_flow, web
from suri_pondo.budget_flow import BudgetFlow
from suri_pondo.panels import Panels


class WebApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panels = Panels()
        cls.flow = BudgetFlow()

    def setUp(self):
        web.app.state.panels = self.panels
        web.app.state.budget_flow = self.flow
        self.req = SimpleNamespace(app=web.app)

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

    def test_declines_rank_crossings_by_percentage_point_drop(self):
        overview = web.overview(year=2024)
        self.assertEqual(overview["sharp_declines_count"], 131)
        rows = overview["sharp_declines_top"]
        self.assertEqual(rows[0]["LGU NAME"], "Goa")
        drops = [r["Earlier %"] - r["Latest %"] for r in rows]
        self.assertAlmostEqual(drops[0], 108.99, places=2)
        self.assertEqual(drops, sorted(drops, reverse=True))

    def test_separate_cebu_municipalities_do_not_get_a_continuity_prompt(self):
        for name in ("Bantayan", "Daanbantayan"):
            case = web.brief(json.dumps([2019, "Region VII", "Cebu", name, "Municipality"]))
            self.assertEqual(case["result"], "Unable to assess")
            self.assertIsNone(case["spelling_match"])

    def test_agenda_csv_contains_only_screening_data(self):
        response = web.export_agenda(web.AgendaQuery(year=2024, region="CAR", province="Abra", lgu_type="Municipality"))
        reader = csv.DictReader(io.StringIO(response.body.decode("utf-8-sig")))
        rows = list(reader)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["LGU NAME"], "Boliney")
        self.assertEqual(rows[0]["Program gap (PHP)"], "4219197.52")
        self.assertIn("QRF <30% (RA 10121 §21)", rows[0]["Statutory flags"])
        self.assertTrue({"Review status", "Office", "Next action", "Due date", "Demo"}.isdisjoint(reader.fieldnames))

    def test_budget_flow_returns_source_data(self):
        detail = budget_flow.get_lgu(self.req, "Barangays-41")
        self.assertIsNotNone(detail["allotment"])
        self.assertEqual(detail["status"], "Insufficient evidence")
        self.assertNotIn("actions", detail)


if __name__ == "__main__":
    unittest.main()
