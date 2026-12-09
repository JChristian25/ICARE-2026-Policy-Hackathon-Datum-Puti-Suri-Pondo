"""Read both complete BLGF panels and compute documented, exact-key review rules."""
import json
import os
import re
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from decimal import Decimal, InvalidOperation
from pathlib import Path

import pandas as pd

DATA_ROOT = Path(os.environ.get("TATAG_PONDO_DATA_DIR", Path(__file__).resolve().parents[1] / "data"))
BASE = DATA_ROOT / "LGF"
FILES = {"LDRRMF": BASE / "LDRRMF/lgu_ldrrmf_2018_2025.parquet",
         "ARI": BASE / "ARI/lgu_ari_2009_2025.parquet"}
KEY = ["REGION", "PROVINCE", "LGU NAME", "LGU TYPE"]
GROUPS = ["70% LDRRMF", "30% QUICK RESPONSE FUND", "TOTAL"]
AMOUNTS = [f"{group} | {measure}" for group in GROUPS
           for measure in ("Budget Appropriation", "Expenditures")]
INCOME = "ANNUAL REGULAR INCOME (ARI) | TOTAL OTHER SHARES FROM NATIONAL TAX COLLECTION"
OTHER_SHARES = "OTHER SHARES FROM NATIONAL TAX COLLECTION | TOTAL OTHER SHARES FROM NATIONAL TAX COLLECTION"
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


def program_below(row, threshold):
    return row[AMOUNTS[1]] * 100 < row[AMOUNTS[0]] * threshold


def norm_name(value):
    s = str(value).lower().strip()
    s = s.replace("city of ", "").replace("municipality of ", "")
    s = s.replace("sto.", "santo").replace("sta.", "santa")
    s = re.sub(r"[^a-z0-9 ]", "", s)
    return re.sub(r"\s+", " ", s).strip()


