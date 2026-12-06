from pathlib import Path

import pandas as pd

data_dir = Path(__file__).resolve().parent / "data" / "LGF"

# Dataset 1: BLGF LGU Fiscal Panels
df_sre = pd.read_parquet(data_dir / "SRE" / "lgu_finance_1992_2025.parquet")
df_sef = pd.read_parquet(data_dir / "SEF" / "lgu_sef_2009_2025.parquet")

if __name__ == "__main__":
    print(f"SRE: {len(df_sre):,} rows, {len(df_sre.columns)} columns")
    print(f"SEF: {len(df_sef):,} rows, {len(df_sef.columns)} columns")
