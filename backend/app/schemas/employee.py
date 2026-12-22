from datetime import datetime

from pydantic import BaseModel, Field


class EmployeeLoginRequest(BaseModel):
    """Credentials payload for employee portal login."""

    username: str = Field(..., min_length=1, max_length=150)
    password: str = Field(..., min_length=1, max_length=256)


class EmployeeSessionResponse(BaseModel):
    """Authenticated employee session metadata (never includes secrets)."""

    username: str
    role: str
    authenticated: bool
    expiresAt: datetime


class LogoutResponse(BaseModel):
    """Confirmation payload after invalidating an employee session."""

    status: str
    message: str


class DashboardStatsResponse(BaseModel):
    """Aggregate registration and sync counts without personal information."""

    totalBuyerRegistrations: int
    totalSellerRegistrations: int
    totalRegistrations: int
    recentBuyerRegistrations: int
    recentSellerRegistrations: int
    archivedBuyerRegistrations: int
    archivedSellerRegistrations: int
    recentWindowDays: int
    pendingGoogleSheetsSyncs: int
    failedGoogleSheetsSyncs: int
    syncedGoogleSheetsSyncs: int
