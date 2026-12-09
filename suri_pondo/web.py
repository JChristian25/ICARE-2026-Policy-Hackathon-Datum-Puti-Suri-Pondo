"""Locally served Suri-Pondo policy review workspace."""
from collections import Counter
from contextlib import asynccontextmanager
from decimal import Decimal
import json
import os
from pathlib import Path
from typing import Annotated, Literal

import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.gzip import GZipMiddleware

from .budget_flow import router as budget_flow_router, shared_budget_flow
from .connectors import load_aip_registry
from .docket_store import configured_docket_db, router as docket_router
from .early_warnings import router as early_warnings_router
from .flood_contracts import router as flood_contracts_router, shared_flood_contracts
from .infrastructure import router as infrastructure_router
from .national_budget import data_root as national_budget_data_root
from .national_budget import discovery_available, router as national_budget_router, shared_register
from .panels import AMOUNTS, CLEAR, GROUPS, KEY, MEETS, UNABLE, Panels, ratio
from .quarterly import configured_quarterly_path, quarterly_status, screen_quarterly
from .supplemental import (
    HAZARD_NOTE, MAP_SOURCE, NOAH_SOURCE, PER_RESIDENT, RANK_BASES, explore_frame, prompts, shared_supplemental,
)

DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
PAGE_SIZE = 25
SCREENING_RULE = {"threshold_pct": 50, "operator": "lt", "years_required": 2}


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.panels = Panels()
    app.state.budget_flow = shared_budget_flow()
    app.state.flood_contracts = shared_flood_contracts()
    app.state.national_budget_root = national_budget_data_root()
    app.state.national_budget = shared_register(app.state.national_budget_root)
    yield


