import logging
from decimal import Decimal
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ASSET_TABLE_NAME_RE, CUSTOMER_SCHEMA, SQL_IDENTIFIER_RE
from app.schemas import AssetSummary, SaveAssetRequest, SaveAssetResponse


logger = logging.getLogger(__name__)


def _quote_identifier(identifier: str) -> str:
    if not SQL_IDENTIFIER_RE.fullmatch(identifier):
        raise ValueError(f"Unsafe SQL identifier: {identifier}")
    return f'"{identifier}"'


def _qualified_asset_table(asset_table_name: str) -> str:
    if not ASSET_TABLE_NAME_RE.fullmatch(asset_table_name):
        raise ValueError(f"Invalid generated asset table name: {asset_table_name}")
    return f'{_quote_identifier(CUSTOMER_SCHEMA)}.{_quote_identifier(asset_table_name)}'


def _asset_table_name_for(customer_id: UUID) -> str:
    table_name = f"customer_{customer_id.hex[:12]}_assets"
    if not ASSET_TABLE_NAME_RE.fullmatch(table_name):
        raise ValueError("Generated customer asset table name failed validation")
    return table_name


def _index_name(asset_table_name: str, suffix: str) -> str:
    name = f"{asset_table_name}_{suffix}"
    if not SQL_IDENTIFIER_RE.fullmatch(name):
        raise ValueError(f"Unsafe generated index name: {name}")
    return name


def _decimal_or_none(value: object) -> Decimal | None:
    if value is None:
        return None
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def _multiply_capacity(quantity: int | None, power: object, divisor: Decimal) -> Decimal | None:
    decimal_power = _decimal_or_none(power)
    if quantity is None or decimal_power is None:
        return None
    return (Decimal(quantity) * decimal_power / divisor).quantize(Decimal("0.01"))


async def _ensure_customer_asset_table(session: AsyncSession, asset_table_name: str) -> None:
    qualified_name = _qualified_asset_table(asset_table_name)
    customer_idx = _quote_identifier(_index_name(asset_table_name, "customer_id_idx"))
    site_idx = _quote_identifier(_index_name(asset_table_name, "site_name_idx"))
    technology_idx = _quote_identifier(_index_name(asset_table_name, "technology_type_idx"))

    await session.execute(
        text(
            f"""
            CREATE TABLE IF NOT EXISTS {qualified_name} (
                asset_id BIGSERIAL PRIMARY KEY,
                customer_id UUID NOT NULL REFERENCES customer_assets.customers(customer_id) ON DELETE CASCADE,
                asset_name TEXT,
                technology_type TEXT NOT NULL CHECK (technology_type IN ('solar', 'wind')),
                site_name TEXT NOT NULL,
                country TEXT,
                city TEXT,
                latitude NUMERIC(10,6),
                longitude NUMERIC(10,6),
                solar_module_id BIGINT NULL,
                solar_manufacturer TEXT,
                solar_model_number TEXT,
                solar_nameplate_pmax_w NUMERIC(12,2),
                solar_ptc_w NUMERIC(12,2),
                solar_quantity INTEGER,
                solar_tilt_degree NUMERIC(6,2),
                solar_azimuth_degree NUMERIC(6,2),
                solar_system_loss_percent NUMERIC(6,2),
                wind_turbine_id BIGINT NULL,
                wind_manufacturer TEXT,
                wind_name TEXT,
                wind_turbine_type TEXT,
                wind_nominal_power_kw NUMERIC(12,2),
                wind_rotor_diameter_m NUMERIC(12,2),
                wind_hub_height_m TEXT,
                wind_quantity INTEGER,
                wind_has_power_curve BOOLEAN,
                expected_usage TEXT,
                notes TEXT,
                active BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )
            """
        )
    )
    await session.execute(text(f"CREATE INDEX IF NOT EXISTS {customer_idx} ON {qualified_name} (customer_id)"))
    await session.execute(text(f"CREATE INDEX IF NOT EXISTS {site_idx} ON {qualified_name} (site_name)"))
    await session.execute(text(f"CREATE INDEX IF NOT EXISTS {technology_idx} ON {qualified_name} (technology_type)"))


async def _find_existing_customer(session: AsyncSession, payload: SaveAssetRequest):
    result = await session.execute(
        text(
            """
            SELECT customer_id, asset_table_name
            FROM customer_assets.customers
            WHERE project_name = :project_name
              AND contact_email IS NOT DISTINCT FROM :contact_email
            LIMIT 1
            """
        ),
        {"project_name": payload.project_name, "contact_email": str(payload.contact_email) if payload.contact_email else None},
    )
    return result.mappings().first()


