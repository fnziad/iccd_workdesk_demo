from fastapi import APIRouter, Depends, HTTPException, Query, Response, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import case, desc, func, select
from typing import Optional

from app.core.database import get_db
from app.core.config import settings
from app.core.rbac import assert_can_view_user, assert_super_admin, assert_can_review_registration
from app.core.security import (
    get_current_user, create_access_token, verify_password, hash_password,
    decode_token, get_token_from_request,
)
from app.models.models import ActivityLog, KpiSnapshot, User, Task
from app.repositories.activity_repo import ActivityLogRepository
from app.repositories.notification_repo import NotificationRepository
from app.repositories.user_repo import UserRepository
from app.services.kpi_service import KpiService
from app.schemas.schemas import (
    OkResponse, LoginRequest, LoginResponse, UserDetail, UserListResponse,
    RegistrationRequest, UpdateUserRoleRequest, UpdateUserStatusRequest,
    ChangePasswordRequest, RegistrationDecisionRequest, ResetPasswordResponse,
)
from datetime import datetime, timezone, timedelta
import secrets
import string

router = APIRouter()


def generate_temp_password(length: int = 12) -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*"
    while True:
        password = "".join(secrets.choice(alphabet) for _ in range(length))
        if (
            any(c.isupper() for c in password)
            and any(c.isdigit() for c in password)
            and any(c in "!@#$%^&*" for c in password)
        ):
            return password

