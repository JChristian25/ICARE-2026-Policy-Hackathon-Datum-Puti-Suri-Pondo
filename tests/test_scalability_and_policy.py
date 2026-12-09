"""Regression, scalability, and policy-governance tests for TATAG-PONDO."""
import asyncio
import csv
import gzip
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import urlencode

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

from suri_pondo import web
from suri_pondo.budget_flow import Evidence
from suri_pondo.connectors import load_aip_registry, load_hazard_table, philgeps_duckdb_extract
from suri_pondo.panels import Panels
from suri_pondo.quarterly import ingest_quarterly_file, screen_quarterly, validate_quarterly_frame
from suri_pondo.supplemental import Supplemental, explore_frame


ROOT = Path(__file__).resolve().parents[1]


async def _call_app(
    method: str,
    path: str,
    query_string: str = "",
    *,
    body: bytes = b"",
    headers: list[tuple[bytes, bytes]] | None = None,
) -> tuple[int, dict[str, str], bytes]:
    req_headers = list(headers or [])
    if body and not any(k.lower() == b"content-type" for k, _ in req_headers):
        req_headers.append((b"content-type", b"application/json"))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": query_string.encode("ascii"),
        "headers": req_headers,
        "client": ("127.0.0.1", 0),
        "server": ("testserver", 80),
        "scheme": "http",
        "app": web.app,
    }
    sent_body = False
    status_code = 500
    response_headers: dict[str, str] = {}
    chunks: list[bytes] = []

    async def receive():
        nonlocal sent_body
        if not sent_body:
            sent_body = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = message["status"]
            response_headers.update(
                {k.decode("latin1").lower(): v.decode("latin1") for k, v in message.get("headers", [])}
            )
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    await web.app(scope, receive, send)
    return status_code, response_headers, b"".join(chunks)


def call_json(
    method: str,
    path: str,
    query: str = "",
    *,
    payload: dict | None = None,
    headers: dict[str, str] | None = None,
    accept_gzip: bool = False,
) -> tuple[int, dict[str, str], dict | list]:
    raw_headers = [(k.lower().encode("ascii"), v.encode("utf-8")) for k, v in (headers or {}).items()]
    if accept_gzip:
        raw_headers.append((b"accept-encoding", b"gzip"))
    body = json.dumps(payload).encode("utf-8") if payload is not None else b""
    status, resp_headers, raw = asyncio.run(_call_app(method, path, query, body=body, headers=raw_headers))
    if resp_headers.get("content-encoding") == "gzip":
        decoded = gzip.decompress(raw)
    else:
        decoded = raw
    return status, resp_headers, json.loads(decoded.decode("utf-8"))


def call_raw(
    method: str,
    path: str,
    query: str = "",
    *,
    headers: dict[str, str] | None = None,
    accept_gzip: bool = False,
) -> tuple[int, dict[str, str], bytes]:
    raw_headers = [(k.lower().encode("ascii"), v.encode("utf-8")) for k, v in (headers or {}).items()]
    if accept_gzip:
        raw_headers.append((b"accept-encoding", b"gzip"))
    return asyncio.run(_call_app(method, path, query, headers=raw_headers))


class ScalabilityAndPolicyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        web.app.state.panels = Panels()
        web.app.state.flood_contracts = web.shared_flood_contracts()
        web.app.state.budget_flow = web.shared_budget_flow()

    def test_panels_spelling_splits_and_explore_cache_invalidation(self):
        panels = web.app.state.panels
        supp = web.shared_supplemental()

        self.assertEqual(
            {yr: len(panels._spelling_splits(yr)) for yr in panels.periods},
            {2019: 105, 2020: 21, 2021: 99, 2022: 110, 2023: 1, 2024: 7, 2025: 63},
        )

        df1 = explore_frame(panels, 2024, supp)
        df2 = explore_frame(panels, 2024, supp)
        self.assertIs(df1, df2)

        sample_id = next(iter(supp.boundaries))
        original_raw = supp.boundaries[sample_id]
        self.assertEqual(supp.parsed_boundary(sample_id), json.loads(original_raw))

        replacement = json.dumps({"type": "Polygon", "coordinates": [[[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 0.0]]]})
        with patch.dict(supp.boundaries, {sample_id: replacement}):
            self.assertEqual(supp.parsed_boundary(sample_id), json.loads(replacement))
        self.assertEqual(supp.parsed_boundary(sample_id), json.loads(original_raw))

        fresh_supp = Supplemental()
        df3 = explore_frame(panels, 2024, fresh_supp)
        self.assertIsNot(df1, df3)
        self.assertEqual(len(df1), len(df3))

    def test_data_quality_signals_overview_and_brief(self):
        panels = web.app.state.panels
        dq = panels.data_quality_summary(2024)
        self.assertEqual(dq["exact_100_count"], 149)
        by_region = {entry["region"]: entry for entry in dq["exact_100_by_region"]}
        self.assertIn("BARMM", by_region)
        barmm = by_region["BARMM"]
        self.assertEqual(barmm["exact_100_count"], 70)
        self.assertEqual(barmm["valid_count"], 120)
        self.assertEqual(dq["below_5pct_ari_count"], 981)

        status, _, overview = call_json("GET", "/api/overview", "year=2024&threshold=50")
        self.assertEqual(status, 200)
        self.assertEqual(overview["data_quality_summary"]["exact_100_count"], 149)

        status, _, agenda = call_json("GET", "/api/agenda", "year=2024&page_size=10")
        self.assertEqual(status, 200)
        sample = agenda["rows"][0]
        q = urlencode({"id": sample["case_id"]})
        b_status, _, brief = call_json("GET", "/api/brief", q)
        self.assertEqual(b_status, 200)
        self.assertIn("data_quality_signals", brief)

    def test_simulator_population_dedup_single_year_and_triage(self):
        status, _, sim = call_json("GET", "/api/simulator", "year=2024&threshold=50&years_required=2&capacity=25")
        self.assertEqual(status, 200)
        cap = sim["audit_capacity"]
        self.assertEqual(cap["flagged_count"], 213)
        self.assertGreater(cap["double_counted_population"], 0)
        self.assertLess(cap["flagged_population"], cap["flagged_population_raw"])
        self.assertEqual(
            cap["flagged_population"] + cap["double_counted_population"],
            cap["flagged_population_raw"],
        )
        for item in cap["basis_comparison"]:
            self.assertIn("population_overlap_removed", item)
            self.assertIn("population_covered_raw", item)
        self.assertEqual(sum(cap["triage_summary"].values()), cap["flagged_count"])
        self.assertTrue(all("triage_tier" in row for row in cap["top_queue"]))
        self.assertEqual(sim["dpwh_simulation"]["summary"]["above_abc_count"], 768)

        synth = pd.DataFrame([
            {"LGU TYPE": "Province", "psgc": "0402100000", "city_class": None, "population": 1_000_000},
            {"LGU TYPE": "City", "psgc": "0402106000", "city_class": "CC", "population": 300_000},
            {"LGU TYPE": "Municipality", "psgc": "0402101000", "city_class": None, "population": 50_000},
            {"LGU TYPE": "City", "psgc": "0402199000", "city_class": "HUC", "population": 200_000},
        ])
        deduped, raw_pop, overlap = web._deduped_population(synth)
        self.assertEqual(raw_pop, 1_550_000)
        self.assertEqual(overlap, 350_000)
        self.assertEqual(deduped, 1_200_000)

        st_1y, _, sim_1y = call_json("GET", "/api/simulator", "year=2024&threshold=50&years_required=1")
        self.assertEqual(st_1y, 200)
        self.assertEqual(sim_1y["audit_capacity"]["single_year_recovered_count"], 23)
        self.assertGreater(sim_1y["audit_capacity"]["assessable_count"], 1686)

        st, _, explorer = call_json("GET", "/api/agenda", "year=2024&years_required=1")
        self.assertEqual(st, 200)
        self.assertEqual(explorer["counts"], {"assessable": 1709, "meets": 349, "outside": 1360, "unable": 14})
        self.assertEqual(explorer["baseline_counts"]["meets"], 213)
        self.assertTrue(explorer["is_scenario"])
        self.assertEqual(
            [r["case_id"] for r in explorer["rows"]],
            [r["case_id"] for r in sim_1y["audit_capacity"]["top_queue"]],
        )
        st, _, restored = call_json("GET", "/api/agenda", "year=2024&years_required=1&q=Gapan")
        self.assertEqual(st, 200)
        self.assertTrue(restored["rows"][0]["scenario_meets"])
        self.assertEqual(restored["rows"][0]["Result"], "Unable to assess")
        st, _, mapped = call_json("GET", "/api/explore/map", "year=2024&years_required=1&q=Gapan&result=Meets+review+rule")
        self.assertEqual(st, 200)
        self.assertTrue(mapped["features"][0]["properties"]["scenario_meets"])
        st, _, exported = call_raw("GET", "/api/agenda.csv", "year=2024&years_required=1&q=Gapan")
        self.assertEqual(st, 200)
        self.assertIn(b"Scenario result", exported)
        self.assertIn(b"Gapan City", exported)

    def test_agenda_csv_map_filters_gzip_cache_and_health(self):
        st_h, hdr_h, health = call_json("GET", "/api/health")
        self.assertEqual(st_h, 200)
        self.assertEqual(health["status"], "ok")
        self.assertEqual(health["periods"], 7)
        self.assertFalse(health["dockets_enabled"])
        self.assertIn("cache-control", hdr_h)

        st_a, _, agenda = call_json("GET", "/api/agenda", "year=2024&page_size=10")
        self.assertEqual(st_a, 200)
        self.assertIn("triage_tier", agenda["rows"][0])

        st_c, _, csv_bytes = call_raw("GET", "/api/agenda.csv", "year=2024")
        self.assertEqual(st_c, 200)
        header = next(csv.reader(io.StringIO(csv_bytes.decode("utf-8"))))
        self.assertNotIn("triage_tier", header)

        st_m, hdr_m, raw_gz = call_raw("GET", "/api/explore/map", "year=2024", accept_gzip=True)
        self.assertEqual(st_m, 200)
        self.assertEqual(hdr_m.get("content-encoding"), "gzip")
        self.assertIn("cache-control", hdr_m)
        uncompressed = gzip.decompress(raw_gz)
        self.assertLess(len(raw_gz), len(uncompressed))
        map_payload = json.loads(uncompressed.decode("utf-8"))
        self.assertIn("decline", map_payload["features"][0]["properties"])
        if map_payload["unmapped_lgus"]:
            self.assertIn("decline", map_payload["unmapped_lgus"][0])

        st_d, _, decl_map = call_json("GET", "/api/explore/map", "year=2024&decline=1")
        self.assertEqual(st_d, 200)
        total_decl = decl_map["mapped_count"] + decl_map["unmapped_count"]
        self.assertGreater(total_decl, 0)
        self.assertTrue(all(f["properties"]["decline"] for f in decl_map["features"]))

        st_r, _, meets_map = call_json("GET", "/api/explore/map", "year=2024&result=Meets%20review%20rule")
        self.assertEqual(st_r, 200)
        self.assertEqual(meets_map["mapped_count"] + meets_map["unmapped_count"], 213)

        st_b, _, bbox_map = call_json("GET", "/api/explore/map", "year=2024&bbox=120.0,14.0,122.0,15.0")
        self.assertEqual(st_b, 200)
        self.assertLess(bbox_map["mapped_count"], map_payload["mapped_count"])

        st_bad, _, _ = call_json("GET", "/api/explore/map", "year=2024&bbox=not-a-bbox")
        self.assertEqual(st_bad, 422)

    def test_flood_contracts_metrics_regions_map_and_duckdb_active(self):
        from suri_pondo.flood_contracts import router as fc_router

        for route in fc_router.routes:
            self.assertEqual(getattr(route, "methods", set()), {"GET"})

        st_list, _, fc_list = call_json("GET", "/api/flood-contracts", "reason=all")
        self.assertEqual(st_list, 200)
        self.assertIn("above_abc", fc_list["rows"][0])
        self.assertIn("peer_fence", fc_list["rows"][0])

        st_one, _, dossier = call_json("GET", "/api/flood-contracts/22GP0062")
        self.assertEqual(st_one, 200)
        self.assertIn("above_abc", dossier["price"])
        self.assertIn("above_abc_note", dossier["price"])
        self.assertIn("peer_median_pct", dossier["price"])

        st_rm_all, _, rm_all = call_json("GET", "/api/flood-contracts/regions-map")
        self.assertEqual(st_rm_all, 200)
        self.assertEqual(rm_all["national_summary"]["total_contracts"], 9646)

        st_rm_q, _, rm_q = call_json("GET", "/api/flood-contracts/regions-map", "reason=all&q=22GP0062")
        self.assertEqual(st_rm_q, 200)
        self.assertEqual(rm_q["national_summary"]["total_contracts"], 1)

        st_rm_r, _, rm_r = call_json("GET", "/api/flood-contracts/regions-map", "region=Region%20VI&reason=schedule")
        self.assertEqual(st_rm_r, 200)
        self.assertLess(rm_r["national_summary"]["total_contracts"], 9646)
        self.assertGreater(rm_r["national_summary"]["total_contracts"], 0)

        st_ap, _, ap = call_json("GET", "/api/flood-contracts/active-portfolio", "page_size=10")
        self.assertEqual(st_ap, 200)
        self.assertEqual(ap["summary"]["active_pipeline_contracts"], 7948)
        self.assertEqual(ap["summary"]["status_counts"]["On-Going"], 6761)
        self.assertEqual(ap["summary"]["status_counts"]["Terminated"], 136)
        self.assertEqual(ap["summary"]["status_counts"]["Not Yet Started"], 118)
        self.assertEqual(ap["summary"]["status_counts"]["For Procurement"], 933)
        self.assertEqual(len(ap["rows"]), 10)

        st_term, _, ap_term = call_json("GET", "/api/flood-contracts/active-portfolio", "status=Terminated&page_size=10")
        self.assertEqual(st_term, 200)
        self.assertEqual(ap_term["total"], 136)

    def test_project_imagery_matches_contracts_across_both_dpwh_views(self):
        pilot_status, _, pilot = call_json("GET", "/api/flood-contracts/22GP0062")
        self.assertEqual(pilot_status, 200)
        self.assertEqual(pilot["photo_summary"], {
            "photo_count": 2, "latest_photo_timestamp": "2025-09-25T07:21:00.611000",
        })

        active_status, _, active = call_json("GET", "/api/flood-contracts/24i00009/imagery")
        self.assertEqual(active_status, 200)
        self.assertEqual(active["contract_id"], "24I00009")
        self.assertEqual(active["latitude"], 11.2373611)
        self.assertIsNone(active["actual_date"])
        self.assertEqual(active["photo_summary"]["photo_count"], 208)

        no_coords_status, _, no_coords = call_json("GET", "/api/flood-contracts/16I00099/imagery")
        self.assertEqual(no_coords_status, 200)
        self.assertIsNone(no_coords["latitude"])
        self.assertIsNone(no_coords["longitude"])
        self.assertEqual(no_coords["photo_summary"], {"photo_count": 0, "latest_photo_timestamp": None})

        unknown_status, _, _ = call_json("GET", "/api/flood-contracts/not-a-contract/imagery")
        self.assertEqual(unknown_status, 404)

    def test_nir_continuity_recovery(self):
        st_25, _, c25 = call_json("GET", "/api/continuity", "year=2025&threshold=50")
        self.assertEqual(st_25, 200)
        self.assertEqual(c25["recovered_pairs_count"], 63)
        self.assertEqual(c25["recovered_meets_count"], 18)
        self.assertEqual(c25["continuity_assessable"], 1695)
        self.assertEqual(c25["continuity_meets"], 217)

        st_24, _, c24 = call_json("GET", "/api/continuity", "year=2024&threshold=50")
        self.assertEqual(st_24, 200)
        self.assertEqual(c24["recovered_pairs_count"], 7)
        self.assertEqual(c24["recovered_meets_count"], 2)

    def test_quarterly_lift_validation_ingestion_and_api(self):
        with patch.dict(os.environ, {"TATAG_PONDO_QUARTERLY_PATH": ""}, clear=False):
            st_off, _, q_off = call_json("GET", "/api/quarterly/status")
            self.assertEqual(st_off, 200)
            self.assertFalse(q_off["configured"])

        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            csv_path = tmp_dir / "lift_q2.csv"
            pq_path = tmp_dir / "lift_q2.parquet"
            csv_path.write_text(
                "fiscal_year,quarter,psgc,region,province,lgu_name,lgu_type,"
                "app_70,obligated_70,disbursed_70,app_30,obligated_30,disbursed_30\n"
                "2026,2,0402106000,Region IV-A,Cavite,Dasmarinas City,Cities,1000.00,600.00,200.00,400.00,100.00,80.00\n"
                "2026,2,0702217000,Region VII,Cebu,Cebu City,Cities,2000.00,300.00,250.00,800.00,200.00,150.00\n"
                "2026,5,1234567890,Region I,Ilocos Norte,Bad Row,Municipalities,100.00,10.00,10.00,50.00,5.00,5.00\n"
                "2026,2,badpsgc,Region I,Ilocos Norte,Bad PSGC,Municipalities,100.00,10.00,10.00,50.00,5.00,5.00\n",
                encoding="utf-8",
            )
            report = ingest_quarterly_file(csv_path, pq_path)
            self.assertEqual(report["input_rows"], 4)
            self.assertEqual(report["valid_rows"], 2)
            self.assertEqual(report["rejected_rows"], 2)
            self.assertTrue(pq_path.is_file())

            with self.assertRaises(ValueError):
                validate_quarterly_frame(pd.DataFrame([{"fiscal_year": 2026}]))

            proc = subprocess.run(
                [sys.executable, str(ROOT / "scripts/ingest_quarterly_ldrrmf.py"), str(csv_path), "--output", str(tmp_dir / "cli.parquet")],
                capture_output=True,
                text=True,
                check=True,
            )
            cli_out = json.loads(proc.stdout)
            self.assertEqual(cli_out["valid_rows"], 2)

            with patch.dict(os.environ, {"TATAG_PONDO_QUARTERLY_PATH": str(pq_path)}, clear=False):
                st_on, _, q_on = call_json("GET", "/api/quarterly/status")
                self.assertEqual(st_on, 200)
                self.assertTrue(q_on["configured"])
                self.assertEqual(q_on["rows"], 2)

                st_sc, _, sc = call_json("GET", "/api/quarterly/screen", "fiscal_year=2026&quarter=2")
                self.assertEqual(st_sc, 200)
                self.assertEqual(sc["summary"]["total_lgus"], 2)
                self.assertEqual(sc["summary"]["below_obligation_pace"], 1)
                self.assertEqual(sc["summary"]["cash_lag_cases"], 1)

    def test_quarterly_cash_lag_uses_exact_peso_amounts_at_the_cutoff(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "quarter.csv"
            path.write_text(
                "fiscal_year,quarter,psgc,region,province,lgu_name,lgu_type,"
                "app_70,obligated_70,disbursed_70,app_30,obligated_30,disbursed_30\n"
                "2026,2,0402106000,IV-A,Cavite,At cutoff,City,100.00,32.05,7.05,40.00,0,0\n"
                "2026,2,0702217000,VII,Cebu,Below cutoff,City,100.00,32.04,7.05,40.00,0,0\n",
                encoding="utf-8",
            )
            result = screen_quarterly(path, quarter=2)
        self.assertEqual(result["summary"]["cash_lag_cases"], 1)
        self.assertEqual({r["lgu_name"]: r["cash_lag_flag"] for r in result["rows"]},
                         {"At cutoff": True, "Below cutoff": False})

    def test_opt_in_sqlite_wal_dockets_rbac_and_audit_log(self):
        with patch.dict(os.environ, {"TATAG_PONDO_DOCKET_DB": ""}, clear=False):
            st_off, _, d_off = call_json("GET", "/api/dockets/status")
            self.assertEqual(st_off, 200)
            self.assertFalse(d_off["enabled"])
            st_503, _, _ = call_json("POST", "/api/dockets", payload={"title": "Blocked"})
            self.assertEqual(st_503, 503)

        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "dockets.sqlite3"
            env = {
                "TATAG_PONDO_DOCKET_DB": str(db_path),
                "TATAG_PONDO_API_TOKEN": "top-secret-token",
            }
            with patch.dict(os.environ, env, clear=False):
                st_no_tok, _, _ = call_json("POST", "/api/dockets", payload={"title": "No token"})
                self.assertEqual(st_no_tok, 401)

                st_view, _, _ = call_json(
                    "POST",
                    "/api/dockets",
                    payload={"title": "Viewer blocked"},
                    headers={"X-Tatag-Token": "top-secret-token", "X-Tatag-Role": "viewer"},
                )
                self.assertEqual(st_view, 403)

                analyst_hdrs = {
                    "X-Tatag-Token": "top-secret-token",
                    "X-Tatag-Role": "analyst",
                    "X-Tatag-Actor": "analyst-a",
                }
                st_create, _, created = call_json(
                    "POST",
                    "/api/dockets",
                    payload={"authority": "local", "title": "FY2024 RDRRMC Hearing"},
                    headers=analyst_hdrs,
                )
                self.assertEqual(st_create, 200)
                did = created["docket_id"]
                self.assertEqual(created["version"], 1)

                st_patch, _, patched = call_json(
                    "PATCH",
                    f"/api/dockets/{did}",
                    payload={"title": "Updated Hearing", "expected_version": 1},
                    headers=analyst_hdrs,
                )
                self.assertEqual(st_patch, 200)
                self.assertEqual(patched["version"], 2)

                st_conflict, _, _ = call_json(
                    "PATCH",
                    f"/api/dockets/{did}",
                    payload={"title": "Stale", "expected_version": 1},
                    headers=analyst_hdrs,
                )
                self.assertEqual(st_conflict, 409)

                case_key = "Provinces|Region IV-A|Cavite|Cavite"
                st_close_denied, _, _ = call_json(
                    "POST",
                    f"/api/dockets/{did}/cases/{case_key}/disposition",
                    payload={"status": "verified_closed", "explanation_category": "procurement_delay"},
                    headers=analyst_hdrs,
                )
                self.assertEqual(st_close_denied, 403)

                st_req, _, _ = call_json(
                    "POST",
                    f"/api/dockets/{did}/cases/{case_key}/disposition",
                    payload={"status": "requested", "assigned_office": "PDRRMO"},
                    headers=analyst_hdrs,
                )
                self.assertEqual(st_req, 200)

                chair_hdrs = {
                    "X-Tatag-Token": "top-secret-token",
                    "X-Tatag-Role": "chair",
                    "X-Tatag-Actor": "rd-chair",
                }
                st_close_ok, _, closed = call_json(
                    "POST",
                    f"/api/dockets/{did}/cases/{case_key}/disposition",
                    payload={"status": "verified_closed", "explanation_category": "procurement_delay"},
                    headers=chair_hdrs,
                )
                self.assertEqual(st_close_ok, 200)
                self.assertEqual(closed["status"], "verified_closed")

                st_log, _, audit = call_json("GET", f"/api/dockets/{did}/audit-log")
                self.assertEqual(st_log, 200)
                actions = [entry["action"] for entry in audit["entries"]]
                self.assertEqual(actions, ["create_docket", "patch_docket", "set_disposition", "set_disposition"])

                st_budget, _, budget_docket = call_json(
                    "POST",
                    "/api/dockets",
                    payload={
                        "authority": "budget",
                        "title": "FY2024 Rail Oversight Packet",
                        "payload": {"nationalBudgetCases": [{"caseId": "fy2024-mmsp-phase1"}]},
                    },
                    headers=analyst_hdrs,
                )
                self.assertEqual(st_budget, 200)
                self.assertEqual(budget_docket["authority"], "budget")
                self.assertEqual(
                    budget_docket["payload"]["nationalBudgetCases"][0]["caseId"],
                    "fy2024-mmsp-phase1",
                )

                conn = sqlite3.connect(db_path)
                try:
                    mode = conn.execute("PRAGMA journal_mode").fetchone()[0]
                finally:
                    conn.close()
                self.assertEqual(str(mode).lower(), "wal")

    def test_budget_flow_psgc_evidence_bbox_and_validation(self):
        from suri_pondo.budget_flow import BudgetFlow

        flow = web.shared_budget_flow()
        sample = next(r for r in flow.rows.values() if r.get("psgc"))

        with tempfile.TemporaryDirectory() as tmp:
            ev_path = Path(tmp) / "evidence.json"
            ev_path.write_text(
                json.dumps({
                    "year": 2026,
                    "lgu": {},
                    "psgc_lgu": {
                        sample["psgc"]: {
                            "finding": {
                                "status": "Compliant",
                                "rule": "DBM LBM 92-B",
                                "reason": "PSGC-keyed sample finding",
                                "office": "BLGF",
                                "due": "2026-06-30",
                                "reference": "REF-2026-001",
                            }
                        }
                    },
                    "transfers": [],
                }),
                encoding="utf-8",
            )
            custom = BudgetFlow(evidence_path=ev_path)
            self.assertIn(sample["id"], custom._psgc_evidence_by_id)
            detail = custom.detail(sample["id"])
            self.assertEqual(detail["finding"]["reason"], "PSGC-keyed sample finding")

            bad_unknown = Path(tmp) / "unknown.json"
            bad_unknown.write_text(
                json.dumps({"year": 2026, "psgc_lgu": {"9999999999": {}}}),
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                _ = BudgetFlow(evidence_path=bad_unknown).evidence

            bad_dup = Path(tmp) / "collision.json"
            bad_dup.write_text(
                json.dumps({
                    "year": 2026,
                    "lgu": {sample["id"]: {}},
                    "psgc_lgu": {sample["psgc"]: {}},
                }),
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                _ = BudgetFlow(evidence_path=bad_dup).evidence

        st_all, _, bf_all = call_json("GET", "/api/budget-flow/map")
        st_box, _, bf_box = call_json("GET", "/api/budget-flow/map", "bbox=120.0,14.0,122.0,15.0")
        st_bad, _, _ = call_json("GET", "/api/budget-flow/map", "bbox=bad")
        self.assertEqual(st_all, 200)
        self.assertEqual(st_box, 200)
        self.assertLess(len(bf_box["features"]), len(bf_all["features"]))
        self.assertEqual(st_bad, 422)

    def test_public_infrastructure_catalog_preserves_source_evidence_and_filters(self):
        status, _, catalog = call_json("GET", "/api/infrastructure")
        self.assertEqual(status, 200)
        self.assertEqual(catalog["coverage"], {"dpwh": True, "philgeps": True, "selected": True})
        self.assertEqual(catalog["options"]["agencies"]["DPWH"], 248220)
        self.assertGreater(catalog["total"], 248220)
        self.assertEqual(len(catalog["rows"]), catalog["page_size"])
        budget = next(row for row in catalog["rows"] if row["reference"] == "200000200003000")
        self.assertEqual((budget["agency"], budget["stage"], budget["amount_php"]),
                         ("Judiciary", "Budget", 2688606000))

        status, _, awards = call_json("GET", "/api/infrastructure", urlencode({
            "agency": "LGUs", "sector": "Local civic facilities", "stage": "Award",
            "search": "2024-REG-V-022-03", "period": 2025, "page": 99,
        }))
        self.assertEqual(status, 200)
        self.assertEqual((awards["total"], awards["page"]), (1, 1))
        award, = awards["rows"]
        self.assertIn("BARANGAY MAHABA", award["title"])
        self.assertEqual(award["amount_label"], "Reported award amount")
        self.assertTrue(award["source_url"].startswith("https://"))

        _, _, locations = call_json("GET", "/api/infrastructure", urlencode({
            "agency": "Judiciary", "location": "Region IV",
        }))
        self.assertEqual(locations["total"], 0)
        _, _, locations = call_json("GET", "/api/infrastructure", urlencode({
            "agency": "Judiciary", "location": "Region IV-A",
        }))
        self.assertEqual(locations["rows"][0]["reference"], "SC-BAC-HOJ-2025-38")

    def test_supplemental_snapshots_connectors_and_staging_external(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            ext_root = tmp_dir / "external"
            snap_dir = ext_root / "snapshot-abc123" / "derived"
            snap_dir.mkdir(parents=True)
            pq.write_table(
                pa.table({"REGION": ["Region I"], "PROVINCE": ["Ilocos Norte"], "LGU TYPE": ["Cities"],
                          "LGU NAME": ["Laoag City"], "psgc": ["0102812000"], "population": [120000],
                          "population_year": [2024], "boundary_id": ["Cities-1"], "income_class": ["3rd"],
                          "city_class": ["CC"], "psgc_name": ["Laoag City"]}),
                snap_dir / "lgu_population.parquet",
            )
            (ext_root / "CURRENT").write_text("snapshot-abc123\n", encoding="ascii")
            supp = Supplemental(root=ext_root)
            self.assertEqual(supp.snapshot_root, ext_root / "snapshot-abc123")
            self.assertEqual(len(supp.populations), 1)

            (ext_root / "CURRENT").write_text("../escape\n", encoding="ascii")
            with self.assertRaises(ValueError):
                _ = Supplemental(root=ext_root).snapshot_root

            hazard_csv = tmp_dir / "hazards.csv"
            hazard_csv.write_text(
                "psgc,indicator_label,value,unit,source_label,source_url,note\n"
                "0402100000,Flood Susceptibility Index,78.5,%,MGB Hazard Map,https://example.test/mgb,High exposure\n",
                encoding="utf-8",
            )
            hazards = load_hazard_table(hazard_csv)
            self.assertIn("0402100000", hazards)

            aip_json = tmp_dir / "aip.json"
            aip_json.write_text(
                json.dumps([
                    {
                        "region": "Region IV-A", "province": "Cavite", "lgu": "Cavite", "type": "Provinces",
                        "year": 2024, "psgc": "0402100000", "document": "FY2024 AIP",
                        "source": "https://example.test/aip",
                        "activities": [{"reference": "AIP-1", "name": "Drainage desilting", "plannedPhp": 2500000}],
                    }
                ]),
                encoding="utf-8",
            )
            self.assertEqual(len(load_aip_registry(aip_json)), 1)

            with patch.dict(
                os.environ,
                {"TATAG_PONDO_HAZARD_PATH": str(hazard_csv), "TATAG_PONDO_AIP_PATH": str(aip_json)},
                clear=False,
            ):
                st_aip, _, aip_resp = call_json("GET", "/api/aip")
                self.assertEqual(st_aip, 200)
                self.assertEqual(len(aip_resp["programs"]), 1)

                b_status, _, brief = call_json(
                    "GET",
                    "/api/brief",
                    urlencode({"id": '[2024, "Region IV-A", "Cavite", "Cavite", "Province"]'}),
                )
                self.assertEqual(b_status, 200)
                self.assertEqual(brief["hazard_context"]["status"], "available")

            bulk_gz = tmp_dir / "agency_awards.csv.gz"
            with gzip.open(bulk_gz, "wt", encoding="utf-8") as fh:
                fh.write("agency,reference_id,contract_no,title,procuring_entity,award_date,fiscal_year,award_amount_php,awardee_name,source_url\n")
                fh.write("lgu-alpha,REF-1,C-1,Supply of DRRM Rescue Boat,MDRRMO,2024-03-01,2024,1500000,Acme Corp,https://example.test/1\n")
                fh.write("lgu-alpha,REF-2,C-2,Drainage Canal Rehabilitation,Engineering,2024-04-01,2024,900000,Beta Builders,https://example.test/2\n")
                fh.write("other-lgu,REF-3,C-3,Office Paper,Admin,2024-05-01,2024,5000,Gamma Trading,https://example.test/3\n")
            retained, summary = philgeps_duckdb_extract(
                bulk_gz,
                {"lgu-alpha": {"lgu_name": "Alpha", "province": "Test", "region": "Region I"}},
                fiscal_year=2024,
            )
            self.assertEqual(len(retained), 2)
            self.assertEqual(summary["agencies"][0]["direct_count"], 1)
            self.assertEqual(summary["agencies"][0]["related_count"], 1)

            stage_dest = tmp_dir / "staged_external"
            subprocess.run(
                [sys.executable, str(ROOT / "deploy/stage_cloud_run.py"), str(stage_dest), "--data-mode", "external"],
                check=True,
                capture_output=True,
                text=True,
            )
            self.assertTrue((stage_dest / "suri_pondo" / "web.py").is_file())
            self.assertTrue((stage_dest / "frontend" / "dist" / "index.html").is_file())
            staged_data = sorted(p.relative_to(stage_dest).as_posix() for p in (stage_dest / "data").rglob("*") if p.is_file())
            register = "data/national_budget/cases.json"
            self.assertEqual(staged_data, [
                "data/infrastructure/philgeps_works_awards.parquet",
                "data/infrastructure/selected_records.json",
                register,
            ])
            self.assertEqual((stage_dest / register).read_bytes(), (ROOT / register).read_bytes())
            self.assertEqual((stage_dest / "suri_pondo" / "besf_actuals.json").read_bytes(),
                             (ROOT / "data" / "national_budget" / "besf_actuals.json").read_bytes())


if __name__ == "__main__":
    unittest.main()
