"""Reported LGU fiscal activity and sourced national budget histories."""
from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path
import re

import duckdb

from .panels import norm_name, number

BLGF = "https://blgf.gov.ph/lgu-fiscal-data/"
DBM_GAA = "https://www.dbm.gov.ph/index.php"
GAA_SOURCES = {
    2020: "2020/general-appropriations-act-gaa-fy-2020",
    2021: "2021/general-appropriations-act-gaa-fy-2021",
    2022: "2022/general-appropriations-act-fy-2022",
    2023: "2023/general-appropriations-act-fy-2023",
    2024: "2024/general-appropriations-act-gaa-fy-2024",
    2025: "2025/general-appropriations-act-gaa-fy-2025",
    2026: "2026/general-appropriations-act-gaa-fy-2026",
}
SRE_PATH = "LGF/SRE/lgu_finance_1992_2025.parquet"
SEF_PATH = "LGF/SEF/lgu_sef_2009_2025.parquet"
GAA_PATH = "BetterGov/Open_Budget_Data/open_budget_gaa_2020_2026.parquet"
SPENDING_PATH = "national_budget/besf_actuals.json"
REPO_SPENDING = Path(__file__).resolve().parents[1] / "data" / SPENDING_PATH
PACKAGED_SPENDING = Path(__file__).with_name("besf_actuals.json")
SPENDING_CLASSES = (
    "Personnel services", "Maintenance and other operating expenses",
    "Capital outlays and net lending", "Financial expenses",
)
YEARS = (2024, 2025)

CHAPTER_META = {
    ("01", False): ("CONGRESS", "CONGRESS", "legislative_judicial"),
    ("01", True): ("NEW_GAA_SPF", "SPF", "funds_goccs"),
    ("02", False): ("OP", "OP", "executive"),
    ("03", False): ("OVP", "OVP", "executive"),
    ("04", False): ("DAR", "DAR", "executive"),
    ("04", True): ("AUTO_APPROP", "AUTO", "funds_goccs"),
    ("05", False): ("DA", "DA", "executive"),
    ("06", False): ("DBM", "DBM", "executive"),
    ("07", False): ("DepEd", "DepEd", "executive"),
    ("08", False): ("SUCs", "SUCs", "sucs"),
    ("09", False): ("DOE", "DOE", "executive"),
    ("10", False): ("DENR", "DENR", "executive"),
    ("11", False): ("DOF", "DOF", "executive"),
    ("12", False): ("DFA", "DFA", "executive"),
    ("13", False): ("DOH", "DOH", "executive"),
    ("14", False): ("DILG", "DILG", "executive"),
    ("15", False): ("DOJ", "DOJ", "executive"),
    ("16", False): ("DOLE", "DOLE", "executive"),
    ("17", False): ("DND", "DND", "executive"),
    ("18", False): ("DPWH", "DPWH", "executive"),
    ("19", False): ("DOST", "DOST", "executive"),
    ("20", False): ("DSWD", "DSWD", "executive"),
    ("21", False): ("DOT", "DOT", "executive"),
    ("22", False): ("DTI", "DTI", "executive"),
    ("24", False): ("DEPDev", "DEPDev", "executive"),
    ("25", False): ("PCO", "PCO", "executive"),
    ("26", False): ("OEOs", "OEOs", "executive"),
    ("28", False): ("JLEC", "JLEC", "legislative_judicial"),
    ("29", False): ("JUD", "JUD", "legislative_judicial"),
    ("30", False): ("CSC", "CSC", "constitutional"),
    ("31", False): ("COA", "COA", "constitutional"),
    ("32", False): ("COMELEC", "COMELEC", "constitutional"),
    ("33", False): ("OMB", "OMB", "constitutional"),
    ("34", False): ("CHR", "CHR", "constitutional"),
    ("35", False): ("BSGC", "BSGC", "funds_goccs"),
    ("36", False): ("ALGU", "ALGU", "funds_goccs"),
    ("37", False): ("DICT", "DICT", "executive"),
    ("38", False): ("DOTr", "DOTr", "executive"),
    ("39", False): ("DHSUD", "DHSUD", "executive"),
    ("40", False): ("DMW", "DMW", "executive"),
}

