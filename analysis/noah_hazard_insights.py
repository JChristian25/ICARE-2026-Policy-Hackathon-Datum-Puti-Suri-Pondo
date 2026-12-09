#!/usr/bin/env python3
"""Empirical cross-analysis of Project NOAH hazard exposure, BLGF LDRRMF gaps, and DPWH flood-control siting."""

from __future__ import annotations

from pathlib import Path
import sys

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from suri_pondo.flood_contracts import shared_flood_contracts
from suri_pondo.panels import CLEAR, MEETS, UNABLE, Panels
from suri_pondo.supplemental import explore_frame, shared_supplemental
from suri_pondo.web import _deduped_population

OUT_MD = ROOT / "analysis/noah_hazard_insights.md"
TIER_ORDER = [
    "Very High (>=25% High+Med)",
    "High (10–25%)",
    "Moderate (3–10%)",
    "Low (<3%)",
    "Uncovered",
]
SITING_ORDER = [
    "Inside High/Med Flood Zone",
    "Inside Low Flood Zone",
    "Within 250m of Flood Zone",
    "250m–500m from Flood Zone",
    "Outside 500m of Mapped Flood Zone",
    "NOAH Layer Unavailable",
]


def fmt_php(val: float | None) -> str:
    if val is None or pd.isna(val):
        return "N/A"
    if abs(val) >= 1e9:
        return f"₱{val / 1e9:,.2f}B"
    if abs(val) >= 1e6:
        return f"₱{val / 1e6:,.2f}M"
    return f"₱{val:,.0f}"


def fmt_pct(val: float | None, decimals: int = 2) -> str:
    if val is None or pd.isna(val):
        return "N/A"
    return f"{val:.{decimals}f}%"


def regional_comparison(lgus: pd.DataFrame, contracts: pd.DataFrame, high_flagged: pd.DataFrame) -> pd.DataFrame:
    aliases = {"Region IV-B": "MIMAROPA", "MIMAROPA Region": "MIMAROPA"}
    dpwh = contracts.groupby("region", as_index=False).agg(
        contracts=("contract_id", "count"), cost_php=("contract_cost", "sum")
    )
    city_mun = lgus.loc[lgus["LGU TYPE"].isin(["City", "Municipality"]) & lgus["flood_100yr_covered"].eq(True)].copy()
    city_mun["region"] = city_mun["REGION"].replace(aliases)
    city_mun = city_mun.loc[city_mun["region"].isin(dpwh["region"])].drop_duplicates("psgc")
    city_mun["flood_hm_km2"] = city_mun["flood_100yr_high_km2"] + city_mun["flood_100yr_med_km2"]
    noah = city_mun.groupby("region", as_index=False)["flood_hm_km2"].sum(min_count=1)
    flagged = high_flagged.assign(region=high_flagged["REGION"].replace(aliases)).groupby("region").size()
    compared = dpwh.merge(noah, on="region", how="left")
    compared["high_exp_flagged"] = compared["region"].map(flagged).fillna(0).astype(int)
    compared["dpwh_share_pct"] = 100 * compared["cost_php"] / compared["cost_php"].sum()
    compared["noah_share_pct"] = 100 * compared["flood_hm_km2"] / compared["flood_hm_km2"].sum()
    return compared.sort_values("cost_php", ascending=False)


