"""Build the local FY2026 Budget Flow snapshot from the DBM workbook and boundary ZIP."""
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unicodedata
from zipfile import ZipFile

from openpyxl import load_workbook
import pyarrow as pa
import pyarrow.parquet as pq

KINDS = {
    "Provinces": "Province", "Cities": "City",
    "Municipalities": "Municipality", "Barangays": "Barangay",
}
LAYERS = {"provdists-region": 2, "municities-provdist": 3, "bgysubmuns-municity": 4}
GEO_KINDS = {"Prov": "Province", "City": "City", "Mun": "Municipality", "Bgy": "Barangay"}
INDEPENDENT_COMPONENT_CITIES = {
    ("Maguindanao del Norte", "cotabato"), ("Pangasinan", "dagupan"),
    ("Camarines Sur", "naga"), ("Leyte", "ormoc"), ("Isabela", "santiago"),
}
TOTALS = {
    "Province": 273_817_224_560, "City": 274_103_597_953,
    "Municipality": 404_486_915_087, "Barangay": 238_101_934_400,
}
WORKBOOK_SHA256 = "ac2edac55189f974f446a375cb92648834e88bfae6694ed56b2800c2ed5caba0"
BOUNDARIES_SHA256 = "a98f5a29bebac0708526d08d9452bbbe90b4bf72d28cb53e6535664e28e26086"
MAPPED = {"Province": 82, "City": 149, "Municipality": 1491, "Barangay": 41912}
ROW_COUNTS = {"Province": 83, "City": 149, "Municipality": 1491, "Barangay": 41986}


def publish_snapshot(output, rows, geometry_rows):
    """Expose a complete pair at once. Readers already on an older pair may finish."""
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as temp:
        stage = Path(temp) / "pair"
        stage.mkdir()
        files = ("allotments.parquet", "boundaries.parquet")
        for filename, records in zip(files, (rows, geometry_rows)):
            pq.write_table(pa.Table.from_pylist(records), stage / filename,
                           compression="zstd", compression_level=12, row_group_size=512)

        # Preserve the historical flat-file layout for new destinations.
        if not output.exists() or not any(output.iterdir()):
            try:
                stage.replace(output)
                return
            except OSError:
                if not output.is_dir():
                    raise

        hashes = [sha256((stage / f).read_bytes()).hexdigest() for f in files]

        def matches(directory):
            return all((directory / f).is_file() and sha256((directory / f).read_bytes()).hexdigest() == digest
                       for f, digest in zip(files, hashes))

        pointer = output / "CURRENT"
        if not pointer.exists() and matches(output):
            return
        generation = "snapshot-" + sha256("".join(hashes).encode("ascii")).hexdigest()
        destination = output / generation
        try:
            stage.rename(destination)
        except OSError:
            if not matches(destination):
                raise
        marker = Path(temp) / "CURRENT"
        marker.write_text(generation, encoding="ascii")
        marker.replace(pointer)


def name_key(value):
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower()
    value = re.sub(r"^city of | city$|\s*\(pob\.?\)", "", value)
    value = re.sub(r"\b(sto|sta|st)\.?\s", lambda m: {"sto": "santo ", "sta": "santa ", "st": "saint "}[m[1]], value)
    return re.sub(r"[^a-z0-9]", "", value)


def workbook_rows(path, fiscal_year=2026):
    book = load_workbook(path, read_only=True, data_only=True)
    col_name = f"FY {fiscal_year}"
    for sheet, kind in KINDS.items():
        values = book[sheet].values
        headers = next(values)
        for row_number, values_row in enumerate(values, start=2):
            raw = dict(zip(headers, values_row))
            amount = raw[col_name]
            if type(amount) is not int:
                continue
            region = raw["Region"]
            province = raw["Province"]
            locality = raw.get("Cities/Municipalities") or raw.get(kind) or ""
            name = raw[kind]
            code = str(raw["10-digit PSGC"]).zfill(10) if kind == "Barangay" else None
            yield {
                "id": f"{sheet}-{row_number}", "name": name, "kind": kind,
                "region": region, "province": province, "locality": locality if kind != "Province" else "",
                "psgc": code, "allotment": amount, "sheet": sheet, "source_row": row_number,
                "fiscal_year": fiscal_year,
            }
    book.close()


