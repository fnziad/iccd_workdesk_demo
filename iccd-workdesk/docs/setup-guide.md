# ICCD WorkDesk Collaborator Setup Guide

This guide is for developers setting up ICCD WorkDesk on a clean Windows PC or MacBook.

## What You Need

- Git
- PostgreSQL 14 or newer
- Python 3.12
- Node.js 20 LTS or newer
- npm, included with Node.js
- A code editor, such as VS Code

Recommended project location:

- macOS: `~/SE_Projects/iccd-workdesk`
- Windows: `C:\SE_Projects\iccd-workdesk`

Avoid putting the project inside synced folders such as iCloud Drive, OneDrive, or Google Drive when possible.

## 1. Clone The Repository

macOS Terminal:

```bash
mkdir -p ~/SE_Projects
cd ~/SE_Projects
git clone https://github.com/fnziad/iccd_workdesk.git
cd iccd_workdesk/iccd-workdesk
```

Windows PowerShell:

```powershell
mkdir C:\SE_Projects
cd C:\SE_Projects
git clone https://github.com/fnziad/iccd_workdesk.git
cd C:\SE_Projects\iccd_workdesk\iccd-workdesk
```

If the repository was cloned through SSH instead of HTTPS, make sure your GitHub SSH key is already added to your GitHub account.

## 2. Create The PostgreSQL Database

The default local database settings are:

- Database: `iccd_workdesk`
- User: `iccd_user`
- Password: `iccd_password`
- Host: `localhost`
- Port: `5432`

macOS Terminal:

```bash
psql postgres
```

Windows PowerShell:

```powershell
psql -U postgres
```

Inside the PostgreSQL prompt:

```sql
CREATE USER iccd_user WITH PASSWORD 'iccd_password';
CREATE DATABASE iccd_workdesk OWNER iccd_user;
GRANT ALL PRIVILEGES ON DATABASE iccd_workdesk TO iccd_user;
\q
```

If the user or database already exists, PostgreSQL will show an error. That is fine if the credentials match your local `.env`.

## 3. Backend Setup

From the `iccd-workdesk` project folder:

macOS Terminal:

```bash
cd backend
cp .env.example .env
python3.12 -m venv venv_312
./venv_312/bin/python -m pip install --upgrade pip
./venv_312/bin/pip install -r requirements.txt
./venv_312/bin/alembic upgrade head
./venv_312/bin/python app/scripts/seed.py
./venv_312/bin/uvicorn app.main:app --reload
```

Windows PowerShell:

```powershell
cd backend
copy .env.example .env
py -3.12 -m venv venv_312
.\venv_312\Scripts\python.exe -m pip install --upgrade pip
.\venv_312\Scripts\pip.exe install -r requirements.txt
.\venv_312\Scripts\alembic.exe upgrade head
.\venv_312\Scripts\python.exe app\scripts\seed.py
.\venv_312\Scripts\uvicorn.exe app.main:app --reload
```

The backend should run at:

```text
http://localhost:8000
```

FastAPI docs should be available at:

```text
http://localhost:8000/docs
```

## 4. Frontend Setup

Open a second terminal from the same `iccd-workdesk` project folder.

macOS Terminal:

```bash
cd frontend
npm install
npm run dev
```

Windows PowerShell:

```powershell
cd frontend
npm install
npm run dev
```

Open:

```text
http://localhost:5173
```

## 5. Test Logins

After running the seed script, these local accounts are available:

| Purpose | Employee ID | Role | Password |
| --- | --- | --- | --- |
| Full admin panel testing | `ADMIN-001` | `SUPER_ADMIN` | `Password123!` |
| ICCD-wide leadership testing | `ICCD-001` | `ICCD_HEAD` | `Password123!` |
| Audit division testing | `AUD-HEAD` | `AUDIT_HEAD` | `Password123!` |
| Compliance division testing | `COM-HEAD` | `COMPLIANCE_HEAD` | `Password123!` |
| Monitoring division testing | `MON-HEAD` | `MONITORING_HEAD` | `Password123!` |

Change these passwords before any real deployment.

## 6. Optional Demo Data

Use this only when you want sample tasks, KPI snapshots, notifications, and dashboard data for UI review.

macOS Terminal:

