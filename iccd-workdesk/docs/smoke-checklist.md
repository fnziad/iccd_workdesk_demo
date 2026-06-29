# ICCD WorkDesk Smoke Checklist

Run this after each vertical milestone before moving to deeper PRD work.

## Backend

- `cd backend`
- `./venv_312/bin/python -m compileall app`
- `./venv_312/bin/python -m unittest discover -s tests`
- `./venv_312/bin/python -c "from app.main import app; print(app.title)"`
- Start API with `./venv_312/bin/uvicorn app.main:app --reload`.
- Confirm `/api/ping` returns `{ "ok": true }`.

## Frontend

- `cd frontend`
- `npm run build`
- `npm run dev`
- Confirm login page renders without console errors.

## Core Workflow

- Seed database with `cd backend && ./venv_312/bin/python app/scripts/seed.py`.
- Log in with a seeded employee ID and `Password123!`.
- Confirm first login redirects to Profile until the temporary password is changed.
- As Super Admin, reset an employee password and confirm the temporary password is shown once.
- Confirm dashboard, task list, employee overview, notifications, reports, recycle bin, and storage routes render.
- Create a task using snake-case backend fields through the frontend form.
- Open task detail, post an update, change status, forward the task, upload a valid attachment, and verify the timeline updates.
- Download the attachment from task detail, then soft-delete it as a head/admin and confirm it disappears from the attachment list.
- Disable an active assignee and confirm their active assigned tasks move to `ASSIGNEE_DISABLED`.
- As Super Admin, confirm deleted tasks appear in Recycle Bin and can be restored or permanently deleted.
- Generate both PDF and Excel reports from the Reports page.
- Confirm generated reports appear under Recent Exports and can be downloaded again.
- As Super Admin, open Storage & Backup, trigger a manual backup manifest, and run KPI recalculation.
- Confirm dashboard KPI snapshots endpoint returns after recalculation: `/api/v1/dashboard/kpi-snapshots`.
- As Super Admin, run operations jobs on demand:
  - `/api/v1/dashboard/jobs/scheduled-backup/run`
  - `/api/v1/dashboard/jobs/storage-monitor/run`
  - `/api/v1/dashboard/jobs/overdue/run`

## Remaining PRD Gates

- Full backup restore rehearsal on Windows Server.
- Full end-to-end browser smoke with seeded PostgreSQL data.
