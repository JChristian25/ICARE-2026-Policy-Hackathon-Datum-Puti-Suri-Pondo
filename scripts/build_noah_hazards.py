#!/usr/bin/env python3
"""Build offline Project NOAH LGU hazard exposure and DPWH contract siting Parquets with iOverlay, Shapely, and DuckDB Spatial."""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile
import time
from typing import Any
import urllib.parse
import urllib.request
import zipfile

import duckdb
import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import shapely

ROOT = Path(__file__).resolve().parents[1]
DATA_ROOT = Path(os.environ.get("TATAG_PONDO_DATA_DIR", ROOT / "data"))
ALLOTMENTS_PATH = DATA_ROOT / "LGF/NTA/allotments.parquet"
BOUNDARIES_PATH = DATA_ROOT / "LGF/NTA/boundaries.parquet"
FLOOD_CONTRACTS_PATH = DATA_ROOT / "BetterGov/Flood_Control/bettergov_flood_control_projects.parquet"
DPWH_CONTRACTS_PATH = DATA_ROOT / "BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet"
DERIVED_DIR = DATA_ROOT / "external/derived"
LGU_HAZARDS_OUT = DERIVED_DIR / "lgu_hazards.parquet"
CONTRACT_HAZARDS_OUT = DERIVED_DIR / "flood_contract_hazards.parquet"
MANIFEST_OUT = DERIVED_DIR / "noah_hazards_manifest.json"

HF_REPO = "bettergovph/project-noah-hazard-maps"
HF_API_BASE = f"https://huggingface.co/api/datasets/{HF_REPO}/tree/main"
HF_RESOLVE_BASE = f"https://huggingface.co/datasets/{HF_REPO}/resolve/main"
SOURCE_LABEL = "UP NOAH / DOST / PAGASA via BetterGov.PH (ODC-ODbL)"
SOURCE_URL = f"https://huggingface.co/datasets/{HF_REPO}"
USER_AGENT = "tatag-pondo-noah-builder/1.0"
PARTITION_ARCHIVE_BYTES = 80_000_000

PROVINCE_ALIASES: dict[str, list[str]] = {
    "compostellavalley": ["Davao de Oro"],
    "compostelavalley": ["Davao de Oro"],
    "maguindanao": ["Maguindanao del Norte", "Maguindanao del Sur"],
    "cotabato": ["Cotabato", "Special Geographic Area"],
    "northcotabato": ["Cotabato", "Special Geographic Area"],
    "metromanila": ["Metro Manila"],
    "ncr": ["Metro Manila"],
}


def norm_name(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (value or "").lower())


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def split_wkb_multipolygon(wkb: bytes) -> list[bytes]:
    """Split an OGC WKB Polygon or MultiPolygon into single-Polygon WKB payloads."""
    mv = memoryview(wkb)

    def read_poly(off: int) -> tuple[bytes, int]:
        bo = mv[off]
        endian = "<" if bo == 1 else ">"
        gtype = struct.unpack_from(endian + "I", mv, off + 1)[0]
        base = gtype & 0xFF
        has_z = bool(gtype & 0x80000000) or (1000 <= gtype < 2000) or (3000 <= gtype < 4000)
        has_m = bool(gtype & 0x40000000) or (2000 <= gtype < 4000)
        has_srid = bool(gtype & 0x20000000)
        dims = 2 + int(has_z) + int(has_m)
        pos = off + 5 + (4 if has_srid else 0)
        if base != 3:
            raise ValueError(f"Expected Polygon sub-geometry (type 3), got {base} ({gtype})")
        nrings = struct.unpack_from(endian + "I", mv, pos)[0]
        pos += 4
        for _ in range(nrings):
            npts = struct.unpack_from(endian + "I", mv, pos)[0]
            pos += 4 + npts * dims * 8
        return bytes(mv[off:pos]), pos

    if len(mv) < 5:
        return []
    bo = mv[0]
    endian = "<" if bo == 1 else ">"
    gtype = struct.unpack_from(endian + "I", mv, 1)[0]
    base = gtype & 0xFF
    has_srid = bool(gtype & 0x20000000)
    pos = 5 + (4 if has_srid else 0)
    if base == 3:
        return [bytes(wkb)]
    if base == 6:
        npolys = struct.unpack_from(endian + "I", mv, pos)[0]
        pos += 4
        out: list[bytes] = []
        for _ in range(npolys):
            poly_wkb, pos = read_poly(pos)
            out.append(poly_wkb)
        return out
    return []


def hf_list_zips(subpath: str) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    """List zip files in a Hugging Face dataset directory and deduplicate colliding names."""
    encoded = urllib.parse.quote(subpath, safe="/")
    url = f"{HF_API_BASE}/{encoded}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        items = [x for x in json.loads(resp.read().decode("utf-8")) if str(x.get("path", "")).endswith(".zip")]

    dedup: dict[str, dict[str, Any]] = {}
    skipped: list[dict[str, str]] = []
    for item in items:
        filename = str(item["path"]).rsplit("/", 1)[-1]
        stem = filename[:-4]
        key = norm_name(stem)
        size = int(item.get("size") or 0)
        if key not in dedup:
            dedup[key] = item
            continue
        prev = dedup[key]
        prev_size = int(prev.get("size") or 0)
        prev_name = str(prev["path"]).rsplit("/", 1)[-1]
        # Prefer larger file; break ties in favor of canonical no-space filename.
        if (size, " " not in filename) > (prev_size, " " not in prev_name):
            skipped.append({"skipped": str(prev["path"]), "kept": str(item["path"])})
            dedup[key] = item
        else:
            skipped.append({"skipped": str(item["path"]), "kept": str(prev["path"])})

    selected = sorted(dedup.values(), key=lambda x: str(x["path"]))
    return selected, skipped


def download_with_retry(url: str, dest: Path, attempts: int = 3) -> None:
    last_err: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=180) as resp, dest.open("wb") as fh:
                while True:
                    chunk = resp.read(1 << 18)
                    if not chunk:
                        break
                    fh.write(chunk)
            return
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            if attempt < attempts:
                time.sleep(1.5 * attempt)
    raise RuntimeError(f"Failed downloading {url}: {last_err}") from last_err


