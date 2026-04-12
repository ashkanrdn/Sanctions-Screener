"""
OpenSanctions fixture downloader.

Responsibilities:
1. Fetch each dataset's index.json (the authoritative metadata source)
2. Compare version + per-resource checksums against any existing snapshot
3. Download only new/changed resources; skip if already current
4. Store snapshots under: <fixtures_root>/opensanctions/<dataset>/<version>/
5. Write a manifest.json alongside the downloaded files for version tracking

Snapshot layout:
    fixtures/opensanctions/
        us_ofac_sdn/
            20260411021028-ndr/
                index.json          ← copy of the upstream index
                manifest.json       ← our tracking metadata
                targets.nested.json
                targets.simple.csv
                source.xml
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

from .config import DATASETS, DatasetConfig


CHUNK_SIZE = 256 * 1024  # 256 KB read buffer


class DownloadBatchError(RuntimeError):
    def __init__(self, errors: dict[str, str], results: dict[str, Path]):
        self.errors = errors
        self.results = results
        super().__init__(
            "One or more OpenSanctions datasets failed: "
            + ", ".join(sorted(errors.keys()))
        )


def _fetch_json(url: str) -> dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": "aml-dd-ingestion/0.1"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.load(resp)


def _sha1_file(path: Path) -> str:
    h = hashlib.sha1()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(CHUNK_SIZE), b""):
            h.update(chunk)
    return h.hexdigest()


def _download_file(url: str, dest: Path, expected_checksum: str | None = None) -> str:
    """Stream-download url to dest, verify SHA1, return actual checksum."""
    req = urllib.request.Request(url, headers={"User-Agent": "aml-dd-ingestion/0.1"})
    h = hashlib.sha1()
    tmp = dest.with_suffix(dest.suffix + ".part")
    try:
        with urllib.request.urlopen(req, timeout=120) as resp, tmp.open("wb") as out:
            downloaded = 0
            start = time.monotonic()
            while True:
                chunk = resp.read(CHUNK_SIZE)
                if not chunk:
                    break
                out.write(chunk)
                h.update(chunk)
                downloaded += len(chunk)
                elapsed = time.monotonic() - start
                rate = downloaded / elapsed / 1024 if elapsed > 0 else 0
                print(
                    f"\r  {dest.name}: {downloaded/1_048_576:.1f} MB  {rate:.0f} KB/s",
                    end="",
                    flush=True,
                )
            print()  # newline after progress
    except Exception:
        if tmp.exists():
            tmp.unlink()
        raise

    actual = h.hexdigest()
    if expected_checksum and actual != expected_checksum:
        tmp.unlink()
        raise ValueError(
            f"Checksum mismatch for {dest.name}: "
            f"expected {expected_checksum}, got {actual}"
        )

    tmp.rename(dest)
    return actual


def _resource_map(index: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Return {resource_name: resource_dict} from an index.json."""
    return {r["name"]: r for r in index.get("resources", [])}


def _wanted_names(cfg: DatasetConfig, res_map: dict[str, dict[str, Any]]) -> list[str]:
    """Compute the set of resource file names to download for this dataset."""
    wanted: list[str] = list(cfg.get("resources", []))
    if cfg.get("include_source"):
        for name in res_map:
            if name.startswith("source.") and name not in wanted:
                wanted.append(name)
    return wanted


