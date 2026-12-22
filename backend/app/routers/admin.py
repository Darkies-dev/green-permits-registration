from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, status
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import String, cast, func, or_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.registration import (
    AdminAuditLog,
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    SellerRegistration,
)
from app.schemas.admin import (
    AdminBuyerDetailResponse,
    AdminMutationResponse,
    AdminRegistrationListResponse,
    AdminRegistrationSummary,
    AdminSellerDetailResponse,
    ReconciliationArchiveRequest,
    ReconciliationArchiveResponse,
    ReconciliationMismatchItem,
    ReconciliationPreviewResponse,
    RegistrationType,
)
from app.schemas.registration import BuyerRegistrationCreate, SellerRegistrationCreate
from app.services.auth import EmployeeIdentity, require_admin, verify_csrf_origin
from app.services.google_sheets import (
    BUYERS_SHEET_NAME,
    SELLERS_SHEET_NAME,
    GoogleSheetsService,
    sync_single_record,
)

router = APIRouter(prefix="/api/admin", tags=["Admin Registration Management"])


def _get_model_for_type(reg_type: RegistrationType):
    return BuyerRegistration if reg_type == "buyer" else SellerRegistration


def _record_audit_log(
    db: Session,
    admin_username: str,
    action: str,
    registration_id: str | None = None,
    registration_type: str | None = None,
    details: str | None = None,
) -> None:
    """Append a non-PII admin audit log entry inside the active transaction."""
    db.add(
        AdminAuditLog(
            admin_username=admin_username,
            action=action,
            registration_id=registration_id,
            registration_type=registration_type,
            details=details,
        )
    )


def _upsert_sync_tracking_record(
    db: Session,
    registration_id: str,
    registration_type: RegistrationType,
    operation: Literal["upsert", "delete"],
) -> GoogleSheetsSyncRecord:
    sync_record = (
        db.query(GoogleSheetsSyncRecord)
        .filter(GoogleSheetsSyncRecord.registration_id == registration_id)
        .first()
    )
    if sync_record is None:
        sync_record = GoogleSheetsSyncRecord(
            registration_id=registration_id,
            registration_type=registration_type,
            operation=operation,
            sync_status="pending",
            attempt_count=0,
        )
        db.add(sync_record)
    else:
        sync_record.registration_type = registration_type
        sync_record.operation = operation
        sync_record.sync_status = "pending"
        sync_record.last_error = None
    return sync_record


def _to_buyer_detail(
    record: BuyerRegistration, sync_record: GoogleSheetsSyncRecord | None
) -> AdminBuyerDetailResponse:
    return AdminBuyerDetailResponse(
        registrationId=record.registration_id,
        registrationType="buyer",
        status=record.status,
        submittedAt=record.submitted_at,
        isDeleted=record.is_deleted,
        deletedAt=record.deleted_at,
        deletedBy=record.deleted_by,
        syncStatus=sync_record.sync_status if sync_record else None,
        companyName=record.company_name,
        businessType=record.business_type,
        industrySector=record.industry_sector,
        companyWebsite=record.company_website,
        contactName=record.contact_name,
        designation=record.designation,
        businessEmail=record.business_email,
        phoneNumber=record.phone_number,
        alternatePhoneNumber=record.alternate_phone_number,
        materialCategories=list(record.material_categories),
        otherMaterialDetails=record.other_material_details,
        materialSpecifications=record.material_specifications,
        requiredQuantity=record.required_quantity,
        unit=record.unit,
        purchaseFrequency=record.purchase_frequency,
        targetPriceRange=record.target_price_range,
        additionalMaterialRequirements=record.additional_material_requirements,
        state=record.state,
        city=record.city,
        pinCode=record.pin_code,
        deliveryAddress=record.delivery_address,
        additionalInformation=record.additional_information,
    )