def load_lgu_targets() -> tuple[list[dict[str, Any]], dict[str, str]]:
    """Load the 1,722 mapped Province/City/Municipality LGUs and compute spheroid areas."""
    con = duckdb.connect()
    con.execute("LOAD spatial; SET geometry_always_xy = true;")
    rows = con.execute(
        """
        SELECT
            a.psgc,
            a.name,
            a.kind,
            a.province,
            b.geometry AS geom_geojson,
            ST_Area_Spheroid(ST_MakeValid(ST_GeomFromGeoJSON(b.geometry))) AS area_m2
        FROM read_parquet(?) a
        JOIN read_parquet(?) b ON a.id = b.id
        WHERE a.kind IN ('Province', 'City', 'Municipality')
          AND a.psgc IS NOT NULL
        ORDER BY a.psgc
        """,
        [str(ALLOTMENTS_PATH), str(BOUNDARIES_PATH)],
    ).fetchall()
    lgus: list[dict[str, Any]] = []
    prov_by_norm: dict[str, str] = {}
    for psgc, name, kind, province, geom_geojson, area_m2 in rows:
        lgus.append(
            {
                "psgc": str(psgc),
                "name": str(name),
                "kind": str(kind),
                "province": str(province),
                "geom_geojson": str(geom_geojson),
                "area_m2": float(area_m2),
            }
        )
        prov_by_norm[norm_name(str(province))] = str(province)
    return lgus, prov_by_norm


def load_contract_points(lgu_rows: list[dict[str, Any]], prov_by_norm: dict[str, str]) -> list[dict[str, Any]]:
    """Load the 9,698 distinct flood-control contracts with WGS84 coordinates and LGU province."""
    con = duckdb.connect()
    con.execute("LOAD spatial; SET geometry_always_xy = true;")
    lgu_tbl = pa.table(
        {
            "psgc": pa.array([r["psgc"] for r in lgu_rows]),
            "kind": pa.array([r["kind"] for r in lgu_rows]),
            "province": pa.array([r["province"] for r in lgu_rows]),
            "geom_geojson": pa.array([r["geom_geojson"] for r in lgu_rows]),
        }
    )
    con.register("lgu_ref", lgu_tbl)
    con.execute(
        """
        CREATE TEMP TABLE lgu_polys AS
        SELECT psgc, kind, province,
               ST_MakeValid(ST_GeomFromGeoJSON(geom_geojson)) AS g,
               ST_XMin(ST_MakeValid(ST_GeomFromGeoJSON(geom_geojson))) AS xmin,
               ST_YMin(ST_MakeValid(ST_GeomFromGeoJSON(geom_geojson))) AS ymin,
               ST_XMax(ST_MakeValid(ST_GeomFromGeoJSON(geom_geojson))) AS xmax,
               ST_YMax(ST_MakeValid(ST_GeomFromGeoJSON(geom_geojson))) AS ymax
        FROM lgu_ref
        WHERE kind IN ('City', 'Municipality')
        """
    )
    rows = con.execute(
        """
        WITH pts AS (
            SELECT DISTINCT
                f.contract_id,
                f.province AS fc_province,
                d.longitude,
                d.latitude,
                d.has_valid_coords
            FROM read_parquet(?) f
            JOIN read_parquet(?) d ON f.contract_id = d.contract_id
        ),
        matched AS (
            SELECT
                p.contract_id,
                p.fc_province,
                p.longitude,
                p.latitude,
                p.has_valid_coords,
                l.province AS lgu_province,
                ROW_NUMBER() OVER (
                    PARTITION BY p.contract_id
                    ORDER BY
                        CASE WHEN ST_Contains(l.g, ST_Point(p.longitude, p.latitude)) THEN 0 ELSE 1 END,
                        ST_Distance(l.g, ST_Point(p.longitude, p.latitude))
                ) AS rn
            FROM pts p
            LEFT JOIN lgu_polys l
              ON p.has_valid_coords = 1
             AND p.longitude BETWEEN l.xmin - 0.03 AND l.xmax + 0.03
             AND p.latitude BETWEEN l.ymin - 0.03 AND l.ymax + 0.03
             AND ST_DWithin(l.g, ST_Point(p.longitude, p.latitude), 0.03)
        )
        SELECT contract_id, fc_province, longitude, latitude, has_valid_coords, lgu_province
        FROM matched
        WHERE rn = 1
        ORDER BY contract_id
        """,
        [str(FLOOD_CONTRACTS_PATH), str(DPWH_CONTRACTS_PATH)],
    ).fetchall()

    out: list[dict[str, Any]] = []
    for cid, fc_prov, lon, lat, valid, lgu_prov in rows:
        resolved_prov = lgu_prov
        if not resolved_prov and fc_prov:
            k = norm_name(str(fc_prov))
            if k in PROVINCE_ALIASES:
                resolved_prov = PROVINCE_ALIASES[k][0]
            else:
                resolved_prov = prov_by_norm.get(k)
        out.append(
            {
                "contract_id": str(cid),
                "province": resolved_prov,
                "longitude": float(lon) if lon is not None else None,
                "latitude": float(lat) if lat is not None else None,
                "has_valid_coords": int(valid) if valid is not None else 0,
            }
        )
    return out


def resolve_target_provinces(filename: str, prov_by_norm: dict[str, str]) -> list[str]:
    stem = filename[:-4] if filename.lower().endswith(".zip") else filename
    key = norm_name(stem)
    if key in PROVINCE_ALIASES:
        return PROVINCE_ALIASES[key]
    if key in prov_by_norm:
        return [prov_by_norm[key]]
    raise KeyError(f"Could not map NOAH archive {filename!r} (key={key!r}) to any NTA province")


