from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import ManufacturerListResponse, WindTurbineListResponse


router = APIRouter(prefix="/api/wind", tags=["wind"])


@router.get("/manufacturers", response_model=ManufacturerListResponse)
async def get_wind_manufacturers(session: AsyncSession = Depends(get_session)) -> ManufacturerListResponse:
    result = await session.execute(
        text(
            """
            SELECT DISTINCT manufacturer
            FROM renewable_catalog.wind_turbine_catalog
            WHERE active = TRUE
              AND manufacturer IS NOT NULL
            ORDER BY manufacturer
            """
        )
    )
    return ManufacturerListResponse(manufacturers=[row[0] for row in result.all()])


@router.get("/turbines", response_model=WindTurbineListResponse)
async def get_wind_turbines(
    manufacturer: str = Query(..., min_length=1),
    session: AsyncSession = Depends(get_session),
) -> WindTurbineListResponse:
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
              AND manufacturer = :manufacturer
            ORDER BY turbine_type, name
            """
        ),
        {"manufacturer": manufacturer},
    )
    return WindTurbineListResponse(turbines=list(result.mappings().all()))
