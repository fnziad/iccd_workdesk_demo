from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
from pathlib import Path
import mimetypes
import os
import shutil
import uuid

from app.core.database import get_db
from app.core.config import settings
from app.core.rbac import assert_can_manage_task, assert_can_view_task
from app.core.security import get_current_user, get_division_head_user, get_admin_user
from app.models.models import User
from app.services.task_service import TaskService
from app.services.operation_service import OperationService
from app.schemas.schemas import (
    OkResponse, TaskCreateRequest, TaskEditRequest, UpdateStatusRequest,
    ForwardRequest, ReassignRequest, DeleteTaskRequest,
    TaskListResponse, TaskDetail, CreateSubtaskRequest,
    UpdateSubtaskStatusRequest, AddTeamMemberRequest,
    RequestPartnershipRequest, ApprovePartnershipRequest,
    ReopenTaskRequest, AddUpdateRequest
)

router = APIRouter()

MAGIC_SIGNATURES = {
    ".pdf": [b"%PDF"],
    ".docx": [b"PK\x03\x04"],
    ".xlsx": [b"PK\x03\x04"],
    ".csv": [],
    ".jpg": [b"\xff\xd8\xff"],
    ".jpeg": [b"\xff\xd8\xff"],
    ".png": [b"\x89PNG\r\n\x1a\n"],
}


def allowed_upload_extensions() -> set[str]:
    from app.core.config import settings
    return {item.strip().lower() for item in settings.ALLOWED_UPLOAD_EXTENSIONS.split(",") if item.strip()}


def validate_upload_name(filename: str) -> tuple[str, str]:
    original_filename = os.path.basename(filename or "unknown")
    ext = os.path.splitext(original_filename)[1].lower()
    if ext not in allowed_upload_extensions():
        raise HTTPException(status_code=400, detail={"code": "INVALID_FILE_TYPE", "message": "Unsupported file extension"})
    return original_filename, ext


def validate_magic_bytes(ext: str, first_chunk: bytes) -> None:
    signatures = MAGIC_SIGNATURES.get(ext, [])
    if signatures and not any(first_chunk.startswith(sig) for sig in signatures):
        raise HTTPException(status_code=400, detail={"code": "INVALID_FILE_CONTENT", "message": "File content does not match the extension"})


def attachment_path(task_id: int, storage_filename: str) -> Path:
    from app.core.config import settings
    base = Path(settings.STORAGE_BASE_PATH).resolve()
    path = (base / "tasks" / str(task_id) / storage_filename).resolve()
    if not path.is_relative_to(base):
        raise HTTPException(status_code=400, detail={"code": "INVALID_FILE_PATH", "message": "Invalid file path"})
    return path

def serialize_task_summary(task):
    return {
        "id": task.id,
        "tracking_id": task.tracking_id,
        "title": task.title,
        "division": task.division,
        "wing": task.wing,
        "task_type": task.task_type,
        "priority": task.priority,
        "status": task.status,
        "is_team_task": task.is_team_task,
        "is_cross_wing": task.is_cross_wing,
        "deadline": task.deadline,
        "start_date": task.start_date,
        "created_at": task.created_at,
        "updated_at": task.updated_at,
        "assignee_id": task.assigned_to_id,
        "assignee_name": task.assignee.name if task.assignee else None,
        "creator_name": task.creator.name if task.creator else None,
        "deleted_at": task.deleted_at,
        "delete_reason": task.delete_reason,
    }

