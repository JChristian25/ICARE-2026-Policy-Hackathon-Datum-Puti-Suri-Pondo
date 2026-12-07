"""Build the lazy-loaded Budget Replay dataset from pinned public DBM files."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
from subprocess import check_output

from openpyxl import load_workbook
import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
WORKBOOK_URL = "https://api.compass.gov.ph/api/v1/public/nta/export?fy=2027"
WORKBOOK_SHA256 = "073ef75d1b4dee8b276fbd37b3b3ae0462f188a2c6494297ceec2144875773f5"
MEMO_BASE = "https://www.dbm.gov.ph/wp-content/uploads/Issuances"
NTA = (
    (2025, "Final", 1_034_604_869_000, "LBM 90-A", f"{MEMO_BASE}/2024/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO.-90A.pdf#page=2"),
    (2026, "Final", 1_190_509_672_000, "LBM 92-B", f"{MEMO_BASE}/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf"),
    (2027, "Indicative", 1_319_834_557_000, "LBM 94", f"{MEMO_BASE}/2026/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO.-94.pdf#page=4"),
)
SHEETS = {"Provinces": "Province", "Cities": "City", "Municipalities": "Municipality", "Barangays": "Barangay"}
RELEASE_BASE = "https://www.dbm.gov.ph/wp-content/uploads/e-Fund_Releases/Status-of-Allotment-Releases/2026"
REPORTS = (
    ("January", "2026-01-31", "06fe6fddb53833112567b01c9f3800038cf24fc69d9f62cf352cd165a0d8e6f8"),
    ("June", "2026-06-30", "3e60a5fd1c7dd531240cd21b639729c41ee096f6c9050c525e12bfa329ebd313"),
    ("October", "2026-10-31", "5f75d3ff07c06878137d3ab84a6a46290d7af8c5b2ea69a43b888ae26577209e"),
)
DEPARTMENTS = {
    "DA": "Department of Agriculture",
    "DepEd": "Department of Education",
    "DENR": "Department of Environment and Natural Resources",
    "DOH": "Department of Health",
    "DILG": "Department of the Interior and Local Government",
    "DPWH": "Department of Public Works and Highways",
    "DSWD": "Department of Social Welfare and Development",
    "DOTr": "Department of Transportation",
}


def require_checksum(path, expected):
    if sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f"{path.name} differs from the reviewed DBM snapshot.")


def read_nta(path):
    require_checksum(path, WORKBOOK_SHA256)
    workbook = load_workbook(path, read_only=True, data_only=True)
    baseline = {
        (entry["sheet"], entry["source_row"]): entry
        for entry in pq.read_table(ROOT / "data/LGF/NTA/allotments.parquet").to_pylist()
        if entry["psgc"] and entry["kind"] != "Barangay"
    }
    national = [0] * len(NTA)
    entities = []
    try:
        for sheet, kind in SHEETS.items():
            rows = iter(workbook[sheet].values)
            headers = next(rows)
            positions = [headers.index(f"FY {year}") for year, *_ in NTA]
            name_col = headers.index(kind)
            province_col = headers.index("Province")
            region_col = headers.index("Region")
            for number, row in enumerate(rows, 2):
                amounts = [row[position] for position in positions]
                for index, amount in enumerate(amounts):
                    if type(amount) is int:
                        national[index] += amount
                match = baseline.pop((sheet, number), None)
                if not match:
                    continue
                if (row[name_col], row[province_col], row[region_col], amounts[1]) != (
                    match["name"], match["province"], match["region"], match["allotment"]
                ):
                    raise ValueError(f"FY2026 identity or amount changed at {sheet} row {number}.")
                entities.append({
                    "id": match["psgc"], "name": match["name"], "kind": kind,
                    "location": match["region"] if kind == "Province" else match["province"],
                    "sheet": sheet, "row": number, "amounts": amounts,
                })
    finally:
        workbook.close()

    # The reviewed indicative workbook's barangay subtotal is ₱2 below LBM 94.
    if baseline or national != [NTA[0][2], NTA[1][2], NTA[2][2] - 2]:
        raise ValueError(f"Unexpected NTA coverage or amount: {national}, {len(baseline)} unmatched LGUs.")
    if len({entity["id"] for entity in entities}) != len(entities):
        raise ValueError("Duplicate PSGC in the replay directory.")
    return sorted(entities, key=lambda entity: (entity["name"].casefold(), entity["id"]))


def read_agencies(directory):
    entities = {
        code: {"id": code, "name": name, "initial": None, "amounts": [], "adjusted": []}
        for code, name in DEPARTMENTS.items()
    }
    for month, _, checksum in REPORTS:
        path = directory / f"{month}.pdf"
        require_checksum(path, checksum)
        first_page = check_output(["pdftotext", "-layout", "-f", "1", "-l", "1", path, "-"], text=True)
        for code, entity in entities.items():
            line, = re.findall(rf"^[ \t]*{code}[ \t]+(.+?)[ \t]+\d+\.\d+%[ \t]*$", first_page, re.MULTILINE)
            initial, adjustment, adjusted, releases, balance = [
                0 if value == "-" else int(value.replace(",", "").replace("(", "-").replace(")", "")) * 1000
                for value in line.split()
            ]
            if initial + adjustment != adjusted or adjusted - releases != balance or entity["initial"] not in (None, initial):
                raise ValueError(f"Failed to reconcile {code} in {month}.")
            entity["initial"] = initial
            entity["amounts"].append(releases)
            entity["adjusted"].append(adjusted)
    return list(entities.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_directory", type=Path, help="Directory containing nta.xlsx and the three named monthly PDFs")
    parser.add_argument("--output", type=Path, default=ROOT / "frontend/src/budget-replay/snapshots.json")
    args = parser.parse_args()
    snapshot = {
        "workbook": {"url": WORKBOOK_URL, "sha256": WORKBOOK_SHA256},
        "nta": [{"id": str(year), "status": status, "total": total, "label": label, "url": url}
                for year, status, total, label, url in NTA],
        "releases": [{"id": date, "label": f"DBM {month} report", "url": f"{RELEASE_BASE}/{month}/By-Department-{month}-2026.pdf#page=1"}
                     for month, date, _ in REPORTS],
        "lgus": read_nta(args.source_directory / "nta.xlsx"),
        "agencies": read_agencies(args.source_directory),
    }
    args.output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(snapshot['lgus'])} LGUs and {len(snapshot['agencies'])} agencies.")


if __name__ == "__main__":
    main()
