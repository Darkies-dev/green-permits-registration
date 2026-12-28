from __future__ import annotations

import logging
import socket
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import and_, or_, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.core.metrics import metrics
from app.models.registration import (
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    SellerRegistration,
    WorkerHeartbeat,
)
from app.services.google_sheets import (
    BUYERS_SHEET_NAME,
    SELLERS_SHEET_NAME,
    GoogleSheetsService,
    GoogleSheetsSyncError,
    sanitize_sheets_error,
)

logger = logging.getLogger(__name__)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def compute_backoff_seconds(attempt_count: int) -> int:
    """Calculate bounded exponential backoff in seconds for failed outbox jobs."""
    exponent = max(attempt_count - 1, 0)
    delay = settings.worker_backoff_base_seconds * (2**exponent)
    return int(min(delay, settings.worker_backoff_max_seconds))


def default_worker_id() -> str:
    return f"{socket.gethostname()}-{uuid.uuid4().hex[:8]}"


def _claimable_filter(now: datetime, ignore_backoff: bool = False):
    pending_cond = (
        GoogleSheetsSyncRecord.sync_status == "pending"
        if ignore_backoff
        else and_(
            GoogleSheetsSyncRecord.sync_status == "pending",
            or_(
                GoogleSheetsSyncRecord.next_retry_at.is_(None),
                GoogleSheetsSyncRecord.next_retry_at <= now,
            ),
        )
    )

    failed_cond = (
        GoogleSheetsSyncRecord.sync_status == "failed"
        if ignore_backoff
        else and_(
            GoogleSheetsSyncRecord.sync_status == "failed",
            GoogleSheetsSyncRecord.attempt_count < GoogleSheetsSyncRecord.max_attempts,
            or_(
                GoogleSheetsSyncRecord.next_retry_at.is_(None),
                GoogleSheetsSyncRecord.next_retry_at <= now,
            ),
        )
    )

    abandoned_lease_cond = and_(
        GoogleSheetsSyncRecord.sync_status == "processing",
        GoogleSheetsSyncRecord.locked_until.is_not(None),
        GoogleSheetsSyncRecord.locked_until < now,
    )

    return or_(pending_cond, failed_cond, abandoned_lease_cond)


def claim_next_jobs(
    db: Session,
    worker_id: str,
    batch_size: int = 10,
    ignore_backoff: bool = False,
) -> list[int]:
    """Atomically claim ready outbox jobs using FOR UPDATE SKIP LOCKED on PostgreSQL
    or conditional CAS updates on SQLite.
    """
    now = utc_now()
    lease_until = now + timedelta(seconds=settings.worker_lease_seconds)
    dialect_name = db.bind.dialect.name if db.bind is not None else "sqlite"

    if dialect_name == "postgresql":
        stmt = (
            select(GoogleSheetsSyncRecord)
            .where(_claimable_filter(now, ignore_backoff=ignore_backoff))
            .order_by(GoogleSheetsSyncRecord.created_at.asc(), GoogleSheetsSyncRecord.id.asc())
            .limit(batch_size)
            .with_for_update(skip_locked=True)
        )
        jobs = db.execute(stmt).scalars().all()
        claimed_ids: list[int] = []
        for job in jobs:
            job.sync_status = "processing"
            job.locked_by = worker_id
            job.locked_until = lease_until
            job.attempt_count += 1
            job.last_attempt_at = now
            claimed_ids.append(job.id)
        db.commit()
        return claimed_ids

    # SQLite fallback: single atomic UPDATE ... WHERE id IN (subquery) RETURNING id.
    # Because UPDATE is the outermost statement, SQLite acquires a write lock immediately
    # before evaluating the inner SELECT, preventing dual-read-snapshot duplicate claims
    # and SHARED->RESERVED lock upgrade deadlocks.
    candidate_subquery = (
        select(GoogleSheetsSyncRecord.id)
        .where(_claimable_filter(now, ignore_backoff=ignore_backoff))
        .order_by(GoogleSheetsSyncRecord.created_at.asc(), GoogleSheetsSyncRecord.id.asc())
        .limit(batch_size)
    )
    claim_stmt = (
        update(GoogleSheetsSyncRecord)
        .where(
            GoogleSheetsSyncRecord.id.in_(candidate_subquery),
            _claimable_filter(now, ignore_backoff=ignore_backoff),
        )
        .values(
            sync_status="processing",
            locked_by=worker_id,
            locked_until=lease_until,
            attempt_count=GoogleSheetsSyncRecord.attempt_count + 1,
            last_attempt_at=now,
        )
        .returning(GoogleSheetsSyncRecord.id)
    )
    claimed_ids = list(db.execute(claim_stmt).scalars().all())
    db.commit()
    return claimed_ids


