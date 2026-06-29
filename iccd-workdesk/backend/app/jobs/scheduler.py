from datetime import datetime, timedelta, timezone
from pathlib import Path

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import and_, delete, select

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models.models import ActivityLog, FileAttachment, Notification, Task, User
from app.services.kpi_service import KpiService
from app.services.operation_service import OperationService


scheduler = AsyncIOScheduler(timezone="UTC")


async def system_actor_id(db) -> int | None:
    result = await db.execute(select(User.id).order_by(User.id).limit(1))
    return result.scalar_one_or_none()


async def add_job_log(db, target_id: str, count: int) -> None:
    actor_id = await system_actor_id(db)
    if actor_id:
        db.add(ActivityLog(actor_id=actor_id, action="SYSTEM_JOB_RAN", target_type="system", target_id=target_id, meta={"count": count}))


async def detect_overdue_tasks() -> int:
    async with AsyncSessionLocal() as db:
        now = datetime.now(timezone.utc)
        result = await db.execute(select(Task).where(and_(
            Task.is_deleted == False,
            Task.deadline < now,
            Task.status.in_(["IN_PROGRESS", "NOT_STARTED"]),
        )))
        tasks = result.scalars().all()
        for task in tasks:
            task.status = "OVERDUE"
            if task.assigned_to_id:
                db.add(Notification(
                    user_id=task.assigned_to_id,
                    title="Task overdue",
                    message=f"{task.title} is overdue.",
                    type="TASK_OVERDUE",
                    related_task_id=task.id,
                ))
        count = len(tasks)
        await add_job_log(db, "detect_overdue_tasks", count)
        await db.commit()
        return count


async def create_deadline_warnings() -> int:
    tomorrow = datetime.now(timezone.utc) + timedelta(days=1)
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Task).where(and_(
                Task.is_deleted == False,
                Task.deadline != None,
                Task.deadline <= tomorrow,
                Task.status.in_(["NOT_STARTED", "IN_PROGRESS", "REOPENED"]),
            ))
        )
        tasks = result.scalars().all()
        created = 0
        for task in tasks:
            if not task.assigned_to_id:
                continue
            existing = await db.execute(
                select(Notification.id).where(and_(
                    Notification.user_id == task.assigned_to_id,
                    Notification.related_task_id == task.id,
                    Notification.type == "DEADLINE_TOMORROW",
                    Notification.is_read == False,
                )).limit(1)
            )
            if existing.scalar_one_or_none():
                continue
            db.add(Notification(
                user_id=task.assigned_to_id,
                title="Deadline warning",
                message=f"{task.title} is approaching its deadline.",
                type="DEADLINE_TOMORROW",
                related_task_id=task.id,
            ))
            created += 1
        await add_job_log(db, "create_deadline_warnings", created)
        await db.commit()
        return created


async def recalculate_kpis() -> int:
    async with AsyncSessionLocal() as db:
        service = KpiService(db)
        count = 0
        for division in ("AUDIT", "COMPLIANCE", "MONITORING", "ICCD"):
            await service.calculate_snapshot(division=division)
            count += 1
        await add_job_log(db, "recalculate_kpis", count)
        await db.commit()
        return count


async def cleanup_notifications(days: int = 90) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    async with AsyncSessionLocal() as db:
        result = await db.execute(delete(Notification).where(and_(Notification.is_read == True, Notification.created_at < cutoff)))
        count = result.rowcount or 0
        await add_job_log(db, "cleanup_notifications", count)
        await db.commit()
        return count


async def cleanup_soft_deleted_files(days: int = 30) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(FileAttachment).where(and_(FileAttachment.is_deleted == True, FileAttachment.deleted_at < cutoff)))
        attachments = result.scalars().all()
        storage_base = Path(settings.STORAGE_BASE_PATH).resolve()
        for attachment in attachments:
            path = (storage_base / "tasks" / str(attachment.task_id) / attachment.storage_filename).resolve()
            if path.is_relative_to(storage_base) and path.exists() and path.is_file():
                path.unlink()
            await db.delete(attachment)
        await add_job_log(db, "cleanup_soft_deleted_files", len(attachments))
        await db.commit()
        return len(attachments)


async def cleanup_report_files(days: int = 7) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    reports_path = Path(settings.STORAGE_BASE_PATH).resolve() / "reports"
    reports_path.mkdir(parents=True, exist_ok=True)
    count = 0
    for report in reports_path.glob("iccd-report-*"):
        modified_at = datetime.fromtimestamp(report.stat().st_mtime, tz=timezone.utc)
        if modified_at < cutoff and report.is_file():
            report.unlink()
            count += 1
    async with AsyncSessionLocal() as db:
        await add_job_log(db, "cleanup_report_files", count)
        await db.commit()
    return count


async def monitor_storage_usage() -> int:
    async with AsyncSessionLocal() as db:
        usage = OperationService(db).storage_usage()
        if usage["usage_percent"] < usage["warning_threshold"]:
            await add_job_log(db, "monitor_storage_usage", 0)
            await db.commit()
            return 0

        admins = (
            await db.execute(select(User).where(User.role == "SUPER_ADMIN", User.status == "ACTIVE"))
        ).scalars().all()
        created = 0
        for admin in admins:
            existing = await db.execute(
                select(Notification.id).where(and_(
                    Notification.user_id == admin.id,
                    Notification.type == "SYSTEM_WARNING",
                    Notification.title == "Storage usage warning",
                    Notification.is_read == False,
                )).limit(1)
            )
            if existing.scalar_one_or_none():
                continue
            db.add(Notification(
                user_id=admin.id,
                title="Storage usage warning",
                message=(
                    f"Storage usage is {usage['usage_percent']}%. "
                    f"Uploads are blocked at {usage['block_threshold']}%."
                ),
                type="SYSTEM_WARNING",
            ))
            created += 1
        await add_job_log(db, "monitor_storage_usage", created)
        await db.commit()
        return created


async def trigger_scheduled_backup() -> int:
    async with AsyncSessionLocal() as db:
        await OperationService(db).trigger_scheduled_backup()
        await add_job_log(db, "trigger_scheduled_backup", 1)
        await db.commit()
        return 1


def start_scheduler() -> None:
    if not settings.SCHEDULER_ENABLED or scheduler.running:
        return
    scheduler.add_job(detect_overdue_tasks, "interval", minutes=30, id="detect_overdue_tasks", replace_existing=True)
    scheduler.add_job(create_deadline_warnings, "cron", hour=8, minute=0, id="deadline_warnings", replace_existing=True)
    scheduler.add_job(recalculate_kpis, "cron", hour=1, minute=0, id="kpi_recalculation", replace_existing=True)
    scheduler.add_job(trigger_scheduled_backup, "cron", hour=2, minute=0, id="scheduled_backup", replace_existing=True)
    scheduler.add_job(monitor_storage_usage, "cron", hour=2, minute=10, id="storage_monitor", replace_existing=True)
    scheduler.add_job(cleanup_notifications, "cron", hour=2, minute=30, id="notification_cleanup", replace_existing=True)
    scheduler.add_job(cleanup_soft_deleted_files, "cron", hour=3, minute=0, id="soft_delete_cleanup", replace_existing=True)
    scheduler.add_job(cleanup_report_files, "cron", hour=3, minute=15, id="report_cleanup", replace_existing=True)
    scheduler.start()


def stop_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown()
