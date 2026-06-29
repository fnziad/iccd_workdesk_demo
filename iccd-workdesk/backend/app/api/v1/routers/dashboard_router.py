from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.repositories.task_repo import TaskRepository
from app.schemas.schemas import DashboardStats, DashboardOverview, DivisionBreakdown, MonthlyTrend, KpiOut, OkResponse
from app.services.kpi_service import KpiService
from app.services.operation_service import OperationService
from app.jobs import scheduler as job_scheduler

router = APIRouter()

DIVISION_SCOPED_ROLES = {"AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"}
GLOBAL_DASHBOARD_ROLES = {"SUPER_ADMIN", "ICCD_HEAD"}


def resolve_dashboard_scope(current_user: User, division: Optional[str] = None, wing: Optional[str] = None) -> tuple[Optional[str], Optional[str], Optional[int]]:
    """Return enforced dashboard scope as division, wing, user_id.

    The frontend may send convenient filters, but role hierarchy is enforced here.
    """
    if current_user.role == "EMPLOYEE":
        return None, None, current_user.id
    if current_user.role == "WING_HEAD":
        return current_user.division, current_user.wing, None
    if current_user.role in DIVISION_SCOPED_ROLES:
        return current_user.division, wing if wing and wing != "ALL" else None, None
    if current_user.role in GLOBAL_DASHBOARD_ROLES:
        scoped_division = division if division and division != "ALL" else None
        scoped_wing = wing if wing and wing != "ALL" else None
        return scoped_division, scoped_wing, None
    return None, None, current_user.id

