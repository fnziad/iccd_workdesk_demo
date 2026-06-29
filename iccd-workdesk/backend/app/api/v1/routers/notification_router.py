from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.repositories.notification_repo import NotificationRepository
from app.schemas.schemas import NotificationListResponse, OkResponse

router = APIRouter()

@router.get("", response_model=NotificationListResponse)
async def list_notifications(
    unread_only: bool = False,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    repo = NotificationRepository(db)
    
    notifications, total = await repo.list_notifications(
        user_id=current_user.id,
        unread_only=unread_only,
        limit=limit,
        page=page
    )
    
    unread_count = await repo.get_unread_count(current_user.id)
    
    return NotificationListResponse(
        notifications=[{
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "type": n.type,
            "related_task_id": n.related_task_id,
            "is_read": n.is_read,
            "created_at": n.created_at
        } for n in notifications],
        unread_count=unread_count
    )

@router.put("/read-all", response_model=OkResponse)
async def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    repo = NotificationRepository(db)
    await repo.mark_all_read(current_user.id)
    await db.commit()
    return OkResponse()

@router.put("/{notification_id}/read", response_model=OkResponse)
async def mark_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    repo = NotificationRepository(db)
    await repo.mark_read(notification_id, current_user.id)
    await db.commit()
    return OkResponse()