def _to_seller_detail(
    record: SellerRegistration, sync_record: GoogleSheetsSyncRecord | None
) -> AdminSellerDetailResponse:
    return AdminSellerDetailResponse(
        registrationId=record.registration_id,
        registrationType="seller",
        status=record.status,
        submittedAt=record.submitted_at,
        isDeleted=record.is_deleted,
        deletedAt=record.deleted_at,
        deletedBy=record.deleted_by,
        syncStatus=sync_record.sync_status if sync_record else None,
        companyName=record.company_name,
        businessType=record.business_type,
        otherBusinessType=record.other_business_type,
        industrySector=record.industry_sector,
        companyWebsite=record.company_website,
        contactName=record.contact_name,
        designation=record.designation,
        businessEmail=record.business_email,
        phoneNumber=record.phone_number,
        alternatePhoneNumber=record.alternate_phone_number,
        materialCategories=list(record.material_categories),
        otherMaterialDetails=record.other_material_details,
        materialSpecifications=record.material_specifications,
        availableQuantity=record.available_quantity,
        unit=record.unit,
        minimumOrderQuantity=record.minimum_order_quantity,
        supplyFrequency=record.supply_frequency,
        indicativePrice=record.indicative_price,
        certifications=record.certifications,
        additionalMaterialInfo=record.additional_material_info,
        state=record.state,
        city=record.city,
        pinCode=record.pin_code,
        facilityAddress=record.facility_address,
        additionalInformation=record.additional_information,
    )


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
    model = _get_model_for_type(type)
    query = db.query(model)

    if archived_only:
        query = query.filter(model.is_deleted.is_(True))
    elif not include_archived:
        query = query.filter(model.is_deleted.is_(False))

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                model.registration_id.ilike(pattern),
                model.company_name.ilike(pattern),
                cast(model.contact_name, String).ilike(pattern),
            )
        )

    total = query.with_entities(func.count(model.id)).scalar() or 0
    total_pages = max(1, math.ceil(total / page_size))
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size

    rows = (
        query.order_by(model.submitted_at.desc(), model.id.desc())
        .offset(offset)
        .limit(page_size)
        .all()
    )

    reg_ids = [row.registration_id for row in rows]
    sync_map: dict[str, GoogleSheetsSyncRecord] = {}
    if reg_ids:
        sync_rows = (
            db.query(GoogleSheetsSyncRecord)
            .filter(GoogleSheetsSyncRecord.registration_id.in_(reg_ids))
            .all()
        )
        sync_map = {s.registration_id: s for s in sync_rows}

    items = [
        AdminRegistrationSummary(
            registrationId=row.registration_id,
            registrationType=type,
            status=row.status,
            submittedAt=row.submitted_at,
            companyName=row.company_name,
            contactName=row.contact_name,
            materialCategories=list(row.material_categories),
            city=row.city,
            state=row.state,
            isDeleted=row.is_deleted,
            deletedAt=row.deleted_at,
            deletedBy=row.deleted_by,
            syncStatus=sync_map[row.registration_id].sync_status
            if row.registration_id in sync_map
            else None,
            syncOperation=sync_map[row.registration_id].operation
            if row.registration_id in sync_map
            else None,
        )
        for row in rows
    ]

    return AdminRegistrationListResponse(
        items=items,
        total=total,
        page=safe_page,
        pageSize=page_size,
        totalPages=total_pages,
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
    model = _get_model_for_type(registration_type)
    record = db.query(model).filter(model.registration_id == registration_id).first()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registration not found.",
        )

    sync_record = (
        db.query(GoogleSheetsSyncRecord)
        .filter(GoogleSheetsSyncRecord.registration_id == registration_id)
        .first()
    )
    if registration_type == "buyer":
        return _to_buyer_detail(record, sync_record)  # type: ignore[arg-type]
    return _to_seller_detail(record, sync_record)  # type: ignore[arg-type]