```bash
cd backend
./venv_312/bin/python app/scripts/seed_demo_tasks.py
```

Windows PowerShell:

```powershell
cd backend
.\venv_312\Scripts\python.exe app\scripts\seed_demo_tasks.py
```

To remove the temporary demo data:

macOS Terminal:

```bash
cd backend
./venv_312/bin/python app/scripts/seed_demo_tasks.py --delete
```

Windows PowerShell:

```powershell
cd backend
.\venv_312\Scripts\python.exe app\scripts\seed_demo_tasks.py --delete
```

## 7. Verify Everything

Backend checks:

macOS Terminal:

```bash
cd backend
./venv_312/bin/python -m compileall app tests
./venv_312/bin/python -m unittest discover -s tests
```

Windows PowerShell:

```powershell
cd backend
.\venv_312\Scripts\python.exe -m compileall app tests
.\venv_312\Scripts\python.exe -m unittest discover -s tests
```

Frontend production build:

```bash
cd frontend
npm run build
```

Manual smoke test:

1. Log in as `ADMIN-001`.
2. Open Dashboard.
3. Open Employee Overview.
4. Create a task.
5. Create a multi-employee task with a team leader and members.
6. Open the task detail page.
7. Edit the task.
8. Add a progress update.
9. Check Activity Log.
10. Check Reports, Notifications, Recycle Bin, and Storage & Backup.

## 8. Daily Development Commands

Start backend:

macOS:

```bash
cd backend
./venv_312/bin/uvicorn app.main:app --reload
```

Windows:

```powershell
cd backend
.\venv_312\Scripts\uvicorn.exe app.main:app --reload
```

Start frontend:

```bash
cd frontend
npm run dev
```

Pull latest changes:

```bash
git pull origin main
```

Apply new database migrations after pulling:

macOS:

```bash
cd backend
./venv_312/bin/alembic upgrade head
```

Windows:

```powershell
cd backend
.\venv_312\Scripts\alembic.exe upgrade head
```

## 9. Important Files And Folders

- `backend/.env`: local backend environment settings. Do not commit this file.
- `backend/alembic`: database migrations.
- `backend/app/scripts/seed.py`: dummy employee seed.
- `backend/app/scripts/seed_demo_tasks.py`: temporary demo task seed.
- `frontend/src`: React frontend source.
- `docs/prd/master_prd.md`: main PRD reference.
- `docs/smoke-checklist.md`: manual smoke checklist.
- `docs/deployment.md`: offline deployment notes.

Do not commit:

- `.env`
- virtual environments
- `node_modules`
- PostgreSQL dumps
- uploaded files
- generated reports
- backup folders

## 10. Troubleshooting

### Backend cannot connect to database

Check `backend/.env`:

```text
DATABASE_URL=postgresql+asyncpg://iccd_user:iccd_password@localhost:5432/iccd_workdesk
```

Then confirm PostgreSQL is running and the database/user exist.

### `python3.12` is not found on macOS

Install Python 3.12, then check:

```bash
python3.12 --version
```

### `py -3.12` is not found on Windows

Install Python 3.12 from python.org and enable "Add python.exe to PATH" during installation. Then reopen PowerShell.

### Frontend cannot reach backend

Make sure the backend is running at:

```text
http://localhost:8000
```

Make sure `backend/.env` includes:

```text
ALLOWED_ORIGINS=http://localhost:5173
```

### Port already in use

Backend default port is `8000`; frontend default port is `5173`.

Stop the old process or run on a different port. For example:

```bash
cd backend
./venv_312/bin/uvicorn app.main:app --reload --port 8001
```

If you change the backend port, also update the frontend API configuration if needed.

### Database is messy and you want a clean local reset

Only do this for local development when you do not need the existing local data.

```sql
DROP DATABASE iccd_workdesk;
CREATE DATABASE iccd_workdesk OWNER iccd_user;
```

Then rerun migrations and seed:

macOS:

```bash
cd backend
./venv_312/bin/alembic upgrade head
./venv_312/bin/python app/scripts/seed.py
```

Windows:

```powershell
cd backend
.\venv_312\Scripts\alembic.exe upgrade head
.\venv_312\Scripts\python.exe app\scripts\seed.py
```
