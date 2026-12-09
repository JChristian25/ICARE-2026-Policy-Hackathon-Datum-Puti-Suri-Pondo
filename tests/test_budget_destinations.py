import unittest
from unittest.mock import patch
from urllib.parse import urlencode

from suri_pondo import web
from suri_pondo.budget_flow import BudgetFlow
from test_scalability_and_policy import call_json


class BudgetDestinationTests(unittest.TestCase):
    def setUp(self):
        state = patch.object(web.app.state, "budget_flow", BudgetFlow(), create=True)
        state.start()
        self.addCleanup(state.stop)

    def get(self, path, query=None):
        status, _, data = call_json("GET", "/api/budget-flow/" + path, urlencode(query or {}))
        self.assertEqual(status, 200, data)
        return data

    def test_annual_nta_and_spending_do_not_replace_dated_receipt_evidence(self):
        row = self.get("lgu/Cities-17")
        latest, previous = self.get("lgu/Cities-17/filings")["filings"]
        self.assertEqual(row["allotment"], 9_822_096_800)
        self.assertIsNone(row["receipt"])
        self.assertEqual(latest["year"], 2025)
        self.assertTrue(latest["sre"]["preliminary"])
        self.assertEqual(latest["sre"]["nta_centavos"], 852_939_894_800)
        self.assertEqual(previous["sre"]["nta_centavos"], 718_983_343_800)
        sef = latest["sef_expenditures"]["spending"]
        self.assertEqual(sef["total_centavos"], 267_757_412_353)
        self.assertEqual(sum(item["centavos"] for item in sef["categories"]), sef["total_centavos"])

        boliney = self.get("lgu/Municipalities-4/filings")["filings"][0]
        self.assertEqual(boliney["sre"]["nta_centavos"], 13_490_774_000)
        self.assertEqual(boliney["sef_expenditures"]["spending"]["total_centavos"], 0)

    def test_deped_program_and_objects_reconcile_to_enacted_appropriations(self):
        budget = self.get("agency/DepEd")
        self.assertEqual(budget["total_centavos"], 96_132_362_600_000)
        self.assertEqual(sum(row["centavos"] for row in budget["expense_classes"]), budget["total_centavos"])
        first = budget["programs"][0]
        self.assertEqual(first["title"], "Operation of Schools - Elementary (Kinder to Grade 6)")
        self.assertEqual(first["centavos"], 35_813_278_900_000)

        found = self.get("agency/DepEd", {"q": "Basic Education Facilities"})
        self.assertTrue(any("Basic Education Facilities" in row["title"] for row in found["programs"]))
        detail = self.get("agency/DepEd", {"program": first["key"]})["detail"]
        self.assertEqual(sum(row["centavos"] for row in detail["objects"]), first["centavos"])
        self.assertEqual(sum(row["centavos"] for row in detail["regions"]), first["centavos"])
        status, _, _ = call_json("GET", "/api/budget-flow/agency/DPWH", urlencode({"program": first["key"]}))
        self.assertEqual(status, 404)

        automatic = self.get("agency/DepEd", {"scope": "automatic", "q": "Operation of Schools - Elementary"})
        self.assertEqual(automatic["total_centavos"], 5_398_605_100_000)
        self.assertEqual(automatic["programs"][0]["centavos"], 2_965_784_100_000)

    def test_directory_and_history_keep_recipients_and_actuals_scoped(self):
        recipients = self.get("agencies")["recipients"]
        self.assertGreater(len(recipients), 400)
        deped = next(row for row in recipients if row["id"] == "DepEd")
        self.assertEqual(deped["years"], list(range(2020, 2027)))
        dbm = next(row for row in recipients if row["department_code"] == "06" and row["kind"] == "department")
        up = next(row for row in recipients if row["name"] == "University of the Philippines System")
        self.assertTrue(up["parent_id"])
        for recipient in (dbm, up):
            history = self.get(f"agency/{recipient['id']}/history")["years"]
            year = history[-2]
            detail = self.get(f"agency/{recipient['id']}", {"fiscal_year": year["fiscal_year"], "scope": "all"})
            self.assertEqual(detail["total_centavos"], year["appropriation_centavos"])
            self.assertTrue(detail["programs"])

        years = self.get("agency/DepEd/history")["years"]
        actual = next(row for row in years if row["fiscal_year"] == 2025)["actual_expenditure"]
        self.assertEqual(actual["total_centavos"], 82_511_655_300_000)
        self.assertEqual(sum(row["centavos"] for row in actual["categories"]), actual["total_centavos"])
        self.assertTrue(actual["source_url"].endswith("BESF2027/B9.pdf#page=2"))
        self.assertIsNone(years[-1]["actual_expenditure"])

        dpwh_history = self.get("agency/DPWH/history")
        dpwh_actual = next(row for row in dpwh_history["years"] if row["fiscal_year"] == 2025)["actual_expenditure"]
        self.assertEqual(dpwh_actual["total_centavos"], 107_719_370_600_000)
        dpwh = dpwh_history["project_events"]
        release = next(event for event in dpwh if event["id"].endswith("22-0005313"))
        self.assertEqual(release["date"], "2022-06-23")
        self.assertIn("Metro Manila Flood", release["project"])
        self.assertFalse(self.get("agency/DepEd/history")["project_events"])

    def test_canonical_coa_chr_depdev_pcmc_and_deped_reconciliation(self):
        recipients = self.get("agencies")["recipients"]
        by_id = {row["id"]: row for row in recipients}

        # COA is present once as a deduplicated constitutional commission covering FY2020-FY2026.
        coa_rows = [row for row in recipients if row["department_code"] == "31"]
        self.assertEqual(len(coa_rows), 1)
        coa = coa_rows[0]
        self.assertEqual(coa["id"], "COA")
        self.assertEqual(coa["category"], "constitutional")
        self.assertEqual(coa["years"], list(range(2020, 2027)))
        coa_hist = self.get("agency/COA/history")
        self.assertEqual([row["fiscal_year"] for row in coa_hist["years"]], list(range(2020, 2027)))
        self.assertTrue(all(row["actual_expenditure"] is not None for row in coa_hist["years"][:-1]))
        self.assertTrue(coa_hist["years"][-1]["top_programs"])

        # CHR chapter and CHR Proper keep distinct BESF actuals across FY2020-FY2025.
        chr_hist = self.get("agency/CHR/history")["years"]
        chr_proper = next(row for row in recipients if row["parent_id"] == "CHR" and row["agency_code"] == "001")
        chr_proper_hist = self.get(f"agency/{chr_proper['id']}/history")["years"]
        chr_2025 = next(row for row in chr_hist if row["fiscal_year"] == 2025)["actual_expenditure"]
        proper_2025 = next(row for row in chr_proper_hist if row["fiscal_year"] == 2025)["actual_expenditure"]
        self.assertEqual(chr_2025["total_centavos"], 128_863_300_000)
        self.assertEqual(proper_2025["total_centavos"], 123_481_200_000)

        # DEPDev merges historical NEDA years and retains continuous FY2020-FY2025 actuals.
        depdev = by_id["DEPDev"]
        self.assertEqual(depdev["years"], list(range(2020, 2027)))
        self.assertIn("National Economic and Development Authority (NEDA)", depdev["previous_names"])
        depdev_hist = self.get("agency/DEPDev/history")["years"]
        self.assertTrue(all(row["actual_expenditure"] is not None for row in depdev_hist[:-1]))

        # Encoding-corrupted duplicate rows for Philippine Children's Medical Center are merged cleanly.
        pcmc = [row for row in recipients if "Children" in row["name"] and "Medical Center" in row["name"]]
        self.assertEqual(len(pcmc), 1)
        self.assertEqual(pcmc[0]["years"], list(range(2020, 2027)))
        self.assertFalse(any("\x92" in row["name"] or "Æ" in row["name"] for row in recipients))

        # DepEd FY2026 fund splits reconcile to total enacted appropriations.
        deped_hist = self.get("agency/DepEd/history")["years"]
        deped_2026 = next(row for row in deped_hist if row["fiscal_year"] == 2026)
        self.assertEqual(deped_2026["appropriation_centavos"], 101_530_967_700_000)
        self.assertEqual(deped_2026["new_appropriation_centavos"], 96_132_362_600_000)
        self.assertEqual(deped_2026["automatic_appropriation_centavos"], 5_398_605_100_000)
        self.assertEqual(
            deped_2026["new_appropriation_centavos"] + deped_2026["automatic_appropriation_centavos"],
            deped_2026["appropriation_centavos"],
        )

        # Legacy hashed bookmarks still resolve on the API.
        legacy_neda = self.get("agency/d-650131c430ce6408aac14064/history")
        self.assertEqual(legacy_neda["canonical_id"], "DEPDev")
        legacy_coa = self.get("agency/a-edbf309e818b98822ad039df/history")
        self.assertEqual(legacy_coa["canonical_id"], "COA")
