"""
ICCD WorkDesk — SQLAlchemy Models
All tables follow the PRD Section 23 database model.
"""
import uuid
from datetime import datetime, timezone
from typing import Optional, List
from sqlalchemy import (
    String, Text, Boolean, Integer, BigInteger, DateTime,
    ForeignKey, Enum as SAEnum, JSON, UniqueConstraint, Index,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base

# ── Enums ──────────────────────────────────────────────────────────────

DivisionEnum = SAEnum(
    "AUDIT", "COMPLIANCE", "MONITORING", "ICCD",
    name="division_enum"
)
RoleEnum = SAEnum(
    "SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD",
    "MONITORING_HEAD", "WING_HEAD", "EMPLOYEE",
    name="role_enum"
)
UserStatusEnum = SAEnum(
    "PENDING_APPROVAL", "ACTIVE", "LOCKED", "DISABLED", "REJECTED",
    name="user_status_enum"
)
TaskStatusEnum = SAEnum(
    "NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE",
    "ASSIGNEE_DISABLED", "REOPENED",
    name="task_status_enum"
)
PriorityEnum = SAEnum(
    "LOW", "NORMAL", "HIGH", "URGENT",
    name="priority_enum"
)
TaskTypeEnum = SAEnum(
    "GENERAL", "TEAM_BASED", "INVESTIGATION", "COMPLIANCE", "MONITORING",
    name="task_type_enum"
)
NotificationTypeEnum = SAEnum(
    "TASK_ASSIGNED", "TASK_FORWARDED", "TASK_REASSIGNED",
    "DEADLINE_TOMORROW", "TASK_OVERDUE", "SUBTASK_ASSIGNED",
    "PROGRESS_UPDATE", "PARTNERSHIP_REQUESTED", "PARTNERSHIP_APPROVED",
    "PARTNERSHIP_REJECTED", "REGISTRATION_SUBMITTED", "REGISTRATION_APPROVED",
    "REGISTRATION_REJECTED", "ACCOUNT_DISABLED", "REPORT_READY", "SYSTEM_WARNING",
    name="notification_type_enum"
)
ActivityActionEnum = SAEnum(
    "AUTH_LOGIN", "AUTH_LOGOUT", "AUTH_FAILED", "AUTH_LOCKED", "AUTH_PASSWORD_RESET",
    "USER_REGISTERED", "USER_APPROVED", "USER_REJECTED", "USER_DISABLED", "USER_ENABLED",
    "TASK_CREATED", "TASK_UPDATED", "TASK_DELETED", "TASK_RESTORED", "TASK_PERM_DELETED",
    "TASK_FORWARDED", "TASK_REASSIGNED", "TASK_REOPENED", "TASK_PROGRESS_UPDATED",
    "TASK_DELEGATED", "SUBTASK_UPDATED", "SUBTASK_COMPLETED",
    "TASK_PARTNER_REQUESTED", "TASK_PARTNER_APPROVED", "TASK_PARTNER_REJECTED",
    "TEAM_MEMBER_ADDED", "TEAM_MEMBER_REMOVED",
    "FILE_UPLOADED", "FILE_DOWNLOADED", "FILE_DELETED",
    "REPORT_GENERATED", "BACKUP_TRIGGERED", "SYSTEM_JOB_RAN",
    name="activity_action_enum"
)
PartnershipStatusEnum = SAEnum(
    "PENDING", "APPROVED", "REJECTED",
    name="partnership_status_enum"
)
SubtaskStatusEnum = SAEnum(
    "NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE",
    name="subtask_status_enum"
)
KpiBandEnum = SAEnum("A", "B", "C", "D", "E", name="kpi_band_enum")
TargetTypeEnum = SAEnum(
    "task", "subtask", "user", "report", "file", "auth", "system",
    name="target_type_enum"
)


def utcnow():
    return datetime.now(timezone.utc)


# ── Users ──────────────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    employee_id: Mapped[str] = mapped_column(String(20), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(320))
    phone: Mapped[Optional[str]] = mapped_column(String(20))
    ext_no: Mapped[Optional[str]] = mapped_column(String(20))
    designation: Mapped[Optional[str]] = mapped_column(String(100))
    division: Mapped[str] = mapped_column(DivisionEnum, nullable=False, index=True)
    wing: Mapped[Optional[str]] = mapped_column(String(100), index=True)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(RoleEnum, nullable=False, default="EMPLOYEE", index=True)
    status: Mapped[str] = mapped_column(UserStatusEnum, nullable=False, default="PENDING_APPROVAL", index=True)
    joining_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    force_password_change: Mapped[bool] = mapped_column(Boolean, default=False)
    failed_login_attempts: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    last_sign_in_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    # Relationships
    sessions: Mapped[List["Session"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    created_tasks: Mapped[List["Task"]] = relationship("Task", foreign_keys="Task.created_by_id", back_populates="creator")
    assigned_tasks: Mapped[List["Task"]] = relationship("Task", foreign_keys="Task.assigned_to_id", back_populates="assignee")
    notifications: Mapped[List["Notification"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    activity_logs: Mapped[List["ActivityLog"]] = relationship(back_populates="actor")


class Session(Base):
    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_active_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    is_invalidated: Mapped[bool] = mapped_column(Boolean, default=False)
    ip_address: Mapped[Optional[str]] = mapped_column(String(50))

    user: Mapped["User"] = relationship(back_populates="sessions")


# ── Organization Structure ─────────────────────────────────────────────

class Division(Base):
    __tablename__ = "divisions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Wing(Base):
    __tablename__ = "wings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    division_code: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ── Tasks ──────────────────────────────────────────────────────────────

class Task(Base):
    __tablename__ = "tasks"
    __table_args__ = (
        Index("ix_tasks_division_status", "division", "status"),
        Index("ix_tasks_deadline", "deadline"),
        Index("ix_tasks_assigned_to", "assigned_to_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    tracking_id: Mapped[Optional[str]] = mapped_column(String(50), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    remarks: Mapped[Optional[str]] = mapped_column(Text)
    division: Mapped[str] = mapped_column(DivisionEnum, nullable=False, index=True)
    wing: Mapped[Optional[str]] = mapped_column(String(100))
    task_type: Mapped[str] = mapped_column(TaskTypeEnum, nullable=False)
    priority: Mapped[str] = mapped_column(PriorityEnum, nullable=False, default="NORMAL", index=True)
    status: Mapped[str] = mapped_column(TaskStatusEnum, nullable=False, default="NOT_STARTED", index=True)

    # Source fields
    received_from: Mapped[Optional[str]] = mapped_column(String(255))
    received_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    assignment_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    start_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    deadline: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    # People
    created_by_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    assigned_to_id: Mapped[Optional[int]] = mapped_column(BigInteger, ForeignKey("users.id"))
    team_leader_id: Mapped[Optional[int]] = mapped_column(BigInteger, ForeignKey("users.id"))

    # Task-type-specific fields
    branch_entity: Mapped[Optional[str]] = mapped_column(String(255))
    reference_no: Mapped[Optional[str]] = mapped_column(String(255))
    days_for_fieldwork: Mapped[Optional[int]] = mapped_column(Integer)
    days_for_report: Mapped[Optional[int]] = mapped_column(Integer)
    days_for_review: Mapped[Optional[int]] = mapped_column(Integer)
    regulatory_body: Mapped[Optional[str]] = mapped_column(String(255))
    monitoring_authority: Mapped[Optional[str]] = mapped_column(String(255))
    subject_of_compliance: Mapped[Optional[str]] = mapped_column(String(255))
    entity_monitored: Mapped[Optional[str]] = mapped_column(String(255))

    # Team
    is_team_task: Mapped[bool] = mapped_column(Boolean, default=False)
    is_cross_wing: Mapped[bool] = mapped_column(Boolean, default=False, index=True)

    # Soft delete
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    delete_reason: Mapped[Optional[str]] = mapped_column(Text)

    # Optimistic locking
    version: Mapped[int] = mapped_column(Integer, default=1)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    # Relationships
    creator: Mapped["User"] = relationship("User", foreign_keys=[created_by_id], back_populates="created_tasks")
    assignee: Mapped[Optional["User"]] = relationship("User", foreign_keys=[assigned_to_id], back_populates="assigned_tasks")
    updates: Mapped[List["TaskUpdate"]] = relationship(back_populates="task", cascade="all, delete-orphan", order_by="TaskUpdate.created_at")
    subtasks: Mapped[List["Subtask"]] = relationship(back_populates="task", cascade="all, delete-orphan")
    team_members: Mapped[List["TeamMember"]] = relationship(back_populates="task", cascade="all, delete-orphan")
    forwarding_history: Mapped[List["TaskForwardingHistory"]] = relationship(back_populates="task", cascade="all, delete-orphan", order_by="TaskForwardingHistory.created_at")
    attachments: Mapped[List["FileAttachment"]] = relationship(back_populates="task", cascade="all, delete-orphan")
    partnership_requests: Mapped[List["PartnershipRequest"]] = relationship(back_populates="task", cascade="all, delete-orphan")
    notifications: Mapped[List["Notification"]] = relationship(back_populates="related_task")


class TaskUpdate(Base):
    __tablename__ = "task_updates"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    tracking_id: Mapped[Optional[str]] = mapped_column(String(70), unique=True, index=True)
    task_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    status_at_update: Mapped[Optional[str]] = mapped_column(TaskStatusEnum)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    task: Mapped["Task"] = relationship(back_populates="updates")
    user: Mapped["User"] = relationship()


class Subtask(Base):
    __tablename__ = "subtasks"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    tracking_id: Mapped[Optional[str]] = mapped_column(String(70), unique=True, index=True)
    task_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    assigned_to_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    status: Mapped[str] = mapped_column(SubtaskStatusEnum, nullable=False, default="NOT_STARTED")
    deadline: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    task: Mapped["Task"] = relationship(back_populates="subtasks")
    assignee: Mapped["User"] = relationship()


class TeamMember(Base):
    __tablename__ = "team_members"
    __table_args__ = (UniqueConstraint("task_id", "user_id"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    task_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    is_leader: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    task: Mapped["Task"] = relationship(back_populates="team_members")
    user: Mapped["User"] = relationship()


class TaskForwardingHistory(Base):
    __tablename__ = "task_forwarding_history"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    task_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    from_user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    to_user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    action_type: Mapped[str] = mapped_column(String(20), default="FORWARDED")  # FORWARDED or REASSIGNED
    reason: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    task: Mapped["Task"] = relationship(back_populates="forwarding_history")
    from_user: Mapped["User"] = relationship("User", foreign_keys=[from_user_id])
    to_user: Mapped["User"] = relationship("User", foreign_keys=[to_user_id])


class PartnershipRequest(Base):
    __tablename__ = "partnership_requests"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    task_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    requester_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    partner_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    approver_id: Mapped[Optional[int]] = mapped_column(BigInteger, ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(PartnershipStatusEnum, nullable=False, default="PENDING")
    reason: Mapped[Optional[str]] = mapped_column(Text)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    task: Mapped["Task"] = relationship(back_populates="partnership_requests")
    requester: Mapped["User"] = relationship("User", foreign_keys=[requester_id])
    partner: Mapped["User"] = relationship("User", foreign_keys=[partner_id])
    approver: Mapped[Optional["User"]] = relationship("User", foreign_keys=[approver_id])


# ── File Attachments ───────────────────────────────────────────────────

class FileAttachment(Base):
    __tablename__ = "file_attachments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    task_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    uploaded_by_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_filename: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    task: Mapped["Task"] = relationship(back_populates="attachments")
    uploaded_by: Mapped["User"] = relationship()


# ── Notifications ──────────────────────────────────────────────────────

class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    type: Mapped[str] = mapped_column(NotificationTypeEnum, nullable=False)
    related_task_id: Mapped[Optional[int]] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="SET NULL"))
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship(back_populates="notifications")
    related_task: Mapped[Optional["Task"]] = relationship(back_populates="notifications")


# ── Activity Logs ──────────────────────────────────────────────────────

class ActivityLog(Base):
    __tablename__ = "activity_logs"
    __table_args__ = (
        Index("ix_activity_logs_actor_created", "actor_id", "created_at"),
        Index("ix_activity_logs_division_created", "division", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    actor_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False, index=True)
    action: Mapped[str] = mapped_column(ActivityActionEnum, nullable=False, index=True)
    target_type: Mapped[Optional[str]] = mapped_column(TargetTypeEnum)
    target_id: Mapped[Optional[str]] = mapped_column(String(50))
    meta: Mapped[Optional[dict]] = mapped_column(JSON)
    ip_address: Mapped[Optional[str]] = mapped_column(String(50))
    division: Mapped[Optional[str]] = mapped_column(DivisionEnum)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    actor: Mapped["User"] = relationship(back_populates="activity_logs")


# ── KPI Snapshots ──────────────────────────────────────────────────────

class KpiSnapshot(Base):
    __tablename__ = "kpi_snapshots"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(BigInteger, ForeignKey("users.id"), index=True)
    division: Mapped[Optional[str]] = mapped_column(DivisionEnum)
    wing: Mapped[Optional[str]] = mapped_column(String(100))
    period: Mapped[str] = mapped_column(String(20), nullable=False)  # weekly/monthly/quarterly
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    total_tasks: Mapped[int] = mapped_column(Integer, default=0)
    completed_tasks: Mapped[int] = mapped_column(Integer, default=0)
    on_time_tasks: Mapped[int] = mapped_column(Integer, default=0)
    overdue_tasks: Mapped[int] = mapped_column(Integer, default=0)
    avg_completion_days: Mapped[Optional[int]] = mapped_column(Integer)
    completion_rate: Mapped[int] = mapped_column(Integer, default=0)
    on_time_rate: Mapped[int] = mapped_column(Integer, default=0)
    overdue_rate: Mapped[int] = mapped_column(Integer, default=0)
    score: Mapped[int] = mapped_column(Integer, default=0)
    band: Mapped[str] = mapped_column(KpiBandEnum, default="C")
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped[Optional["User"]] = relationship()


# ── System Settings ────────────────────────────────────────────────────

class SystemSetting(Base):
    __tablename__ = "system_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