AGENCIES = {
    alias: (code, name)
    for (code, is_fund), (alias, _, _) in CHAPTER_META.items()
    if not is_fund
    for name in ()  # preserved as alias lookup; full catalog uses CHAPTER_META
}

SRE_NTA = "CURRENT OPERATING INCOME | EXTERNAL SOURCES | National Tax Allotment | Total Non-Tax Revenue | Total"
SRE_TOTAL = "TOTAL CURRENT OPERATING EXPENDITURES | TOTAL EXTERNAL SOURCES | TOTAL SOCIAL SERVICES | Total"
SOCIAL = "TOTAL CURRENT OPERATING EXPENDITURES | SOCIAL SERVICES | TOTAL EXTERNAL SOURCES"
SRE_CATEGORIES = {
    "General public services": "CURRENT OPERATING INCOME | GENERAL PUBLIC SERVICES | TOTAL EXTERNAL SOURCES | Total Non-Tax Revenue | Total",
    "Education, culture, sports, and manpower development": f"{SOCIAL} | Education, Culture & Sports/ Manpower Development | Total",
    "Health, nutrition, and population control": f"{SOCIAL} | Health, Nutrition & Population Control | Total",
    "Labor and employment": f"{SOCIAL} | Labor and Employment | Total",
    "Housing and community development": f"{SOCIAL} | Housing and Community Development | Total",
    "Social services and welfare": f"{SOCIAL} | Social Services and Social Welfare | Total",
    "Economic services": "TOTAL CURRENT OPERATING EXPENDITURES | ECONOMIC SERVICES | TOTAL EXTERNAL SOURCES | TOTAL SOCIAL SERVICES | Total",
    "Debt interest and other charges": "TOTAL CURRENT OPERATING EXPENDITURES | DEBT SERVICE (Interest Expense & Other Charges) | TOTAL EXTERNAL SOURCES | TOTAL SOCIAL SERVICES | Total",
}

SEF_COLLECTION = "Income | RPT Collections (SEF)"
SEF_PREFIX = "Expenditures | Expenditures on Education, Culture & Sports/Manpower Development from the Special Education Fund by Office | "
SEF_TOTAL = SEF_PREFIX + "Total Expenditures"
SEF_CATEGORIES = (
    "General Administration", "Education Subsidiary Services", "Elementary School", "Secondary School",
    "Vocational/Technical School", "University/College Education School", "Adult Education",
    "Maintenance Of Sports Center, Athletic Fields, Playground", "Manpower Development Management Tool",
    "Others", "Loan Amortization-Domestic(Debt Service-Principal)", "Interest Payment-Domestic(Debt Service-Interest)",
)

GAA_AMOUNT = "sum(amount_thousand_php::decimal(24, 5)) * 100000"
EXPENSE_CLASS = "coalesce(expense_class_name, 'Unclassified expense')"
FUND_SPLIT_YEARS = (2020, 2021, 2026)
SPECIAL_HEADINGS = {"New General Appropriations", "Automatic Appropriations"}


def _source_signature(path):
    try:
        stat = path.stat()
    except FileNotFoundError:
        return None
    return str(path), stat.st_mtime_ns, stat.st_size


def _quoted(columns):
    return ", ".join(f'"{name}"' for name in columns)


def _region(value):
    label = str(value).casefold().split(" (", 1)[0]
    return {
        "national capital region": "ncr",
        "cordillera administrative region": "car",
        "bangsamoro autonomous region in muslim mindanao": "barmm",
        "mimaropa region": "region iv-b",
    }.get(label, label)


def _identity(region, province, name, kind):
    local_name = norm_name(name)
    if str(kind).casefold() == "city":
        local_name = local_name.removesuffix(" city")
    return _region(region), norm_name(province), local_name, str(kind).casefold().strip()


def _centavos(value):
    amount = number(value)
    return int((amount * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP)) if amount is not None else None


def _breakdown(total, categories):
    items = [{"label": label, "centavos": value} for label, value in categories if value is not None]
    difference = total - sum(item["centavos"] for item in items) if total is not None else None
    return {"total_centavos": total, "categories": items, "difference_centavos": difference}


