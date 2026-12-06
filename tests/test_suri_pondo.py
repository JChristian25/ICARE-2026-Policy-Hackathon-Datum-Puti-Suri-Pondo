import csv
import io
import json
import os
import sqlite3
import tempfile
from contextlib import closing
from datetime import date
import unittest
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

import streamlit as st
from streamlit.testing.v1 import AppTest

from suri_pondo.panels import AMOUNTS, MEETS, UNABLE, Panels, fiscal_issue
from suri_pondo.reviews import Reviews


class FullPanelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panels = Panels()

    def test_all_years_and_rows(self):
        p = self.panels
        for name, shape, start in [("ARI",(29107,37),2009), ("LDRRMF",(13150,16),2018)]:
            self.assertEqual(p.raw[name].shape, shape)
            self.assertEqual(list(p.index[name]), list(range(start,2026)))
            for entry in (r for r in p.coverage if r["Dataset"] == name):
                indexed = sum(len(rows) for rows in p.index[name][entry["FY"]].values())
                self.assertEqual(indexed + entry["Incomplete identity rows"],entry["Source rows"])
        self.assertEqual(p.periods, list(range(2019,2026)))
        self.assertEqual([a.Result.eq(MEETS).sum() for a in p.agendas.values()],
                         [363,294,253,305,283,213,199])

    def test_pair_and_history(self):
        a = self.panels.agendas[2024]
        self.assertEqual((len(a), a.Result.eq(UNABLE).sum()), (1723,37))
        low = a[a.Result==MEETS]
        self.assertEqual(low["Gap / ARI (%)"].count(), 213)
        for lgu_name in ("Maguindanao Del Norte", "Laua-An", "Island Garden City Of Samal"):
            hit = low[low["LGU NAME"] == lgu_name].iloc[0]
            self.assertEqual(hit["ARI availability"], "Available · matched via dictionary lgu_key")
            self.assertGreater(hit["Gap / ARI (%)"], 0)
        self.assertEqual([((a["Earlier %"]<t)&(a["Latest %"]<t)).sum() for t in (40,60)],[140,321])
        row = low[(low["LGU NAME"]=="Boliney") & (low.PROVINCE=="Abra")].iloc[0]
        self.assertAlmostEqual(row["Gap / ARI (%)"],3.70,2)
        self.assertIn("QRF <30% (RA 10121 §21)", row["Statutory flags"])
        paranaque = a[(a["LGU NAME"]=="Parañaque City") & (a.PROVINCE=="Metro Manila")].iloc[0]
        self.assertIn("Over-expenditure (>100%)", paranaque["Statutory flags"])
        self.assertEqual(len(self.panels.splits[2024]), 7)
        self.assertTrue(all(s["kind"] == "spelling_variant" for s in self.panels.splits[2024]))
        self.assertEqual(len(self.panels.splits[2025]), 63)
        self.assertTrue(all(s["kind"] == "region_transfer" for s in self.panels.splits[2025]))
        hist = self.panels.history(("CAR","Abra","Boliney","Municipality")).set_index("FY")
        self.assertGreater(hist.loc[2009,"Regular income (PHP)"],0)
        self.assertEqual(hist.loc[2009,"LDRRMF"], "Outside panel coverage")
        self.assertAlmostEqual(hist.loc[2022,"Program utilization (%)"],90.0,1)
        self.assertEqual(hist.loc[2022,"ARI"],"Available · ARI dictionary units")

    def test_currency_tolerance(self):
        row = dict(zip(AMOUNTS,map(Decimal,["10","5","0","0","10.02","5"])))
        row["source_units"] = "PHP"
        self.assertFalse(fiscal_issue(row))
        row[AMOUNTS[4]] = Decimal("10.03")
        self.assertTrue(fiscal_issue(row))


