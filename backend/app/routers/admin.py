from typing import Annotated

from fastapi import APIRouter, Body, Depends, Query, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.admin import (
    AdminAuditLogListResponse,
    AdminBuyerDetailResponse,
    AdminMutationResponse,
    AdminRegistrationListResponse,
    AdminSellerDetailResponse,
    ReconciliationArchiveRequest,
    ReconciliationArchiveResponse,
    ReconciliationPreviewResponse,
    RegistrationType,
)
from app.services.admin_service import (
    archive_reconciled_items,
    archive_registration,
    get_registration_detail,
    list_audit_logs,
    list_registrations,
    preview_reconciliation,
    restore_registration,
    update_registration,
)
from app.services.auth import EmployeeIdentity, require_admin, verify_csrf_origin

router = APIRouter(prefix="/admin", tags=["Admin Registration Management"])


@router.get(
    "/registrations",
    response_model=AdminRegistrationListResponse,
    summary="List buyer or seller registrations with search, pagination, and archive filters",
)
def list_admin_registrations(
    _admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    type: RegistrationType = Query(default="buyer"),
    search: str | None = Query(default=None, max_length=150),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    include_archived: bool = Query(default=False),
    archived_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> AdminRegistrationListResponse:
    return list_registrations(
        db=db,
        reg_type=type,
        search=search,
        page=page,
        page_size=page_size,
        include_archived=include_archived,
        archived_only=archived_only,
    )


@router.get(
    "/registrations/{registration_type}/{registration_id}",
    response_model=AdminBuyerDetailResponse | AdminSellerDetailResponse,
    summary="Fetch full details for a single buyer or seller registration",
)
def get_admin_registration_detail(
    registration_type: RegistrationType,
    registration_id: str,
    _admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> AdminBuyerDetailResponse | AdminSellerDetailResponse:
    return get_registration_detail(
        db=db, reg_type=registration_type, registration_id=registration_id
    )


@router.put(
    "/registrations/{registration_type}/{registration_id}",
    response_model=AdminMutationResponse,
    summary="Edit a buyer or seller registration and queue Google Sheets sync",
)
def update_admin_registration(
    request: Request,
    registration_type: RegistrationType,
    registration_id: str,
    admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    payload: dict = Body(...),
    db: Session = Depends(get_db),
) -> AdminMutationResponse:
    verify_csrf_origin(request)
    return update_registration(
        db=db,
        reg_type=registration_type,
        registration_id=registration_id,
        payload=payload,
        admin_username=admin.username,
    )


@router.delete(
    "/registrations/{registration_type}/{registration_id}",
    response_model=AdminMutationResponse,
    summary="Archive (soft delete) a registration and queue Google Sheets removal",
)
def archive_admin_registration(
    request: Request,
    registration_type: RegistrationType,
    registration_id: str,
    admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> AdminMutationResponse:
    verify_csrf_origin(request)
    return archive_registration(
        db=db,
        reg_type=registration_type,
        registration_id=registration_id,
        admin_username=admin.username,
    )


@router.post(
    "/registrations/{registration_type}/{registration_id}/restore",
    response_model=AdminMutationResponse,
    summary="Restore an archived registration and queue Google Sheets upsert",
)
def restore_admin_registration(
    request: Request,
    registration_type: RegistrationType,
    registration_id: str,
    admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> AdminMutationResponse:
    verify_csrf_origin(request)
    return restore_registration(
        db=db,
        reg_type=registration_type,
        registration_id=registration_id,
        admin_username=admin.username,
    )


@router.get(
    "/reconciliation/sheets",
    response_model=ReconciliationPreviewResponse,
    summary="Compare active DB registrations against Google Sheets without modifying data",
)
def preview_sheets_reconciliation(
    admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> ReconciliationPreviewResponse:
    return preview_reconciliation(db=db, admin_username=admin.username)


@router.post(
    "/reconciliation/archive",
    response_model=ReconciliationArchiveResponse,
    summary="Archive selected registrations identified as missing from Google Sheets",
)
def archive_reconciled_registrations(
    request: Request,
    payload: ReconciliationArchiveRequest,
    admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> ReconciliationArchiveResponse:
    verify_csrf_origin(request)
    return archive_reconciled_items(
        db=db, payload=payload, admin_username=admin.username
    )


@router.get(
    "/audit-logs",
    response_model=AdminAuditLogListResponse,
    summary="List paginated non-PII administrator audit logs",
)
def get_admin_audit_logs(
    _admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    action: str | None = Query(default=None, max_length=64),
    db: Session = Depends(get_db),
) -> AdminAuditLogListResponse:
    return list_audit_logs(db=db, page=page, page_size=page_size, action=action)
