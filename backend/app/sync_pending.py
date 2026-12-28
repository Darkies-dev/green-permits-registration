"""CLI tool to manually retry pending or failed Google Sheets registration syncs.

Usage (from the backend/ directory):
    python -m app.sync_pending
"""

from app.config import settings
from app.core.logging import configure_logging
from app.database import SessionLocal, engine, init_database
from app.models import registration as _registration_models  # noqa: F401
from app.services.google_sheets import sync_pending_records


def main() -> int:
    configure_logging()
    if settings.auto_create_tables:
        init_database(engine)

    if not settings.google_sheets_enabled:
        print(
            "Google Sheets integration is disabled (GOOGLE_SHEETS_ENABLED=false). No sync attempted."
        )
        return 0

    db = SessionLocal()
    try:
        results = sync_pending_records(db, ignore_backoff=True)
    finally:
        db.close()

    if not results:
        print("No pending or failed Google Sheets sync records found.")
        return 0

    synced_count = 0
    failed_count = 0
    for item in results:
        reg_id = item["registrationId"]
        reg_type = item["registrationType"]
        operation = item.get("operation", "upsert")
        sync_status = item["syncStatus"]
        attempts = item["attemptCount"]
        last_error = item["lastError"]

        if sync_status == "synced":
            synced_count += 1
            print(f"[SYNCED] {reg_id} ({reg_type}/{operation}) - attempt #{attempts}")
        else:
            failed_count += 1
            print(
                f"[{str(sync_status).upper()}] {reg_id} ({reg_type}/{operation}) - attempt #{attempts}: {last_error}"
            )

    print(f"Summary: {synced_count} synced, {failed_count} failed/pending.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
