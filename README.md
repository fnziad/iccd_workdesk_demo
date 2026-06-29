# ICCD WorkDesk Demo

ICCD WorkDesk Demo is a sanitized personal-project workflow application for ICCD-style task assignment, role-based dashboards, employee profiles, activity logs, reports, KPI tracking, storage/backup controls, and task collaboration.

This repository uses dummy data only. It does not contain real company employee directories, production database dumps, real branch lists, real regulatory documents, or private organizational data.

## Project Location

The application source lives in:

```text
iccd-workdesk/
```

Useful docs:

- [App README](iccd-workdesk/README.md)
- [Collaborator Setup Guide](iccd-workdesk/docs/setup-guide.md)
- [Sanitized PRD](iccd-workdesk/docs/prd/master_prd.md)
- [Deployment Notes](iccd-workdesk/docs/deployment.md)

## Features

- Role-based login and navigation.
- Hierarchy-aware dashboards.
- Single-person and multi-employee team task creation.
- Task progress, edit, complete, reopen, forward, reassign, subtasks, team members, and partnership workflows.
- Employee profile analytics and dummy KPI snapshots.
- Filtered private activity logs.
- Notifications, reports, recycle bin, storage, backup, and attachment workflows.

## Quick Start

Backend:

```bash
cd iccd-workdesk/backend
cp .env.example .env
python3.12 -m venv venv_312
./venv_312/bin/pip install -r requirements.txt
./venv_312/bin/alembic upgrade head
./venv_312/bin/python app/scripts/seed.py
./venv_312/bin/uvicorn app.main:app --reload
```

Frontend:

```bash
cd iccd-workdesk/frontend
npm install
npm run dev
```

Open:

```text
http://localhost:5173
```

## Demo Logins

All seeded accounts use password `Password123!`.

| Purpose | Employee ID | Role |
| --- | --- | --- |
| Full admin panel testing | `ADMIN-001` | `SUPER_ADMIN` |
| ICCD-wide leadership testing | `ICCD-001` | `ICCD_HEAD` |
| Audit division testing | `AUD-HEAD` | `AUDIT_HEAD` |
| Compliance division testing | `COM-HEAD` | `COMPLIANCE_HEAD` |
| Monitoring division testing | `MON-HEAD` | `MONITORING_HEAD` |

## Verification

```bash
cd iccd-workdesk/backend
./venv_312/bin/python -m compileall app tests
./venv_312/bin/python -m unittest discover -s tests

cd ../frontend
npm run build
```