def main() -> None:
    panels = Panels()
    supp = shared_supplemental()
    hazards = supp.bundled_hazards
    contract_haz = supp.contract_hazards
    if not hazards or not contract_haz:
        raise RuntimeError(
            "Bundled NOAH hazard Parquets not found. Run scripts/build_noah_hazards.py first."
        )

    df24 = explore_frame(panels, 2024, supp).copy()
    haz_df = pd.DataFrame.from_dict(hazards, orient="index")
    df24 = df24.merge(
        haz_df[
            [
                "psgc",
                "lgu_area_km2",
                "flood_100yr_covered",
                "flood_100yr_high_pct",
                "flood_100yr_med_pct",
                "flood_100yr_low_pct",
                "flood_100yr_high_med_pct",
                "flood_100yr_any_pct",
                "flood_100yr_high_km2",
                "flood_100yr_med_km2",
                "storm_surge_ssa4_covered",
                "storm_surge_ssa4_any_pct",
                "exposure_tier",
            ]
        ],
        on="psgc",
        how="left",
    )
    df24["tier"] = df24["exposure_tier"].fillna("Uncovered")
    assessable = df24[df24["Result"].ne(UNABLE)].copy()
    flagged = df24[df24["Result"].eq(MEETS)].copy()
    outside = df24[df24["Result"].eq(CLEAR)].copy()

    # 1. Exposure Tier Matrix
    tier_rows = []
    for tier in TIER_ORDER:
        sub_a = assessable[assessable["tier"].eq(tier)]
        sub_f = flagged[flagged["tier"].eq(tier)]
        net_pop, _, _ = _deduped_population(sub_f)
        a_cnt = int(len(sub_a))
        f_cnt = int(len(sub_f))
        gap_sum = float(sub_f["Program gap (PHP)"].fillna(0).sum())
        tier_rows.append(
            {
                "tier": tier,
                "assessable": a_cnt,
                "flagged": f_cnt,
                "flagged_rate_pct": (100.0 * f_cnt / a_cnt) if a_cnt else None,
                "share_of_flagged_pct": (100.0 * f_cnt / len(flagged)) if len(flagged) else 0.0,
                "gap_php": gap_sum,
                "dedup_pop": net_pop,
            }
        )

    flagged_cov = flagged[flagged["flood_100yr_covered"].eq(True)]
    outside_cov = outside[outside["flood_100yr_covered"].eq(True)]
    high_tiers = {"Very High (>=25% High+Med)", "High (10–25%)"}
    high_flagged = flagged[flagged["tier"].isin(high_tiers)]
    high_net_pop, _, _ = _deduped_population(high_flagged)

    # 2. High-Exposure x High-Gap Watchlists
    sev_flagged = flagged[
        (flagged["flood_100yr_high_med_pct"].fillna(-1) >= 15.0)
        | (flagged["flood_100yr_high_pct"].fillna(-1) >= 10.0)
    ].copy()
    top_sev_peso = sev_flagged.sort_values("Program gap (PHP)", ascending=False).head(15)
    top_sev_ari = sev_flagged.dropna(subset=["Gap / ARI (%)"]).sort_values("Gap / ARI (%)", ascending=False).head(10)

    # 3. Coastal Storm Surge Watchlist
    surge_flagged = flagged[flagged["storm_surge_ssa4_any_pct"].fillna(0) >= 5.0].sort_values(
        ["storm_surge_ssa4_any_pct", "Program gap (PHP)"], ascending=[False, False]
    ).head(15)

    # 4. Signature Case Studies
    signature_names = ["Cebu City", "Manila City", "Taguig City", "Pasig City", "Caluya", "Boliney"]
    sig_rows = []
    for name in signature_names:
        match = df24[df24["LGU NAME"].eq(name)]
        if not match.empty:
            sig_rows.append(match.iloc[0])

    # 5. DPWH Flood-Control Portfolio Siting Audit
    fc_service = shared_flood_contracts()
    fc_df = fc_service._with_flags(fc_service.contracts.copy(), 90)
    ch_df = pd.DataFrame.from_dict(contract_haz, orient="index")
    fc_joined = fc_df.merge(ch_df, on="contract_id", how="left")
    fc_joined["siting_class"] = fc_joined["siting_class"].fillna("NOAH Layer Unavailable")
    fc_joined["above_abc"] = fc_joined["award_to_abc"].notna() & (fc_joined["award_to_abc"] > 1.0)

    total_fc_cost = float(fc_joined["contract_cost"].fillna(0).sum())
    siting_summary = []
    for sc in SITING_ORDER:
        sub = fc_joined[fc_joined["siting_class"].eq(sc)]
        sub_flag = sub[sub["flagged_any"]]
        sub_abc = sub[sub["above_abc"]]
        cost_sum = float(sub["contract_cost"].fillna(0).sum())
        siting_summary.append(
            {
                "siting_class": sc,
                "contracts": int(len(sub)),
                "share_contracts_pct": 100.0 * len(sub) / len(fc_joined),
                "cost_php": cost_sum,
                "share_cost_pct": 100.0 * cost_sum / total_fc_cost if total_fc_cost else 0.0,
                "flagged_contracts": int(len(sub_flag)),
                "above_abc_contracts": int(len(sub_abc)),
            }
        )

    outside_500 = (
        fc_joined[fc_joined["siting_class"].eq("Outside 500m of Mapped Flood Zone")]
        .sort_values("contract_cost", ascending=False)
        .head(10)
    )

    # Pilot case 22GP0062
    pilot_row = fc_joined[fc_joined["contract_id"].eq("22GP0062")].iloc[0]

    reg_cmp = regional_comparison(df24, fc_joined, high_flagged)

    # Render Markdown Report
    lines: list[str] = [
        "# Project NOAH Hazard Integration — Empirical Insights for Disaster-Fund Accountability",
        "",
        "**Sources:**",
        "- UP NOAH / DOST / UP NIGS / PAGASA 100-year flood and Storm Surge Advisory 4 (>5m) hazard shapefiles via the [BetterGov.PH Hugging Face mirror](https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps) (`ODC-ODbL`).",
        "- ICARE 2026 Open Data Repository: BLGF LDRRMF (FY2018–FY2025) & ARI, PSA 2024 POPCEN / PSGC, NAMRIA/PSA OCHA boundaries (`Faeldon v1.1.1`), and BetterGov.PH DPWH Flood Control (`9,646` FY2021–FY2024 pilot contracts).",
        "- Regenerate this report with `.venv/bin/python analysis/noah_hazard_insights.py`. The [overlay builder](../scripts/build_noah_hazards.py) measures the union of polygons clipped to each LGU and assigns overlapping areas to the highest severity.",
        "",
        "---",
        "",
        "## 1. Key Findings Summary",
        "",
        f"- Of **{len(flagged):,}** recurring cases, **{len(high_flagged):,} LGUs** have at least 10% of their area in mapped medium- or high-severity 100-year flood zones. Their FY2024 reported program gap totals **{fmt_php(float(high_flagged['Program gap (PHP)'].sum()))}**. Those jurisdictions have **{high_net_pop:,} residents** after deduplicating overlapping LGU populations. Estimating the number of residents exposed requires a population overlay.",
        f"- Among assessable LGUs with flood coverage, the median medium- or high-severity area share was **{fmt_pct(float(flagged_cov['flood_100yr_high_med_pct'].median()))}** for the **{len(flagged_cov):,}** recurring cases and **{fmt_pct(float(outside_cov['flood_100yr_high_med_pct'].median()))}** for the **{len(outside_cov):,}** LGUs that fell outside the recurring rule. The means were **{fmt_pct(float(flagged_cov['flood_100yr_high_med_pct'].mean()))}** and **{fmt_pct(float(outside_cov['flood_100yr_high_med_pct'].mean()))}**, respectively.",
        f"- **DPWH Flood-Control GPS Siting (`9,646` Pilot Contracts):** Nationwide spatial cross-checking shows how many flood-control coordinates plot directly inside (`Inside High/Med Flood Zone` / `Inside Low`), adjacent to (`Within 250m` / `250m–500m`), or outside (`Outside 500m`) mapped UP NOAH 100-year flood inundation zones, enabling targeted engineering-plan verification without inferring wrongdoing from GPS coordinates alone.",
        "",
        "---",
        "",
        "## 2. FY2023–FY2024 LDRRMF Recurring <50% Screening × NOAH 100-Year Flood Exposure",
        "",
        f"| NOAH 100-yr Exposure Tier (High + Med Flood Area) | Assessable LGUs | Recurring <50% LGUs | Flagged Rate (%) | Share of {len(flagged):,} Flagged | FY2024 Program Gap | Deduplicated Residents (Flagged) |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in tier_rows:
        lines.append(
            f"| {r['tier']} | {r['assessable']:,} | {r['flagged']:,} | {fmt_pct(r['flagged_rate_pct'], 1)} | "
            f"{fmt_pct(r['share_of_flagged_pct'], 1)} | {fmt_php(r['gap_php'])} | {r['dedup_pop']:,} |"
        )

    lines.extend([
        "",
        "> Guimaras, Siquijor, Sulu, and Tawi-Tawi lack 100-year flood coverage in the source archives. Tawi-Tawi's archive is empty. Storm Surge Advisory 4 data are available in all four provinces. Populations are deduplicated within each tier and can overlap across tiers.",
        "",
        "---",
        "",
        "## 3. High-Exposure × Recurring <50% Priority Watchlist",
        "",
        "### 3.1 Top 15 by FY2024 Program Gap (High+Med Flood ≥15% or High Flood ≥10%)",
        "",
        "| LGU | Province | Type | FY23→FY24 Util. | FY2024 Program Gap | Gap / ARI | 100-yr High+Med (High) | SSA4 (>5m) |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ])
    for _, r in top_sev_peso.iterrows():
        ss = fmt_pct(r["storm_surge_ssa4_any_pct"]) if r["storm_surge_ssa4_covered"] else "Uncovered"
        lines.append(
            f"| {r['LGU NAME']} | {r['PROVINCE']} | {r['LGU TYPE']} | "
            f"{fmt_pct(r['Earlier %'], 1)} → {fmt_pct(r['Latest %'], 1)} | {fmt_php(r['Program gap (PHP)'])} | "
            f"{fmt_pct(r['Gap / ARI (%)'])} | {fmt_pct(r['flood_100yr_high_med_pct'])} ({fmt_pct(r['flood_100yr_high_pct'])}) | {ss} |"
        )

    lines.extend([
        "",
        "### 3.2 Top 10 Small/Fiscal-Strain LGUs by Gap / ARI (%) (High+Med Flood ≥15% or High Flood ≥10%)",
        "",
        "| LGU | Province | Type | FY23→FY24 Util. | FY2024 Program Gap | Gap / ARI | Gap / Resident | 100-yr High+Med |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ])
    for _, r in top_sev_ari.iterrows():
        lines.append(
            f"| {r['LGU NAME']} | {r['PROVINCE']} | {r['LGU TYPE']} | "
            f"{fmt_pct(r['Earlier %'], 1)} → {fmt_pct(r['Latest %'], 1)} | {fmt_php(r['Program gap (PHP)'])} | "
            f"{fmt_pct(r['Gap / ARI (%)'])} | {fmt_php(r['Program gap per resident (PHP)'])} | {fmt_pct(r['flood_100yr_high_med_pct'])} |"
        )

    lines.extend([
        "",
        "### 3.3 Coastal Storm Surge Advisory 4 (>5m) Watchlist Among Flagged LGUs",
        "",
        "| LGU | Province | Type | SSA4 Any Severity | 100-yr High+Med Flood | FY2024 Program Gap | FY23→FY24 Util. |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: |",
    ])
    for _, r in surge_flagged.iterrows():
        lines.append(
            f"| {r['LGU NAME']} | {r['PROVINCE']} | {r['LGU TYPE']} | "
            f"{fmt_pct(r['storm_surge_ssa4_any_pct'])} | {fmt_pct(r['flood_100yr_high_med_pct'])} | "
            f"{fmt_php(r['Program gap (PHP)'])} | {fmt_pct(r['Earlier %'], 1)} → {fmt_pct(r['Latest %'], 1)} |"
        )

    lines.extend([
        "",
        "---",
        "",
        "## 4. Signature Case-Study Enrichment",
        "",
        "| LGU | Province | Result | FY23→FY24 Util. | Program Gap | Gap / ARI | 100-yr High / Med / Low | SSA4 (>5m) | Tier |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ])
    for r in sig_rows:
        f_str = (
            f"{fmt_pct(r['flood_100yr_high_pct'], 1)} / {fmt_pct(r['flood_100yr_med_pct'], 1)} / {fmt_pct(r['flood_100yr_low_pct'], 1)}"
            if r["flood_100yr_covered"] else "Uncovered"
        )
        ss_str = fmt_pct(r["storm_surge_ssa4_any_pct"], 1) if r["storm_surge_ssa4_covered"] else "Uncovered"
        lines.append(
            f"| {r['LGU NAME']} | {r['PROVINCE']} | {r['Result']} | {fmt_pct(r['Earlier %'], 1)} → {fmt_pct(r['Latest %'], 1)} | "
            f"{fmt_php(r['Program gap (PHP)'])} | {fmt_pct(r['Gap / ARI (%)'])} | {f_str} | {ss_str} | {r['tier']} |"
        )

    lines.extend([
        "",
        "---",
        "",
        "## 5. DPWH Flood-Control Portfolio (9,646 Pilot Contracts) × NOAH Spatial Siting",
        "",
        "| NOAH 100-yr Flood Siting Class | Contracts | Share of Contracts | Total Contract Cost | Share of Cost | Flagged (Sched/Price) | >100% ABC |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ])
    for s in siting_summary:
        lines.append(
            f"| {s['siting_class']} | {s['contracts']:,} | {fmt_pct(s['share_contracts_pct'], 1)} | "
            f"{fmt_php(s['cost_php'])} | {fmt_pct(s['share_cost_pct'], 1)} | "
            f"{s['flagged_contracts']:,} | {s['above_abc_contracts']:,} |"
        )

    outside_500_ssa4 = int(
        fc_joined.loc[
            fc_joined["siting_class"].eq("Outside 500m of Mapped Flood Zone")
            & ((fc_joined["storm_surge_ssa4_exact_level"].fillna(0) > 0) | (fc_joined["storm_surge_ssa4_buf250_level"].fillna(0) > 0))
        ].shape[0]
    )
    lines.extend([
        "",
        f"**Coastal seawall nuance:** Of the `{int(fc_joined['siting_class'].eq('Outside 500m of Mapped Flood Zone').sum()):,}` contracts outside 500m of mapped 100-yr riverine flood polygons, **{outside_500_ssa4:,}** sit inside or within 250m of a UP NOAH **Storm Surge Advisory 4 (>5m)** coastal zone.",
        "",
        f"**Pilot Case `22GP0062` ({pilot_row['implementing_office']}, {pilot_row['municipality']}):** "
        f"Siting class = **{pilot_row['siting_class']}**, exact flood level = `{int(pilot_row['flood_100yr_exact_level'])}`, "
        f"250m buffer = `{int(pilot_row['flood_100yr_buf250_level'])}`, nearest mapped flood polygon = "
        f"`{pilot_row['nearest_flood_m']}m`.",
        "",
        "### 5.1 Regional Flood-Control Budget Share vs. NOAH High+Med Flood Exposure",
        "",
        f"> Both shares use the {len(reg_cmp)} regions in the DPWH pilot. The hazard denominator sums covered city and municipal areas once per PSGC, using the region in the FY2023–FY2024 filing panel.",
        "",
        "| Region | DPWH Flood Contracts | DPWH Cost | Share of DPWH Cost | NOAH High+Med Flood Area (km²) | Share of NOAH Area | Flagged High/Very-High LGUs |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ])
    for _, r in reg_cmp.iterrows():
        lines.append(
            f"| {r['region']} | {int(r['contracts']):,} | {fmt_php(float(r['cost_php']))} | {fmt_pct(float(r['dpwh_share_pct']), 1)} | "
            f"{r['flood_hm_km2']:,.1f} | {fmt_pct(float(r['noah_share_pct']), 1)} | {int(r['high_exp_flagged'] or 0):,} |"
        )

    lines.extend([
        "",
        "### 5.2 Sample Highest-Cost Contracts Plotting >500m Outside Mapped 100-yr Flood Zones (Documentary Verification Queue)",
        "",
        "| Contract ID | Region | Province | Work Type | Contract Cost | SSA4 (>5m) Hit | Flagged? |",
        "| --- | --- | --- | --- | ---: | --- | --- |",
    ])
    for _, r in outside_500.iterrows():
        ssa4_lvl = r.get("storm_surge_ssa4_exact_level")
        ssa4_buf = r.get("storm_surge_ssa4_buf250_level")
        if pd.isna(ssa4_lvl):
            ssa4_note = "Uncovered"
        elif ssa4_lvl > 0:
            ssa4_note = f"Exact {int(ssa4_lvl)}"
        elif pd.notna(ssa4_buf) and ssa4_buf > 0:
            ssa4_note = f"250m {int(ssa4_buf)}"
        else:
            ssa4_note = "Outside 250m"
        lines.append(
            f"| {r['contract_id']} | {r['region']} | {r['province']} | {r['typeof_work']} | "
            f"{fmt_php(float(r['contract_cost']))} | {ssa4_note} | {'Yes' if r['flagged_any'] else 'No'} |"
        )

    lines.extend([
        "",
        "> **Methodological guardrail (`ETHICAL_USE.md`):** Coordinates outside mapped flood polygons do **not** imply irregularity—they can reflect upland slope protection, drainage outlets outside LiDAR river-basin coverage, or road/barangay-hall GPS pins. They identify projects where Project Monitoring Committees should confirm site coordinates and hydrologic justification in engineering plans.",
        "",
        "---",
        "",
        "## 6. Using the Results in Document Review",
        "",
        "1. Review the spending gap and mapped hazard exposure together when deciding which documents to request from an LGU.",
        "2. Compare gap as a share of annual regular income to account for differences in LGU fiscal capacity.",
        "3. Use contract coordinates and regional shares to select records for review. Assess project siting and service coverage against engineering plans and the areas those plans are intended to protect.",
        "",
    ])

    OUT_MD.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUT_MD}")
    print(f"Flagged High/Very-High exposure LGUs: {len(high_flagged)}/{len(flagged)} ({fmt_php(float(high_flagged['Program gap (PHP)'].sum()))}, {high_net_pop:,} net residents)")
    print("Siting breakdown:")
    for s in siting_summary:
        print(f"  {s['siting_class']}: {s['contracts']} contracts ({fmt_php(s['cost_php'])})")


if __name__ == "__main__":
    main()
