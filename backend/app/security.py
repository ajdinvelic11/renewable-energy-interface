from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Request, Response
from jwt import InvalidTokenError

from app.config import get_settings
from app.schemas import CredentialSummary


AUTH_COOKIE_NAME = "renewable_ai_session"
SESSION_ALGORITHM = "HS256"


def _settings():
    return get_settings()


def _cookie_samesite() -> str:
    value = _settings().auth_cookie_samesite.lower().strip()
    if value not in {"lax", "strict", "none"}:
        return "lax"
    return value


def create_session_token(summary: CredentialSummary) -> str:
    settings = _settings()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.auth_session_ttl_minutes)
    payload: dict[str, Any] = {
        "sub": summary.subject,
        "issuer": summary.issuer,
        "credential_type": summary.credential_type,
        "verified_at": summary.verified_at.isoformat(),
        "exp": expires_at,
    }
    return jwt.encode(payload, settings.auth_session_secret, algorithm=SESSION_ALGORITHM)


def decode_session_token(token: str) -> CredentialSummary | None:
    try:
        payload = jwt.decode(token, _settings().auth_session_secret, algorithms=[SESSION_ALGORITHM])
    except InvalidTokenError:
        return None

    verified_at_raw = payload.get("verified_at")
    try:
        verified_at = datetime.fromisoformat(verified_at_raw) if isinstance(verified_at_raw, str) else datetime.now(timezone.utc)
    except ValueError:
        verified_at = datetime.now(timezone.utc)

    return CredentialSummary(
        issuer=str(payload.get("issuer") or "unknown"),
        subject=str(payload.get("sub") or "unknown"),
        credential_type=str(payload.get("credential_type") or "unknown"),
        verified_at=verified_at,
    )


def get_session_summary(request: Request) -> CredentialSummary | None:
    token = request.cookies.get(AUTH_COOKIE_NAME)
    if not token:
        return None
    return decode_session_token(token)


def set_session_cookie(response: Response, token: str) -> None:
    settings = _settings()
    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=token,
        max_age=settings.auth_session_ttl_minutes * 60,
        httponly=True,
        secure=settings.auth_cookie_secure,
        samesite=_cookie_samesite(),
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    settings = _settings()
    response.delete_cookie(
        key=AUTH_COOKIE_NAME,
        path="/",
        secure=settings.auth_cookie_secure,
        samesite=_cookie_samesite(),
    )