class WorkflowTests(unittest.TestCase):
    def test_filtered_agenda_and_population(self):
        downloads = {}
        download_button = st.download_button

        def record_download(label, data, *args, **kwargs):
            downloads[label] = data
            return download_button(label, data, *args, **kwargs)

        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, SURI_PONDO_DB=f"{tmp}/app.db"), \
                patch.object(st, "download_button", side_effect=record_download):
            app = AppTest.from_file(str(Path(__file__).resolve().parents[1] / "suri_pondo_app.py"),
                                    default_timeout=45).run()

            def choose(label, value):
                next(box for box in app.sidebar.selectbox if box.label == label).set_value(value).run()
                self.assertFalse(app.exception)

            def exported():
                data = downloads["Export filtered agenda"].decode("utf-8-sig")
                return csv.DictReader(io.StringIO(data))

            def counts():
                return [metric.value for metric in app.metric[:3]]

            self.assertEqual(counts(), ["1,686", "213", "37"])
            choose("Region", "CAR")
            choose("Province", "Abra")
            choose("LGU type", "Municipality")
            self.assertEqual(counts(), ["27", "1", "0"])
            filtered = exported()
            rows = list(filtered)
            self.assertEqual([row["LGU NAME"] for row in rows], ["Boliney"])
            self.assertEqual(rows[0]["Result"], MEETS)
            self.assertAlmostEqual(float(rows[0]["Program gap (PHP)"]), 4219197.52)

            choose("Screening result", UNABLE)
            self.assertEqual(counts(), ["27", "1", "0"])
            empty = exported()
            self.assertEqual(empty.fieldnames, filtered.fieldnames)
            self.assertEqual(list(empty), [])
            self.assertFalse(any(box.label == "Open LGU brief" for box in app.selectbox))

            choose("Screening result", "Does not meet review rule")
            choose("Order by", "LGU name")
            names = [row["LGU NAME"] for row in exported()]
            self.assertEqual(len(names), 26)
            self.assertEqual(names, sorted(names))
            choose("Review period", 2025)
            for label, value in [("Region", "CAR"), ("Province", "Abra"), ("LGU type", "Municipality")]:
                self.assertEqual(next(box.value for box in app.sidebar.selectbox if box.label == label), value)
            choose("Region", "NCR")
            self.assertEqual(next(box.value for box in app.sidebar.selectbox if box.label == "Province"), "All")

    def test_app(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, SURI_PONDO_DB=f"{tmp}/app.db"):
            app = AppTest.from_file(str(Path(__file__).resolve().parents[1] / "suri_pondo_app.py"), default_timeout=45).run()
            self.assertFalse(app.exception)
            self.assertEqual(app.metric[1].value,"213")
            def box(label):
                return next(w for w in app.selectbox if w.label == label)
            case = json.dumps([2024,"CAR","Abra","Boliney","Municipality"],ensure_ascii=False)
            box("Open LGU brief").set_value(case).run()
            self.assertTrue(any("4,219,197.52" in w.value for w in app.markdown))
            app.text_input[0].set_value("Budget office")
            app.text_input[1].set_value("Request closing entries")
            app.date_input[0].set_value(date(2026,12,15))
            app.checkbox[0].check()
            app.button[0].click().run()
            self.assertFalse(app.exception)
            history = Reviews(f"{tmp}/app.db").history(case)
            self.assertEqual(history.iloc[0].instruction,"Request closing entries")
            app.sidebar.radio[0].set_value("Source filings").run()
            self.assertEqual(app.dataframe[0].value.shape,(13150,16))
            next(w for w in app.radio if w.label == "Dataset").set_value("ARI").run()
            self.assertEqual(app.dataframe[0].value.shape,(29107,37))
            box("Fiscal year").set_value(2009).run()
            self.assertEqual(len(app.dataframe[0].value),1717)
            app.sidebar.radio[0].set_value("Panel coverage").run()
            self.assertEqual(len(app.dataframe[1].value),7)
            self.assertFalse(app.exception)

    def test_atomic_review(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)/"review.sqlite"
            r = Reviews(p)
            args = ["case", {}, "first", "Evidence requested", "Budget", "Plan", "2026-12-12", "", "", True]
            with closing(sqlite3.connect(p)) as db, db:
                db.execute("CREATE TRIGGER fail BEFORE INSERT ON actions BEGIN SELECT RAISE(ABORT,'failed'); END")
            with self.assertRaises(sqlite3.IntegrityError):
                r.save(*args)
            with closing(sqlite3.connect(p)) as db, db:
                self.assertEqual(db.execute("SELECT count(*) FROM cases").fetchone()[0],0)
                db.execute("DROP TRIGGER fail")
            r.save(*args)
            Reviews(p).save(*args)
            self.assertEqual(len(r.history("case")),1)
            closure = ["case", {}, "second", "Closed", "Council", "", None, "Verified", "", True]
            with self.assertRaises(ValueError):
                r.save(*closure)
            closure[-2] = "Redacted ledger 01"
            r.save(*closure)
            self.assertEqual(Reviews(p).current().iloc[0]["Review status"],"Closed")
            self.assertIsNone(r.current().iloc[0]["Due date"])


if __name__ == "__main__":
    unittest.main()