def _extract_polygons_from_shp(con: duckdb.DuckDBPyConnection, shp_path: Path, prj_path: Path | None, preferred_col: str) -> pa.Table:
    prj_text = prj_path.read_text(encoding="utf-8", errors="replace") if prj_path and prj_path.is_file() else ""
    is_wgs84 = ("WGS_1984" in prj_text or "WGS 84" in prj_text) and "Degree" in prj_text

    def _pick_level_col(cols: list[tuple[Any, ...]]) -> str:
        names = [str(r[0]) for r in cols if str(r[0]).lower() != "geom"]
        by_lower = {n.lower(): n for n in names}
        for cand in (preferred_col.lower(), "var", "haz", "gridcode", "level"):
            if cand in by_lower:
                return f'"{by_lower[cand]}"'
        raise KeyError(f"Could not find hazard level column in {shp_path.name}: {names}")

    rows = None
    if is_wgs84 or not prj_text:
        try:
            level_expr = _pick_level_col(con.execute("DESCRIBE SELECT * FROM ST_ReadSHP(?)", [str(shp_path)]).fetchall())
            rows = con.execute(
                f"SELECT CAST({level_expr} AS INT) AS lvl, ST_AsWKB(geom) FROM ST_ReadSHP(?) WHERE {level_expr} IS NOT NULL",
                [str(shp_path)],
            ).fetchall()
        except duckdb.InvalidInputException as exc:
            print(f"NOTE: ST_ReadSHP fallback to ST_Read on {shp_path.name} ({exc})", flush=True)
            level_expr = _pick_level_col(con.execute("DESCRIBE SELECT * FROM ST_Read(?)", [str(shp_path)]).fetchall())
            rows = con.execute(
                f"SELECT CAST({level_expr} AS INT) AS lvl, ST_AsWKB(ST_Force2D(geom)) FROM ST_Read(?) WHERE {level_expr} IS NOT NULL",
                [str(shp_path)],
            ).fetchall()
    else:
        level_expr = _pick_level_col(con.execute("DESCRIBE SELECT * FROM ST_Read(?)", [str(shp_path)]).fetchall())
        rows = con.execute(
            f"SELECT CAST({level_expr} AS INT) AS lvl, ST_AsWKB(ST_Transform(ST_Force2D(geom), st_crs(geom), 'EPSG:4326', always_xy := true)) "
            f"FROM ST_Read(?) WHERE {level_expr} IS NOT NULL",
            [str(shp_path)],
        ).fetchall()

    levels: list[int] = []
    wkbs: list[bytes] = []
    for lvl, blob in rows:
        if lvl is None or blob is None:
            continue
        lvl_int = int(lvl)
        parts = split_wkb_multipolygon(bytes(blob))
        if parts:
            levels.extend([lvl_int] * len(parts))
            wkbs.extend(parts)
    return pa.table({"level": pa.array(levels, type=pa.int32()), "wkb": pa.array(wkbs, type=pa.binary())})


def build_overlay_engine() -> Path:
    crate = ROOT / "scripts/noah_overlay"
    subprocess.run(
        ["cargo", "build", "--release", "--locked", "--manifest-path", str(crate / "Cargo.toml"),
         "--target-dir", str(crate / "target")],
        check=True,
    )
    return crate / "target/release" / ("noah-overlay.exe" if os.name == "nt" else "noah-overlay")


def _repair_polygons(polygons):
    invalid = ~shapely.is_valid(polygons)
    # Retain the source shell and hole roles and discard collapsed non-area parts.
    polygons[invalid] = shapely.make_valid(polygons[invalid], method="structure", keep_collapsed=False)
    return polygons


def _write_overlay_rings(destination, polygons, levels) -> None:
    parts, parents = shapely.get_parts(_repair_polygons(polygons), return_index=True)
    rings, indices = shapely.get_rings(shapely.orient_polygons(parts), return_index=True)
    destination.write(struct.pack("<I", len(rings)))
    if not len(rings):
        return
    coordinates, ring_ids = shapely.get_coordinates(rings, return_index=True)
    ring_ends = np.flatnonzero(np.diff(ring_ids)) + 1
    for level, ring in zip(levels[parents[indices]], np.split(coordinates, ring_ends), strict=True):
        # The Rust engine closes rings, so omit the repeated last vertex.
        ring = ring[:-1]
        destination.write(struct.pack("<II", level, len(ring)))
        destination.write(ring.astype("<f8", copy=False).tobytes())


def _read_overlay_polygons(source):
    count, = struct.unpack("<I", source.read(4))
    wkbs = []
    for _ in range(count):
        size, = struct.unpack("<I", source.read(4))
        wkbs.append(source.read(size))
    return _repair_polygons(shapely.from_wkb(wkbs))


def _subdivide_large_polygons(con: duckdb.DuckDBPyConnection, polygons):
    large = shapely.get_num_coordinates(polygons) > 4096
    if not large.any():
        return polygons
    # Bound the cost of clipping a complex dissolved polygon against many LGUs.
    con.register("large_polygons", pa.table({"wkb": shapely.to_wkb(polygons[large])}))
    subdivisions = con.sql("""
        SELECT ST_AsWKB((UNNEST(ST_Dump(ST_Subdivide(
            ST_CollectionExtract(ST_GeomFromWKB(wkb), 3), 2048)))).geom) AS wkb
        FROM large_polygons
    """).to_arrow_table()
    con.unregister("large_polygons")
    return np.concatenate([polygons[~large], _repair_polygons(shapely.from_wkb(subdivisions["wkb"].to_numpy()))])


