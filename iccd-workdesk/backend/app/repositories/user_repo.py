"""User repository — all database queries for users."""
from typing import Optional, List, Tuple
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, case, and_, or_
from app.models.models import User, Task, Session


class UserRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, user_id: int) -> Optional[User]:
        result = await self.db.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    async def get_by_employee_id(self, employee_id: str) -> Optional[User]:
        result = await self.db.execute(select(User).where(User.employee_id == employee_id))
        return result.scalar_one_or_none()

    async def create_session(self, user_id: int, expires_at: datetime, ip_address: Optional[str] = None) -> Session:
        session = Session(user_id=user_id, expires_at=expires_at, ip_address=ip_address)
        self.db.add(session)
        await self.db.flush()
        return session

    async def get_active_session(self, session_id: str) -> Optional[Session]:
        now = datetime.now(timezone.utc)
        result = await self.db.execute(
            select(Session).where(and_(
                Session.id == session_id,
                Session.is_invalidated == False,
                Session.expires_at > now,
            ))
        )
        return result.scalar_one_or_none()

    async def touch_session(self, session: Session) -> None:
        session.last_active_at = datetime.now(timezone.utc)
        await self.db.flush()

    async def invalidate_session(self, session_id: str) -> bool:
        result = await self.db.execute(select(Session).where(Session.id == session_id))
        session = result.scalar_one_or_none()
        if not session:
            return False
        session.is_invalidated = True
        await self.db.flush()
        return True

    async def invalidate_user_sessions(self, user_id: int) -> int:
        result = await self.db.execute(
            select(Session).where(and_(Session.user_id == user_id, Session.is_invalidated == False))
        )
        sessions = result.scalars().all()
        for session in sessions:
            session.is_invalidated = True
        await self.db.flush()
        return len(sessions)

    async def list_users(
        self,
        division: Optional[str] = None,
        wing: Optional[str] = None,
        role: Optional[str] = None,
        status: Optional[str] = None,
        search: Optional[str] = None,
        page: int = 1,
        limit: int = 50,
        viewer_id: Optional[int] = None,
        viewer_role: Optional[str] = None,
        viewer_division: Optional[str] = None,
        viewer_wing: Optional[str] = None,
    ) -> Tuple[List[User], int]:
        conditions = []
        # Scope enforcement
        if viewer_role == "EMPLOYEE":
            if division and division == viewer_division:
                conditions.append(User.division == viewer_division)
                conditions.append(User.status == "ACTIVE")
            else:
                conditions.append(User.id == viewer_id)
        elif viewer_role == "AUDIT_HEAD":
            conditions.append(User.division == "AUDIT")
        elif viewer_role == "COMPLIANCE_HEAD":
            conditions.append(User.division == "COMPLIANCE")
        elif viewer_role == "MONITORING_HEAD":
            conditions.append(User.division == "MONITORING")
        elif viewer_role == "WING_HEAD" and viewer_wing:
            conditions.append(User.wing == viewer_wing)

        if division:
            conditions.append(User.division == division)
        if wing:
            conditions.append(User.wing == wing)
        if role:
            conditions.append(User.role == role)
        if status:
            conditions.append(User.status == status)
        if search:
            conditions.append(or_(
                User.name.ilike(f"%{search}%"),
                User.employee_id.ilike(f"%{search}%"),
                User.phone.ilike(f"%{search}%"),
                User.email.ilike(f"%{search}%"),
            ))

        where = and_(*conditions) if conditions else None
        count_q = select(func.count()).select_from(User)
        if where is not None:
            count_q = count_q.where(where)
        total = (await self.db.execute(count_q)).scalar() or 0

        q = select(User).order_by(User.name)
        if where is not None:
            q = q.where(where)
        q = q.limit(limit).offset((page - 1) * limit)
        result = await self.db.execute(q)
        return result.scalars().all(), total

    async def get_task_stats(self, user_id: int) -> dict:
        q = select(
            func.count().label("total"),
            func.sum(case((Task.status == "COMPLETED", 1), else_=0)).label("completed"),
            func.sum(case((Task.status == "IN_PROGRESS", 1), else_=0)).label("in_progress"),
            func.sum(case((Task.status == "OVERDUE", 1), else_=0)).label("overdue"),
            func.sum(case((Task.status == "NOT_STARTED", 1), else_=0)).label("not_started"),
        ).where(and_(Task.assigned_to_id == user_id, Task.is_deleted == False))
        result = await self.db.execute(q)
        row = result.mappings().one_or_none()
        if not row:
            return {"total": 0, "completed": 0, "in_progress": 0, "overdue": 0, "not_started": 0}
        return {k: (v or 0) for k, v in row.items()}

    async def create(self, data: dict) -> User:
        user = User(**data)
        self.db.add(user)
        await self.db.flush()
        return user

    async def update(self, user: User, data: dict) -> User:
        for k, v in data.items():
            setattr(user, k, v)
        await self.db.flush()
        return user

    async def list_by_division_for_assignment(
        self, division: str, wing: Optional[str] = None, limit: int = 200
    ) -> List[User]:
        conditions = [User.division == division, User.status == "ACTIVE"]
        if wing:
            conditions.append(User.wing == wing)
        q = select(User).where(and_(*conditions)).order_by(User.name).limit(limit)
        result = await self.db.execute(q)
        return result.scalars().all()
