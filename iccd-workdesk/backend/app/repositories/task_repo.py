"""Task repository — all database queries for tasks."""
from typing import Optional, List, Tuple
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, case, and_, or_, desc, asc
from sqlalchemy.orm import selectinload, joinedload
from app.models.models import Task, TaskUpdate, Subtask, TeamMember, TaskForwardingHistory, PartnershipRequest, FileAttachment, User


class TaskRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, task_id: int, include_relations: bool = False) -> Optional[Task]:
        q = select(Task).where(and_(Task.id == task_id, Task.is_deleted == False))
        if include_relations:
            q = q.options(
                selectinload(Task.creator),
                selectinload(Task.assignee),
                selectinload(Task.updates).selectinload(TaskUpdate.user),
                selectinload(Task.subtasks).selectinload(Subtask.assignee),
                selectinload(Task.team_members).selectinload(TeamMember.user),
                selectinload(Task.forwarding_history).selectinload(TaskForwardingHistory.from_user),
                selectinload(Task.forwarding_history).selectinload(TaskForwardingHistory.to_user),
                selectinload(Task.attachments).selectinload(FileAttachment.uploaded_by),
                selectinload(Task.partnership_requests).selectinload(PartnershipRequest.requester),
                selectinload(Task.partnership_requests).selectinload(PartnershipRequest.partner),
            )
        result = await self.db.execute(q)
        return result.scalar_one_or_none()

    async def list_tasks(
        self,
        viewer_id: int,
        viewer_role: str,
        viewer_division: str,
        viewer_wing: Optional[str] = None,
        division: Optional[str] = None,
        wing: Optional[str] = None,
        status: Optional[str] = None,
        priority: Optional[str] = None,
        task_type: Optional[str] = None,
        search: Optional[str] = None,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
        page: int = 1,
        limit: int = 30,
        order_by: str = "created_at",
        order_dir: str = "desc",
    ) -> Tuple[List[Task], int]:
        conditions = [Task.is_deleted == False]

        # RBAC scoping
        if viewer_role == "EMPLOYEE":
            conditions.append(or_(
                Task.assigned_to_id == viewer_id,
                Task.created_by_id == viewer_id,
                Task.team_leader_id == viewer_id,
                Task.team_members.any(TeamMember.user_id == viewer_id),
                Task.subtasks.any(Subtask.assigned_to_id == viewer_id),
                Task.partnership_requests.any(and_(
                    PartnershipRequest.partner_id == viewer_id,
                    PartnershipRequest.status == "APPROVED",
                )),
            ))
        elif viewer_role in ("AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"):
            conditions.append(Task.division == viewer_division)
        elif viewer_role == "WING_HEAD" and viewer_wing:
            conditions.append(and_(
                Task.division == viewer_division,
                Task.wing == viewer_wing,
            ))
        # ICCD_HEAD and SUPER_ADMIN see all

        if division:
            conditions.append(Task.division == division)
        if wing:
            conditions.append(Task.wing == wing)
        if status:
            conditions.append(Task.status == status)
        if priority:
            conditions.append(Task.priority == priority)
        if task_type:
            conditions.append(Task.task_type == task_type)
        if search:
            conditions.append(or_(
                Task.title.ilike(f"%{search}%"),
                Task.tracking_id.ilike(f"%{search}%"),
                Task.description.ilike(f"%{search}%"),
                Task.received_from.ilike(f"%{search}%"),
            ))
        if date_from:
            conditions.append(Task.created_at >= date_from)
        if date_to:
            conditions.append(Task.created_at <= date_to)

        where = and_(*conditions)
        total = (await self.db.execute(select(func.count()).select_from(Task).where(where))).scalar() or 0

        sort_col = getattr(Task, order_by, Task.created_at)
        order = desc(sort_col) if order_dir == "desc" else asc(sort_col)
        q = (
            select(Task)
            .options(joinedload(Task.creator), joinedload(Task.assignee))
            .where(where)
            .order_by(order)
            .limit(limit)
            .offset((page - 1) * limit)
        )
        result = await self.db.execute(q)
        return result.scalars().unique().all(), total

    async def list_deleted(self, limit: int = 100) -> List[Task]:
        q = (
            select(Task)
            .options(joinedload(Task.creator), joinedload(Task.assignee))
            .where(Task.is_deleted == True)
            .order_by(desc(Task.deleted_at))
            .limit(limit)
        )
        result = await self.db.execute(q)
        return result.scalars().unique().all()

    async def create(self, data: dict) -> Task:
        task = Task(**data)
        self.db.add(task)
        await self.db.flush()
        if not task.tracking_id:
            task.tracking_id = self.build_tracking_id(task)
            await self.db.flush()
        await self.db.refresh(task)
        return task

    def build_tracking_id(self, task: Task) -> str:
        division_code = {
            "AUDIT": "AUD",
            "COMPLIANCE": "COM",
            "MONITORING": "MON",
            "ICCD": "ICCD",
        }.get(task.division, task.division[:3].upper())
        wing_code = "".join(word[0] for word in (task.wing or task.task_type or "GEN").replace("&", " ").replace("/", " ").split())[:4].upper()
        year = (task.assignment_date or task.created_at or datetime.now(timezone.utc)).year
        return f"{division_code}-{wing_code}-{year}-{task.id:05d}"

    async def update(self, task: Task, data: dict) -> Task:
        for k, v in data.items():
            setattr(task, k, v)
        task.updated_at = datetime.now(timezone.utc)
        await self.db.flush()
        return task

    async def add_update(self, task_id: int, user_id: int, content: str, status: Optional[str] = None) -> TaskUpdate:
        entry = TaskUpdate(task_id=task_id, user_id=user_id, content=content, status_at_update=status)
        self.db.add(entry)
        await self.db.flush()
        return entry

    async def create_subtask(self, data: dict) -> Subtask:
        subtask = Subtask(**data)
        self.db.add(subtask)
        await self.db.flush()
        if not subtask.tracking_id:
            task = await self.get_by_id(subtask.task_id)
            parent_id = task.tracking_id if task and task.tracking_id else f"TASK-{subtask.task_id}"
            subtask.tracking_id = f"{parent_id}-S{subtask.id:03d}"
            await self.db.flush()
        return subtask

    async def get_subtask(self, subtask_id: int) -> Optional[Subtask]:
        result = await self.db.execute(select(Subtask).where(Subtask.id == subtask_id))
        return result.scalar_one_or_none()

    async def update_subtask(self, subtask: Subtask, data: dict) -> Subtask:
        for k, v in data.items():
            setattr(subtask, k, v)
        await self.db.flush()
        return subtask

    async def add_forwarding_history(self, data: dict) -> TaskForwardingHistory:
        h = TaskForwardingHistory(**data)
        self.db.add(h)
        await self.db.flush()
        return h

    async def add_team_member(self, task_id: int, user_id: int, is_leader: bool = False) -> TeamMember:
        tm = TeamMember(task_id=task_id, user_id=user_id, is_leader=is_leader)
        self.db.add(tm)
        await self.db.flush()
        return tm

    async def remove_team_member(self, task_id: int, user_id: int) -> None:
        result = await self.db.execute(
            select(TeamMember).where(and_(TeamMember.task_id == task_id, TeamMember.user_id == user_id))
        )
        tm = result.scalar_one_or_none()
        if tm:
            await self.db.delete(tm)
            await self.db.flush()

    async def create_partnership_request(self, data: dict) -> PartnershipRequest:
        pr = PartnershipRequest(**data)
        self.db.add(pr)
        await self.db.flush()
        return pr

    async def get_partnership_request(self, request_id: int) -> Optional[PartnershipRequest]:
        result = await self.db.execute(
            select(PartnershipRequest)
            .options(
                joinedload(PartnershipRequest.requester),
                joinedload(PartnershipRequest.partner),
            )
            .where(PartnershipRequest.id == request_id)
        )
        return result.scalar_one_or_none()

    async def get_partnership_between(self, task_id: int, requester_id: int, partner_id: int) -> Optional[PartnershipRequest]:
        result = await self.db.execute(
            select(PartnershipRequest).where(and_(
                PartnershipRequest.task_id == task_id,
                PartnershipRequest.requester_id == requester_id,
                PartnershipRequest.partner_id == partner_id,
                PartnershipRequest.status.in_(["PENDING", "APPROVED"]),
            ))
        )
        return result.scalar_one_or_none()

    async def update_partnership(self, pr: PartnershipRequest, data: dict) -> PartnershipRequest:
        for k, v in data.items():
            setattr(pr, k, v)
        await self.db.flush()
        return pr

    async def add_file_attachment(self, data: dict) -> FileAttachment:
        fa = FileAttachment(**data)
        self.db.add(fa)
        await self.db.flush()
        return fa

    async def get_file_attachment(self, file_id: str) -> Optional[FileAttachment]:
        result = await self.db.execute(
            select(FileAttachment)
            .options(joinedload(FileAttachment.task), joinedload(FileAttachment.uploaded_by))
            .where(FileAttachment.id == file_id)
        )
        return result.scalar_one_or_none()

    async def soft_delete_file_attachment(self, attachment: FileAttachment) -> FileAttachment:
        attachment.is_deleted = True
        attachment.deleted_at = datetime.now(timezone.utc)
        await self.db.flush()
        return attachment

    async def mark_overdue(self) -> int:
        """Mark tasks as OVERDUE where deadline passed and status is still IN_PROGRESS or NOT_STARTED."""
        now = datetime.now(timezone.utc)
        conditions = and_(
            Task.is_deleted == False,
            Task.deadline < now,
            Task.status.in_(["IN_PROGRESS", "NOT_STARTED"]),
        )
        result = await self.db.execute(select(Task).where(conditions))
        tasks = result.scalars().all()
        for t in tasks:
            t.status = "OVERDUE"
        await self.db.flush()
        return len(tasks)

    async def get_stats_overview(
        self,
        division: Optional[str] = None,
        wing: Optional[str] = None,
        user_id: Optional[int] = None,
        status: Optional[str] = None,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
    ) -> dict:
        conditions = [Task.is_deleted == False]
        if division:
            conditions.append(Task.division == division)
        if wing:
            conditions.append(Task.wing == wing)
        if user_id:
            conditions.append(Task.assigned_to_id == user_id)
        if status:
            conditions.append(Task.status == status)
        if date_from:
            conditions.append(Task.created_at >= date_from)
        if date_to:
            conditions.append(Task.created_at <= date_to)

        now = datetime.now(timezone.utc)
        tomorrow = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)

        q = select(
            func.count().label("total"),
            func.sum(case((Task.status == "NOT_STARTED", 1), else_=0)).label("not_started"),
            func.sum(case((Task.status == "IN_PROGRESS", 1), else_=0)).label("in_progress"),
            func.sum(case((Task.status == "COMPLETED", 1), else_=0)).label("completed"),
            func.sum(case((Task.status == "OVERDUE", 1), else_=0)).label("overdue"),
            func.sum(case((Task.priority == "URGENT", 1), else_=0)).label("urgent"),
            func.sum(case((and_(Task.deadline != None, Task.deadline <= tomorrow, Task.status != "COMPLETED"), 1), else_=0)).label("due_soon"),
        ).where(and_(*conditions))

        result = await self.db.execute(q)
        row = result.mappings().one()
        return {k: (v or 0) for k, v in row.items()}

    async def get_division_breakdown(
        self,
        viewer_division: Optional[str] = None,
        viewer_wing: Optional[str] = None,
        status: Optional[str] = None,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
    ) -> list:
        conditions = [Task.is_deleted == False]
        if viewer_division:
            conditions.append(Task.division == viewer_division)
        if viewer_wing:
            conditions.append(Task.wing == viewer_wing)
        if status:
            conditions.append(Task.status == status)
        if date_from:
            conditions.append(Task.created_at >= date_from)
        if date_to:
            conditions.append(Task.created_at <= date_to)
        q = select(
            Task.division,
            func.count().label("total"),
            func.sum(case((Task.status == "COMPLETED", 1), else_=0)).label("completed"),
            func.sum(case((Task.status == "IN_PROGRESS", 1), else_=0)).label("in_progress"),
            func.sum(case((Task.status == "OVERDUE", 1), else_=0)).label("overdue"),
        ).where(and_(*conditions)).group_by(Task.division)
        result = await self.db.execute(q)
        return [dict(r) for r in result.mappings().all()]

    async def get_monthly_trend(self, months: int = 6, viewer_division: Optional[str] = None, viewer_wing: Optional[str] = None) -> list:
        conditions = [Task.is_deleted == False]
        if viewer_division:
            conditions.append(Task.division == viewer_division)
        if viewer_wing:
            conditions.append(Task.wing == viewer_wing)
        q = select(
            func.to_char(Task.created_at, "YYYY-MM").label("month"),
            func.count().label("total"),
            func.sum(case((Task.status == "COMPLETED", 1), else_=0)).label("completed"),
        ).where(and_(*conditions)).group_by("month").order_by("month").limit(months)
        result = await self.db.execute(q)
        return [dict(r) for r in result.mappings().all()]

    async def get_wing_breakdown(
        self,
        viewer_division: Optional[str] = None,
        viewer_wing: Optional[str] = None,
    ) -> list:
        conditions = [Task.is_deleted == False]
        if viewer_division:
            conditions.append(Task.division == viewer_division)
        if viewer_wing:
            conditions.append(Task.wing == viewer_wing)

        wing_label = func.coalesce(Task.wing, Task.division, "Unassigned").label("wing")
        q = (
            select(
                Task.division,
                wing_label,
                func.count(Task.id).label("total"),
                func.sum(case((Task.status == "NOT_STARTED", 1), else_=0)).label("not_started"),
                func.sum(case((Task.status == "IN_PROGRESS", 1), else_=0)).label("in_progress"),
                func.sum(case((Task.status == "COMPLETED", 1), else_=0)).label("completed"),
                func.sum(case((Task.status == "OVERDUE", 1), else_=0)).label("overdue"),
                func.sum(case((Task.priority == "URGENT", 1), else_=0)).label("urgent"),
            )
            .where(and_(*conditions))
            .group_by(Task.division, wing_label)
            .order_by(desc("overdue"), desc("urgent"), desc("total"), wing_label)
        )
        result = await self.db.execute(q)
        rows = result.mappings().all()
        return [
            {
                **dict(row),
                "active": (row["not_started"] or 0) + (row["in_progress"] or 0) + (row["overdue"] or 0),
            }
            for row in rows
        ]

    async def get_priority_breakdown(
        self,
        viewer_division: Optional[str] = None,
        viewer_wing: Optional[str] = None,
    ) -> list:
        conditions = [Task.is_deleted == False]
        if viewer_division:
            conditions.append(Task.division == viewer_division)
        if viewer_wing:
            conditions.append(Task.wing == viewer_wing)
        q = (
            select(
                Task.priority,
                func.count(Task.id).label("total"),
                func.sum(case((Task.status == "OVERDUE", 1), else_=0)).label("overdue"),
                func.sum(case((Task.status != "COMPLETED", 1), else_=0)).label("open"),
            )
            .where(and_(*conditions))
            .group_by(Task.priority)
            .order_by(desc("total"))
        )
        result = await self.db.execute(q)
        return [dict(row) for row in result.mappings().all()]

    async def get_recent_tasks(
        self,
        viewer_id: int,
        viewer_role: str,
        viewer_division: str,
        viewer_wing: Optional[str],
        division: Optional[str] = None,
        wing: Optional[str] = None,
        limit: int = 10,
    ) -> List[Task]:
        conditions = [Task.is_deleted == False]
        if viewer_role == "EMPLOYEE":
            conditions.append(or_(Task.assigned_to_id == viewer_id, Task.created_by_id == viewer_id))
        elif viewer_role in ("AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"):
            conditions.append(Task.division == viewer_division)
        elif viewer_role == "WING_HEAD" and viewer_wing:
            conditions.append(and_(Task.division == viewer_division, Task.wing == viewer_wing))
        if viewer_role in ("SUPER_ADMIN", "ICCD_HEAD"):
            if division:
                conditions.append(Task.division == division)
            if wing:
                conditions.append(Task.wing == wing)
        q = (
            select(Task)
            .options(joinedload(Task.assignee), joinedload(Task.creator))
            .where(and_(*conditions))
            .order_by(desc(Task.created_at))
            .limit(limit)
        )
        result = await self.db.execute(q)
        return result.scalars().unique().all()

    async def get_employee_workload(
        self, viewer_division: Optional[str] = None, viewer_wing: Optional[str] = None, limit: int = 50
    ) -> List[dict]:
        conditions = [Task.is_deleted == False, Task.status != "COMPLETED"]
        if viewer_division:
            conditions.append(Task.division == viewer_division)
        if viewer_wing:
            conditions.append(Task.wing == viewer_wing)
        q = select(
            User.id,
            User.name,
            User.employee_id,
            User.designation,
            User.division,
            User.wing,
            User.status,
            func.count(Task.id).label("active_tasks"),
            func.sum(case((Task.status == "OVERDUE", 1), else_=0)).label("overdue_tasks"),
        ).join(Task, Task.assigned_to_id == User.id, isouter=True).where(and_(*conditions)).group_by(
            User.id, User.name, User.employee_id, User.designation, User.division, User.wing, User.status
        ).order_by(desc("active_tasks")).limit(limit)
        result = await self.db.execute(q)
        rows = result.mappings().all()
        return [
            {
                **dict(r),
                "is_overloaded": (r["active_tasks"] or 0) > 5,
                "is_bottleneck": (r["overdue_tasks"] or 0) > 2,
            }
            for r in rows
        ]

    async def get_performer_analytics(
        self,
        viewer_division: Optional[str] = None,
        viewer_wing: Optional[str] = None,
        limit: int = 10,
    ) -> List[dict]:
        conditions = [User.status == "ACTIVE"]
        if viewer_division:
            conditions.append(User.division == viewer_division)
        if viewer_wing:
            conditions.append(User.wing == viewer_wing)

        q = (
            select(
                User.id,
                User.name,
                User.employee_id,
                User.designation,
                User.division,
                User.wing,
                func.count(Task.id).label("total_tasks"),
                func.sum(case((Task.status == "COMPLETED", 1), else_=0)).label("completed_tasks"),
                func.sum(case((Task.status == "OVERDUE", 1), else_=0)).label("overdue_tasks"),
                func.sum(case((and_(Task.status == "COMPLETED", Task.completed_at != None, Task.deadline != None, Task.completed_at <= Task.deadline), 1), else_=0)).label("on_time_tasks"),
            )
            .join(Task, and_(Task.assigned_to_id == User.id, Task.is_deleted == False), isouter=True)
            .where(and_(*conditions))
            .group_by(User.id, User.name, User.employee_id, User.designation, User.division, User.wing)
            .order_by(desc("completed_tasks"), asc("overdue_tasks"), asc(User.name))
            .limit(limit)
        )
        result = await self.db.execute(q)
        rows = result.mappings().all()
        analytics = []
        for row in rows:
            total = row["total_tasks"] or 0
            completed = row["completed_tasks"] or 0
            overdue = row["overdue_tasks"] or 0
            on_time = row["on_time_tasks"] or 0
            completion_rate = round((completed / total) * 100) if total else 0
            on_time_rate = round((on_time / completed) * 100) if completed else 0
            score = max(0, min(100, round((completion_rate * 0.6) + (on_time_rate * 0.3) + ((100 - min(100, overdue * 20)) * 0.1))))
            analytics.append({
                **dict(row),
                "completion_rate": completion_rate,
                "on_time_rate": on_time_rate,
                "performance_score": score,
                "band": "A" if score >= 90 else "B" if score >= 80 else "C" if score >= 65 else "D" if score >= 50 else "E",
            })
        return analytics
