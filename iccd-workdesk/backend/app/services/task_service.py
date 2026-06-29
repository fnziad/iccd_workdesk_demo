from typing import List, Optional, Tuple
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import HTTPException, status
from app.core.rbac import (
    assert_can_create_task,
    assert_can_manage_task,
    assert_can_update_task,
    assert_can_view_task,
)
from app.models.models import User, Task, Subtask
from app.repositories.task_repo import TaskRepository
from app.repositories.user_repo import UserRepository
from app.repositories.activity_repo import ActivityLogRepository
from app.repositories.notification_repo import NotificationRepository
from app.schemas.schemas import (
    TaskCreateRequest, TaskEditRequest, UpdateStatusRequest, ForwardRequest,
    ReassignRequest, DeleteTaskRequest, CreateSubtaskRequest,
    UpdateSubtaskStatusRequest, AddTeamMemberRequest,
    RequestPartnershipRequest, ApprovePartnershipRequest, ReopenTaskRequest
)

TASK_TYPES_BY_DIVISION = {
    "AUDIT": {"GENERAL", "TEAM_BASED", "INVESTIGATION"},
    "COMPLIANCE": {"COMPLIANCE"},
    "MONITORING": {"MONITORING"},
}
VALID_PRIORITIES = {"LOW", "NORMAL", "HIGH", "URGENT"}
VALID_TASK_STATUSES = {"NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE", "ASSIGNEE_DISABLED", "REOPENED"}
VALID_SUBTASK_STATUSES = {"NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE"}
ALLOWED_MANUAL_TRANSITIONS = {
    "NOT_STARTED": {"IN_PROGRESS", "COMPLETED"},
    "IN_PROGRESS": {"COMPLETED"},
    "OVERDUE": {"COMPLETED"},
    "REOPENED": {"IN_PROGRESS", "COMPLETED"},
    "ASSIGNEE_DISABLED": {"IN_PROGRESS", "COMPLETED"},
}

