from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.models import KpiSnapshot, Task


def kpi_band(score: int) -> str:
    if score >= 90:
        return "A"
    if score >= 80:
        return "B"
    if score >= 65:
        return "C"
    if score >= 50:
        return "D"
    return "E"


class KpiService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def calculate_snapshot(
        self,
        *,
        period: str = "monthly",
        period_start: Optional[datetime] = None,
        period_end: Optional[datetime] = None,
        user_id: Optional[int] = None,
        division: Optional[str] = None,
        wing: Optional[str] = None,
    ) -> KpiSnapshot:
        now = datetime.now(timezone.utc)
        period_end = period_end or now
        period_start = period_start or datetime(now.year, now.month, 1, tzinfo=timezone.utc)

        conditions = [
            Task.is_deleted == False,
            Task.created_at >= period_start,
            Task.created_at <= period_end,
        ]
        if user_id:
            conditions.append(Task.assigned_to_id == user_id)
        if division:
            conditions.append(Task.division == division)
        if wing:
            conditions.append(Task.wing == wing)

        total = (await self.db.execute(select(func.count(Task.id)).where(and_(*conditions)))).scalar() or 0
        completed_conditions = [*conditions, Task.status == "COMPLETED"]
        completed = (await self.db.execute(select(func.count(Task.id)).where(and_(*completed_conditions)))).scalar() or 0
        overdue = (await self.db.execute(select(func.count(Task.id)).where(and_(*conditions, Task.status == "OVERDUE")))).scalar() or 0
        on_time = (
            await self.db.execute(
                select(func.count(Task.id)).where(
                    and_(
                        *completed_conditions,
                        Task.completed_at != None,
                        Task.deadline != None,
                        Task.completed_at <= Task.deadline,
                    )
                )
            )
        ).scalar() or 0

        completion_rate = round((completed / total) * 100) if total else 0
        on_time_rate = round((on_time / completed) * 100) if completed else 0
        overdue_rate = round((overdue / total) * 100) if total else 0
        score = max(0, min(100, round((completion_rate * 0.55) + (on_time_rate * 0.35) + ((100 - overdue_rate) * 0.10))))

        snapshot = KpiSnapshot(
            user_id=user_id,
            division=division,
            wing=wing,
            period=period,
            period_start=period_start,
            period_end=period_end,
            total_tasks=total,
            completed_tasks=completed,
            on_time_tasks=on_time,
            overdue_tasks=overdue,
            avg_completion_days=None,
            completion_rate=completion_rate,
            on_time_rate=on_time_rate,
            overdue_rate=overdue_rate,
            score=score,
            band=kpi_band(score),
            calculated_at=now,
        )
        self.db.add(snapshot)
        await self.db.flush()
        return snapshot

    async def latest_snapshots(self, *, division: Optional[str] = None, limit: int = 50) -> list[KpiSnapshot]:
        conditions = []
        if division:
            conditions.append(KpiSnapshot.division == division)
        q = select(KpiSnapshot).order_by(KpiSnapshot.calculated_at.desc()).limit(limit)
        if conditions:
            q = q.where(and_(*conditions))
        result = await self.db.execute(q)
        return result.scalars().all()
