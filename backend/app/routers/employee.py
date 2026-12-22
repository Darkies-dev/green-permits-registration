from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.registration import (
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    SellerRegistration,
)
from app.schemas.employee import (
    DashboardStatsResponse,
    EmployeeLoginRequest,
    EmployeeSessionResponse,
    LogoutResponse,
)
from app.services.auth import (
    EmployeeIdentity,
    authenticate_employee_credentials,
    create_employee_jwt,
    extract_token_from_request,
    get_current_employee,
    revoke_token_if_valid,
    verify_csrf_origin,
)
from app.services.excel_export import (
    build_buyers_workbook,
    build_combined_workbook,
    build_sellers_workbook,
)
from app.services.rate_limit import enforce_login_rate_limit

router = APIRouter(prefix="/api/employee", tags=["Employee Portal"])

XLSX_MEDIA_TYPE = (
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
)
RECENT_WINDOW_DAYS = 7


def _resolved_cookie_samesite() -> str:
    if settings.employee_cookie_samesite == "none" and not settings.is_production:
        return "lax"
    return settings.employee_cookie_samesite


@router.post(
    "/login",
    response_model=EmployeeSessionResponse,
    summary="Authenticate an internal Green Permits employee",
    dependencies=[Depends(enforce_login_rate_limit)],
)
def employee_login(
    payload: EmployeeLoginRequest,
    response: Response,
) -> EmployeeSessionResponse:
    """Validate employee credentials and issue an HttpOnly signed JWT cookie."""
    if not settings.employee_auth_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Employee portal authentication is not configured.",
        )

    matched_user = authenticate_employee_credentials(
        payload.username, payload.password
    )
    if matched_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )

    token, expires_at = create_employee_jwt(matched_user)
    response.set_cookie(
        key=settings.employee_cookie_name,
        value=token,
        max_age=settings.jwt_expiry_minutes * 60,
        httponly=True,
        secure=settings.is_production,
        samesite=_resolved_cookie_samesite(),
        path="/",
    )

    return EmployeeSessionResponse(
        username=matched_user,
        role=settings.resolved_employee_role,
        authenticated=True,
        expiresAt=expires_at,
    )


@router.post(
    "/logout",
    response_model=LogoutResponse,
    summary="Invalidate the current employee session",
)
def employee_logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> LogoutResponse:
    """Revoke the current JWT server-side and clear the HttpOnly session cookie."""
    verify_csrf_origin(request)
    token = extract_token_from_request(request)
    revoke_token_if_valid(token, db)
    response.delete_cookie(
        key=settings.employee_cookie_name,
        path="/",
        httponly=True,
        secure=settings.is_production,
        samesite=_resolved_cookie_samesite(),
    )
    return LogoutResponse(status="ok", message="Logged out successfully.")


@router.get(
    "/me",
    response_model=EmployeeSessionResponse,
    summary="Return the currently authenticated employee session",
)
def employee_me(
    employee: Annotated[EmployeeIdentity, Depends(get_current_employee)],
) -> EmployeeSessionResponse:
    return EmployeeSessionResponse(
        username=employee.username,
        role=employee.role,
        authenticated=True,
        expiresAt=employee.expires_at,
    )


@router.get(
    "/dashboard",
    response_model=DashboardStatsResponse,
    summary="Return aggregate active registration and Google Sheets sync statistics",
)
def employee_dashboard(
    _employee: Annotated[EmployeeIdentity, Depends(get_current_employee)],
    db: Session = Depends(get_db),
) -> DashboardStatsResponse:
    cutoff_utc = (
        datetime.now(timezone.utc) - timedelta(days=RECENT_WINDOW_DAYS)
    ).replace(tzinfo=None)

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
        .filter(GoogleSheetsSyncRecord.sync_status == "pending")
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


def _xlsx_download_response(buffer: object, filename: str) -> StreamingResponse:
    return StreamingResponse(
        buffer,
        media_type=XLSX_MEDIA_TYPE,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.get(
    "/exports/buyers.xlsx",
    summary="Download active buyer registrations as an Excel workbook",
)
def export_buyers_excel(
    _employee: Annotated[EmployeeIdentity, Depends(get_current_employee)],
    db: Session = Depends(get_db),
) -> StreamingResponse:
    buyers = (
        db.query(BuyerRegistration)
        .filter(BuyerRegistration.is_deleted.is_(False))
        .order_by(BuyerRegistration.submitted_at.desc(), BuyerRegistration.id.desc())
        .all()
    )
    workbook_stream = build_buyers_workbook(buyers)
    return _xlsx_download_response(workbook_stream, "green-permits-buyers.xlsx")


@router.get(
    "/exports/sellers.xlsx",
    summary="Download active seller registrations as an Excel workbook",
)
def export_sellers_excel(
    _employee: Annotated[EmployeeIdentity, Depends(get_current_employee)],
    db: Session = Depends(get_db),
) -> StreamingResponse:
    sellers = (
        db.query(SellerRegistration)
        .filter(SellerRegistration.is_deleted.is_(False))
        .order_by(SellerRegistration.submitted_at.desc(), SellerRegistration.id.desc())
        .all()
    )
    workbook_stream = build_sellers_workbook(sellers)
    return _xlsx_download_response(workbook_stream, "green-permits-sellers.xlsx")


@router.get(
    "/exports/all.xlsx",
    summary="Download all active buyer and seller registrations in a two-tab Excel workbook",
)
def export_all_excel(
    _employee: Annotated[EmployeeIdentity, Depends(get_current_employee)],
    db: Session = Depends(get_db),
) -> StreamingResponse:
    buyers = (
        db.query(BuyerRegistration)
        .filter(BuyerRegistration.is_deleted.is_(False))
        .order_by(BuyerRegistration.submitted_at.desc(), BuyerRegistration.id.desc())
        .all()
    )
    sellers = (
        db.query(SellerRegistration)
        .filter(SellerRegistration.is_deleted.is_(False))
        .order_by(SellerRegistration.submitted_at.desc(), SellerRegistration.id.desc())
        .all()
    )
    workbook_stream = build_combined_workbook(buyers, sellers)
    return _xlsx_download_response(
        workbook_stream, "green-permits-all-registrations.xlsx"
    )