def serialize_task_detail(task):
    data = serialize_task_summary(task)
    data.update({
        "description": task.description,
        "remarks": task.remarks,
        "received_from": task.received_from,
        "received_date": task.received_date,
        "assignment_date": task.assignment_date,
        "completed_at": task.completed_at,
        "branch_entity": task.branch_entity,
        "reference_no": task.reference_no,
        "days_for_fieldwork": task.days_for_fieldwork,
        "days_for_report": task.days_for_report,
        "days_for_review": task.days_for_review,
        "regulatory_body": task.regulatory_body,
        "monitoring_authority": task.monitoring_authority,
        "subject_of_compliance": task.subject_of_compliance,
        "entity_monitored": task.entity_monitored,
        "creator_id": task.created_by_id,
        "updates": [{
            "id": update.id,
            "task_id": update.task_id,
            "user_id": update.user_id,
            "user_name": update.user.name if update.user else "Unknown",
            "content": update.content,
            "status_at_update": update.status_at_update,
            "created_at": update.created_at,
        } for update in task.updates],
        "subtasks": [{
            "id": subtask.id,
            "tracking_id": subtask.tracking_id,
            "task_id": subtask.task_id,
            "title": subtask.title,
            "description": subtask.description,
            "assignee_id": subtask.assigned_to_id,
            "assignee_name": subtask.assignee.name if subtask.assignee else "Unknown",
            "status": subtask.status,
            "deadline": subtask.deadline,
            "completed_at": subtask.completed_at,
            "created_at": subtask.created_at,
        } for subtask in task.subtasks],
        "team_members": [{
            "id": member.id,
            "user_id": member.user_id,
            "member_name": member.user.name if member.user else "Unknown",
            "is_leader": member.is_leader,
            "created_at": member.created_at,
        } for member in task.team_members],
        "forwarding_history": [{
            "id": item.id,
            "from_user_id": item.from_user_id,
            "from_user_name": item.from_user.name if item.from_user else "Unknown",
            "to_user_id": item.to_user_id,
            "to_user_name": item.to_user.name if item.to_user else "Unknown",
            "action_type": item.action_type,
            "reason": item.reason,
            "created_at": item.created_at,
        } for item in task.forwarding_history],
        "attachments": [{
            "id": attachment.id,
            "original_filename": attachment.original_filename,
            "mime_type": attachment.mime_type,
            "file_size": attachment.file_size,
            "uploaded_by_id": attachment.uploaded_by_id,
            "uploaded_by_name": attachment.uploaded_by.name if attachment.uploaded_by else "Unknown",
            "created_at": attachment.created_at,
        } for attachment in task.attachments if not attachment.is_deleted],
        "partnership_requests": [{
            "id": request.id,
            "requester_id": request.requester_id,
            "requester_name": request.requester.name if request.requester else "Unknown",
            "partner_id": request.partner_id,
            "partner_name": request.partner.name if request.partner else "Unknown",
            "status": request.status,
            "reason": request.reason,
            "created_at": request.created_at,
        } for request in task.partnership_requests],
    })
    return data