class TaskService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.task_repo = TaskRepository(db)
        self.user_repo = UserRepository(db)
        self.activity_repo = ActivityLogRepository(db)
        self.notification_repo = NotificationRepository(db)

    async def get_task_or_404(self, task_id: int, include_relations: bool = False) -> Task:
        task = await self.task_repo.get_by_id(task_id, include_relations)
        if not task:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Task not found"})
        return task

    async def get_visible_task_or_404(self, task_id: int, current_user: User, include_relations: bool = False) -> Task:
        task = await self.get_task_or_404(task_id, include_relations)
        assert_can_view_task(current_user, task)
        return task

    async def get_active_user_or_400(self, user_id: int, message: str = "Selected user is not active") -> User:
        user = await self.user_repo.get_by_id(user_id)
        if not user or user.status != "ACTIVE":
            raise HTTPException(status_code=400, detail={"code": "INVALID_USER", "message": message})
        return user

    async def validate_task_create(self, data: TaskCreateRequest) -> dict:
        errors = []
        if data.division not in TASK_TYPES_BY_DIVISION:
            errors.append("Invalid division")
        elif data.task_type not in TASK_TYPES_BY_DIVISION[data.division]:
            errors.append(f"{data.task_type} is not valid for {data.division}")
        if data.priority not in VALID_PRIORITIES:
            errors.append("Invalid priority")
        if not data.title.strip():
            errors.append("Task title is required")
        if not (data.description or "").strip():
            errors.append("Description is required")
        if not data.deadline:
            errors.append("Deadline is required")
        if data.division in {"AUDIT", "COMPLIANCE", "MONITORING"} and not data.wing:
            errors.append("Wing/department is required")
        if data.is_cross_wing and data.division != "AUDIT":
            errors.append("Cross-wing tasks are only available for Audit work")
        if data.is_cross_wing and data.task_type == "GENERAL":
            errors.append("Cross-wing audit work must be team-based or investigation work")

        assignment_date = data.assignment_date or datetime.now(timezone.utc)
        start_date = data.start_date or assignment_date
        enforce_wing_membership = bool(data.wing) and not data.is_cross_wing

        if data.assigned_to_id:
            assignee = await self.get_active_user_or_400(data.assigned_to_id, "Assignee is not active")
            if assignee.division != data.division:
                errors.append("Assignee must belong to the task division")
            if enforce_wing_membership and assignee.wing != data.wing:
                errors.append("Assignee must belong to the selected wing/department")

        team_ids = list(dict.fromkeys(data.team_member_ids or []))
        if data.task_type == "TEAM_BASED" or data.is_team_task:
            if not data.team_leader_id:
                errors.append("Team leader is required for team tasks")
            if not team_ids:
                errors.append("Team members are required for team tasks")
            if data.team_leader_id and data.team_leader_id not in team_ids:
                team_ids.insert(0, data.team_leader_id)
            if len(team_ids) > 5:
                errors.append("Team tasks can have at most 5 members including the leader")
        if data.team_leader_id:
            await self.get_active_user_or_400(data.team_leader_id, "Team leader is not active")
        for member_id in team_ids:
            member = await self.get_active_user_or_400(member_id, "Team member is not active")
            if member.division != data.division:
                errors.append("All team members must belong to the task division")
            if enforce_wing_membership and member.wing != data.wing:
                errors.append("All team members must belong to the selected wing/department")

        if errors:
            raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": "; ".join(errors)})

        task_dict = data.model_dump(exclude={"team_member_ids"})
        task_dict["assignment_date"] = assignment_date
        task_dict["start_date"] = start_date
        task_dict["status"] = "NOT_STARTED"
        task_dict["is_team_task"] = data.task_type == "TEAM_BASED" or data.is_team_task or bool(team_ids)
        return {"task": task_dict, "team_member_ids": team_ids}

    async def create_task(self, data: TaskCreateRequest, current_user: User) -> Task:
        assert_can_create_task(current_user, data.division, data.wing)
        validated = await self.validate_task_create(data)
        task_dict = validated["task"]
        team_member_ids = validated["team_member_ids"]
        task_dict["created_by_id"] = current_user.id
        task = await self.task_repo.create(task_dict)

        if task.is_team_task and team_member_ids:
            for member_id in team_member_ids:
                is_leader = member_id == data.team_leader_id
                await self.task_repo.add_team_member(task.id, member_id, is_leader=is_leader)
                if member_id != task.assigned_to_id:
                    await self.notification_repo.create({
                        "user_id": member_id,
                        "title": "Added to task team",
                        "message": task.title,
                        "type": "TASK_ASSIGNED",
                        "related_task_id": task.id,
                    })

        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_CREATED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"title": task.title}
        })
        if task.assigned_to_id:
            await self.notification_repo.create({
                "user_id": task.assigned_to_id,
                "title": "New task assigned",
                "message": task.title,
                "type": "TASK_ASSIGNED",
                "related_task_id": task.id,
            })
        return task

    async def edit_task(self, task_id: int, data: TaskEditRequest, current_user: User) -> Task:
        task = await self.get_task_or_404(task_id)
        assert_can_manage_task(current_user, task)

        editable_fields = {
            "title", "description", "remarks", "priority", "received_from", "received_date",
            "assignment_date", "start_date", "deadline", "assigned_to_id", "branch_entity",
            "reference_no", "days_for_fieldwork", "days_for_report", "days_for_review",
            "regulatory_body", "monitoring_authority", "subject_of_compliance", "entity_monitored",
        }
        update_data = {
            key: value for key, value in data.model_dump(exclude_unset=True).items()
            if key in editable_fields
        }

        errors = []
        if "title" in update_data and not (update_data["title"] or "").strip():
            errors.append("Task title is required")
        if "description" in update_data and not (update_data["description"] or "").strip():
            errors.append("Description is required")
        if "priority" in update_data and update_data["priority"] not in VALID_PRIORITIES:
            errors.append("Invalid priority")

        new_assignee = None
        if "assigned_to_id" in update_data and update_data["assigned_to_id"]:
            new_assignee = await self.get_active_user_or_400(update_data["assigned_to_id"], "Assignee is not active")
            if new_assignee.division != task.division:
                errors.append("Assignee must belong to the task division")
            if task.wing and not task.is_cross_wing and new_assignee.wing != task.wing:
                errors.append("Assignee must belong to the selected wing/department")

        if errors:
            raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": "; ".join(errors)})

        changed_fields = {}
        for key, value in update_data.items():
            old_value = getattr(task, key)
            if old_value != value:
                changed_fields[key] = {"old": str(old_value) if old_value is not None else None, "new": str(value) if value is not None else None}

        if not changed_fields:
            return task

        previous_assignee_id = task.assigned_to_id
        await self.task_repo.update(task, update_data)
        await self.task_repo.add_update(
            task.id,
            current_user.id,
            f"Task details edited: {', '.join(changed_fields.keys())}.",
            task.status,
        )
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_UPDATED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"edited_fields": changed_fields},
        })
        if new_assignee and previous_assignee_id != new_assignee.id:
            await self.notification_repo.create({
                "user_id": new_assignee.id,
                "title": "Task assigned to you",
                "message": task.title,
                "type": "TASK_REASSIGNED",
                "related_task_id": task.id,
            })
        return task

    async def update_task_status(self, task_id: int, data: UpdateStatusRequest, current_user: User):
        task = await self.get_task_or_404(task_id)
        assert_can_update_task(current_user, task)
        if data.status not in VALID_TASK_STATUSES:
            raise HTTPException(status_code=400, detail={"code": "INVALID_STATUS", "message": "Invalid task status"})
        if data.status in {"OVERDUE", "REOPENED", "ASSIGNEE_DISABLED"}:
            raise HTTPException(status_code=400, detail={"code": "INVALID_STATUS", "message": "Use the dedicated workflow action for this status"})
        if data.status not in ALLOWED_MANUAL_TRANSITIONS.get(task.status, set()):
            raise HTTPException(status_code=400, detail={"code": "INVALID_TRANSITION", "message": f"Cannot move {task.status} to {data.status}"})

        update_data = {"status": data.status}
        if data.status == "COMPLETED":
            update_data["completed_at"] = datetime.now(timezone.utc)
        elif task.status == "COMPLETED":
            update_data["completed_at"] = None
        await self.task_repo.update(task, update_data)
        
        content = f"Status updated to {data.status}."
        if data.note:
            content += f" Note: {data.note}"
            
        await self.task_repo.add_update(task.id, current_user.id, content, data.status)
        
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_UPDATED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"new_status": data.status}
        })
        if task.created_by_id != current_user.id:
            await self.notification_repo.create({
                "user_id": task.created_by_id,
                "title": "Task status updated",
                "message": f"{task.title} is now {data.status.replace('_', ' ').title()}",
                "type": "PROGRESS_UPDATE",
                "related_task_id": task.id,
            })

    async def forward_task(self, task_id: int, data: ForwardRequest, current_user: User):
        task = await self.get_task_or_404(task_id)
        assert_can_update_task(current_user, task)
        to_user = await self.get_active_user_or_400(data.to_user_id, "Forward target is not active")
        if to_user.division != task.division:
            raise HTTPException(status_code=400, detail={"code": "INVALID_USER", "message": "Forward target must be in the same division"})
        
        await self.task_repo.add_forwarding_history({
            "task_id": task.id,
            "from_user_id": current_user.id,
            "to_user_id": data.to_user_id,
            "reason": data.reason
        })
        
        await self.task_repo.update(task, {"assigned_to_id": data.to_user_id})
        
        reason_text = f" Reason: {data.reason}" if data.reason else ""
        await self.task_repo.add_update(
            task.id, 
            current_user.id, 
            f"Task forwarded to new assignee.{reason_text}"
        )
        
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_FORWARDED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"to_user_id": data.to_user_id, "reason": data.reason}
        })
        await self.notification_repo.create({
            "user_id": data.to_user_id,
            "title": "Task forwarded to you",
            "message": task.title,
            "type": "TASK_FORWARDED",
            "related_task_id": task.id,
        })

    async def reassign_task(self, task_id: int, data: ReassignRequest, current_user: User):
        task = await self.get_task_or_404(task_id)
        assert_can_manage_task(current_user, task)
        to_user = await self.get_active_user_or_400(data.to_user_id, "Reassignment target is not active")
        if to_user.division != task.division:
            raise HTTPException(status_code=400, detail={"code": "INVALID_USER", "message": "Reassignment target must be in the same division"})
        
        old_assignee = task.assigned_to_id
        await self.task_repo.add_forwarding_history({
            "task_id": task.id,
            "from_user_id": old_assignee or current_user.id,
            "to_user_id": data.to_user_id,
            "action_type": "REASSIGNED",
            "reason": data.reason
        })
        
        update_data = {"assigned_to_id": data.to_user_id}
        if task.status == "ASSIGNEE_DISABLED":
            update_data["status"] = "IN_PROGRESS"
        await self.task_repo.update(task, update_data)
        
        await self.task_repo.add_update(
            task.id, 
            current_user.id, 
            f"Task reassigned by {current_user.name}. Reason: {data.reason}"
        )
        
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_REASSIGNED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"from_user_id": old_assignee, "to_user_id": data.to_user_id, "reason": data.reason}
        })
        await self.notification_repo.create({
            "user_id": data.to_user_id,
            "title": "Task reassigned to you",
            "message": task.title,
            "type": "TASK_REASSIGNED",
            "related_task_id": task.id,
        })

    async def delete_task(self, task_id: int, data: DeleteTaskRequest, current_user: User):
        task = await self.get_task_or_404(task_id)
        assert_can_manage_task(current_user, task)
        
        await self.task_repo.update(task, {
            "is_deleted": True,
            "deleted_at": datetime.now(timezone.utc),
            "delete_reason": data.reason
        })
        
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_DELETED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"reason": data.reason}
        })

    async def create_subtask(self, task_id: int, data: CreateSubtaskRequest, current_user: User):
        task = await self.get_task_or_404(task_id)
        assert_can_manage_task(current_user, task)
        assignee = await self.get_active_user_or_400(data.assigned_to_id, "Subtask assignee is not active")
        if assignee.division != task.division:
            raise HTTPException(status_code=400, detail={"code": "INVALID_USER", "message": "Subtask assignee must be in the same division"})
        if task.status == "COMPLETED":
            raise HTTPException(status_code=400, detail={"code": "TASK_COMPLETED", "message": "Reopen the task before adding subtasks"})
        subtask = await self.task_repo.create_subtask({
            "task_id": task.id,
            **data.model_dump(),
        })
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_DELEGATED",
            "target_type": "subtask",
            "target_id": str(subtask.id),
            "division": current_user.division,
            "meta": {"task_id": task.id, "title": subtask.title}
        })
        await self.notification_repo.create({
            "user_id": data.assigned_to_id,
            "title": "Subtask assigned",
            "message": subtask.title,
            "type": "SUBTASK_ASSIGNED",
            "related_task_id": task.id,
        })
        return subtask

    async def update_subtask_status(self, subtask_id: int, data: UpdateSubtaskStatusRequest, current_user: User):
        subtask = await self.task_repo.get_subtask(subtask_id)
        if not subtask:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Subtask not found"})
        task = await self.get_task_or_404(subtask.task_id)
        if current_user.id != subtask.assigned_to_id:
            assert_can_manage_task(current_user, task)
        if data.status not in VALID_SUBTASK_STATUSES:
            raise HTTPException(status_code=400, detail={"code": "INVALID_STATUS", "message": "Invalid subtask status"})
        update_data = {"status": data.status}
        if data.status == "COMPLETED":
            update_data["completed_at"] = datetime.now(timezone.utc)
        await self.task_repo.update_subtask(subtask, update_data)
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "SUBTASK_UPDATED",
            "target_type": "subtask",
            "target_id": str(subtask.id),
            "division": current_user.division,
            "meta": {"status": data.status}
        })

    async def add_team_member(self, task_id: int, data: AddTeamMemberRequest, current_user: User):
        task = await self.get_task_or_404(task_id, include_relations=True)
        assert_can_manage_task(current_user, task)
        member_user = await self.get_active_user_or_400(data.user_id, "Team member is not active")
        if member_user.division != task.division:
            raise HTTPException(status_code=400, detail={"code": "INVALID_USER", "message": "Team member must be in the same division"})
        existing_ids = {member.user_id for member in getattr(task, "team_members", [])}
        if data.user_id in existing_ids:
            raise HTTPException(status_code=409, detail={"code": "DUPLICATE_TEAM_MEMBER", "message": "User is already on this task team"})
        if len(existing_ids) >= 5:
            raise HTTPException(status_code=400, detail={"code": "TEAM_LIMIT", "message": "Team tasks can have at most 5 members"})
        member = await self.task_repo.add_team_member(task.id, data.user_id, data.is_leader)
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TEAM_MEMBER_ADDED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"user_id": data.user_id, "is_leader": data.is_leader}
        })
        await self.notification_repo.create({
            "user_id": data.user_id,
            "title": "Added to task team",
            "message": task.title,
            "type": "TASK_ASSIGNED",
            "related_task_id": task.id,
        })
        return member

    async def remove_team_member(self, task_id: int, user_id: int, current_user: User):
        task = await self.get_task_or_404(task_id, include_relations=True)
        assert_can_manage_task(current_user, task)
        if user_id == task.team_leader_id:
            raise HTTPException(status_code=400, detail={"code": "TEAM_LEADER", "message": "Assign a new leader before removing the current team leader"})
        if user_id not in {member.user_id for member in task.team_members}:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "User is not on this task team"})
        await self.task_repo.remove_team_member(task.id, user_id)
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TEAM_MEMBER_REMOVED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"user_id": user_id}
        })
        await self.notification_repo.create({
            "user_id": user_id,
            "title": "Removed from task team",
            "message": task.title,
            "type": "PROGRESS_UPDATE",
            "related_task_id": task.id,
        })

    async def request_partnership(self, task_id: int, data: RequestPartnershipRequest, current_user: User):
        task = await self.get_task_or_404(task_id)
        assert_can_view_task(current_user, task)
        if data.partner_id == current_user.id:
            raise HTTPException(status_code=400, detail={"code": "INVALID_PARTNER", "message": "Cannot request yourself as a partner"})
        partner = await self.get_active_user_or_400(data.partner_id, "Partner is not active")
        if partner.division != task.division:
            raise HTTPException(status_code=400, detail={"code": "INVALID_PARTNER", "message": "Partner must be in the same division"})
        existing = await self.task_repo.get_partnership_between(task.id, current_user.id, data.partner_id)
        if existing:
            raise HTTPException(status_code=409, detail={"code": "DUPLICATE_PARTNERSHIP", "message": "Partnership already requested or approved"})
        request = await self.task_repo.create_partnership_request({
            "task_id": task.id,
            "requester_id": current_user.id,
            "partner_id": data.partner_id,
            "reason": data.reason,
        })
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_PARTNER_REQUESTED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"partner_id": data.partner_id, "reason": data.reason}
        })
        await self.notification_repo.create({
            "user_id": data.partner_id,
            "title": "Partnership requested",
            "message": task.title,
            "type": "PARTNERSHIP_REQUESTED",
            "related_task_id": task.id,
        })
        return request

    async def approve_partnership(self, request_id: int, data: ApprovePartnershipRequest, current_user: User):
        request = await self.task_repo.get_partnership_request(request_id)
        if not request:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Partnership request not found"})
        task = await self.get_task_or_404(request.task_id)
        assert_can_manage_task(current_user, task)
        status_value = "APPROVED" if data.approved else "REJECTED"
        await self.task_repo.update_partnership(request, {
            "status": status_value,
            "approver_id": current_user.id,
            "rejection_reason": data.rejection_reason,
        })
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_PARTNER_APPROVED" if data.approved else "TASK_PARTNER_REJECTED",
            "target_type": "task",
            "target_id": str(request.task_id),
            "division": current_user.division,
            "meta": {"request_id": request.id}
        })
        await self.notification_repo.create({
            "user_id": request.requester_id,
            "title": f"Partnership {status_value.lower()}",
            "message": "Partnership request updated",
            "type": "PARTNERSHIP_APPROVED" if data.approved else "PARTNERSHIP_REJECTED",
            "related_task_id": request.task_id,
        })
        await self.notification_repo.create({
            "user_id": request.partner_id,
            "title": f"Partnership {status_value.lower()}",
            "message": task.title,
            "type": "PARTNERSHIP_APPROVED" if data.approved else "PARTNERSHIP_REJECTED",
            "related_task_id": request.task_id,
        })

    async def reopen_task(self, task_id: int, data: ReopenTaskRequest, current_user: User):
        task = await self.get_task_or_404(task_id)
        assert_can_manage_task(current_user, task)
        await self.task_repo.update(task, {"status": "REOPENED", "completed_at": None})
        await self.task_repo.add_update(task.id, current_user.id, f"Task reopened. Reason: {data.reason}", "REOPENED")
        await self.activity_repo.create({
            "actor_id": current_user.id,
            "action": "TASK_REOPENED",
            "target_type": "task",
            "target_id": str(task.id),
            "division": current_user.division,
            "meta": {"reason": data.reason}
        })
        if task.assigned_to_id and task.assigned_to_id != current_user.id:
            await self.notification_repo.create({
                "user_id": task.assigned_to_id,
                "title": "Task reopened",
                "message": task.title,
                "type": "PROGRESS_UPDATE",
                "related_task_id": task.id,
            })
