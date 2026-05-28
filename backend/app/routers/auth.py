from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import AuthStatusResponse, CredentialVerifyRequest, LogoutResponse
from app.security import clear_session_cookie, get_session_summary, set_session_cookie, create_session_token
from app.services.credential_verification import verify_credential_with_compliance


router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/status", response_model=AuthStatusResponse, response_model_exclude_none=True)
async def auth_status(request: Request, response: Response) -> AuthStatusResponse:
    summary = get_session_summary(request)
    if not summary:
        clear_session_cookie(response)
        return AuthStatusResponse(authenticated=False)
    return AuthStatusResponse(authenticated=True, credential_summary=summary)


@router.post("/verify-credential", response_model=AuthStatusResponse)
async def verify_credential(
    payload: CredentialVerifyRequest,
    response: Response,
    session: AsyncSession = Depends(get_session),
) -> AuthStatusResponse:
    summary = await verify_credential_with_compliance(session, payload.vc_jwt)
    token = create_session_token(summary)
    set_session_cookie(response, token)
    return AuthStatusResponse(authenticated=True, credential_summary=summary)


@router.post("/logout", response_model=LogoutResponse)
async def logout(response: Response) -> LogoutResponse:
    clear_session_cookie(response)
    return LogoutResponse()