async def _create_customer(session: AsyncSession, payload: SaveAssetRequest) -> tuple[UUID, str]:
    customer_id = uuid4()
    asset_table_name = _asset_table_name_for(customer_id)

    await session.execute(
        text(
            """
            INSERT INTO customer_assets.customers (
                customer_id,
                customer_name,
                contact_email,
                company_name,
                project_name,
                asset_table_name
            )
            VALUES (
                :customer_id,
                :customer_name,
                :contact_email,
                :company_name,
                :project_name,
                :asset_table_name
            )
            """
        ),
        {
            "customer_id": customer_id,
            "customer_name": payload.customer_name,
            "contact_email": str(payload.contact_email) if payload.contact_email else None,
            "company_name": payload.company_name,
            "project_name": payload.project_name,
            "asset_table_name": asset_table_name,
        },
    )
    await _ensure_customer_asset_table(session, asset_table_name)
    return customer_id, asset_table_name


async def _get_or_create_customer(session: AsyncSession, payload: SaveAssetRequest) -> tuple[UUID, str]:
    existing = await _find_existing_customer(session, payload)
    if existing:
        customer_id = existing["customer_id"]
        if isinstance(customer_id, str):
            customer_id = UUID(customer_id)
        asset_table_name = existing["asset_table_name"]
        await _ensure_customer_asset_table(session, asset_table_name)
        return customer_id, asset_table_name
    return await _create_customer(session, payload)


async def _load_solar_snapshot(session: AsyncSession, payload: SaveAssetRequest):
    result = await session.execute(
        text(
            """
            SELECT
                solar_module_id,
                manufacturer,
                model_number,
                nameplate_pmax_w,
                ptc_w
            FROM renewable_catalog.solar_module_catalog
            WHERE active = TRUE
              AND solar_module_id = :solar_module_id
            LIMIT 1
            """
        ),
        {"solar_module_id": payload.solar_module_id},
    )
    row = result.mappings().first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected solar module was not found or is inactive.")
    if payload.solar_manufacturer and row["manufacturer"] != payload.solar_manufacturer:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected solar module does not match the manufacturer.")
    return row


async def _load_wind_snapshot(session: AsyncSession, payload: SaveAssetRequest):
    result = await session.execute(
        text(
            """
            SELECT
                wind_turbine_id,
                manufacturer,
                name,
                turbine_type,
                nominal_power_kw,
                rotor_diameter_m,
                hub_height_m::text AS hub_height_m,
                has_power_curve
            FROM renewable_catalog.wind_turbine_catalog
            WHERE active = TRUE
              AND wind_turbine_id = :wind_turbine_id
            LIMIT 1
            """
        ),
        {"wind_turbine_id": payload.wind_turbine_id},
    )
    row = result.mappings().first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected wind turbine was not found or is inactive.")
    if payload.wind_manufacturer and row["manufacturer"] != payload.wind_manufacturer:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected wind turbine does not match the manufacturer.")
    return row


