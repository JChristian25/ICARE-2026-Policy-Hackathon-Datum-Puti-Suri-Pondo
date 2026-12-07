"""Quarterly BLGF LIFT LDRRMF ingestion, validation, and obligation-vs-disbursement screening."""
from decimal import Decimal, InvalidOperation
import os
from pathlib import Path
from typing import Any

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

QUARTERLY_BENCHMARKS = {
    1: Decimal("15"),
    2: Decimal("35"),
    3: Decimal("60"),
    4: Decimal("80"),
}

REQUIRED_COLUMNS = (
    "fiscal_year",
    "quarter",
    "psgc",
    "region",
    "province",
    "lgu_name",
    "lgu_type",
    "app_70",
    "obligated_70",
    "disbursed_70",
    "app_30",
    "obligated_30",
    "disbursed_30",
)

DECIMAL_COLUMNS = (
    "app_70",
    "obligated_70",
    "disbursed_70",
    "app_30",
    "obligated_30",
    "disbursed_30",
    "stf_balance_php",
)


def _dec(value: Any) -> Decimal | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    text = str(value).strip()
    if not text or text.lower() in ("nan", "none", "null"):
        return None
    try:
        d = Decimal(text)
        return d if d.is_finite() else None
    except InvalidOperation:
        return None


def _pct(num: Decimal, den: Decimal) -> float | None:
    if den <= 0:
        return None
    return float(Decimal("100") * num / den)


def validate_quarterly_frame(df: pd.DataFrame) -> tuple[pd.DataFrame, list[dict[str, Any]]]:
    """Validate quarterly LDRRMF rows using exact Decimal math and return clean rows + issues."""
    missing_cols = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing_cols:
        raise ValueError(f"Quarterly LDRRMF input is missing required columns: {', '.join(missing_cols)}")

    valid_rows: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []
    seen_keys: set[tuple[int, int, str]] = set()

    for idx, raw in enumerate(df.to_dict("records"), start=1):
        try:
            fy = int(raw["fiscal_year"])
            quarter = int(raw["quarter"])
        except (TypeError, ValueError):
            issues.append({"row": idx, "psgc": raw.get("psgc"), "reason": "Invalid fiscal_year or quarter"})
            continue
        if quarter not in (1, 2, 3, 4):
            issues.append({"row": idx, "psgc": raw.get("psgc"), "reason": f"Quarter out of range: {quarter}"})
            continue

        psgc_raw = str(raw.get("psgc") or "").strip()
        if psgc_raw.isdigit() and len(psgc_raw) <= 10:
            psgc = psgc_raw.zfill(10)
        else:
            issues.append({"row": idx, "psgc": psgc_raw, "reason": "PSGC must be a 10-digit code"})
            continue

        key = (fy, quarter, psgc)
        if key in seen_keys:
            issues.append({"row": idx, "psgc": psgc, "reason": f"Duplicate FY{fy} Q{quarter} PSGC {psgc}"})
            continue
        seen_keys.add(key)

        amounts = {col: _dec(raw.get(col)) for col in DECIMAL_COLUMNS}
        if any(amounts[col] is None for col in DECIMAL_COLUMNS[:6]):
            issues.append({"row": idx, "psgc": psgc, "reason": "Missing or non-finite required fiscal amount"})
            continue
        if any(amounts[col] < 0 for col in DECIMAL_COLUMNS[:6] if amounts[col] is not None) or amounts["app_70"] <= 0:
            issues.append({"row": idx, "psgc": psgc, "reason": "Negative amount or non-positive app_70"})
            continue

        app_70 = amounts["app_70"]
        obligated_70 = amounts["obligated_70"]
        disbursed_70 = amounts["disbursed_70"]
        app_30 = amounts["app_30"]
        obligated_30 = amounts["obligated_30"]
        disbursed_30 = amounts["disbursed_30"]
        stf_balance = amounts["stf_balance_php"]

        valid_rows.append({
            "fiscal_year": fy,
            "quarter": quarter,
            "psgc": psgc,
            "region": str(raw["region"]).strip(),
            "province": str(raw["province"]).strip(),
            "lgu_name": str(raw["lgu_name"]).strip(),
            "lgu_type": str(raw["lgu_type"]).strip(),
            "app_70": str(app_70),
            "obligated_70": str(obligated_70),
            "disbursed_70": str(disbursed_70),
            "app_30": str(app_30),
            "obligated_30": str(obligated_30),
            "disbursed_30": str(disbursed_30),
            "stf_balance_php": str(stf_balance) if stf_balance is not None else None,
            "source_file": str(raw.get("source_file") or "").strip() or "quarterly-lift-upload",
            "obligation_rate_70_pct": _pct(obligated_70, app_70),
            "disbursement_rate_70_pct": _pct(disbursed_70, app_70),
            "obligation_to_disbursement_gap_php": float(obligated_70 - disbursed_70),
            "disbursed_exceeds_obligated": bool(disbursed_70 > obligated_70 + Decimal("0.02")),
        })

    return pd.DataFrame(valid_rows), issues


