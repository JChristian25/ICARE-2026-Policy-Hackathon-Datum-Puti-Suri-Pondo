"""Match the ACTUAL columns of DBM BESF Table B.9 to scoped GAA recipients."""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re

from suri_pondo.budget_destinations import SPENDING_PATH, agency_catalog


BASE = "https://www.dbm.gov.ph/wp-content/uploads/BESF"
SOURCES = {
    2020: f"{BASE}/BESF2022/B9.pdf",
    2021: f"{BASE}/BESF2023/B9.pdf",
    2022: f"{BASE}/BESF2024/Selected-BESF/B9.pdf",
    2023: f"{BASE}/BESF2025/B9.pdf",
    2024: f"{BASE}/BESF2026/B9.pdf",
    2025: f"{BASE}/BESF2027/B9.pdf",
}
UNSIGNED = r"(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)"
NUMBER = re.compile(rf"(?:-?{UNSIGNED}|\({UNSIGNED}\))")
ROW = re.compile(r"^(.+?) {2,}([_ (\-]*[0-9].*)$")
SPECIAL_RECIPIENTS = {"35", "36"}


def name_key(name):
    return re.sub(r"[^\w]+", " ", name.casefold()).strip()


def _name_variants(name):
    variants = {name_key(name)}
    stripped = re.sub(r"\s+\([A-Za-z0-9]+\)$", "", name).strip()
    if stripped != name:
        variants.add(name_key(stripped))
    return variants


def extract(text, year, catalog):
    if not re.search(rf"\b{year}\s+ACTUAL\b", text, re.IGNORECASE):
        raise ValueError(f"No FY{year} ACTUAL column found.")
    chapters = {}
    recipients = defaultdict(list)
    for row in catalog.values():
        if row["parent_id"] is None:
            names = {row["name"], *row.get("previous_names", ()), *row.get("source_department_names", ())}
            for candidate in names:
                for variant in _name_variants(candidate):
                    chapters.setdefault(variant, row["id"])
        elif year in row["totals"]:
            names = {row["name"], *row.get("previous_names", ()), *row.get("source_agency_names", ())}
            for candidate in names:
                key = (row["parent_id"], name_key(candidate))
                if row["id"] not in recipients[key]:
                    recipients[key].append(row["id"])
    bsgc_id = next((row["id"] for row in catalog.values()
                    if row["parent_id"] is None and row["department_code"] == "35"), None)
    results = defaultdict(set)
    chapter_recorded = set()
    chapter = None
    funds_section = False
    for page, content in enumerate(text.split("\f"), 1):
        previous = ""
        for line in content.splitlines():
            line = line.strip()
            if not line:
                continue
            if year == 2025 and page == 10 and "Highways (DP WH)" in line:
                # The published row reads DPWH. OCR inserts a space and a dash between columns.
                line = line.replace("(DP WH)", "(DPWH)").replace("—", " ")
            match = ROW.match(line)
            if not match:
                previous = name_key(line)
                continue
            name, numbers = match.groups()
            normalized = name_key(name)
            alternate = f"{previous} {normalized}".strip()
            parent = chapters.get(normalized) or chapters.get(alternate)
            if not parent and funds_section and bsgc_id and normalized in ("corporations bsgc", "bsgc") and (
                normalized == "corporations bsgc" or "corporations" in previous
            ):
                parent = bsgc_id
            if normalized == "special purpose funds" or (
                normalized == "support to government" and "budgetary" in previous
            ):
                funds_section = True
                chapter = None
            if normalized == "grand total":
                break
            if parent and (catalog[parent]["department_code"] in SPECIAL_RECIPIENTS) != funds_section:
                # Agencies can also appear as recipients of a specific fund in the second section.
                # Keep the department row and the explicitly named aggregate fund chapters.
                previous = ""
                continue
            matches = recipients.get((chapter, normalized)) or recipients.get((chapter, alternate), [])
            if parent:
                if parent not in chapter_recorded:
                    targets = [parent]
                elif chapter == parent and len(matches) == 1:
                    targets = matches
                else:
                    targets = [parent]
                chapter = parent
            else:
                targets = matches
            previous = ""
            if not targets or (not parent and len(targets) != 1):
                continue
            columns = numbers.replace("_", " ").split()[:5]
            if len(columns) != 5 or not all(NUMBER.fullmatch(value) for value in columns):
                continue
            amounts = tuple(int(value.replace(",", "").replace("(", "-").replace(")", "")) for value in columns)
            if sum(amounts[:4]) != amounts[4]:
                continue
            if parent and parent not in chapter_recorded:
                chapter_recorded.add(parent)
            for recipient in targets:
                if year in catalog[recipient]["totals"]:
                    results[recipient].add((page, amounts))
    return {recipient: {"page": page, "thousand_pesos": amounts}
            for recipient, records in results.items() if len(records) == 1 for page, amounts in records}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("extracts", type=Path, help="Directory of page-separated Table B.9 text, named by actual FY")
    parser.add_argument("--data", type=Path, default=Path("data"))
    args = parser.parse_args()
    catalog = agency_catalog(args.data)
    if catalog is None:
        parser.error("GAA Parquet is missing under the data directory.")
    results = defaultdict(dict)
    sources = {}
    for year, url in SOURCES.items():
        source = args.extracts / f"{year}.txt"
        if not source.exists():
            continue
        records = extract(source.read_text(), year, catalog)
        if not records:
            parser.error(f"No reconciled records for FY{year}.")
        sources[year] = url
        for recipient, row in records.items():
            results[recipient][year] = row
        print(f"FY{year}: {len(records)} scoped, reconciled records")
    if not results:
        parser.error("No Table B.9 text extracts found.")
    target = args.data / SPENDING_PATH
    target.write_text(json.dumps({"sources": sources, "recipients": results},
                                 ensure_ascii=False, sort_keys=True, indent=2) + "\n")


if __name__ == "__main__":
    main()
