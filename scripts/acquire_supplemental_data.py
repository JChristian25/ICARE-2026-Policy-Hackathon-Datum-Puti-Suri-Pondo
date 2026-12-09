#!/usr/bin/env python3
"""Acquire public sources once and rebuild the offline Suri-Pondo snapshots."""
from argparse import ArgumentParser
from collections import defaultdict
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from email.utils import parsedate_to_datetime
from hashlib import file_digest
import gzip
import json
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
import time
import unicodedata

import duckdb
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import requests

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from suri_pondo.flood_contracts import shared_flood_contracts
from suri_pondo.panels import BASE, KEY, MEETS, Panels

EXTERNAL = ROOT / "data/external"
RAW = EXTERNAL / "raw"
HOST = "https://lovethephilippines.com"
SNAPSHOT = "2026-11-02"
NATIONAL = f"{HOST}/open/files/{SNAPSHOT}/national"
SOURCES = {
    "lgu_summaries.parquet": (f"{NATIONAL}/lgu_summaries.parquet",
                             "fc0c90dc889ec59157100567ba5bc318bb4ab878510aa7feafb14a34ff099d5a"),
    "lgu_stats.csv.gz": (f"{HOST}/data/files/lgu_stats.csv.gz",
                         "60d9b1aac72afb0bbba683b688577fbae6e62347a077df79acc5bc224634128e"),
    "projects.parquet": (f"{NATIONAL}/projects.parquet",
                          "ae7d2415c5afc16ff871777ab0e16fa96550e10cfc44f06524390c0b8f2a3f99"),
}
TYPES = {"Province": "Prov", "City": "City", "Municipality": "Mun"}
POP_FIELDS = ["psgc", "name", "level", "province_psgc", "region_psgc", "income_class",
              "population_2024", "psgc_release"]
FUNDING_STATUS = "Unverified in PhilGEPS notice (confirm against LDRRMF subledger)"
HAZARD_FINDINGS = [
    "UP NOAH Studio publishes scenario-based map layers and GIS shapefile downloads: https://noah.up.edu.ph/.",
    "HazardHunterPH offers location reports and selected analytics exports. Its FAQ directs users to custodians "
    "for underlying data: https://hazardhunter.georisk.gov.ph/faqs. "
    "GeoAnalyticsPH offers interactive analyses: https://geoanalytics.georisk.gov.ph/.",
    "No direct, documented nationwide LGU-level bulk table with a common PSGC, vintage and exposure methodology was verified.",
]
PILOT = (
    ("Cebu City", "Cebu", "City", "city-of-cebu", ""),
    ("Pasig City", "Metro Manila", "City", "city-of-pasig", ""),
    ("Davao City", "Davao Del Sur", "City", "city-of-davao", ""),
    ("Caluya", "Antique", "Municipality", "municipality-of-caluya-antique", ""),
    ("Liloan", "Cebu", "Municipality", "municipality-of-liloan-cebu", ""),
    ("Marilao", "Bulacan", "Municipality", "municipality-of-marilao-bulacan", ""),
    ("Rizal", "Rizal", "Province", "province-of-rizal", "Rizal"),
    ("Batangas", "Batangas", "Province", "province-of-batangas", "Batangas"),
    ("Cavite", "Cavite", "Province", "province-of-cavite", "Cavite"),
    ("Cagayan", "Cagayan", "Province", "province-of-cagayan", "Cagayan"),
)


