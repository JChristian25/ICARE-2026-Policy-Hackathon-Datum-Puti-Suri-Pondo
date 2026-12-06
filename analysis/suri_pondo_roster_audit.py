"""Audit FY2024 ARI/SRE context for the established FY2023–FY2024 Suri-Pondo cohort.

Run python analysis/suri_pondo_roster_audit.py with pandas and pyarrow installed.
Prints coverage against all eligible and flagged LGUs. Source Parquet files are read-only.
"""
import json
from pathlib import Path

import pandas as pd

from suri_pondo_queries import MONEY, rate, valid

DATA = Path(__file__).resolve().parents[1] / "data" / "LGF"
KEY = ["REGION", "PROVINCE", "LGU NAME", "LGU TYPE"]


def disaster_cohort():
    rows = pd.read_parquet(DATA / "LDRRMF/lgu_ldrrmf_2018_2025.parquet",
                           filters=[("fiscal_year", "in", [2023, 2024])])
    rows["LGU TYPE"] = rows["LGU TYPE"].fillna(rows["LGU CODE"])
    source_cols = [f"{group} | {metric}"
                   for group in ("70% LDRRMF", "30% QUICK RESPONSE FUND", "TOTAL")
                   for metric in ("Budget Appropriation", "Expenditures")]
    rows = rows.dropna(subset=KEY).rename(columns=dict(zip(source_cols, MONEY)))
    rows = rows[~rows.duplicated(["fiscal_year", *KEY], keep=False)]
    rows = rows.loc[rows[list(MONEY)].notna().all(axis=1)].copy()
    # Feed decimal strings to the project's rules, matching the published decimal tolerance.
    rows[list(MONEY)] = rows[list(MONEY)].astype(str)
    rows = rows[rows.apply(valid, axis=1)].copy()
    rows["below"] = rows.apply(rate, axis=1) < 50
    rows["gap_php"] = pd.to_numeric(rows.program_app) - pd.to_numeric(rows.program_exp)
    eligible = rows[rows.fiscal_year == 2023][KEY + ["below"]].merge(
        rows[rows.fiscal_year == 2024][KEY + ["below", "gap_php"]], on=KEY,
        validate="one_to_one", suffixes=("_2023", "_2024"))
    eligible["flagged"] = eligible.below_2023 & eligible.below_2024
    assert (len(eligible), int(eligible.flagged.sum())) == (1686, 213)
    return eligible


def unambiguous(frame):
    clean = frame.dropna(subset=KEY)
    return clean.loc[~clean.duplicated(KEY, keep=False)].copy()


def assess():
    base = disaster_cohort()
    ari = pd.read_parquet(DATA / "ARI/lgu_ari_2009_2025.parquet",
                          filters=[("fiscal_year", "==", 2024)])
    sre = pd.read_parquet(DATA / "SRE/lgu_finance_1992_2025.parquet",
                          filters=[("fiscal_year", "==", 2024)])
    arival = next(c for c in ari if c.startswith("ANNUAL REGULAR INCOME (ARI) |"))
    ntaval = next(c for c in ari if c.startswith("NATIONAL TAX ALLOTMENT") and c.endswith("| TOTAL LSR"))
    ntadep = next(c for c in ari if c.startswith("NTA DEPENDENCY |"))
    sre_nta = next(c for c in sre if "| National Tax Allotment |" in c)
    sre_total = "TOTAL CURRENT OPERATING EXPENDITURES | TOTAL EXTERNAL SOURCES | TOTAL SOCIAL SERVICES | Total"
    ari = unambiguous(ari).rename(columns={arival: "ari_amount", ntaval: "nta_amount",
                                          ntadep: "nta_dep", "source_units": "ari_units"})
    sre = unambiguous(sre).rename(columns={sre_nta: "sre_nta", sre_total: "sre_exp",
                                          "source_units": "sre_units"})
    fields = ["ari_amount", "nta_amount", "nta_dep"]
    merged = base.merge(ari[KEY + fields + ["ari_units"]], how="left", on=KEY, validate="one_to_one",
                        indicator="ari_key").merge(sre[KEY + ["sre_nta", "sre_exp", "sre_units"]],
                        how="left", on=KEY, validate="one_to_one", indicator="sre_key")
    for c in fields + ["sre_nta", "sre_exp"]:
        merged[c] = pd.to_numeric(merged[c], errors="coerce")
    calculated = merged.nta_amount / merged.ari_amount.where(merged.ari_amount > 0)
    merged["dependency_consistent"] = (merged.nta_dep.between(0, 1) &
                                       (calculated - merged.nta_dep).abs().le(0.0001))
    merged["gap_pct_ari"] = 100 * merged.gap_php / merged.ari_amount.where(merged.ari_amount > 0)
    result = {"raw_columns": [arival, ntaval, ntadep, sre_nta, sre_total], "groups": {}}
    for label, group in [("all_assessable", merged), ("flagged", merged[merged.flagged]),
                         ("other_assessable", merged[~merged.flagged])]:
        ok = group.dependency_consistent
        both = group.dropna(subset=["nta_amount", "sre_nta"])
        result["groups"][label] = {
            "denominator": len(group),
            "unique_ari_identity_matches": int((group.ari_key == "both").sum()),
            "ari_usable_dependency": int(ok.sum()),
            "ari_declared_units_on_matches": group.ari_units.dropna().unique().tolist(),
            "nta_dependency_median_pct": float(100 * group.loc[ok, "nta_dep"].median()),
            "unique_sre_identity_matches": int((group.sre_key == "both").sum()),
            "sre_populated_operating_spend": int(group.sre_exp.notna().sum()),
            "sre_declared_units_on_matches": group.sre_units.dropna().unique().tolist(),
            "ari_and_sre_nta_amounts_available": len(both),
            "same_raw_nta_amount_to_two_centavos":
                int((both.nta_amount - both.sre_nta).abs().le(0.02).sum())}
    flagged = merged[merged.flagged & merged.gap_pct_ari.notna()].copy()
    peso_order = flagged.sort_values(["gap_php", *KEY], ascending=[False, True, True, True, True]).head(10)
    scaled_order = flagged.sort_values(["gap_pct_ari", *KEY], ascending=[False, True, True, True, True]).head(10)
    result["fiscal_materiality_if_used"] = {
        "flagged_with_positive_ari": len(flagged),
        "median_gap_pct_of_ari": float(flagged.gap_pct_ari.median()),
        "top_10_overlap_absolute_vs_scaled": len(peso_order.merge(scaled_order[KEY], on=KEY)),
        "top_10_absolute_lgu_types": peso_order["LGU TYPE"].value_counts().to_dict(),
        "top_10_scaled_lgu_types": scaled_order["LGU TYPE"].value_counts().to_dict()}
    example = merged[(merged.REGION == "CAR") & (merged.PROVINCE == "Abra") &
                     (merged["LGU NAME"] == "Boliney") & (merged["LGU TYPE"] == "Municipality")]
    result["boliney_fy2024"] = example[["gap_php", "ari_amount", "nta_amount", "nta_dep", "gap_pct_ari",
                                        "sre_nta", "sre_exp"]].to_dict("records")
    return result


if __name__ == "__main__":
    print(json.dumps(assess(), indent=2))
