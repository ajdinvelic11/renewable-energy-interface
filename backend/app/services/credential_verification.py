import base64
import hashlib
import json
import logging
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.schemas import CredentialSummary


logger = logging.getLogger(__name__)
JWT_RE = re.compile(r"^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$")
VERIFIER_TIMEOUT_SECONDS = 15.0


@dataclass
class CredentialPayloadInfo:
    issuer: str
    subject: str
    credential_type: str
    credential_types: list[str]
    credential_subject_id: str
    audience: list[str]
    exp: int | None
    nbf: int | None
    iat: int | None


@dataclass
class VerifierOutcome:
    valid: bool
    http_status: int | None
    error_message: str | None = None


def credential_hash(vc_jwt: str) -> str:
    return hashlib.sha256(vc_jwt.encode("utf-8")).hexdigest()


def looks_like_jwt(vc_jwt: str) -> bool:
    return bool(JWT_RE.fullmatch(vc_jwt.strip()))


def _base64url_decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(f"{value}{padding}".encode("utf-8"))


def _as_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, list):
        return [str(item) for item in value if item is not None]
    return [str(value)]


def decode_unverified_payload(vc_jwt: str) -> CredentialPayloadInfo:
    try:
        payload_segment = vc_jwt.split(".")[1]
        payload = json.loads(_base64url_decode(payload_segment))
    except (IndexError, json.JSONDecodeError, ValueError):
        payload = {}

    vc = payload.get("vc") if isinstance(payload.get("vc"), dict) else {}
    credential_subject = vc.get("credentialSubject") if isinstance(vc.get("credentialSubject"), dict) else {}
    credential_types = _as_list(vc.get("type"))
    audience = _as_list(payload.get("aud"))
    credential_subject_id = str(credential_subject.get("id") or "unknown")
    subject = str(payload.get("sub") or credential_subject_id or "unknown")

    return CredentialPayloadInfo(
        issuer=str(payload.get("iss") or "unknown"),
        subject=subject,
        credential_type=", ".join(credential_types) if credential_types else "unknown",
        credential_types=credential_types,
        credential_subject_id=credential_subject_id,
        audience=audience,
        exp=payload.get("exp") if isinstance(payload.get("exp"), int) else None,
        nbf=payload.get("nbf") if isinstance(payload.get("nbf"), int) else None,
        iat=payload.get("iat") if isinstance(payload.get("iat"), int) else None,
    )


def _interpret_verifier_response(response: httpx.Response) -> VerifierOutcome:
    http_status = response.status_code
    if http_status >= 500:
        return VerifierOutcome(False, http_status, "Compliance verifier is currently not reachable.")
    if http_status in {400, 401, 403}:
        return VerifierOutcome(False, http_status, "Credential verification failed.")
    if http_status < 200 or http_status >= 300:
        return VerifierOutcome(False, http_status, "Credential verification failed.")

    body = response.text.strip()
    if not body:
        return VerifierOutcome(True, http_status)

    try:
        data = response.json()
    except ValueError:
        normalized = body.lower()
        if normalized in {"true", "valid", "verified", "success", "ok"}:
            return VerifierOutcome(True, http_status)
        return VerifierOutcome(False, http_status, "Invalid response from compliance verifier.")

    if isinstance(data, bool):
        return VerifierOutcome(data, http_status, None if data else "Credential verification failed.")

    if isinstance(data, dict):
        for key in ("valid", "verified", "isValid", "success", "compliant"):
            if key in data:
                is_valid = bool(data[key])
                return VerifierOutcome(is_valid, http_status, None if is_valid else "Credential verification failed.")

        status_value = str(data.get("status") or data.get("verification_status") or data.get("result") or "").lower()
        if status_value in {"valid", "verified", "success", "ok", "compliant", "passed"}:
            return VerifierOutcome(True, http_status)
        if status_value in {"invalid", "failed", "failure", "error", "rejected"} or data.get("error") or data.get("errors"):
            return VerifierOutcome(False, http_status, "Credential verification failed.")

        return VerifierOutcome(True, http_status)

    return VerifierOutcome(False, http_status, "Invalid response from compliance verifier.")


async def _call_compliance_verifier(vc_jwt: str) -> VerifierOutcome:
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=VERIFIER_TIMEOUT_SECONDS) as client:
            response = await client.post(
                settings.compliance_verifier_url,
                content=vc_jwt,
                headers={"Content-Type": "application/vc+jwt", "Accept": "application/json"},
            )
    except (httpx.ConnectError, httpx.NetworkError, httpx.TimeoutException):
        return VerifierOutcome(False, None, "Compliance verifier is currently not reachable.")
    except httpx.HTTPError:
        return VerifierOutcome(False, None, "Compliance verifier is currently not reachable.")

    return _interpret_verifier_response(response)


