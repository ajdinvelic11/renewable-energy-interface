from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import SaveAssetRequest, SaveAssetResponse
from app.services.customer_assets import save_customer_asset


router = APIRouter(prefix="/api/customers", tags=["customers"])


@router.post("/assets", response_model=SaveAssetResponse, status_code=201)
async def create_customer_asset(
    payload: SaveAssetRequest,
    session: AsyncSession = Depends(get_session),
) -> SaveAssetResponse:
    return await save_customer_asset(session, payload)
