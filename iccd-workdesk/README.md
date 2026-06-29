# ICCD WorkDesk

ICCD WorkDesk is a sanitized personal-project workflow system for ICCD-style task assignment, employee visibility, reports, KPI tracking, storage/backup operations, activity logs, and role-based task workflows. It uses dummy data only.

## Demo Notice

This repository is a personal demo/portfolio version. It does not contain real company employee directories, production database dumps, real branch lists, real regulatory documents, or private organizational data. All seed users, task examples, branch/entity names, and dashboard records are synthetic.

## Feature Overview

- Role-based login and scoped navigation.
- Hierarchy-aware dashboards for Super Admin, ICCD Head, Division Head, Wing Head, and Employee users.
- Task creation for single employees or multi-employee teams with a team leader.
- Task detail workflows for progress updates, edit, complete, reopen, forward, reassign, subtasks, team members, and partnerships.
- Employee overview and profile analytics using dummy KPI data.
- Private activity logs with Super Admin-wide visibility and filtered review.
- Notifications, reports, storage/backup controls, recycle bin, and attachment workflows.

## Local Setup

For a full collaborator setup on Windows or macOS, including PostgreSQL, Python, Node, seed data, verification, and troubleshooting, read [docs/setup-guide.md](docs/setup-guide.md).

### Backend

```bash
cd backend
cp .env.example .env
python3.12 -m venv venv_312
./venv_312/bin/pip install -r requirements.txt
./venv_312/bin/alembic upgrade head
./venv_312/bin/python app/scripts/seed.py
./venv_312/bin/uvicorn app.main:app --reload
```

The seed script creates a dummy employee directory and default users with password `Password123!`.

### Seeded Test Logins

After running `./venv_312/bin/python app/scripts/seed.py`, use these dummy accounts:

| Purpose | Employee ID | Role | Password |
| --- | --- | --- | --- |
| Full admin panel testing | `ADMIN-001` | `SUPER_ADMIN` | `Password123!` |
| ICCD-wide leadership testing | `ICCD-001` | `ICCD_HEAD` | `Password123!` |
| Audit division testing | `AUD-HEAD` | `AUDIT_HEAD` | `Password123!` |
| Compliance division testing | `COM-HEAD` | `COMPLIANCE_HEAD` | `Password123!` |
| Monitoring division testing | `MON-HEAD` | `MONITORING_HEAD` | `Password123!` |

The `ADMIN-001` account is a controlled developer/admin seed account for local testing and handoff. Change its password before any real deployment.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Database Handoff

Do not commit local PostgreSQL dumps, `.env`, uploads, reports, or backup folders. The shared database baseline is:

1. Run Alembic migrations.
2. Run `backend/app/scripts/seed.py`.
3. Log in with a seeded employee ID and `Password123!`.

This keeps every developer’s database reproducible from source-controlled migrations and dummy seed data.

## Verification

```bash
cd backend
./venv_312/bin/python -m compileall app tests
./venv_312/bin/python -m unittest discover -s tests

cd ../frontend
npm run build
```

Current handoff pass gates:

| Check | Status |
| --- | --- |
| Backend import check | Passed |
| Backend compile: `python -m compileall app tests` | Passed |
| Backend unit tests: `python -m unittest discover -s tests` | Passed, 12 tests |
| Frontend production build: `npm run build` | Passed |
| Alembic migration to latest head | Passed locally |