def download_dataset(
    dataset_key: str,
    cfg: DatasetConfig,
    fixtures_root: Path,
    force: bool = False,
) -> Path:
    """
    Download (or skip if current) one dataset.

    Returns the snapshot directory path.
    """
    print(f"\n[{dataset_key}] Fetching index...")
    index = _fetch_json(cfg["index_url"])

    version: str = index["version"]
    snapshot_dir = fixtures_root / "opensanctions" / dataset_key / version
    manifest_path = snapshot_dir / "manifest.json"

    # --- Version check ---
    if not force and manifest_path.exists():
        manifest = json.loads(manifest_path.read_text())
        if manifest.get("version") == version:
            # Verify resource checksums to decide if anything is stale
            res_map = _resource_map(index)
            wanted = _wanted_names(cfg, res_map)
            manifest_resources = manifest.get("resources", {})
            all_current = True
            for name in wanted:
                res_meta = res_map.get(name)
                cached_checksum = manifest_resources.get(name, {}).get("checksum")
                local_file = snapshot_dir / name
                if not local_file.exists():
                    all_current = False
                    break
                local_checksum = _sha1_file(local_file)
                expected_checksum = res_meta.get("checksum") if res_meta else None
                if expected_checksum and local_checksum != expected_checksum:
                    all_current = False
                    break
                if (
                    not expected_checksum
                    and cached_checksum
                    and local_checksum != cached_checksum
                ):
                    all_current = False
                    break
                if res_meta and cached_checksum and cached_checksum != res_meta.get("checksum"):
                    all_current = False
                    break
            if all_current:
                print(f"[{dataset_key}] Already current ({version}). Skipping.")
                return snapshot_dir

    snapshot_dir.mkdir(parents=True, exist_ok=True)
    print(f"[{dataset_key}] Version: {version}  (active={cfg.get('active', False)})")

    # Always persist index.json
    index_dest = snapshot_dir / "index.json"
    index_dest.write_text(json.dumps(index, indent=2))

    res_map = _resource_map(index)
    wanted = _wanted_names(cfg, res_map)
    downloaded_resources: dict[str, dict[str, Any]] = {}

    for name in wanted:
        res_meta = res_map.get(name)
        if res_meta is None:
            print(f"  [SKIP] {name} — not found in index resources")
            continue

        dest = snapshot_dir / name
        expected_checksum: str | None = res_meta.get("checksum")

        # Skip if file exists and checksum matches
        if dest.exists() and expected_checksum:
            actual = _sha1_file(dest)
            if actual == expected_checksum:
                print(f"  [ok]   {name} ({dest.stat().st_size / 1_048_576:.1f} MB, checksum match)")
                downloaded_resources[name] = {
                    "checksum": actual,
                    "size": dest.stat().st_size,
                    "url": res_meta.get("url", ""),
                }
                continue

        url = res_meta.get("url", "")
        if not url:
            print(f"  [SKIP] {name} — no URL in index")
            continue

        size_mb = res_meta.get("size", 0) / 1_048_576
        print(f"  [dl]   {name}  ({size_mb:.1f} MB expected)")
        actual = _download_file(url, dest, expected_checksum)
        downloaded_resources[name] = {
            "checksum": actual,
            "size": dest.stat().st_size,
            "url": url,
        }

    # Write manifest
    manifest = {
        "dataset": dataset_key,
        "version": version,
        "updated_at": index.get("updated_at"),
        "last_change": index.get("last_change"),
        "active": cfg.get("active", False),
        "index_url": cfg["index_url"],
        "resources": downloaded_resources,
    }
    manifest_path.write_text(json.dumps(manifest, indent=2))
    print(f"[{dataset_key}] Snapshot written → {snapshot_dir}")
    return snapshot_dir


def download_all(
    fixtures_root: Path,
    datasets: dict[str, DatasetConfig] | None = None,
    force: bool = False,
) -> dict[str, Path]:
    """Download all configured datasets. Returns {dataset_key: snapshot_dir}."""
    if datasets is None:
        datasets = DATASETS

    results: dict[str, Path] = {}
    errors: dict[str, str] = {}
    for key, cfg in datasets.items():
        try:
            results[key] = download_dataset(key, cfg, fixtures_root, force=force)
        except Exception as exc:
            print(f"[{key}] ERROR: {exc}", file=sys.stderr)
            errors[key] = str(exc)

    if errors:
        raise DownloadBatchError(errors, results)

    return results
