"""
Consolidate raw ARI files into a single fiscal panel.

Run scripts/inspect_ARI.py FIRST, then tune the CONFIG block below.

Usage:
    python scripts/consolidate_ARI.py
    python scripts/consolidate_ARI.py --raw-dir data/ARI --output-dir output
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

import pandas as pd

# ------------------------------------------------------------------
# CONFIG  — tuned from inspect_ARI.py output (2009–2024, .xlsx only)
# ------------------------------------------------------------------
RAW_DIR = Path("data/LGF/ARI/raw")
OUTPUT_DIR = Path("output")
OUTPUT_STEM = "lgu_ari"              # -> lgu_ari_2009_2024.csv/.parquet/.xlsx

EXCEL_EXTS = {".xls", ".xlsx", ".xlsm"}
MIN_NUMERIC_PER_ROW = 10             # confirmed: row 10 across all years
MAX_HEADER_ROWS = 10                 # bumped from 8 — header ends at row 8, row 9 is blank
SKIP_SHEET_KEYWORDS = (
    "cover", "readme",
    "note",                          # matches "Note" AND "Notes"
    "legend", "metadata",
    "municipality",                  # CRITICAL — 1709×12 wide-format sheet
)
EXCEL_ROW_LIMIT = 1_048_000
# ------------------------------------------------------------------

def extract_year(name: str):
    m = re.search(r"(19|20)\d{2}", name)
    return int(m.group(0)) if m else None


def list_files(raw_dir: Path):
    return sorted(
        [p for p in raw_dir.rglob("*") if p.suffix.lower() in EXCEL_EXTS],
        key=lambda p: p.name.lower(),
    )


def sheet_reader(path: Path):
    engine = "xlrd" if path.suffix.lower() == ".xls" else "openpyxl"
    return pd.ExcelFile(path, engine=engine)


def detect_data_start(raw: pd.DataFrame) -> int | None:
    num = raw.apply(pd.to_numeric, errors="coerce")
    counts = num.notna().sum(axis=1)
    for i, n in enumerate(counts):
        if n >= MIN_NUMERIC_PER_ROW:
            return i
    return None


def build_header_rows(raw: pd.DataFrame, data_start: int) -> pd.DataFrame:
    """Return the header block as a DataFrame of rows (parent rows ... leaf row)."""
    block = raw.iloc[:data_start].dropna(how="all").tail(MAX_HEADER_ROWS)
    if block.empty:
        return block
    keep = []
    for i, (_, row) in enumerate(block.iterrows()):
        nonnull = row.notna().sum()
        # keep rows with >=2 labels, always keep the leaf (last) row
        if nonnull >= 2 or i == len(block) - 1:
            keep.append(i)
    return block.iloc[keep].reset_index(drop=True)


def flatten_headers(header_block: pd.DataFrame) -> list[str]:
    """Join parent rows (horizontal ffill) + leaf row per column."""
    if header_block.empty:
        return []

    leaf = header_block.iloc[-1]
    parents = header_block.iloc[:-1]
    parents_filled = parents.ffill(axis=1) if not parents.empty else parents

    cols: list[str] = []
    for c in range(header_block.shape[1]):
        parts = []
        for r in range(len(parents_filled)):
            v = parents_filled.iloc[r, c]
            if pd.isna(v):
                continue
            s = str(v).strip()
            if s and (not parts or parts[-1] != s):
                parts.append(s)
        v = leaf.iloc[c]
        if pd.notna(v):
            s = str(v).strip()
            if s and (not parts or parts[-1] != s):
                parts.append(s)
        cols.append(" | ".join(parts) if parts else f"col_{c}")

    # de-duplicate
    seen, final = {}, []
    for c in cols:
        if c in seen:
            seen[c] += 1
            final.append(f"{c}__{seen[c]}")
        else:
            seen[c] = 0
            final.append(c)
    return final


def detect_units(raw: pd.DataFrame) -> str:
    for v in raw.head(15).itertuples(index=False):
        for cell in v:
            if isinstance(cell, str):
                s = cell.lower()
                if "million" in s:
                    return "PHP_million"
                if "thousand" in s:
                    return "PHP_thousand"
                if "php" in s and "peso" in s:
                    return "PHP"
    return "unknown"


def process_sheet(path: Path, sheet: str, xf: pd.ExcelFile, fiscal_year):
    raw = xf.parse(sheet, header=None, dtype=object)
    if raw.empty:
        return None

    data_start = detect_data_start(raw)
    if data_start is None:
        return None

    header_block = build_header_rows(raw, data_start)
    if header_block.empty:
        return None

    columns = flatten_headers(header_block)

    data = raw.iloc[data_start:].reset_index(drop=True)
    if data.shape[1] != len(columns):
        if len(columns) < data.shape[1]:
            columns += [f"col_{i}" for i in range(len(columns), data.shape[1])]
        else:
            columns = columns[: data.shape[1]]
    data.columns = columns

    data = data.dropna(how="all")
    if data.empty:
        return None

    data.insert(0, "fiscal_year", fiscal_year)
    data.insert(1, "source_file", path.name)
    data.insert(2, "source_sheet", sheet)
    data.insert(3, "source_units", detect_units(raw))
    return data


STRING_COL_HINTS = ("region", "province", "lgu", "income class", "source_")

def sanitize_for_parquet(df: pd.DataFrame) -> pd.DataFrame:
    """Coerce revenue columns to float; preserve identifier columns as strings.

    BLGF files sometimes store numbers as text (e.g. '0.00'), which PyArrow
    rejects when the same column also has native floats. Coerce everything
    that isn't a known identifier, so Parquet writes cleanly.
    """
    out = df.copy()
    for c in out.columns:
        cl = str(c).lower()
        if any(hint in cl for hint in STRING_COL_HINTS):
            out[c] = out[c].astype("string")
            continue
        before = out[c].notna().sum()
        coerced = pd.to_numeric(out[c], errors="coerce")
        after = coerced.notna().sum()
        if before > 0 and after < before:
            print(f"  ~ {c!r}: {before - after} non-numeric values -> NaN")
        out[c] = coerced
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", default=str(RAW_DIR))
    ap.add_argument("--output-dir", default=str(OUTPUT_DIR))
    args = ap.parse_args()

    raw_dir = Path(args.raw_dir)
    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    files = list_files(raw_dir)
    if not files:
        raise SystemExit(f"No Excel files found in {raw_dir}")
    print(f"Found {len(files)} files in {raw_dir}")

    frames, per_file = [], []
    for p in files:
        year = extract_year(p.name)
        try:
            xf = sheet_reader(p)
        except Exception as e:
            print(f"  ! {p.name}: cannot open ({e})")
            continue
        kept = 0
        for sh in xf.sheet_names:
            if any(k in sh.lower() for k in SKIP_SHEET_KEYWORDS):
                continue
            try:
                df = process_sheet(p, sh, xf, year)
            except Exception as e:
                print(f"  ! {p.name} / {sh}: {e}")
                continue
            if df is not None and not df.empty:
                frames.append(df)
                kept += 1
                print(f"  + {p.name} / {sh}: {df.shape[0]:>6} rows x {df.shape[1]:>3} cols")
        per_file.append((p.name, year, kept))

    if not frames:
        raise SystemExit("No sheet-frames produced. Run inspect_ARI.py and tune CONFIG, then retry.")

    consolidated = pd.concat(frames, ignore_index=True, sort=False)
    consolidated = sanitize_for_parquet(consolidated)

    years = sorted({int(y) for y in consolidated["fiscal_year"].dropna().unique()})
    y0, y1 = (years[0], years[-1]) if years else ("NA", "NA")
    stem = f"{OUTPUT_STEM}_{y0}_{y1}"

    csv_path  = out_dir / f"{stem}.csv"
    pq_path   = out_dir / f"{stem}.parquet"
    xlsx_path = out_dir / f"{stem}.xlsx"

    consolidated.to_csv(csv_path, index=False)
    consolidated.to_parquet(pq_path, engine="pyarrow", compression="snappy", index=False)

    if len(consolidated) <= EXCEL_ROW_LIMIT:
        consolidated.to_excel(xlsx_path, index=False, engine="xlsxwriter")
    else:
        with pd.ExcelWriter(xlsx_path, engine="xlsxwriter") as xw:
            consolidated.iloc[:EXCEL_ROW_LIMIT].to_excel(xw, sheet_name="part1", index=False)
            consolidated.iloc[EXCEL_ROW_LIMIT:].to_excel(xw, sheet_name="part2", index=False)

    print("\n=== Consolidation summary ===")
    print(f"Files processed        : {len(per_file)}")
    print(f"Sheet-frames concat'd  : {len(frames)}")
    print(f"Final shape            : {consolidated.shape[0]:,} rows x {consolidated.shape[1]:,} cols")
    print(f"Year coverage          : {y0}–{y1}")
    print(f"CSV     -> {csv_path}")
    print(f"Parquet -> {pq_path}")
    print(f"Excel   -> {xlsx_path}")


if __name__ == "__main__":
    main()