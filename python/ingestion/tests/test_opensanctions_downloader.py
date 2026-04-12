from __future__ import annotations

import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from aml_ingestion.opensanctions.downloader import DownloadBatchError, download_all, download_dataset


def _sha1_bytes(payload: bytes) -> str:
    return hashlib.sha1(payload).hexdigest()


class OpenSanctionsDownloaderTests(unittest.TestCase):
    def test_download_all_raises_on_partial_failure(self) -> None:
        fixtures_root = Path(tempfile.mkdtemp())
        datasets = {"ok": {"index_url": "ok"}, "broken": {"index_url": "broken"}}

        with patch(
            "aml_ingestion.opensanctions.downloader.download_dataset",
            side_effect=[fixtures_root / "ok", RuntimeError("boom")],
        ):
            with self.assertRaises(DownloadBatchError) as error:
                download_all(fixtures_root, datasets=datasets)

        self.assertEqual(error.exception.results["ok"], fixtures_root / "ok")
        self.assertEqual(error.exception.errors["broken"], "boom")

    def test_download_dataset_rehashes_local_files_before_skipping(self) -> None:
        expected_bytes = b"fresh fixture payload"
        expected_checksum = _sha1_bytes(expected_bytes)
        fixtures_root = Path(tempfile.mkdtemp())
        snapshot_dir = fixtures_root / "opensanctions" / "us_ofac_sdn" / "20260411021028-ndr"
        snapshot_dir.mkdir(parents=True, exist_ok=True)

        manifest = {
            "dataset": "us_ofac_sdn",
            "version": "20260411021028-ndr",
            "resources": {
                "targets.nested.json": {
                    "checksum": expected_checksum,
                    "size": len(expected_bytes),
                    "url": "https://example.test/targets.nested.json",
                }
            },
        }
        (snapshot_dir / "manifest.json").write_text(json.dumps(manifest))
        (snapshot_dir / "targets.nested.json").write_bytes(b"corrupted")

        index = {
            "version": "20260411021028-ndr",
            "updated_at": "2026-04-11T02:10:28",
            "resources": [
                {
                    "name": "targets.nested.json",
                    "checksum": expected_checksum,
                    "size": len(expected_bytes),
                    "url": "https://example.test/targets.nested.json",
                }
            ],
        }

        def fake_download(url: str, dest: Path, checksum: str | None = None) -> str:
            self.assertEqual(url, "https://example.test/targets.nested.json")
            self.assertEqual(checksum, expected_checksum)
            dest.write_bytes(expected_bytes)
            return expected_checksum

        with patch(
            "aml_ingestion.opensanctions.downloader._fetch_json",
            return_value=index,
        ), patch(
            "aml_ingestion.opensanctions.downloader._download_file",
            side_effect=fake_download,
        ) as mocked_download:
            result = download_dataset(
                "us_ofac_sdn",
                {
                    "index_url": "https://example.test/index.json",
                    "active": True,
                    "resources": ["targets.nested.json"],
                },
                fixtures_root,
            )

        self.assertEqual(result, snapshot_dir)
        self.assertEqual((snapshot_dir / "targets.nested.json").read_bytes(), expected_bytes)
        self.assertEqual(mocked_download.call_count, 1)


if __name__ == "__main__":
    unittest.main()
