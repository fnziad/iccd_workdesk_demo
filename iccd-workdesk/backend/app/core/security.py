from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import JWTError, jwt
import bcrypt
from fastapi import Depends, HTTPException, status, Request, Response
from fastapi.security import HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.config import settings
from app.core.database import get_db

security = HTTPBearer(auto_error=False)

def hash_password(password: str) -> str:
    # Hash a password for the first time
    # (Using bcrypt, the salt is saved into the hash itself)
    pwd_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed_password = bcrypt.hashpw(password=pwd_bytes, salt=salt)
    return hashed_password.decode('utf-8')

def verify_password(plain: str, hashed: str) -> bool:
    # Check hashed password. Using bcrypt, the salt is saved into the hash itself
    password_byte_enc = plain.encode('utf-8')
    hashed_password_byte_enc = hashed.encode('utf-8')
    return bcrypt.checkpw(password=password_byte_enc, hashed_password=hashed_password_byte_enc)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"iat": now, "exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED", "message": "Invalid or expired token"},
        )


def get_token_from_request(request: Request) -> Optional[str]:
    # Try cookie first (primary method per PRD)
    token = request.cookies.get("iccd_token")
    if token:
        return token
    # Fallback to Authorization header
    auth = request.headers.get("Authorization")
    if auth and auth.startswith("Bearer "):
        return auth[7:]
    return None


async def get_current_user(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    from app.repositories.user_repo import UserRepository
    token = get_token_from_request(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED", "message": "Authentication required"},
        )
    payload = decode_token(token)
    user_id: int = payload.get("sub")
    session_id: Optional[str] = payload.get("sid")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED", "message": "Invalid token payload"},
        )
    repo = UserRepository(db)
    if not session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED", "message": "Session token missing"},
        )
    session = await repo.get_active_session(session_id)
    if not session or session.user_id != int(user_id):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED", "message": "Session expired or invalidated"},
        )
    now = datetime.now(timezone.utc)
    idle_cutoff = now - timedelta(minutes=settings.IDLE_TIMEOUT_MINUTES)
    if session.last_active_at < idle_cutoff:
        await repo.invalidate_session(session_id)
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "SESSION_IDLE_TIMEOUT", "message": "Session expired due to inactivity"},
        )
    user = await repo.get_by_id(int(user_id))
    if not user or user.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED", "message": "Account not active"},
        )
    await repo.touch_session(session)
    if session.expires_at - now <= timedelta(minutes=30):
        session.expires_at = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        token = create_access_token(data={
            "sub": str(user.id),
            "user_id": user.id,
            "role": user.role,
            "division": user.division,
            "wing": user.wing,
            "sid": session.id,
            "session_id": session.id,
        })
        response.set_cookie(
            key="iccd_token",
            value=token,
            httponly=True,
            samesite="lax",
            secure=not settings.DEBUG,
            max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        )
    await db.commit()
    allowed_force_change_paths = {
        "/api/v1/users/me",
        "/api/v1/users/change-password",
        "/api/v1/users/logout",
    }
    if user.force_password_change and request.url.path not in allowed_force_change_paths:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORCE_PASSWORD_CHANGE", "message": "Password change required"},
        )
    return user


def require_roles(*roles: str):
    async def _checker(current_user=Depends(get_current_user)):
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"code": "FORBIDDEN", "message": "Insufficient permissions"},
            )
        return current_user
    return _checker


# Convenience role guards
def get_admin_user():
    return require_roles("SUPER_ADMIN")

def get_iccd_head_user():
    return require_roles("SUPER_ADMIN", "ICCD_HEAD")

def get_division_head_user():
    return require_roles("SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD")

def get_wing_head_user():
    return require_roles("SUPER_ADMIN", "ICCD_HEAD", "AUDIT_HEAD", "COMPLIANCE_HEAD", "MONITORING_HEAD", "WING_HEAD")
