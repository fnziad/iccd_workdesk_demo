from typing import List, Tuple, Optional
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func, desc, or_
from sqlalchemy.orm import joinedload
from app.models.models import ActivityLog, User


class ActivityLogRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def list_logs(
        self,
        viewer_id: int,
        viewer_role: str,
        viewer_division: str,
        viewer_wing: Optional[str] = None,
        action: Optional[str] = None,
        division: Optional[str] = None,
        actor_id: Optional[int] = None,
        actor_search: Optional[str] = None,
        target_type: Optional[str] = None,
        target_id: Optional[str] = None,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
        limit: int = 50,
        page: int = 1,
    ) -> Tuple[List[ActivityLog], int]:
        conditions = []
        if viewer_role == "EMPLOYEE":
            conditions.append(ActivityLog.actor_id == viewer_id)
        elif viewer_role in ("AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"):
            conditions.append(ActivityLog.division == viewer_division)
        elif viewer_role == "WING_HEAD":
            conditions.append(ActivityLog.division == viewer_division)
            conditions.append(ActivityLog.actor.has(User.wing == viewer_wing))

        if action:
            conditions.append(ActivityLog.action == action)
        if division:
            conditions.append(ActivityLog.division == division)
        if actor_id:
            conditions.append(ActivityLog.actor_id == actor_id)
        if actor_search:
            search = f"%{actor_search.strip()}%"
            conditions.append(ActivityLog.actor.has(or_(
                User.name.ilike(search),
                User.employee_id.ilike(search),
                User.designation.ilike(search),
            )))
        if target_type:
            conditions.append(ActivityLog.target_type == target_type)
        if target_id:
            conditions.append(ActivityLog.target_id.ilike(f"%{target_id.strip()}%"))
        if date_from:
            conditions.append(ActivityLog.created_at >= date_from)
        if date_to:
            conditions.append(ActivityLog.created_at <= date_to)

        where = and_(*conditions) if conditions else None

        count_q = select(func.count()).select_from(ActivityLog)
        if where is not None:
            count_q = count_q.where(where)
        total = (await self.db.execute(count_q)).scalar() or 0

        q = select(ActivityLog).options(joinedload(ActivityLog.actor)).order_by(desc(ActivityLog.created_at)).limit(limit).offset((page - 1) * limit)
        if where is not None:
            q = q.where(where)

        result = await self.db.execute(q)
        return result.scalars().all(), total

    async def create(self, data: dict) -> ActivityLog:
        log = ActivityLog(**data)
        self.db.add(log)
        await self.db.flush()
        return log
