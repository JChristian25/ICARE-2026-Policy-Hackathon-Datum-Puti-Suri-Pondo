"""
consolidate_lgu_finance.py  (v2 — handles BLGF multi-row headers)
==================================================================
Reads BLGF SRE files (1992-2024), auto-detects hierarchical headers,
consolidates into:
  - lgu_finance_1992_2024.csv
  - lgu_finance_1992_2024.parquet
  - lgu_finance_1992_2024.xlsx  (multi-sheet if > 1M rows)
"""

from __future__ import annotations
import re, sys, logging
from pathlib import Path
import pandas as pd

# ---------------------------------------------------------------------------
# CONFIG
# ---------------------------------------------------------------------------
RAW_DIR  = Path("./data/SRE")           # FIX: was ./raw
OUT_DIR  = Path("./output")
YEAR_MIN = 1992
YEAR_MAX = 2024

# ---------------------------------------------------------------------------
# LOGGING
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("lgu")


# ---------------------------------------------------------------------------
# FIXES: header parsing
# ---------------------------------------------------------------------------
HEADER_KEYWORDS = ("region", "province", "lgu", "city", "municipality")
METADATA_SHEET_HINTS = ("metadata", "meta", "notes", "readme", "definitions")

def is_metadata_sheet(name: str) -> bool:
    return any(h in name.lower() for h in METADATA_SHEET_HINTS)

def looks_numeric(v) -> bool:
    if pd.isna(v):
        return False
    s = str(v).strip().replace(",", "")
    if s.startswith("(") and s.endswith(")"):   # accounting negative
        s = "-" + s[1:-1]
    return s.lstrip("-").replace(".", "", 1).isdigit()

def find_header_start(raw: pd.DataFrame) -> int:
    """First row that contains REGION/PROVINCE/LGU keywords (the true header)."""
    for i in range(len(raw)):
        vals = [str(v).strip().lower() for v in raw.iloc[i] if pd.notna(v)]
        if len(vals) >= 3:
            hits = sum(1 for v in vals if any(k in v for k in HEADER_KEYWORDS))
            if hits >= 2:
                return i
    raise ValueError("header row not found")

def find_data_start(raw: pd.DataFrame, after: int) -> int:
    """First row after `after` with >=10 numeric-looking cells."""
    for i in range(after, len(raw)):
        n = sum(1 for v in raw.iloc[i] if looks_numeric(v))
        if n >= 10:
            return i
    raise ValueError("data start not found")

def build_combined_header(raw: pd.DataFrame, h_start: int, d_start: int) -> list[str]:
    """Forward-fill each header row (merged cells) and join non-null parts."""
    block = raw.iloc[h_start:d_start].copy()
    for r in range(len(block)):
        block.iloc[r] = block.iloc[r].ffill()

    cols, seen_names = [], {}
    for c in range(block.shape[1]):
        parts, seen = [], set()
        for r in range(len(block)):
            v = block.iloc[r, c]
            if pd.notna(v):
                s = str(v).strip()
                if s and s not in seen:
                    parts.append(s)
                    seen.add(s)
        name = " | ".join(parts) if parts else f"col_{c}"
        if len(name) > 255:                        # Excel limit safety
            name = name[:252] + "..."
        if name in seen_names:                     # dedupe repeats
            seen_names[name] += 1
            name = f"{name}__{seen_names[name]}"
        else:
            seen_names[name] = 0
        cols.append(name)
    return cols

def extract_units(raw: pd.DataFrame, h_start: int) -> str:
    """Pull 'In Php Million' / 'In Thousand' from the title block."""
    for i in range(h_start):
        for v in raw.iloc[i]:
            if pd.notna(v):
                s = str(v).lower()
                if "in php" in s or "php million" in s or "in thousand" in s or "in '000" in s:
                    return str(v).strip()
    return "unknown"

def load_excel_sheet(xls, path: Path, sheet: str) -> pd.DataFrame | None:
    """Load one sheet with auto-detected hierarchical header."""
    try:
        raw = pd.read_excel(xls, sheet_name=sheet, header=None, dtype=str)
    except Exception as e:
        log.warning("    [%s] %s — skipping", sheet, e)
        return None
    if raw.empty:
        return None

    try:
        h_start = find_header_start(raw)
        d_start = find_data_start(raw, h_start + 1)
    except ValueError as e:
        log.warning("    [%s] layout not recognised (%s) — skipping", sheet, e)
        return None

    cols  = build_combined_header(raw, h_start, d_start)
    units = extract_units(raw, h_start)

    data = raw.iloc[d_start:].reset_index(drop=True).copy()
    data.columns = cols
    data["source_units"] = units

    # Drop the empty leading column BLGF always emits
    if cols and cols[0].startswith("col_"):
        data = data.drop(columns=[cols[0]])

    log.info("    [%s] header rows %d-%d | data from row %d | %d cols | %d rows",
             sheet, h_start, d_start - 1, d_start, data.shape[1], len(data))
    return data


