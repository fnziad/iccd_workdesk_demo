import argparse
import asyncio
import os
import sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(__file__))))

from sqlalchemy import delete, select
from sqlalchemy.orm import selectinload

from app.core.database import AsyncSessionLocal
from app.models.models import (
    ActivityLog,
    KpiSnapshot,
    Notification,
    PartnershipRequest,
    Subtask,
    Task,
    TaskUpdate,
    TeamMember,
    User,
)
from app.repositories.task_repo import TaskRepository
from app.services.kpi_service import KpiService


DEMO_MARKER = "ICCD_DEMO_SAMPLE_TASKS_2026_05"


async def users_by_scope(session, *, division=None, wing=None, roles=None, limit=20):
    conditions = [User.status == "ACTIVE"]
    if division:
        conditions.append(User.division == division)
    if wing:
        conditions.append(User.wing == wing)
    if roles:
        conditions.append(User.role.in_(roles))
    query = select(User).where(*conditions).order_by(User.role.desc(), User.name).limit(limit)
    return (await session.execute(query)).scalars().all()


def task_dates(days_ago: int, duration: int = 7, completed_offset: int | None = None):
    now = datetime.now(timezone.utc)
    assignment = now - timedelta(days=days_ago)
    deadline = assignment + timedelta(days=duration)
    completed_at = None if completed_offset is None else assignment + timedelta(days=completed_offset)
    return assignment, deadline, completed_at


async def cleanup_demo_data(session):
    demo_task_ids = (
        await session.execute(select(Task.id).where(Task.remarks == DEMO_MARKER))
    ).scalars().all()

    if demo_task_ids:
        await session.execute(delete(Notification).where(Notification.related_task_id.in_(demo_task_ids)))
        await session.execute(delete(ActivityLog).where(ActivityLog.target_type == "task", ActivityLog.target_id.in_([str(tid) for tid in demo_task_ids])))
        await session.execute(delete(Task).where(Task.id.in_(demo_task_ids)))

    await session.execute(delete(KpiSnapshot).where(KpiSnapshot.period == "demo_monthly"))
    await session.commit()
    return len(demo_task_ids)


async def add_update(session, task, user, content, status=None, created_at=None):
    session.add(TaskUpdate(
        task_id=task.id,
        user_id=user.id,
        content=content,
        status_at_update=status,
        created_at=created_at or datetime.now(timezone.utc),
    ))


async def add_activity(session, actor, action, task, created_at=None, meta=None):
    session.add(ActivityLog(
        actor_id=actor.id,
        action=action,
        target_type="task",
        target_id=str(task.id),
        division=task.division,
        meta=meta or {"demo": True, "tracking_id": task.tracking_id},
        created_at=created_at or datetime.now(timezone.utc),
    ))