def process_claimed_job(db: Session, job_id: int, worker_id: str) -> dict[str, Any]:
    """Execute Google Sheets sync for one claimed job with stale-version protection."""
    job = db.get(GoogleSheetsSyncRecord, job_id)
    if job is None:
        return {"jobId": job_id, "syncStatus": "missing"}

    operation = (job.operation or "upsert").strip().lower()
    reg_type = job.registration_type
    reg_id = job.registration_id
    observed_version = job.target_version

    try:
        sheets_service = GoogleSheetsService()
        if operation == "delete":
            if reg_type == "buyer":
                sheets_service.delete_registration_row(BUYERS_SHEET_NAME, reg_id)
            elif reg_type == "seller":
                sheets_service.delete_registration_row(SELLERS_SHEET_NAME, reg_id)
            else:
                raise GoogleSheetsSyncError("Unknown registration type for delete sync.")
        elif operation == "upsert":
            if reg_type == "buyer":
                buyer = (
                    db.query(BuyerRegistration)
                    .filter(BuyerRegistration.registration_id == reg_id)
                    .first()
                )
                if buyer is None:
                    raise GoogleSheetsSyncError("Matching buyer record not found.")
                observed_version = buyer.version
                if buyer.is_deleted:
                    sheets_service.delete_registration_row(BUYERS_SHEET_NAME, reg_id)
                else:
                    sheets_service.sync_buyer(buyer)
            elif reg_type == "seller":
                seller = (
                    db.query(SellerRegistration)
                    .filter(SellerRegistration.registration_id == reg_id)
                    .first()
                )
                if seller is None:
                    raise GoogleSheetsSyncError("Matching seller record not found.")
                observed_version = seller.version
                if seller.is_deleted:
                    sheets_service.delete_registration_row(SELLERS_SHEET_NAME, reg_id)
                else:
                    sheets_service.sync_seller(seller)
            else:
                raise GoogleSheetsSyncError("Unknown registration type for sync.")
        else:
            raise GoogleSheetsSyncError("Unknown sync operation.")

        # Re-read registration version to protect against concurrent edits while Sheets API ran.
        db.expire_all()
        job = db.get(GoogleSheetsSyncRecord, job_id)
        if job is None:
            return {"jobId": job_id, "syncStatus": "missing"}

        current_version = observed_version
        current_deleted = False
        if reg_type == "buyer":
            latest_b = (
                db.query(BuyerRegistration)
                .filter(BuyerRegistration.registration_id == reg_id)
                .first()
            )
            if latest_b is not None:
                current_version = latest_b.version
                current_deleted = latest_b.is_deleted
        elif reg_type == "seller":
            latest_s = (
                db.query(SellerRegistration)
                .filter(SellerRegistration.registration_id == reg_id)
                .first()
            )
            if latest_s is not None:
                current_version = latest_s.version
                current_deleted = latest_s.is_deleted

        now = utc_now()
        if (operation == "upsert" and (current_version != observed_version or current_deleted)) or (
            operation == "delete" and not current_deleted and current_version != observed_version
        ):
            job.sync_status = "pending"
            job.operation = "delete" if current_deleted else "upsert"
            job.target_version = current_version
            job.next_retry_at = now
            job.locked_by = None
            job.locked_until = None
            job.last_error = None
        else:
            job.sync_status = "synced"
            job.target_version = current_version
            job.synced_at = now
            job.next_retry_at = None
            job.locked_by = None
            job.locked_until = None
            job.last_error = None
            metrics.increment("worker_jobs_synced")

        db.commit()
        db.refresh(job)
        logger.info(
            "Processed outbox job %s (%s/%s) -> %s",
            job.registration_id,
            job.registration_type,
            job.operation,
            job.sync_status,
            extra={
                "worker_id": worker_id,
                "registration_id": job.registration_id,
                "operation": job.operation,
                "sync_status": job.sync_status,
            },
        )
    except Exception as exc:
        db.rollback()
        job = db.get(GoogleSheetsSyncRecord, job_id)
        if job is not None:
            now = utc_now()
            sanitized = sanitize_sheets_error(exc)
            job.sync_status = "failed"
            job.last_error = sanitized
            job.locked_by = None
            job.locked_until = None
            if job.attempt_count < job.max_attempts:
                backoff = compute_backoff_seconds(job.attempt_count)
                job.next_retry_at = now + timedelta(seconds=backoff)
            else:
                job.next_retry_at = None
            metrics.increment("worker_jobs_failed")
            logger.warning(
                "Outbox job failed for %s (%s/%s, attempt %s/%s): %s",
                job.registration_id,
                job.registration_type,
                job.operation,
                job.attempt_count,
                job.max_attempts,
                sanitized,
                extra={
                    "worker_id": worker_id,
                    "registration_id": job.registration_id,
                    "operation": job.operation,
                    "sync_status": "failed",
                },
            )
            try:
                db.commit()
                db.refresh(job)
            except SQLAlchemyError:
                db.rollback()

    job = db.get(GoogleSheetsSyncRecord, job_id)
    return {
        "registrationId": job.registration_id if job else reg_id,
        "registrationType": job.registration_type if job else reg_type,
        "operation": job.operation if job else operation,
        "syncStatus": job.sync_status if job else "failed",
        "attemptCount": job.attempt_count if job else 0,
        "lastError": job.last_error if job else "Failed to persist sync state.",
    }


