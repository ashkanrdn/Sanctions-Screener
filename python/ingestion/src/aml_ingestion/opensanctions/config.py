"""
Dataset configuration for OpenSanctions downloads.

The canonical source list lives in packages/connectors/src/sanctions/registry-data.json
so the Python downloader and TypeScript registry cannot drift.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, TypedDict


class DatasetConfig(TypedDict, total=False):
    index_url: str
    active: bool
    resources: list[str]
    include_source: bool

def _repo_root() -> Path:
    p = Path(__file__).resolve()
    for parent in p.parents:
        if (parent / "pnpm-workspace.yaml").exists():
            return parent
    return Path.cwd()


def _load_registry_data() -> list[dict[str, Any]]:
    registry_path = (
        _repo_root()
        / "packages"
        / "connectors"
        / "src"
        / "sanctions"
        / "registry-data.json"
    )
    payload = json.loads(registry_path.read_text())
    return list(payload.get("sources", []))


def _build_datasets() -> dict[str, DatasetConfig]:
    datasets: dict[str, DatasetConfig] = {}

    for source in _load_registry_data():
        dataset_key = str(source["datasetKey"])
        datasets[dataset_key] = {
            "index_url": f"https://data.opensanctions.org/datasets/latest/{dataset_key}/index.json",
            "active": bool(source.get("active", False)),
            "resources": [str(resource) for resource in source.get("resources", [])],
            "include_source": bool(source.get("includeSource", False)),
        }

    return datasets


DATASETS: dict[str, DatasetConfig] = _build_datasets()

# Only these datasets participate in active screening.
ACTIVE_DATASET_KEYS: list[str] = [k for k, v in DATASETS.items() if v.get("active")]
