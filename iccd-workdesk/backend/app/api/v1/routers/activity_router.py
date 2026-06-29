from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from datetime import datetime
from typing import Optional

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.repositories.activity_repo import ActivityLogRepository
from app.schemas.schemas import ActivityLogListResponse

router = APIRouter()

@router.get("", response_model=ActivityLogListResponse)
async def list_activity_logs(
    action: Optional[str] = None,
    division: Optional[str] = None,
    actor_id: Optional[int] = None,
    actor_search: Optional[str] = None,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    repo = ActivityLogRepository(db)
    
    logs, total = await repo.list_logs(
        viewer_id=current_user.id,
        viewer_role=current_user.role,
        viewer_division=current_user.division,
        viewer_wing=current_user.wing,
        action=action,
        division=division,
        actor_id=actor_id,
        actor_search=actor_search,
        target_type=target_type,
        target_id=target_id,
        date_from=date_from,
        date_to=date_to,
        page=page,
        limit=limit
    )
    
    return ActivityLogListResponse(
        logs=[{
            "id": log.id,
            "actor_id": log.actor_id,
            "actor_name": log.actor.name,
            "actor_employee_id": log.actor.employee_id,
            "action": log.action,
            "target_type": log.target_type,
            "target_id": log.target_id,
            "meta": log.meta,
            "ip_address": log.ip_address if current_user.role in {"SUPER_ADMIN", "ICCD_HEAD"} else None,
            "division": log.division,
            "created_at": log.created_at
        } for log in logs],
        meta={"total": total, "page": page, "limit": limit, "total_pages": (total + limit - 1) // limit}
    )
