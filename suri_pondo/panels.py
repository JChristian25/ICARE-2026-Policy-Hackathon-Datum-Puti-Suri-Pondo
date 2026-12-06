"""Read both complete BLGF panels and compute documented, exact-key review rules."""
import json
from difflib import SequenceMatcher
from decimal import Decimal, InvalidOperation
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parents[1] / "data/LGF"
FILES = {"LDRRMF": BASE / "LDRRMF/lgu_ldrrmf_2018_2025.parquet",
         "ARI": BASE / "ARI/lgu_ari_2009_2025.parquet"}
KEY = ["REGION", "PROVINCE", "LGU NAME", "LGU TYPE"]
GROUPS = ["70% LDRRMF", "30% QUICK RESPONSE FUND", "TOTAL"]
AMOUNTS = [f"{group} | {measure}" for group in GROUPS
           for measure in ("Budget Appropriation", "Expenditures")]
INCOME = "ANNUAL REGULAR INCOME (ARI) | TOTAL OTHER SHARES FROM NATIONAL TAX COLLECTION"
MEETS, CLEAR, UNABLE = "Meets review rule", "Does not meet review rule", "Unable to assess"


def number(value):
    try:
        d = Decimal(str(value))
        return d if d.is_finite() else None
    except InvalidOperation:
        return None


def fiscal_issue(row):
    values = [row[c] for c in AMOUNTS]
    if any(x is None for x in values):
        return "Missing or non-finite fiscal amount"
    a, b, c, e, t, u = values
    if row["source_units"] != "PHP":
        return "Unverified currency units"
    if min(values) < 0 or a <= 0 or t <= 0:
        return "Negative amount or nonpositive program/total appropriation"
    if max(abs(a+c-t), abs(b+e-u)) > Decimal("0.02"):
        return "Components and reported total differ by more than ₱0.02"
    return ""


def ratio(num, den):
    return float(100*num/den) if den and den > 0 else None


