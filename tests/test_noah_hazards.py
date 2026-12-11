import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import unittest

import duckdb
import pandas as pd

from analysis.noah_hazard_insights import regional_comparison
from scripts.build_noah_hazards import archive_shapefile, build_overlay_engine, lgu_hazard_areas


class NoahHazardTests(unittest.TestCase):
    def test_samar_archive_uses_its_own_shapefile(self):
        with TemporaryDirectory() as temporary:
            directory = Path(temporary)
            for name in ("Samar", "EasternSamar", "NorthernSamar"):
                (directory / f"{name}_StormSurge_SSA4.shp").touch()
            self.assertEqual(archive_shapefile(directory, "Samar.zip").stem, "Samar_StormSurge_SSA4")

    def test_overlay_unions_duplicates_and_assigns_cross_severity_overlap_to_highest(self):
        if not shutil.which("cargo"):
            self.skipTest("Cargo is required to test the NOAH archive builder")
        overlay_engine = build_overlay_engine()
        with duckdb.connect() as db:
            try:
                db.execute("LOAD spatial")
            except duckdb.IOException as exc:
                self.skipTest(f"NOAH spatial build extension unavailable: {exc}")
            db.execute("SET geometry_always_xy = true")
            db.execute("""
                CREATE TEMP TABLE haz_raw AS
                SELECT level, ST_MakeEnvelope(west, 0, east, 0.04) AS g
                FROM (VALUES (3, 0, 0.03), (3, 0, 0.03), (2, 0.02, 0.05), (1, 0.04, 0.06))
                AS amounts(level, west, east)
                UNION ALL
                SELECT 3, ST_GeomFromText(
                    'POLYGON ((1 0, 1.06 0, 1.06 0.04, 1 0.04, 1 0),
                    (1.02 0.01, 1.04 0.01, 1.04 0.03, 1.02 0.03, 1.02 0.01))'
                )
            """)
            geometry = {"type": "Polygon", "coordinates": [[[0, 0], [0.06, 0], [0.06, 0.04], [0, 0.04], [0, 0]]]}
            window = {"type": "Polygon", "coordinates": [[[1.01, 0.01], [1.05, 0.01],
                                                            [1.05, 0.03], [1.01, 0.03], [1.01, 0.01]]]}
            targets = [{"psgc": key, "geom_geojson": json.dumps(shape)}
                       for key, shape in (("overlap", geometry), ("hole", window))]
            [(window_area,)] = db.sql("SELECT ST_Area_Spheroid(ST_MakeEnvelope(1.01, 0.01, 1.05, 0.03))").fetchall()
            for partition in (False, True):
                with self.subTest(partition=partition):
                    [(_, high, medium, low), (_, high_around_hole, _, _)] = lgu_hazard_areas(
                        db, targets, overlay_engine, partition=partition,
                    )
                    total = high + medium + low
                    self.assertAlmostEqual(high / total, 0.5, places=6)
                    self.assertAlmostEqual(medium / total, 1 / 3, places=6)
                    self.assertAlmostEqual(low / total, 1 / 6, places=6)
                    self.assertAlmostEqual(high_around_hole / window_area, 0.5, places=6)

    def test_regional_comparison_uses_one_area_per_psgc_and_the_same_regions(self):
        lgus = pd.DataFrame({
            "psgc": ["a", "a", "b", "c", "d"],
            "REGION": ["Region IV-B", "Region IV-B", "Region I", "BARMM", "Region I"],
            "LGU TYPE": ["Municipality", "Municipality", "City", "City", "Province"],
            "flood_100yr_covered": [True] * 5,
            "flood_100yr_high_km2": [2, 2, 1, 5, 10],
            "flood_100yr_med_km2": [4, 4, 3, 5, 10],
        })
        contracts = pd.DataFrame({"region": ["MIMAROPA", "Region I"], "contract_cost": [10, 10], "contract_id": ["1", "2"]})
        result = regional_comparison(lgus, contracts, lgus.iloc[[0]]).set_index("region")
        self.assertEqual(result["noah_share_pct"].to_dict(), {"MIMAROPA": 60.0, "Region I": 40.0})
        self.assertEqual(result["dpwh_share_pct"].sum(), 100.0)
        self.assertEqual(result["high_exp_flagged"].to_dict(), {"MIMAROPA": 1, "Region I": 0})