@lru_cache(maxsize=4)
def _load_sre(path, _mtime, _size):
    columns = ("REGION", "PROVINCE", "LGU NAME", "LGU TYPE", "source_file", SRE_NTA, SRE_TOTAL, *SRE_CATEGORIES.values())
    with duckdb.connect() as db:
        rows = db.execute(f"""
            SELECT fiscal_year, {_quoted(columns)} FROM read_parquet(?) WHERE fiscal_year IN (?, ?)
        """, [path, *YEARS]).fetchall()

    filings = defaultdict(list)
    for year, region, province, lgu, kind, source, nta, total, *amounts in rows:
        key = (year, *_identity(region, province, lgu, kind))
        # These two modern workbooks contain nominal pesos in the amount cells.
        # The flattened SRE source_units label is not a per-cell scaling guarantee.
        filings[key].append({
            "source": source, "preliminary": year == 2025, "nta_centavos": _centavos(nta),
            "spending": _breakdown(_centavos(total), zip(SRE_CATEGORIES, map(_centavos, amounts))),
        })
    return filings


@lru_cache(maxsize=4)
def _load_sef(path, _mtime, _size):
    columns = ("Region", "Province", "LGU Name", "LGU Type", "source_file", "source_sheet", "source_units",
               SEF_COLLECTION, SEF_TOTAL, *(SEF_PREFIX + field for field in SEF_CATEGORIES))
    with duckdb.connect() as db:
        rows = db.execute(f"""
            SELECT fiscal_year, {_quoted(columns)} FROM read_parquet(?) WHERE fiscal_year IN (?, ?)
        """, [path, *YEARS]).fetchall()
    filings = defaultdict(list)
    for year, region, province, lgu, kind, source, sheet, units, collection, total, *amounts in rows:
        if units != "PHP" or sheet not in ("Income", "Expenditures"):
            continue
        key = (year, *_identity(region, province, lgu, kind), sheet)
        facts = {"source": source, "sheet": sheet}
        if sheet == "Income":
            facts["rpt_centavos"] = _centavos(collection)
        else:
            facts["spending"] = _breakdown(_centavos(total), zip(SEF_CATEGORIES, map(_centavos, amounts)))
        filings[key].append(facts)
    return filings


def filings_for(root, row):
    sre_signature = _source_signature(root / SRE_PATH)
    sef_signature = _source_signature(root / SEF_PATH)
    sre = _load_sre(*sre_signature) if sre_signature else {}
    sef = _load_sef(*sef_signature) if sef_signature else {}
    identity = _identity(row["region"], row["province"], row["name"], row["kind"])
    filings = []
    for year in reversed(YEARS):
        key = (year, *identity)
        report = sre.get(key, [])
        income = sef.get((*key, "Income"), [])
        expenditures = sef.get((*key, "Expenditures"), [])
        if not any((report, income, expenditures)):
            continue
        filings.append({
            "year": year,
            "sre": report[0] if len(report) == 1 else None,
            "sef_income": income[0] if len(income) == 1 else None,
            "sef_expenditures": expenditures[0] if len(expenditures) == 1 else None,
            "ambiguous_filing": any(len(source) > 1 for source in (report, income, expenditures)),
        })
    return {"source_url": BLGF, "filings": filings, "available_sources": {"sre": bool(sre_signature), "sef": bool(sef_signature)}}


def _amount_rows(rows):
    return [{"label": label, "centavos": int(amount)} for label, amount in rows if amount is not None]


def _stable_key(fields):
    return sha256(json.dumps(fields).encode()).hexdigest()[:24]