class Panels:
    def __init__(self, paths=FILES):
        self.raw = {name: pd.read_parquet(path) for name, path in paths.items()}
        self.index = {}
        self.coverage = []
        for name, frame in self.raw.items():
            self.index[name] = {}
            for year, rows in frame.groupby("fiscal_year", sort=True):
                year = int(year)
                by_key = {}
                missing = 0
                for row in rows.to_dict("records"):
                    if name == "LDRRMF" and pd.isna(row["LGU TYPE"]):
                        row["LGU TYPE"] = row["LGU CODE"]
                    key = tuple(row[c] for c in KEY)
                    if any(pd.isna(v) or not str(v).strip() for v in key):
                        missing += 1
                        continue
                    if name == "LDRRMF":
                        row.update({c: number(row[c]) for c in AMOUNTS})
                        row["issue"] = fiscal_issue(row)
                    else:
                        row[INCOME] = number(row[INCOME])
                    by_key.setdefault(key, []).append(row)
                self.index[name][year] = by_key
                self.coverage.append({"Dataset": name, "FY": year, "Source rows": len(rows),
                                      "Distinct complete keys": len(by_key), "Incomplete identity rows": missing,
                                      "Ambiguous keys": sum(len(v)>1 for v in by_key.values())})
        self.periods = [y for y in self.index["LDRRMF"] if y-1 in self.index["LDRRMF"]]
        self.agendas = {year: self._agenda(year) for year in self.periods}
        self.splits = {year: self._spelling_splits(year) for year in self.periods}

    def _spelling_splits(self, year):
        """Identify read-only cross-year LGU name variants among Unable to assess rows."""
        frame = self.agendas[year]
        unable = frame[frame.Result == UNABLE]
        e_tag = f"FY{year - 1} · No exact filing"
        l_tag = f"FY{year} · No exact filing"
        only_earlier = unable[unable.Reason.str.contains(l_tag, na=False) & ~unable.Reason.str.contains(f"FY{year - 1}", na=False)]
        only_latest = unable[unable.Reason.str.contains(e_tag, na=False) & ~unable.Reason.str.contains(f"FY{year}", na=False)]
        pairs = []
        for _, r1 in only_earlier.iterrows():
            for _, r2 in only_latest.iterrows():
                if (r1.REGION == r2.REGION and r1.PROVINCE == r2.PROVINCE
                        and r1["LGU TYPE"] == r2["LGU TYPE"]):
                    sim = SequenceMatcher(None, r1["LGU NAME"].lower(), r2["LGU NAME"].lower()).ratio()
                    if sim >= 0.75:
                        e_pct = None if pd.isna(r1["Earlier %"]) else float(r1["Earlier %"])
                        l_pct = None if pd.isna(r2["Latest %"]) else float(r2["Latest %"])
                        gap = None if pd.isna(r2["Program gap (PHP)"]) else float(r2["Program gap (PHP)"])
                        pairs.append({
                            "region": r1.REGION,
                            "province": r1.PROVINCE,
                            "lgu_type": r1["LGU TYPE"],
                            "earlier_name": r1["LGU NAME"],
                            "latest_name": r2["LGU NAME"],
                            "earlier_case_id": r1["case_id"],
                            "latest_case_id": r2["case_id"],
                            "earlier_pct": e_pct,
                            "latest_pct": l_pct,
                            "latest_gap": gap,
                            "both_below_50": bool(e_pct is not None and l_pct is not None and e_pct < 50 and l_pct < 50),
                            "similarity": round(sim, 3),
                        })
        pairs.sort(key=lambda item: (not item["both_below_50"], -(item["latest_gap"] or 0), item["latest_name"]))
        return pairs

    def lookup(self, name, year, key):
        return self.index[name].get(year, {}).get(key, [])

    def filing(self, year, key):
        rows = self.lookup("LDRRMF", year, key)
        if len(rows) != 1:
            return None, "Duplicate identity" if rows else "No exact filing"
        return rows[0], rows[0]["issue"]

    def income(self, year, key):
        rows = self.lookup("ARI", year, key)
        if len(rows) != 1:
            return None, "Ambiguous ARI identity" if rows else "No exact ARI match"
        amount = rows[0][INCOME]
        if amount is None or amount <= 0:
            return None, "Missing or nonpositive ARI"
        if year == 2022 and rows[0]["source_units"] == "unknown":
            return amount, "Available · ARI dictionary units"
        if rows[0]["source_units"] not in ("PHP_million", "PHP"):
            return None, "Unverified ARI source units"
        return amount, "Available"

    def _agenda(self, year):
        records = []
        years = self.index["LDRRMF"]
        for key in sorted(years[year].keys() | years[year-1].keys()):
            rates, reasons, gap = [], [], None
            for y in (year-1, year):
                row, issue = self.filing(y, key)
                if issue:
                    reasons.append(f"FY{y} · {issue}")
                    rates.append(None)
                else:
                    app, spent = (row[c] for c in AMOUNTS[:2])
                    rates.append(100 * spent / app)
                    if y == year:
                        gap = app-spent
            status = UNABLE if reasons else (MEETS if max(rates)<50 else CLEAR)
            inc, availability = self.income(year, key)
            reason = " / ".join(reasons) or ("Below 50% in both years" if status == MEETS
                                              else "At least one year at or above 50%")
            records.append(dict(zip(KEY, key)) | {
                "Period": f"{year-1}–{year}", "Result": status, "Reason": reason,
                "Earlier %": float(rates[0]) if rates[0] is not None else None,
                "Latest %": float(rates[1]) if rates[1] is not None else None,
                "Program gap (PHP)": float(gap) if gap is not None else None,
                "Gap / ARI (%)": ratio(gap, inc) if gap is not None else None,
                "ARI availability": availability, "case_id": json.dumps([year,*key], ensure_ascii=False)})
        return pd.DataFrame(records)

    def history(self, key):
        records = []
        for year in sorted(set(self.index["ARI"]) | set(self.index["LDRRMF"])):
            row, issue = self.filing(year, key)
            inc, status = self.income(year, key)
            records.append({"FY":year, "Program utilization (%)":ratio(row[AMOUNTS[1]], row[AMOUNTS[0]])
                            if not issue else None, "LDRRMF":(issue or "Available") if year in self.index["LDRRMF"] else "Outside panel coverage",
                            "Regular income (PHP)":float(inc) if inc else None, "ARI":status})
        return pd.DataFrame(records)