def lgu_hazard_areas(
    con: duckdb.DuckDBPyConnection, target_lgus: list[dict[str, Any]], overlay_engine: Path,
    *, partition: bool = False,
) -> list[tuple]:
    source = con.sql("""
        SELECT level, ST_AsWKB(g) AS wkb FROM haz_raw
        WHERE level IN (1, 2, 3) AND NOT ST_IsEmpty(g)
    """).to_arrow_table()
    boundaries = shapely.make_valid(shapely.from_geojson([lgu["geom_geojson"] for lgu in target_lgus]))
    shapely.prepare(boundaries)
    cumulative = np.zeros((len(target_lgus), 3))

    # Dissolve each cumulative level once per archive. Its parts are disjoint, so
    # their clipped spheroid areas can be summed for every LGU, including provinces.
    with tempfile.TemporaryFile() as rings, tempfile.TemporaryFile() as dissolved:
        _write_overlay_rings(rings, shapely.from_wkb(source["wkb"].to_numpy()), source["level"].to_numpy())
        del source
        rings.seek(0)
        command = [str(overlay_engine)]
        if partition:
            command.append("--partition")
        subprocess.run(command, stdin=rings, stdout=dissolved, check=True)
        dissolved.seek(0)
        for band_index in range(3):
            polygons = _read_overlay_polygons(dissolved)
            if not partition:
                polygons = _subdivide_large_polygons(con, polygons)
            index = shapely.STRtree(polygons)
            for position, boundary in enumerate(boundaries):
                parts = polygons[index.query(boundary, predicate="intersects")]
                if not len(parts):
                    continue
                cut = ~shapely.covers(boundary, parts)
                parts[cut] = shapely.intersection(boundary, parts[cut])
                con.register("lgu_clips", pa.table({"wkb": shapely.to_wkb(parts)}))
                [(area,)] = con.sql("""
                    SELECT SUM(ST_Area_Spheroid(ST_CollectionExtract(ST_GeomFromWKB(wkb), 3)))
                    FROM lgu_clips
                """).fetchall()
                con.unregister("lgu_clips")
                cumulative[position, band_index] = area

    # Higher severity owns any overlap. Subtract nested coverage to get each band.
    return [
        (lgu["psgc"], high, max(0.0, high_med - high), max(0.0, any_hazard - high_med))
        for lgu, (high, high_med, any_hazard) in zip(target_lgus, cumulative, strict=True)
    ]


def contract_hazard_levels(con: duckdb.DuckDBPyConnection, contracts_tbl: pa.Table) -> list[tuple]:
    if not contracts_tbl.num_rows:
        return []
    con.execute(
        """
        CREATE TEMP TABLE haz AS
        SELECT
            level,
            g,
            ST_XMin(g) AS xmin,
            ST_YMin(g) AS ymin,
            ST_XMax(g) AS xmax,
            ST_YMax(g) AS ymax
        FROM (
            SELECT level, g FROM haz_raw WHERE npts <= 512
            UNION ALL
            SELECT level, (UNNEST(ST_Dump(sub_g))).geom AS g
            FROM (
                SELECT level, COALESCE(TRY(ST_Subdivide(ST_MakeValid(g), 256)), g) AS sub_g
                FROM haz_raw
                WHERE npts > 512
            )
        )
        WHERE NOT ST_IsEmpty(g)
        """
    )

    # Spatially filter DPWH contracts to this archive's overall bounding box (+~2 km padding)
    ext_rows = con.execute("SELECT MIN(xmin), MIN(ymin), MAX(xmax), MAX(ymax) FROM haz").fetchall()
    ext = ext_rows[0] if ext_rows else None
    contract_rows: list[tuple[Any, ...]] = []
    if ext and ext[0] is not None:
        cminx, cminy, cmaxx, cmaxy = ext
        con.register("all_contracts", contracts_tbl)
        contract_rows = con.execute(
            """
            WITH box_pts AS (
                SELECT contract_id, longitude, latitude, ST_Point(longitude, latitude) AS pt
                FROM all_contracts
                WHERE has_valid_coords = 1
                  AND longitude BETWEEN ? AND ?
                  AND latitude BETWEEN ? AND ?
            ),
            cand AS (
                SELECT
                    p.contract_id,
                    h.level,
                    COALESCE(TRY(ST_Contains(h.g, p.pt)), FALSE) AS exact_hit,
                    COALESCE(
                        TRY(ST_Distance(
                            ST_Transform(h.g, 'EPSG:4326', 'EPSG:32651', always_xy := true),
                            ST_Transform(p.pt, 'EPSG:4326', 'EPSG:32651', always_xy := true)
                        )),
                        TRY(ST_Distance(
                            ST_Transform(ST_MakeValid(h.g), 'EPSG:4326', 'EPSG:32651', always_xy := true),
                            ST_Transform(p.pt, 'EPSG:4326', 'EPSG:32651', always_xy := true)
                        ))
                    ) AS dist_m
                FROM box_pts p
                JOIN haz h
                  ON p.longitude BETWEEN h.xmin - 0.02 AND h.xmax + 0.02
                 AND p.latitude BETWEEN h.ymin - 0.02 AND h.ymax + 0.02
            )
            SELECT
                contract_id,
                COALESCE(MAX(CASE WHEN exact_hit THEN level END), 0) AS exact_lvl,
                COALESCE(MAX(CASE WHEN dist_m <= 250.0 THEN level END), 0) AS buf250_lvl,
                COALESCE(MAX(CASE WHEN dist_m <= 500.0 THEN level END), 0) AS buf500_lvl,
                MIN(dist_m) AS nearest_any_m,
                MIN(CASE WHEN level = 3 THEN dist_m END) AS nearest_high_m
            FROM cand
            WHERE dist_m IS NOT NULL AND dist_m <= 2000.0
            GROUP BY contract_id
            """,
            [cminx - 0.02, cmaxx + 0.02, cminy - 0.02, cmaxy + 0.02],
        ).fetchall()
    return contract_rows


def archive_shapefile(directory: Path, archive_path: str) -> Path:
    candidates = sorted(
        shp for shp in directory.rglob("*.shp")
        if not shp.name.startswith("._") and "__MACOSX" not in shp.relative_to(directory).parts
    )
    if len(candidates) == 1:
        return candidates[0]
    # Some bundles also contain neighboring provinces that have their own archives.
    province = norm_name(Path(archive_path).stem)
    matches = [shp for shp in candidates if norm_name(shp.stem).startswith(province)]
    if len(matches) != 1:
        raise ValueError(f"Could not identify the province shapefile in {archive_path}: {candidates}")
    return matches[0]