def boundary_index(path):
    by_name = defaultdict(set)
    by_code = {}
    with ZipFile(path) as archive:
        for member in archive.namelist():
            filename = Path(member).name
            level = next((value for prefix, value in LAYERS.items() if filename.startswith(prefix)), None)
            if level is None:
                continue
            for feature in json.load(archive.open(member))["features"]:
                props = feature["properties"]
                kind = GEO_KINDS.get(props["geo_level"])
                shape = feature["geometry"]
                if kind is None or not shape:
                    continue
                code = f"{props[f'adm{level}_psgc']:010d}"
                if code in by_code:
                    raise ValueError(f"Duplicate boundary code {code}.")
                by_code[code] = (shape, kind, f"{props['adm2_psgc']:010d}")
                if kind != "Barangay":
                    by_name[kind, name_key(props[f"adm{level}_en"])].add(code)
    return by_code, by_name


def build(workbook, boundaries, output, *, fiscal_year=2026, allow_unpinned=False):
    if not allow_unpinned:
        for path, digest in ((workbook, WORKBOOK_SHA256), (boundaries, BOUNDARIES_SHA256)):
            if sha256(Path(path).read_bytes()).hexdigest() != digest:
                raise ValueError(f"{path}: SHA-256 differs from the documented FY{fiscal_year} input.")
    rows = list(workbook_rows(workbook, fiscal_year=fiscal_year))
    totals = Counter()
    for row in rows:
        totals[row["kind"]] += row["allotment"]
    if not allow_unpinned and fiscal_year == 2026 and totals != TOTALS:
        raise ValueError(f"Allotments do not reconcile to final FY2026 DBM level totals: {totals}")

    by_code, by_name = boundary_index(boundaries)
    geometry_rows = []
    independent = set()
    for row in rows:
        code = row["psgc"]
        if code is None:
            candidates = by_name[row["kind"], name_key(row["name"])]
            if len(candidates) == 1:
                code = next(iter(candidates))
            elif len(candidates) > 1:
                parent = by_name["Province", name_key(row["province"])]
                scoped = {p for p in candidates if by_code[p][2] in parent}
                if len(scoped) == 1:
                    code = next(iter(scoped))
        row["psgc"] = code
    fiscal_codes = Counter(row["psgc"] for row in rows)
    for row in rows:
        code = row["psgc"]
        row["mapped"] = fiscal_codes[code] == 1 and code in by_code and by_code[code][1] == row["kind"]
        if row["mapped"]:
            shape, _, _ = by_code[code]
            geometry_rows.append({"id": row["id"], "geometry": json.dumps(shape, separators=(",", ":"))})
        if row["kind"] == "City" and (
            (code and code.endswith("00000"))
            or (row["province"], name_key(row["name"])) in INDEPENDENT_COMPONENT_CITIES
        ):
            independent.add((row["region"], row["province"], name_key(row["name"])))

    for row in rows:
        row["geographic_province"] = (
            "" if (row["region"], row["province"], name_key(row["locality"])) in independent
            else row["province"]
        )

    print("Mapped", Counter(row["kind"] for row in rows if row["mapped"]))
    print("Unmapped", Counter(row["kind"] for row in rows if not row["mapped"]))
    print("Unmapped upper-level rows", [(r["name"], r["province"]) for r in rows if not r["mapped"] and r["kind"] != "Barangay"])
    mapped_ids = {r["id"] for r in rows if r["mapped"]}
    if len(rows) != len({r["id"] for r in rows}) or len(mapped_ids) != len(geometry_rows) or mapped_ids != {r["id"] for r in geometry_rows}:
        raise ValueError("Boundary coverage or allotment IDs failed uniqueness/geometry parity.")
    if not allow_unpinned and fiscal_year == 2026 and (
        Counter(r["kind"] for r in rows) != ROW_COUNTS
        or Counter(r["kind"] for r in rows if r["mapped"]) != MAPPED
    ):
        raise ValueError("FY2026 boundary coverage or allotment IDs failed reconciliation.")
    publish_snapshot(output, rows, geometry_rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    parser.add_argument("boundaries", type=Path)
    parser.add_argument("--output", type=Path, default=Path("data/LGF/NTA"))
    parser.add_argument("--fiscal-year", type=int, default=2026)
    parser.add_argument("--allow-unpinned", action="store_true", help="Skip FY2026 pinned hash and level total checks")
    args = parser.parse_args()
    build(args.workbook, args.boundaries, args.output, fiscal_year=args.fiscal_year, allow_unpinned=args.allow_unpinned)
