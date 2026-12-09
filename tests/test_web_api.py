import csv
import io
import json
import unittest
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from suri_pondo import budget_flow, web
from suri_pondo.budget_flow import BudgetFlow
from suri_pondo.panels import AMOUNTS, KEY, Panels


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
        self.assertEqual(ov24["screening_rule"], {"threshold_pct": 50, "operator": "lt", "years_required": 2})
        self.assertEqual(ov24["rates"], {"flagged_of_assessable_pct": 100 * 213 / 1686,
                                         "unable_of_observed_pct": 100 * 37 / 1723})
        scenario = web.overview(year=2024, threshold=60)
        self.assertEqual(scenario["scenario"], 321)
        self.assertEqual(scenario["scenario_rule"], {"threshold_pct": 60, "operator": "lt",
                                                     "years_required": 2, "exploratory": True})
        self.assertEqual(scenario["rates"], ov24["rates"])

        ov25 = web.overview(year=2025, threshold=50)
        self.assertEqual(len(ov25["spelling_splits"]), 63)
        self.assertTrue(all(s["kind"] == "region_transfer" for s in ov25["spelling_splits"]))

    def test_brief_statutory_flags_stf_and_lgu_key_ari(self):
        boliney_id = json.dumps([2024, "CAR", "Abra", "Boliney", "Municipality"], ensure_ascii=False)
        boliney = web.brief(boliney_id)
        self.assertIn("QRF <30% (RA 10121 §21)", boliney["statutory_flags"])
        self.assertTrue(any("below the 30% statutory allocation" in n for n in boliney["notes"]))
        self.assertIn("5-year STF check (RA 10121 §21)", boliney["stf_reversion_note"])
        self.assertIn("₱4.22M", boliney["summary_finding"])
        self.assertIn("₱4.22M", boliney["short_question"])
        self.assertIn("₱4,219,197.52", boliney["question"])
        self.assertTrue(any("zero or low reported QRF expenditure" in note for note in boliney["notes"]))
        self.assertEqual(boliney["fiscal_composition"]["match_method"], "exact")
        self.assertEqual(boliney["fiscal_composition"]["source"],
                         {"dataset": "ARI", "file": "By-LGU-ARI-and-Dependencies-2024.xlsx",
                          "sheet": "ARI 2024", "fiscal_year": 2024})

        mdn_id = json.dumps([2024, "BARMM", "Maguindanao Del Norte", "Maguindanao Del Norte", "Province"], ensure_ascii=False)
        mdn = web.brief(mdn_id)
        self.assertIn("matched via dictionary lgu_key", mdn["context"])
        self.assertTrue(any("By-LGU-ARI-and-Dependencies-2024.xlsx" in s for s in mdn["income_sources"]))
        self.assertEqual(mdn["fiscal_composition"]["match_method"], "lgu_key")

    def test_ari_aliases_and_unavailable_cases(self):
        boliney = ("CAR", "Abra", "Boliney", "Municipality")
        earlier_suffix = "TOTAL LOCALLY - SOURCED REVENUE (LSR)"
        for year in range(2018, 2026):
            with self.subTest(year=year):
                raw, = self.panels.lookup("ARI", year, boliney)
                fiscal = self.panels.fiscal_composition(year, boliney)
                label = "IRA" if year < 2023 else "NTA"
                transfer = "INTERNAL REVENUE ALLOTMENT (IRA)" if year < 2023 else "NATIONAL TAX ALLOTMENT\n(NTA)"
                suffix = earlier_suffix if year < 2024 else "TOTAL LSR"
                self.assertEqual(fiscal["status"], "available")
                self.assertEqual(fiscal["transfer_label"], label)
                self.assertEqual(fiscal["preliminary"], year == 2025)
                self.assertEqual(fiscal["transfer_php"], raw[f"{transfer} | {suffix}"])
                self.assertEqual(fiscal["local_revenue_php"], raw[f"LOCALLY SOURCED REVENUE (LSR) | {suffix}"])
                self.assertEqual(fiscal["interest_php"], raw[f"INTEREST INCOME | {suffix}"])
                self.assertEqual(fiscal["other_shares_php"], raw[
                    "OTHER SHARES FROM NATIONAL TAX COLLECTION | TOTAL OTHER SHARES FROM NATIONAL TAX COLLECTION"
                ])
                for component in ("transfer", "local_revenue"):
                    self.assertAlmostEqual(fiscal[f"{component}_share_pct"],
                                           100 * fiscal[f"{component}_php"] / fiscal["ari_php"])
        cebu = self.panels.fiscal_composition(2024, ("Region VII", "Cebu", "Cebu City", "City"))
        self.assertLess(cebu["transfer_share_pct"] + cebu["local_revenue_share_pct"], 100)

        for name, expected, match, amount in (
            ("Alfonso Castaneda", "missing", None, None),
            ("Pandag", "invalid_denominator", "lgu_key", 0),
        ):
            with self.subTest(name=name):
                frame = self.panels.agendas[2024]
                case_id, = frame.loc[frame["LGU NAME"].eq(name), "case_id"]
                case = web.brief(case_id)
                self.assertNotEqual(case["result"], "Unable to assess")
                composition = case["fiscal_composition"]
                self.assertEqual((composition["status"], composition["match_method"], composition["ari_php"]),
                                 (expected, match, amount))
                self.assertEqual(composition["source"] is None, match is None)
                self.assertIsNone(composition["transfer_share_pct"])

        raw, = self.panels.lookup("ARI", 2024, boliney)
        with patch.dict(self.panels.index["ARI"][2024], {boliney: [raw, raw]}):
            composition = self.panels.fiscal_composition(2024, boliney)
            self.assertEqual(composition["status"], "ambiguous")
            self.assertIsNone(composition["transfer_share_pct"])

    def test_declines_rank_crossings_by_percentage_point_drop(self):
        overview = web.overview(year=2024)
        self.assertEqual(overview["sharp_declines_count"], 131)
        rows = overview["sharp_declines_top"]
        self.assertEqual(rows[0]["LGU NAME"], "Goa")
        drops = [r["Earlier %"] - r["Latest %"] for r in rows]
        self.assertAlmostEqual(drops[0], 108.99, places=2)
        self.assertEqual(drops, sorted(drops, reverse=True))

    def test_exact_decline_boundary_with_rounded_display(self):
        keys = {name: ("CAR", "Abra", name, "Municipality") for name in ("Crossing", "At cutoff", "Already below")}
        years = {}
        for year, expenditures in ((2023, ("50", "55", "49.99")), (2024, ("49.99", "50", "49.99"))):
            years[year] = {
                key: [dict(zip(AMOUNTS, map(Decimal, ("100", spent, "50", "0", "150", spent)))) | {"issue": ""}]
                for key, spent in zip(keys.values(), expenditures)
            }
        with patch.dict(self.panels.index["LDRRMF"], years):
            frame = self.panels._agenda(2024).round({"Latest %": 1, "Earlier %": 1})
            self.assertEqual(set(frame["Latest %"]), {50.0})
            self.assertEqual(frame.set_index("LGU NAME").loc["Already below", "Result"], "Meets review rule")
            with patch.dict(self.panels.agendas, {2024: frame}):
                overview = web.overview()
                self.assertEqual(overview["sharp_declines_count"], 1)
                self.assertEqual(overview["sharp_declines_top"][0]["LGU NAME"], "Crossing")
                query = web.AgendaQuery(decline=True)
                agenda = web.agenda(query)
                self.assertEqual(agenda["decline_count"], 1)
                self.assertEqual([row["LGU NAME"] for row in agenda["rows"]], ["Crossing"])
                export = web.export_agenda(query)
                rows = list(csv.DictReader(io.StringIO(export.body.decode("utf-8-sig"))))
                self.assertEqual([row["LGU NAME"] for row in rows], ["Crossing"])

    def test_agenda_assessable_and_scope_counts(self):
        for result, total in (("Assessable", 1686), ("All results", 1723)):
            payload = web.agenda(web.AgendaQuery(result=result))
            self.assertEqual(payload["total"], total)
            self.assertEqual(payload["matched_rows"], total)
            self.assertEqual(payload["counts"], {"assessable": 1686, "meets": 213, "outside": 1473, "unable": 37})
        export = web.export_agenda(web.AgendaQuery(result="Assessable"))
        rows = list(csv.DictReader(io.StringIO(export.body.decode("utf-8-sig"))))
        self.assertEqual(len(rows), 1686)
        self.assertNotIn("Unable to assess", {row["Result"] for row in rows})

        scope = {"year": 2024, "region": "CAR", "province": "Abra", "lgu_type": "Municipality"}
        payload = web.agenda(web.AgendaQuery(**scope, q="Boliney", result="Assessable"))
        self.assertEqual(payload["scope"], scope)
        self.assertEqual(payload["matched_rows"], 1)
        self.assertEqual(payload["counts"], {"assessable": 27, "meets": 1, "outside": 26, "unable": 0})
        self.assertEqual(payload["rates"], {"flagged_of_assessable_pct": 100 / 27, "unable_of_observed_pct": 0})
        empty = web.agenda(web.AgendaQuery(region="No such region"))
        self.assertEqual(empty["rates"], {"flagged_of_assessable_pct": None, "unable_of_observed_pct": None})

    def test_separate_cebu_municipalities_do_not_get_a_continuity_prompt(self):
        for name in ("Bantayan", "Daanbantayan"):
            case = web.brief(json.dumps([2019, "Region VII", "Cebu", name, "Municipality"]))
            self.assertEqual(case["result"], "Unable to assess")
            self.assertIsNone(case["spelling_match"])
            self.assertTrue(any("signed submissions" in check for check in case["checks"]))

    def test_brief_history_keeps_missing_years_and_over_expenditure(self):
        frame = self.panels.agendas[2024]
        cases = {name: web.brief(frame.loc[frame["LGU NAME"].eq(name), "case_id"].item())
                 for name in ("Cebu City", "Parañaque City")}
        cebu = cases["Cebu City"]["history_series"]
        self.assertEqual([point["fiscal_year"] for point in cebu], list(range(2018, 2026)))
        self.assertEqual([point["fiscal_year"] for point in cebu if point["preliminary"]], [2025])
        self.assertEqual(cebu[3]["status"], "invalid")
        self.assertIn("nonpositive", cebu[3]["reason"])
        self.assertIsNone(cebu[3]["program_utilization_pct"])
        points = [point for point in cases["Parañaque City"]["history_series"] if point["above_100_pct"]]
        self.assertTrue(points)
        self.assertTrue(all(point["program_utilization_pct"] > 100 for point in points))

    def test_coverage_reports_exclusion_reasons_and_overlap(self):
        entry = next(row for row in web.coverage()["periods"] if row["Period"] == "2023–2024")
        reasons = entry["exclusion_reasons"]
        self.assertEqual({key: reasons[key] for key in ("only_earlier", "only_latest", "failed_fiscal_checks", "duplicate_keys")},
                         {"only_earlier": 7, "only_latest": 16, "failed_fiscal_checks": 14, "duplicate_keys": 0})
        self.assertIn("1 FY2024-only", reasons["overlap_note"])

    def test_source_workbook_and_sheet_search_match_csv(self):
        for field, needle in (("source_file", "DEPENDENCIES-2024.XLSX"), ("source_sheet", "aRi 2024"),
                              ("PROVINCE", "AbRa"), ("LGU NAME", "boLineY")):
            with self.subTest(field=field):
                query = web.SourceQuery(dataset="ARI", region="CAR", year=2024, q=needle)
                payload = web.source(query)
                export = web.export_source(query)
                rows = list(csv.DictReader(io.StringIO(export.body.decode("utf-8-sig"))))
                self.assertGreater(len(rows), 0)
                self.assertEqual(len(rows), payload["total"])
                self.assertTrue(all(needle.casefold() in row[field].casefold() for row in rows))
                columns = KEY + ["source_file", "source_sheet"]
                self.assertEqual([{column: row[column] for column in columns} for row in payload["rows"]],
                                 [{column: row[column] for column in columns} for row in rows[:payload["page_size"]]])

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

    def test_overview_progress_leaders(self):
        ov24 = web.overview(year=2024, threshold=50)
        leaders = ov24["progress_leaders"]
        self.assertGreater(leaders["sustained_count"], 0)
        self.assertGreater(leaders["improved_count"], 0)
        self.assertGreaterEqual(leaders["over_100_excluded_count"], 0)
        self.assertIn("Top Performer", leaders["coverage_note"])

        for scope in ("all", "City", "Province", "Municipality"):
            sustained_rows = leaders["highest_utilization"][scope]
            improved_rows = leaders["biggest_improvement"][scope]
            self.assertGreater(len(sustained_rows), 0)
            self.assertGreater(len(improved_rows), 0)
            for row in sustained_rows:
                self.assertGreaterEqual(row["Earlier %"], 50.0)
                self.assertGreaterEqual(row["Latest %"], 50.0)
                self.assertLessEqual(row["Earlier %"], 100.0)
                self.assertLessEqual(row["Latest %"], 100.0)
            for row in improved_rows:
                self.assertLess(row["Earlier %"], 50.0)
                self.assertGreaterEqual(row["Latest %"], 50.0)
                self.assertLessEqual(row["Latest %"], 100.0)
                self.assertGreater(row["delta_pp"], 0.0)


if __name__ == "__main__":
    unittest.main()