def process_archive(
    layer_kind: str,
    hf_item: dict[str, Any],
    target_provinces: list[str],
    lgu_by_province: dict[str, list[dict[str, Any]]],
    contracts_tbl: pa.Table,
    overlay_engine: Path,
    archive_dir: Path | None = None,
) -> dict[str, Any]:
    """Download one provincial NOAH zip, run LGU & contract spatial checks, and delete temp data."""
    rel_path = str(hf_item["path"])
    filename = rel_path.rsplit("/", 1)[-1]
    url = f"{HF_RESOLVE_BASE}/{urllib.parse.quote(rel_path, safe='/')}"
    level_col = "Var" if layer_kind == "flood_100yr" else "HAZ"

    target_lgus = [lgu for prov in target_provinces for lgu in lgu_by_province.get(prov, [])]
    if not target_lgus:
        raise ValueError(f"No target LGUs resolved for {filename} -> {target_provinces}")

    t0 = time.monotonic()
    with tempfile.TemporaryDirectory(prefix="noah_") as tmpdir:
        tmp = Path(tmpdir)
        cached_archive = archive_dir / rel_path if archive_dir is not None else None
        zip_path = cached_archive if cached_archive is not None and cached_archive.is_file() else tmp / filename
        if zip_path.parent == tmp:
            download_with_retry(url, zip_path)
        if hf_item.get("size") is not None and zip_path.stat().st_size != hf_item["size"]:
            raise ValueError(f"Unexpected archive size for {rel_path}")
        with zipfile.ZipFile(zip_path) as zf:
            if not zf.namelist():
                print(f"NOTE: Upstream archive {rel_path} is empty (0 entries); marking uncovered.", flush=True)
                return {
                    "path": rel_path,
                    "provinces": target_provinces,
                    "empty_archive": True,
                    "lgu_rows": [],
                    "contract_rows": [],
                    "elapsed_s": round(time.monotonic() - t0, 2),
                }
            zf.extractall(tmp)

        shp_path = archive_shapefile(tmp, rel_path)
        prj_path = shp_path.with_suffix(".prj")

        con = duckdb.connect()
        try:
            con.execute("LOAD spatial; SET geometry_always_xy = true; SET preserve_insertion_order = false; SET threads = 2; SET memory_limit = '2GB';")
            poly_tbl = _extract_polygons_from_shp(con, shp_path, prj_path, level_col)
            if poly_tbl.num_rows == 0:
                return {"path": rel_path, "provinces": target_provinces, "lgu_rows": [], "contract_rows": [], "elapsed_s": round(time.monotonic() - t0, 2)}

            con.register("raw_parts", poly_tbl)
            con.execute(
                """
                CREATE TEMP TABLE haz_raw AS
                SELECT level, g, ST_NPoints(g) AS npts
                FROM (SELECT level, ST_GeomFromWKB(wkb) AS g FROM raw_parts)
                """
            )
            lgu_rows = lgu_hazard_areas(
                con, target_lgus, overlay_engine, partition=(hf_item.get("size") or 0) >= PARTITION_ARCHIVE_BYTES,
            )
            contract_rows = contract_hazard_levels(con, contracts_tbl)
        finally:
            con.close()

    return {
        "path": rel_path,
        "provinces": target_provinces,
        "lgu_rows": [(str(p), float(h), float(m), float(lo)) for p, h, m, lo in lgu_rows],
        "contract_rows": [
            (str(cid), int(ex), int(b2), int(b5), float(na) if na is not None else None, float(nh) if nh is not None else None)
            for cid, ex, b2, b5, na, nh in contract_rows
        ],
        "elapsed_s": round(time.monotonic() - t0, 2),
    }


def classify_exposure_tier(high_med_pct: float | None) -> str:
    if high_med_pct is None:
        return "Uncovered"
    if high_med_pct >= 25.0:
        return "Very High (>=25% High+Med)"
    if high_med_pct >= 10.0:
        return "High (10–25%)"
    if high_med_pct >= 3.0:
        return "Moderate (3–10%)"
    return "Low (<3%)"


def classify_siting(
    covered: bool,
    exact_lvl: int | None,
    buf250_lvl: int | None,
    buf500_lvl: int | None,
) -> str:
    if not covered:
        return "NOAH Layer Unavailable"
    if exact_lvl in (2, 3):
        return "Inside High/Med Flood Zone"
    if exact_lvl == 1:
        return "Inside Low Flood Zone"
    if buf250_lvl and buf250_lvl > 0:
        return "Within 250m of Flood Zone"
    if buf500_lvl and buf500_lvl > 0:
        return "250m–500m from Flood Zone"
    return "Outside 500m of Mapped Flood Zone"


def _cache_file(cache_dir: Path | None, layer_kind: str, hf_item: dict[str, Any]) -> Path | None:
    if cache_dir is None:
        return None
    if hf_item.get("path") == "Storm Surge/StormSurgeAdvisory4/Samar.zip":
        version = "union-v7"  # Prior caches picked the neighboring Eastern Samar shapefile.
    else:
        version = "union-v6" if (hf_item.get("size") or 0) >= PARTITION_ARCHIVE_BYTES else "union-v5"
    key = hashlib.sha256(f"{version}:{layer_kind}:{hf_item.get('path')}:{hf_item.get('oid')}:{hf_item.get('size')}".encode()).hexdigest()[:20]
    return cache_dir / f"{layer_kind}_{norm_name(str(hf_item['path']).rsplit('/', 1)[-1][:-4])}_{key}.json"


