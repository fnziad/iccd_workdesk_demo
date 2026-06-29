# ICCD WorkDesk Offline Deployment Notes

This deployment target is a Windows Server or internal LAN host with no runtime internet dependency.

## Backend

- Install PostgreSQL and create the `iccd_workdesk` database.
- Configure `backend/.env` with `DATABASE_URL`, `SECRET_KEY`, `STORAGE_BASE_PATH`, `BACKUP_BASE_PATH`, and upload limits.
- Install Python wheels from a local package bundle, then run:
  - `./venv_312/bin/python -m compileall app`
  - `./venv_312/bin/alembic upgrade head`
  - `./venv_312/bin/python app/scripts/seed.py`
- Run Uvicorn under NSSM or Windows Service Manager:
  - `./venv_312/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000`

## Frontend

- Install npm packages from a local npm cache or pre-downloaded bundle.
- Build static assets with `npm run build`.
- Serve `frontend/dist` through Nginx or IIS reverse proxy.
- Proxy `/api/` requests to the Uvicorn backend.

## Storage And Backup

- Files are stored under `STORAGE_BASE_PATH`.
- Generated reports are retained under `STORAGE_BASE_PATH/reports` for 7 days and then purged by the scheduler.
- Manual backup creates a manifest under `BACKUP_BASE_PATH` and records `BACKUP_TRIGGERED`.
- The app scheduler also creates a scheduled backup manifest daily at 02:00 UTC. When PostgreSQL is configured and `pg_dump` is available, the manifest includes a database dump path.
- Retain database dumps and filesystem backups for 30 days.
- Restore procedure:
  - Stop frontend/backend services.
  - Restore PostgreSQL from the selected dump.
  - Restore `STORAGE_BASE_PATH` from the matching filesystem backup.
  - Start backend, confirm `/api/ping`.
  - Start frontend and run the smoke checklist.

## Scheduled Jobs

The in-process APScheduler starts with the FastAPI app when `SCHEDULER_ENABLED=true`.

- Overdue detection: every 30 minutes.
- Deadline warnings: daily at 08:00 UTC.
- KPI recalculation: daily at 01:00 UTC.
- Scheduled backup manifest and database dump: daily at 02:00 UTC.
- Storage usage warning notifications: daily at 02:10 UTC.
- Notification cleanup: daily at 02:30 UTC.
- Soft-delete cleanup: daily at 03:00 UTC.
- Report cleanup: daily at 03:15 UTC.

Run only one backend scheduler instance in production to avoid duplicate notifications or KPI snapshots.

## No-Internet Verification

- Disconnect outbound internet access.
- Start PostgreSQL, backend service, and static frontend server.
- Confirm login, dashboard, task creation, attachment upload/download, reports, storage stats, manual backup, and KPI recalculation.
