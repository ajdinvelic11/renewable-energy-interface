from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import ManufacturerListResponse, SolarModuleListResponse


router = APIRouter(prefix="/api/solar", tags=["solar"])


@router.get("/manufacturers", response_model=ManufacturerListResponse)
async def get_solar_manufacturers(session: AsyncSession = Depends(get_session)) -> ManufacturerListResponse:
    result = await session.execute(
        text(
            """
            SELECT DISTINCT manufacturer
            FROM renewable_catalog.solar_module_catalog
            WHERE active = TRUE
              AND manufacturer IS NOT NULL
            ORDER BY manufacturer
            """
        )
    )
    return ManufacturerListResponse(manufacturers=[row[0] for row in result.all()])


@router.get("/modules", response_model=SolarModuleListResponse)
async def get_solar_modules(
    manufacturer: str = Query(..., min_length=1),
    session: AsyncSession = Depends(get_session),
) -> SolarModuleListResponse:
    result = await session.execute(
        text(
            """
            SELECT
                solar_module_id,
                manufacturer,
                model_number,
                description,
                safety_certification,
                nameplate_pmax_w,
                ptc_w
            FROM renewable_catalog.solar_module_catalog
            WHERE active = TRUE
              AND manufacturer = :manufacturer
            ORDER BY model_number
            """
        ),
        {"manufacturer": manufacturer},
    )
    return SolarModuleListResponse(modules=list(result.mappings().all()))
