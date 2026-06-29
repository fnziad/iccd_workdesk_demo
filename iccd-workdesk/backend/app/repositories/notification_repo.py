from typing import List, Tuple
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func, desc
from app.models.models import Notification


class NotificationRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def list_notifications(
        self, user_id: int, unread_only: bool = False, limit: int = 50, page: int = 1
    ) -> Tuple[List[Notification], int]:
        conditions = [Notification.user_id == user_id]
        if unread_only:
            conditions.append(Notification.is_read == False)

        where = and_(*conditions)
        total = (await self.db.execute(select(func.count()).select_from(Notification).where(where))).scalar() or 0

        q = select(Notification).where(where).order_by(desc(Notification.created_at)).limit(limit).offset((page - 1) * limit)
        result = await self.db.execute(q)
        return result.scalars().all(), total

    async def get_unread_count(self, user_id: int) -> int:
        where = and_(Notification.user_id == user_id, Notification.is_read == False)
        return (await self.db.execute(select(func.count()).select_from(Notification).where(where))).scalar() or 0

    async def mark_read(self, notification_id: int, user_id: int) -> bool:
        result = await self.db.execute(
            select(Notification).where(and_(Notification.id == notification_id, Notification.user_id == user_id))
        )
        notif = result.scalar_one_or_none()
        if notif:
            notif.is_read = True
            await self.db.flush()
            return True
        return False

    async def mark_all_read(self, user_id: int) -> None:
        result = await self.db.execute(
            select(Notification).where(and_(Notification.user_id == user_id, Notification.is_read == False))
        )
        for notif in result.scalars().all():
            notif.is_read = True
        await self.db.flush()

    async def create(self, data: dict) -> Notification:
        notif = Notification(**data)
        self.db.add(notif)
        await self.db.flush()
        return notif
