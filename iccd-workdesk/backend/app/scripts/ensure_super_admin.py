import asyncio
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(__file__))))

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.security import hash_password
from app.models.models import User
from app.scripts.seed import SUPER_ADMIN_USER


async def ensure_super_admin():
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(User).where(User.employee_id == SUPER_ADMIN_USER["employee_id"]))
        user = result.scalar_one_or_none()
        password_hash = hash_password("Password123!")

        if user:
            for key, value in SUPER_ADMIN_USER.items():
                setattr(user, key, value)
            user.status = "ACTIVE"
            user.password_hash = password_hash
            user.force_password_change = False
            user.failed_login_attempts = 0
            user.locked_until = None
            action = "Updated"
        else:
            session.add(User(
                **SUPER_ADMIN_USER,
                status="ACTIVE",
                password_hash=password_hash,
                force_password_change=False,
                joining_date=datetime.now(timezone.utc),
            ))
            action = "Created"

        await session.commit()
        print(f"{action} Super Admin account: {SUPER_ADMIN_USER['employee_id']}")


if __name__ == "__main__":
    asyncio.run(ensure_super_admin())