class Panels:
    def __init__(self, paths=FILES):
        self.raw = {name: pd.read_parquet(path) for name, path in paths.items()}
        self.index = {}
        self.ari_norm = {}
        self.coverage = []
        for name, frame in self.raw.items():
            self.index[name] = {}
            for year, rows in frame.groupby("fiscal_year", sort=True):
                year = int(year)
                by_key = {}
                by_norm = {}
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
                        nk = (
                            norm_name(row["PROVINCE"]),
                            norm_name(row["LGU NAME"]),
                            str(row["LGU TYPE"]).strip().lower(),
                        )
                        by_norm.setdefault(nk, []).append(row)
                    by_key.setdefault(key, []).append(row)
                self.index[name][year] = by_key
                if name == "ARI":
                    self.ari_norm[year] = by_norm
                self.coverage.append({"Dataset": name, "FY": year, "Source rows": len(rows),
                                      "Distinct complete keys": len(by_key), "Incomplete identity rows": missing,
                                      "Ambiguous keys": sum(len(v)>1 for v in by_key.values())})
        self.periods = [y for y in self.index["LDRRMF"] if y-1 in self.index["LDRRMF"]]
        self.agendas = {year: self._agenda(year) for year in self.periods}
        self.splits = {year: self._spelling_splits(year) for year in self.periods}

    def _split_pair(self, r1, r2, kind, similarity):
        e_pct = None if pd.isna(r1["Earlier %"]) else float(r1["Earlier %"])
        l_pct = None if pd.isna(r2["Latest %"]) else float(r2["Latest %"])
        gap = None if pd.isna(r2["Program gap (PHP)"]) else float(r2["Program gap (PHP)"])
        return {
            "kind": kind,
            "region": r2["REGION"] if r1["REGION"] == r2["REGION"] else f"{r1['REGION']} → {r2['REGION']}",
            "earlier_region": r1["REGION"],
            "latest_region": r2["REGION"],
            "province": r2["PROVINCE"],
            "lgu_type": r2["LGU TYPE"],
            "earlier_name": r1["LGU NAME"],
            "latest_name": r2["LGU NAME"],
            "earlier_case_id": r1["case_id"],
            "latest_case_id": r2["case_id"],
            "earlier_pct": e_pct,
            "latest_pct": l_pct,
            "latest_gap": gap,
            "both_below_50": bool(e_pct is not None and l_pct is not None and e_pct < 50 and l_pct < 50),
            "similarity": round(similarity, 3),
        }

    def _spelling_splits(self, year):
        """Identify read-only cross-year LGU name variants and region transfers among Unable to assess rows."""
        frame = self.agendas[year]
        unable = frame[frame.Result == UNABLE]
        e_tag = f"FY{year - 1} · No exact filing"
        l_tag = f"FY{year} · No exact filing"
        only_earlier_df = unable[unable.Reason.str.contains(l_tag, na=False) & ~unable.Reason.str.contains(f"FY{year - 1}", na=False)]
        only_latest_df = unable[unable.Reason.str.contains(e_tag, na=False) & ~unable.Reason.str.contains(f"FY{year}", na=False)]
        only_earlier = only_earlier_df.to_dict("records")
        only_latest = only_latest_df.to_dict("records")

        transfer_buckets = defaultdict(list)
        for r2 in only_latest:
            tk = (norm_name(r2["PROVINCE"]), r2["LGU TYPE"], norm_name(r2["LGU NAME"]))
            transfer_buckets[tk].append(r2)

        pairs = []
        used_earlier, used_latest = set(), set()
        for r1 in only_earlier:
            if r1["case_id"] in used_earlier:
                continue
            tk = (norm_name(r1["PROVINCE"]), r1["LGU TYPE"], norm_name(r1["LGU NAME"]))
            for r2 in transfer_buckets.get(tk, ()):
                if r2["case_id"] in used_latest:
                    continue
                if r1["REGION"] != r2["REGION"]:
                    used_earlier.add(r1["case_id"])
                    used_latest.add(r2["case_id"])
                    pairs.append(self._split_pair(r1, r2, "region_transfer", 1.0))
                    break

        variant_buckets = defaultdict(list)
        for r2 in only_latest:
            if r2["case_id"] not in used_latest:
                variant_buckets[(r2["REGION"], r2["PROVINCE"], r2["LGU TYPE"])].append(r2)

        all_year_dicts = [keys for years in self.index.values() for keys in years.values()]
        candidates = []
        for r1 in only_earlier:
            if r1["case_id"] in used_earlier:
                continue
            earlier_key = tuple(r1[c] for c in KEY)
            vk = (r1["REGION"], r1["PROVINCE"], r1["LGU TYPE"])
            r1_lower = r1["LGU NAME"].lower()
            for r2 in variant_buckets.get(vk, ()):
                sim = SequenceMatcher(None, r1_lower, r2["LGU NAME"].lower()).ratio()
                if sim >= 0.75:
                    latest_key = tuple(r2[c] for c in KEY)
                    # Coexisting filings in either source contradict a spelling-only change.
                    if any(earlier_key in keys and latest_key in keys for keys in all_year_dicts):
                        continue
                    candidates.append(self._split_pair(r1, r2, "spelling_variant", sim))
        earlier_counts = Counter(pair["earlier_case_id"] for pair in candidates)
        latest_counts = Counter(pair["latest_case_id"] for pair in candidates)
        pairs.extend(pair for pair in candidates
                     if earlier_counts[pair["earlier_case_id"]] == latest_counts[pair["latest_case_id"]] == 1)
        pairs.sort(key=lambda item: (not item["both_below_50"], -(item["latest_gap"] or 0), item["latest_name"]))
        return pairs

    def lookup(self, name, year, key):
        return self.index[name].get(year, {}).get(key, [])

    def filing(self, year, key):
        rows = self.lookup("LDRRMF", year, key)
        if len(rows) != 1:
            return None, "Duplicate identity" if rows else "No exact filing"
        return rows[0], rows[0]["issue"]

    def income_rows(self, year, key):
        rows = self.lookup("ARI", year, key)
        if rows:
            return rows, False
        nk = (norm_name(key[1]), norm_name(key[2]), key[3].strip().lower())
        rows = self.ari_norm.get(year, {}).get(nk, [])
        return rows, bool(rows)

    def income(self, year, key):
        rows, via_norm = self.income_rows(year, key)
        return self._validated_income(year, rows, via_norm)

    def _validated_income(self, year, rows, via_norm):
        if len(rows) != 1:
            return None, "Ambiguous ARI identity" if rows else "No exact ARI match"
        amount = rows[0][INCOME]
        if amount is None or amount <= 0:
            return None, "Missing or nonpositive ARI"
        if year == 2022 and rows[0]["source_units"] == "unknown":
            return amount, ("Available · ARI dictionary units & lgu_key" if via_norm else "Available · ARI dictionary units")
        if rows[0]["source_units"] not in ("PHP_million", "PHP"):
            return None, "Unverified ARI source units"
        return amount, ("Available · matched via dictionary lgu_key" if via_norm else "Available")

    def fiscal_composition(self, year, key):
        rows, via_norm = self.income_rows(year, key)
        income, reason = self._validated_income(year, rows, via_norm)
        row = rows[0] if len(rows) == 1 else {}
        label = "IRA" if year <= 2022 else "NTA"
        transfer_header = ("INTERNAL REVENUE ALLOTMENT (IRA)" if label == "IRA"
                           else "NATIONAL TAX ALLOTMENT\n(NTA)")
        suffix = "TOTAL LOCALLY - SOURCED REVENUE (LSR)" if year <= 2023 else "TOTAL LSR"
        amounts = {}
        for field, column in (
            ("transfer_php", f"{transfer_header} | {suffix}"),
            ("local_revenue_php", f"LOCALLY SOURCED REVENUE (LSR) | {suffix}"),
            ("other_shares_php", OTHER_SHARES),
            ("interest_php", f"INTEREST INCOME | {suffix}"),
        ):
            amount = number(row.get(column))
            amounts[field] = amount if amount is not None and amount >= 0 else None
        if income is not None:
            status = "available"
        elif len(rows) > 1:
            status = "ambiguous"
        elif row:
            status = "invalid_denominator"
        else:
            status = "missing"
        raw_income = row.get(INCOME)
        return {
            "fiscal_year": year, "status": status,
            "reason": reason if status != "available" or year == 2022 else None,
            "match_method": ("lgu_key" if via_norm else "exact") if row else None,
            "ari_php": float(raw_income) if raw_income is not None else None,
            "transfer_label": label,
            **{field: float(amount) if amount is not None else None for field, amount in amounts.items()},
            "transfer_share_pct": ratio(amounts["transfer_php"], income) if amounts["transfer_php"] is not None else None,
            "local_revenue_share_pct": ratio(amounts["local_revenue_php"], income) if amounts["local_revenue_php"] is not None else None,
            "share_basis": "component_php / ari_php × 100",
            "preliminary": year == 2025,
            "source": {"dataset": "ARI", "file": row["source_file"], "sheet": row["source_sheet"],
                       "fiscal_year": year} if row else None,
        }

    def scenario_meets(self, year, key, threshold, years_required=2):
        latest, latest_issue = self.filing(year, key)
        if latest_issue:
            return None
        if years_required == 1:
            return program_below(latest, threshold)
        earlier, earlier_issue = self.filing(year - 1, key)
        if earlier_issue:
            return None
        return program_below(earlier, threshold) and program_below(latest, threshold)

    def fell_below_50(self, year, key):
        earlier, earlier_issue = self.filing(year - 1, key)
        latest, latest_issue = self.filing(year, key)
        return (not earlier_issue and not latest_issue
                and not program_below(earlier, 50) and program_below(latest, 50))

    def exclusion_reasons(self, year):
        earlier = self.index["LDRRMF"][year - 1]
        latest = self.index["LDRRMF"][year]
        only_earlier = earlier.keys() - latest.keys()
        only_latest = latest.keys() - earlier.keys()
        overlaps = []
        for fy, keys, index in ((year - 1, only_earlier, earlier), (year, only_latest, latest)):
            invalid = sum(any(row["issue"] for row in index[key]) for key in keys)
            duplicates = sum(len(index[key]) > 1 for key in keys)
            if invalid:
                overlaps.append(f"{invalid} FY{fy}-only key(s) also failed fiscal checks.")
            if duplicates:
                overlaps.append(f"{duplicates} FY{fy}-only key(s) also had duplicate filings.")
        failed = duplicates = 0
        for key in earlier.keys() & latest.keys():
            if len(earlier[key]) > 1 or len(latest[key]) > 1:
                duplicates += 1
            elif earlier[key][0]["issue"] or latest[key][0]["issue"]:
                failed += 1
        return {"only_earlier": len(only_earlier), "only_latest": len(only_latest),
                "failed_fiscal_checks": failed, "duplicate_keys": duplicates,
                "overlap_note": " ".join(overlaps) or None}

    def statutory_flags(self, year, key):
        flags = []
        filings = [self.filing(fy, key) for fy in (year - 1, year)]
        if any(not issue and (row[AMOUNTS[1]] > row[AMOUNTS[0]] or row[AMOUNTS[5]] > row[AMOUNTS[4]])
               for row, issue in filings):
            flags.append("Over-expenditure (>100%)")
        latest_row, latest_issue = filings[1]
        if not latest_issue and latest_row[AMOUNTS[2]] < latest_row[AMOUNTS[4]] * Decimal("0.30") - Decimal("0.02"):
            flags.append("QRF <30% (RA 10121 §21)")
        return flags

    def data_quality_signals(self, year, key):
        """Return non-screening accounting anomalies and indicative 5% ARI proxy checks."""
        row, issue = self.filing(year, key)
        if issue or not row:
            return {
                "exact_100_expenditure": False,
                "below_5pct_ari_proxy": None,
                "ldrrmf_ari_pct": None,
            }
        app_70, exp_70, _, _, app_total, _ = (row[c] for c in AMOUNTS)
        exact_100 = bool(app_70 > 0 and abs(app_70 - exp_70) <= Decimal("0.02"))
        inc, _ = self.income(year, key)
        if inc and inc > 0:
            ldrrmf_ari_pct = ratio(app_total, inc)
            below_5pct = bool(app_total < inc * Decimal("0.05"))
        else:
            ldrrmf_ari_pct = None
            below_5pct = None
        return {
            "exact_100_expenditure": exact_100,
            "below_5pct_ari_proxy": below_5pct,
            "ldrrmf_ari_pct": ldrrmf_ari_pct,
        }

    def data_quality_summary(self, year):
        """Aggregate exact-100% reporting and indicative 5% ARI allocation checks by region."""
        rows_by_key = self.index["LDRRMF"].get(year, {})
        region_counts = Counter()
        region_exact = Counter()
        valid_count = 0
        exact_100_count = 0
        below_5pct_ari_count = 0
        below_5pct_ari_assessable = 0
        for key, rows in rows_by_key.items():
            if len(rows) != 1 or rows[0]["issue"]:
                continue
            row = rows[0]
            valid_count += 1
            region = key[0]
            region_counts[region] += 1
            app_70, exp_70, _, _, app_total, _ = (row[c] for c in AMOUNTS)
            if app_70 > 0 and abs(app_70 - exp_70) <= Decimal("0.02"):
                exact_100_count += 1
                region_exact[region] += 1
            inc, _ = self.income(year, key)
            if inc and inc > 0:
                below_5pct_ari_assessable += 1
                if app_total < inc * Decimal("0.05"):
                    below_5pct_ari_count += 1
        by_region = [
            {
                "region": reg,
                "exact_100_count": region_exact[reg],
                "valid_count": total,
                "share_pct": round(100.0 * region_exact[reg] / total, 1) if total else 0.0,
            }
            for reg, total in region_counts.items()
            if region_exact[reg] > 0
        ]
        by_region.sort(key=lambda r: (-r["share_pct"], -r["exact_100_count"], r["region"]))
        return {
            "fiscal_year": year,
            "valid_count": valid_count,
            "exact_100_count": exact_100_count,
            "exact_100_share_pct": round(100.0 * exact_100_count / valid_count, 1) if valid_count else 0.0,
            "exact_100_by_region": by_region,
            "below_5pct_ari_count": below_5pct_ari_count,
            "below_5pct_ari_assessable": below_5pct_ari_assessable,
            "below_5pct_ari_note": (
                "RA 10121 §21 mandates at least 5% of estimated regular revenue; "
                "comparison against actual BLGF ARI is an indicative proxy requiring budget-ordinance verification."
            ),
        }

    def stf_reversion_note(self, year, key):
        base_year = year - 5
        if base_year not in self.index["LDRRMF"]:
            return ""
        row, issue = self.filing(base_year, key)
        if not row or issue:
            return ""
        reported_gap = row[AMOUNTS[4]] - row[AMOUNTS[5]]
        if reported_gap > 0:
            return (
                f"5-year STF check (RA 10121 §21): FY{base_year} appropriations exceeded reported expenditure "
                f"by ₱{reported_gap:,.2f}. Verify whether any FY{base_year} Special Trust Fund balance remained unutilized past FY{year} "
                f"and reverted to the General Fund for social services."
            )
        return ""

    def _agenda(self, year):
        records = []
        years = self.index["LDRRMF"]
        for key in sorted(years[year].keys() | years[year-1].keys()):
            rates, below, reasons, gap = [], [], [], None
            for y in (year-1, year):
                row, issue = self.filing(y, key)
                if issue:
                    reasons.append(f"FY{y} · {issue}")
                    rates.append(None)
                else:
                    app, spent = (row[c] for c in AMOUNTS[:2])
                    rates.append(100 * spent / app)
                    below.append(program_below(row, 50))
                    if y == year:
                        gap = app-spent
            status = UNABLE if reasons else (MEETS if all(below) else CLEAR)
            inc, availability = self.income(year, key)
            reason = " / ".join(reasons) or ("Below 50% in both years" if status == MEETS
                                              else "At least one year at or above 50%")
            records.append(dict(zip(KEY, key)) | {
                "Period": f"{year-1}–{year}", "Result": status, "Reason": reason,
                "Earlier %": float(rates[0]) if rates[0] is not None else None,
                "Latest %": float(rates[1]) if rates[1] is not None else None,
                "Program gap (PHP)": float(gap) if gap is not None else None,
                "Gap / ARI (%)": ratio(gap, inc) if gap is not None else None,
                "ARI availability": availability,
                "Statutory flags": "; ".join(self.statutory_flags(year, key)),
                "case_id": json.dumps([year,*key], ensure_ascii=False)})
        return pd.DataFrame(records)

    def history_series(self, key):
        history = []
        for year in range(2018, 2026):
            row, issue = self.filing(year, key)
            if not issue:
                status = "available"
            elif row is not None:
                status = "invalid"
            else:
                status = "duplicate" if self.lookup("LDRRMF", year, key) else "missing"
            history.append({
                "fiscal_year": year,
                "program_utilization_pct": ratio(row[AMOUNTS[1]], row[AMOUNTS[0]]) if not issue else None,
                "status": status, "reason": issue or None,
                "above_100_pct": not issue and row[AMOUNTS[1]] > row[AMOUNTS[0]],
                "preliminary": year == 2025,
            })
        return history

    def history(self, key):
        records = []
        for year in sorted(set(self.index["ARI"]) | set(self.index["LDRRMF"])):
            row, issue = self.filing(year, key)
            inc, status = self.income(year, key)
            records.append({"FY":year, "Program utilization (%)":ratio(row[AMOUNTS[1]], row[AMOUNTS[0]])
                            if not issue else None, "LDRRMF":(issue or "Available") if year in self.index["LDRRMF"] else "Outside panel coverage",
                            "Regular income (PHP)":float(inc) if inc else None, "ARI":status})
        return pd.DataFrame(records)
