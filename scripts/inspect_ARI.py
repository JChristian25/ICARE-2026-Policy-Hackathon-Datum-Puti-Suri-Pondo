"""
Inspect raw ARI files before consolidation.

Usage:
    python scripts/inspect_ARI.py
    python scripts/inspect_ARI.py --raw-dir data/ARI --report output/ari_inspection_report.txt --preview-rows 30
"""
from __future__ import annotations

import argparse
import numbers
import re
import sys
from datetime import datetime
from pathlib import Path

import pandas as pd

EXCEL_EXTS = {".xls", ".xlsx", ".xlsm"}


def list_files(raw_dir: Path):
    return sorted(
        [p for p in raw_dir.rglob("*") if p.suffix.lower() in EXCEL_EXTS],
        key=lambda p: p.name.lower(),
    )


def extract_year(name: str):
    m = re.search(r"(19|20)\d{2}", name)
    return int(m.group(0)) if m else None


def sheet_reader(path: Path):
    engine = "xlrd" if path.suffix.lower() == ".xls" else "openpyxl"
    return pd.ExcelFile(path, engine=engine)


def numeric_profile(raw: pd.DataFrame) -> list[int]:
    num = raw.apply(pd.to_numeric, errors="coerce")
    return num.notna().sum(axis=1).tolist()


def data_start_row(raw: pd.DataFrame, min_numeric: int = 10) -> int | None:
    for i, n in enumerate(numeric_profile(raw)):
        if n >= min_numeric:
            return i
    return None


def header_candidates(head: pd.DataFrame, min_cells: int = 2, text_ratio: float = 0.6):
    out = []
    for i in range(len(head)):
        row = head.iloc[i]
        nonnull = [v for v in row if pd.notna(v)]
        if len(nonnull) < min_cells:
            continue
        text = sum(isinstance(v, str) for v in nonnull)
        num = sum(isinstance(v, numbers.Number) and not isinstance(v, bool) for v in nonnull)
        if text / len(nonnull) >= text_ratio and num <= 2:
            out.append(i)
    return out


def inspect_sheet(path: Path, sheet: str, xf: pd.ExcelFile, preview_rows: int, out):
    def w(line=""):
        print(line)
        out.write(str(line) + "\n")

    df = xf.parse(sheet, header=None, dtype=object)
    w(f"\n  --- sheet: {sheet!r}  shape={df.shape}")
    if df.empty:
        w("      (empty)")
        return

    n = min(preview_rows, len(df))
    w(f"      First {n} rows (raw, no header):")
    for i in range(n):
        row = df.iloc[i].tolist()
        cells = " | ".join("" if pd.isna(c) else str(c) for c in row[:12])
        more = " ..." if df.shape[1] > 12 else ""
        w(f"      [{i:>3}] {cells}{more}")

    prof = numeric_profile(df)
    w(f"      Numeric-cell count per row (first 40): {prof[:40]}")
    dsr = data_start_row(df)
    w(f"      Detected data-start row (first >=10 numeric): {dsr}")

    if dsr is not None:
        hc = header_candidates(df.head(dsr))
        w(f"      Header-row candidates (mostly text): {hc}")

    if path.suffix.lower() in {".xlsx", ".xlsm"}:
        try:
            import openpyxl
            wb = openpyxl.load_workbook(path, read_only=False, data_only=True)
            ws = wb[sheet]
            merged = list(ws.merged_cells.ranges)
            w(f"      Merged ranges ({len(merged)}): {merged[:20]}{' ...' if len(merged) > 20 else ''}")
            wb.close()
        except Exception as e:
            w(f"      (merged-cell check failed: {e})")


def main():
    ap = argparse.ArgumentParser()
    # in main():
    ap.add_argument("--raw-dir", default="data/LGF/ARI/raw")
    ap.add_argument("--report",  default="output/ari_inspection_report.txt")
    ap.add_argument("--preview-rows", type=int, default=20)
    args = ap.parse_args()

    raw_dir = Path(args.raw_dir)
    report = Path(args.report)
    report.parent.mkdir(parents=True, exist_ok=True)

    if not raw_dir.exists():
        sys.exit(f"ERROR: raw dir not found: {raw_dir}")

    files = list_files(raw_dir)
    print(f"Found {len(files)} Excel files in {raw_dir}")

    with report.open("w", encoding="utf-8") as out:
        out.write(f"ARI inspection report\nGenerated: {datetime.now().isoformat()}\nRaw dir: {raw_dir}\nFiles: {len(files)}\n\n")

        out.write("=== File inventory ===\n")
        for p in files:
            y = extract_year(p.name)
            line = f"{p.name:<55} ext={p.suffix:<6} size={p.stat().st_size:>11,}  year~={y}"
            out.write(line + "\n")
            print("  " + line)

        out.write("\n=== Per-file structure ===\n")
        for p in files:
            out.write(f"\n[{p.name}]\n")
            print(f"\n[{p.name}]")
            try:
                xf = sheet_reader(p)
            except Exception as e:
                out.write(f"  ! could not open: {e}\n")
                print(f"  ! could not open: {e}")
                continue
            out.write(f"  engine={xf.engine}  sheets={xf.sheet_names}\n")
            for sh in xf.sheet_names:
                try:
                    inspect_sheet(p, sh, xf, args.preview_rows, out)
                except Exception as e:
                    out.write(f"  ! sheet {sh!r} failed: {e}\n")

        out.write("\nDone.\n")

    print(f"\nReport written to: {report}")
    print("Next: read the report, then tune the CONFIG block in scripts/consolidate_ARI.py.")


if __name__ == "__main__":
    main()