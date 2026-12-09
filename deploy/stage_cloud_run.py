"""Prepare the current checkout for a Cloud Run Python Buildpacks deployment."""

import argparse
import codecs
from pathlib import Path
import shutil
import subprocess


ROOT = Path(__file__).resolve().parents[1]
NATIONAL_BUDGET_CASES = "data/national_budget/cases.json"
BESF_ACTUALS = "data/national_budget/besf_actuals.json"
INFRASTRUCTURE_SNAPSHOTS = (
    "data/infrastructure/selected_records.json",
    "data/infrastructure/philgeps_works_awards.parquet",
)
SNAPSHOTS = (
    "data/LGF/ARI/lgu_ari_2009_2025.parquet",
    "data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet",
    "data/LGF/SRE/lgu_finance_1992_2025.parquet",
    "data/LGF/SEF/lgu_sef_2009_2025.parquet",
    "data/LGF/NTA/allotments.parquet",
    "data/LGF/NTA/boundaries.parquet",
    "data/LGF/NTA/BOUNDARY_LICENSE.txt",
    "data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet",
    "data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet",
    "data/external/derived/dpwh_cross_source.parquet",
    "data/external/derived/dpwh_photo_summary.parquet",
    "data/external/derived/lgu_population.parquet",
    "data/external/derived/lgu_hazards.parquet",
    "data/external/derived/flood_contract_hazards.parquet",
    "data/external/derived/philgeps_pilot_awards.parquet",
    "data/external/derived/philgeps_pilot_summary.json",
    "data/external/registry.json",
    NATIONAL_BUDGET_CASES,
    BESF_ACTUALS,
    *INFRASTRUCTURE_SNAPSHOTS,
)
OPEN_BUDGET_SNAPSHOTS = (
    "data/BetterGov/Open_Budget_Data/open_budget_gaa_2020_2026.parquet",
    "data/BetterGov/Open_Budget_Data/open_budget_nep_vs_gaa_fpap_2020_2026.parquet",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="A new directory for the upload")
    parser.add_argument(
        "--data-mode",
        choices=("bundled", "external"),
        default="bundled",
        help="Bundle data snapshots or mount them via TATAG_PONDO_DATA_DIR. Both modes include the national budget register and infrastructure supplements.",
    )
    parser.add_argument(
        "--include-open-budget",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Include the two discovery Parquets (about 114 MiB) with bundled data (default: enabled)",
    )
    args = parser.parse_args()
    destination = args.destination.resolve()
    if destination.exists():
        parser.error("the destination must be a new directory")

    snapshots = SNAPSHOTS if args.data_mode == "bundled" else (NATIONAL_BUDGET_CASES, *INFRASTRUCTURE_SNAPSHOTS)
    if args.data_mode == "bundled" and args.include_open_budget:
        snapshots += OPEN_BUDGET_SNAPSHOTS
    required = snapshots if BESF_ACTUALS in snapshots else (*snapshots, BESF_ACTUALS)
    for snapshot in required:
        if not (ROOT / snapshot).is_file():
            parser.error(f"missing runtime file: {snapshot}")

    frontend = ROOT / "frontend"
    subprocess.run(["pnpm", "install", "--frozen-lockfile", "--prod=false"], cwd=frontend, check=True)
    subprocess.run(["pnpm", "run", "build"], cwd=frontend, check=True)

    destination.mkdir()
    shutil.copytree(frontend / "dist", destination / "frontend" / "dist")
    (destination / "suri_pondo").mkdir()
    for source in (ROOT / "suri_pondo").glob("*.py"):
        shutil.copy2(source, destination / "suri_pondo" / source.name)
    if args.data_mode == "external":
        shutil.copy2(ROOT / NATIONAL_BUDGET_CASES, destination / "suri_pondo" / "national_budget_cases.json")
        shutil.copy2(ROOT / BESF_ACTUALS, destination / "suri_pondo" / "besf_actuals.json")

    for relative_path in snapshots:
        target = destination / relative_path
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / relative_path, target)

    requirements = (ROOT / "requirements.txt").read_bytes()
    encoding = "utf-16" if requirements.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)) else "utf-8-sig"
    (destination / "requirements.txt").write_text(requirements.decode(encoding), encoding="utf-8")
    print(destination)


if __name__ == "__main__":
    main()