def _run_layer(
    layer_kind: str,
    zips: list[dict[str, Any]],
    prov_by_norm: dict[str, str],
    lgu_by_province: dict[str, list[dict[str, Any]]],
    contracts_tbl: pa.Table,
    workers: int,
    overlay_engine: Path,
    cache_dir: Path | None = None,
    archive_dir: Path | None = None,
) -> tuple[dict[str, tuple[float, float, float]], dict[str, tuple[int, int, int, float | None, float | None]], set[str], list[str]]:
    lgu_acc: dict[str, tuple[float, float, float]] = {}
    contract_acc: dict[str, list[Any]] = {}
    covered_provinces: set[str] = set()
    if cache_dir is not None:
        cache_dir.mkdir(parents=True, exist_ok=True)

    jobs = []
    cached_results: list[tuple[dict[str, Any], list[str]]] = []
    def _accumulate(res: dict[str, Any], provs: list[str]) -> None:
        if res.get("empty_archive"):
            empty_archives.append(str(res["path"]))
            return
        covered_provinces.update(provs)
        for psgc, h_m2, m_m2, l_m2 in res["lgu_rows"]:
            lgu_acc[psgc] = h_m2, m_m2, l_m2
        for cid, ex, b2, b5, na, nh in res["contract_rows"]:
            cur = contract_acc.get(cid)
            if cur is None:
                contract_acc[cid] = [ex, b2, b5, na, nh]
            else:
                cur[0] = max(cur[0], ex)
                cur[1] = max(cur[1], b2)
                cur[2] = max(cur[2], b5)
                if na is not None and (cur[3] is None or na < cur[3]):
                    cur[3] = na
                if nh is not None and (cur[4] is None or nh < cur[4]):
                    cur[4] = nh

    assigned_provinces = set()
    for item in zips:
        filename = str(item["path"]).rsplit("/", 1)[-1]
        provs = resolve_target_provinces(filename, prov_by_norm)
        overlap = assigned_provinces.intersection(provs)
        if overlap:
            raise ValueError(f"{layer_kind} needs a polygon union across archives for {sorted(overlap)}")
        assigned_provinces.update(provs)
        cf = _cache_file(cache_dir, layer_kind, item)
        if cf is not None and cf.is_file():
            cached_results.append((json.loads(cf.read_text(encoding="utf-8")), provs))
        else:
            jobs.append((item, provs, cf))

    total = len(zips)
    done = 0
    empty_archives: list[str] = []

    for res, provs in cached_results:
        done += 1
        _accumulate(res, provs)
        print(f"[{layer_kind} {done}/{total}] {res['path']} (cached)", flush=True)

    if jobs:
        failures = []
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {
                pool.submit(process_archive, layer_kind, item, provs, lgu_by_province, contracts_tbl, overlay_engine, archive_dir): (item, provs, cf)
                for item, provs, cf in jobs
            }
            for fut in as_completed(futures):
                done += 1
                item, provs, cf = futures[fut]
                try:
                    res = fut.result()
                except Exception as exc:  # noqa: BLE001
                    failure = f"{item['path']}: {exc}"
                    print(f"[{layer_kind} {done}/{total}] Failed {failure}", file=sys.stderr, flush=True)
                    failures.append(failure)
                    continue
                if cf is not None:
                    tmp_cf = cf.with_suffix(".json.tmp")
                    tmp_cf.write_text(json.dumps(res), encoding="utf-8")
                    tmp_cf.replace(cf)
                _accumulate(res, provs)
                print(
                    f"[{layer_kind} {done}/{total}] {res['path']} -> {len(res['lgu_rows'])} LGUs, "
                    f"{len(res['contract_rows'])} contracts ({res['elapsed_s']}s)",
                    flush=True,
                )
        if failures:
            raise RuntimeError("NOAH archives failed:\n" + "\n".join(failures))

    contract_out = {k: (v[0], v[1], v[2], v[3], v[4]) for k, v in contract_acc.items()}
    return lgu_acc, contract_out, covered_provinces, sorted(empty_archives)