def _validate_local_policy(payload_info: CredentialPayloadInfo) -> str | None:
    settings = get_settings()
    if settings.vc_required_credential_type and settings.vc_required_credential_type not in payload_info.credential_types:
        return "Credential is valid, but required credential type is missing."
    if settings.vc_expected_issuer and settings.vc_expected_issuer != payload_info.issuer:
        return "Credential verification failed."
    if settings.vc_expected_audience and settings.vc_expected_audience not in payload_info.audience:
        return "Credential verification failed."
    return None


async def _write_audit_log(
    session: AsyncSession,
    *,
    vc_jwt: str,
    payload_info: CredentialPayloadInfo | None,
    verification_status: str,
    verifier_http_status: int | None,
    error_message: str | None,
) -> None:
    await session.execute(
        text(
            """
            INSERT INTO customer_assets.credential_login_audit (
                credential_hash,
                issuer,
                subject,
                credential_type,
                verification_status,
                verifier_http_status,
                error_message
            )
            VALUES (
                :credential_hash,
                :issuer,
                :subject,
                :credential_type,
                :verification_status,
                :verifier_http_status,
                :error_message
            )
            """
        ),
        {
            "credential_hash": credential_hash(vc_jwt),
            "issuer": payload_info.issuer if payload_info else None,
            "subject": payload_info.subject if payload_info else None,
            "credential_type": payload_info.credential_type if payload_info else None,
            "verification_status": verification_status,
            "verifier_http_status": verifier_http_status,
            "error_message": error_message[:500] if error_message else None,
        },
    )


async def verify_credential_with_compliance(session: AsyncSession, vc_jwt: str) -> CredentialSummary:
    raw_jwt = vc_jwt.strip()
    raw_hash = credential_hash(raw_jwt)
    payload_info = decode_unverified_payload(raw_jwt) if raw_jwt.count(".") >= 2 else None

    if not raw_jwt or not looks_like_jwt(raw_jwt):
        await _write_audit_log(
            session,
            vc_jwt=raw_jwt,
            payload_info=payload_info,
            verification_status="failed",
            verifier_http_status=None,
            error_message="Invalid VC-JWT format.",
        )
        await session.commit()
        logger.info("Rejected credential with invalid JWT format hash_prefix=%s", raw_hash[:12])
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid VC-JWT format.")

    if payload_info is None:
        payload_info = decode_unverified_payload(raw_jwt)

    outcome = await _call_compliance_verifier(raw_jwt)
    if not outcome.valid:
        await _write_audit_log(
            session,
            vc_jwt=raw_jwt,
            payload_info=payload_info,
            verification_status="failed",
            verifier_http_status=outcome.http_status,
            error_message=outcome.error_message or "Credential verification failed.",
        )
        await session.commit()
        logger.info(
            "Credential verification failed hash_prefix=%s verifier_status=%s",
            raw_hash[:12],
            outcome.http_status,
        )
        status_code = status.HTTP_503_SERVICE_UNAVAILABLE if outcome.http_status is None or outcome.http_status >= 500 else status.HTTP_401_UNAUTHORIZED
        raise HTTPException(status_code=status_code, detail=outcome.error_message or "Credential verification failed.")

    policy_error = _validate_local_policy(payload_info)
    if policy_error:
        await _write_audit_log(
            session,
            vc_jwt=raw_jwt,
            payload_info=payload_info,
            verification_status="failed",
            verifier_http_status=outcome.http_status,
            error_message=policy_error,
        )
        await session.commit()
        logger.info("Credential failed local policy hash_prefix=%s", raw_hash[:12])
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=policy_error)

    verified_at = datetime.now(timezone.utc)
    await _write_audit_log(
        session,
        vc_jwt=raw_jwt,
        payload_info=payload_info,
        verification_status="success",
        verifier_http_status=outcome.http_status,
        error_message=None,
    )
    await session.commit()
    logger.info("Credential verified successfully hash_prefix=%s issuer=%s", raw_hash[:12], payload_info.issuer)

    return CredentialSummary(
        issuer=payload_info.issuer,
        subject=payload_info.subject,
        credential_type=payload_info.credential_type,
        verified_at=verified_at,
    )
