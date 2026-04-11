"""
Dataset configuration for OpenSanctions downloads.

Each entry defines:
  - index_url: canonical metadata URL (never changes between versions)
  - active: True = participates in core_sanctions_screening; False = snapshot only
  - resources: file names to download (matched against index.json resource list by name)
  - include_source: also grab any resource whose name starts with "source."
"""
from __future__ import annotations

from typing import TypedDict


class DatasetConfig(TypedDict, total=False):
    index_url: str
    active: bool
    resources: list[str]
    include_source: bool


DATASETS: dict[str, DatasetConfig] = {
    "us_ofac_sdn": {
        "index_url": "https://data.opensanctions.org/datasets/latest/us_ofac_sdn/index.json",
        "active": True,
        "resources": ["targets.nested.json", "targets.simple.csv", "source.xml"],
    },
    "us_ofac_cons": {
        "index_url": "https://data.opensanctions.org/datasets/latest/us_ofac_cons/index.json",
        "active": True,
        "resources": ["targets.nested.json", "targets.simple.csv", "source.xml"],
    },
    "sanctions": {
        "index_url": "https://data.opensanctions.org/datasets/latest/sanctions/index.json",
        "active": False,
        "resources": ["targets.nested.json", "targets.simple.csv"],
    },
    "default": {
        "index_url": "https://data.opensanctions.org/datasets/latest/default/index.json",
        "active": False,
        "resources": ["targets.nested.json", "targets.simple.csv"],
    },
    "us_trade_csl": {
        "index_url": "https://data.opensanctions.org/datasets/latest/us_trade_csl/index.json",
        "active": False,
        "resources": ["targets.nested.json", "targets.simple.csv"],
        "include_source": True,
    },
    "us_bis_denied": {
        "index_url": "https://data.opensanctions.org/datasets/latest/us_bis_denied/index.json",
        "active": False,
        "resources": ["targets.nested.json", "targets.simple.csv"],
        "include_source": True,
    },
}

# Only these datasets participate in active screening.
ACTIVE_DATASET_KEYS: list[str] = [k for k, v in DATASETS.items() if v.get("active")]
