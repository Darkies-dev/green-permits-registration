from __future__ import annotations

import hmac
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Annotated, Any

import jwt
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.registration import RevokedEmployeeToken

JWT_ALGORITHM = "HS256"
JWT_ISSUER = "green-permits-api"


@dataclass(frozen=True)
class EmployeeIdentity:
    """Verified employee identity extracted from a valid JWT."""

    username: str
    role: str
    jti: str
    expires_at: datetime


def authenticate_employee_credentials(username: str, password: str) -> str | None:
    """Verify configured employee credentials in constant time."""
    if not settings.employee_auth_configured:
        return None

    expected_user = settings.employee_username.strip()
    expected_pass = settings.employee_password

    user_ok = hmac.compare_digest(
        username.strip().encode("utf-8"),
        expected_user.encode("utf-8"),
    )
    pass_ok = hmac.compare_digest(
        password.encode("utf-8"),
        expected_pass.encode("utf-8"),
    )

    if user_ok and pass_ok:
        return expected_user
    return None


def create_employee_jwt(username: str) -> tuple[str, datetime]:
    """Create a signed HS256 JWT with expiry and unique jti."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.jwt_expiry_minutes)
    payload: dict[str, Any] = {
        "sub": username,
        "jti": uuid.uuid4().hex,
        "iss": JWT_ISSUER,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    token = jwt.encode(
        payload,
        settings.jwt_secret_key,
        algorithm=JWT_ALGORITHM,
    )
    return token, expires_at


def extract_token_from_request(request: Request) -> str | None:
    """Read the employee JWT from the HttpOnly session cookie or Bearer header."""
    cookie_token = request.cookies.get(settings.employee_cookie_name)
    if cookie_token and cookie_token.strip():
        return cookie_token.strip()

    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        bearer_token = auth_header[7:].strip()
        if bearer_token:
            return bearer_token

    return None


def _decode_jwt(token: str) -> dict[str, Any]:
    return jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[JWT_ALGORITHM],
        issuer=JWT_ISSUER,
        options={"require": ["sub", "jti", "exp", "iat", "iss"]},
    )


def revoke_token_if_valid(token: str | None, db: Session) -> None:
    """Persist the token jti in SQLite so logged-out JWTs cannot be replayed."""
    if not token or not settings.jwt_secret_key.strip():
        return

    try:
        payload = _decode_jwt(token)
    except jwt.InvalidTokenError:
        return

    jti = str(payload["jti"])
    exp_ts = int(payload["exp"])
    expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc)

    try:
        now = datetime.now(timezone.utc)
        db.query(RevokedEmployeeToken).filter(
            RevokedEmployeeToken.expires_at < now
        ).delete(synchronize_session=False)

        existing = (
            db.query(RevokedEmployeeToken)
            .filter(RevokedEmployeeToken.jti == jti)
            .first()
        )
        if existing is None:
            db.add(RevokedEmployeeToken(jti=jti, expires_at=expires_at))
        db.commit()
    except SQLAlchemyError:
        db.rollback()


def verify_csrf_origin(request: Request) -> None:
    """Reject cross-origin cookie-authenticated state-changing requests."""
    origin = request.headers.get("Origin")
    if origin and origin.rstrip("/") not in settings.cors_origins:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Origin not permitted.",
        )


def get_current_employee(
    request: Request,
    db: Session = Depends(get_db),
) -> EmployeeIdentity:
    """Validate the incoming employee session and raise HTTP 401 on any failure."""
    if not settings.employee_auth_configured:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Employee authentication is not configured.",
        )

    token = extract_token_from_request(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
        )

    try:
        payload = _decode_jwt(token)
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session has expired. Please log in again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication session. Please log in again.",
        ) from exc

    subject = str(payload.get("sub", ""))
    jti = str(payload.get("jti", ""))
    exp_ts = int(payload.get("exp", 0))
    expected_user = settings.employee_username.strip()

    if not hmac.compare_digest(subject.encode("utf-8"), expected_user.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication session. Please log in again.",
        )

    revoked = (
        db.query(RevokedEmployeeToken)
        .filter(RevokedEmployeeToken.jti == jti)
        .first()
    )
    if revoked is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session has ended. Please log in again.",
        )

    # Role is always derived server-side from configuration, never from client input.
    return EmployeeIdentity(
        username=subject,
        role=settings.resolved_employee_role,
        jti=jti,
        expires_at=datetime.fromtimestamp(exp_ts, tz=timezone.utc),
    )


def require_admin(
    employee: Annotated[EmployeeIdentity, Depends(get_current_employee)],
) -> EmployeeIdentity:
    """Enforce server-side administrator authorization on management endpoints."""
    if employee.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access is required for this operation.",
        )
    return employee
