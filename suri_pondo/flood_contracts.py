"""Historical FY2021-2024 flood-control contract verification module (read-only)."""
from datetime import date
from functools import cached_property, lru_cache
from pathlib import Path
from typing import Annotated, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from .supplemental import prompts, shared_supplemental

BASE = Path(__file__).resolve().parents[1]
FLOOD_FILE = BASE / "data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet"
DPWH_FILE = BASE / "data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet"
DPWH_SNAPSHOT_DATE = "2025-11-29"
DEFAULT_THRESHOLD_DAYS = 90
MIN_PRICE_PEERS = 30
PILOT_YEARS = (2021, 2024)
PILOT_OFFICE = "Capiz 2nd District Engineering Office"
PILOT_CONTRACT_ID = "22GP0062"
PAGE_SIZE = 25

DPWH_COLUMNS = [
    "contract_id",
    "fiscal_year",
    "status",
    "program_name",
    "source_of_funds",
    "category_raw",
    "description",
    "region",
    "deo_name",
    "province_norm",
    "contractor_name",
    "pcab_license_no",
    "is_joint_venture",
    "budget_php",
    "amount_paid_php",
    "progress_pct",
    "start_date",
    "completion_date",
    "duration_days",
    "latitude",
    "longitude",
    "has_valid_coords",
    "has_satellite_image",
    "report_count",
]


class FloodQuery(BaseModel):
    threshold_days: int = Field(default=DEFAULT_THRESHOLD_DAYS, ge=15, le=365)
    region: str = ""
    office: str = ""
    year: int | None = None
    typeof_work: str = ""
    reason: Literal["flagged", "both", "schedule", "price", "unassessable", "all"] = "flagged"
    q: str = Field(default="", max_length=120)
    sort: Literal["variance_days", "award_ratio", "contract_cost", "contract_id"] = "variance_days"
    page: int = Field(default=1, ge=1)


def _py(value):
    """Convert numpy/pandas scalars and missing values to clean JSON-safe primitives."""
    if value is None:
        return None
    if isinstance(value, (float, np.floating)):
        if pd.isna(value):
            return None
        return float(value)
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, pd.Timestamp):
        return None if pd.isna(value) else value.strftime("%Y-%m-%d")
    if isinstance(value, date):
        return value.isoformat()
    if pd.isna(value):
        return None
    return value


def _df_records(frame: pd.DataFrame) -> list[dict]:
    if frame.empty:
        return []
    clean = frame.astype(object).where(frame.notna(), None)
    return [{k: _py(v) for k, v in row.items()} for row in clean.to_dict("records")]


def _check_availability(row: dict, check: str) -> dict:
    if row[f"{check}_eligible"]:
        return {"flagged": bool(row[f"{check}_review"]), "status": "eligible", "reason": None}
    return {"flagged": None, "status": "unavailable", "reason": row[f"{check}_ineligible_reason"]}


def _contract_availability(row: dict, dpwh_rows: int) -> dict:
    return {
        "payment": {
            "value_php": None, "status": "source_unusable", "reason_code": "DPWH_PAID_ALL_ZERO",
            "label": "Payment data unavailable",
            "detail": (f"This DPWH snapshot provides no usable payment amounts "
                       f"(raw amount_paid_php is unpopulated across all {dpwh_rows:,} rows)."),
        },
        "schedule_check": _check_availability(row, "schedule"),
        "price_check": _check_availability(row, "price"),
    }


def _csv_response(frame: pd.DataFrame, filename: str) -> Response:
    return Response(
        frame.to_csv(index=False).encode("utf-8-sig"),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}.csv"'},
    )


def _classify_signal(schedule_review: bool, price_review: bool, schedule_eligible: bool, price_eligible: bool) -> str:
    if schedule_review and price_review:
        return "Both rules"
    if schedule_review:
        return "Schedule variance"
    if price_review:
        return "Price outlier"
    if not schedule_eligible or not price_eligible:
        return "Unable to assess"
    return "Outside rule"


def _schedule_exclusion(status, started, target, finished, snap) -> str:
    if pd.isna(status):
        return "No matching DPWH contract record found"
    if status != "Completed":
        return f"DPWH status is '{status}'; retrospective completion variance applies to Completed contracts"
    if pd.isna(started) or pd.isna(target) or pd.isna(finished) or pd.isna(snap):
        return "Missing parseable start, original target, or actual completion date in flood extract"
    if started > target:
        return "Original target date precedes recorded start date in flood extract"
    if finished < started or finished > snap:
        return "Recorded actual completion falls outside start-to-snapshot window"
    return "Schedule comparison unavailable"


