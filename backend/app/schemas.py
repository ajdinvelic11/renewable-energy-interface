from decimal import Decimal
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    database: Literal["connected", "unavailable"]


class ManufacturerListResponse(BaseModel):
    manufacturers: list[str]


class SolarModule(BaseModel):
    solar_module_id: int
    manufacturer: str
    model_number: str | None = None
    description: str | None = None
    safety_certification: str | None = None
    nameplate_pmax_w: Decimal | None = None
    ptc_w: Decimal | None = None

    model_config = ConfigDict(from_attributes=True)


class SolarModuleListResponse(BaseModel):
    modules: list[SolarModule]


class WindTurbine(BaseModel):
    wind_turbine_id: int
    manufacturer: str
    name: str | None = None
    turbine_type: str | None = None
    nominal_power_kw: Decimal | None = None
    rotor_diameter_m: Decimal | None = None
    hub_height_m: str | None = None
    has_power_curve: bool | None = None

    model_config = ConfigDict(from_attributes=True)


class WindTurbineListResponse(BaseModel):
    turbines: list[WindTurbine]


class SaveAssetRequest(BaseModel):
    customer_name: str = Field(..., min_length=1, max_length=240)
    contact_email: EmailStr | None = None
    company_name: str | None = Field(default=None, max_length=240)
    project_name: str = Field(..., min_length=1, max_length=240)

    asset_name: str | None = Field(default=None, max_length=240)
    technology_type: Literal["solar", "wind"]
    site_name: str = Field(..., min_length=1, max_length=240)
    country: str | None = Field(default=None, max_length=120)
    city: str | None = Field(default=None, max_length=120)
    latitude: Decimal | None = Field(default=None, ge=Decimal("-90"), le=Decimal("90"))
    longitude: Decimal | None = Field(default=None, ge=Decimal("-180"), le=Decimal("180"))

    solar_manufacturer: str | None = Field(default=None, max_length=240)
    solar_module_id: int | None = None
    solar_quantity: int | None = Field(default=None, gt=0)
    solar_tilt_degree: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("90"))
    solar_azimuth_degree: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("360"))
    solar_system_loss_percent: Decimal | None = Field(default=None, ge=Decimal("0"), le=Decimal("100"))

    wind_manufacturer: str | None = Field(default=None, max_length=240)
    wind_turbine_id: int | None = None
    wind_quantity: int | None = Field(default=None, gt=0)

    expected_usage: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator(
        "customer_name",
        "company_name",
        "project_name",
        "asset_name",
        "site_name",
        "country",
        "city",
        "solar_manufacturer",
        "wind_manufacturer",
        "expected_usage",
        "notes",
        mode="before",
    )
    @classmethod
    def normalize_text(cls, value: Any) -> Any:
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

    @field_validator("contact_email", mode="before")
    @classmethod
    def normalize_email(cls, value: Any) -> Any:
        if isinstance(value, str):
            value = value.strip()
            return value.lower() or None
        return value

    @model_validator(mode="after")
    def validate_asset_selection(self) -> "SaveAssetRequest":
        if self.technology_type == "solar":
            missing = []
            if not self.solar_manufacturer:
                missing.append("solar_manufacturer")
            if self.solar_module_id is None:
                missing.append("solar_module_id")
            if self.solar_quantity is None:
                missing.append("solar_quantity")
            if self.solar_tilt_degree is None:
                missing.append("solar_tilt_degree")
            if self.solar_azimuth_degree is None:
                missing.append("solar_azimuth_degree")
            if self.solar_system_loss_percent is None:
                missing.append("solar_system_loss_percent")
            if missing:
                raise ValueError(f"Missing required solar fields: {', '.join(missing)}")
        if self.technology_type == "wind":
            missing = []
            if not self.wind_manufacturer:
                missing.append("wind_manufacturer")
            if self.wind_turbine_id is None:
                missing.append("wind_turbine_id")
            if self.wind_quantity is None:
                missing.append("wind_quantity")
            if missing:
                raise ValueError(f"Missing required wind fields: {', '.join(missing)}")
        return self


class AssetSummary(BaseModel):
    technology_type: Literal["solar", "wind"]
    customer_name: str
    project_name: str
    site_name: str
    asset_name: str | None = None
    manufacturer: str | None = None
    model: str | None = None
    quantity: int | None = None
    installed_capacity_kwp: Decimal | None = None
    practical_capacity_kw: Decimal | None = None
    total_nominal_power_kw: Decimal | None = None
    has_power_curve: bool | None = None


class SaveAssetResponse(BaseModel):
    customer_id: UUID
    asset_id: int
    asset_table_name: str
    summary: AssetSummary


class CredentialVerifyRequest(BaseModel):
    vc_jwt: str = Field(..., min_length=1, max_length=1_000_000)

    @field_validator("vc_jwt", mode="before")
    @classmethod
    def normalize_jwt(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip()
        return value


class CredentialSummary(BaseModel):
    issuer: str
    subject: str
    credential_type: str
    verified_at: datetime


class AuthStatusResponse(BaseModel):
    authenticated: bool
    credential_summary: CredentialSummary | None = None


class LogoutResponse(BaseModel):
    authenticated: Literal[False] = False
