"""Prepare the current checkout for a Cloud Run Python Buildpacks deployment."""

import argparse
import codecs
from pathlib import Path
import shutil
import subprocess


ROOT = Path(__file__).resolve().parents[1]
SNAPSHOTS = (
    "data/LGF/ARI/lgu_ari_2009_2025.parquet",
    "data/LGF/LDRRMF/lgu_ldrrmf_2018_2025.parquet",
    "data/LGF/NTA/allotments.parquet",
    "data/LGF/NTA/boundaries.parquet",
    "data/LGF/NTA/BOUNDARY_LICENSE.txt",
    "data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet",
    "data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet",
    "data/external/derived/dpwh_cross_source.parquet",
    "data/external/derived/lgu_population.parquet",
    "data/external/derived/philgeps_pilot_awards.parquet",
    "data/external/derived/philgeps_pilot_summary.json",
    "data/external/registry.json",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="A new directory for the upload")
    parser.add_argument(
        "--data-mode",
        choices=("bundled", "external"),
        default="bundled",
        help="Include Parquet/JSON data snapshots in image (bundled) or mount externally via TATAG_PONDO_DATA_DIR (external)",
    )
    args = parser.parse_args()
    destination = args.destination.resolve()
    if destination.exists():
        parser.error("the destination must be a new directory")

    if args.data_mode == "bundled":
        for snapshot in SNAPSHOTS:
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

    if args.data_mode == "bundled":
        for relative_path in SNAPSHOTS:
            target = destination / relative_path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / relative_path, target)

    requirements = (ROOT / "requirements.txt").read_bytes()
    encoding = "utf-16" if requirements.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)) else "utf-8-sig"
    (destination / "requirements.txt").write_text(requirements.decode(encoding), encoding="utf-8")
    print(destination)


if __name__ == "__main__":
    main()
