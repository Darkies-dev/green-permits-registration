from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from app.config import BACKEND_DIR, Settings
from app.database import build_engine
from app.migrate_sqlite_to_postgres import _verify_counts_and_ids
from app.models.registration import (
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    SellerRegistration,
)


def test_alembic_upgrade_from_scratch_sqlite(tmp_path: Path) -> None:
    db_file = tmp_path / "alembic_fresh.db"
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file.as_posix()}")

    command.upgrade(alembic_cfg, "0001_baseline")
    engine = build_engine(f"sqlite:///{db_file.as_posix()}")
    inspector = inspect(engine)
    assert "buyer_registrations" in inspector.get_table_names()
    assert "idempotency_keys" not in inspector.get_table_names()
    engine.dispose()

    command.upgrade(alembic_cfg, "head")
    engine = build_engine(f"sqlite:///{db_file.as_posix()}")
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    assert {
        "buyer_registrations",
        "seller_registrations",
        "google_sheets_sync_records",
        "admin_audit_logs",
        "revoked_employee_tokens",
        "idempotency_keys",
        "worker_heartbeats",
    }.issubset(tables)

    buyer_cols = {col["name"] for col in inspector.get_columns("buyer_registrations")}
    sync_cols = {
        col["name"] for col in inspector.get_columns("google_sheets_sync_records")
    }
    assert "version" in buyer_cols
    assert {"target_version", "next_retry_at", "locked_by", "locked_until"}.issubset(
        sync_cols
    )
    engine.dispose()


def test_health_live_and_ready_endpoints(client) -> None:
    live = client.get("/api/v1/health/live")
    assert live.status_code == 200
    assert live.json()["status"] == "alive"

    ready = client.get("/api/v1/health/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"
    assert ready.json()["database"] == "ok"

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert "queue" in body
    assert "worker" in body
    assert "spreadsheet" not in str(body).lower()
    assert "jwt_secret" not in str(body).lower()

    # Legacy alias /api/health must also remain operational
    legacy = client.get("/api/health")
    assert legacy.status_code == 200
    assert legacy.json()["status"] == "ok"


def test_production_config_validation_fails_closed() -> None:
    short_jwt = Settings(
        app_env="production",
        frontend_origin="https://portal.greenpermits.in",
        employee_username="admin",
        employee_password="StrongPassword123!",
        jwt_secret_key="short",
    )
    try:
        short_jwt.validate_production_config()
    except RuntimeError as exc:
        assert "jwt_secret_key" in str(exc).lower()
    else:
        raise AssertionError("Expected RuntimeError for short JWT secret.")

    localhost_origin = Settings(
        app_env="production",
        frontend_origin="http://localhost:5173",
        employee_username="admin",
        employee_password="StrongPassword123!",
        jwt_secret_key="a_very_secure_production_secret_key_over_32_chars",
    )
    try:
        localhost_origin.validate_production_config()
    except RuntimeError as exc:
        assert "localhost" in str(exc).lower()
    else:
        raise AssertionError("Expected RuntimeError for localhost CORS origin.")


def test_migration_verification_helper_detects_matches_and_mismatches(tmp_path: Path) -> None:
    from sqlalchemy.orm import Session
    from app.database import Base

    src_engine = build_engine(f"sqlite:///{(tmp_path / 'src.db').as_posix()}")
    dst_engine = build_engine(f"sqlite:///{(tmp_path / 'dst.db').as_posix()}")
    Base.metadata.create_all(bind=src_engine)
    Base.metadata.create_all(bind=dst_engine)

    now = datetime.now(timezone.utc)
    buyer_kwargs = dict(
        registration_id="GP-BUY-MIGTEST01",
        status="received",
        version=1,
        submitted_at=now,
        company_name="Migration Co",
        business_type="Manufacturer",
        industry_sector="Plastics",
        contact_name="Meera Nair",
        business_email="meera@migration.example.in",
        phone_number="+91 98765 00001",
        material_categories=["Recycled Plastics"],
        material_specifications="HDPE flakes",
        required_quantity=12.0,
        unit="Tonnes per Month",
        purchase_frequency="Monthly",
        state="Kerala",
        city="Kochi",
        pin_code="682001",
        delivery_address="Plot 10, Ernakulam Industrial Estate",
    )

    with Session(src_engine) as src, Session(dst_engine) as dst:
        src.add(BuyerRegistration(**buyer_kwargs))
        src.add(
            SellerRegistration(
                registration_id="GP-SEL-MIGTEST01",
                status="received",
                version=1,
                submitted_at=now,
                company_name="Migration Seller",
                business_type="Registered Recycler",
                industry_sector="Metals",
                contact_name="Vikram Rao",
                business_email="vikram@migration.example.in",
                phone_number="+91 98765 00002",
                material_categories=["Recovered Metals"],
                material_specifications="Clean aluminium ingots",
                available_quantity=25.0,
                unit="Tonnes per Month",
                minimum_order_quantity=5.0,
                supply_frequency="Monthly",
                state="Karnataka",
                city="Bengaluru",
                pin_code="560001",
                facility_address="Plot 2, Peenya Industrial Area",
            )
        )
        src.add(
            GoogleSheetsSyncRecord(
                registration_id="GP-BUY-MIGTEST01",
                registration_type="buyer",
                operation="upsert",
                target_version=1,
                sync_status="pending",
            )
        )
        src.commit()

        ok_mismatch, report_mismatch = _verify_counts_and_ids(src, dst)
        assert ok_mismatch is False
        assert report_mismatch["buyer_registrations"]["countMatch"] is False
        assert "GP-BUY-MIGTEST01" in report_mismatch["buyer_registrations"]["missingRegistrationIds"]

        dst.add(BuyerRegistration(**buyer_kwargs))
        dst.add(
            SellerRegistration(
                registration_id="GP-SEL-MIGTEST01",
                status="received",
                version=1,
                submitted_at=now,
                company_name="Migration Seller",
                business_type="Registered Recycler",
                industry_sector="Metals",
                contact_name="Vikram Rao",
                business_email="vikram@migration.example.in",
                phone_number="+91 98765 00002",
                material_categories=["Recovered Metals"],
                material_specifications="Clean aluminium ingots",
                available_quantity=25.0,
                unit="Tonnes per Month",
                minimum_order_quantity=5.0,
                supply_frequency="Monthly",
                state="Karnataka",
                city="Bengaluru",
                pin_code="560001",
                facility_address="Plot 2, Peenya Industrial Area",
            )
        )
        dst.add(
            GoogleSheetsSyncRecord(
                registration_id="GP-BUY-MIGTEST01",
                registration_type="buyer",
                operation="upsert",
                target_version=1,
                sync_status="pending",
            )
        )
        dst.commit()

        ok_match, report_match = _verify_counts_and_ids(src, dst)
        assert ok_match is True
        assert report_match["buyer_registrations"]["registrationIdsMatch"] is True

    src_engine.dispose()
    dst_engine.dispose()
