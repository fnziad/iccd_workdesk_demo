from fastapi import HTTPException, status

from app.models.models import Task, User


DIVISION_HEAD_ROLES = {"AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD"}
HEAD_ROLES = {"SUPER_ADMIN", "ICCD_HEAD", *DIVISION_HEAD_ROLES, "WING_HEAD"}
SYSTEM_WIDE_ROLES = {"SUPER_ADMIN", "ICCD_HEAD"}


def forbidden(message: str = "Insufficient permissions"):
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={"code": "FORBIDDEN", "message": message},
    )


def role_can_create_task(user: User, division: str, wing: str | None = None) -> bool:
    if user.role in SYSTEM_WIDE_ROLES:
        return True
    if user.role in DIVISION_HEAD_ROLES:
        return user.division == division
    if user.role == "WING_HEAD":
        return user.division == division and (not wing or user.wing == wing)
    return False


def assert_can_create_task(user: User, division: str, wing: str | None = None) -> None:
    if not role_can_create_task(user, division, wing):
        forbidden("You cannot create tasks in this scope")


def role_can_view_user(viewer: User, target: User) -> bool:
    if viewer.role in SYSTEM_WIDE_ROLES:
        return True
    if viewer.id == target.id:
        return True
    if viewer.role in DIVISION_HEAD_ROLES:
        return viewer.division == target.division
    if viewer.role == "WING_HEAD":
        return viewer.division == target.division and viewer.wing == target.wing
    return False


def assert_can_view_user(viewer: User, target: User) -> None:
    if not role_can_view_user(viewer, target):
        forbidden("You cannot view this user")


def role_can_view_task(user: User, task: Task) -> bool:
    if user.role in SYSTEM_WIDE_ROLES:
        return True
    if user.role in DIVISION_HEAD_ROLES:
        return user.division == task.division
    if user.role == "WING_HEAD":
        return user.division == task.division and user.wing == task.wing
    if user.id in {task.created_by_id, task.assigned_to_id, task.team_leader_id}:
        return True
    if any(member.user_id == user.id for member in getattr(task, "team_members", [])):
        return True
    if any(subtask.assigned_to_id == user.id for subtask in getattr(task, "subtasks", [])):
        return True
    if any(
        request.partner_id == user.id and request.status == "APPROVED"
        for request in getattr(task, "partnership_requests", [])
    ):
        return True
    return False


def assert_can_view_task(user: User, task: Task) -> None:
    if not role_can_view_task(user, task):
        forbidden("You cannot view this task")


def role_can_manage_task(user: User, task: Task) -> bool:
    if user.role in SYSTEM_WIDE_ROLES:
        return True
    if user.role in DIVISION_HEAD_ROLES:
        return user.division == task.division
    if user.role == "WING_HEAD":
        return user.division == task.division and user.wing == task.wing
    return user.id == task.created_by_id


def assert_can_manage_task(user: User, task: Task) -> None:
    if not role_can_manage_task(user, task):
        forbidden("You cannot manage this task")


def role_can_update_task(user: User, task: Task) -> bool:
    return (
        role_can_manage_task(user, task)
        or user.id in {task.assigned_to_id, task.team_leader_id}
        or any(member.user_id == user.id for member in getattr(task, "team_members", []))
    )


def assert_can_update_task(user: User, task: Task) -> None:
    if not role_can_update_task(user, task):
        forbidden("You cannot update this task")


def assert_super_admin(user: User) -> None:
    if user.role != "SUPER_ADMIN":
        forbidden("Only Super Admin can perform this action")


def role_can_review_registration(viewer: User, target: User | None = None) -> bool:
    if viewer.role in SYSTEM_WIDE_ROLES:
        return True
    if viewer.role in DIVISION_HEAD_ROLES:
        return target is None or viewer.division == target.division
    return False


def assert_can_review_registration(viewer: User, target: User | None = None) -> None:
    if not role_can_review_registration(viewer, target):
        forbidden("You cannot review registration requests in this scope")