async def _insert_asset(
    session: AsyncSession,
    payload: SaveAssetRequest,
    customer_id: UUID,
    asset_table_name: str,
    solar_snapshot=None,
    wind_snapshot=None,
) -> int:
    qualified_name = _qualified_asset_table(asset_table_name)
    result = await session.execute(
        text(
            f"""
            INSERT INTO {qualified_name} (
                customer_id,
                asset_name,
                technology_type,
                site_name,
                country,
                city,
                latitude,
                longitude,
                solar_module_id,
                solar_manufacturer,
                solar_model_number,
                solar_nameplate_pmax_w,
                solar_ptc_w,
                solar_quantity,
                solar_tilt_degree,
                solar_azimuth_degree,
                solar_system_loss_percent,
                wind_turbine_id,
                wind_manufacturer,
                wind_name,
                wind_turbine_type,
                wind_nominal_power_kw,
                wind_rotor_diameter_m,
                wind_hub_height_m,
                wind_quantity,
                wind_has_power_curve,
                expected_usage,
                notes
            )
            VALUES (
                :customer_id,
                :asset_name,
                :technology_type,
                :site_name,
                :country,
                :city,
                :latitude,
                :longitude,
                :solar_module_id,
                :solar_manufacturer,
                :solar_model_number,
                :solar_nameplate_pmax_w,
                :solar_ptc_w,
                :solar_quantity,
                :solar_tilt_degree,
                :solar_azimuth_degree,
                :solar_system_loss_percent,
                :wind_turbine_id,
                :wind_manufacturer,
                :wind_name,
                :wind_turbine_type,
                :wind_nominal_power_kw,
                :wind_rotor_diameter_m,
                :wind_hub_height_m,
                :wind_quantity,
                :wind_has_power_curve,
                :expected_usage,
                :notes
            )
            RETURNING asset_id
            """
        ),
        {
            "customer_id": customer_id,
            "asset_name": payload.asset_name,
            "technology_type": payload.technology_type,
            "site_name": payload.site_name,
            "country": payload.country,
            "city": payload.city,
            "latitude": payload.latitude,
            "longitude": payload.longitude,
            "solar_module_id": solar_snapshot["solar_module_id"] if solar_snapshot else None,
            "solar_manufacturer": solar_snapshot["manufacturer"] if solar_snapshot else None,
            "solar_model_number": solar_snapshot["model_number"] if solar_snapshot else None,
            "solar_nameplate_pmax_w": solar_snapshot["nameplate_pmax_w"] if solar_snapshot else None,
            "solar_ptc_w": solar_snapshot["ptc_w"] if solar_snapshot else None,
            "solar_quantity": payload.solar_quantity if solar_snapshot else None,
            "solar_tilt_degree": payload.solar_tilt_degree if solar_snapshot else None,
            "solar_azimuth_degree": payload.solar_azimuth_degree if solar_snapshot else None,
            "solar_system_loss_percent": payload.solar_system_loss_percent if solar_snapshot else None,
            "wind_turbine_id": wind_snapshot["wind_turbine_id"] if wind_snapshot else None,
            "wind_manufacturer": wind_snapshot["manufacturer"] if wind_snapshot else None,
            "wind_name": wind_snapshot["name"] if wind_snapshot else None,
            "wind_turbine_type": wind_snapshot["turbine_type"] if wind_snapshot else None,
            "wind_nominal_power_kw": wind_snapshot["nominal_power_kw"] if wind_snapshot else None,
            "wind_rotor_diameter_m": wind_snapshot["rotor_diameter_m"] if wind_snapshot else None,
            "wind_hub_height_m": wind_snapshot["hub_height_m"] if wind_snapshot else None,
            "wind_quantity": payload.wind_quantity if wind_snapshot else None,
            "wind_has_power_curve": wind_snapshot["has_power_curve"] if wind_snapshot else None,
            "expected_usage": payload.expected_usage,
            "notes": payload.notes,
        },
    )
    return int(result.scalar_one())


def _build_summary(payload: SaveAssetRequest, solar_snapshot=None, wind_snapshot=None) -> AssetSummary:
    if solar_snapshot:
        return AssetSummary(
            technology_type="solar",
            customer_name=payload.customer_name,
            project_name=payload.project_name,
            site_name=payload.site_name,
            asset_name=payload.asset_name,
            manufacturer=solar_snapshot["manufacturer"],
            model=solar_snapshot["model_number"],
            quantity=payload.solar_quantity,
            installed_capacity_kwp=_multiply_capacity(payload.solar_quantity, solar_snapshot["nameplate_pmax_w"], Decimal("1000")),
            practical_capacity_kw=_multiply_capacity(payload.solar_quantity, solar_snapshot["ptc_w"], Decimal("1000")),
        )

    return AssetSummary(
        technology_type="wind",
        customer_name=payload.customer_name,
        project_name=payload.project_name,
        site_name=payload.site_name,
        asset_name=payload.asset_name,
        manufacturer=wind_snapshot["manufacturer"],
        model=wind_snapshot["name"] or wind_snapshot["turbine_type"],
        quantity=payload.wind_quantity,
        total_nominal_power_kw=_multiply_capacity(payload.wind_quantity, wind_snapshot["nominal_power_kw"], Decimal("1")),
        has_power_curve=wind_snapshot["has_power_curve"],
    )


async def save_customer_asset(session: AsyncSession, payload: SaveAssetRequest) -> SaveAssetResponse:
    async with session.begin():
        customer_id, asset_table_name = await _get_or_create_customer(session, payload)

        solar_snapshot = None
        wind_snapshot = None
        if payload.technology_type == "solar":
            solar_snapshot = await _load_solar_snapshot(session, payload)
        else:
            wind_snapshot = await _load_wind_snapshot(session, payload)

        asset_id = await _insert_asset(
            session=session,
            payload=payload,
            customer_id=customer_id,
            asset_table_name=asset_table_name,
            solar_snapshot=solar_snapshot,
            wind_snapshot=wind_snapshot,
        )

    logger.info(
        "Stored %s asset %s for customer %s in %s",
        payload.technology_type,
        asset_id,
        customer_id,
        asset_table_name,
    )
    return SaveAssetResponse(
        customer_id=customer_id,
        asset_id=asset_id,
        asset_table_name=asset_table_name,
        summary=_build_summary(payload, solar_snapshot=solar_snapshot, wind_snapshot=wind_snapshot),
    )
