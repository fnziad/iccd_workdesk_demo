"""Pydantic schemas for ICCD WorkDesk API — request/response contracts."""
from __future__ import annotations
from datetime import datetime
from typing import Optional, List, Any, Dict
from pydantic import BaseModel, EmailStr, field_validator, model_validator
import re


# ── Base ───────────────────────────────────────────────────────────────

class OkResponse(BaseModel):
    success: bool = True
    message: str = "OK"


class PaginatedMeta(BaseModel):
    total: int
    page: int
    limit: int
    total_pages: int


# ── Auth ───────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    employee_id: str
    password: str


class LoginResponse(BaseModel):
    success: bool = True
    token: str
    user: "UserBasic"


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one number")
        if not re.search(r"[!@#$%^&*]", v):
            raise ValueError("Password must contain at least one special character (!@#$%^&*)")
        return v


# ── Users ──────────────────────────────────────────────────────────────

class UserBasic(BaseModel):
    id: int
    employee_id: str
    name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    ext_no: Optional[str] = None
    designation: Optional[str] = None
    division: str
    wing: Optional[str] = None
    role: str
    status: str
    force_password_change: bool = False

    model_config = {"from_attributes": True}


class UserDetail(UserBasic):
    joining_date: Optional[datetime] = None
    last_sign_in_at: Optional[datetime] = None
    created_at: datetime
    task_stats: Optional["TaskStats"] = None


class TaskStats(BaseModel):
    total: int = 0
    completed: int = 0
    in_progress: int = 0
    overdue: int = 0
    not_started: int = 0


class UserListResponse(BaseModel):
    users: List[UserDetail]
    meta: PaginatedMeta


class RegistrationRequest(BaseModel):
    employee_id: str
    name: str
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    ext_no: Optional[str] = None
    designation: Optional[str] = None
    division: str
    wing: Optional[str] = None
    password: str
    joining_date: Optional[datetime] = None

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Must contain uppercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Must contain a number")
        if not re.search(r"[!@#$%^&*]", v):
            raise ValueError("Must contain special character")
        return v


class RegistrationDecisionRequest(BaseModel):
    approved: bool
    reason: Optional[str] = None


class UpdateUserStatusRequest(BaseModel):
    status: str
    reason: Optional[str] = None


class UpdateUserRoleRequest(BaseModel):
    role: str


class ResetPasswordResponse(BaseModel):
    success: bool = True
    temp_password: str
    message: str


# ── Tasks ──────────────────────────────────────────────────────────────

class TaskCreateRequest(BaseModel):
    title: str
    description: Optional[str] = None
    remarks: Optional[str] = None
    division: str
    wing: Optional[str] = None
    task_type: str
    priority: str = "NORMAL"
    received_from: Optional[str] = None
    received_date: Optional[datetime] = None
    assignment_date: Optional[datetime] = None
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    assigned_to_id: Optional[int] = None
    is_cross_wing: bool = False
    is_team_task: bool = False
    team_leader_id: Optional[int] = None
    team_member_ids: Optional[List[int]] = None
    # Type-specific fields
    branch_entity: Optional[str] = None
    reference_no: Optional[str] = None
    days_for_fieldwork: Optional[int] = None
    days_for_report: Optional[int] = None
    days_for_review: Optional[int] = None
    regulatory_body: Optional[str] = None
    monitoring_authority: Optional[str] = None
    subject_of_compliance: Optional[str] = None
    entity_monitored: Optional[str] = None


class TaskEditRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    remarks: Optional[str] = None
    priority: Optional[str] = None
    received_from: Optional[str] = None
    received_date: Optional[datetime] = None
    assignment_date: Optional[datetime] = None
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    assigned_to_id: Optional[int] = None
    branch_entity: Optional[str] = None
    reference_no: Optional[str] = None
    days_for_fieldwork: Optional[int] = None
    days_for_report: Optional[int] = None
    days_for_review: Optional[int] = None
    regulatory_body: Optional[str] = None
    monitoring_authority: Optional[str] = None
    subject_of_compliance: Optional[str] = None
    entity_monitored: Optional[str] = None


class TaskSummary(BaseModel):
    id: int
    tracking_id: Optional[str] = None
    title: str
    division: str
    wing: Optional[str] = None
    task_type: str
    priority: str
    status: str
    is_team_task: bool = False
    is_cross_wing: bool = False
    deadline: Optional[datetime] = None
    start_date: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    assignee_name: Optional[str] = None
    assignee_id: Optional[int] = None
    creator_name: Optional[str] = None
    deleted_at: Optional[datetime] = None
    delete_reason: Optional[str] = None

    model_config = {"from_attributes": True}


