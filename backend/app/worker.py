"""Background outbox worker for Google Sheets synchronisation.

Usage (from the backend/ directory):
    # Run continuously (production / supervisor mode):
    python -m app.worker

    # Drain ready jobs once and exit:
    python -m app.worker --once
"""

from __future__ import annotations

import argparse
import logging
import signal
import sys
import time

from app.config import settings
from app.core.logging import configure_logging
from app.database import SessionLocal, engine, init_database
from app.models import registration as _registration_models  # noqa: F401
from app.services.worker import (
    default_worker_id,
    run_worker_batch,
    update_worker_heartbeat,
)

logger = logging.getLogger(__name__)


def run_worker_loop(once: bool = False, batch_size: int = 10) -> int:
    configure_logging()
    settings.validate_production_config()
    if settings.auto_create_tables:
        init_database(engine)

    worker_id = default_worker_id()
    stopping = False

    def _handle_signal(signum: int, _frame: object) -> None:
        nonlocal stopping
        logger.info("Worker received signal %s; shutting down gracefully.", signum)
        stopping = True

    signal.signal(signal.SIGINT, _handle_signal)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_signal)

    logger.info(
        "Starting Green Permits Google Sheets outbox worker.",
        extra={"worker_id": worker_id},
    )

    try:
        while not stopping:
            db = SessionLocal()
            processed_delta = 0
            failed_delta = 0
            last_error: str | None = None
            try:
                results = run_worker_batch(
                    db,
                    worker_id=worker_id,
                    batch_size=batch_size,
                    ignore_backoff=False,
                )
                for item in results:
                    if item["syncStatus"] == "synced":
                        processed_delta += 1
                    elif item["syncStatus"] == "failed":
                        failed_delta += 1
                        last_error = str(item.get("lastError") or "")
                update_worker_heartbeat(
                    db,
                    worker_id=worker_id,
                    status="running",
                    processed_delta=processed_delta,
                    failed_delta=failed_delta,
                    last_error=last_error,
                )
            except Exception as exc:
                logger.warning("Worker poll cycle failed (%s).", type(exc).__name__)
                try:
                    update_worker_heartbeat(
                        db,
                        worker_id=worker_id,
                        status="degraded",
                        last_error=f"Worker cycle error ({type(exc).__name__})",
                    )
                except Exception:
                    pass
            finally:
                db.close()

            if once or stopping:
                break

            time.sleep(max(0.5, settings.worker_poll_interval_seconds))
    finally:
        db = SessionLocal()
        try:
            update_worker_heartbeat(db, worker_id=worker_id, status="stopped")
        finally:
            db.close()

    logger.info("Worker stopped cleanly.", extra={"worker_id": worker_id})
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Run the Green Permits Google Sheets background sync worker."
    )
    parser.add_argument(
        "--once",
        action="store_true",
        help="Process available ready jobs once and exit.",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=10,
        help="Maximum jobs claimed per poll cycle.",
    )
    args = parser.parse_args(argv)
    return run_worker_loop(once=args.once, batch_size=max(1, args.batch_size))


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
