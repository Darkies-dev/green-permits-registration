from collections.abc import Generator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import BACKEND_DIR, settings


def _resolve_database_url(raw_url: str) -> str:
    """Resolve relative SQLite file paths against backend/ so cwd never splits DBs."""
    url = make_url(raw_url)
    if url.get_backend_name() == "sqlite" and url.database and url.database != ":memory:":
        db_path = Path(url.database)
        if not db_path.is_absolute():
            resolved = (BACKEND_DIR / db_path).resolve()
            return url.set(database=str(resolved)).render_as_string(hide_password=False)
    return raw_url


database_url = _resolve_database_url(settings.database_url)

connect_args = (
    {"check_same_thread": False}
    if database_url.startswith("sqlite")
    else {}
)

engine = create_engine(database_url, connect_args=connect_args)

if database_url.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _configure_sqlite_pragmas(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA synchronous=NORMAL;")
        cursor.execute("PRAGMA busy_timeout=5000;")
        cursor.close()

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


class Base(DeclarativeBase):
    """Base class for SQLAlchemy ORM models."""


def run_safe_migrations(target_engine: Engine = engine) -> None:
    """Safely add new columns to existing SQLite tables without losing data."""
    inspector = inspect(target_engine)
    existing_tables = set(inspector.get_table_names())

    alter_specs: dict[str, list[tuple[str, str]]] = {
        "buyer_registrations": [
            ("is_deleted", "BOOLEAN NOT NULL DEFAULT 0"),
            ("deleted_at", "DATETIME"),
            ("deleted_by", "VARCHAR(150)"),
        ],
        "seller_registrations": [
            ("is_deleted", "BOOLEAN NOT NULL DEFAULT 0"),
            ("deleted_at", "DATETIME"),
            ("deleted_by", "VARCHAR(150)"),
        ],
        "google_sheets_sync_records": [
            ("operation", "VARCHAR(16) NOT NULL DEFAULT 'upsert'"),
        ],
    }

    with target_engine.begin() as conn:
        for table_name, columns_to_ensure in alter_specs.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
            for col_name, col_ddl in columns_to_ensure:
                if col_name not in existing_cols:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}")
                    )


def init_database(target_engine: Engine = engine) -> None:
    """Create missing tables and apply non-destructive column migrations."""
    Base.metadata.create_all(bind=target_engine)
    run_safe_migrations(target_engine)


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped database session and ensure it closes cleanly."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