@router.post("")
async def create_task(
    data: TaskCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.create_task(data, current_user)
    await db.commit()
    return {"success": True, "message": "Task created successfully", "id": task.id}

@router.get("", response_model=TaskListResponse)
async def list_tasks(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    division: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    tasks, total = await service.task_repo.list_tasks(
        viewer_id=current_user.id,
        viewer_role=current_user.role,
        viewer_division=current_user.division,
        viewer_wing=current_user.wing,
        status=status,
        priority=priority,
        division=division,
        search=search,
        page=page,
        limit=limit
    )
    return TaskListResponse(
        tasks=[serialize_task_summary(t) for t in tasks],
        meta={"total": total, "page": page, "limit": limit, "total_pages": (total + limit - 1) // limit}
    )

@router.get("/deleted", response_model=TaskListResponse)
async def list_deleted_tasks(
    current_user: User = Depends(get_admin_user()),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    tasks = await service.task_repo.list_deleted(limit=200)
    return TaskListResponse(
        tasks=[serialize_task_summary(t) for t in tasks],
        meta={"total": len(tasks), "page": 1, "limit": 200, "total_pages": 1}
    )

@router.put("/subtasks/{subtask_id}/status", response_model=OkResponse)
async def update_subtask_status(
    subtask_id: int,
    data: UpdateSubtaskStatusRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.update_subtask_status(subtask_id, data, current_user)
    await db.commit()
    return OkResponse(message="Subtask updated")

@router.put("/partnership-requests/{request_id}", response_model=OkResponse)
async def decide_partnership_request(
    request_id: int,
    data: ApprovePartnershipRequest,
    current_user: User = Depends(get_division_head_user()),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.approve_partnership(request_id, data, current_user)
    await db.commit()
    return OkResponse(message="Partnership request updated")

@router.get("/{task_id}", response_model=TaskDetail)
async def get_task_detail(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.get_visible_task_or_404(task_id, current_user, include_relations=True)
    return serialize_task_detail(task)

@router.put("/{task_id}", response_model=OkResponse)
async def edit_task(
    task_id: int,
    data: TaskEditRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.edit_task(task_id, data, current_user)
    await db.commit()
    return OkResponse(message="Task updated")

@router.put("/{task_id}/status", response_model=OkResponse)
async def update_status(
    task_id: int,
    data: UpdateStatusRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.update_task_status(task_id, data, current_user)
    await db.commit()
    return OkResponse(message="Status updated")

@router.post("/{task_id}/updates", response_model=OkResponse)
async def add_update(
    task_id: int,
    data: AddUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    task = await service.get_visible_task_or_404(task_id, current_user)
    if task.status == "COMPLETED":
        raise HTTPException(status_code=400, detail={"code": "TASK_COMPLETED", "message": "Reopen the task before adding updates"})
    await service.task_repo.add_update(task.id, current_user.id, data.content)
    await service.activity_repo.create({
        "actor_id": current_user.id,
        "action": "TASK_UPDATED",
        "target_type": "task",
        "target_id": str(task.id),
        "division": current_user.division,
        "meta": {"update_added": True}
    })
    notify_user_ids = {task.created_by_id, task.assigned_to_id} - {None, current_user.id}
    for user_id in notify_user_ids:
        await service.notification_repo.create({
            "user_id": user_id,
            "title": "Task progress updated",
            "message": task.title,
            "type": "PROGRESS_UPDATE",
            "related_task_id": task.id,
        })
    await db.commit()
    return OkResponse(message="Update added")

@router.post("/{task_id}/forward", response_model=OkResponse)
async def forward_task(
    task_id: int,
    data: ForwardRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.forward_task(task_id, data, current_user)
    await db.commit()
    return OkResponse(message="Task forwarded")

@router.post("/{task_id}/reassign", response_model=OkResponse)
async def reassign_task(
    task_id: int,
    data: ReassignRequest,
    current_user: User = Depends(get_division_head_user()),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.reassign_task(task_id, data, current_user)
    await db.commit()
    return OkResponse(message="Task reassigned")

@router.delete("/{task_id}", response_model=OkResponse)
async def delete_task(
    task_id: int,
    data: DeleteTaskRequest,
    current_user: User = Depends(get_division_head_user()),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.delete_task(task_id, data, current_user)
    await db.commit()
    return OkResponse(message="Task deleted")

@router.post("/{task_id}/reopen", response_model=OkResponse)
async def reopen_task(
    task_id: int,
    data: ReopenTaskRequest,
    current_user: User = Depends(get_division_head_user()),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.reopen_task(task_id, data, current_user)
    await db.commit()
    return OkResponse(message="Task reopened")

@router.post("/{task_id}/subtasks", response_model=OkResponse)
async def create_subtask(
    task_id: int,
    data: CreateSubtaskRequest,
    current_user: User = Depends(get_division_head_user()),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    subtask = await service.create_subtask(task_id, data, current_user)
    await db.commit()
    return {"success": True, "message": "Subtask created", "id": subtask.id}

@router.post("/{task_id}/team-members", response_model=OkResponse)
async def add_team_member(
    task_id: int,
    data: AddTeamMemberRequest,
    current_user: User = Depends(get_division_head_user()),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.add_team_member(task_id, data, current_user)
    await db.commit()
    return OkResponse(message="Team member added")

@router.delete("/{task_id}/team-members/{user_id}", response_model=OkResponse)
async def remove_team_member(
    task_id: int,
    user_id: int,
    current_user: User = Depends(get_division_head_user()),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    await service.remove_team_member(task_id, user_id, current_user)
    await db.commit()
    return OkResponse(message="Team member removed")

@router.post("/{task_id}/partnership-requests", response_model=OkResponse)
async def request_partnership(
    task_id: int,
    data: RequestPartnershipRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    service = TaskService(db)
    request = await service.request_partnership(task_id, data, current_user)
    await db.commit()
    return {"success": True, "message": "Partnership requested", "id": request.id}

@router.post("/{task_id}/restore", response_model=OkResponse)
async def restore_task(
    task_id: int,
    current_user: User = Depends(get_admin_user()),
    db: AsyncSession = Depends(get_db)
):
    from datetime import datetime, timezone
    service = TaskService(db)
    # Fetch including deleted
    from sqlalchemy import select
    from app.models.models import Task as TaskModel
    result = await db.execute(select(TaskModel).where(TaskModel.id == task_id))
    task = result.scalar_one_or_none()
    if not task:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Task not found")
    assert_can_manage_task(current_user, task)
    task.is_deleted = False
    task.deleted_at = None
    task.delete_reason = None
    task.status = "NOT_STARTED"
    task.updated_at = datetime.now(timezone.utc)
    await service.activity_repo.create({
        "actor_id": current_user.id,
        "action": "TASK_RESTORED",
        "target_type": "task",
        "target_id": str(task.id),
        "division": task.division,
    })
    await db.commit()
    return OkResponse(message="Task restored")

@router.delete("/{task_id}/permanent", response_model=OkResponse)
async def permanently_delete_task(
    task_id: int,
    current_user: User = Depends(get_admin_user()),
    db: AsyncSession = Depends(get_db)
):
    from sqlalchemy import select
    from sqlalchemy.orm import selectinload
    from app.models.models import Task as TaskModel
    result = await db.execute(
        select(TaskModel)
        .options(selectinload(TaskModel.attachments))
        .where(TaskModel.id == task_id)
    )
    task = result.scalar_one_or_none()
    if not task:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Task not found")
    assert_can_manage_task(current_user, task)
    storage_base = Path(settings.STORAGE_BASE_PATH).resolve()
    for attachment in task.attachments:
        path = (storage_base / "tasks" / str(task.id) / attachment.storage_filename).resolve()
        if path.is_relative_to(storage_base) and path.exists() and path.is_file():
            path.unlink()
    service = TaskService(db)
    await service.activity_repo.create({
        "actor_id": current_user.id,
        "action": "TASK_PERM_DELETED",
        "target_type": "task",
        "target_id": str(task.id),
        "division": task.division,
        "meta": {"title": task.title},
    })
    await db.delete(task)
    await db.commit()
    return OkResponse(message="Task permanently deleted")

from fastapi import UploadFile, File
from app.schemas.schemas import FileAttachmentOut

@router.post("/{task_id}/attachments", response_model=FileAttachmentOut)
async def upload_attachment(
    task_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    import aiofiles
    from datetime import datetime, timezone
    from app.repositories.task_repo import TaskRepository
    from app.core.config import settings
    
    service = TaskService(db)
    await service.get_visible_task_or_404(task_id, current_user)
    repo = TaskRepository(db)
    storage_usage = OperationService(db).storage_usage()
    if storage_usage["uploads_blocked"]:
        raise HTTPException(
            status_code=507,
            detail={
                "code": "STORAGE_FULL",
                "message": "File uploads temporarily disabled. Storage limit reached. Contact your administrator.",
            },
        )

    original_filename, ext = validate_upload_name(file.filename or "unknown")

    active_attachments = 0
    task = await service.get_task_or_404(task_id, include_relations=True)
    assert_can_view_task(current_user, task)
    active_attachments = len([a for a in task.attachments if not a.is_deleted])
    if active_attachments >= 10:
        raise HTTPException(status_code=400, detail={"code": "ATTACHMENT_LIMIT", "message": "A task can have at most 10 attachments"})

    file_id = str(uuid.uuid4())
    storage_filename = f"{file_id}{ext}"
    file_path = attachment_path(task_id, storage_filename)
    file_path.parent.mkdir(parents=True, exist_ok=True)
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    total_size = 0
    first_chunk = True
    
    try:
        async with aiofiles.open(file_path, 'wb') as out_file:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                if first_chunk:
                    validate_magic_bytes(ext, chunk)
                    first_chunk = False
                total_size += len(chunk)
                if total_size > max_bytes:
                    raise HTTPException(status_code=413, detail={"code": "FILE_TOO_LARGE", "message": "File exceeds configured upload limit"})
                await out_file.write(chunk)
    except Exception:
        if file_path.exists():
            file_path.unlink()
        raise
    if total_size == 0:
        if file_path.exists():
            file_path.unlink()
        raise HTTPException(status_code=400, detail={"code": "EMPTY_FILE", "message": "Uploaded file is empty"})

    detected_mime = mimetypes.guess_type(original_filename)[0] or file.content_type or "application/octet-stream"
        
    attachment = await repo.add_file_attachment({
        "id": file_id,
        "task_id": task_id,
        "original_filename": original_filename,
        "storage_filename": storage_filename,
        "mime_type": detected_mime,
        "file_size": total_size,
        "uploaded_by_id": current_user.id,
        "created_at": datetime.now(timezone.utc)
    })
    await service.activity_repo.create({
        "actor_id": current_user.id,
        "action": "FILE_UPLOADED",
        "target_type": "file",
        "target_id": file_id,
        "division": current_user.division,
        "meta": {"task_id": task_id, "filename": original_filename, "size": total_size}
    })
    await db.commit()
    return {
        "id": attachment.id,
        "original_filename": attachment.original_filename,
        "mime_type": attachment.mime_type,
        "file_size": attachment.file_size,
        "uploaded_by_id": attachment.uploaded_by_id,
        "uploaded_by_name": current_user.name,
        "created_at": attachment.created_at,
    }


@router.get("/attachments/{file_id}/download")
async def download_attachment(
    file_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.repositories.task_repo import TaskRepository
    repo = TaskRepository(db)
    attachment = await repo.get_file_attachment(file_id)
    if not attachment or attachment.is_deleted:
        raise HTTPException(status_code=404, detail="File not found")
    service = TaskService(db)
    task = await service.get_task_or_404(attachment.task_id, include_relations=True)
    assert_can_view_task(current_user, task)
    path = attachment_path(attachment.task_id, attachment.storage_filename)
    if not path.exists():
        raise HTTPException(status_code=404, detail={"code": "FILE_MISSING", "message": "Stored file is missing"})
    await service.activity_repo.create({
        "actor_id": current_user.id,
        "action": "FILE_DOWNLOADED",
        "target_type": "file",
        "target_id": file_id,
        "division": task.division,
        "meta": {"task_id": attachment.task_id, "filename": attachment.original_filename}
    })
    await db.commit()
    return FileResponse(
        path,
        media_type=attachment.mime_type,
        filename=attachment.original_filename,
    )


@router.delete("/attachments/{file_id}", response_model=OkResponse)
async def delete_attachment(
    file_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.repositories.task_repo import TaskRepository
    repo = TaskRepository(db)
    attachment = await repo.get_file_attachment(file_id)
    if not attachment or attachment.is_deleted:
        raise HTTPException(status_code=404, detail="File not found")
    service = TaskService(db)
    task = await service.get_task_or_404(attachment.task_id, include_relations=True)
    assert_can_manage_task(current_user, task)
    await repo.soft_delete_file_attachment(attachment)
    await service.activity_repo.create({
        "actor_id": current_user.id,
        "action": "FILE_DELETED",
        "target_type": "file",
        "target_id": file_id,
        "division": task.division,
        "meta": {"task_id": attachment.task_id, "filename": attachment.original_filename}
    })
    await db.commit()
    return OkResponse(message="File deleted")
