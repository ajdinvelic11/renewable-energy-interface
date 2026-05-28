from collections.abc import AsyncGenerator
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings


settings = get_settings()

engine: AsyncEngine = create_async_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    connect_args=settings.asyncpg_connect_args,
)

AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session


async def run_sql_file(sql_path: Path) -> None:
    sql = sql_path.read_text(encoding="utf-8")
    statements = [statement.strip() for statement in sql.split(";") if statement.strip()]
    async with engine.begin() as connection:
        for statement in statements:
            await connection.execute(text(statement))


async def ensure_customer_assets_schema() -> None:
    sql_path = Path(__file__).resolve().parent / "sql" / "init_customer_assets.sql"
    await run_sql_file(sql_path)


async def dispose_engine() -> None:
    await engine.dispose()