app = FastAPI(title="TATAG-PONDO", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.middleware("http")
async def cache_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if "cache-control" not in response.headers:
        if path.startswith("/assets/"):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        elif path.startswith("/api/dockets") or path == "/api/health":
            response.headers["Cache-Control"] = "no-store"
        elif request.method == "GET" and path.startswith("/api/") and response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=300"
    return response


app.include_router(budget_flow_router)
app.include_router(flood_contracts_router)
app.include_router(infrastructure_router)
app.include_router(docket_router)
app.include_router(national_budget_router)
app.include_router(early_warnings_router)


@app.get("/api/health")
def health():
    panels = getattr(app.state, "panels", None)
    return {
        "status": "ok",
        "periods": len(panels.periods) if panels is not None else 0,
        "dockets_enabled": configured_docket_db() is not None,
        "quarterly_configured": configured_quarterly_path() is not None,
        "hazards_configured": bool(os.environ.get("TATAG_PONDO_HAZARD_PATH", "").strip() or shared_supplemental().bundled_hazards),
        "aip_configured": bool(os.environ.get("TATAG_PONDO_AIP_PATH", "").strip()),
        "national_budget_cases": len(shared_register(national_budget_data_root()).curated_keys),
        "discovery_available": discovery_available(),
    }


def records(frame):
    """Return JSON-compatible values while retaining the panel's original column names."""
    rows = frame.astype(object).where(frame.notna(), None).to_dict("records")
    for row in rows:
        for field in PER_RESIDENT:
            if isinstance(row.get(field), Decimal):
                row[field] = float(row[field])
    return rows


def page_of(frame, page, page_size=PAGE_SIZE):
    page = min(page, max(1, (len(frame) + page_size - 1) // page_size))
    start = (page - 1) * page_size
    return {"page": page, "page_size": page_size, "rows": records(frame.iloc[start:start + page_size])}


def triage_tier(row) -> str:
    result = row.get("Result")
    scenario = row.get("scenario_meets")
    if result == UNABLE and scenario is None:
        return "Tier 3 · Data/Identity Verification"
    flagged = bool(scenario) if scenario is not None else result == MEETS
    if not flagged:
        return "Routine Monitoring"
    gap_php = row.get("Program gap (PHP)") or 0.0
    gap_ari = row.get("Gap / ARI (%)") or 0.0
    gap_res = row.get(PER_RESIDENT[0]) or 0.0
    if gap_php >= 50_000_000 or gap_ari >= 5.0 or gap_res >= 500:
        return "Tier 1 · Formal Hearing"
    return "Tier 2 · Desk Reconciliation"


def _deduped_population(df: pd.DataFrame) -> tuple[int, int, int]:
    """Deduplicate provincial population against component cities and municipalities (excluding HUCs/ICCs)."""
    if df.empty or "population" not in df.columns:
        return 0, 0, 0
    pops = df["population"].fillna(0)
    raw_total = int(pops.sum())
    if "psgc" not in df.columns:
        return raw_total, raw_total, 0
    prov_prefixes = {
        str(p)[:5]
        for p in df.loc[df["LGU TYPE"].eq("Province"), "psgc"].dropna()
        if len(str(p)) == 10
    }
    if not prov_prefixes:
        return raw_total, raw_total, 0
    city_classes = df["city_class"] if "city_class" in df.columns else pd.Series(None, index=df.index)
    overlap = (
        df["LGU TYPE"].isin(["Municipality", "City"])
        & ~city_classes.isin(["HUC", "ICC"]).fillna(False)
        & df["psgc"].notna()
        & df["psgc"].astype(str).str.len().eq(10)
        & df["psgc"].astype(str).str[:5].isin(prov_prefixes)
    )
    overlap_pop = int(pops.loc[overlap].sum())
    return raw_total - overlap_pop, raw_total, overlap_pop


def csv_download(frame, name):
    return Response(frame.to_csv(index=False).encode("utf-8-sig"), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})


def screening_rates(meets, assessable, unable, observed):
    return {"flagged_of_assessable_pct": 100 * meets / assessable if assessable else None,
            "unable_of_observed_pct": 100 * unable / observed if observed else None}


def decline_mask(panels, year, frame):
    return pd.Series(
        [panels.fell_below_50(year, key) for key in frame[KEY].itertuples(index=False, name=None)],
        index=frame.index, dtype=bool,
    )


class ExploreScope(BaseModel):
    year: int = 2024
    region: str = ""
    province: str = ""
    lgu_type: str = ""
    threshold: int = Field(default=50, ge=10, le=90)
    years_required: int = Field(default=2, ge=1, le=2)


class AgendaQuery(ExploreScope):
    result: str = MEETS
    q: str = ""
    decline: bool = False
    sort: Literal["Program gap (PHP)", "Gap / ARI (%)", "Gap per resident (PHP)",
                  "Appropriation per resident (PHP)", "Latest %", "LGU name"] = "Program gap (PHP)"
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=25, ge=10, le=100)


class MapQuery(ExploreScope):
    layer: str = "screening"
    result: str = ""
    decline: bool = False
    q: str = ""
    bbox: str = ""


def scoped_explore(q):
    panels = app.state.panels
    if q.year not in panels.periods:
        raise HTTPException(422, "Choose an adjacent review period from the published panel.")
    frame = explore_frame(panels, q.year, shared_supplemental())
    options = {"years": panels.periods}
    for field, label, value in (("REGION", "regions", q.region), ("PROVINCE", "provinces", q.province),
                                ("LGU TYPE", "types", q.lgu_type)):
        options[label] = sorted(frame[field].unique().tolist())
        if value and value != "All":
            frame = frame[frame[field] == value]
    frame = frame.assign(scenario_meets=scenario_mask(panels, q.year, frame, q.threshold, q.years_required))
    return frame, options


def scenario_mask(panels, year, frame, threshold, years_required=2):
    if threshold == 50 and years_required == 2:
        return frame.Result.eq(MEETS).astype(object).where(frame.Result.ne(UNABLE), None)
    return pd.Series([panels.scenario_meets(year, key, threshold, years_required)
                      for key in frame[KEY].itertuples(index=False, name=None)], index=frame.index, dtype=object)


def review_counts(assessable, meets, unable):
    return {"assessable": assessable, "meets": meets, "outside": assessable - meets, "unable": unable}


def ordered_by(frame, column):
    return frame.sort_values([column, *KEY], ascending=[False, True, True, True, True], na_position="last")


def agenda_data(q):
    if q.result not in (MEETS, CLEAR, UNABLE, "Assessable", "All results", "All", ""):
        raise HTTPException(422, "Unknown screening result.")
    panels = app.state.panels
    frame, options = scoped_explore(q)
    population = len(frame)
    baseline_unable = int(frame.Result.eq(UNABLE).sum())
    baseline = review_counts(population - baseline_unable, int(frame.Result.eq(MEETS).sum()), baseline_unable)
    unable = int(frame.scenario_meets.isna().sum())
    assessable = population - unable
    active = review_counts(assessable, int(frame.scenario_meets.eq(True).sum()), unable)
    coverage = shared_supplemental().coverage(frame)
    declines = decline_mask(panels, q.year, frame)
    if q.decline:
        frame = frame[declines]
    elif q.result == MEETS:
        frame = frame[frame.scenario_meets.eq(True)]
    elif q.result == CLEAR:
        frame = frame[frame.scenario_meets.eq(False)]
    elif q.result == UNABLE:
        frame = frame[frame.scenario_meets.isna()]
    elif q.result == "Assessable":
        frame = frame[frame.scenario_meets.notna()]
    if q.q.strip():
        needle = q.q.strip()
        mask = (
            frame["LGU NAME"].str.contains(needle, case=False, regex=False, na=False)
            | frame["PROVINCE"].str.contains(needle, case=False, regex=False, na=False)
        )
        frame = frame[mask]
    if q.sort == "LGU name":
        frame = frame.sort_values(["LGU NAME", "REGION", "PROVINCE", "LGU TYPE"])
    else:
        column = PER_RESIDENT[0] if q.sort == "Gap per resident (PHP)" else q.sort
        frame = ordered_by(frame, column)
    return frame, {
        "years": panels.periods, "year": q.year, "threshold": q.threshold, "years_required": q.years_required,
        "is_scenario": q.threshold != 50 or q.years_required != 2,
        "screening_rule": SCREENING_RULE,
        "scope": q.model_dump(include={"year", "region", "province", "lgu_type"}),
        "rates": screening_rates(active["meets"], assessable, unable, population),
        "counts": active, "baseline_counts": baseline, "population": population,
        "options": options, "decline_count": int(declines.sum()), "supplemental_coverage": coverage,
    }


def _progress_leaders(enriched: pd.DataFrame) -> dict:
    """Compute highest sustained utilization and biggest rebound LGU cohorts."""
    assessable = enriched.loc[enriched["Result"].ne(UNABLE)].dropna(subset=["Earlier %", "Latest %"]).copy()
    over_100_mask = (
        (assessable["Earlier %"] > 100.0)
        | (assessable["Latest %"] > 100.0)
        | assessable["Statutory flags"].fillna("").str.contains("Over-expenditure", regex=False)
    )
    eligible = assessable.loc[~over_100_mask].copy()
    eligible["delta_pp"] = (eligible["Latest %"] - eligible["Earlier %"]).round(2)
    eligible["exact_100"] = eligible["Latest %"] >= 99.995

    sustained = eligible.loc[(eligible["Earlier %"] >= 50.0) & (eligible["Latest %"] >= 50.0)].sort_values(
        ["exact_100", "Latest %", "Earlier %", *KEY],
        ascending=[True, False, False, True, True, True, True],
    )
    improved = eligible.loc[(eligible["Earlier %"] < 50.0) & (eligible["Latest %"] >= 50.0)].sort_values(
        ["delta_pp", "Latest %", *KEY],
        ascending=[False, False, True, True, True, True],
    )
    cols = [
        "case_id", "LGU NAME", "PROVINCE", "REGION", "LGU TYPE",
        "Earlier %", "Latest %", "delta_pp",
        "Program appropriation (PHP)", "Program expenditure (PHP)", "exact_100",
    ]

    def _slice_progress(df: pd.DataFrame) -> dict[str, list[dict]]:
        return {
            "all": records(df[cols].head(8)),
            **{
                lgu_type: records(df.loc[df["LGU TYPE"].eq(lgu_type), cols].head(6))
                for lgu_type in ("City", "Province", "Municipality")
            },
        }

    return {
        "highest_utilization": _slice_progress(sustained),
        "biggest_improvement": _slice_progress(improved),
        "sustained_count": int(len(sustained)),
        "improved_count": int(len(improved)),
        "over_100_excluded_count": int(over_100_mask.sum()),
        "coverage_note": (
            "Based on reported BLGF 70% LDRRMF financial spending (excludes >100% over-expenditure entries pending "
            "Special Trust Fund reconciliation). Calling an LGU a 'Top Performer' also requires documented project delivery and service results."
        ),
    }


@app.get("/api/overview")
def overview(year: int = 2024, threshold: int = 50):
    panels = app.state.panels
    if year not in panels.periods:
        raise HTTPException(422, "Choose a published review period.")
    if not (10 <= threshold <= 90):
        raise HTTPException(422, "Choose a spending threshold between 10% and 90%.")
    frame = panels.agendas[year]
    valid = frame.loc[frame.Result.ne(UNABLE)]
    baseline = valid.Result.eq(MEETS)
    scenario = scenario_mask(panels, year, valid, threshold).astype(bool)
    enriched = explore_frame(panels, year, shared_supplemental())
    flagged = enriched.loc[frame.Result.eq(MEETS)].assign(scenario_meets=scenario)
    top_cases = {basis: records(ordered_by(flagged.dropna(subset=[column]), column).head(6))
                 for basis, column in RANK_BASES.items()}
    changes = valid.loc[scenario != baseline, [*KEY, "case_id", "Earlier %", "Latest %", "Program gap (PHP)"]]
    regions = []
    for region, rows in frame.groupby("REGION"):
        assessable = int(rows.Result.ne(UNABLE).sum())
        meets = int(rows.Result.eq(MEETS).sum())
        regions.append({"region": region, "assessable": assessable, "meets": meets,
                        "share": 100 * meets / assessable if assessable else None})
    regions.sort(key=lambda r: (r["share"] is None, -(r["share"] or 0), r["region"]))
    declines = frame.loc[decline_mask(panels, year, frame)].copy()
    declines["Drop (pp)"] = declines["Earlier %"] - declines["Latest %"]
    declines = declines.sort_values(["Drop (pp)", *KEY], ascending=[False, True, True, True, True])
    trend = []
    for period_year in panels.periods:
        period_frame = panels.agendas[period_year]
        trend.append({
            "year": period_year,
            "period": f"FY{period_year - 1}–FY{period_year}",
            "assessable": int(period_frame.Result.ne(UNABLE).sum()),
            "meets": int(period_frame.Result.eq(MEETS).sum()),
            "unable": int(period_frame.Result.eq(UNABLE).sum()),
            "gap": float(period_frame.loc[period_frame.Result.eq(MEETS), "Program gap (PHP)"].sum()),
        })
    supplemental = shared_supplemental()
    pop_cov = supplemental.coverage(enriched)
    high_tiers = ("Very High (>=25% High+Med)", "High (10–25%)")
    high_exp_mask = flagged["hazard_exposure_tier"].isin(high_tiers)
    very_high_exp_mask = flagged["hazard_exposure_tier"].eq("Very High (>=25% High+Med)")
    hazard_summary = {
        "available": pop_cov["hazard_status"] == "available",
        "covered_flagged": int(flagged["hazard_flood_high_med_pct"].notna().sum()),
        "high_exposure_flagged": int(high_exp_mask.sum()),
        "very_high_exposure_flagged": int(very_high_exp_mask.sum()),
        "high_exposure_gap_php": float(flagged.loc[high_exp_mask, "Program gap (PHP)"].sum()),
        "source": NOAH_SOURCE if pop_cov["hazard_status"] == "available" else None,
    }
    return {"years": panels.periods, "year": year, "threshold": threshold, "regions": regions,
            "screening_rule": SCREENING_RULE,
            "scenario_rule": {**SCREENING_RULE, "threshold_pct": threshold, "exploratory": True},
            "rates": screening_rates(int(baseline.sum()), len(valid), len(frame) - len(valid), len(frame)),
            "assessable": len(valid), "unable": len(frame) - len(valid), "baseline": int(baseline.sum()),
            "gap": float(valid.loc[baseline, "Program gap (PHP)"].sum()),
            "scenario": int(scenario.sum()),
            "scenario_gap": float(valid.loc[scenario, "Program gap (PHP)"].sum()),
            "sharp_declines_count": int(len(declines)),
            "sharp_declines_gap": float(declines["Program gap (PHP)"].sum()),
            "sharp_declines_top": records(
                declines[[*KEY, "case_id", "Earlier %", "Latest %", "Drop (pp)", "Program gap (PHP)", "Gap / ARI (%)"]].head(8)
            ),
            "top_cases_by_basis": top_cases,
            "progress_leaders": _progress_leaders(enriched),
            "population_coverage": pop_cov,
            "hazard_summary": hazard_summary,
            "spelling_splits": panels.splits[year],
            "data_quality_summary": panels.data_quality_summary(year),
            "trend": trend,
            "changes": records(changes.sort_values(["LGU NAME", "PROVINCE", "REGION", "LGU TYPE"]))}


@app.get("/api/search")
def search_lgus(q: str = "", year: int = 2024):
    panels = app.state.panels
    if year not in panels.periods:
        raise HTTPException(422, "Choose a published review period.")
    frame = panels.agendas[year]
    needle = q.strip()
    if needle:
        mask = (
            frame["LGU NAME"].fillna("").str.contains(needle, case=False, regex=False)
            | frame["PROVINCE"].fillna("").str.contains(needle, case=False, regex=False)
            | frame["REGION"].fillna("").str.contains(needle, case=False, regex=False)
        )
        matched = frame[mask].copy()
        matched["_prefix"] = matched["LGU NAME"].fillna("").str.lower().str.startswith(needle.lower())
        matched["_meets"] = matched["Result"].eq(MEETS)
        matched = matched.sort_values(
            ["_prefix", "_meets", "Program gap (PHP)", *KEY],
            ascending=[False, False, False, True, True, True, True],
            na_position="last",
        )
    else:
        matched = frame[frame["Result"] == MEETS].sort_values(
            ["Program gap (PHP)", *KEY],
            ascending=[False, True, True, True, True],
            na_position="last",
        )
    cols = ["case_id", "LGU NAME", "PROVINCE", "REGION", "LGU TYPE", "Result",
            "Earlier %", "Latest %", "Program gap (PHP)", "Gap / ARI (%)", "Statutory flags"]
    return {"year": year, "items": records(matched[cols].head(15))}


@app.get("/api/agenda")
def agenda(q: Annotated[AgendaQuery, Query()]):
    frame, meta = agenda_data(q)
    paged = page_of(frame, q.page, q.page_size)
    for row in paged["rows"]:
        row["triage_tier"] = triage_tier(row)
    return {**meta, **paged, "total": len(frame), "matched_rows": len(frame)}


@app.get("/api/agenda.csv")
def export_agenda(q: Annotated[AgendaQuery, Query()]):
    frame, meta = agenda_data(q)
    columns = app.state.panels.agendas[q.year].columns.drop("case_id")
    export = frame[columns]
    if meta["is_scenario"]:
        export = export.assign(**{
            "Scenario result": frame.scenario_meets.map({True: MEETS, False: CLEAR}).fillna(UNABLE),
            "Scenario cutoff (%)": q.threshold,
            "Scenario years required": q.years_required,
        })
    return csv_download(export, f"suri-pondo-agenda-{q.year}")


def locate(case_id):
    try:
        value = json.loads(case_id)
        if (not isinstance(value, list) or len(value) != 5 or type(value[0]) is not int
                or not all(isinstance(part, str) for part in value[1:])):
            raise ValueError
        year, *key = value
        frame = explore_frame(app.state.panels, year, shared_supplemental())
        canonical = json.dumps(value, ensure_ascii=False)
        selected = frame[frame.case_id.eq(canonical)]
        if selected.empty:
            raise ValueError
    except (ValueError, KeyError):
        raise HTTPException(404, "This LGU and review period could not be found.") from None
    return year, tuple(key), records(selected)[0]


def money(value):
    return "N/A" if value is None else f"₱{value:,.2f}"


def compact_money(value):
    for divisor, suffix in ((1_000_000_000, "B"), (1_000_000, "M"), (1_000, "K")):
        if abs(value) >= divisor:
            return f"₱{value / divisor:.2f}".rstrip("0").rstrip(".") + suffix
    return f"₱{value:,.0f}"


def citations(dataset, year, key):
    rows = (
        app.state.panels.income_rows(year, key)[0]
        if dataset == "ARI"
        else app.state.panels.lookup(dataset, year, key)
    )
    return [f"FY{year} {dataset} · {row['source_file']} · Sheet {row['source_sheet']}"
            for row in rows]


def fiscal_brief(year, key, selected):
    panels = app.state.panels
    figures, sources, notes = [], [], []
    budget = None
    for fy in (year - 1, year):
        row, issue = panels.filing(fy, key)
        sources.extend(citations("LDRRMF", fy, key))
        if issue:
            notes.append(f"FY{fy} · {issue}.")
        if fy == year and row:
            budget = row[AMOUNTS[0]]
        for i, group in enumerate(GROUPS):
            appropriated = row[AMOUNTS[2*i]] if row else None
            spent = row[AMOUNTS[2*i+1]] if row else None
            rate = None if issue else ratio(spent, appropriated)
            if not issue and appropriated == 0:
                notes.append(f"FY{fy} · {group} utilization is unavailable because its appropriation is zero.")
            figures.append({"FY": fy, "Component": group, "Appropriated": money(appropriated),
                            "Reported spent": money(spent), "Utilization": "N/A" if rate is None else f"{rate:.1f}%",
                            "Gap": money(None if issue else appropriated - spent)})
    result = selected["Result"]
    is_sharp_decline = panels.fell_below_50(year, key)
    spelling_match = next(
        (
            pair for pair in panels.splits[year]
            if selected["case_id"] in (pair["earlier_case_id"], pair["latest_case_id"])
        ),
        None,
    )
    question = selected["Reason"]
    summary_finding = f"At least one year’s reported program utilization reached 50% in FY{year - 1}–FY{year}."
    short_question = f"Which work plan and spending records support the FY{year} filing?"
    request = ""
    if result == UNABLE:
        summary_finding = f"The FY{year - 1}–FY{year} program comparison is unavailable. {selected['Reason']}."
        short_question = "Can the LGU confirm the filings and reconcile the reported amounts?"
        request = ("Check the cited BLGF worksheets for missing filings or duplicate entries. "
                   "Confirm the LGU identity, appropriation and expenditure against the signed submissions.")
    elif result == MEETS:
        gap = compact_money(selected["Program gap (PHP)"])
        summary_finding = f"Reported program utilization was below 50% in both years. The FY{year} program gap was {gap}."
        short_question = f"Which activities were planned, and what explains the FY{year} program gap of {gap}?"
        question = (f"Which activities were scheduled under the FY{year} program appropriation of {money(budget)}, "
                    f"and what accounts for the {money(selected['Program gap (PHP)'])} gap from reported spending?")
        request = ("Request the annual work plan, activity status, outstanding obligations and carryover records. "
                   "Reconcile closing entries with the special trust fund ledger.")
    elif is_sharp_decline:
        gap = compact_money(selected["Program gap (PHP)"])
        summary_finding = f"Reported program utilization fell below 50% in FY{year}, with a program gap of {gap}."
        short_question = f"What explains the FY{year} decline and the reported program gap of {gap}?"
        question = (f"Program utilization fell from {selected['Earlier %']:.1f}% in FY{year - 1} to "
                    f"{selected['Latest %']:.1f}% in FY{year}, leaving a {money(selected['Program gap (PHP)'])} "
                    f"program gap. What explains this single-year decline?")
        request = ("Compare the decline with the annual work plan, "
                   "procurement milestones, activity completion status, outstanding obligations and carryover ledger.")
    if spelling_match:
        if spelling_match.get("kind") == "region_transfer":
            request = (f"Cross-year region reclassification detected ({spelling_match['earlier_region']} → "
                       f"{spelling_match['latest_region']}, e.g. RA 12000 Negros Island Region). Verify continuity "
                       "across source workbooks before excluding this filing from review.")
        else:
            request = (f"Potential cross-year spelling variant detected: FY{year - 1} '{spelling_match['earlier_name']}' "
                       f"vs FY{year} '{spelling_match['latest_name']}'. Verify LGU identity and source workbooks before "
                       "excluding this filing from review.")
    flags = panels.statutory_flags(year, key)
    if "Over-expenditure (>100%)" in flags:
        notes.append(
            "Reconciliation note (RA 7160 §305(a)): Reported expenditure exceeds current-year appropriation (>100%); "
            "verify whether prior-year Special Trust Fund disbursements or supplemental appropriations were included."
        )
    if "QRF <30% (RA 10121 §21)" in flags:
        latest_row, _ = panels.filing(year, key)
        qrf_pct = ratio(latest_row[AMOUNTS[2]], latest_row[AMOUNTS[4]])
        notes.append(
            f"Statutory note (RA 10121 §21): FY{year} QRF appropriation is {qrf_pct:.1f}% of total LDRRMF "
            "(below the 30% statutory allocation)."
        )
    stf_note = panels.stf_reversion_note(year, key)
    notes.append("Interpret zero or low reported QRF expenditure alongside calamity declarations, response records and reserve needs.")
    income, status = panels.income(year, key)
    scaled = selected["Gap / ARI (%)"]
    share = "N/A" if scaled is None else f"{scaled:.2f}%"
    history = records(panels.history(key))
    prior = next((r for r in history if r["FY"] == year - 2), None)
    prior_text = "Outside source coverage" if prior is None else prior["LDRRMF"]
    if prior and prior["Program utilization (%)"] is not None:
        prior_text = f"{prior['Program utilization (%)']:.1f}%"
    supplemental = shared_supplemental()
    procurement = supplemental.procurement_context(year, selected["psgc"])
    return {"year": year, "key": key, "row": selected, "result": result, "reason": selected["Reason"],
            "population_context": supplemental.population_context(key, selected),
            "procurement_context": procurement,
            "hazard_context": supplemental.hazard_context(selected["psgc"]),
            "data_quality_signals": panels.data_quality_signals(year, key),
            "structured_questions": prompts("fiscal-question", "Fiscal screening", [short_question])
            + prompts("procurement-question", "Procurement", procurement["documentary_questions"]),
            "structured_requests": prompts("fiscal-record", "Fiscal records", [request or
                f"Request the approved FY{year} work plan and signed LDRRMF filing."])
            + prompts("procurement-record", "Procurement", ["Request the award notice, contract and funding certification."]
                      if procurement["status"] == "pilot_available" else []),
            "is_sharp_decline": is_sharp_decline, "spelling_match": spelling_match,
            "statutory_flags": flags, "stf_reversion_note": stf_note,
            "question": question, "records": request, "figures": figures, "sources": sources, "notes": notes,
            "summary_finding": summary_finding, "short_question": short_question,
            "checks": [request] if request else [],
            "fiscal_composition": panels.fiscal_composition(year, key), "history_series": panels.history_series(key),
            "income_sources": citations("ARI", year, key), "history": history,
            "context": f"FY{year} annual regular income (ARI) · {money(income)}. Program gap as a share of ARI · {share}. {status}.",
            "prior_context": f"FY{year - 2} program utilization · {prior_text}"}


def brief_position(year, case_id):
    frame = app.state.panels.agendas[year]
    flagged = frame[frame.Result.eq(MEETS)].sort_values(
        ["Program gap (PHP)", *KEY],
        ascending=[False, True, True, True, True],
        na_position="last",
    )
    ids = flagged["case_id"].tolist()
    if case_id not in ids:
        return None
    index = ids.index(case_id)
    return {
        "position": index + 1,
        "total_flagged": len(ids),
        "prev_id": ids[index - 1] if index > 0 else None,
        "next_id": ids[index + 1] if index + 1 < len(ids) else None,
    }


@app.get("/api/brief")
def brief(id: str):
    year, key, selected = locate(id)
    return {
        **fiscal_brief(year, key, selected),
        "triage": brief_position(year, selected["case_id"]),
    }


def _geom_intersects_bbox(geometry: dict, bounds: tuple[float, float, float, float]) -> bool:
    rings = (
        geometry["coordinates"]
        if geometry["type"] == "Polygon"
        else [ring for poly in geometry["coordinates"] for ring in poly]
    )
    bminx, bminy, bmaxx, bmaxy = bounds
    minx = miny = float("inf")
    maxx = maxy = float("-inf")
    for ring in rings:
        for x, y in ring:
            if x < minx:
                minx = x
            if x > maxx:
                maxx = x
            if y < miny:
                miny = y
            if y > maxy:
                maxy = y
    return not (maxx < bminx or minx > bmaxx or maxy < bminy or miny > bmaxy)


@app.get("/api/explore/map")
def explore_map(q: Annotated[MapQuery, Query()]):
    panels = app.state.panels
    frame, _ = scoped_explore(q)
    declines = decline_mask(panels, q.year, frame)
    frame = frame.assign(decline=declines)
    if q.decline:
        frame = frame[frame["decline"]]
    elif q.result and q.result not in ("All results", "All", ""):
        if q.result not in (MEETS, CLEAR, UNABLE, "Assessable"):
            raise HTTPException(422, "Unknown screening result.")
        if q.result == MEETS:
            frame = frame[frame.scenario_meets.eq(True)]
        elif q.result == CLEAR:
            frame = frame[frame.scenario_meets.eq(False)]
        elif q.result == UNABLE:
            frame = frame[frame.scenario_meets.isna()]
        elif q.result == "Assessable":
            frame = frame[frame.scenario_meets.notna()]
    needle = q.q.strip()
    if needle:
        mask = (
            frame["LGU NAME"].str.contains(needle, case=False, regex=False, na=False)
            | frame["PROVINCE"].str.contains(needle, case=False, regex=False, na=False)
        )
        frame = frame[mask]

    bounds = None
    if q.bbox:
        try:
            parts = [float(p) for p in q.bbox.split(",")]
            if len(parts) != 4 or parts[0] > parts[2] or parts[1] > parts[3]:
                raise ValueError
            bounds = (parts[0], parts[1], parts[2], parts[3])
        except ValueError:
            raise HTTPException(422, "Invalid bbox parameter; expected minLon,minLat,maxLon,maxLat.") from None

    supplemental = shared_supplemental()
    map_cov = supplemental.coverage(frame)
    features, unmapped = [], []
    props = {
        "case_id": "case_id", "boundary_id": "boundary_id", "psgc": "psgc",
        "name": "LGU NAME", "province": "PROVINCE", "region": "REGION", "lgu_type": "LGU TYPE", "result": "Result",
        "scenario_meets": "scenario_meets", "decline": "decline", "earlier_pct": "Earlier %", "latest_pct": "Latest %",
        "program_gap_php": "Program gap (PHP)", "gap_ari_pct": "Gap / ARI (%)", "gap_per_resident_php": PER_RESIDENT[0],
        "population": "population", "population_year": "population_year", "population_vintage": "population_vintage",
        "has_procurement_pilot": "has_procurement_pilot",
        "hazard_flood_high_med_pct": "hazard_flood_high_med_pct",
        "hazard_flood_high_pct": "hazard_flood_high_pct",
        "hazard_flood_any_pct": "hazard_flood_any_pct",
        "hazard_storm_surge_pct": "hazard_storm_surge_pct",
        "hazard_exposure_tier": "hazard_exposure_tier",
    }
    unmapped_fields = (
        "case_id", "name", "province", "region", "lgu_type", "result",
        "scenario_meets", "decline", "program_gap_php",
    )
    for row in records(frame):
        properties = {field: row[column] for field, column in props.items()}
        parsed = supplemental.parsed_boundary(row["boundary_id"])
        if parsed is None:
            unmapped.append({field: properties[field] for field in unmapped_fields})
        else:
            if bounds and not _geom_intersects_bbox(parsed, bounds):
                continue
            features.append({"type": "Feature", "id": row["case_id"], "geometry": parsed,
                             "properties": properties})
    return {
        "type": "FeatureCollection", "features": features, "year": q.year, "threshold": q.threshold,
        "years_required": q.years_required,
        "lgu_type": q.lgu_type, "layer": q.layer, "mapped_count": len(features),
        "unmapped_count": len(unmapped), "unmapped_lgus": unmapped,
        "layer_meta": {"source": MAP_SOURCE, "reference_year": "PSGC 3Q 2026",
                       "hazard_status": map_cov["hazard_status"],
                       "hazard_note": map_cov["hazard_note"],
                       "hazard_source": NOAH_SOURCE["label"] if map_cov["hazard_status"] == "available" else None},
    }


def rank_positions(year, selected):
    frame = explore_frame(app.state.panels, year, shared_supplemental())
    cohort = frame[frame.Result.eq(MEETS) if selected["Result"] == MEETS else frame.Result.ne(UNABLE)]
    positions = {}
    for basis, column in RANK_BASES.items():
        ids = ordered_by(cohort.dropna(subset=[column]), column).case_id.tolist()
        case_id = selected["case_id"]
        positions[f"{basis}_rank"] = ids.index(case_id) + 1 if case_id in ids else None
        positions[f"{basis}_total"] = len(ids)
    return positions


@app.get("/api/compare")
def compare(id: Annotated[list[str], Query(min_length=2, max_length=4)]):
    cases = [locate(case_id) for case_id in id]
    if len({row["case_id"] for _, _, row in cases}) != len(cases):
        raise HTTPException(422, "Choose unique case IDs for comparison.")
    items = []
    comparable = ("population_context", "fiscal_composition", "history_series", "procurement_context",
                  "hazard_context", "sources", "structured_questions", "structured_requests", "statutory_flags",
                  "summary_finding", "short_question")
    for year, key, selected in cases:
        region, province, lgu_name, lgu_type = key
        detail = fiscal_brief(year, key, selected)
        ari, _ = app.state.panels.income(year, key)
        items.append({
            "case_id": selected["case_id"], "year": year, "lgu_name": lgu_name,
            "province": province, "region": region, "lgu_type": lgu_type,
            "result": selected["Result"], "reason": selected["Reason"],
            "earlier_pct": selected["Earlier %"], "latest_pct": selected["Latest %"],
            "program_appropriation_php": selected["Program appropriation (PHP)"],
            "program_expenditure_php": selected["Program expenditure (PHP)"],
            "program_gap_php": selected["Program gap (PHP)"], "gap_ari_pct": selected["Gap / ARI (%)"],
            "ari_php": float(ari) if ari is not None else None, "rank_positions": rank_positions(year, selected),
            **{field: detail[field] for field in comparable},
        })
    years = sorted({item["year"] for item in items})
    mixed_years = len(years) > 1
    mixed_types = len({item["lgu_type"] for item in items}) > 1
    notes = ["Ranks use each fiscal year's flagged cohort for flagged cases and its assessable cohort for "
             "other cases. A rank requires a value for the selected measure."]
    if mixed_years:
        notes.append("Cases cover different fiscal years. Population denominators use 2024 POPCEN.")
    if mixed_types:
        notes.append("LGUs at different government levels have different responsibilities and service populations.")
    if 2025 in years:
        notes.append("FY2025 filings are preliminary.")
    return {"items": items, "compatibility_notes": notes,
            "year_span": f"FY{years[0]}–FY{years[-1]}" if mixed_years else f"FY{years[0]}",
            "mixed_types": mixed_types, "mixed_years": mixed_years}


@app.get("/api/registry")
def registry():
    payload = shared_supplemental().registry(app.state.panels)
    if payload is None:
        raise HTTPException(503, "The bundled supplemental dataset registry is unavailable.")
    return payload


@app.get("/api/history.csv")
def export_history(id: str):
    _, key, _ = locate(id)
    return csv_download(app.state.panels.history(key), "suri-pondo-filing-history")


class SourceQuery(BaseModel):
    dataset: Literal["LDRRMF", "ARI"] = "LDRRMF"
    year: int | None = None
    region: str = ""
    search: str = ""
    q: str = ""
    page: int = Field(default=1, ge=1)


def source_data(q):
    source = app.state.panels.raw[q.dataset]
    frame = source
    if q.year is not None:
        frame = frame[frame.fiscal_year == q.year]
    if q.region and q.region != "All":
        frame = frame[frame.REGION == q.region]
    needle = q.q.strip() or q.search.strip()
    if needle:
        columns = ["LGU NAME", "PROVINCE", "source_file", "source_sheet"]
        matches = frame[columns].apply(lambda column: column.str.contains(needle, case=False, regex=False, na=False))
        frame = frame[matches.any(axis=1)]
    return source, frame


@app.get("/api/source")
def source(q: Annotated[SourceQuery, Query()]):
    original, frame = source_data(q)
    return {"columns": list(frame), **page_of(frame, q.page), "total": len(frame),
            "years": sorted(int(y) for y in original.fiscal_year.unique()), "regions": sorted(original.REGION.dropna().unique().tolist())}


@app.get("/api/source.csv")
def export_source(q: Annotated[SourceQuery, Query()]):
    _, frame = source_data(q)
    return csv_download(frame, f"{q.dataset}-filings")


def period_coverage():
    rows = []
    for year, frame in app.state.panels.agendas.items():
        valid = frame.Result.ne(UNABLE)
        rows.append({"Period": f"{year-1}–{year}", "Observed keys": len(frame), "Assessable": int(valid.sum()),
                     "Meets rule": int(frame.Result.eq(MEETS).sum()), "Unable to assess": int((~valid).sum()),
                     "Assessable with income comparison": int((valid & frame["Gap / ARI (%)"].notna()).sum())})
    return rows


@app.get("/api/coverage")
def coverage():
    panels = app.state.panels
    periods = period_coverage()
    for year, entry in zip(panels.agendas, periods):
        entry["exclusion_reasons"] = panels.exclusion_reasons(year)
    return {"annual": panels.coverage, "periods": periods}


@app.get("/api/coverage.csv")
def export_coverage():
    return csv_download(pd.DataFrame(period_coverage()), "suri-pondo-coverage")


@app.get("/api/all-periods.csv")
def export_all_periods():
    return csv_download(pd.concat(app.state.panels.agendas.values()).drop(columns="case_id"), "suri-pondo-all-periods")


class SimulatorQuery(BaseModel):
    year: int = 2024
    threshold: int = Field(default=50, ge=10, le=90)
    years_required: int = Field(default=2, ge=1, le=2)
    basis: Literal["gap_php", "gap_ari", "gap_per_resident"] = "gap_php"
    capacity: int = Field(default=25, ge=5, le=200)
    target_utilization: int = Field(default=60, ge=20, le=95)
    recovery_scope: Literal["top_n", "all_flagged"] = "top_n"
    region: str = ""
    threshold_days: int = Field(default=90, ge=15, le=365)
    price_iqr_mult: float = Field(default=1.5, ge=0.5, le=3.0)
    fc_region: str = ""


@app.get("/api/simulator")
def simulator(q: Annotated[SimulatorQuery, Query()]):
    panels = app.state.panels
    if q.year not in panels.periods:
        raise HTTPException(422, "Choose a published review period.")
    enriched = explore_frame(panels, q.year, shared_supplemental())
    if q.region and q.region != "All":
        enriched = enriched[enriched["REGION"] == q.region]

    scenario = scenario_mask(panels, q.year, enriched, q.threshold, q.years_required)
    valid = enriched.loc[scenario.notna()]
    single_year_recovered_count = int(valid.Result.eq(UNABLE).sum())
    baseline_mask = valid.Result.eq(MEETS)
    flagged = valid.loc[scenario.eq(True)].copy()
    flagged["scenario_meets"] = True
    total_flagged_gap = float(flagged["Program gap (PHP)"].fillna(0).sum())
    total_flagged_pop, total_flagged_pop_raw, double_counted_pop = _deduped_population(flagged)

    basis_meta = [
        ("gap_php", "Largest reported gap (PHP)", "Program gap (PHP)"),
        ("gap_ari", "Gap / ARI (%)", "Gap / ARI (%)"),
        ("gap_per_resident", "Gap per resident (PHP)", PER_RESIDENT[0]),
    ]

    ordered_by_basis = {
        bid: ordered_by(flagged, col) for bid, _, col in basis_meta
    }

    basis_comparison = []
    for bid, label, _ in basis_meta:
        top_df = ordered_by_basis[bid].head(q.capacity)
        gap_cov = float(top_df["Program gap (PHP)"].fillna(0).sum())
        pop_cov, pop_cov_raw, pop_cov_overlap = _deduped_population(top_df)
        basis_comparison.append({
            "basis": bid,
            "label": label,
            "reviewed": int(len(top_df)),
            "gap_covered_php": round(gap_cov, 2),
            "gap_coverage_pct": round(100.0 * gap_cov / total_flagged_gap, 2) if total_flagged_gap > 0 else 0.0,
            "population_covered": pop_cov,
            "population_covered_raw": pop_cov_raw,
            "population_overlap_removed": pop_cov_overlap,
            "population_coverage_pct": round(100.0 * pop_cov / total_flagged_pop, 2) if total_flagged_pop > 0 else 0.0,
        })

    curve_ns = [5, 10, 15, 25, 40, 50, 75, 100, 150, 200]
    coverage_curve = []
    for n in curve_ns:
        pt: dict[str, float | int] = {"n": n}
        for bid, _, _ in basis_meta:
            sub_gap = float(ordered_by_basis[bid].head(n)["Program gap (PHP)"].fillna(0).sum())
            pt[bid] = round(100.0 * sub_gap / total_flagged_gap, 2) if total_flagged_gap > 0 else 0.0
        coverage_curve.append(pt)

    active_ordered = ordered_by_basis[q.basis]
    scope_df = active_ordered.head(q.capacity) if q.recovery_scope == "top_n" else active_ordered

    app_s = scope_df["Program appropriation (PHP)"].fillna(0.0)
    spent_s = scope_df["Program expenditure (PHP)"].fillna(0.0)
    target_spent_s = app_s * (q.target_utilization / 100.0)
    unlocked_s = (target_spent_s - spent_s).clip(lower=0.0)
    scope_df = scope_df.assign(
        unlocked_php=unlocked_s,
        target_spent_php=spent_s + unlocked_s,
        lift_pp=(q.target_utilization - scope_df["Latest %"].fillna(0.0)).clip(lower=0.0),
    )

    lifted_mask = scope_df["unlocked_php"] > 0
    reg_df = (
        scope_df.groupby("REGION", as_index=False)
        .agg(
            lgus=("case_id", "count"),
            current_gap_php=("Program gap (PHP)", "sum"),
            unlocked_php=("unlocked_php", "sum"),
        )
        .sort_values("unlocked_php", ascending=False)
    )

    top_preview = active_ordered.head(min(q.capacity, 25)).copy()
    p_app = top_preview["Program appropriation (PHP)"].fillna(0.0)
    p_spent = top_preview["Program expenditure (PHP)"].fillna(0.0)
    top_preview["unlocked_php"] = (p_app * (q.target_utilization / 100.0) - p_spent).clip(lower=0.0)
    top_queue_rows = records(
        top_preview[
            [
                "case_id",
                "REGION",
                "PROVINCE",
                "LGU NAME",
                "LGU TYPE",
                "Result",
                "scenario_meets",
                "Earlier %",
                "Latest %",
                "Program gap (PHP)",
                "Gap / ARI (%)",
                PER_RESIDENT[0],
                "population",
                "Program appropriation (PHP)",
                "Program expenditure (PHP)",
                "unlocked_php",
            ]
        ]
    )
    top_queue = [
        {"rank": idx, "triage_tier": triage_tier(row), **row}
        for idx, row in enumerate(top_queue_rows, 1)
    ]
    triage_counts = Counter(triage_tier(row) for row in records(flagged))

    dpwh_sim = app.state.flood_contracts.simulate_cutoffs(
        threshold_days=q.threshold_days,
        price_iqr_mult=q.price_iqr_mult,
        region=q.fc_region,
    )

    current_gap_scope = float(scope_df["Program gap (PHP)"].fillna(0.0).sum())
    unlocked_total = float(scope_df["unlocked_php"].sum())

    return {
        "params": q.model_dump(),
        "years": panels.periods,
        "regions": sorted(enriched["REGION"].dropna().unique().tolist()),
        "audit_capacity": {
            "assessable_count": int(len(valid)),
            "baseline_count": int(baseline_mask.sum()),
            "flagged_count": int(len(flagged)),
            "single_year_recovered_count": single_year_recovered_count,
            "flagged_gap_php": round(total_flagged_gap, 2),
            "flagged_population": total_flagged_pop,
            "flagged_population_raw": total_flagged_pop_raw,
            "double_counted_population": double_counted_pop,
            "triage_summary": dict(triage_counts),
            "basis_comparison": basis_comparison,
            "coverage_curve": coverage_curve,
            "top_queue": top_queue,
        },
        "utilization_recovery": {
            "scope": q.recovery_scope,
            "target_utilization": q.target_utilization,
            "lgus_in_scope": int(len(scope_df)),
            "lgus_lifted": int(lifted_mask.sum()),
            "current_spent_php": round(float(spent_s.sum()), 2),
            "projected_spent_php": round(float(scope_df["target_spent_php"].sum()), 2),
            "unlocked_php": round(unlocked_total, 2),
            "current_gap_php": round(current_gap_scope, 2),
            "remaining_gap_php": round(max(0.0, current_gap_scope - unlocked_total), 2),
            "avg_lift_pp": round(float(scope_df.loc[lifted_mask, "lift_pp"].mean()), 2)
            if lifted_mask.any()
            else 0.0,
            "regions": [
                {
                    "region": r["REGION"],
                    "lgus": int(r["lgus"]),
                    "current_gap_php": round(float(r["current_gap_php"] or 0.0), 2),
                    "unlocked_php": round(float(r["unlocked_php"] or 0.0), 2),
                }
                for r in reg_df.to_dict("records")
            ],
        },
        "dpwh_simulation": dpwh_sim,
    }


@app.get("/api/continuity")
def continuity(year: int = 2025, threshold: int = Query(default=50, ge=10, le=90)):
    panels = app.state.panels
    if year not in panels.periods:
        raise HTTPException(422, "Choose a published review period.")
    return shared_supplemental().continuity_screen(panels, year, threshold)


@app.get("/api/quarterly/status")
def api_quarterly_status():
    return quarterly_status()


@app.get("/api/quarterly/screen")
def api_quarterly_screen(
    year: int | None = None,
    quarter: int | None = Query(default=None, ge=1, le=4),
    region: str = "",
    benchmark_pct: int | None = Query(default=None, ge=5, le=100),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=10, le=100),
):
    path = configured_quarterly_path()
    if path is None:
        return {
            **quarterly_status(),
            "total": 0,
            "page": 1,
            "page_size": page_size,
            "summary": {
                "total_lgus": 0,
                "below_obligation_pace": 0,
                "below_disbursement_pace": 0,
                "cash_lag_cases": 0,
            },
            "rows": [],
        }
    return screen_quarterly(
        path,
        fiscal_year=year,
        quarter=quarter,
        region=region,
        benchmark_pct=benchmark_pct,
        page=page,
        page_size=page_size,
    )


@app.get("/api/aip")
def api_aip(year: int | None = None, lgu: str = "", region: str = ""):
    programs = load_aip_registry()
    if year is not None:
        programs = [p for p in programs if p["year"] == year]
    if region:
        programs = [p for p in programs if p["region"].casefold() == region.strip().casefold()]
    if lgu:
        needle = lgu.strip().casefold()
        programs = [p for p in programs if needle in p["lgu"].casefold()]
    return {
        "configured": bool(os.environ.get("TATAG_PONDO_AIP_PATH", "").strip()),
        "count": len(programs),
        "programs": programs,
    }


app.mount("/assets", StaticFiles(directory=DIST / "assets", check_dir=False), name="assets")


@app.get("/{route:path}", include_in_schema=False)
def workspace(route: str):
    if route.startswith("api/") or "." in route.rsplit("/", 1)[-1]:
        raise HTTPException(404)
    if not (DIST / "index.html").is_file():
        raise HTTPException(503, "Build the frontend before opening the workspace.")
    return FileResponse(DIST / "index.html")