async def create_demo_task(session, repo, *, creator, assignee, title, division, wing, task_type, status, priority="NORMAL", days_ago=8, duration=7, completed_offset=None, is_team=False, is_cross_wing=False, branch_entity=None, regulatory_body=None, monitoring_authority=None, subject_of_compliance=None, entity_monitored=None, team=None):
    assignment_date, deadline, completed_at = task_dates(days_ago, duration, completed_offset)
    task = await repo.create({
        "title": f"[DEMO] {title}",
        "description": "Temporary sample task for dashboard, workflow, KPI, and reporting review. Safe to delete with seed_demo_tasks.py --delete.",
        "remarks": DEMO_MARKER,
        "division": division,
        "wing": wing,
        "task_type": task_type,
        "priority": priority,
        "status": status,
        "received_from": "Sample Regulator" if division in {"AUDIT", "COMPLIANCE"} else "ICCD Demo Monitoring Desk",
        "received_date": assignment_date - timedelta(days=1),
        "assignment_date": assignment_date,
        "start_date": assignment_date + timedelta(days=1),
        "deadline": deadline,
        "completed_at": completed_at,
        "created_by_id": creator.id,
        "assigned_to_id": assignee.id,
        "team_leader_id": team[0].id if team else None,
        "branch_entity": branch_entity,
        "reference_no": f"DEMO/{division}/{assignment_date.year}/{assignee.employee_id}",
        "days_for_fieldwork": 3 if division == "AUDIT" else None,
        "days_for_report": 4 if division in {"AUDIT", "MONITORING"} else None,
        "days_for_review": 5 if division == "COMPLIANCE" else None,
        "regulatory_body": regulatory_body,
        "monitoring_authority": monitoring_authority,
        "subject_of_compliance": subject_of_compliance,
        "entity_monitored": entity_monitored,
        "is_team_task": is_team or bool(team),
        "is_cross_wing": is_cross_wing,
        "created_at": assignment_date,
        "updated_at": completed_at or datetime.now(timezone.utc),
    })

    if team:
        for index, member in enumerate(team[:5]):
            session.add(TeamMember(task_id=task.id, user_id=member.id, is_leader=index == 0, created_at=assignment_date))
        for member in team[:2]:
            sub_completed = completed_at if status == "COMPLETED" else None
            session.add(Subtask(
                task_id=task.id,
                title=f"{member.wing or member.division} working paper",
                description="Demo delegation item.",
                assigned_to_id=member.id,
                status="COMPLETED" if status == "COMPLETED" else "IN_PROGRESS",
                deadline=deadline - timedelta(days=1),
                completed_at=sub_completed,
                created_at=assignment_date + timedelta(days=1),
            ))

    update_user = team[0] if team else assignee
    await add_update(session, task, creator, "Task created and assigned.", "NOT_STARTED", assignment_date)
    if status in {"IN_PROGRESS", "COMPLETED", "OVERDUE"}:
        await add_update(session, task, update_user, "Initial fieldwork and document review started.", "IN_PROGRESS", assignment_date + timedelta(days=2))
    if status == "COMPLETED":
        await add_update(session, task, update_user, "Work completed and submitted for review.", "COMPLETED", completed_at)
    if status == "OVERDUE":
        await add_update(session, task, update_user, "Additional documents pending from branch/entity.", "OVERDUE", deadline + timedelta(days=1))

    if status == "IN_PROGRESS" and team and len(team) > 2:
        session.add(PartnershipRequest(
            task_id=task.id,
            requester_id=assignee.id,
            partner_id=team[2].id,
            approver_id=creator.id,
            status="APPROVED",
            reason="Demo partnership for workload balancing.",
            created_at=assignment_date + timedelta(days=3),
            updated_at=assignment_date + timedelta(days=3),
        ))

    await add_activity(session, creator, "TASK_CREATED", task, assignment_date)
    if status in {"IN_PROGRESS", "COMPLETED", "OVERDUE"}:
        await add_activity(session, update_user, "TASK_PROGRESS_UPDATED", task, assignment_date + timedelta(days=2))
    session.add(Notification(
        user_id=assignee.id,
        title="Demo task assigned",
        message=task.title,
        type="TASK_ASSIGNED",
        related_task_id=task.id,
        created_at=assignment_date,
    ))
    return task


