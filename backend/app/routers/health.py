from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.core.metrics import metrics
from app.database import check_database_connection, engine, get_database_backend, get_db
from app.models.registration import GoogleSheetsSyncRecord, WorkerHeartbeat
from app.services.redis_client import check_redis_health

router = APIRouter(prefix="/health", tags=["Health"])


def _queue_and_worker_summary(db: Session) -> dict[str, Any]:
    queue = {"pending": 0, "processing": 0, "failed": 0, "synced": 0}
    worker_info: dict[str, Any] = {
        "status": "unknown",
        "activeWorkers": 0,
        "lastHeartbeatAt": None,
    }

    try:
        rows = (
            db.query(
                GoogleSheetsSyncRecord.sync_status,
                func.count(GoogleSheetsSyncRecord.id),
            )
            .group_by(GoogleSheetsSyncRecord.sync_status)
            .all()
        )
        for st, count in rows:
            if st in queue:
                queue[st] = int(count)

        cutoff = datetime.now(timezone.utc) - timedelta(
            seconds=settings.worker_stale_heartbeat_seconds
        )
        recent_workers = (
            db.query(WorkerHeartbeat)
            .filter(
                WorkerHeartbeat.status == "running",
                WorkerHeartbeat.last_heartbeat_at >= cutoff,
            )
            .all()
        )
        latest_worker = (
            db.query(WorkerHeartbeat)
            .order_by(WorkerHeartbeat.last_heartbeat_at.desc())
            .first()
        )
        worker_info = {
            "status": "healthy" if recent_workers else "idle_or_offline",
            "activeWorkers": len(recent_workers),
            "lastHeartbeatAt": latest_worker.last_heartbeat_at.isoformat()
            if latest_worker and latest_worker.last_heartbeat_at
            else None,
        }
    except Exception:
        pass

    return {"queue": queue, "worker": worker_info}


@router.get("", summary="Service, database, queue, and dependency health")
def health_check(db: Session = Depends(get_db)) -> dict[str, Any]:
    db_ok = check_database_connection(engine)
    redis_status = check_redis_health()
    summary = _queue_and_worker_summary(db) if db_ok else {"queue": {}, "worker": {}}

    return {
        "status": "ok" if db_ok else "degraded",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "database": "ok" if db_ok else "unavailable",
        "databaseBackend": get_database_backend(engine),
        "redis": redis_status,
        "googleSheets": {
            "enabled": settings.google_sheets_enabled,
            "configured": settings.google_sheets_configured,
        },
        "queue": summary["queue"],
        "worker": summary["worker"],
        "metrics": metrics.snapshot(),
    }


@router.get("/live", summary="Process liveness probe")
def liveness_probe() -> dict[str, str]:
    return {"status": "alive", "service": settings.app_name}


@router.get("/ready", summary="Readiness probe verifying database and required dependencies")
def readiness_probe() -> JSONResponse:
    db_ok = check_database_connection(engine)
    redis_status = check_redis_health()
    redis_ready = (
        not (settings.is_production and settings.require_redis_in_production)
        or redis_status == "ok"
    )
    ready = db_ok and redis_ready

    return JSONResponse(
        status_code=(
            status.HTTP_200_OK if ready else status.HTTP_503_SERVICE_UNAVAILABLE
        ),
        content={
            "status": "ready" if ready else "not_ready",
            "database": "ok" if db_ok else "unavailable",
            "redis": redis_status,
        },
    )