def run_worker_batch(
    db: Session,
    worker_id: str,
    batch_size: int = 10,
    ignore_backoff: bool = False,
) -> list[dict[str, Any]]:
    """Claim and process a batch of due outbox jobs."""
    if not settings.google_sheets_enabled:
        return []

    claimed_ids = claim_next_jobs(
        db,
        worker_id=worker_id,
        batch_size=batch_size,
        ignore_backoff=ignore_backoff,
    )
    results: list[dict[str, Any]] = []
    for job_id in claimed_ids:
        results.append(process_claimed_job(db, job_id=job_id, worker_id=worker_id))
    return results


def update_worker_heartbeat(
    db: Session,
    worker_id: str,
    status: str = "running",
    processed_delta: int = 0,
    failed_delta: int = 0,
    last_error: str | None = None,
) -> None:
    """Upsert worker liveness heartbeat in SQLite/PostgreSQL."""
    now = utc_now()
    try:
        hb = db.get(WorkerHeartbeat, worker_id)
        if hb is None:
            hb = WorkerHeartbeat(
                worker_id=worker_id,
                status=status,
                started_at=now,
                last_heartbeat_at=now,
                processed_count=max(0, processed_delta),
                failed_count=max(0, failed_delta),
                last_error=last_error,
            )
            db.add(hb)
        else:
            hb.status = status
            hb.last_heartbeat_at = now
            hb.processed_count += max(0, processed_delta)
            hb.failed_count += max(0, failed_delta)
            hb.last_error = last_error
        db.commit()
    except SQLAlchemyError:
        db.rollback()