class TaskUpdateEntry(BaseModel):
    id: int
    task_id: int
    user_id: int
    user_name: str
    content: str
    status_at_update: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class SubtaskOut(BaseModel):
    id: int
    tracking_id: Optional[str] = None
    task_id: int
    title: str
    description: Optional[str] = None
    assignee_id: int
    assignee_name: str
    status: str
    deadline: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class TeamMemberOut(BaseModel):
    id: int
    user_id: int
    member_name: str
    is_leader: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ForwardingHistoryOut(BaseModel):
    id: int
    from_user_id: int
    from_user_name: str
    to_user_id: int
    to_user_name: str
    action_type: str
    reason: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class PartnershipRequestOut(BaseModel):
    id: int
    requester_id: int
    requester_name: str
    partner_id: int
    partner_name: str
    status: str
    reason: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class FileAttachmentOut(BaseModel):
    id: str
    original_filename: str
    mime_type: str
    file_size: int
    uploaded_by_id: int
    uploaded_by_name: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TaskDetail(BaseModel):
    id: int
    tracking_id: Optional[str] = None
    title: str
    description: Optional[str] = None
    remarks: Optional[str] = None
    division: str
    wing: Optional[str] = None
    task_type: str
    priority: str
    status: str
    is_team_task: bool
    is_cross_wing: bool = False
    received_from: Optional[str] = None
    received_date: Optional[datetime] = None
    assignment_date: Optional[datetime] = None
    start_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    branch_entity: Optional[str] = None
    reference_no: Optional[str] = None
    days_for_fieldwork: Optional[int] = None
    days_for_report: Optional[int] = None
    days_for_review: Optional[int] = None
    regulatory_body: Optional[str] = None
    monitoring_authority: Optional[str] = None
    subject_of_compliance: Optional[str] = None
    entity_monitored: Optional[str] = None
    creator_id: int
    creator_name: str
    assignee_id: Optional[int] = None
    assignee_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    updates: List[TaskUpdateEntry] = []
    subtasks: List[SubtaskOut] = []
    team_members: List[TeamMemberOut] = []
    forwarding_history: List[ForwardingHistoryOut] = []
    attachments: List[FileAttachmentOut] = []
    partnership_requests: List[PartnershipRequestOut] = []

    model_config = {"from_attributes": True}


class TaskListResponse(BaseModel):
    tasks: List[TaskSummary]
    meta: PaginatedMeta


class AddUpdateRequest(BaseModel):
    content: str
    status: Optional[str] = None

    @field_validator("content")
    @classmethod
    def validate_content(cls, v: str) -> str:
        content = v.strip()
        if not content:
            raise ValueError("Update content is required")
        if len(content) > 4000:
            raise ValueError("Update content must be 4000 characters or less")
        return content


class UpdateStatusRequest(BaseModel):
    status: str
    note: Optional[str] = None


class ForwardRequest(BaseModel):
    to_user_id: int
    reason: Optional[str] = None


class ReassignRequest(BaseModel):
    to_user_id: int
    reason: str


class DeleteTaskRequest(BaseModel):
    reason: str


class CreateSubtaskRequest(BaseModel):
    title: str
    description: Optional[str] = None
    assigned_to_id: int
    deadline: Optional[datetime] = None


class UpdateSubtaskStatusRequest(BaseModel):
    status: str


class AddTeamMemberRequest(BaseModel):
    user_id: int
    is_leader: bool = False


class RequestPartnershipRequest(BaseModel):
    partner_id: int
    reason: Optional[str] = None


class ApprovePartnershipRequest(BaseModel):
    approved: bool
    rejection_reason: Optional[str] = None


class ReopenTaskRequest(BaseModel):
    reason: str


# ── Dashboard ──────────────────────────────────────────────────────────

class DashboardOverview(BaseModel):
    total: int = 0
    not_started: int = 0
    in_progress: int = 0
    completed: int = 0
    overdue: int = 0
    urgent: int = 0
    due_soon: int = 0


class DivisionBreakdown(BaseModel):
    division: str
    total: int = 0
    completed: int = 0
    in_progress: int = 0
    overdue: int = 0


class MonthlyTrend(BaseModel):
    month: str
    total: int = 0
    completed: int = 0


class EmployeeWorkloadItem(BaseModel):
    id: int
    name: str
    employee_id: str
    designation: Optional[str] = None
    division: str
    wing: Optional[str] = None
    status: str
    active_tasks: int = 0
    overdue_tasks: int = 0
    is_overloaded: bool = False
    is_bottleneck: bool = False


class DashboardStats(BaseModel):
    overview: DashboardOverview
    division_breakdown: List[DivisionBreakdown] = []
    monthly_trend: List[MonthlyTrend] = []


# ── Notifications ──────────────────────────────────────────────────────

class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    type: str
    related_task_id: Optional[int] = None
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationListResponse(BaseModel):
    notifications: List[NotificationOut]
    unread_count: int


# ── Activity Logs ──────────────────────────────────────────────────────

class ActivityLogOut(BaseModel):
    id: int
    actor_id: int
    actor_name: str
    actor_employee_id: str
    action: str
    target_type: Optional[str] = None
    target_id: Optional[str] = None
    meta: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    division: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ActivityLogListResponse(BaseModel):
    logs: List[ActivityLogOut]
    meta: PaginatedMeta


# ── Reports ────────────────────────────────────────────────────────────

class ReportRequest(BaseModel):
    report_type: str = "SUMMARY"  # SUMMARY, DIVISION, EMPLOYEE, TASK
    division: Optional[str] = None
    wing: Optional[str] = None
    employee_id: Optional[int] = None
    task_id: Optional[int] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    date_from: Optional[datetime] = None
    date_to: Optional[datetime] = None
    format: str = "pdf"  # pdf or excel


# ── KPI ────────────────────────────────────────────────────────────────

class KpiOut(BaseModel):
    user_id: Optional[int] = None
    division: Optional[str] = None
    wing: Optional[str] = None
    period: str
    period_start: datetime
    period_end: datetime
    total_tasks: int
    completed_tasks: int
    on_time_tasks: int
    overdue_tasks: int
    completion_rate: int
    on_time_rate: int
    overdue_rate: int
    score: int
    band: str
    calculated_at: datetime

    model_config = {"from_attributes": True}