def ingest_quarterly_file(input_path: Path, output_parquet: Path | None = None) -> dict[str, Any]:
    """Read raw quarterly CSV/Parquet/XLSX, validate, and optionally write Parquet snapshot."""
    suffix = input_path.suffix.lower()
    if suffix == ".parquet":
        raw = pd.read_parquet(input_path)
    elif suffix in (".xlsx", ".xls"):
        raw = pd.read_excel(input_path, dtype={"psgc": str})
    else:
        raw = pd.read_csv(input_path, dtype={"psgc": str})

    clean, issues = validate_quarterly_frame(raw)
    if output_parquet is not None:
        output_parquet.parent.mkdir(parents=True, exist_ok=True)
        tmp = output_parquet.with_suffix(".parquet.part")
        pq.write_table(pa.Table.from_pandas(clean, preserve_index=False), tmp, compression="zstd")
        tmp.replace(output_parquet)

    return {
        "input_rows": int(len(raw)),
        "valid_rows": int(len(clean)),
        "rejected_rows": int(len(issues)),
        "issues": issues[:50],
        "output_path": str(output_parquet) if output_parquet is not None else None,
    }


def configured_quarterly_path() -> Path | None:
    raw = os.environ.get("TATAG_PONDO_QUARTERLY_PATH", "").strip()
    if not raw:
        return None
    path = Path(raw)
    return path if path.is_file() else None


def quarterly_status(path: str | Path | None = None) -> dict[str, Any]:
    target = Path(path) if path is not None else configured_quarterly_path()
    if target is None or not target.is_file():
        return {
            "configured": False,
            "benchmarks_pct": {f"Q{q}": int(v) for q, v in QUARTERLY_BENCHMARKS.items()},
            "note": (
                "Quarterly BLGF LIFT ingestion is ready; set TATAG_PONDO_QUARTERLY_PATH to a "
                "validated quarterly Parquet/CSV snapshot to enable same-year obligation vs. disbursement screening."
            ),
        }
    frame = pd.read_parquet(target) if target.suffix.lower() == ".parquet" else pd.read_csv(target, dtype={"psgc": str})
    return {
        "configured": True,
        "path": str(target),
        "rows": int(len(frame)),
        "years": sorted(int(y) for y in frame["fiscal_year"].dropna().unique()) if not frame.empty else [],
        "quarters": sorted(int(q) for q in frame["quarter"].dropna().unique()) if not frame.empty else [],
        "benchmarks_pct": {f"Q{q}": int(v) for q, v in QUARTERLY_BENCHMARKS.items()},
    }