def sha256(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


class Downloader:
    def __init__(self, offline=False):
        self.offline = offline
        self.next_request = 0.0
        self.session = requests.Session()

    def fetch(self, name, url, *, expected=None, params=None):
        path = RAW / name
        if path.exists():
            if expected and sha256(path) != expected:
                raise ValueError(f"{path}: cached SHA-256 mismatch")
            return path
        if self.offline:
            raise FileNotFoundError(f"Offline cache is missing {name}")
        for attempt in range(4):
            time.sleep(max(0, self.next_request - time.monotonic()))
            try:
                with self.session.get(url, params=params, timeout=(15, 75), stream=True) as response:
                    if response.status_code == 429:
                        retry = response.headers.get("Retry-After", "")
                        try:
                            wait = float(retry)
                        except ValueError:
                            try:
                                wait = (parsedate_to_datetime(retry) - datetime.now(UTC)).total_seconds()
                            except (TypeError, ValueError):
                                wait = 0
                        self.next_request = time.monotonic() + max(wait, 6 * 2 ** attempt)
                        continue
                    response.raise_for_status()
                    temporary = path.with_name(path.name + ".part")
                    try:
                        with temporary.open("wb") as stream:
                            for chunk in response.iter_content(1024 * 1024):
                                stream.write(chunk)
                        if expected and sha256(temporary) != expected:
                            raise ValueError(f"{name}: downloaded SHA-256 mismatch")
                        temporary.replace(path)
                    finally:
                        temporary.unlink(missing_ok=True)
                    return path
            finally:
                self.next_request = max(self.next_request, time.monotonic() + 6.0)
        raise RuntimeError(f"{url}: HTTP 429 after four attempts")


def normalized(value):
    value = str(value).replace("ãƒâ€˜", "ñ").replace("ã‘", "ñ")
    value = unicodedata.normalize("NFKD", value.casefold())
    value = "".join(c for c in value if not unicodedata.combining(c))
    value = re.sub(r"\s+(?:city)\s*$", "", value.strip())
    value = re.sub(r"\s*\([^)]*\)\s*$", "", value)
    value = re.sub(r"\bgen\.?(?=\s)", "general", value)
    value = re.sub(r"\bpres\.?(?=\s)", "president", value)
    value = re.sub(r"^(city|municipality|province) of\s+|\s+city$", "", value)
    value = re.sub(r"\b(sto|sta)\.?\b", lambda m: {"sto": "santo", "sta": "santa"}[m[1]], value)
    value = re.sub(r"[^a-z0-9]", "", value)
    return value


# Names are scoped to BLGF province and type, with an explicit PSGC for each alias.
ALIASES = {
    ("Misamis Occidental", "Ozamis City", "City"): "1004210000",
    ("Lanao Del Sur", "Bumbaran", "Municipality"): "1903637000",
    ("Basilan", "Isabela City", "City"): "0990101000",
    ("Basilan", "Isabela City (Basilan)", "City"): "0990101000",
    ("Maguindanao", "Cotabato City", "City"): "1908703000",
    ("Quezon", "Lucena City", "City"): "0431200000",  # Source label carries footnote a/.
    ("Cebu", "Cordoba", "Municipality"): "0702220000",
    ("Northern Samar", "Lavesares", "Municipality"): "0804811000",
    ("Rizal", "Pililia", "Municipality"): "0405810000",
    ("Zamboanga Del Norte", "Bacungan", "Municipality"): "0907226000",
    ("Zamboanga Del Norte", "Bacungan (Leon B. Postigo)", "Municipality"): "0907226000",
    ("Zamboanga Del Sur", "Vincenzo Sagun", "Municipality"): "0907341000",
    ("Zamboanga Sibugay", "Roseller T. Lim", "Municipality"): "0908312000",
    ("Misamis Occidental", "Don Victoriano Chiongbian", "Municipality"): "1004217000",
    ("Misamis Occidental", "Don Victoriano Chiongbian (Don Mariano Marcos)", "Municipality"): "1004217000",
    # PSGC 2Q 2026 rename under RA 11814, and explicit current PSGC spellings.
    ("Davao Del Norte", "San Isidro", "Municipality"): "1102324000",
    ("South Cotabato", "Korondal City", "City"): "1206306000",
    ("Masbate", "Pio V. Corpuz", "Municipality"): "0504116000",
    ("Masbate", "Pio V. Corpuz (Limbuhan)", "Municipality"): "0504116000",
    ("Palawan", "Rizal", "Municipality"): "1705323000",
    ("Palawan", "Rizal (Marcos)", "Municipality"): "1705323000",
    ("Maguindanao", "Shariff Saydona Mustahpa", "Municipality"): "1908821000",
    ("Maguindanao", "Datu Montawal", "Municipality"): "1908815000",
    ("Maguindanao Del Sur", "Datu Montawal", "Municipality"): "1908815000",

}


PROVINCE_ALIASES = {"westernsamar": "samar", "compostelavalley": "davaodeoro", "northcotabato": "cotabato"}


def population_snapshot(panels, parquet, csv):
    lgu = pd.read_parquet(parquet, columns=POP_FIELDS)
    csv_lgu = pd.read_csv(csv, dtype=str, usecols=[*POP_FIELDS, "city_class"])
    lgu = lgu[lgu.level.isin(TYPES.values())].copy()
    assert lgu.psgc.str.fullmatch(r"[0-9]{10}").all() and lgu.psgc.is_unique
    assert lgu.psgc_release.eq("PSGC-3Q-2026").all()
    lgu = lgu.merge(csv_lgu[["psgc", "city_class", "population_2024", "psgc_release"]],
                    on="psgc", suffixes=("", "_csv"), validate="one_to_one", how="left")
    assert lgu.psgc_release.eq(lgu.psgc_release_csv).all()
    lgu["population_2024_csv"] = pd.to_numeric(lgu.population_2024_csv, errors="raise")
    assert lgu.population_2024.fillna(-1).eq(lgu.population_2024_csv.fillna(-1)).all()
    by_code = lgu.set_index("psgc").to_dict("index")
    for code, expected in {"0702200000": 3400522, "0730600000": 965332, "0102800000": 618850}.items():
        assert by_code[code]["population_2024"] == expected
    nta_base = BASE / "NTA"
    current_marker = nta_base / "CURRENT"
    if current_marker.is_file():
        generation = current_marker.read_text(encoding="ascii").strip()
        if not generation.startswith("snapshot-") or Path(generation).name != generation:
            raise ValueError("Invalid Budget Flow snapshot reference.")
        nta_dir = nta_base / generation
    else:
        nta_dir = nta_base
    nta = pd.read_parquet(nta_dir / "allotments.parquet", columns=["id", "psgc", "mapped", "kind"])
    nta = nta[nta.mapped & nta.psgc.notna() & nta.kind.isin(TYPES)]
    assert nta.psgc.is_unique and nta.id.is_unique
    boundaries = nta.set_index("psgc").id.to_dict()
    province_codes = {code: row["name"] for code, row in by_code.items() if row["level"] == "Prov"}
    scoped = defaultdict(list)
    ncr = defaultdict(list)
    for code, row in by_code.items():
        name = normalized(row["name"])
        province = normalized(province_codes.get(row["province_psgc"], ""))
        scoped[row["level"], province, name].append(code)
        if row["region_psgc"] == "1300000000":
            ncr[row["level"], name].append(code)

    keys = set().union(*(rows.keys() for rows in panels.index["LDRRMF"].values()))
    output = []
    for region, province, name, kind in sorted(keys):
        level = TYPES.get(kind)
        province_key = normalized(province)
        current_province = PROVINCE_ALIASES.get(province_key, province_key)
        name_key = normalized(name)
        if level == "Prov":
            name_key = PROVINCE_ALIASES.get(name_key, name_key)
        if region == "NCR":
            candidates = ncr[level, name_key]
        elif province_key == "maguindanao" and level == "Mun":
            candidates = (scoped[level, "maguindanaodelnorte", name_key]
                          + scoped[level, "maguindanaodelsur", name_key])
        else:
            candidates = scoped[level, current_province, name_key]
        alias = ALIASES.get((province, name, kind))
        if alias:
            assert by_code[alias]["level"] == level
            candidates = [alias]
        code = candidates[0] if len(candidates) == 1 else None
        source = by_code.get(code, {})
        value = source.get("population_2024")
        output.append(dict(zip(KEY, (region, province, name, kind))) | {
            "psgc": code, "psgc_name": source.get("name"), "boundary_id": boundaries.get(code),
            "population": int(value) if pd.notna(value) and value > 0 else None,
            "population_year": 2024 if pd.notna(value) and value > 0 else None,
            "income_class": source.get("income_class"), "city_class": source.get("city_class"),
            "match_method": "documented_alias" if alias else "name_type_province" if code
                            else "ambiguous" if candidates else "unmatched",
        })
    frame = pd.DataFrame(output).convert_dtypes()
    assert not frame.duplicated(KEY).any()
    # Reject any co-filing identity collision rather than attributing one population twice in a fiscal year.
    indexed = frame.set_index(KEY)
    collisions = set()
    for keys_in_year in panels.index["LDRRMF"].values():
        annual = indexed.loc[list(keys_in_year), "psgc"].dropna()
        collisions.update(annual[annual.duplicated(keep=False)].index)
    collision_mask = frame.set_index(KEY).index.isin(collisions)
    frame.loc[collision_mask, ["psgc", "psgc_name", "boundary_id", "population",
                               "population_year", "income_class", "city_class"]] = None
    frame.loc[collision_mask, "match_method"] = "ambiguous"
    return frame


def dpwh_snapshot(path, contracts):
    assert contracts.contract_id.is_unique
    with duckdb.connect() as db:
        db.register("pilot", contracts[["contract_id"]])
        matches = db.execute("""
            SELECT p.contract_id, s.status AS latest_status, s.progress_pct AS latest_progress_pct,
                   s.cost_php AS latest_budget_php, s.source_url, count(*) OVER (PARTITION BY p.contract_id) AS n
            FROM read_parquet(?) AS s
            JOIN pilot AS p ON p.contract_id = s.dpwh_contract_id
            ORDER BY p.contract_id
        """, [str(path)]).fetchdf()
    ambiguous = sorted(matches.loc[matches.n.gt(1), "contract_id"].unique().tolist())
    matches = matches.loc[matches.n.eq(1)].drop(columns="n").assign(status="matched")
    matches["snapshot_date"] = SNAPSHOT
    # Snapshot fields are populated only for unique external records.
    output = contracts[["contract_id"]].sort_values("contract_id").merge(
        matches, on="contract_id", how="left", validate="one_to_one")
    output["status"] = output.status.fillna("unmatched")
    output.loc[output.contract_id.isin(ambiguous), "status"] = "ambiguous"
    assert output.contract_id.is_unique and len(output) == len(contracts)
    return output, ambiguous


DIRECT = re.compile(
    r"\b(?:[clmp]?drrm[cfo]?|disaster|calamit(?:y|ies)|qrf|quick[ -]+response[ -]+fund|"
    r"rescue|evacuation|flood[ -]+(?:control|prevention|mitigation|management)|early[ -]+warning)\b", re.I)
RELATED = re.compile(
    r"\b(?:drainage|sea[ -]?walls?|slope[ -]+protection|rip[ -]?rap|emergency[ -]+equipment|"
    r"relief[ -]+goods|medical[ -]+response)\b", re.I)
ORGANIZATION = re.compile(r"\b(?:inc(?:orporated)?|corp(?:oration)?|cooperative|ltd|llc|foundation)\b", re.I)
AWARD_FIELDS = {
    "agency_slug": pa.string(), "reference_id": pa.string(), "contract_no": pa.string(),
    "title": pa.string(), "procuring_entity": pa.string(), "award_date": pa.string(),
    "fiscal_year": pa.int64(), "award_amount_php": pa.float64(), "category": pa.string(),
    "business_category": pa.string(), "infra_type": pa.string(), "awardee_name": pa.string(),
    "source_url": pa.string(), "match_strength": pa.string(), "relevance_reason": pa.string(),
    "funding_source_status": pa.string(),
}
BULK_AWARDS = (f"{HOST}/data/files/agency_awards.csv.gz",
               "4d1e60f3b065f33e2185e0ade39f5913fc39b84fb349675ef92597fdae33e1b4")
AWARD_EXPORT = f"{HOST}/api/export/agency-awards"


def classify(title):
    for kind, pattern in (("verified_direct", DIRECT), ("related_context", RELATED)):
        match = pattern.search(title)
        if match:
            return kind, f"Award title contains “{match[0]}”."
    return "ambiguous_or_general", "No direct or contextual disaster-related title keyword."


def read_award_csv(path):
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8-sig", newline="") as stream:
        while True:
            start = stream.tell()
            line = stream.readline()
            if not line.startswith("#"):
                stream.seek(start)
                break
        yield from pd.read_csv(stream, dtype=str, keep_default_na=False, chunksize=100_000)


def award_rows(path, agency_slugs, filtered_slug=None):
    for frame in read_award_csv(path):
        if "agency" in frame.columns:
            if filtered_slug and not frame.agency.eq(filtered_slug).all():
                raise ValueError(f"{path}: export contains another agency")
            frame = frame[frame.agency.isin(agency_slugs)]
        elif filtered_slug:
            frame = frame.assign(agency=filtered_slug)
        else:
            raise ValueError(f"{path}: missing agency slug")
        if not {"title", "award_date", "reference_id"}.issubset(frame.columns):
            raise ValueError(f"{path}: unexpected award CSV header")
        for raw in frame.to_dict("records"):
            date = pd.to_datetime(raw["award_date"], errors="coerce")
            year = raw.get("fiscal_year") or (str(date.year) if pd.notna(date) else "")
            if year != "2024":
                continue
            title = raw["title"]
            kind, reason = classify(title)
            name = raw.get("awardee_name", "")
            value = raw.get("award_amount_php") or raw.get("amount_php")
            try:
                amount = Decimal(value) if value else None
                if amount is not None and not amount.is_finite():
                    amount = None
            except InvalidOperation:
                amount = None
            source_url = raw.get("source_url")
            if not source_url and raw.get("award_id"):
                source_url = f"{HOST}/agency-awards/{raw['award_id']}"
            yield {
                "agency_slug": raw["agency"], "reference_id": raw["reference_id"] or None,
                "contract_no": raw.get("contract_no") or None, "title": title,
                "procuring_entity": raw.get("procuring_entity") or raw.get("procuring_office") or "",
                "award_date": date.date().isoformat() if pd.notna(date) else None,
                "fiscal_year": int(year), "award_amount_php": amount, "category": raw.get("category") or None,
                "business_category": raw.get("business_category") or None, "infra_type": raw.get("infra_type") or None,
                "awardee_name": name if ORGANIZATION.search(name) else None,
                "source_url": source_url or None, "match_strength": kind, "relevance_reason": reason,
                "funding_source_status": FUNDING_STATUS,
            }


def totals(rows):
    amounts = [row["award_amount_php"] for row in rows if row["award_amount_php"] is not None]
    return float(sum(amounts, Decimal(0))) if amounts else None


def procurement_snapshot(panels, population, downloader, retrieved):
    agencies = {}
    flagged = panels.agendas[2024].loc[lambda frame: frame.Result.eq(MEETS)]
    for name, province, kind, slug, lookup in PILOT:
        if lookup:
            path = downloader.fetch(f"directory-{lookup}.html", f"{HOST}/agencies", params={"q": lookup})
            if f'href="/agencies/{slug}"' not in path.read_text(encoding="utf-8"):
                raise ValueError(f"Could not confirm buyer {slug} in the agency directory")
        selected = flagged[(flagged["LGU NAME"] == name) & (flagged.PROVINCE == province)
                           & (flagged["LGU TYPE"] == kind)]
        key, = selected[KEY].itertuples(index=False, name=None)
        code = population.set_index(KEY).at[key, "psgc"]
        assert pd.notna(code)
        agencies[slug] = {"psgc": code, "agency_slug": slug, "agency_name": name}
    rows_by_slug = defaultdict(list)
    fallback = set()
    unavailable = RAW / "agency_export_status.json"
    recorded_status = json.loads(unavailable.read_text()) if unavailable.exists() else {}
    for slug in agencies:
        if slug in recorded_status and not (RAW / f"{slug}.csv").exists():
            fallback.add(slug)
            continue
        try:
            path = downloader.fetch(f"{slug}.csv", AWARD_EXPORT, params={"agency": slug})
        except FileNotFoundError:
            fallback.add(slug)
        except requests.HTTPError as error:
            if error.response.status_code not in (403, 404):
                raise
            fallback.add(slug)
            recorded_status[slug] = error.response.status_code
        else:
            rows_by_slug[slug].extend(award_rows(path, {slug}, slug))
    if recorded_status and not downloader.offline:
        unavailable.write_text(json.dumps(recorded_status, sort_keys=True) + "\n", encoding="utf-8")
    if fallback:
        path = downloader.fetch("agency_awards.csv.gz", BULK_AWARDS[0], expected=BULK_AWARDS[1])
        for row in award_rows(path, fallback):
            rows_by_slug[row["agency_slug"]].append(row)

    retained = []
    summaries = []
    for slug, agency in agencies.items():
        rows = rows_by_slug[slug]
        groups = defaultdict(list)
        for row in rows:
            groups[row["business_category"] or row["category"] or "Unspecified"].append(row)
        direct = [r for r in rows if r["match_strength"] == "verified_direct"]
        related = [r for r in rows if r["match_strength"] == "related_context"]
        candidates = sorted(direct + related, key=lambda row: (
            row["match_strength"] == "verified_direct", row["award_date"] or "",
            row["reference_id"] or "", row["title"]), reverse=True)
        retained.extend(candidates[:200])
        summaries.append(agency | {
            "retrieved_date": "2026-10-28" if slug in fallback else retrieved,
            "source_url": BULK_AWARDS[0] if slug in fallback else f"{AWARD_EXPORT}?agency={slug}",
            "total_entity_awards": len(rows),
            "direct_count": len(direct), "direct_total_php": totals(direct),
            "related_count": len(related), "related_total_php": totals(related),
            "ambiguous_or_general_count": len(rows) - len(direct) - len(related),
            "retained_count": min(200, len(candidates)),
            "categories": [{"category": category, "count": len(group), "total_php": totals(group)}
                           for category, group in sorted(groups.items())],
        })
    for row in retained:
        if row["award_amount_php"] is not None:
            row["award_amount_php"] = float(row["award_amount_php"])
    statuses = sorted({recorded_status[slug] for slug in fallback if slug in recorded_status})
    fallback_reason = None
    if statuses:
        fallback_reason = f"Filtered export HTTP status: {', '.join(map(str, statuses))}."
    elif fallback:
        fallback_reason = "Filtered CSVs absent from raw cache."
    return pa.Table.from_pylist(retained, schema=pa.schema(AWARD_FIELDS)), {
        "fiscal_year": 2024, "agencies": summaries, "bulk_fallback_agencies": sorted(fallback),
        "fallback_reason": fallback_reason,
    }


def registry_snapshot(panels, population, awards, procurement, dpwh, ambiguous, retrieved):
    icare = ("https://github.com/JChristian25/ICARE-2026-Policy-Hackathon-Datum-Puti-Untitled"
             "/tree/main/data")
    intermediary = "Love the Philippines"
    cc = "Cite the original agency and Love the Philippines for its CC BY 4.0 compiled snapshot."
    notify = "Notify the organizing committee with source links and cite the source in the README and applicable charts."
    primary_credit = "ICARE 2026 Policy Hackathon Open Data Repository, UP-NCPAG GRIT Labs."

    def entry(id, name, agency, url, year, snapshot, fields, join, coverage, limitations, reason,
              *, category="supplemental", status="integrated", via=None, checksum=None, credit=cc,
              disclosure=notify):
        return {
            "id": id, "dataset_name": name, "category": category, "original_agency": agency,
            "intermediary": via, "source_url": url, "reference_year": year, "retrieval_date": retrieved,
            "snapshot_version": snapshot, "license_and_attribution": credit, "sha256": checksum,
            "fields_used": fields, "join_methodology": join, "match_coverage": coverage,
            "known_limitations": limitations, "reason_for_integration": reason,
            "required_disclosure_or_approval": disclosure, "status": status,
        }

    primary = [
        entry("blgf_ldrrmf", "BLGF LDRRMF", "BLGF", f"{icare}/LGF/LDRRMF", "2018–2025", "Bundled BLGF panel",
              [*KEY, "fiscal_year", "70% program, QRF and total appropriations and expenditures"],
              "Exact complete BLGF keys across adjacent filings.", f"{len(panels.raw['LDRRMF']):,} source rows.",
              ["FY2025 is preliminary.", "Reported expenditures require documentary reconciliation."],
              "Local fiscal screening and review questions.", category="primary", status="bundled",
              credit=primary_credit, disclosure="Cite the organizer dataset."),
        entry("blgf_ari", "BLGF Annual Regular Income", "BLGF", f"{icare}/LGF/ARI", "2009–2025", "Bundled BLGF panel",
              ["ARI", "IRA/NTA", "local revenue", "interest", "other shares"], "Exact BLGF key or unique dictionary LGU key.",
              f"{len(panels.raw['ARI']):,} source rows.", ["Fiscal shares require positive, validated ARI."],
              "Context for local fiscal capacity.", category="primary", status="bundled",
              credit=primary_credit, disclosure="Cite the organizer dataset."),
        entry("flood_pilot", "BetterGov.PH flood-control and DPWH extracts", "DPWH", f"{icare}/BetterGov",
              "Pilot FY2021–FY2024", "Bundled BetterGov.PH extracts", ["contract_id", "dates", "ABC", "contract cost",
              "work type", "status"], "Exact contract ID with duplicate checks.", f"{len(dpwh):,} pilot contracts.",
              ["Payment data unavailable.", "Historical recorded milestones require confirmation."],
              "National contract documentary review.", category="primary", status="bundled", via="BetterGov.PH",
              credit=primary_credit, disclosure="Cite the organizer dataset."),
    ]
    checks = {status: int(dpwh.status.eq(status).sum()) for status in ("matched", "unmatched", "ambiguous")}
    covered_agencies = sum(a["total_entity_awards"] > 0 for a in procurement["agencies"])
    supplemental = [
        entry("dbm_nta", "DBM National Tax Allotment", "Department of Budget and Management",
              "https://api.compass.gov.ph/api/v1/public/nta/export?fy=2027", "FY2026",
              "COMPASS FY2027 workbook, FY2026 column", ["id", "psgc", "mapped", "allotment"],
              "A unique PSGC on mapped NTA rows links the LGU crosswalk to polygon IDs.",
              "43,709 allotment records; ₱1,190,509,672,000.", ["Allotments represent allocations."],
              "Budget Flow and boundary identifiers.", status="bundled", credit="Cite DBM COMPASS and LBM 92-B.",
              checksum="ac2edac55189f974f446a375cb92648834e88bfae6694ed56b2800c2ed5caba0"),
        entry("ocha_boundaries", "OCHA / Faeldon Philippine administrative boundaries", "NAMRIA and PSA",
              "https://data.humdata.org/dataset/cod-ab-phl", "PSGC 3Q 2026", "Faeldon v1.1.1 low-resolution GeoJSON",
              ["id", "geometry"], "Bundled NTA boundary ID.", "43,634 bundled polygons.",
              ["Simplified geographic reference polygons.", "Some NTA rows are unmapped."],
              "Offline Geographic Explorer polygons.", status="bundled", via="OCHA and James Faeldon",
              checksum="a98f5a29bebac0708526d08d9452bbbe90b4bf72d28cb53e6535664e28e26086",
              credit="NAMRIA and PSA via OCHA Common Operational Dataset, CC BY 3.0 IGO; James Faeldon maps v1.1.1."),
        entry("psa_population", "PSA 2024 POPCEN and PSGC", "Philippine Statistics Authority",
              SOURCES["lgu_summaries.parquet"][0], "2024 POPCEN / PSGC 3Q 2026", SNAPSHOT,
              POP_FIELDS + ["city_class"], "Exact type and normalized province/name, including scoped historical aliases "
              "and verified geographic reorganizations. PSGC links the two source files. Ambiguous co-filings are excluded.",
              f"{population.population.count():,} of {len(population):,} BLGF identities have a population.",
              ["2024 resident counts are used for all review periods and marked cross-vintage for other years.",
               "Historical government types and ambiguous identities may be unavailable.",
               f"Companion CSV: {SOURCES['lgu_stats.csv.gz'][0]} (SHA-256 {SOURCES['lgu_stats.csv.gz'][1]})."],
              "Per-resident fiscal context and map identity.", via=intermediary,
              checksum=SOURCES["lgu_summaries.parquet"][1]),
        entry("philgeps_pilot", "PhilGEPS award notice pilot", "PhilGEPS",
              BULK_AWARDS[0] if procurement["bulk_fallback_agencies"] else f"{HOST}/agencies", "FY2024",
              "Published bulk snapshot 2026-10-28 and/or dated filtered agency exports",
              list(AWARD_FIELDS)[1:], "Explicit procuring-agency slugs joined to validated PSGCs for selected FY2024 flagged LGUs.",
              f"{covered_agencies} of {len(procurement['agencies'])} pilot agencies with FY2024 notices; "
              f"{awards.num_rows:,} direct or related notices retained.",
              ["Titles indicate relevance; funding source, payment, expenditure and completion require primary records.",
               "Maximum 200 direct or related notices per agency; rollups include every FY2024 notice in the export.",
               f"Filtered export: {AWARD_EXPORT}. {procurement['fallback_reason'] or 'Filtered exports served successfully.'}"],
              "Evidence prompts for procurement and subledger reconciliation.", status="pilot", via=intermediary,
              checksum=BULK_AWARDS[1] if procurement["bulk_fallback_agencies"] else None),
        entry("dpwh_cross_source", "DPWH Transparency cross-source snapshot", "DPWH", SOURCES["projects.parquet"][0],
              "Pilot FY2021–FY2024", SNAPSHOT, list(dpwh),
              "Exact contract ID against the distinct pilot cohort; all duplicate external IDs excluded from factual fields.",
              f"{checks['matched']:,} matched; {checks['unmatched']:,} unmatched; {checks['ambiguous']:,} ambiguous.",
              ["Snapshot status and physical progress are as published.",
               "The snapshot cost_php is displayed as reported budget context. Payment fields are unavailable."],
              "Compare documentary status across snapshots.", via=intermediary, checksum=SOURCES["projects.parquet"][1]),
    ]
    manifest_path = EXTERNAL / "derived" / "noah_hazards_manifest.json"
    hazard_summary = None
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        lgu_m = manifest.get("lgu_hazards", {})
        con_m = manifest.get("flood_contract_hazards", {})
        hazard_summary = {
            "lgu_total": lgu_m.get("rows", 0),
            "flood_100yr_covered": lgu_m.get("flood_100yr_covered_lgus", 0),
            "storm_surge_covered": lgu_m.get("storm_surge_ssa4_covered_lgus", 0),
            "contracts_checked": con_m.get("rows", 0),
            "flood_100yr_missing_provinces": lgu_m.get("flood_100yr_missing_provinces", []),
        }
        supplemental.append(
            entry(
                "hazards",
                "Project NOAH 100-year flood and Storm Surge Advisory 4 hazard maps",
                "UP NOAH / DOST / UP NIGS / PAGASA",
                manifest.get("source_url", "https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps"),
                "Modeled return-period & historical cyclone scenarios (1951–2013)",
                "bettergovph/project-noah-hazard-maps (Flood/100yr + StormSurgeAdvisory4)",
                ["psgc", "flood_100yr_covered", "flood_100yr_high_pct", "flood_100yr_med_pct",
                 "flood_100yr_low_pct", "flood_100yr_high_med_pct", "flood_100yr_any_pct",
                 "storm_surge_ssa4_covered", "storm_surge_ssa4_any_pct", "exposure_tier",
                 "contract_id", "siting_class", "nearest_flood_m"],
                "Measure the spheroid area of the union of Project NOAH hazard polygons clipped to each mapped NAMRIA/PSA boundary. Assign overlaps to the highest severity. Check DPWH coordinates against the source polygons and distance bands.",
                f"{lgu_m.get('flood_100yr_covered_lgus', 0):,} of {lgu_m.get('rows', 0):,} LGUs covered for 100-yr flood; "
                f"{lgu_m.get('storm_surge_ssa4_covered_lgus', 0):,} in coastal SSA4; {con_m.get('flood_100yr_covered_contracts', 0):,} of {con_m.get('rows', 0):,} DPWH contracts covered.",
                ["Scenario-based hazard models, not real-time forecasts or statutory certifications.",
                 "4 provinces uncovered for 100-yr flood (Guimaras, Siquijor, Sulu, and empty upstream Tawi-Tawi).",
                 "Area intersections use the simplified Faeldon v1.1.1 administrative boundaries."],
                "Contextualize LDRRMF mitigation gaps and DPWH flood-control siting against physical exposure.",
                via="BetterGov.PH",
                checksum=lgu_m.get("sha256"),
                credit="UP NOAH / DOST / UP NIGS / PAGASA via BetterGov.PH (ODC-ODbL).",
                disclosure="Notify the organizing committee with source links and cite UP NOAH / DOST / PAGASA via BetterGov.PH (ODC-ODbL).",
                status="integrated",
            )
        )
    else:
        supplemental.append(
            entry("hazards", "Hazard assessment indicators", "UP NOAH and GeoRiskPH", "https://noah.up.edu.ph/",
                  "Unavailable", "Public sources reviewed", [], "No hazard join performed.", "Deferred.",
                  HAZARD_FINDINGS, "Assess feasibility of consistent LGU exposure context.", category="deferred",
                  status="deferred", credit="Source review only.", disclosure="Disclose deferral and cite reviewed sources.")
        )
    join_summary = {
        "population": {"total": len(population), "psgc_matched": int(population.psgc.count()),
                       "population_matched": int(population.population.count()),
                       "boundary_matched": int(population.boundary_id.count()),
                       "match_methods": {k: int(v) for k, v in population.match_method.value_counts().items()}},
        "procurement": {"pilot_lgus": len(procurement["agencies"]), "lgus_with_notices": covered_agencies,
                        "retained_awards": awards.num_rows},
        "dpwh_cross_source": {"total": len(dpwh), **checks, "ambiguous_contract_ids": ambiguous},
    }
    if hazard_summary is not None:
        join_summary["hazards"] = hazard_summary
    return {
        "primary_datasets": primary, "supplemental_datasets": supplemental,
        "join_summary": join_summary,
        "formulas": [
            {"name": name, "formula": formula,
             "note": "Uses exact BLGF program amounts and positive 2024 population; other fiscal years are cross-vintage."}
            for name, formula in (
                ("Program gap per resident (PHP)", "(app_70 − exp_70) / population"),
                ("Appropriation per resident (PHP)", "app_70 / population"),
                ("Expenditure per resident (PHP)", "exp_70 / population"),
            )
        ],
        "reproducibility": {
            "acquisition_command": "PYTHONDONTWRITEBYTECODE=1 .venv/bin/python scripts/acquire_supplemental_data.py",
            "build_command": "cd frontend && pnpm install --frozen-lockfile && pnpm run build",
            "offline_ready": True,
        },
        "organizer_disclosures": {
            "required_for_hackathon": True,
            "note": "Hackathon Guide §4 requires supplemental-source citations and notifying the organizing committee.",
            "items": [{"dataset": dataset["dataset_name"], "status": "Deferred" if dataset["status"] == "deferred"
                       else "Notification unverified", "action_needed": dataset["required_disclosure_or_approval"]}
                      for dataset in supplemental],
        },
    }


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="Rebuild from cached downloads only")
    args = parser.parse_args()
    RAW.mkdir(parents=True, exist_ok=True)
    downloader = Downloader(offline=args.offline)
    paths = {name: downloader.fetch(name, url, expected=digest) for name, (url, digest) in SOURCES.items()}
    acquisition_date = RAW / "acquired_on.txt"
    if acquisition_date.is_file():
        retrieved = acquisition_date.read_text(encoding="ascii").strip()
    else:
        retrieved = datetime.now().astimezone().date().isoformat()
        acquisition_date.write_text(retrieved + "\n", encoding="ascii")
    panels = Panels()
    population = population_snapshot(panels, paths["lgu_summaries.parquet"], paths["lgu_stats.csv.gz"])
    dpwh, ambiguous = dpwh_snapshot(paths["projects.parquet"], shared_flood_contracts().contracts)
    assert len(dpwh) == 9646
    awards, procurement = procurement_snapshot(panels, population, downloader, retrieved)
    registry = registry_snapshot(panels, population, awards, procurement, dpwh, ambiguous, retrieved)

    derived = EXTERNAL / "derived"
    derived.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=EXTERNAL) as staging:
        staging = Path(staging)
        staging_derived = staging / "derived"
        staging_derived.mkdir()
        tables = {
            "lgu_population.parquet": pa.Table.from_pandas(population, preserve_index=False),
            "philgeps_pilot_awards.parquet": awards,
            "dpwh_cross_source.parquet": pa.Table.from_pandas(dpwh, preserve_index=False),
        }
        for name, table in tables.items():
            pq.write_table(table, staging_derived / name, compression="zstd")
        (staging_derived / "philgeps_pilot_summary.json").write_text(
            json.dumps(procurement, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        (staging / "registry.json").write_text(json.dumps(registry, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

        import hashlib
        hasher = hashlib.sha256()
        for rel in (
            "derived/lgu_population.parquet",
            "derived/philgeps_pilot_awards.parquet",
            "derived/dpwh_cross_source.parquet",
            "derived/philgeps_pilot_summary.json",
            "registry.json",
        ):
            hasher.update((staging / rel).read_bytes())
        generation = "snapshot-" + hasher.hexdigest()
        snapshot_dir = EXTERNAL / generation
        if not snapshot_dir.exists():
            import shutil
            shutil.copytree(staging, snapshot_dir)
        marker = EXTERNAL / "CURRENT.part"
        marker.write_text(generation, encoding="ascii")
        marker.replace(EXTERNAL / "CURRENT")

        # Keep flat files synchronized for scripts/tests reading data/external/derived directly.
        for file in sorted(staging_derived.iterdir()):
            file.replace(derived / file.name)
        (staging / "registry.json").replace(EXTERNAL / "registry.json")
    print(json.dumps(registry["join_summary"], indent=2))


if __name__ == "__main__":
    main()