@router.post("/login", response_model=LoginResponse)
async def login(data: LoginRequest, response: Response, request: Request, db: AsyncSession = Depends(get_db)):
    repo = UserRepository(db)
    activity_repo = ActivityLogRepository(db)
    user = await repo.get_by_employee_id(data.employee_id)
    now = datetime.now(timezone.utc)
    
    if not user:
        raise HTTPException(status_code=401, detail={"code": "INVALID_CREDENTIALS", "message": "Invalid credentials or inactive account"})

    if user.status == "LOCKED" and user.locked_until and user.locked_until <= now:
        user.status = "ACTIVE"
        user.failed_login_attempts = 0
        user.locked_until = None
        await db.flush()

    if user.status != "ACTIVE":
        raise HTTPException(status_code=401, detail={"code": "INVALID_CREDENTIALS", "message": "Invalid credentials or inactive account"})
        
    if not user.password_hash or not verify_password(data.password, user.password_hash):
        user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
        if user.failed_login_attempts >= 5:
            user.status = "LOCKED"
            user.locked_until = now + timedelta(minutes=15)
            await activity_repo.create({
                "actor_id": user.id,
                "action": "AUTH_LOCKED",
                "target_type": "auth",
                "target_id": str(user.id),
                "ip_address": request.client.host if request.client else None,
                "division": user.division,
                "meta": {"employee_id": user.employee_id},
            })
        else:
            await activity_repo.create({
                "actor_id": user.id,
                "action": "AUTH_FAILED",
                "target_type": "auth",
                "target_id": str(user.id),
                "ip_address": request.client.host if request.client else None,
                "division": user.division,
                "meta": {"employee_id": user.employee_id, "attempts": user.failed_login_attempts},
            })
        await db.commit()
        raise HTTPException(status_code=401, detail={"code": "INVALID_CREDENTIALS", "message": "Invalid credentials"})
        
    # Successful login
    user.last_sign_in_at = now
    user.failed_login_attempts = 0
    user.locked_until = None
    expires_at = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    session = await repo.create_session(
        user_id=user.id,
        expires_at=expires_at,
        ip_address=request.client.host if request.client else None,
    )
    
    token = create_access_token(data={
        "sub": str(user.id),
        "user_id": user.id,
        "role": user.role,
        "division": user.division,
        "wing": user.wing,
        "sid": session.id,
        "session_id": session.id,
    })
    await activity_repo.create({
        "actor_id": user.id,
        "action": "AUTH_LOGIN",
        "target_type": "auth",
        "target_id": str(user.id),
        "ip_address": request.client.host if request.client else None,
        "division": user.division,
        "meta": {"method": "password"},
    })
    await db.commit()
    
    # Set HTTP-only cookie
    response.set_cookie(
        key="iccd_token",
        value=token,
        httponly=True,
        samesite="lax",
        secure=not settings.DEBUG,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    
    return LoginResponse(token=token, user=user) # type: ignore

@router.post("/logout", response_model=OkResponse)
async def logout(request: Request, response: Response, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    token = get_token_from_request(request)
    if token:
        payload = decode_token(token)
        session_id = payload.get("sid")
        if session_id:
            repo = UserRepository(db)
            await repo.invalidate_session(session_id)
    activity_repo = ActivityLogRepository(db)
    await activity_repo.create({
        "actor_id": current_user.id,
        "action": "AUTH_LOGOUT",
        "target_type": "auth",
        "target_id": str(current_user.id),
        "ip_address": request.client.host if request.client else None,
        "division": current_user.division,
    })
    await db.commit()
    response.delete_cookie("iccd_token")
    return OkResponse(message="Logged out")

@router.post("/change-password", response_model=OkResponse)
async def change_password(
    data: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.password_hash or not verify_password(data.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail={"code": "INVALID_PASSWORD", "message": "Current password is incorrect"})
    current_user.password_hash = hash_password(data.new_password)
    current_user.force_password_change = False
    activity_repo = ActivityLogRepository(db)
    await activity_repo.create({
        "actor_id": current_user.id,
        "action": "AUTH_PASSWORD_RESET",
        "target_type": "auth",
        "target_id": str(current_user.id),
        "division": current_user.division,
        "meta": {"self_change": True},
    })
    await db.commit()
    return OkResponse(message="Password changed")

@router.post("/register", response_model=OkResponse)
async def register(data: RegistrationRequest, db: AsyncSession = Depends(get_db)):
    repo = UserRepository(db)
    existing = await repo.get_by_employee_id(data.employee_id)
    if existing:
        raise HTTPException(status_code=409, detail={"code": "DUPLICATE_EMPLOYEE_ID", "message": "Employee ID already exists"})
    user = await repo.create({
        **data.model_dump(exclude={"password"}),
        "password_hash": hash_password(data.password),
        "status": "PENDING_APPROVAL",
        "role": "EMPLOYEE",
        "force_password_change": False,
    })
    activity_repo = ActivityLogRepository(db)
    notification_repo = NotificationRepository(db)
    await activity_repo.create({
        "actor_id": user.id,
        "action": "USER_REGISTERED",
        "target_type": "user",
        "target_id": str(user.id),
        "division": user.division,
        "meta": {"employee_id": user.employee_id, "name": user.name},
    })
    reviewers_result = await db.execute(
        select(User).where(User.role.in_(["SUPER_ADMIN", "ICCD_HEAD"]))
    )
    for reviewer in reviewers_result.scalars().all():
        await notification_repo.create({
            "user_id": reviewer.id,
            "title": "Registration review required",
            "message": f"New registration request from {user.name} ({user.employee_id}).",
            "type": "REGISTRATION_SUBMITTED",
        })
    await db.commit()
    return OkResponse(message="Registration submitted for approval")

@router.get("/me", response_model=UserDetail)
async def get_me(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    repo = UserRepository(db)
    stats = await repo.get_task_stats(current_user.id)
    user_data = current_user.__dict__.copy()
    user_data["task_stats"] = stats
    return user_data

@router.get("", response_model=UserListResponse)
async def list_users(
    division: Optional[str] = None,
    wing: Optional[str] = None,
    role: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    repo = UserRepository(db)
    users, total = await repo.list_users(
        division=division,
        wing=wing,
        role=role,
        status=status,
        search=search,
        page=page,
        limit=limit,
        viewer_id=current_user.id,
        viewer_role=current_user.role,
        viewer_division=current_user.division,
        viewer_wing=current_user.wing
    )
    
    return UserListResponse(
        users=[u for u in users], # Task stats omitted for list view performance, fetched via /users/{id}
        meta={"total": total, "page": page, "limit": limit, "total_pages": (total + limit - 1) // limit}
    )

@router.get("/registration-requests", response_model=UserListResponse)
async def list_registration_requests(
    division: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    assert_can_review_registration(current_user)
    repo = UserRepository(db)
    scoped_division = division
    if current_user.role in ("AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"):
        scoped_division = current_user.division
    users, total = await repo.list_users(
        division=scoped_division,
        status="PENDING_APPROVAL",
        page=page,
        limit=limit,
        viewer_id=current_user.id,
        viewer_role=current_user.role,
        viewer_division=current_user.division,
        viewer_wing=current_user.wing,
    )
    return UserListResponse(
        users=[u for u in users],
        meta={"total": total, "page": page, "limit": limit, "total_pages": (total + limit - 1) // limit},
    )

@router.get("/{user_id}", response_model=UserDetail)
async def get_user_detail(user_id: int, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    assert_can_view_user(current_user, user)
    stats = await repo.get_task_stats(user.id)
    user_data = user.__dict__.copy()
    user_data["task_stats"] = stats
    return user_data


def serialize_profile_task(task: Task) -> dict:
    return {
        "id": task.id,
        "tracking_id": task.tracking_id,
        "title": task.title,
        "division": task.division,
        "wing": task.wing,
        "task_type": task.task_type,
        "priority": task.priority,
        "status": task.status,
        "deadline": task.deadline,
        "completed_at": task.completed_at,
        "created_at": task.created_at,
    }


def serialize_profile_user(user: User) -> dict:
    return {
        "id": user.id,
        "employee_id": user.employee_id,
        "name": user.name,
        "email": user.email,
        "phone": user.phone,
        "ext_no": user.ext_no,
        "designation": user.designation,
        "division": user.division,
        "wing": user.wing,
        "role": user.role,
        "status": user.status,
        "force_password_change": user.force_password_change,
        "joining_date": user.joining_date,
        "last_sign_in_at": user.last_sign_in_at,
        "created_at": user.created_at,
    }


@router.get("/{user_id}/profile-overview")
async def get_employee_profile_overview(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    assert_can_view_user(current_user, user)

    stats = await repo.get_task_stats(user.id)
    kpi = (
        await db.execute(
            select(KpiSnapshot)
            .where(KpiSnapshot.user_id == user.id)
            .order_by(desc(KpiSnapshot.calculated_at))
            .limit(1)
        )
    ).scalar_one_or_none()
    active_tasks = (
        await db.execute(
            select(Task)
            .where(
                Task.assigned_to_id == user.id,
                Task.is_deleted == False,
                Task.status.in_(["NOT_STARTED", "IN_PROGRESS", "OVERDUE", "REOPENED", "ASSIGNEE_DISABLED"]),
            )
            .order_by(Task.deadline.asc().nullslast(), desc(Task.created_at))
            .limit(12)
        )
    ).scalars().all()
    completed_tasks = (
        await db.execute(
            select(Task)
            .where(Task.assigned_to_id == user.id, Task.is_deleted == False, Task.status == "COMPLETED")
            .order_by(desc(Task.completed_at))
            .limit(12)
        )
    ).scalars().all()
    overdue_tasks = (
        await db.execute(
            select(Task)
            .where(Task.assigned_to_id == user.id, Task.is_deleted == False, Task.status == "OVERDUE")
            .order_by(Task.deadline.asc().nullslast())
            .limit(12)
        )
    ).scalars().all()
    activity_logs = (
        await db.execute(
            select(ActivityLog)
            .where(ActivityLog.actor_id == user.id)
            .order_by(desc(ActivityLog.created_at))
            .limit(20)
        )
    ).scalars().all()
    monthly_result = await db.execute(
        select(
            func.to_char(Task.created_at, "YYYY-MM").label("month"),
            func.count(Task.id).label("total"),
            func.sum(case((Task.status == "COMPLETED", 1), else_=0)).label("completed"),
        )
        .where(Task.assigned_to_id == user.id, Task.is_deleted == False)
        .group_by("month")
        .order_by("month")
        .limit(12)
    )

    return {
        "user": serialize_profile_user(user),
        "task_stats": stats,
        "kpi": kpi,
        "active_tasks": [serialize_profile_task(task) for task in active_tasks],
        "completed_tasks": [serialize_profile_task(task) for task in completed_tasks],
        "overdue_tasks": [serialize_profile_task(task) for task in overdue_tasks],
        "monthly_trend": [dict(row) for row in monthly_result.mappings().all()],
        "activity_logs": [
            {
                "id": log.id,
                "action": log.action,
                "target_type": log.target_type,
                "target_id": log.target_id,
                "meta": log.meta,
                "ip_address": log.ip_address if current_user.role in ("SUPER_ADMIN", "ICCD_HEAD") else None,
                "division": log.division,
                "created_at": log.created_at,
            }
            for log in activity_logs
        ],
    }

@router.put("/{user_id}/role", response_model=OkResponse)
async def update_user_role(
    user_id: int,
    data: UpdateUserRoleRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    assert_super_admin(current_user)
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if data.role == "SUPER_ADMIN":
        raise HTTPException(status_code=400, detail={"code": "SUPER_ADMIN_SEED_ONLY", "message": "Super Admin can only be assigned by seed/admin database process"})
    if user.role == "SUPER_ADMIN" and data.role != "SUPER_ADMIN":
        raise HTTPException(status_code=400, detail={"code": "SUPER_ADMIN_PROTECTED", "message": "Super Admin role cannot be changed from the UI"})
    user.role = data.role
    await db.commit()
    return OkResponse(message="Role updated")

@router.put("/{user_id}/status", response_model=OkResponse)
async def update_user_status(
    user_id: int,
    data: UpdateUserStatusRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    assert_super_admin(current_user)
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.status = data.status
    activity_repo = ActivityLogRepository(db)
    notification_repo = NotificationRepository(db)
    affected_tasks = 0
    if data.status == "DISABLED":
        await repo.invalidate_user_sessions(user.id)
        result = await db.execute(select(Task).where(
            Task.assigned_to_id == user.id,
            Task.is_deleted == False,
            Task.status.in_(["NOT_STARTED", "IN_PROGRESS", "OVERDUE", "REOPENED"]),
        ))
        for task in result.scalars().all():
            task.status = "ASSIGNEE_DISABLED"
            affected_tasks += 1
            await notification_repo.create({
                "user_id": task.created_by_id,
                "title": "Task assignee disabled",
                "message": f"{task.title} needs reassignment.",
                "type": "ACCOUNT_DISABLED",
                "related_task_id": task.id,
            })
    await activity_repo.create({
        "actor_id": current_user.id,
        "action": "USER_DISABLED" if data.status == "DISABLED" else "USER_ENABLED",
        "target_type": "user",
        "target_id": str(user.id),
        "division": user.division,
        "meta": {"status": data.status, "reason": data.reason, "affected_tasks": affected_tasks},
    })
    await db.commit()
    return OkResponse(message="Status updated")

@router.post("/{user_id}/reset-password", response_model=ResetPasswordResponse)
async def reset_user_password(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    assert_super_admin(current_user)
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    temp_password = generate_temp_password()
    user.password_hash = hash_password(temp_password)
    user.force_password_change = True
    await repo.invalidate_user_sessions(user.id)
    activity_repo = ActivityLogRepository(db)
    await activity_repo.create({
        "actor_id": current_user.id,
        "action": "AUTH_PASSWORD_RESET",
        "target_type": "user",
        "target_id": str(user.id),
        "division": user.division,
        "meta": {"employee_id": user.employee_id},
    })
    await db.commit()
    return ResetPasswordResponse(temp_password=temp_password, message="Temporary password generated")

@router.post("/{user_id}/registration-decision", response_model=OkResponse)
async def decide_registration(
    user_id: int,
    data: RegistrationDecisionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    assert_can_review_registration(current_user, user)
    if user.status != "PENDING_APPROVAL":
        raise HTTPException(
            status_code=400,
            detail={"code": "REGISTRATION_ALREADY_DECIDED", "message": "This registration request has already been reviewed"},
        )

    activity_repo = ActivityLogRepository(db)
    notification_repo = NotificationRepository(db)
    if data.approved:
        user.status = "ACTIVE"
        action = "USER_APPROVED"
        notification_type = "REGISTRATION_APPROVED"
        message = "Registration approved"
        notification_message = "Your ICCD WorkDesk account has been approved."
    else:
        user.status = "REJECTED"
        action = "USER_REJECTED"
        notification_type = "REGISTRATION_REJECTED"
        message = "Registration rejected"
        notification_message = data.reason or "Your ICCD WorkDesk registration request was rejected."

    await activity_repo.create({
        "actor_id": current_user.id,
        "action": action,
        "target_type": "user",
        "target_id": str(user.id),
        "division": user.division,
        "meta": {
            "employee_id": user.employee_id,
            "name": user.name,
            "reason": data.reason,
        },
    })
    await notification_repo.create({
        "user_id": user.id,
        "title": message,
        "message": notification_message,
        "type": notification_type,
    })
    await db.commit()
    return OkResponse(message=message)

@router.post("/{user_id}/kpi-compute")
async def compute_kpi(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if current_user.role not in ("SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"):
        raise HTTPException(status_code=403, detail="Forbidden")
        
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
        
    service = KpiService(db)
    snapshot = await service.calculate_snapshot(user_id=user.id, division=user.division, wing=user.wing)
    await db.commit()
    return snapshot
