from functools import lru_cache
from typing import List
from urllib.parse import quote_plus

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    db_host: str = Field(..., validation_alias="DB_HOST")
    db_port: int = Field(5432, validation_alias="DB_PORT")
    db_name: str = Field(..., validation_alias="DB_NAME")
    db_user: str = Field(..., validation_alias="DB_USER")
    db_password: str = Field(..., validation_alias="DB_PASSWORD")
    db_sslmode: str = Field("require", validation_alias="DB_SSLMODE")
    cors_origins: List[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"],
        validation_alias="CORS_ORIGINS",
    )
    log_level: str = Field("INFO", validation_alias="LOG_LEVEL")
    compliance_verifier_url: str = Field(
        "http://localhost:8080/api/jwt/compliance-verification",
        validation_alias="COMPLIANCE_VERIFIER_URL",
    )
    auth_session_secret: str = Field("change-me-in-production", validation_alias="AUTH_SESSION_SECRET")
    auth_session_ttl_minutes: int = Field(120, validation_alias="AUTH_SESSION_TTL_MINUTES")
    auth_cookie_secure: bool = Field(False, validation_alias="AUTH_COOKIE_SECURE")
    auth_cookie_samesite: str = Field("lax", validation_alias="AUTH_COOKIE_SAMESITE")
    vc_required_credential_type: str | None = Field(None, validation_alias="VC_REQUIRED_CREDENTIAL_TYPE")
    vc_expected_issuer: str | None = Field(None, validation_alias="VC_EXPECTED_ISSUER")
    vc_expected_audience: str | None = Field(None, validation_alias="VC_EXPECTED_AUDIENCE")

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_cors_origins(cls, value: str | List[str]) -> List[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator(
        "vc_required_credential_type",
        "vc_expected_issuer",
        "vc_expected_audience",
        mode="before",
    )
    @classmethod
    def empty_string_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

    @property
    def database_url(self) -> str:
        user = quote_plus(self.db_user)
        password = quote_plus(self.db_password)
        host = self.db_host
        return f"postgresql+asyncpg://{user}:{password}@{host}:{self.db_port}/{self.db_name}"

    @property
    def asyncpg_connect_args(self) -> dict:
        sslmode = self.db_sslmode.lower().strip()
        if sslmode in {"require", "verify-ca", "verify-full"}:
            return {"ssl": True}
        return {}


@lru_cache
def get_settings() -> Settings:
    return Settings()