@router.put(
    "/registrations/{registration_type}/{registration_id}",
    response_model=AdminMutationResponse,
    summary="Edit a buyer or seller registration and sync updates to Google Sheets",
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
    model = _get_model_for_type(registration_type)
    record = db.query(model).filter(model.registration_id == registration_id).first()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registration not found.",
        )

    if registration_type == "buyer":
        try:
            validated = BuyerRegistrationCreate.model_validate(payload)
        except ValidationError as exc:
            raise RequestValidationError(exc.errors()) from exc
        assert isinstance(record, BuyerRegistration)
        record.company_name = validated.companyName
        record.business_type = validated.businessType
        record.industry_sector = validated.industrySector
        record.company_website = validated.companyWebsite
        record.contact_name = validated.contactName
        record.designation = validated.designation
        record.business_email = str(validated.businessEmail)
        record.phone_number = validated.phoneNumber
        record.alternate_phone_number = validated.alternatePhoneNumber
        record.material_categories = list(validated.materialCategories)
        record.other_material_details = validated.otherMaterialDetails
        record.material_specifications = validated.materialSpecifications
        record.required_quantity = validated.requiredQuantity
        record.unit = validated.unit
        record.purchase_frequency = validated.purchaseFrequency
        record.target_price_range = validated.targetPriceRange
        record.additional_material_requirements = validated.additionalMaterialRequirements
        record.state = validated.state
        record.city = validated.city
        record.pin_code = validated.pinCode
        record.delivery_address = validated.deliveryAddress
        record.additional_information = validated.additionalInformation
    else:
        try:
            validated = SellerRegistrationCreate.model_validate(payload)
        except ValidationError as exc:
            raise RequestValidationError(exc.errors()) from exc
        assert isinstance(record, SellerRegistration)
        record.company_name = validated.companyName
        record.business_type = validated.businessType
        record.other_business_type = validated.otherBusinessType
        record.industry_sector = validated.industrySector
        record.company_website = validated.companyWebsite
        record.contact_name = validated.contactName
        record.designation = validated.designation
        record.business_email = str(validated.businessEmail)
        record.phone_number = validated.phoneNumber
        record.alternate_phone_number = validated.alternatePhoneNumber
        record.material_categories = list(validated.materialCategories)
        record.other_material_details = validated.otherMaterialDetails
        record.material_specifications = validated.materialSpecifications
        record.available_quantity = validated.availableQuantity
        record.unit = validated.unit
        record.minimum_order_quantity = validated.minimumOrderQuantity
        record.supply_frequency = validated.supplyFrequency
        record.indicative_price = validated.indicativePrice
        record.certifications = validated.certifications
        record.additional_material_info = validated.additionalMaterialInfo
        record.state = validated.state
        record.city = validated.city
        record.pin_code = validated.pinCode
        record.facility_address = validated.facilityAddress
        record.additional_information = validated.additionalInformation

    sync_op: Literal["upsert", "delete"] = "delete" if record.is_deleted else "upsert"
    sync_record = _upsert_sync_tracking_record(
        db, registration_id, registration_type, operation=sync_op
    )
    _record_audit_log(
        db,
        admin_username=admin.username,
        action="registration_edited",
        registration_id=registration_id,
        registration_type=registration_type,
        details=f"archived={record.is_deleted}",
    )

    try:
        db.commit()
        db.refresh(record)
        db.refresh(sync_record)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update registration in database.",
        ) from exc

    sync_single_record(db, sync_record)

    return AdminMutationResponse(
        registrationId=record.registration_id,
        registrationType=registration_type,
        action="edited",
        isDeleted=record.is_deleted,
        syncStatus=sync_record.sync_status,
        message="Registration updated in SQLite.",
    )


def _archive_single_record(
    db: Session,
    registration_type: RegistrationType,
    registration_id: str,
    admin_username: str,
    audit_action: str = "registration_archived",
) -> tuple[bool, GoogleSheetsSyncRecord]:
    model = _get_model_for_type(registration_type)
    record = db.query(model).filter(model.registration_id == registration_id).first()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registration not found.",
        )

    now = datetime.now(timezone.utc)
    if not record.is_deleted:
        record.is_deleted = True
        record.deleted_at = now
        record.deleted_by = admin_username

    sync_record = _upsert_sync_tracking_record(
        db, registration_id, registration_type, operation="delete"
    )
    _record_audit_log(
        db,
        admin_username=admin_username,
        action=audit_action,
        registration_id=registration_id,
        registration_type=registration_type,
    )
    return True, sync_record


@router.delete(
    "/registrations/{registration_type}/{registration_id}",
    response_model=AdminMutationResponse,
    summary="Archive (soft delete) a registration and remove its row from Google Sheets",
)
def archive_admin_registration(
    request: Request,
    registration_type: RegistrationType,
    registration_id: str,
    admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> AdminMutationResponse:
    verify_csrf_origin(request)
    _, sync_record = _archive_single_record(
        db,
        registration_type=registration_type,
        registration_id=registration_id,
        admin_username=admin.username,
    )

    try:
        db.commit()
        db.refresh(sync_record)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to archive registration in database.",
        ) from exc

    sync_single_record(db, sync_record)

    return AdminMutationResponse(
        registrationId=registration_id,
        registrationType=registration_type,
        action="archived",
        isDeleted=True,
        syncStatus=sync_record.sync_status,
        message="Registration archived in SQLite.",
    )


@router.post(
    "/registrations/{registration_type}/{registration_id}/restore",
    response_model=AdminMutationResponse,
    summary="Restore an archived registration and re-sync it to Google Sheets",
)
def restore_admin_registration(
    request: Request,
    registration_type: RegistrationType,
    registration_id: str,
    admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> AdminMutationResponse:
    verify_csrf_origin(request)
    model = _get_model_for_type(registration_type)
    record = db.query(model).filter(model.registration_id == registration_id).first()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registration not found.",
        )

    if record.is_deleted:
        record.is_deleted = False
        record.deleted_at = None
        record.deleted_by = None

    sync_record = _upsert_sync_tracking_record(
        db, registration_id, registration_type, operation="upsert"
    )
    _record_audit_log(
        db,
        admin_username=admin.username,
        action="registration_restored",
        registration_id=registration_id,
        registration_type=registration_type,
    )

    try:
        db.commit()
        db.refresh(record)
        db.refresh(sync_record)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to restore registration in database.",
        ) from exc

    sync_single_record(db, sync_record)

    return AdminMutationResponse(
        registrationId=record.registration_id,
        registrationType=registration_type,
        action="restored",
        isDeleted=False,
        syncStatus=sync_record.sync_status,
        message="Registration restored in SQLite.",
    )