async def seed_demo_data():
    async with AsyncSessionLocal() as session:
        removed = await cleanup_demo_data(session)
        repo = TaskRepository(session)

        admin = (await session.execute(select(User).where(User.employee_id == "ADMIN-001"))).scalar_one_or_none()
        if not admin:
            raise RuntimeError("ADMIN-001 was not found. Run app/scripts/ensure_super_admin.py first.")

        audit_head = (await session.execute(select(User).where(User.role == "AUDIT_HEAD"))).scalar_one()
        compliance_head = (await session.execute(select(User).where(User.role == "COMPLIANCE_HEAD"))).scalar_one()
        monitoring_head = (await session.execute(select(User).where(User.role == "MONITORING_HEAD"))).scalar_one()

        audit_users = await users_by_scope(session, division="AUDIT", roles=["EMPLOYEE", "WING_HEAD"], limit=30)
        compliance_users = await users_by_scope(session, division="COMPLIANCE", roles=["EMPLOYEE", "WING_HEAD"], limit=20)
        monitoring_users = await users_by_scope(session, division="MONITORING", roles=["EMPLOYEE", "WING_HEAD"], limit=20)

        if len(audit_users) < 8 or len(compliance_users) < 4 or len(monitoring_users) < 3:
            raise RuntimeError("Not enough seeded users for demo tasks. Run app/scripts/seed.py first.")

        tasks = []
        specs = [
            dict(creator=audit_head, assignee=audit_users[0], title="General audit memo review", division="AUDIT", wing=audit_users[0].wing, task_type="GENERAL", status="NOT_STARTED", priority="NORMAL", days_ago=1, duration=8, branch_entity="North Demo Branch"),
            dict(creator=audit_head, assignee=audit_users[1], title="RBIA branch audit fieldwork", division="AUDIT", wing=audit_users[1].wing, task_type="TEAM_BASED", status="IN_PROGRESS", priority="HIGH", days_ago=6, duration=10, branch_entity="East Demo Branch", is_team=True, team=audit_users[1:6]),
            dict(creator=audit_head, assignee=audit_users[6], title="Cross-wing investigation on exception report", division="AUDIT", wing=audit_users[6].wing, task_type="INVESTIGATION", status="IN_PROGRESS", priority="URGENT", days_ago=9, duration=12, branch_entity="Corporate Demo Unit", is_team=True, is_cross_wing=True, team=[audit_users[6], audit_users[2], audit_users[7], audit_users[3]]),
            dict(creator=audit_head, assignee=audit_users[2], title="Completed IT audit closure", division="AUDIT", wing=audit_users[2].wing, task_type="GENERAL", status="COMPLETED", priority="LOW", days_ago=18, duration=10, completed_offset=8, branch_entity="Digital Banking Platform"),
            dict(creator=audit_head, assignee=audit_users[3], title="Overdue special investigation report", division="AUDIT", wing=audit_users[3].wing, task_type="INVESTIGATION", status="OVERDUE", priority="URGENT", days_ago=20, duration=7, branch_entity="South Demo Branch"),
            dict(creator=compliance_head, assignee=compliance_users[0], title="Sample Regulator circular response", division="COMPLIANCE", wing=compliance_users[0].wing, task_type="COMPLIANCE", status="IN_PROGRESS", priority="HIGH", days_ago=4, duration=6, regulatory_body="Sample Regulator", subject_of_compliance="Circular compliance response"),
            dict(creator=compliance_head, assignee=compliance_users[1], title="Completed regulatory filing review", division="COMPLIANCE", wing=compliance_users[1].wing, task_type="COMPLIANCE", status="COMPLETED", priority="NORMAL", days_ago=15, duration=8, completed_offset=7, regulatory_body="Sample Financial Unit", subject_of_compliance="Regulatory filing review"),
            dict(creator=compliance_head, assignee=compliance_users[2], title="Overdue compliance evidence collection", division="COMPLIANCE", wing=compliance_users[2].wing, task_type="COMPLIANCE", status="OVERDUE", priority="HIGH", days_ago=14, duration=5, regulatory_body="Sample Regulator", subject_of_compliance="Evidence collection from branch network"),
            dict(creator=monitoring_head, assignee=monitoring_users[0], title="Monthly monitoring observation", division="MONITORING", wing=monitoring_users[0].wing, task_type="MONITORING", status="NOT_STARTED", priority="NORMAL", days_ago=2, duration=9, monitoring_authority="ICCD Demo Monitoring Desk", entity_monitored="Retail Portfolio"),
            dict(creator=monitoring_head, assignee=monitoring_users[1], title="Completed monitoring spot check", division="MONITORING", wing=monitoring_users[1].wing, task_type="MONITORING", status="COMPLETED", priority="LOW", days_ago=11, duration=7, completed_offset=6, monitoring_authority="Management Committee", entity_monitored="Operations Unit"),
            dict(creator=monitoring_head, assignee=monitoring_users[2], title="Overdue monitoring escalation", division="MONITORING", wing=monitoring_users[2].wing, task_type="MONITORING", status="OVERDUE", priority="URGENT", days_ago=16, duration=6, monitoring_authority="ICCD Head", entity_monitored="High Risk Demo Branches"),
            dict(creator=admin, assignee=audit_users[4], title="ICCD-wide task workflow smoke", division="AUDIT", wing=audit_users[4].wing, task_type="TEAM_BASED", status="COMPLETED", priority="HIGH", days_ago=24, duration=14, completed_offset=15, branch_entity="Multi-division workflow", is_team=True, team=audit_users[4:9]),
        ]

        for spec in specs:
            tasks.append(await create_demo_task(session, repo, **spec))

        await session.flush()
        for subtask in (await session.execute(select(Subtask).options(selectinload(Subtask.task)).where(Subtask.task_id.in_([t.id for t in tasks])))).scalars().all():
            if not subtask.tracking_id:
                parent = subtask.task.tracking_id if subtask.task and subtask.task.tracking_id else f"TASK-{subtask.task_id}"
                subtask.tracking_id = f"{parent}-S{subtask.id:03d}"

        kpi = KpiService(session)
        period_start = datetime.now(timezone.utc) - timedelta(days=30)
        period_end = datetime.now(timezone.utc)
        for division in ["AUDIT", "COMPLIANCE", "MONITORING"]:
            await kpi.calculate_snapshot(period="demo_monthly", period_start=period_start, period_end=period_end, division=division)
        for employee in [audit_users[0], audit_users[1], audit_users[3], compliance_users[0], compliance_users[2], monitoring_users[1], monitoring_users[2]]:
            await kpi.calculate_snapshot(period="demo_monthly", period_start=period_start, period_end=period_end, user_id=employee.id, division=employee.division, wing=employee.wing)

        await session.commit()
        print(f"Removed {removed} previous demo tasks.")
        print(f"Seeded {len(tasks)} demo tasks, subtasks/team history, notifications, activity logs, and KPI snapshots.")
        print("Delete later with: ./venv_312/bin/python app/scripts/seed_demo_tasks.py --delete")


async def main():
    parser = argparse.ArgumentParser(description="Seed or delete temporary ICCD demo tasks.")
    parser.add_argument("--delete", action="store_true", help="Delete demo tasks and demo KPI snapshots.")
    args = parser.parse_args()

    async with AsyncSessionLocal() as session:
        if args.delete:
            removed = await cleanup_demo_data(session)
            print(f"Deleted {removed} demo tasks and demo KPI snapshots.")
            return

    await seed_demo_data()


if __name__ == "__main__":
    asyncio.run(main())
