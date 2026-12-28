"""Safe SQLite-to-PostgreSQL data migration utility.

Usage (from the backend/ directory):
    # Dry-run verification (no writes to PostgreSQL):
    python -m app.migrate_sqlite_to_postgres --sqlite-path ./greenpermits.db --postgres-url postgresql://user:pass@host:5432/greenpermits --dry-run

    # Explicit apply mode (transfers all records and verifies counts + IDs):
    python -m app.migrate_sqlite_to_postgres --sqlite-path ./greenpermits.db --postgres-url postgresql://user:pass@host:5432/greenpermits --apply
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import func, inspect, select, text
from sqlalchemy.orm import Session

from app.database import Base, build_engine, normalize_database_url
from app.models.registration import (
    AdminAuditLog,
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    IdempotencyRecord,
    RevokedEmployeeToken,
    SellerRegistration,
    WorkerHeartbeat,
)

MODELS_TO_MIGRATE = [
    BuyerRegistration,
    SellerRegistration,
    GoogleSheetsSyncRecord,
    AdminAuditLog,
    RevokedEmployeeToken,
    IdempotencyRecord,
    WorkerHeartbeat,
]


def _serialize_model_row(model_cls: Any, row: Any) -> dict[str, Any]:
    serialized: dict[str, Any] = {}
    for col in model_cls.__table__.columns:
        val = getattr(row, col.name)
        if isinstance(val, datetime) and val.tzinfo is None:
            val = val.replace(tzinfo=timezone.utc)
        serialized[col.name] = val
    return serialized


def _verify_counts_and_ids(
    src_session: Session, dst_session: Session
) -> tuple[bool, dict[str, Any]]:
    report: dict[str, Any] = {}
    all_ok = True

    for model_cls in MODELS_TO_MIGRATE:
        table_name = model_cls.__tablename__
        src_count = src_session.execute(
            select(func.count()).select_from(model_cls)
        ).scalar_one()
        dst_count = dst_session.execute(
            select(func.count()).select_from(model_cls)
        ).scalar_one()

        entry: dict[str, Any] = {
            "sourceCount": src_count,
            "destinationCount": dst_count,
            "countMatch": src_count == dst_count,
        }
        if src_count != dst_count:
            all_ok = False

        if hasattr(model_cls, "registration_id"):
            src_ids = set(
                src_session.execute(select(model_cls.registration_id)).scalars().all()
            )
            dst_ids = set(
                dst_session.execute(select(model_cls.registration_id)).scalars().all()
            )
            missing_in_dst = sorted(src_ids - dst_ids)
            entry["registrationIdsMatch"] = len(missing_in_dst) == 0
            entry["missingRegistrationIds"] = missing_in_dst
            if missing_in_dst:
                all_ok = False

        report[table_name] = entry

    return all_ok, report


def migrate_sqlite_to_postgres(
    sqlite_path: Path,
    postgres_url: str,
    apply: bool = False,
) -> dict[str, Any]:
    if not sqlite_path.is_file():
        raise FileNotFoundError(f"SQLite source file not found: {sqlite_path}")

    normalized_pg = normalize_database_url(postgres_url)
    if not normalized_pg.startswith("postgresql"):
        raise ValueError("Destination URL must be a PostgreSQL connection string.")

    src_engine = build_engine(f"sqlite:///{sqlite_path.resolve().as_posix()}")
    dst_engine = build_engine(normalized_pg)

    if apply:
        Base.metadata.create_all(bind=dst_engine)

    dst_tables = set(inspect(dst_engine).get_table_names())

    summary: dict[str, Any] = {
        "mode": "apply" if apply else "dry-run",
        "tables": {},
        "verified": False,
    }

    with Session(src_engine) as src_session, Session(dst_engine) as dst_session:
        for model_cls in MODELS_TO_MIGRATE:
            table_name = model_cls.__tablename__
            src_rows = src_session.execute(select(model_cls)).scalars().all()
            table_exists = table_name in dst_tables
            dst_existing = (
                dst_session.execute(
                    select(func.count()).select_from(model_cls)
                ).scalar_one()
                if table_exists
                else 0
            )

            summary["tables"][table_name] = {
                "sourceRows": len(src_rows),
                "tableExistsInDestination": table_exists,
                "existingDestinationRows": dst_existing,
                "transferredRows": 0,
            }

            if apply and dst_existing > 0 and len(src_rows) > 0:
                raise RuntimeError(
                    f"Destination table '{table_name}' already contains {dst_existing} row(s). "
                    "Aborting to prevent overwriting or primary-key conflicts."
                )

        if apply:
            try:
                for model_cls in MODELS_TO_MIGRATE:
                    table_name = model_cls.__tablename__
                    src_rows = src_session.execute(select(model_cls)).scalars().all()
                    for row in src_rows:
                        dst_session.add(
                            model_cls(**_serialize_model_row(model_cls, row))
                        )
                    summary["tables"][table_name]["transferredRows"] = len(src_rows)

                dst_session.commit()

                # Reset PostgreSQL SERIAL sequences so future inserts continue past max(id).
                for model_cls in MODELS_TO_MIGRATE:
                    if hasattr(model_cls, "id"):
                        table_name = model_cls.__tablename__
                        dst_session.execute(
                            text(
                                f"SELECT setval(pg_get_serial_sequence('{table_name}', 'id'), "
                                f"COALESCE((SELECT MAX(id) FROM {table_name}), 1), "
                                f"(SELECT COUNT(*) > 0 FROM {table_name}))"
                            )
                        )
                dst_session.commit()
            except Exception:
                dst_session.rollback()
                raise

            ok, verification = _verify_counts_and_ids(src_session, dst_session)
            summary["verified"] = ok
            summary["verification"] = verification
            if not ok:
                raise RuntimeError(
                    "Post-migration verification detected count or registration_id mismatches."
                )

    src_engine.dispose()
    dst_engine.dispose()
    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Safely migrate Green Permits data from SQLite to PostgreSQL."
    )
    parser.add_argument(
        "--sqlite-path",
        required=True,
        help="Path to the source SQLite database file (e.g. ./greenpermits.db).",
    )
    parser.add_argument(
        "--postgres-url",
        required=True,
        help="Destination PostgreSQL connection URL.",
    )
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument(
        "--dry-run",
        action="store_true",
        help="Inspect source and destination without writing rows (default).",
    )
    mode_group.add_argument(
        "--apply",
        action="store_true",
        help="Execute migration and verify row counts and registration IDs.",
    )
    args = parser.parse_args(argv)

    result = migrate_sqlite_to_postgres(
        sqlite_path=Path(args.sqlite_path),
        postgres_url=args.postgres_url,
        apply=bool(args.apply),
    )
    print(json.dumps(result, indent=2, default=str))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