def _clean_label(text):
    cleaned = str(text).replace("\x92", "'").replace("\u2019", "'").replace("\u2018", "'")
    cleaned = re.sub(r"(?<=[A-Za-z])Æ(?=[A-Za-z])", "'", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _strip_acronym(name):
    return re.sub(r"\s+\([A-Za-z0-9]+\)$", "", name).strip()


def _chapter_meta(code, is_special_fund, department):
    meta = CHAPTER_META.get((code, is_special_fund))
    if meta:
        return meta
    match = re.search(r"\(([A-Za-z0-9]+)\)$", department)
    acronym = match.group(1) if match else code
    return "d-" + _stable_key((code, is_special_fund)), acronym, "executive"


def _recipient_scope_key(recipient):
    return (
        recipient["department_code"],
        recipient["source_department_names"],
        recipient["agency_code"] if recipient["parent_id"] is not None else None,
        recipient["source_agency_names"] if recipient["parent_id"] is not None else (),
    )


@lru_cache(maxsize=4)
def _agency_catalog_bundle(path, _mtime, _size):
    with duckdb.connect() as db:
        rows = db.execute(f"""
            SELECT department_code, department_name, agency_code, agency_name, fiscal_year,
                   left(coalesce(fund_code, ''), 3) AS fund_prefix,
                   grouping(agency_code) AS chapter, {GAA_AMOUNT} AS amount
            FROM read_parquet(?)
            WHERE is_line_item = 1 AND department_name IS NOT NULL AND department_code IS NOT NULL
            GROUP BY GROUPING SETS (
                (department_code, department_name, fiscal_year, left(coalesce(fund_code, ''), 3)),
                (department_code, department_name, agency_code, agency_name, fiscal_year, left(coalesce(fund_code, ''), 3))
            )
            HAVING sum(amount_thousand_php) IS NOT NULL
            ORDER BY department_code, fiscal_year, chapter DESC, agency_code
        """, [path]).fetchall()

    chapters = {}
    agencies = {}
    legacy_id_map = {}

    for code, department, agency_code, agency, year, fund_prefix, chapter, amount in rows:
        if not chapter and not agency:
            continue
        is_special_fund = department in SPECIAL_HEADINGS
        chapter_key = (code, is_special_fund)
        chapter_id, acronym, category = _chapter_meta(code, is_special_fund, department)
        clean_dept = _clean_label(department)

        if chapter:
            entry = chapters.setdefault(chapter_key, {
                "id": chapter_id,
                "acronym": acronym,
                "category": category,
                "department_code": code,
                "parent_id": None,
                "agency_code": None,
                "kind": "fund" if is_special_fund else "department",
                "names_by_year": {},
                "dept_names_by_year": {},
                "source_department_names": set(),
                "source_agency_names": set(),
                "totals": defaultdict(int),
                "fund_splits": defaultdict(lambda: {"new": 0, "automatic": 0}),
            })
            entry["names_by_year"][year] = clean_dept
            entry["dept_names_by_year"][year] = clean_dept
            entry["source_department_names"].add(department)
            legacy_id_map["d-" + _stable_key((code, department))] = chapter_id
        else:
            clean_agency = _clean_label(agency)
            ag_key = (code, is_special_fund, agency_code) if agency_code else (code, is_special_fund, None, clean_agency)
            recipient_id = "a-" + _stable_key([code, is_special_fund, agency_code] if agency_code else [code, is_special_fund, None, clean_agency])
            entry = agencies.setdefault(ag_key, {
                "id": recipient_id,
                "acronym": None,
                "category": category,
                "department_code": code,
                "parent_id": chapter_id,
                "agency_code": agency_code,
                "kind": "agency",
                "names_by_year": {},
                "dept_names_by_year": {},
                "source_department_names": set(),
                "source_agency_names": set(),
                "totals": defaultdict(int),
                "fund_splits": defaultdict(lambda: {"new": 0, "automatic": 0}),
            })
            entry["names_by_year"][year] = clean_agency
            entry["dept_names_by_year"][year] = clean_dept
            entry["source_department_names"].add(department)
            entry["source_agency_names"].add(agency)
            legacy_id_map["a-" + _stable_key((code, department, agency_code, agency))] = recipient_id

        centavos = int(amount)
        entry["totals"][year] += centavos
        if year in FUND_SPLIT_YEARS and fund_prefix in ("101", "104"):
            entry["fund_splits"][year]["new" if fund_prefix == "101" else "automatic"] += centavos

    children_by_parent = defaultdict(list)
    finalized_chapters = {}
    for chapter_key, entry in chapters.items():
        latest_year = max(entry["names_by_year"])
        latest_name = entry["names_by_year"][latest_year]
        prev = []
        for _, hist_name in sorted(entry["names_by_year"].items(), reverse=True):
            if hist_name != latest_name and hist_name not in prev:
                prev.append(hist_name)
        finalized_chapters[entry["id"]] = {
            "id": entry["id"],
            "name": latest_name,
            "acronym": entry["acronym"],
            "department": latest_name,
            "department_code": entry["department_code"],
            "parent_id": None,
            "agency_code": None,
            "kind": entry["kind"],
            "category": entry["category"],
            "previous_names": prev,
            "totals": dict(entry["totals"]),
            "fund_splits": {y: dict(v) for y, v in entry["fund_splits"].items()},
            "source_department_names": tuple(sorted(entry["source_department_names"])),
            "source_agency_names": (),
        }

    finalized_agencies = {}
    for entry in agencies.values():
        parent = finalized_chapters[entry["parent_id"]]
        latest_year = max(entry["names_by_year"])
        latest_name = entry["names_by_year"][latest_year]
        prev = []
        for _, hist_name in sorted(entry["names_by_year"].items(), reverse=True):
            if hist_name != latest_name and hist_name not in prev:
                prev.append(hist_name)
        item = {
            "id": entry["id"],
            "name": latest_name,
            "acronym": None,
            "department": parent["name"],
            "department_code": entry["department_code"],
            "parent_id": entry["parent_id"],
            "agency_code": entry["agency_code"],
            "kind": "agency",
            "category": entry["category"],
            "previous_names": prev,
            "totals": dict(entry["totals"]),
            "fund_splits": {y: dict(v) for y, v in entry["fund_splits"].items()},
            "source_department_names": tuple(sorted(parent["source_department_names"])),
            "source_agency_names": tuple(sorted(entry["source_agency_names"])),
        }
        children_by_parent[entry["parent_id"]].append(item)
        finalized_agencies[item["id"]] = item

    # Omit redundant sole '000' child rows that identically mirror the chapter (e.g. COA, COMELEC, OMB, OVP).
    for parent_id, kids in list(children_by_parent.items()):
        if len(kids) == 1:
            kid = kids[0]
            parent = finalized_chapters[parent_id]
            if (kid["agency_code"] == "000" and kid["totals"] == parent["totals"]
                    and _strip_acronym(kid["name"]).casefold() == _strip_acronym(parent["name"]).casefold()):
                finalized_agencies.pop(kid["id"], None)
                legacy_id_map[kid["id"]] = parent_id
                for leg_id, target in list(legacy_id_map.items()):
                    if target == kid["id"]:
                        legacy_id_map[leg_id] = parent_id
                children_by_parent[parent_id] = []

    result = {}
    for parent_id, chapter in sorted(finalized_chapters.items(), key=lambda pair: (pair[1]["name"], pair[1]["department_code"])):
        kids = sorted(children_by_parent[parent_id], key=lambda item: item["name"])
        chapter["child_count"] = len(kids)
        result[parent_id] = chapter
        for kid in kids:
            kid["child_count"] = 0
            result[kid["id"]] = kid
    return result, legacy_id_map


def agency_catalog(root):
    signature = _source_signature(root / GAA_PATH)
    return _agency_catalog_bundle(*signature)[0] if signature else None


def resolve_recipient_id(root, recipient_id):
    signature = _source_signature(root / GAA_PATH)
    if signature is None:
        return None
    catalog, legacy_map = _agency_catalog_bundle(*signature)
    if recipient_id in catalog:
        return recipient_id
    return legacy_map.get(recipient_id)


def attached_agencies_for(root, recipient):
    if recipient["parent_id"] is not None:
        return []
    catalog = agency_catalog(root)
    if catalog is None:
        return []
    children = []
    for row in catalog.values():
        if row["parent_id"] == recipient["id"]:
            years = sorted(row["totals"])
            latest_year = years[-1]
            children.append({
                "id": row["id"],
                "name": row["name"],
                "agency_code": row["agency_code"],
                "years": years,
                "latest_year": latest_year,
                "latest_appropriation_centavos": row["totals"][latest_year],
            })
    children.sort(key=lambda item: (-item["latest_year"], -item["latest_appropriation_centavos"], item["name"]))
    return children


def _actuals_snapshot(root):
    signature = (_source_signature(root / SPENDING_PATH) or _source_signature(REPO_SPENDING)
                 or _source_signature(PACKAGED_SPENDING))
    return _load_actuals(*signature) if signature else {"sources": {}, "recipients": {}}


def agency_directory(root):
    catalog = agency_catalog(root)
    if catalog is None:
        return None
    actuals_recipients = _actuals_snapshot(root)["recipients"]
    skip_fields = {"totals", "fund_splits", "source_department_names", "source_agency_names"}
    directory = []
    for row in catalog.values():
        years = sorted(row["totals"])
        latest_year = years[-1] if years else None
        directory.append({
            **{key: value for key, value in row.items() if key not in skip_fields},
            "years": years,
            "latest_year": latest_year,
            "latest_appropriation_centavos": row["totals"][latest_year] if latest_year is not None else 0,
            "has_actuals": bool(actuals_recipients.get(row["id"])),
        })
    return directory


@lru_cache(maxsize=3)
def _load_actuals(path, _mtime, _size):
    return json.loads(Path(path).read_text(encoding="utf-8"))


@lru_cache(maxsize=64)
def _top_programs_by_year(path, _mtime, _size, scope_key):
    dept_code, dept_names, agency_code, agency_names = scope_key
    dept_placeholders = ", ".join("?" for _ in dept_names)
    where = f"""WHERE is_line_item = 1
      AND department_code = ? AND department_name IN ({dept_placeholders})"""
    params = [path, dept_code, *dept_names]
    if agency_code is not None:
        where += " AND agency_code IS NOT DISTINCT FROM ?"
        params.append(agency_code)
    elif agency_names:
        ag_placeholders = ", ".join("?" for _ in agency_names)
        where += f" AND agency_code IS NULL AND agency_name IN ({ag_placeholders})"
        params.extend(agency_names)
    with duckdb.connect() as db:
        rows = db.execute(f"""
            WITH grouped AS (
                SELECT fiscal_year, agency_code, agency_name, prexc_fpap_id, description,
                       {GAA_AMOUNT} AS amount
                FROM read_parquet(?)
                {where}
                GROUP BY ALL
                HAVING sum(amount_thousand_php) IS NOT NULL
            ),
            ranked AS (
                SELECT *,
                       row_number() OVER (
                           PARTITION BY fiscal_year
                           ORDER BY amount DESC NULLS LAST, agency_code, prexc_fpap_id, description
                       ) AS rn,
                       count(*) OVER (PARTITION BY fiscal_year) AS program_count
                FROM grouped
            )
            SELECT fiscal_year, agency_code, agency_name, prexc_fpap_id, description, amount, program_count
            FROM ranked
            WHERE rn <= 5
            ORDER BY fiscal_year, rn
        """, params).fetchall()
    by_year = defaultdict(lambda: {"program_count": 0, "top_programs": []})
    for fy, ag_code, office, prog_code, desc, amount, prog_count in rows:
        entry = by_year[int(fy)]
        entry["program_count"] = int(prog_count)
        entry["top_programs"].append({
            "key": _stable_key(["", ag_code, office, prog_code, desc]),
            "agency_code": ag_code,
            "office": office,
            "program_code": prog_code,
            "title": desc or "Unnamed appropriation",
            "centavos": int(amount),
        })
    return dict(by_year)


def agency_history(root, recipient):
    snapshot = _actuals_snapshot(root)
    actuals = snapshot["recipients"].get(recipient["id"], {})
    gaa_sig = _source_signature(root / GAA_PATH)
    programs_by_year = _top_programs_by_year(*gaa_sig, _recipient_scope_key(recipient)) if gaa_sig else {}
    years = []
    for year, amount in sorted(recipient["totals"].items()):
        actual = actuals.get(str(year))
        expenditure = None
        if actual is not None:
            *categories, total = actual["thousand_pesos"]
            expenditure = {
                "total_centavos": total * 100_000,
                "categories": _amount_rows(zip(SPENDING_CLASSES, (value * 100_000 for value in categories))),
                "source_url": f"{snapshot['sources'][str(year)]}#page={actual['page']}",
            }
        splits = recipient.get("fund_splits", {}).get(year)
        prog_info = programs_by_year.get(year, {"program_count": 0, "top_programs": []})
        years.append({
            "fiscal_year": year,
            "appropriation_centavos": amount,
            "new_appropriation_centavos": splits["new"] if splits is not None else None,
            "automatic_appropriation_centavos": splits["automatic"] if splits is not None else None,
            "appropriation_url": f"{DBM_GAA}/{GAA_SOURCES[year]}",
            "separate_funds": year in FUND_SPLIT_YEARS,
            "actual_expenditure": expenditure,
            "top_programs": prog_info["top_programs"],
            "program_count": prog_info["program_count"],
        })
    return years


def _agency_scope(path, year, prefix, scope_key):
    dept_code, dept_names, agency_code, agency_names = scope_key
    dept_placeholders = ", ".join("?" for _ in dept_names)
    scope = f"""FROM read_parquet(?)
    WHERE fiscal_year = ? AND is_line_item = 1
      AND (? = '' OR starts_with(fund_code, ?))
      AND department_code = ? AND department_name IN ({dept_placeholders})"""
    params = [path, year, prefix, prefix, dept_code, *dept_names]
    if agency_code is not None:
        scope += " AND agency_code IS NOT DISTINCT FROM ?"
        params.append(agency_code)
    elif agency_names:
        ag_placeholders = ", ".join("?" for _ in agency_names)
        scope += f" AND agency_code IS NULL AND agency_name IN ({ag_placeholders})"
        params.extend(agency_names)
    return scope, params


@lru_cache(maxsize=12)
def _agency_programs(path, _mtime, _size, year, prefix, scope_key):
    scope, params = _agency_scope(path, year, prefix, scope_key)
    with duckdb.connect() as db:
        rows = db.execute(f"""
            SELECT agency_code, agency_name, prexc_fpap_id, description, {GAA_AMOUNT} AS amount
            {scope}
            GROUP BY ALL ORDER BY amount DESC NULLS LAST, agency_code, prexc_fpap_id, description
        """, params).fetchall()
        classes = db.execute(f"""
            SELECT {EXPENSE_CLASS} AS label, {GAA_AMOUNT} AS amount
            {scope}
            GROUP BY ALL ORDER BY amount DESC, label
        """, params).fetchall()
    programs = {}
    for agency, office, program, description, amount in rows:
        if amount is None:
            continue
        key = _stable_key([prefix, agency, office, program, description])
        programs[key] = {
            "key": key, "agency_code": agency, "office": office, "program_code": program,
            "title": description or "Unnamed appropriation", "description": description, "centavos": int(amount),
        }
    return programs, _amount_rows(classes)


def agency_destinations(root, recipient, year, scope, query, page, program_key):
    signature = _source_signature(root / GAA_PATH)
    if signature is None:
        return None
    scope_key = _recipient_scope_key(recipient)
    prefix = {"new": "101", "automatic": "104", "all": ""}[scope]
    programs, classes = _agency_programs(*signature, year, prefix, scope_key)
    needle = query.strip().casefold()
    matches = [program for program in programs.values() if not needle or
               needle in f"{program['title']} {program['program_code']} {program['office']}".casefold()]
    page_size = 10
    page = min(page, max(1, (len(matches) + page_size - 1) // page_size))
    offset = (page - 1) * page_size
    result = {
        "fiscal_year": year, "source_url": f"{DBM_GAA}/{GAA_SOURCES[year]}",
        "department_code": recipient["department_code"], "scope": scope,
        "total_centavos": sum(row["centavos"] for row in classes),
        "expense_classes": classes, "programs": matches[offset:offset + page_size],
        "program_total": len(matches), "page": page, "page_size": page_size,
    }
    if program_key:
        program = programs.get(program_key)
        if program is None:
            return {**result, "detail": None}
        result["detail"] = _program_detail(signature[0], year, prefix, scope_key, program)
    return result


def _program_detail(path, year, prefix, scope_key, program):
    scope, params = _agency_scope(path, year, prefix, scope_key)
    scope += """
        AND agency_code IS NOT DISTINCT FROM ? AND agency_name IS NOT DISTINCT FROM ?
        AND prexc_fpap_id IS NOT DISTINCT FROM ? AND description IS NOT DISTINCT FROM ?"""
    params.extend(program[field] for field in ("agency_code", "office", "program_code", "description"))
    with duckdb.connect() as db:
        results = {}
        for key, label in (
            ("objects", "coalesce(object_name, 'Unclassified object')"),
            ("regions", "coalesce(region, 'Central/Nationwide')"),
        ):
            rows = db.execute(f"""
                SELECT {label} AS label, {GAA_AMOUNT} AS amount {scope}
                GROUP BY ALL ORDER BY amount DESC, label
            """, params).fetchall()
            results[key] = _amount_rows(rows)
    return {**program, **results}
