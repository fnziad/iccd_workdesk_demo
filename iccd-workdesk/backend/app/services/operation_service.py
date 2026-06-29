from datetime import datetime, timezone
from pathlib import Path
import shutil
import subprocess

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import settings
from app.models.models import ActivityLog, User


class OperationService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def _backup_actor(self, actor: User | None) -> User | None:
        if actor:
            return actor
        result = await self.db.execute(
            select(User).where(User.role == "SUPER_ADMIN", User.status == "ACTIVE").order_by(User.id).limit(1)
        )
        return result.scalar_one_or_none()

    async def trigger_backup(self, actor: User | None = None, *, mode: str = "manual") -> dict:
        backup_actor = await self._backup_actor(actor)
        backup_root = Path(settings.BACKUP_BASE_PATH).resolve()
        backup_root.mkdir(parents=True, exist_ok=True)
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        manifest_path = backup_root / f"iccd-{mode}-backup-{timestamp}.txt"
        db_dump_path = backup_root / f"iccd-db-{timestamp}.dump"
        storage_base = Path(settings.STORAGE_BASE_PATH).resolve()
        storage_size = 0
        if storage_base.exists():
            storage_size = sum(path.stat().st_size for path in storage_base.rglob("*") if path.is_file())
        db_backup_status = "skipped"
        db_backup_error = None
        if settings.DATABASE_URL.startswith("postgresql"):
            try:
                subprocess.run(
                    ["pg_dump", "--format=custom", "--file", str(db_dump_path), settings.DATABASE_URL.replace("+asyncpg", "")],
                    check=True,
                    capture_output=True,
                    text=True,
                    timeout=600,
                )
                db_backup_status = "created"
            except Exception as exc:
                db_backup_status = "failed"
                db_backup_error = str(exc)

        manifest_path.write_text(
            "\n".join([
                f"ICCD WorkDesk {mode} backup manifest",
                f"created_at={datetime.now(timezone.utc).isoformat()}",
                f"database_url_configured={bool(settings.DATABASE_URL)}",
                f"database_dump_status={db_backup_status}",
                f"database_dump_path={db_dump_path if db_backup_status == 'created' else ''}",
                f"database_dump_error={db_backup_error or ''}",
                f"storage_base_path={storage_base}",
                f"storage_size_bytes={storage_size}",
                f"mode={mode}",
                "note=Filesystem storage must be captured by the server backup plan.",
            ]),
            encoding="utf-8",
        )
        if backup_actor:
            log = ActivityLog(
                actor_id=backup_actor.id,
                action="BACKUP_TRIGGERED",
                target_type="system",
                target_id=manifest_path.name,
                division=backup_actor.division,
                meta={
                    "manifest": str(manifest_path),
                    "storage_size_bytes": storage_size,
                    "db_backup_status": db_backup_status,
                    "mode": mode,
                },
            )
            self.db.add(log)
        await self.db.flush()
        return {
            "success": True,
            "message": f"{mode.title()} backup manifest created",
            "manifest_path": str(manifest_path),
            "database_dump_status": db_backup_status,
            "database_dump_path": str(db_dump_path) if db_backup_status == "created" else None,
            "storage_size_bytes": storage_size,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "mode": mode,
        }

    async def trigger_manual_backup(self, actor: User) -> dict:
        return await self.trigger_backup(actor, mode="manual")

    async def trigger_scheduled_backup(self) -> dict:
        return await self.trigger_backup(None, mode="scheduled")

    def storage_usage(self) -> dict:
        base = Path(settings.STORAGE_BASE_PATH).resolve()
        base.mkdir(parents=True, exist_ok=True)
        usage = shutil.disk_usage(base)
        used_percent = round((usage.used / usage.total) * 100, 2) if usage.total else 0
        return {
            "storage_path": str(base),
            "total_bytes": usage.total,
            "used_bytes": usage.used,
            "free_bytes": usage.free,
            "usage_percent": used_percent,
            "warning_threshold": settings.STORAGE_WARNING_THRESHOLD,
            "block_threshold": settings.STORAGE_BLOCK_THRESHOLD,
            "uploads_blocked": used_percent >= settings.STORAGE_BLOCK_THRESHOLD,
        }
