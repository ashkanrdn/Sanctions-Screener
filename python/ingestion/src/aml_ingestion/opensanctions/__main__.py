"""
CLI entry point: python -m aml_ingestion.opensanctions [--force] [dataset_key ...]

Examples:
    # Download all datasets
    python -m aml_ingestion.opensanctions

    # Download specific datasets
    python -m aml_ingestion.opensanctions us_ofac_sdn us_ofac_cons

    # Force re-download even if checksums match
    python -m aml_ingestion.opensanctions --force
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .config import DATASETS
from .downloader import DownloadBatchError, download_all


def _repo_root() -> Path:
    """Walk up from this file until we find the pnpm-workspace.yaml anchor."""
    p = Path(__file__).resolve()
    for parent in p.parents:
        if (parent / "pnpm-workspace.yaml").exists():
            return parent
    # fallback: cwd
    return Path.cwd()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Download OpenSanctions fixture snapshots."
    )
    parser.add_argument(
        "datasets",
        nargs="*",
        help="Dataset keys to download (default: all configured datasets)",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-download even if the local snapshot is already current",
    )
    parser.add_argument(
        "--fixtures-root",
        type=Path,
        default=None,
        help="Root directory for fixture storage (default: <repo_root>/fixtures)",
    )
    args = parser.parse_args()

    fixtures_root: Path = args.fixtures_root or (_repo_root() / "fixtures")
    fixtures_root.mkdir(parents=True, exist_ok=True)

    selected = {k: DATASETS[k] for k in args.datasets if k in DATASETS} if args.datasets else DATASETS
    if args.datasets:
        unknown = [k for k in args.datasets if k not in DATASETS]
        if unknown:
            print(f"Unknown dataset keys: {unknown}", file=sys.stderr)
            print(f"Known: {list(DATASETS.keys())}", file=sys.stderr)
            return 1

    print(f"Fixtures root: {fixtures_root}")
    print(f"Datasets: {list(selected.keys())}")

    try:
        results = download_all(fixtures_root, datasets=selected, force=args.force)
    except DownloadBatchError as exc:
        print("\nFixture sync failed.", file=sys.stderr)
        for key, error in exc.errors.items():
            print(f"  {key:20s} → {error}", file=sys.stderr)
        if exc.results:
            print("\nCompleted before failure:", file=sys.stderr)
            for key, path in exc.results.items():
                print(f"  {key:20s} → {path}", file=sys.stderr)
        return 1

    print(f"\nDone. {len(results)} dataset(s) processed.")
    for key, path in results.items():
        print(f"  {key:20s} → {path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
