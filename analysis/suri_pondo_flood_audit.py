"""Test the roster's proposed flood-project overlay. Run with pandas and pyarrow.

From the repository root: python analysis/suri_pondo_flood_audit.py
All comparisons below refer to records in the distributed snapshots.
"""
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1] / "data"


def audit():
    flood = pd.read_parquet(ROOT / "BetterGov/Flood_Control/bettergov_flood_control_projects.parquet",
                           columns=["fiscal_year", "global_id", "contract_id", "municipality",
                                    "province", "latitude", "longitude", "has_valid_coords"])
    contracts = pd.read_parquet(ROOT / "BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet",
                                columns=["contract_id", "latitude", "longitude", "has_valid_coords"])
    ldr_file = ROOT / "LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet"
    from pyarrow.parquet import read_schema
    fiscal_schema = read_schema(ldr_file).names
    # F1: inventory environment files and the identifiers available in the fiscal schema.
    environment = sorted(p.stem for p in (ROOT / "PSA/Environment").rglob("*.parquet"))
    # F2: keep the same budget years as the baseline; count components and distinct contracts.
    pilot = flood.loc[flood.fiscal_year.isin([2023, 2024])]
    ids = pilot[["contract_id"]].drop_duplicates()
    # F3: retrieve contract coordinates once per distinct ID. Keep missing matches visible.
    joined = ids.merge(contracts, on="contract_id", how="left", indicator=True, validate="one_to_one")
    in_bounds = (joined.latitude.between(4, 22) & joined.longitude.between(116, 128)
                 & joined.has_valid_coords.eq(1))
    raw_in_bounds = pilot.latitude.between(4, 22) & pilot.longitude.between(116, 128)
    return {
        "fiscal_columns": fiscal_schema,
        "environment_tables": environment,
        "component_rows": len(pilot),
        "distinct_contracts": len(ids),
        "component_points_in_philippine_bounds": int(raw_in_bounds.sum()),
        "component_rows_with_municipality_text": int(pilot.municipality.notna().sum()),
        "matched_dpwh_ids": int(joined._merge.eq("both").sum()),
        "dpwh_contracts_with_flag_and_in_bounds_point": int(in_bounds.sum()),
    }


if __name__ == "__main__":
    print(json.dumps(audit(), indent=2))
