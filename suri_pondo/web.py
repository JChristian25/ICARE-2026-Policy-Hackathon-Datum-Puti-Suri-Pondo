"""Locally served Suri-Pondo policy review workspace."""
from contextlib import asynccontextmanager
import json
import os
from pathlib import Path
from typing import Annotated, Literal

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .budget_flow import router as budget_flow_router, shared_budget_flow
from .panels import AMOUNTS, CLEAR, GROUPS, KEY, MEETS, UNABLE, Panels, ratio
from .reviews import COUNCIL_ACTIONS, EVIDENCE_ITEMS, FINDING_CATEGORIES, Reviews

DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
PAGE_SIZE = 25


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.panels = Panels()
    app.state.budget_flow = shared_budget_flow()
    app.state.reviews = Reviews(os.environ.get("SURI_PONDO_DB", Path.home() / ".suri-pondo/reviews.sqlite3"))
    yield


app = FastAPI(title="Suri-Pondo", lifespan=lifespan)
app.include_router(budget_flow_router)


def records(frame):
    """Return JSON-compatible values while retaining the panel's original column names."""
    return frame.astype(object).where(frame.notna(), None).to_dict("records")


def page_of(frame, page):
    page = min(page, max(1, (len(frame) + PAGE_SIZE - 1) // PAGE_SIZE))
    start = (page - 1) * PAGE_SIZE
    return {"page": page, "page_size": PAGE_SIZE, "rows": records(frame.iloc[start:start + PAGE_SIZE])}


def csv_download(frame, name):
    return Response(frame.to_csv(index=False).encode("utf-8-sig"), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})


def review_progress_summary(statuses):
    counts = statuses.value_counts()
    total = int(len(statuses))
    awaiting = int(counts.get("Awaiting review", 0))
    return {
        "total": total,
        "awaiting": awaiting,
        "evidence_requested": int(counts.get("Evidence requested", 0)),
        "followup_assigned": int(counts.get("Follow-up assigned", 0)),
        "closed": int(counts.get("Closed", 0)),
        "actioned": total - awaiting,
    }


class AgendaQuery(BaseModel):
    year: int = 2024
    region: str = ""
    province: str = ""
    lgu_type: str = ""
    result: str = MEETS
    status: str = ""
    q: str = ""
    decline: bool = False
    sort: Literal["Program gap (PHP)", "Gap / ARI (%)", "LGU name"] = "Program gap (PHP)"
    page: int = Field(default=1, ge=1)


def agenda_data(q):
    panels = app.state.panels
    if q.year not in panels.periods:
        raise HTTPException(422, "Choose an adjacent review period from the published panel.")
    if q.result not in (MEETS, CLEAR, UNABLE, "All results", "All", ""):
        raise HTTPException(422, "Unknown screening result.")
    if q.status not in ("", "All", "All statuses", "Awaiting review", "Evidence requested", "Follow-up assigned", "Closed", "N/A"):
        raise HTTPException(422, "Unknown review status.")
    frame = panels.agendas[q.year].merge(app.state.reviews.current(), on="case_id", how="left", validate="one_to_one")
    frame["Review status"] = frame["Review status"].fillna(frame.Result.map({MEETS: "Awaiting review", CLEAR: "N/A", UNABLE: "N/A"}))
    frame["Demo"] = frame.Demo.map({1: "Illustrative demo"}).fillna("")
    options = {"years": panels.periods}
    for field, label, value in (("REGION", "regions", q.region), ("PROVINCE", "provinces", q.province),
                                ("LGU TYPE", "types", q.lgu_type)):
        options[label] = sorted(frame[field].unique().tolist())
        if value and value != "All":
            frame = frame[frame[field] == value]
    population = len(frame)
    counts = frame.Result.value_counts()
    unable = int(counts.get(UNABLE, 0))
    summary = {"assessable": population - unable, "meets": int(counts.get(MEETS, 0)), "unable": unable}
    decline_mask_all = (frame.Result == CLEAR) & frame["Latest %"].notna() & (frame["Latest %"] < 50)
    decline_count = int(decline_mask_all.sum())
    review_progress = review_progress_summary(frame.loc[frame.Result == MEETS, "Review status"])
    if q.decline:
        frame = frame[decline_mask_all]
    elif q.result in (MEETS, CLEAR, UNABLE):
        frame = frame[frame.Result == q.result]
    if q.status and q.status not in ("All", "All statuses"):
        frame = frame[frame["Review status"] == q.status]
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
        frame = frame.sort_values([q.sort, *KEY], ascending=[False, True, True, True, True], na_position="last")
    return frame, {
        "counts": summary,
        "population": population,
        "options": options,
        "review_progress": review_progress,
        "decline_count": decline_count,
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
    # Compare the original peso amounts so a rounded display rate cannot change eligibility.
    def within_scenario(key):
        for fy in (year - 1, year):
            filing, _ = panels.filing(fy, key)
            if filing[AMOUNTS[1]] * 100 >= filing[AMOUNTS[0]] * threshold:
                return False
        return True

    scenario = baseline if threshold == 50 else pd.Series(
        [within_scenario(key) for key in valid[KEY].itertuples(index=False, name=None)], index=valid.index
    )
    changes = valid.loc[scenario != baseline, [*KEY, "case_id", "Earlier %", "Latest %", "Program gap (PHP)"]]
    regions = []
    for region, rows in frame.groupby("REGION"):
        assessable = int(rows.Result.ne(UNABLE).sum())
        meets = int(rows.Result.eq(MEETS).sum())
        regions.append({"region": region, "assessable": assessable, "meets": meets,
                        "share": 100 * meets / assessable if assessable else None})
    regions.sort(key=lambda r: (r["share"] is None, -(r["share"] or 0), r["region"]))
    flagged_reviews = frame.loc[frame.Result.eq(MEETS), ["case_id"]].merge(
        app.state.reviews.current(), on="case_id", how="left", validate="one_to_one"
    )
    review_progress = review_progress_summary(flagged_reviews["Review status"].fillna("Awaiting review"))
    declines = frame.loc[
        frame.Result.eq(CLEAR) & frame["Latest %"].notna() & (frame["Latest %"] < 50)
    ].sort_values(["Program gap (PHP)", *KEY], ascending=[False, True, True, True, True], na_position="last")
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
    return {"years": panels.periods, "year": year, "threshold": threshold, "regions": regions,
            "assessable": len(valid), "unable": len(frame) - len(valid), "baseline": int(baseline.sum()),
            "gap": float(valid.loc[baseline, "Program gap (PHP)"].sum()),
            "scenario": int(scenario.sum()),
            "scenario_gap": float(valid.loc[scenario, "Program gap (PHP)"].sum()),
            "review_progress": review_progress,
            "pilot_summary": app.state.reviews.pilot_summary(year),
            "sharp_declines_count": int(len(declines)),
            "sharp_declines_gap": float(declines["Program gap (PHP)"].sum()),
            "sharp_declines_top": records(
                declines[[*KEY, "case_id", "Earlier %", "Latest %", "Program gap (PHP)", "Gap / ARI (%)"]].head(8)
            ),
            "spelling_splits": panels.splits[year],
            "trend": trend,
            "changes": records(changes.sort_values(["LGU NAME", "PROVINCE", "REGION", "LGU TYPE"]))}


@app.get("/api/search")
def search_lgus(q: str = "", year: int = 2024):
    panels = app.state.panels
    if year not in panels.periods:
        raise HTTPException(422, "Choose a published review period.")
    frame = panels.agendas[year].merge(app.state.reviews.current(), on="case_id", how="left", validate="one_to_one")
    frame["Review status"] = frame["Review status"].fillna(
        frame.Result.map({MEETS: "Awaiting review", CLEAR: "N/A", UNABLE: "N/A"})
    )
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
            "Earlier %", "Latest %", "Program gap (PHP)", "Review status"]
    return {"year": year, "items": records(matched[cols].head(15))}


@app.get("/api/agenda")
def agenda(q: Annotated[AgendaQuery, Query()]):
    frame, meta = agenda_data(q)
    return {**meta, **page_of(frame, q.page), "total": len(frame)}


@app.get("/api/agenda.csv")
def export_agenda(q: Annotated[AgendaQuery, Query()]):
    frame, _ = agenda_data(q)
    return csv_download(frame.drop(columns="case_id"), f"suri-pondo-agenda-{q.year}")


def locate(case_id):
    try:
        value = json.loads(case_id)
        if (not isinstance(value, list) or len(value) != 5 or type(value[0]) is not int
                or not all(isinstance(part, str) for part in value[1:])):
            raise ValueError
        year, *key = value
        frame = app.state.panels.agendas[year]
        canonical = json.dumps(value, ensure_ascii=False)
        selected = frame[frame.case_id.eq(canonical)]
        if selected.empty:
            raise ValueError
    except (ValueError, KeyError):
        raise HTTPException(404, "This LGU and review period could not be found.") from None
    return year, tuple(key), records(selected)[0]


def money(value):
    return "N/A" if value is None else f"₱{value:,.2f}"


def citations(dataset, year, key):
    return [f"FY{year} {dataset} · {row['source_file']} · Sheet {row['source_sheet']}"
            for row in app.state.panels.lookup(dataset, year, key)]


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
    is_sharp_decline = bool(
        result == CLEAR and selected["Latest %"] is not None and selected["Latest %"] < 50
    )
    spelling_match = next(
        (
            pair for pair in panels.splits[year]
            if selected["case_id"] in (pair["earlier_case_id"], pair["latest_case_id"])
        ),
        None,
    )
    question = selected["Reason"]
    request = ""
    if result == MEETS:
        question = (f"Which activities were scheduled under the FY{year} program appropriation of {money(budget)}, "
                    f"and what accounts for the {money(selected['Program gap (PHP)'])} gap from reported spending?")
        request = ("Request the annual work plan, activity status, outstanding obligations and carryover records. "
                   "Reconcile closing entries with the special trust fund ledger.")
    elif is_sharp_decline:
        question = (f"Program utilization fell from {selected['Earlier %']:.1f}% in FY{year - 1} to "
                    f"{selected['Latest %']:.1f}% in FY{year}, leaving a {money(selected['Program gap (PHP)'])} "
                    f"program gap. What explains this single-year decline?")
        request = ("Outside the two-year recurring rule, but eligible for council referral. Request the work plan, "
                   "procurement milestones, activity completion status, outstanding obligations and carryover ledger.")
    elif spelling_match:
        request = (f"Potential cross-year spelling variant detected: FY{year - 1} '{spelling_match['earlier_name']}' "
                   f"vs FY{year} '{spelling_match['latest_name']}'. Verify LGU identity and source workbooks before "
                   "excluding this filing from review.")
    income, status = panels.income(year, key)
    scaled = selected["Gap / ARI (%)"]
    share = "N/A" if scaled is None else f"{scaled:.2f}%"
    history = records(panels.history(key))
    prior = next((r for r in history if r["FY"] == year - 2), None)
    prior_text = "Outside source coverage" if prior is None else prior["LDRRMF"]
    if prior and prior["Program utilization (%)"] is not None:
        prior_text = f"{prior['Program utilization (%)']:.1f}%"
    return {"year": year, "key": key, "row": selected, "result": result, "reason": selected["Reason"],
            "is_sharp_decline": is_sharp_decline, "spelling_match": spelling_match,
            "question": question, "records": request, "figures": figures, "sources": sources, "notes": notes,
            "income_sources": citations("ARI", year, key), "history": history,
            "context": f"FY{year} annual regular income (ARI) · {money(income)}. Program gap as a share of ARI · {share}. {status}.",
            "prior_context": f"FY{year - 2} program utilization · {prior_text}"}


def brief_triage(year, case_id):
    frame = app.state.panels.agendas[year]
    flagged = frame[frame.Result.eq(MEETS)].merge(
        app.state.reviews.current(), on="case_id", how="left", validate="one_to_one"
    )
    flagged["Review status"] = flagged["Review status"].fillna("Awaiting review")
    flagged = flagged.sort_values(
        ["Program gap (PHP)", *KEY],
        ascending=[False, True, True, True, True],
        na_position="last",
    ).reset_index(drop=True)
    total_flagged = len(flagged)
    actioned_count = int(flagged["Review status"].ne("Awaiting review").sum())
    matches = flagged.index[flagged["case_id"] == case_id].tolist()
    if not matches:
        return {
            "position": None,
            "total_flagged": total_flagged,
            "actioned_count": actioned_count,
            "prev_id": None,
            "next_id": None,
            "next_awaiting_id": None,
        }
    idx = matches[0]
    prev_id = str(flagged.iloc[idx - 1]["case_id"]) if idx > 0 else None
    next_id = str(flagged.iloc[idx + 1]["case_id"]) if idx + 1 < total_flagged else None
    ordered = pd.concat([flagged.iloc[idx + 1:], flagged.iloc[:idx]], ignore_index=True)
    awaiting_rows = ordered[ordered["Review status"] == "Awaiting review"]
    next_awaiting_id = str(awaiting_rows.iloc[0]["case_id"]) if not awaiting_rows.empty else None
    return {
        "position": idx + 1,
        "total_flagged": total_flagged,
        "actioned_count": actioned_count,
        "prev_id": prev_id,
        "next_id": next_id,
        "next_awaiting_id": next_awaiting_id,
    }


@app.get("/api/brief")
def brief(id: str):
    year, key, selected = locate(id)
    return {
        **fiscal_brief(year, key, selected),
        "actions": records(app.state.reviews.history(selected["case_id"])),
        "triage": brief_triage(year, selected["case_id"]),
        "review_options": {
            "finding_categories": FINDING_CATEGORIES,
            "council_actions": COUNCIL_ACTIONS,
            "evidence_items": EVIDENCE_ITEMS,
        },
    }


@app.get("/api/history.csv")
def export_history(id: str):
    _, key, _ = locate(id)
    return csv_download(app.state.panels.history(key), "suri-pondo-filing-history")


class Decision(BaseModel):
    id: str
    token: str = Field(min_length=1)
    status: str
    office: str
    instruction: str = ""
    due: str | None = None
    rationale: str = ""
    evidence: str = ""
    demo: bool = False
    referral_basis: str = ""
    finding_category: str = ""
    council_action: str = ""
    evidence_checklist: list[str] = Field(default_factory=list)


@app.post("/api/reviews")
def save_review(decision: Decision):
    year, key, selected = locate(decision.id)
    data = fiscal_brief(year, key, selected)
    basis = decision.referral_basis.strip()
    if not basis:
        if selected["Result"] == MEETS:
            basis = "Recurring gap (<50% both years)"
        elif data["is_sharp_decline"]:
            basis = "Sharp decline (<50% latest year)"
        elif selected["Result"] == UNABLE:
            basis = "Filing discrepancy / spelling split"
        else:
            basis = "Manual council referral"
    snapshot = {"rule": "Program spending below 50% in both years", "referral_basis": basis,
                "figures": data["figures"], "sources": data["sources"] + data["income_sources"],
                "income_context": data["context"]}
    payload = decision.model_dump(exclude={"id"})
    payload["referral_basis"] = basis
    try:
        app.state.reviews.save(selected["case_id"], snapshot, **payload)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {"status": "saved"}


class SourceQuery(BaseModel):
    dataset: Literal["LDRRMF", "ARI"] = "LDRRMF"
    year: int | None = None
    region: str = ""
    search: str = ""
    page: int = Field(default=1, ge=1)


def source_data(q):
    source = app.state.panels.raw[q.dataset]
    frame = source
    if q.year is not None:
        frame = frame[frame.fiscal_year == q.year]
    if q.region and q.region != "All":
        frame = frame[frame.REGION == q.region]
    if q.search:
        frame = frame[frame["LGU NAME"].str.contains(q.search, case=False, regex=False, na=False)]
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
    return {"annual": app.state.panels.coverage, "periods": period_coverage()}


@app.get("/api/coverage.csv")
def export_coverage():
    return csv_download(pd.DataFrame(period_coverage()), "suri-pondo-coverage")


@app.get("/api/all-periods.csv")
def export_all_periods():
    return csv_download(pd.concat(app.state.panels.agendas.values()).drop(columns="case_id"), "suri-pondo-all-periods")


app.mount("/assets", StaticFiles(directory=DIST / "assets", check_dir=False), name="assets")


@app.get("/{route:path}", include_in_schema=False)
def workspace(route: str):
    if route.startswith("api/") or "." in route.rsplit("/", 1)[-1]:
        raise HTTPException(404)
    if not (DIST / "index.html").is_file():
        raise HTTPException(503, "Build the frontend before opening the workspace.")
    return FileResponse(DIST / "index.html")
