import asyncio
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(__file__))))

from sqlalchemy import text

from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.models.models import Division, User, Wing


DIVISIONS = [
    {"name": "Audit Division", "code": "AUDIT"},
    {"name": "Compliance Unit", "code": "COMPLIANCE"},
    {"name": "Monitoring Unit", "code": "MONITORING"},
    {"name": "ICCD Head Office", "code": "ICCD"},
]

WINGS = [
    {"name": "Risk-Based Internal Audit Wing", "division_code": "AUDIT"},
    {"name": "Digital Audit Wing", "division_code": "AUDIT"},
    {"name": "Special Review Wing", "division_code": "AUDIT"},
    {"name": "IT Audit Wing", "division_code": "AUDIT"},
    {"name": "Risk Monitoring Wing", "division_code": "AUDIT"},
    {"name": "Policy Compliance", "division_code": "COMPLIANCE"},
    {"name": "Regulatory Response", "division_code": "COMPLIANCE"},
    {"name": "Technology Compliance", "division_code": "COMPLIANCE"},
    {"name": "Monitoring Desk", "division_code": "MONITORING"},
]

SUPER_ADMIN_USER = {
    "employee_id": "ADMIN-001",
    "name": "Demo Super Admin",
    "designation": "System Administrator",
    "ext_no": None,
    "phone": None,
    "division": "ICCD",
    "wing": None,
    "role": "SUPER_ADMIN",
    "email": "admin@example.local",
}

DEMO_USERS = [
    {
        "employee_id": "ICCD-001",
        "name": "Demo ICCD Head",
        "designation": "Head of ICCD",
        "division": "ICCD",
        "wing": None,
        "role": "ICCD_HEAD",
    },
    {
        "employee_id": "AUD-HEAD",
        "name": "Demo Audit Head",
        "designation": "Head of Audit",
        "division": "AUDIT",
        "wing": None,
        "role": "AUDIT_HEAD",
    },
    {
        "employee_id": "COM-HEAD",
        "name": "Demo Compliance Head",
        "designation": "Head of Compliance",
        "division": "COMPLIANCE",
        "wing": None,
        "role": "COMPLIANCE_HEAD",
    },
    {
        "employee_id": "MON-HEAD",
        "name": "Demo Monitoring Head",
        "designation": "Head of Monitoring",
        "division": "MONITORING",
        "wing": None,
        "role": "MONITORING_HEAD",
    },
]

DEMO_NAMES = [
    "Alex Morgan",
    "Jamie Carter",
    "Taylor Brooks",
    "Jordan Lee",
    "Casey Rivera",
    "Riley Chen",
    "Morgan Ellis",
    "Avery Quinn",
    "Sam Parker",
    "Drew Wallace",
    "Reese Bennett",
    "Cameron Hayes",
    "Skyler Reed",
    "Finley Ross",
    "Harper Blake",
    "Rowan Gray",
    "Emerson Lane",
    "Kendall West",
    "Payton Shaw",
    "Quinn Harper",
    "Dakota Wells",
    "Robin Grant",
    "Devon Pierce",
    "Sage Miller",
]


def build_demo_employees() -> list[dict]:
    employees: list[dict] = list(DEMO_USERS)
    scoped_wings = [wing for wing in WINGS if wing["division_code"] != "ICCD"]

    for index, name in enumerate(DEMO_NAMES, start=1):
        wing = scoped_wings[(index - 1) % len(scoped_wings)]
        division = wing["division_code"]
        role = "WING_HEAD" if index <= len(scoped_wings) else "EMPLOYEE"
        employees.append({
            "employee_id": f"DEMO-{index:04d}",
            "name": name,
            "designation": "Wing Lead" if role == "WING_HEAD" else "Officer",
            "ext_no": f"7{index:03d}",
            "phone": f"+1000000{index:04d}",
            "division": division,
            "wing": wing["name"],
            "role": role,
        })

    return employees


async def seed_db():
    print("Seeding ICCD WorkDesk database with dummy personal-project data...")
    employees = build_demo_employees()
    async with AsyncSessionLocal() as session:
        try:
            await session.execute(text("TRUNCATE TABLE users, wings, divisions CASCADE"))

            for division in DIVISIONS:
                session.add(Division(**division))
            for wing in WINGS:
                session.add(Wing(**wing))

            default_password_hash = hash_password("Password123!")
            session.add(User(
                **SUPER_ADMIN_USER,
                status="ACTIVE",
                password_hash=default_password_hash,
                force_password_change=False,
                joining_date=datetime.now(timezone.utc),
            ))

            for employee in employees:
                employee.setdefault("ext_no", None)
                employee.setdefault("phone", None)
                session.add(User(
                    **employee,
                    email=f"{employee['employee_id'].lower()}@example.local",
                    status="ACTIVE",
                    password_hash=default_password_hash,
                    force_password_change=True,
                    joining_date=datetime.now(timezone.utc),
                ))

            await session.commit()
            print(f"Seeded {len(DIVISIONS)} divisions, {len(WINGS)} wings, {len(employees)} dummy users, and 1 Super Admin.")
        except Exception as exc:
            await session.rollback()
            print(f"Error seeding database: {exc}")
            raise


if __name__ == "__main__":
    asyncio.run(seed_db())
