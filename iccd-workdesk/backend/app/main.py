from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.core.config import settings
from app.jobs.scheduler import start_scheduler, stop_scheduler

# We will import routers later when they are created
from app.api.v1.routers import user_router, task_router, dashboard_router, notification_router, activity_router, report_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_scheduler()
    yield
    stop_scheduler()

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="ICCD WorkDesk API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"success": False, "error": {"code": "INTERNAL_ERROR", "message": str(exc)}},
    )

@app.get("/api/ping")
async def ping():
    import time
    return {"ok": True, "ts": int(time.time() * 1000)}

app.include_router(user_router.router, prefix="/api/v1/users", tags=["Users"])
app.include_router(task_router.router, prefix="/api/v1/tasks", tags=["Tasks"])
app.include_router(dashboard_router.router, prefix="/api/v1/dashboard", tags=["Dashboard"])
app.include_router(notification_router.router, prefix="/api/v1/notifications", tags=["Notifications"])
app.include_router(activity_router.router, prefix="/api/v1/activity-logs", tags=["Activity Logs"])
app.include_router(report_router.router, prefix="/api/v1/reports", tags=["Reports"])