def _pcts_from_m2(high_m2: float, med_m2: float, low_m2: float, area_m2: float, label: str) -> tuple[float, float, float, float, float]:
    if area_m2 <= 0:
        return 0.0, 0.0, 0.0, 0.0, 0.0
    hp = 100.0 * high_m2 / area_m2
    mp = 100.0 * med_m2 / area_m2
    lp = 100.0 * low_m2 / area_m2
    tot = hp + mp + lp
    # GEOS clips in lon/lat, while area is geodesic. Tiny differences in boundary segments are possible.
    if tot > 100.005:
        raise ValueError(f"{label} union covers {tot:.5f}% of the LGU")
    return (
        round(hp, 2),
        round(mp, 2),
        round(lp, 2),
        round(min(100.0, hp + mp), 2),
        round(min(100.0, hp + mp + lp), 2),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=4, help="Parallel archive workers (default: 4)")
    parser.add_argument("--cache-dir", type=Path, default=Path("/tmp/noah_archive_cache"), help="Optional per-archive JSON cache directory")
    parser.add_argument("--archive-dir", type=Path, help="Prefer local copies at their paths in the source manifest")
    parser.add_argument("--output-dir", type=Path, default=DERIVED_DIR, help="Directory for the output Parquets and manifest")
    parser.add_argument("--no-cache", action="store_true", help="Disable per-archive JSON cache")
    parser.add_argument("--only-provinces", type=str, default="", help="Comma-separated province names for test runs")
    parser.add_argument("--skip-storm-surge", action="store_true", help="Skip Storm Surge Advisory 4 layer")
    parser.add_argument("--dry-run", action="store_true", help="List and verify archive-to-province mapping only")
    args = parser.parse_args()
    if (args.only_provinces or args.skip_storm_surge) and not args.dry_run and args.output_dir == DERIVED_DIR:
        parser.error("Choose a separate --output-dir for a partial rebuild")
    cache_dir = None if args.no_cache else args.cache_dir

    t_start = time.monotonic()
    lgu_rows, prov_by_norm = load_lgu_targets()
    lgu_by_province: dict[str, list[dict[str, Any]]] = {}
    for row in lgu_rows:
        lgu_by_province.setdefault(row["province"], []).append(row)

    flood_zips, flood_skipped = hf_list_zips("Flood/100yr")
    ssa4_zips, ssa4_skipped = ([], []) if args.skip_storm_surge else hf_list_zips("Storm Surge/StormSurgeAdvisory4")

    if args.only_provinces:
        wanted = {norm_name(p) for p in args.only_provinces.split(",") if p.strip()}
        flood_zips = [
            z for z in flood_zips
            if any(norm_name(p) in wanted for p in resolve_target_provinces(z["path"].rsplit("/", 1)[-1], prov_by_norm))
        ]
        ssa4_zips = [
            z for z in ssa4_zips
            if any(norm_name(p) in wanted for p in resolve_target_provinces(z["path"].rsplit("/", 1)[-1], prov_by_norm))
        ]

    flood_provs = {p for z in flood_zips for p in resolve_target_provinces(z["path"].rsplit("/", 1)[-1], prov_by_norm)}
    ssa4_provs = {p for z in ssa4_zips for p in resolve_target_provinces(z["path"].rsplit("/", 1)[-1], prov_by_norm)}
    missing_flood = sorted(set(lgu_by_province) - flood_provs)

    if args.dry_run:
        print(json.dumps({
            "lgu_count": len(lgu_rows),
            "province_count": len(lgu_by_province),
            "flood_100yr_zips": len(flood_zips),
            "flood_100yr_skipped": flood_skipped,
            "flood_100yr_missing_provinces": missing_flood,
            "ssa4_zips": len(ssa4_zips),
            "ssa4_covered_provinces": len(ssa4_provs),
        }, indent=2))
        return

    overlay_engine = build_overlay_engine()
    contracts = load_contract_points(lgu_rows, prov_by_norm)
    contracts_tbl = pa.table(
        {
            "contract_id": pa.array([c["contract_id"] for c in contracts]),
            "longitude": pa.array([c["longitude"] for c in contracts], type=pa.float64()),
            "latitude": pa.array([c["latitude"] for c in contracts], type=pa.float64()),
            "has_valid_coords": pa.array([c["has_valid_coords"] for c in contracts], type=pa.int32()),
        }
    )

    flood_lgu, flood_contracts, covered_flood_provs, flood_empty = _run_layer(
        "flood_100yr", flood_zips, prov_by_norm, lgu_by_province, contracts_tbl, args.workers, overlay_engine, cache_dir, args.archive_dir
    )
    if args.skip_storm_surge:
        ssa4_lgu, ssa4_contracts, covered_ssa4_provs, ssa4_empty = {}, {}, set(), []
    else:
        ssa4_lgu, ssa4_contracts, covered_ssa4_provs, ssa4_empty = _run_layer(
            "storm_surge_ssa4", ssa4_zips, prov_by_norm, lgu_by_province, contracts_tbl, args.workers, overlay_engine, cache_dir, args.archive_dir
        )

    lgu_records: list[dict[str, Any]] = []
    for lgu in lgu_rows:
        psgc = lgu["psgc"]
        prov = lgu["province"]
        area_m2 = lgu["area_m2"]
        f_cov = prov in covered_flood_provs
        s_cov = prov in covered_ssa4_provs

        if f_cov:
            fh, fm, fl = flood_lgu.get(psgc, (0.0, 0.0, 0.0))
            f_hp, f_mp, f_lp, f_hmp, f_any = _pcts_from_m2(fh, fm, fl, area_m2, f"{lgu['name']} ({psgc}) Flood")
            f_hkm, f_mkm, f_lkm = (round(value / 1e6, 3) for value in (fh, fm, fl))
        else:
            f_hp = f_mp = f_lp = f_hmp = f_any = None
            f_hkm = f_mkm = f_lkm = None

        if s_cov:
            sh, sm, sl = ssa4_lgu.get(psgc, (0.0, 0.0, 0.0))
            s_hp, s_mp, s_lp, _, s_any = _pcts_from_m2(sh, sm, sl, area_m2, f"{lgu['name']} ({psgc}) SSA4")
        else:
            s_hp = s_mp = s_lp = s_any = None

        tier = classify_exposure_tier(f_hmp)
        if f_cov:
            ind_label = "NOAH 100-yr High+Med Flood Exposure"
            ind_val = f_hmp
            note_parts = [
                f"100-yr flood area: {f_hmp:.2f}% High+Med ({f_hp:.2f}% High, {f_mp:.2f}% Med, {f_lp:.2f}% Low)",
                f"Storm Surge SSA4 (>5m): {s_any:.2f}% any severity" if s_cov and s_any is not None else "Storm Surge SSA4: inland/uncovered",
            ]
        elif s_cov and s_any is not None:
            ind_label = "NOAH Storm Surge Advisory 4 Exposure"
            ind_val = s_any
            note_parts = [
                f"100-yr flood layer unavailable for {prov} in Project NOAH",
                f"Storm Surge SSA4 (>5m): {s_any:.2f}% ({s_hp:.2f}% High, {s_mp:.2f}% Med, {s_lp:.2f}% Low)",
            ]
        else:
            ind_label = "NOAH Hazard Layer Unavailable"
            ind_val = 0.0
            note_parts = [f"Project NOAH 100-yr flood layer unavailable for {prov}."]

        lgu_records.append(
            {
                "psgc": psgc,
                "indicator_label": ind_label,
                "value": float(ind_val) if ind_val is not None else 0.0,
                "unit": "% of LGU area",
                "source_label": SOURCE_LABEL,
                "source_url": SOURCE_URL,
                "note": " · ".join(note_parts),
                "lgu_name": lgu["name"],
                "province": prov,
                "lgu_kind": lgu["kind"],
                "lgu_area_km2": round(area_m2 / 1e6, 2),
                "flood_100yr_covered": f_cov,
                "flood_100yr_high_pct": f_hp,
                "flood_100yr_med_pct": f_mp,
                "flood_100yr_low_pct": f_lp,
                "flood_100yr_high_med_pct": f_hmp,
                "flood_100yr_any_pct": f_any,
                "flood_100yr_high_km2": f_hkm,
                "flood_100yr_med_km2": f_mkm,
                "flood_100yr_low_km2": f_lkm,
                "storm_surge_ssa4_covered": s_cov,
                "storm_surge_ssa4_high_pct": s_hp,
                "storm_surge_ssa4_med_pct": s_mp,
                "storm_surge_ssa4_low_pct": s_lp,
                "storm_surge_ssa4_any_pct": s_any,
                "exposure_tier": tier,
            }
        )

    contract_records: list[dict[str, Any]] = []
    for c in contracts:
        cid = c["contract_id"]
        f_hit = flood_contracts.get(cid)
        s_hit = ssa4_contracts.get(cid)
        f_cov = (c["province"] in covered_flood_provs) or (f_hit is not None)
        s_cov = (c["province"] in covered_ssa4_provs) or (s_hit is not None)

        if f_cov:
            f_ex, f_b2, f_b5, f_na, f_nh = f_hit if f_hit is not None else (0, 0, 0, None, None)
            f_na_r = round(f_na, 1) if f_na is not None else None
            f_nh_r = round(f_nh, 1) if f_nh is not None else None
        else:
            f_ex = f_b2 = f_b5 = None
            f_na_r = f_nh_r = None

        if s_cov:
            s_ex, s_b2, _, _, _ = s_hit if s_hit is not None else (0, 0, 0, None, None)
        else:
            s_ex = s_b2 = None

        contract_records.append(
            {
                "contract_id": cid,
                "longitude": c["longitude"],
                "latitude": c["latitude"],
                "has_valid_coords": c["has_valid_coords"],
                "flood_100yr_covered": f_cov,
                "flood_100yr_exact_level": f_ex,
                "flood_100yr_buf250_level": f_b2,
                "flood_100yr_buf500_level": f_b5,
                "nearest_flood_m": f_na_r,
                "nearest_high_flood_m": f_nh_r,
                "storm_surge_ssa4_exact_level": s_ex,
                "storm_surge_ssa4_buf250_level": s_b2,
                "siting_class": classify_siting(f_cov, f_ex, f_b2, f_b5),
            }
        )

    args.output_dir.mkdir(parents=True, exist_ok=True)
    lgu_schema = pa.schema([
        ("psgc", pa.string()),
        ("indicator_label", pa.string()),
        ("value", pa.float64()),
        ("unit", pa.string()),
        ("source_label", pa.string()),
        ("source_url", pa.string()),
        ("note", pa.string()),
        ("lgu_name", pa.string()),
        ("province", pa.string()),
        ("lgu_kind", pa.string()),
        ("lgu_area_km2", pa.float64()),
        ("flood_100yr_covered", pa.bool_()),
        ("flood_100yr_high_pct", pa.float64()),
        ("flood_100yr_med_pct", pa.float64()),
        ("flood_100yr_low_pct", pa.float64()),
        ("flood_100yr_high_med_pct", pa.float64()),
        ("flood_100yr_any_pct", pa.float64()),
        ("flood_100yr_high_km2", pa.float64()),
        ("flood_100yr_med_km2", pa.float64()),
        ("flood_100yr_low_km2", pa.float64()),
        ("storm_surge_ssa4_covered", pa.bool_()),
        ("storm_surge_ssa4_high_pct", pa.float64()),
        ("storm_surge_ssa4_med_pct", pa.float64()),
        ("storm_surge_ssa4_low_pct", pa.float64()),
        ("storm_surge_ssa4_any_pct", pa.float64()),
        ("exposure_tier", pa.string()),
    ])
    contract_schema = pa.schema([
        ("contract_id", pa.string()),
        ("longitude", pa.float64()),
        ("latitude", pa.float64()),
        ("has_valid_coords", pa.int32()),
        ("flood_100yr_covered", pa.bool_()),
        ("flood_100yr_exact_level", pa.int32()),
        ("flood_100yr_buf250_level", pa.int32()),
        ("flood_100yr_buf500_level", pa.int32()),
        ("nearest_flood_m", pa.float64()),
        ("nearest_high_flood_m", pa.float64()),
        ("storm_surge_ssa4_exact_level", pa.int32()),
        ("storm_surge_ssa4_buf250_level", pa.int32()),
        ("siting_class", pa.string()),
    ])

    lgu_out = args.output_dir / LGU_HAZARDS_OUT.name
    contract_out = args.output_dir / CONTRACT_HAZARDS_OUT.name
    manifest_out = args.output_dir / MANIFEST_OUT.name
    tmp_lgu = lgu_out.with_suffix(".parquet.tmp")
    tmp_con = contract_out.with_suffix(".parquet.tmp")
    pq.write_table(pa.Table.from_pylist(lgu_records, schema=lgu_schema), tmp_lgu, compression="zstd")
    pq.write_table(pa.Table.from_pylist(contract_records, schema=contract_schema), tmp_con, compression="zstd")
    tmp_lgu.replace(lgu_out)
    tmp_con.replace(contract_out)

    manifest = {
        "source_repo": HF_REPO,
        "source_url": SOURCE_URL,
        "license": "ODC-ODbL (UP NOAH / DOST / UP NIGS / PAGASA via BetterGov.PH)",
        "retrieved_date": date.today().isoformat(),
        "elapsed_seconds": round(time.monotonic() - t_start, 2),
        "lgu_overlay_method": "Spheroid area of the polygon union clipped to each LGU, assigning overlaps to the highest severity",
        "lgu_hazards": {
            "file": f"data/external/derived/{lgu_out.name}",
            "sha256": sha256_file(lgu_out),
            "rows": len(lgu_records),
            "flood_100yr_covered_lgus": sum(1 for r in lgu_records if r["flood_100yr_covered"]),
            "flood_100yr_uncovered_lgus": sum(1 for r in lgu_records if not r["flood_100yr_covered"]),
            "flood_100yr_missing_provinces": sorted(set(lgu_by_province) - covered_flood_provs),
            "storm_surge_ssa4_covered_lgus": sum(1 for r in lgu_records if r["storm_surge_ssa4_covered"]),
        },
        "flood_contract_hazards": {
            "file": f"data/external/derived/{contract_out.name}",
            "sha256": sha256_file(contract_out),
            "rows": len(contract_records),
            "flood_100yr_covered_contracts": sum(1 for r in contract_records if r["flood_100yr_covered"]),
        },
        "archives": {
            "flood_100yr_count": len(flood_zips),
            "flood_100yr_skipped_duplicates": flood_skipped,
            "flood_100yr_empty_upstream": flood_empty,
            "flood_100yr_files": [{"path": z["path"], "size": z.get("size"), "oid": z.get("oid")} for z in flood_zips],
            "storm_surge_ssa4_count": len(ssa4_zips),
            "storm_surge_ssa4_skipped_duplicates": ssa4_skipped,
            "storm_surge_ssa4_empty_upstream": ssa4_empty,
            "storm_surge_ssa4_files": [{"path": z["path"], "size": z.get("size"), "oid": z.get("oid")} for z in ssa4_zips],
        },
    }
    tmp_man = manifest_out.with_suffix(".json.tmp")
    tmp_man.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp_man.replace(manifest_out)
    print(f"Done in {manifest['elapsed_seconds']}s! Wrote {lgu_out}, {contract_out}, {manifest_out}")


if __name__ == "__main__":
    main()