@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats(
    division: Optional[str] = None,
    wing: Optional[str] = None,
    status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from datetime import datetime
    repo = TaskRepository(db)

    req_division, req_wing, user_id_scope = resolve_dashboard_scope(current_user, division, wing)
    req_status = status if status and status != "ALL" else None
    
    dt_from = datetime.fromisoformat(date_from) if date_from else None
    dt_to = datetime.fromisoformat(date_to) if date_to else None
    
    overview_raw = await repo.get_stats_overview(
        division=req_division, 
        wing=req_wing,
        user_id=user_id_scope,
        status=req_status,
        date_from=dt_from,
        date_to=dt_to
    )
    
    overview = DashboardOverview(
        total=overview_raw.get("total", 0),
        not_started=overview_raw.get("not_started", 0),
        in_progress=overview_raw.get("in_progress", 0),
        completed=overview_raw.get("completed", 0),
        overdue=overview_raw.get("overdue", 0),
        urgent=overview_raw.get("urgent", 0),
        due_soon=overview_raw.get("due_soon", 0),
    )
    
    division_data = []
    monthly_data = []
    
    # Only scoped leadership sees division and monthly trends
    if current_user.role != "EMPLOYEE":
        div_raw = await repo.get_division_breakdown(
            viewer_division=req_division,
            viewer_wing=req_wing,
            status=req_status,
            date_from=dt_from,
            date_to=dt_to
        )
        division_data = [DivisionBreakdown(**r) for r in div_raw]
        
        mon_raw = await repo.get_monthly_trend(viewer_division=req_division, viewer_wing=req_wing)
        monthly_data = [MonthlyTrend(**r) for r in mon_raw]
        
    return DashboardStats(
        overview=overview,
        division_breakdown=division_data,
        monthly_trend=monthly_data
    )

@router.get("/recent-tasks")
async def get_recent_tasks(
    division: Optional[str] = None,
    wing: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    repo = TaskRepository(db)
    scoped_division, scoped_wing, _ = resolve_dashboard_scope(current_user, division, wing)
    tasks = await repo.get_recent_tasks(
        viewer_id=current_user.id,
        viewer_role=current_user.role,
        viewer_division=current_user.division,
        viewer_wing=current_user.wing,
        division=scoped_division,
        wing=scoped_wing,
        limit=8
    )
    return [
        {
            "id": t.id,
            "trackingId": t.tracking_id,
            "title": t.title,
            "division": t.division,
            "priority": t.priority,
            "status": t.status,
            "assigneeName": t.assignee.name if t.assignee else None,
            "deadline": t.deadline.isoformat() if t.deadline else None,
        }
        for t in tasks
    ]

@router.get("/employee-workload")
async def get_employee_workload(
    division: Optional[str] = None,
    wing: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if current_user.role == "EMPLOYEE":
        return []
        
    repo = TaskRepository(db)
    viewer_division, viewer_wing, _ = resolve_dashboard_scope(current_user, division, wing)
    
    workload = await repo.get_employee_workload(viewer_division=viewer_division, viewer_wing=viewer_wing)
    # Convert dict keys to camelCase for the frontend if needed, or stick to schema
    # Pydantic schemas defined in schemas.py: EmployeeWorkloadItem
    
    return [
        {
            "id": w["id"],
            "name": w["name"],
            "employeeId": w["employee_id"],
            "designation": w["designation"],
            "division": w["division"],
            "wing": w["wing"],
            "status": w["status"],
            "activeTasks": w["active_tasks"],
            "overdueTasks": w["overdue_tasks"],
            "isOverloaded": w["is_overloaded"],
            "isBottleneck": w["is_bottleneck"]
        } for w in workload
    ]


@router.get("/wing-workload")
async def get_wing_workload(
    division: Optional[str] = None,
    wing: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role == "EMPLOYEE":
        return []
    repo = TaskRepository(db)
    scoped_division, scoped_wing, _ = resolve_dashboard_scope(current_user, division, wing)
    rows = await repo.get_wing_breakdown(viewer_division=scoped_division, viewer_wing=scoped_wing)
    return [
        {
            "division": row["division"],
            "wing": row["wing"],
            "total": row["total"] or 0,
            "active": row["active"] or 0,
            "notStarted": row["not_started"] or 0,
            "inProgress": row["in_progress"] or 0,
            "completed": row["completed"] or 0,
            "overdue": row["overdue"] or 0,
            "urgent": row["urgent"] or 0,
        }
        for row in rows
    ]


@router.get("/priority-breakdown")
async def get_priority_breakdown(
    division: Optional[str] = None,
    wing: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    repo = TaskRepository(db)
    scoped_division, scoped_wing, user_id = resolve_dashboard_scope(current_user, division, wing)
    if user_id:
        return []
    rows = await repo.get_priority_breakdown(viewer_division=scoped_division, viewer_wing=scoped_wing)
    return [
        {
            "priority": row["priority"],
            "total": row["total"] or 0,
            "open": row["open"] or 0,
            "overdue": row["overdue"] or 0,
        }
        for row in rows
    ]


@router.get("/performers")
async def get_performer_overview(
    division: Optional[str] = None,
    wing: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role == "EMPLOYEE":
        raise HTTPException(status_code=403, detail="Forbidden")
    repo = TaskRepository(db)
    viewer_division, viewer_wing, _ = resolve_dashboard_scope(current_user, division, wing)
    performers = await repo.get_performer_analytics(viewer_division=viewer_division, viewer_wing=viewer_wing, limit=12)
    return [
        {
            "id": p["id"],
            "name": p["name"],
            "employeeId": p["employee_id"],
            "designation": p["designation"],
            "division": p["division"],
            "wing": p["wing"],
            "totalTasks": p["total_tasks"] or 0,
            "completedTasks": p["completed_tasks"] or 0,
            "overdueTasks": p["overdue_tasks"] or 0,
            "onTimeTasks": p["on_time_tasks"] or 0,
            "completionRate": p["completion_rate"],
            "onTimeRate": p["on_time_rate"],
            "performanceScore": p["performance_score"],
            "band": p["band"],
        }
        for p in performers
    ]

@router.get("/storage-stats")
async def get_storage_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if current_user.role != "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="Forbidden")
        
    from sqlalchemy import text
    
    # PostgreSQL exposes pg_database_size; local/offline dev databases may not.
    db_size = 0
    try:
        db_size_q = await db.execute(text("SELECT pg_database_size(current_database())"))
        db_size = db_size_q.scalar() or 0
    except Exception:
        await db.rollback()
    
    # Query row counts for key tables
    counts = {}
    for table in ["users", "tasks", "activity_logs", "notifications", "file_attachments"]:
        try:
            q = await db.execute(text(f"SELECT count(*) FROM {table}"))
            counts[table] = q.scalar() or 0
        except Exception:
            await db.rollback()
            counts[table] = 0
        
    operation_service = OperationService(db)
    storage_usage = operation_service.storage_usage()
    bind = db.get_bind()
    return {
        "engine": str(bind.dialect.name).upper() if bind else "Unknown",
        "database_size_bytes": db_size,
        "database_size_mb": round(db_size / (1024 * 1024), 2),
        "backup_schedule": "Daily at 02:00 AM",
        "retention_period": "30 Days",
        "storage_warning_threshold": storage_usage["warning_threshold"],
        "upload_block_threshold": storage_usage["block_threshold"],
        "storage_usage_percent": storage_usage["usage_percent"],
        "storage_path": storage_usage["storage_path"],
        "storage_total_bytes": storage_usage["total_bytes"],
        "storage_free_bytes": storage_usage["free_bytes"],
        "uploads_blocked": storage_usage["uploads_blocked"],
        "counts": counts
    }


@router.get("/kpi-snapshots", response_model=list[KpiOut])
async def list_kpi_snapshots(
    division: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role == "EMPLOYEE":
        raise HTTPException(status_code=403, detail="Forbidden")
    scoped_division, _, _ = resolve_dashboard_scope(current_user, division)
    service = KpiService(db)
    return await service.latest_snapshots(division=scoped_division, limit=limit)


@router.post("/kpi-recalculate", response_model=KpiOut)
async def recalculate_kpi_snapshot(
    division: Optional[str] = None,
    user_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role == "EMPLOYEE":
        raise HTTPException(status_code=403, detail="Forbidden")
    scoped_division, _, _ = resolve_dashboard_scope(current_user, division)
    service = KpiService(db)
    snapshot = await service.calculate_snapshot(division=scoped_division, user_id=user_id)
    await db.commit()
    return snapshot


@router.post("/backup/manual")
async def trigger_manual_backup(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role != "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="Forbidden")
    service = OperationService(db)
    result = await service.trigger_manual_backup(current_user)
    await db.commit()
    return result


@router.post("/jobs/{job_name}/run")
async def run_job_now(
    job_name: str,
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="Forbidden")
    jobs = {
        "overdue": job_scheduler.detect_overdue_tasks,
        "deadline-warnings": job_scheduler.create_deadline_warnings,
        "kpi": job_scheduler.recalculate_kpis,
        "scheduled-backup": job_scheduler.trigger_scheduled_backup,
        "storage-monitor": job_scheduler.monitor_storage_usage,
        "notification-cleanup": job_scheduler.cleanup_notifications,
        "soft-delete-cleanup": job_scheduler.cleanup_soft_deleted_files,
        "report-cleanup": job_scheduler.cleanup_report_files,
    }
    job = jobs.get(job_name)
    if not job:
        raise HTTPException(status_code=404, detail={"code": "UNKNOWN_JOB", "message": "Unknown job"})
    count = await job()
    return {"success": True, "job": job_name, "count": count}