def screen_quarterly(
    path: str | Path,
    *,
    fiscal_year: int | None = None,
    quarter: int | None = None,
    region: str = "",
    benchmark_pct: int | None = None,
    page: int = 1,
    page_size: int = 25,
) -> dict[str, Any]:
    """Screen quarterly LDRRMF filings separating obligation pace from cash disbursement lag."""
    target = Path(path)
    raw = pd.read_parquet(target) if target.suffix.lower() == ".parquet" else pd.read_csv(target, dtype={"psgc": str})
    if "obligation_rate_70_pct" not in raw.columns:
        clean, issues = validate_quarterly_frame(raw)
    else:
        clean, issues = raw.copy(), []

    if clean.empty:
        return {
            "configured": True,
            "total": 0,
            "page": 1,
            "page_size": page_size,
            "summary": {"total_lgus": 0, "below_obligation_pace": 0, "below_disbursement_pace": 0, "cash_lag_cases": 0},
            "rejected_rows": len(issues),
            "rows": [],
        }

    fy = fiscal_year if fiscal_year is not None else int(clean["fiscal_year"].max())
    scoped = clean[clean["fiscal_year"] == fy]
    qtr = quarter if quarter is not None else int(scoped["quarter"].max())
    scoped = scoped[scoped["quarter"] == qtr]
    if region and region != "All":
        scoped = scoped[scoped["region"] == region]

    bench = Decimal(str(benchmark_pct)) if benchmark_pct is not None else QUARTERLY_BENCHMARKS[qtr]
    records_out: list[dict[str, Any]] = []
    below_ob = 0
    below_disb = 0
    cash_lag = 0
    for rec in scoped.to_dict("records"):
        app_70 = Decimal(str(rec["app_70"]))
        ob_70 = Decimal(str(rec["obligated_70"]))
        disb_70 = Decimal(str(rec["disbursed_70"]))
        ob_rate = _pct(ob_70, app_70)
        disb_rate = _pct(disb_70, app_70)
        ob_below = bool(ob_70 * Decimal("100") < app_70 * bench)
        disb_below = bool(disb_70 * Decimal("100") < app_70 * bench)
        gap_ob_disb = float(ob_70 - disb_70)
        has_cash_lag = bool(ob_rate is not None and disb_rate is not None and (ob_rate - disb_rate) >= 25.0)
        if ob_below:
            below_ob += 1
        if disb_below:
            below_disb += 1
        if has_cash_lag:
            cash_lag += 1
        records_out.append({
            "fiscal_year": fy,
            "quarter": qtr,
            "psgc": rec["psgc"],
            "region": rec["region"],
            "province": rec["province"],
            "lgu_name": rec["lgu_name"],
            "lgu_type": rec["lgu_type"],
            "app_70_php": float(app_70),
            "obligated_70_php": float(ob_70),
            "disbursed_70_php": float(disb_70),
            "obligation_rate_pct": ob_rate,
            "disbursement_rate_pct": disb_rate,
            "obligation_to_disbursement_gap_php": round(gap_ob_disb, 2),
            "unobligated_php": round(float(app_70 - ob_70), 2),
            "benchmark_pct": float(bench),
            "below_obligation_pace": ob_below,
            "below_disbursement_pace": disb_below,
            "cash_lag_flag": has_cash_lag,
            "status": "Below quarterly pace" if ob_below else "Cash-lag review" if has_cash_lag else "On pace",
            "source_file": rec.get("source_file"),
        })

    records_out.sort(key=lambda r: (not r["below_obligation_pace"], -r["unobligated_php"], r["lgu_name"]))
    total = len(records_out)
    safe_page = min(max(1, page), max(1, (total + page_size - 1) // page_size))
    start = (safe_page - 1) * page_size
    return {
        "configured": True,
        "fiscal_year": fy,
        "quarter": qtr,
        "benchmark_pct": float(bench),
        "total": total,
        "page": safe_page,
        "page_size": page_size,
        "summary": {
            "total_lgus": total,
            "below_obligation_pace": below_ob,
            "below_disbursement_pace": below_disb,
            "cash_lag_cases": cash_lag,
        },
        "rejected_rows": len(issues),
        "rows": records_out[start : start + page_size],
    }