@router.get(
    "/reconciliation/sheets",
    response_model=ReconciliationPreviewResponse,
    summary="Compare active SQLite registrations against Google Sheets without modifying data",
)
def preview_sheets_reconciliation(
    admin: Annotated[EmployeeIdentity, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> ReconciliationPreviewResponse:
    try:
        sheet_ids = GoogleSheetsService().list_sheet_registration_ids()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to reach Google Sheets for comparison. No records were modified.",
        ) from exc

    buyer_sheet_ids = sheet_ids.get(BUYERS_SHEET_NAME, set())
    seller_sheet_ids = sheet_ids.get(SELLERS_SHEET_NAME, set())

    active_buyers = (
        db.query(BuyerRegistration)
        .filter(BuyerRegistration.is_deleted.is_(False))
        .order_by(BuyerRegistration.submitted_at.desc())
        .all()
    )
    active_sellers = (
        db.query(SellerRegistration)
        .filter(SellerRegistration.is_deleted.is_(False))
        .order_by(SellerRegistration.submitted_at.desc())
        .all()
    )

    all_active_ids = [b.registration_id for b in active_buyers] + [
        s.registration_id for s in active_sellers
    ]
    sync_map: dict[str, str] = {}
    if all_active_ids:
        sync_rows = (
            db.query(GoogleSheetsSyncRecord)
            .filter(GoogleSheetsSyncRecord.registration_id.in_(all_active_ids))
            .all()
        )
        sync_map = {s.registration_id: s.sync_status for s in sync_rows}

    mismatches: list[ReconciliationMismatchItem] = []
    for b in active_buyers:
        if b.registration_id not in buyer_sheet_ids:
            mismatches.append(
                ReconciliationMismatchItem(
                    registrationId=b.registration_id,
                    registrationType="buyer",
                    companyName=b.company_name,
                    contactName=b.contact_name,
                    city=b.city,
                    state=b.state,
                    submittedAt=b.submitted_at,
                    syncStatus=sync_map.get(b.registration_id),
                )
            )
    for s in active_sellers:
        if s.registration_id not in seller_sheet_ids:
            mismatches.append(
                ReconciliationMismatchItem(
                    registrationId=s.registration_id,
                    registrationType="seller",
                    companyName=s.company_name,
                    contactName=s.contact_name,
                    city=s.city,
                    state=s.state,
                    submittedAt=s.submitted_at,
                    syncStatus=sync_map.get(s.registration_id),
                )
            )

    _record_audit_log(
        db,
        admin_username=admin.username,
        action="sheets_reconciliation_checked",
        details=f"mismatches={len(mismatches)}",
    )
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()

    return ReconciliationPreviewResponse(
        checkedAt=datetime.now(timezone.utc),
        activeBuyerCount=len(active_buyers),
        activeSellerCount=len(active_sellers),
        sheetBuyerCount=len(buyer_sheet_ids),
        sheetSellerCount=len(seller_sheet_ids),
        mismatches=mismatches,
    )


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

    archived_ids: list[str] = []
    skipped_ids: list[str] = []
    sync_records_to_process: list[GoogleSheetsSyncRecord] = []

    for item in payload.items:
        model = _get_model_for_type(item.registrationType)
        existing = (
            db.query(model)
            .filter(model.registration_id == item.registrationId)
            .first()
        )
        if existing is None:
            skipped_ids.append(item.registrationId)
            continue

        _, sync_record = _archive_single_record(
            db,
            registration_type=item.registrationType,
            registration_id=item.registrationId,
            admin_username=admin.username,
            audit_action="sheets_reconciliation_archived",
        )
        archived_ids.append(item.registrationId)
        sync_records_to_process.append(sync_record)

    try:
        db.commit()
        for sr in sync_records_to_process:
            db.refresh(sr)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to archive selected registrations.",
        ) from exc

    for sr in sync_records_to_process:
        sync_single_record(db, sr)

    return ReconciliationArchiveResponse(
        archivedIds=archived_ids,
        skippedIds=skipped_ids,
        message=f"Archived {len(archived_ids)} registration(s).",
    )