def _price_exclusion(source_rows: int, abc, contract_cost, typeof_work: str, peer_count, upper_fence) -> str:
    if source_rows > 1:
        return (
            f"Multi-component contract ({source_rows} flood source rows across the full extract); "
            "excluded from single-row award-to-ABC comparison"
        )
    if pd.isna(abc) or pd.isna(contract_cost) or float(abc) <= 0 or float(contract_cost) <= 0:
        return "Missing or non-positive ABC or recorded contract cost"
    peers_int = 0 if pd.isna(peer_count) else int(peer_count)
    if peers_int < MIN_PRICE_PEERS:
        return (
            f"Insufficient peer group for '{typeof_work}' ({peers_int} eligible contracts; "
            f"minimum {MIN_PRICE_PEERS} required)"
        )
    if pd.isna(upper_fence):
        return f"Zero interquartile spread for '{typeof_work}'; Tukey outlier cutoff unavailable"
    return "Price comparison unavailable"


class FloodContracts:
    """Reproducible read-only screening across BetterGov Flood Control x DPWH contracts."""

    def __init__(self, flood_file: Path = FLOOD_FILE, dpwh_file: Path = DPWH_FILE):
        self.flood_file = flood_file
        self.dpwh_file = dpwh_file

    @cached_property
    def _dataset(self) -> dict:
        fc = pd.read_parquet(self.flood_file)
        dpwh = pd.read_parquet(self.dpwh_file, columns=DPWH_COLUMNS)

        # Count flood rows per contract across the FULL extract before pilot filtering,
        # matching analysis/flood_contract_review.sql exactly.
        fc = fc.copy()
        fc["source_rows"] = fc.groupby("contract_id")["contract_id"].transform("count")

        all_target = pd.to_datetime(fc["completion_date_original"], errors="coerce")
        all_finished = pd.to_datetime(fc["completion_date_actual"], errors="coerce")
        all_snap = pd.to_datetime(fc["edit_date"], errors="coerce")
        one_day_diff_rows = int(((all_finished - all_target).dt.days == 1).sum())
        flood_snapshot_date = (
            all_snap.max().strftime("%Y-%m-%d") if pd.notna(all_snap.max()) else "2025-08-04"
        )

        candidates = dpwh[dpwh["contract_id"].notna() & dpwh["contract_id"].isin(fc["contract_id"])]
        duplicate = candidates["contract_id"].duplicated(keep=False)
        ambiguous_ids = set(candidates.loc[duplicate, "contract_id"])
        dpwh_sub = candidates.loc[~duplicate]
        merged = fc.merge(dpwh_sub, on="contract_id", how="left", suffixes=("", "_dpwh"),
                          validate="many_to_one")

        pilot = merged[merged["fiscal_year"].between(PILOT_YEARS[0], PILOT_YEARS[1])].copy()
        started = pd.to_datetime(pilot["start_date"], format="%m/%d/%Y", errors="coerce")
        target = pd.to_datetime(pilot["completion_date_original"], errors="coerce")
        finished = pd.to_datetime(pilot["completion_date_actual"], errors="coerce")
        snap = pd.to_datetime(pilot["edit_date"], errors="coerce")

        pilot["start_date_iso"] = started.dt.strftime("%Y-%m-%d")
        pilot["target_date_iso"] = target.dt.strftime("%Y-%m-%d")
        pilot["actual_date_iso"] = finished.dt.strftime("%Y-%m-%d")
        pilot["snapshot_date_iso"] = snap.dt.strftime("%Y-%m-%d")

        sched_ok = (
            pilot["status"].eq("Completed").fillna(False)
            & started.notna()
            & target.notna()
            & finished.notna()
            & snap.notna()
            & (started <= target)
            & (finished >= started)
            & (finished <= snap)
        )
        pilot["variance_days"] = np.where(sched_ok, (finished - target).dt.days, np.nan)

        price_ok = (
            pilot["status"].notna()
            & (pilot["source_rows"] == 1)
            & (pilot["abc"] > 0)
            & (pilot["contract_cost"] > 0)
        )
        pilot["award_ratio"] = np.where(price_ok, pilot["contract_cost"] / pilot["abc"], np.nan)

        peers = (
            pilot.dropna(subset=["award_ratio"])
            .groupby("typeof_work", sort=False)["award_ratio"]
            .agg(
                peer_contracts="count",
                peer_q1=lambda s: s.quantile(0.25),
                peer_q3=lambda s: s.quantile(0.75),
            )
            .reset_index()
        )
        peers["upper_fence"] = np.where(
            (peers["peer_contracts"] >= MIN_PRICE_PEERS) & (peers["peer_q3"] > peers["peer_q1"]),
            peers["peer_q3"] + 1.5 * (peers["peer_q3"] - peers["peer_q1"]),
            np.nan,
        )
        pilot = pilot.merge(peers, on="typeof_work", how="left")
        pilot.loc[pilot["award_ratio"].isna(), ["peer_contracts", "peer_q1", "peer_q3", "upper_fence"]] = np.nan
        pilot["price_flag_row"] = (
            pilot["award_ratio"].notna()
            & pilot["upper_fence"].notna()
            & (pilot["award_ratio"] >= pilot["upper_fence"])
        )

        # Representative row per contract matches SQL FIRST(global_id ORDER BY variance_days DESC NULLS LAST, global_id)
        pilot_sorted = pilot.sort_values(
            ["contract_id", "variance_days", "global_id"],
            ascending=[True, False, True],
            na_position="last",
        )
        rep = pilot_sorted.drop_duplicates(subset=["contract_id"], keep="first").set_index("contract_id")
        grouped = pilot_sorted.groupby("contract_id", sort=True)
        costs = grouped["contract_cost"]

        agg = pd.DataFrame(
            {
                "first_pilot_year": grouped["fiscal_year"].min(),
                "last_pilot_year": grouped["fiscal_year"].max(),
                "pilot_source_rows": grouped["global_id"].count(),
                "contract_cost": costs.sum().where(costs.count() == grouped.size()).round(2),
                "usable_schedule_rows": grouped["variance_days"].count(),
                "max_variance_days": grouped["variance_days"].max(),
                "award_to_abc": grouped["award_ratio"].max(),
                "peer_fence": grouped["upper_fence"].max(),
                "peer_q1": grouped["peer_q1"].max(),
                "peer_q3": grouped["peer_q3"].max(),
                "price_peer_count": grouped["peer_contracts"].max(),
                "price_review": grouped["price_flag_row"].any(),
            }
        )

        keep_rep_cols = [
            "fiscal_year",
            "region",
            "province",
            "municipality",
            "implementing_office",
            "typeof_work",
            "project_id",
            "project_description",
            "contractor",
            "source_of_funds",
            "program_name",
            "category_raw",
            "status",
            "progress_pct",
            "amount_paid_php",
            "budget_php",
            "abc",
            "start_date",
            "start_date_iso",
            "target_date_iso",
            "actual_date_iso",
            "snapshot_date_iso",
            "latitude_dpwh",
            "longitude_dpwh",
            "has_valid_coords",
            "has_valid_coords_dpwh",
            "has_satellite_image",
            "pcab_license_no",
            "is_joint_venture",
            "source_rows",
            "global_id",
        ]
        contracts = agg.join(rep[keep_rep_cols], how="left").reset_index()
        contracts["schedule_eligible"] = contracts["usable_schedule_rows"] > 0
        contracts["schedule_source_id"] = np.where(
            contracts["schedule_eligible"], contracts["global_id"], None
        )
        contracts["price_eligible"] = (
            contracts["award_to_abc"].notna() & contracts["peer_fence"].notna()
        )
        contracts["latitude"] = contracts["latitude_dpwh"]
        contracts["longitude"] = contracts["longitude_dpwh"]

        # Precompute exclusion explanations once so runtime filtering stays vectorized.
        sched_ineligible_ids = set(contracts.loc[~contracts["schedule_eligible"], "contract_id"])
        sched_reasons = {}
        if sched_ineligible_ids:
            sub = pilot_sorted[pilot_sorted["contract_id"].isin(sched_ineligible_ids)].drop_duplicates("contract_id")
            for row in sub.itertuples():
                sched_reasons[row.contract_id] = _schedule_exclusion(
                    row.status,
                    pd.to_datetime(row.start_date, format="%m/%d/%Y", errors="coerce"),
                    pd.to_datetime(row.target_date_iso, errors="coerce"),
                    pd.to_datetime(row.actual_date_iso, errors="coerce"),
                    pd.to_datetime(row.snapshot_date_iso, errors="coerce"),
                )
        contracts["schedule_ineligible_reason"] = contracts["contract_id"].map(sched_reasons)

        # Vectorized lookup on price exclusions using the peers map (including <30 peer groups).
        raw_peers = peers.set_index("typeof_work")["peer_contracts"].to_dict()
        price_reasons = {}
        for row in contracts.loc[~contracts["price_eligible"], [
            "contract_id",
            "source_rows",
            "abc",
            "contract_cost",
            "typeof_work",
            "peer_fence",
        ]].itertuples(index=False):
            price_reasons[row.contract_id] = _price_exclusion(
                int(row.source_rows),
                row.abc,
                row.contract_cost,
                str(row.typeof_work or ""),
                raw_peers.get(row.typeof_work, 0),
                row.peer_fence,
            )
        contracts["price_ineligible_reason"] = contracts["contract_id"].map(price_reasons)
        ambiguous = contracts["contract_id"].isin(ambiguous_ids)
        missing_status = contracts["status"].isna()
        for column in ("schedule_ineligible_reason", "price_ineligible_reason"):
            contracts[column] = contracts[column].astype("string")
            contracts.loc[missing_status, column] = "Missing DPWH contract record or status"
            contracts.loc[ambiguous, column] = "Multiple DPWH records for this contract ID"
        work_types = pilot[["contract_id", "typeof_work"]].dropna().drop_duplicates()
        labels = work_types.sort_values("typeof_work").groupby("contract_id")["typeof_work"].agg(" / ".join)
        contracts["typeof_work"] = contracts["contract_id"].map(labels)

        # Component index for fast O(1) dossier lookup.
        comp_cols = [
            "contract_id",
            "global_id",
            "project_id",
            "project_component_id",
            "project_component_description",
            "typeof_work",
            "fiscal_year",
            "start_date_iso",
            "target_date_iso",
            "actual_date_iso",
            "snapshot_date_iso",
            "variance_days",
            "abc",
            "contract_cost",
            "implementing_office",
            "has_valid_coords",
        ]
        comp_records = _df_records(pilot_sorted[comp_cols])
        components_by_id: dict[str, list[dict]] = {}
        for rec in comp_records:
            cid = rec.pop("contract_id")
            components_by_id.setdefault(cid, []).append(rec)

        first_rows = contracts.loc[~missing_status]
        price_excl_multi = int((first_rows["source_rows"] > 1).sum())
        price_excl_amt = int(
            ((first_rows["source_rows"] == 1) & ~((first_rows["abc"] > 0) & (first_rows["contract_cost"] > 0))).sum()
        )
        price_excl_peers = int(
            (
                ~first_rows["price_eligible"]
                & (first_rows["source_rows"] == 1)
                & (first_rows["abc"] > 0)
                & (first_rows["contract_cost"] > 0)
            ).sum()
        )

        portfolio_audit = {
            "flood_rows": int(len(fc)),
            "distinct_contracts": int(fc["contract_id"].nunique()),
            "pilot_rows": int(len(pilot)),
            "pilot_contracts": int(len(contracts)),
            "pilot_years": f"FY{PILOT_YEARS[0]}–FY{PILOT_YEARS[1]}",
            "dpwh_total_rows": int(len(dpwh)),
            "dpwh_nonzero_paid": int((dpwh["amount_paid_php"].fillna(0) != 0).sum()),
            "dpwh_matched_contracts": int(dpwh_sub["contract_id"].nunique()),
            "dpwh_ambiguous_ids": sorted(ambiguous_ids),
            "flood_valid_coords": int(fc["has_valid_coords"].fillna(0).sum()),
            "dpwh_valid_coords": int(dpwh_sub["has_valid_coords"].fillna(0).sum()),
            "flood_snapshot_date": flood_snapshot_date,
            "dpwh_snapshot_date": DPWH_SNAPSHOT_DATE,
            "one_day_diff_rows": one_day_diff_rows,
            "schedule_exclusions": int((~contracts["schedule_eligible"]).sum()),
            "price_exclusions": {
                "unresolved_dpwh": int(missing_status.sum()),
                "multi_source_rows": price_excl_multi,
                "invalid_amounts": price_excl_amt,
                "insufficient_peers_or_spread": price_excl_peers,
            },
        }

        return {
            "contracts": contracts,
            "components_by_id": components_by_id,
            "work_types": work_types,
            "portfolio_audit": portfolio_audit,
            "all_regions": sorted(contracts["region"].dropna().unique().tolist()),
            "all_offices": sorted(contracts["implementing_office"].dropna().unique().tolist()),
            "all_years": sorted(int(y) for y in contracts["fiscal_year"].dropna().unique()),
        }

    @property
    def contracts(self) -> pd.DataFrame:
        return self._dataset["contracts"]

    @property
    def portfolio_audit(self) -> dict:
        return self._dataset["portfolio_audit"]

    def _with_flags(self, frame: pd.DataFrame, threshold_days: int) -> pd.DataFrame:
        out = frame.copy()
        sched_flag = out["schedule_eligible"] & (out["max_variance_days"] > threshold_days)
        price_flag = out["price_review"]
        out["schedule_review"] = sched_flag
        out["flagged_any"] = sched_flag | price_flag
        out["flagged_both"] = sched_flag & price_flag
        return out

    def _summary(self, scoped: pd.DataFrame, threshold_days: int) -> dict:
        sched_flag = scoped["schedule_eligible"] & (scoped["max_variance_days"] > threshold_days)
        price_flag = scoped["price_review"]
        flagged_any = sched_flag | price_flag
        flagged_both = sched_flag & price_flag
        sched_elig = scoped["schedule_eligible"]
        price_elig = scoped["price_eligible"]
        both_assessed = sched_elig & price_elig
        cohort = {
            "schedule_only": int((sched_flag & ~price_flag).sum()),
            "price_only": int((~sched_flag & price_flag).sum()),
            "both": int(flagged_both.sum()),
            "unassessable_only": int((~flagged_any & ~both_assessed).sum()),
            "assessed_outside_rules": int((~flagged_any & both_assessed).sum()),
            "total_contracts": len(scoped),
        }
        return {
            "total_contracts": cohort["total_contracts"],
            "cohort_breakdown": cohort,
            "schedule_eligible": int(sched_elig.sum()),
            "schedule_flagged": int(sched_flag.sum()),
            "schedule_unassessable": int((~sched_elig).sum()),
            "price_eligible": int(price_elig.sum()),
            "price_flagged": int(price_flag.sum()),
            "price_unassessable": int((~price_elig).sum()),
            "flagged_any": int(flagged_any.sum()),
            "flagged_both": cohort["both"],
            "flagged_schedule_only": cohort["schedule_only"],
            "flagged_price_only": cohort["price_only"],
            "has_unassessable": int((~both_assessed).sum()),
            "one_day_contracts": int((scoped["max_variance_days"] == 1).sum()),
            "total_flagged_cost": _py(scoped.loc[flagged_any, "contract_cost"].sum(skipna=False).round(2)),
            "threshold_sensitivity": [
                {
                    "days": days,
                    "schedule_flagged": int((sched_elig & (scoped["max_variance_days"] > days)).sum()),
                    "flagged_any": int(((sched_elig & (scoped["max_variance_days"] > days)) | price_flag).sum()),
                }
                for days in (30, 60, 90)
            ],
        }

    def matching(self, q: FloodQuery) -> tuple[pd.DataFrame, dict]:
        ds = self._dataset
        frame = ds["contracts"]
        region_filtered = frame[frame["region"] == q.region] if q.region else frame
        offices = sorted(region_filtered["implementing_office"].dropna().unique().tolist())

        scoped = region_filtered
        if q.office:
            scoped = scoped[scoped["implementing_office"] == q.office]
        if q.year is not None:
            scoped = scoped[scoped["fiscal_year"] == q.year]
        memberships = ds["work_types"]
        memberships = memberships[memberships["contract_id"].isin(scoped["contract_id"])]
        work_types = sorted(memberships["typeof_work"].unique().tolist())
        if q.typeof_work:
            matching_ids = memberships.loc[memberships["typeof_work"].eq(q.typeof_work), "contract_id"]
            scoped = scoped[scoped["contract_id"].isin(matching_ids)]

        scoped = self._with_flags(scoped, q.threshold_days)
        summary = self._summary(scoped, q.threshold_days)

        filtered = scoped
        if q.reason == "flagged":
            filtered = filtered[filtered["flagged_any"]]
        elif q.reason == "both":
            filtered = filtered[filtered["flagged_both"]]
        elif q.reason == "schedule":
            filtered = filtered[filtered["schedule_review"]]
        elif q.reason == "price":
            filtered = filtered[filtered["price_review"]]
        elif q.reason == "unassessable":
            filtered = filtered[~filtered["schedule_eligible"] | ~filtered["price_eligible"]]

        needle = q.q.strip()
        if needle:
            mask = pd.Series(False, index=filtered.index)
            for col in (
                "contract_id",
                "project_description",
                "municipality",
                "province",
                "implementing_office",
                "contractor",
            ):
                mask = mask | filtered[col].fillna("").str.contains(needle, case=False, regex=False)
            filtered = filtered[mask]

        if q.sort == "award_ratio":
            filtered = filtered.sort_values(
                ["award_to_abc", "max_variance_days", "contract_id"],
                ascending=[False, False, True],
                na_position="last",
            )
        elif q.sort == "contract_cost":
            filtered = filtered.sort_values(
                ["contract_cost", "max_variance_days", "contract_id"],
                ascending=[False, False, True],
                na_position="last",
            )
        elif q.sort == "contract_id":
            filtered = filtered.sort_values(["contract_id"], ascending=[True])
        else:
            filtered = filtered.sort_values(
                ["max_variance_days", "award_to_abc", "contract_id"],
                ascending=[False, False, True],
                na_position="last",
            )

        filtered = filtered.copy()
        filtered["signal"] = [
            _classify_signal(bool(sr), bool(pr), bool(se), bool(pe))
            for sr, pr, se, pe in zip(
                filtered["schedule_review"],
                filtered["price_review"],
                filtered["schedule_eligible"],
                filtered["price_eligible"],
            )
        ]

        pilot_df = self._with_flags(
            frame[frame["implementing_office"] == PILOT_OFFICE], q.threshold_days
        )
        pilot_flagged = pilot_df[pilot_df["flagged_any"]].sort_values("contract_id")
        pilot_highlight = {
            "office": PILOT_OFFICE,
            "total_contracts": int(len(pilot_df)),
            "flagged_contracts": int(len(pilot_flagged)),
            "flagged_ids": pilot_flagged["contract_id"].tolist(),
            "demo_contract_id": PILOT_CONTRACT_ID,
        }

        options = {
            "regions": ds["all_regions"],
            "offices": offices,
            "years": ds["all_years"],
            "work_types": work_types,
            "thresholds": [30, 60, 90],
        }
        return filtered, {
            "threshold_days": q.threshold_days,
            "summary": summary,
            "portfolio_audit": ds["portfolio_audit"],
            "pilot_highlight": pilot_highlight,
            "options": options,
        }

    def list_payload(self, q: FloodQuery) -> dict:
        filtered, meta = self.matching(q)
        total = int(len(filtered))
        page = min(q.page, max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE))
        start = (page - 1) * PAGE_SIZE
        cols = [
            "contract_id",
            "fiscal_year",
            "region",
            "province",
            "municipality",
            "implementing_office",
            "typeof_work",
            "project_description",
            "contractor",
            "status",
            "abc",
            "contract_cost",
            "max_variance_days",
            "schedule_eligible",
            "schedule_review",
            "schedule_ineligible_reason",
            "award_to_abc",
            "peer_fence",
            "price_peer_count",
            "price_eligible",
            "price_review",
            "price_ineligible_reason",
            "flagged_any",
            "flagged_both",
            "signal",
        ]
        rows = _df_records(filtered.iloc[start : start + PAGE_SIZE][cols])
        dpwh_rows = meta["portfolio_audit"]["dpwh_total_rows"]
        return {
            **meta,
            "total": total,
            "page": page,
            "page_size": PAGE_SIZE,
            "rows": [row | _contract_availability(row, dpwh_rows) for row in rows],
            "cross_source_summary": shared_supplemental().cross_source_summary(filtered["contract_id"]),
        }

    def export_frame(self, q: FloodQuery) -> pd.DataFrame:
        filtered, _ = self.matching(q)
        out = pd.DataFrame(
            {
                "Contract ID": filtered["contract_id"],
                "Fiscal year": filtered["fiscal_year"],
                "Region": filtered["region"],
                "Province": filtered["province"],
                "Municipality": filtered["municipality"],
                "Implementing office": filtered["implementing_office"],
                "Work type": filtered["typeof_work"],
                "Project description": filtered["project_description"],
                "Contractor": filtered["contractor"],
                "DPWH status": filtered["status"],
                "Screening signal": filtered["signal"],
                "ABC (PHP)": filtered["abc"].round(2),
                "Contract cost (PHP)": filtered["contract_cost"].round(2),
                "Max variance (days)": filtered["max_variance_days"].astype("Int64"),
                f"Schedule review (>{q.threshold_days}d)": filtered["schedule_review"].astype("boolean").where(filtered["schedule_eligible"]),
                "Schedule eligible": filtered["schedule_eligible"],
                "Schedule exclusion": filtered["schedule_ineligible_reason"],
                "Award / ABC (%)": (filtered["award_to_abc"] * 100).round(2),
                "Peer cutoff (%)": (filtered["peer_fence"] * 100).round(2),
                "Peer count": filtered["price_peer_count"].astype("Int64"),
                "Price review": filtered["price_review"].astype("boolean").where(filtered["price_eligible"]),
                "Price eligible": filtered["price_eligible"],
                "Price exclusion": filtered["price_ineligible_reason"],
                "Schedule source ID": filtered["schedule_source_id"],
                "DPWH latitude": filtered["latitude"],
                "DPWH longitude": filtered["longitude"],
            }
        )
        return out

    def dossier(self, contract_id: str, threshold_days: int = DEFAULT_THRESHOLD_DAYS) -> dict:
        needle = contract_id.strip().upper()
        matched = self.contracts[self.contracts["contract_id"].str.upper() == needle]
        if matched.empty:
            raise HTTPException(404, "This flood-control contract could not be found in the FY2021–FY2024 pilot extract.")

        row_df = self._with_flags(matched, threshold_days)
        row = _df_records(row_df)[0]
        cid = row["contract_id"]
        sched_flag = bool(row["schedule_review"])
        price_flag = bool(row["price_review"])
        sched_elig = bool(row["schedule_eligible"])
        price_elig = bool(row["price_eligible"])
        signal = _classify_signal(sched_flag, price_flag, sched_elig, price_elig)

        office = row["implementing_office"]
        office_df = self._with_flags(
            self.contracts[self.contracts["implementing_office"] == office], threshold_days
        ).sort_values(
            ["flagged_any", "max_variance_days", "award_to_abc", "contract_id"],
            ascending=[False, False, False, True],
            na_position="last",
        )
        office_flagged = office_df[office_df["flagged_any"]]
        flagged_ids = office_flagged["contract_id"].tolist()
        position = flagged_ids.index(cid) + 1 if cid in flagged_ids else None

        review_questions: list[str] = []
        requested_records: list[str] = []
        if sched_flag:
            review_questions.append(
                f"Recorded completion ({row['actual_date_iso']}) occurred {int(row['max_variance_days'])} days "
                f"after original target ({row['target_date_iso']}), exceeding the {threshold_days}-day desk-review cutoff. "
                "Do approved time extensions or suspension orders account for this variance?"
            )
            requested_records.extend(
                [
                    "Certificate of Completion / Acceptance and statement of work accomplished",
                    "Approved Time Extension(s), Suspension Orders, or Resume Orders (e.g., DPWH DO 166, s. 2024 applicability check)",
                ]
            )
        if price_flag:
            price_question = (
                "What explains a recorded contract cost above the posted Approved Budget for the Contract?"
                if row["award_to_abc"] > 1.0
                else "What contract scope or award terms explain the high ratio relative to peer contracts?"
            )
            review_questions.append(
                f"Recorded award-to-ABC ratio ({row['award_to_abc'] * 100:.2f}%) meets or exceeds the "
                f"{row['typeof_work']} peer cutoff ({row['peer_fence'] * 100:.2f}% across {int(row['price_peer_count']):,} contracts). "
                f"{price_question}"
            )
            requested_records.extend(
                [
                    "Approved Budget for the Contract (ABC) breakdown for the exact contract scope",
                    "Notice of Award, signed Contract Agreement, and any approved variation or price-escalation orders",
                ]
            )
        if not review_questions:
            if not sched_elig or not price_elig:
                review_questions.append(
                    "One or more automated screening checks cannot be computed cleanly from the historical extract. "
                    "Verify missing dates, multi-component rows, or peer-group context in the primary project file."
                )
            else:
                review_questions.append(
                    f"Within the {threshold_days}-day schedule cutoff and peer price cutoff. Retain baseline contract records for routine sampling."
                )
            requested_records.append("Project accomplishment report and complete contract profile from the District Engineering Office")

        components = self._dataset["components_by_id"].get(cid, [])
        audit = self._dataset["portfolio_audit"]

        cross_source = shared_supplemental().cross_source_context(cid)
        snapshot_questions = (
            ["Which dated accomplishment report supports the status and progress in the newer DPWH snapshot?"]
            if cross_source["status"] == "matched" else []
        )
        return {
            **_contract_availability(row, audit["dpwh_total_rows"]),
            "cross_source_context": cross_source,
            "structured_questions": prompts("contract-question", "Contract review", review_questions)
            + prompts("snapshot-question", "DPWH snapshot", snapshot_questions),
            "structured_requests": prompts("contract-record", "Contract records", requested_records),
            "threshold_days": threshold_days,
            "signal": signal,
            "contract": {
                **row,
                "signal": signal,
            },
            "schedule": {
                "eligible": sched_elig,
                "flagged": sched_flag,
                "threshold_days": threshold_days,
                "start_date": row["start_date_iso"] or row["start_date"],
                "target_date": row["target_date_iso"],
                "actual_date": row["actual_date_iso"],
                "snapshot_date": row["snapshot_date_iso"],
                "max_variance_days": row["max_variance_days"],
                "usable_component_rows": row["usable_schedule_rows"],
                "source_global_id": row["schedule_source_id"],
                "ineligible_reason": row["schedule_ineligible_reason"],
            },
            "price": {
                "eligible": price_elig,
                "flagged": price_flag,
                "abc": row["abc"],
                "contract_cost": row["contract_cost"],
                "award_ratio_pct": None if row["award_to_abc"] is None else row["award_to_abc"] * 100,
                "peer_fence_pct": None if row["peer_fence"] is None else row["peer_fence"] * 100,
                "peer_q1_pct": None if row["peer_q1"] is None else row["peer_q1"] * 100,
                "peer_q3_pct": None if row["peer_q3"] is None else row["peer_q3"] * 100,
                "peer_count": row["price_peer_count"],
                "typeof_work": row["typeof_work"],
                "ineligible_reason": row["price_ineligible_reason"],
            },
            "components": components,
            "review_questions": review_questions,
            "requested_records": requested_records,
            "office_context": {
                "office": office,
                "total_contracts": int(len(office_df)),
                "flagged_contracts": int(len(office_flagged)),
                "position": position,
                "prev_flagged_id": flagged_ids[position - 2] if position and position > 1 else None,
                "next_flagged_id": flagged_ids[position] if position and position < len(flagged_ids) else None,
            },
            "citations": [
                f"Flood-control component extract · data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet (edited {audit['flood_snapshot_date']})",
                f"DPWH contract snapshot · data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet (snapshot {audit['dpwh_snapshot_date']})",
                f"Join key · contract_id={cid} ({row['source_rows']} flood row(s) in full extract; {row['pilot_source_rows']} in FY2021–FY2024)",
            ],
            "caveats": [
                "National DPWH infrastructure contract (GAA / Regular Infra) — separate financial stream from local LGU LDRRMF funds and NTA allotments.",
                f"Historical snapshots only (Flood Control edited {audit['flood_snapshot_date']}; DPWH snapshot {audit['dpwh_snapshot_date']}); cannot establish December 2026 field condition without updated records.",
                f"Payment data unavailable: this DPWH snapshot provides no usable payment amounts across "
                f"{audit['dpwh_total_rows']:,} rows. Verify payments against primary disbursement records.",
                "Screening flags identify documentary review priorities; they do not establish unauthorized delay, contractor fault, or procurement irregularities.",
            ],
            "portfolio_audit": audit,
        }


@lru_cache(maxsize=1)
def shared_flood_contracts() -> FloodContracts:
    return FloodContracts()


router = APIRouter(prefix="/api/flood-contracts", tags=["flood-contracts"])


def get_flood_contracts(request: Request) -> FloodContracts:
    cached = getattr(request.app.state, "flood_contracts", None)
    return cached if cached is not None else shared_flood_contracts()


@router.get("")
def list_flood_contracts(request: Request, q: Annotated[FloodQuery, Query()]):
    return get_flood_contracts(request).list_payload(q)


@router.get(".csv")
def export_flood_contracts(request: Request, q: Annotated[FloodQuery, Query()]):
    frame = get_flood_contracts(request).export_frame(q)
    return _csv_response(frame, f"suri-pondo-flood-contracts-{q.threshold_days}d")


@router.get("/{contract_id}")
def get_flood_contract_dossier(
    request: Request,
    contract_id: str,
    threshold_days: Annotated[int, Query(ge=15, le=365)] = DEFAULT_THRESHOLD_DAYS,
):
    return get_flood_contracts(request).dossier(contract_id, threshold_days=threshold_days)
