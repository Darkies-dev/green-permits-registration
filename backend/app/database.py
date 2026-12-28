from collections.abc import Generator
from pathlib import Path
from typing import Any

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import BACKEND_DIR, settings


def normalize_database_url(raw_url: str) -> str:
    """Normalize SQLite relative paths and standard PostgreSQL URLs for SQLAlchemy 2 + psycopg."""
    cleaned = raw_url.strip()
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgres://"):]
    elif cleaned.startswith("postgresql://"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgresql://"):]

    url = make_url(cleaned)
    if url.get_backend_name() == "sqlite" and url.database and url.database != ":memory:":
        db_path = Path(url.database)
        if not db_path.is_absolute():
            resolved = (BACKEND_DIR / db_path).resolve()
            return url.set(database=str(resolved)).render_as_string(hide_password=False)
    return cleaned


def build_engine(raw_url: str | None = None) -> Engine:
    """Create a configured SQLAlchemy Engine for either SQLite or PostgreSQL."""
    resolved_url = normalize_database_url(raw_url or settings.database_url)
    is_sqlite = resolved_url.startswith("sqlite")

    if is_sqlite:
        db_engine = create_engine(
            resolved_url,
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
        )

        @event.listens_for(db_engine, "connect")
        def _configure_sqlite_pragmas(dbapi_connection: Any, _record: Any) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.execute("PRAGMA synchronous=NORMAL;")
            cursor.execute("PRAGMA busy_timeout=10000;")
            cursor.execute("PRAGMA foreign_keys=ON;")
            cursor.close()

        return db_engine

    return create_engine(
        resolved_url,
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_timeout=settings.db_pool_timeout,
        pool_recycle=settings.db_pool_recycle,
        connect_args={"connect_timeout": settings.db_connect_timeout},
    )


database_url = normalize_database_url(settings.database_url)
engine = build_engine(database_url)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


class Base(DeclarativeBase):
    """Base class for SQLAlchemy ORM models."""


def get_database_backend(target_engine: Engine = engine) -> str:
    return target_engine.dialect.name


def check_database_connection(target_engine: Engine = engine) -> bool:
    """Return True if a lightweight SELECT 1 succeeds against the active database."""
    try:
        with target_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def init_database(target_engine: Engine = engine) -> None:
    """Create missing tables in local dev/test mode. Production uses Alembic migrations."""
    Base.metadata.create_all(bind=target_engine)


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped database session and ensure it closes cleanly."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
