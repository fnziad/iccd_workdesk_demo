from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fpdf import FPDF
from openpyxl import Workbook
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.database import get_db
from app.core.config import settings
from app.core.security import get_wing_head_user
from app.models.models import Task, User
from app.repositories.activity_repo import ActivityLogRepository
from app.schemas.schemas import ReportRequest

router = APIRouter()


def reports_dir() -> Path:
    path = Path(settings.STORAGE_BASE_PATH).resolve() / "reports"
    path.mkdir(parents=True, exist_ok=True)
    return path


def persist_report(buffer: BytesIO, filename: str) -> Path:
    path = reports_dir() / filename
    buffer.seek(0)
    path.write_bytes(buffer.read())
    buffer.seek(0)
    return path


def report_conditions(request: ReportRequest, current_user: User):
    conditions = [Task.is_deleted == False]
    scoped_division: Optional[str] = None
    if current_user.role in ("AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD", "WING_HEAD"):
        scoped_division = current_user.division
    if scoped_division:
        conditions.append(Task.division == scoped_division)
    elif request.division:
        conditions.append(Task.division == request.division)
    if current_user.role == "WING_HEAD":
        conditions.append(Task.wing == current_user.wing)
    elif request.wing:
        conditions.append(Task.wing == request.wing)
    if request.employee_id:
        conditions.append(Task.assigned_to_id == request.employee_id)
    if request.task_id:
        conditions.append(Task.id == request.task_id)
    if request.status:
        conditions.append(Task.status == request.status)
    if request.priority:
        conditions.append(Task.priority == request.priority)
    if request.date_from:
        conditions.append(Task.created_at >= request.date_from)
    if request.date_to:
        conditions.append(Task.created_at <= request.date_to)
    return conditions


async def fetch_report_tasks(db: AsyncSession, request: ReportRequest, current_user: User):
    query = (
        select(Task)
        .options(joinedload(Task.creator), joinedload(Task.assignee))
        .where(and_(*report_conditions(request, current_user)))
        .order_by(Task.created_at.desc())
        .limit(5000)
    )
    result = await db.execute(query)
    return result.scalars().unique().all()


def task_rows(tasks):
    return [[
        task.id,
        task.title,
        task.division,
        task.wing or "",
        task.task_type,
        task.priority,
        task.status,
        task.assignee.name if task.assignee else "",
        task.deadline.strftime("%Y-%m-%d") if task.deadline else "",
    ] for task in tasks]


def build_pdf(tasks, request: ReportRequest) -> BytesIO:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 14)
    pdf.cell(0, 10, "ICCD WorkDesk Task Report", ln=True)
    pdf.set_font("Helvetica", size=9)
    pdf.cell(0, 7, f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}", ln=True)
    pdf.cell(0, 7, f"Report type: {request.report_type}", ln=True)
    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 8)
    headers = ["ID", "Title", "Division", "Type", "Priority", "Status", "Assignee", "Deadline"]
    widths = [10, 58, 22, 24, 18, 24, 28, 20]
    for header, width in zip(headers, widths):
        pdf.cell(width, 7, header, border=1)
    pdf.ln()
    pdf.set_font("Helvetica", size=7)
    for row in task_rows(tasks):
        values = [row[0], row[1][:38], row[2], row[4], row[5], row[6], row[7][:18], row[8]]
        for value, width in zip(values, widths):
            pdf.cell(width, 6, str(value), border=1)
        pdf.ln()
    buffer = BytesIO()
    payload = pdf.output(dest="S")
    buffer.write(payload.encode("latin-1") if isinstance(payload, str) else bytes(payload))
    buffer.seek(0)
    return buffer


def build_excel(tasks) -> BytesIO:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Task Report"
    sheet.append(["ID", "Title", "Division", "Wing", "Type", "Priority", "Status", "Assignee", "Deadline"])
    for row in task_rows(tasks):
        sheet.append(row)
    for column in sheet.columns:
        max_length = max(len(str(cell.value or "")) for cell in column)
        sheet.column_dimensions[column[0].column_letter].width = min(max(max_length + 2, 10), 45)
    buffer = BytesIO()
    workbook.save(buffer)
    buffer.seek(0)
    return buffer


@router.post("/generate")
async def generate_report(
    request: ReportRequest,
    current_user: User = Depends(get_wing_head_user()),
    db: AsyncSession = Depends(get_db),
):
    tasks = await fetch_report_tasks(db, request, current_user)
    activity_repo = ActivityLogRepository(db)
    await activity_repo.create({
        "actor_id": current_user.id,
        "action": "REPORT_GENERATED",
        "target_type": "report",
        "target_id": request.report_type,
        "division": current_user.division,
        "meta": {"format": request.format, "task_count": len(tasks)},
    })
    await db.commit()

    filename_date = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    if request.format.lower() in ("xlsx", "excel"):
        filename = f"iccd-report-{filename_date}.xlsx"
        buffer = build_excel(tasks)
        persist_report(buffer, filename)
        return StreamingResponse(
            buffer,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )
    if request.format.lower() != "pdf":
        raise HTTPException(status_code=400, detail={"code": "INVALID_FORMAT", "message": "Use pdf or excel"})
    filename = f"iccd-report-{filename_date}.pdf"
    buffer = build_pdf(tasks, request)
    persist_report(buffer, filename)
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/recent")
async def list_recent_reports(
    current_user: User = Depends(get_wing_head_user()),
):
    files = sorted(reports_dir().glob("iccd-report-*"), key=lambda item: item.stat().st_mtime, reverse=True)
    return [
        {
            "filename": file.name,
            "size": file.stat().st_size,
            "created_at": datetime.fromtimestamp(file.stat().st_mtime, tz=timezone.utc).isoformat(),
        }
        for file in files[:25]
    ]


@router.get("/download/{filename}")
async def download_report(
    filename: str,
    current_user: User = Depends(get_wing_head_user()),
):
    safe_name = Path(filename).name
    path = (reports_dir() / safe_name).resolve()
    if not path.is_relative_to(reports_dir().resolve()) or not path.exists():
        raise HTTPException(status_code=404, detail="Report not found")
    media_type = "application/pdf" if path.suffix == ".pdf" else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return FileResponse(path, media_type=media_type, filename=safe_name)