# ---------------------------------------------------------------------------
# Filename / year helpers
# ---------------------------------------------------------------------------
def infer_year(path: Path) -> int | None:
    for m in re.finditer(r"(19[9][2-9]|20[0-2][0-9])", path.stem):
        y = int(m.group(1))
        if YEAR_MIN <= y <= YEAR_MAX:
            return y
    return None


# ---------------------------------------------------------------------------
# MAIN
# ---------------------------------------------------------------------------
def main() -> int:
    if not RAW_DIR.exists():
        log.error("RAW_DIR not found: %s", RAW_DIR.resolve())
        return 1
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    files = sorted(
        p for p in RAW_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in {".xls", ".xlsx", ".xlsm"}
    )
    if not files:
        log.error("No .xls/.xlsx files in %s", RAW_DIR.resolve())
        return 1
    log.info("Found %d files", len(files))

    frames = []
    for i, path in enumerate(files, 1):
        log.info("[%d/%d] %s", i, len(files), path.name)
        year = infer_year(path)
        engine = "xlrd" if path.suffix.lower() == ".xls" else "openpyxl"
        try:
            xls = pd.ExcelFile(path, engine=engine)
        except Exception as e:
            log.warning("    cannot open: %s", e)
            continue
        for sheet in xls.sheet_names:
            if is_metadata_sheet(sheet):
                log.info("    [%s] metadata sheet — skipped", sheet)
                continue
            df = load_excel_sheet(xls, path, sheet)
            if df is None or df.empty:
                continue
            if year is not None:
                df.insert(0, "fiscal_year", year)
            df["source_file"] = path.name
            frames.append(df)

    if not frames:
        log.error("No usable sheets.")
        return 1

    log.info("Concatenating %d sheet-frames ...", len(frames))
    df = pd.concat(frames, ignore_index=True, sort=False)

    # --- warn about summary / total rows ---
    name_cols = [c for c in df.columns
                 if "lgu name" in c.lower() or c.lower() == "lgu_name"]
    if name_cols:
        c = name_cols[0]
        total_mask = df[c].astype("string").str.upper().str.contains(
            r"\bTOTAL\b|\bGRAND\b", na=False)
        log.info("Rows with TOTAL/GRAND in %s: %d", c, int(total_mask.sum()))

    # --- drop rows that are entirely empty across the payload ---
    id_cols = {"fiscal_year", "source_file", "source_units"}
    payload = [c for c in df.columns if c not in id_cols]
    df = df.dropna(how="all", subset=payload).reset_index(drop=True)

    # --- stable ordering ---
    first = [c for c in ("fiscal_year", "source_file", "source_units") if c in df.columns]
    df = df[first + [c for c in df.columns if c not in first]]
    df = df.sort_values("fiscal_year", na_position="last").reset_index(drop=True)

    log.info("Final shape: %s | years %s..%s",
             df.shape, df["fiscal_year"].min(), df["fiscal_year"].max())

    # --- write CSV / Parquet / Excel ---
    log.info("Writing CSV     -> %s", OUT_DIR / "lgu_finance_1992_2024.csv")
    df.to_csv(OUT_DIR / "lgu_finance_1992_2024.csv", index=False)

    log.info("Writing Parquet -> %s", OUT_DIR / "lgu_finance_1992_2024.parquet")
    df.to_parquet(OUT_DIR / "lgu_finance_1992_2024.parquet",
                  index=False, engine="pyarrow", compression="snappy")

    log.info("Writing Excel   -> %s", OUT_DIR / "lgu_finance_1992_2024.xlsx")
    xlsx_path = OUT_DIR / "lgu_finance_1992_2024.xlsx"
    MAX = 1_048_000
    with pd.ExcelWriter(xlsx_path, engine="xlsxwriter",
                        engine_kwargs={"options": {"strings_to_numbers": False}}) as xw:
        if len(df) <= MAX:
            df.to_excel(xw, sheet_name="data", index=False)
        else:
            for k in range((len(df) // MAX) + 1):
                chunk = df.iloc[k*MAX:(k+1)*MAX]
                if not chunk.empty:
                    chunk.to_excel(xw, sheet_name=f"data_{k+1}", index=False)

    log.info("Done.")
    return 0


if __name__ == "__main__":
    sys.exit(main())