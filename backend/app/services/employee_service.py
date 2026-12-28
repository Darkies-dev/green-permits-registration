from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.registration import (
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    SellerRegistration,
)
from app.schemas.employee import DashboardStatsResponse

RECENT_WINDOW_DAYS = 7


def get_dashboard_statistics(db: Session) -> DashboardStatsResponse:
    """Compute aggregate active, archived, and outbox queue metrics from SQL/SQLite."""
    cutoff_utc = datetime.now(timezone.utc) - timedelta(days=RECENT_WINDOW_DAYS)

    total_buyers = (
        db.query(func.count(BuyerRegistration.id))
        .filter(BuyerRegistration.is_deleted.is_(False))
        .scalar()
        or 0
    )
    total_sellers = (
        db.query(func.count(SellerRegistration.id))
        .filter(SellerRegistration.is_deleted.is_(False))
        .scalar()
        or 0
    )
    recent_buyers = (
        db.query(func.count(BuyerRegistration.id))
        .filter(
            BuyerRegistration.is_deleted.is_(False),
            BuyerRegistration.submitted_at >= cutoff_utc,
        )
        .scalar()
        or 0
    )
    recent_sellers = (
        db.query(func.count(SellerRegistration.id))
        .filter(
            SellerRegistration.is_deleted.is_(False),
            SellerRegistration.submitted_at >= cutoff_utc,
        )
        .scalar()
        or 0
    )
    archived_buyers = (
        db.query(func.count(BuyerRegistration.id))
        .filter(BuyerRegistration.is_deleted.is_(True))
        .scalar()
        or 0
    )
    archived_sellers = (
        db.query(func.count(SellerRegistration.id))
        .filter(SellerRegistration.is_deleted.is_(True))
        .scalar()
        or 0
    )

    pending_syncs = (
        db.query(func.count(GoogleSheetsSyncRecord.id))
        .filter(GoogleSheetsSyncRecord.sync_status.in_(["pending", "processing"]))
        .scalar()
        or 0
    )
    failed_syncs = (
        db.query(func.count(GoogleSheetsSyncRecord.id))
        .filter(GoogleSheetsSyncRecord.sync_status == "failed")
        .scalar()
        or 0
    )
    synced_syncs = (
        db.query(func.count(GoogleSheetsSyncRecord.id))
        .filter(GoogleSheetsSyncRecord.sync_status == "synced")
        .scalar()
        or 0
    )

    return DashboardStatsResponse(
        totalBuyerRegistrations=total_buyers,
        totalSellerRegistrations=total_sellers,
        totalRegistrations=total_buyers + total_sellers,
        recentBuyerRegistrations=recent_buyers,
        recentSellerRegistrations=recent_sellers,
        archivedBuyerRegistrations=archived_buyers,
        archivedSellerRegistrations=archived_sellers,
        recentWindowDays=RECENT_WINDOW_DAYS,
        pendingGoogleSheetsSyncs=pending_syncs,
        failedGoogleSheetsSyncs=failed_syncs,
        syncedGoogleSheetsSyncs=synced_syncs,
    )
