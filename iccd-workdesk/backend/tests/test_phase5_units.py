import tempfile
import unittest
from types import SimpleNamespace
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from app.api.v1.routers.task_router import (
    attachment_path,
    validate_magic_bytes,
    validate_upload_name,
)
from app.services.kpi_service import kpi_band
from app.services.operation_service import OperationService


class Phase5UnitTests(unittest.TestCase):
    def test_kpi_band_boundaries(self):
        self.assertEqual(kpi_band(95), "A")
        self.assertEqual(kpi_band(84), "B")
        self.assertEqual(kpi_band(70), "C")
        self.assertEqual(kpi_band(55), "D")
        self.assertEqual(kpi_band(20), "E")

    def test_upload_filename_validation(self):
        filename, ext = validate_upload_name("../../evidence.PDF")
        self.assertEqual(filename, "evidence.PDF")
        self.assertEqual(ext, ".pdf")
        with self.assertRaises(HTTPException):
            validate_upload_name("script.exe")

    def test_magic_byte_validation(self):
        validate_magic_bytes(".pdf", b"%PDF-1.7 content")
        validate_magic_bytes(".png", b"\x89PNG\r\n\x1a\ncontent")
        with self.assertRaises(HTTPException):
            validate_magic_bytes(".pdf", b"not a pdf")

    def test_attachment_path_stays_under_storage_root(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            with patch("app.core.config.settings.STORAGE_BASE_PATH", temp_dir):
                path = attachment_path(123, "safe-file.pdf")
                self.assertTrue(path.is_relative_to(Path(temp_dir).resolve()))
                with self.assertRaises(HTTPException):
                    attachment_path(123, "../../../escape.pdf")

    def test_storage_usage_reports_thresholds(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            with patch("app.core.config.settings.STORAGE_BASE_PATH", temp_dir):
                usage = OperationService(db=None).storage_usage()
        self.assertIn("usage_percent", usage)
        self.assertEqual(usage["warning_threshold"], 80)
        self.assertEqual(usage["block_threshold"], 95)

    def test_backup_manifest_uses_mode_and_logs_actor(self):
        class FakeDb:
            def __init__(self):
                self.added = []

            def add(self, item):
                self.added.append(item)

            async def flush(self):
                return None

        actor = SimpleNamespace(id=1, division="ICCD")
        fake_db = FakeDb()
        with tempfile.TemporaryDirectory() as storage_dir, tempfile.TemporaryDirectory() as backup_dir:
            with patch("app.core.config.settings.STORAGE_BASE_PATH", storage_dir), \
                 patch("app.core.config.settings.BACKUP_BASE_PATH", backup_dir), \
                 patch("app.core.config.settings.DATABASE_URL", "sqlite+aiosqlite:///local.db"):
                import asyncio
                result = asyncio.run(OperationService(fake_db).trigger_backup(actor, mode="manual"))

        self.assertEqual(result["mode"], "manual")
        self.assertTrue(result["manifest_path"].endswith(".txt"))
        self.assertEqual(len(fake_db.added), 1)
        self.assertEqual(fake_db.added[0].action, "BACKUP_TRIGGERED")


if __name__ == "__main__":
    unittest.main()
