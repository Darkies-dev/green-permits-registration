from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.core.metrics import metrics
from app.models.registration import (
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    IdempotencyRecord,
    SellerRegistration,
)
from app.schemas.registration import (
    BuyerRegistrationCreate,
    RegistrationResponse,
    SellerRegistrationCreate,
)
from app.services.google_sheets import sync_single_record


def _generate_registration_id(prefix: str) -> str:
    return f"GP-{prefix}-{uuid.uuid4().hex[:12].upper()}"


def _hash_payload(payload_dict: dict) -> str:
    canonical = json.dumps(payload_dict, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _lookup_idempotent_response(
    db: Session,
    endpoint: str,
    idempotency_key: str | None,
    request_hash: str,
) -> RegistrationResponse | None:
    if not idempotency_key:
        return None
    cleaned_key = idempotency_key.strip()
    if not cleaned_key:
        return None
    if len(cleaned_key) > 128:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Idempotency-Key header must be 128 characters or fewer.",
        )

    existing = (
        db.query(IdempotencyRecord)
        .filter(
            IdempotencyRecord.endpoint == endpoint,
            IdempotencyRecord.idempotency_key == cleaned_key,
        )
        .first()
    )
    if existing is None:
        return None

    if existing.request_hash != request_hash:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Idempotency-Key was already used with a different registration payload.",
        )

    metrics.increment("registrations_deduplicated")
    return RegistrationResponse(**existing.response_payload)


def register_buyer(
    db: Session,
    payload: BuyerRegistrationCreate,
    idempotency_key: str | None = None,
) -> RegistrationResponse:
    """Persist a buyer registration and outbox sync job in one atomic transaction."""
    endpoint = "registrations:buyers"
    request_hash = _hash_payload(payload.model_dump(mode="json"))

    cached = _lookup_idempotent_response(db, endpoint, idempotency_key, request_hash)
    if cached is not None:
        return cached

    now = datetime.now(timezone.utc)
    registration_id = _generate_registration_id("BUY")

    record = BuyerRegistration(
        registration_id=registration_id,
        status="received",
        version=1,
        submitted_at=now,
        company_name=payload.companyName,
        business_type=payload.businessType,
        industry_sector=payload.industrySector,
        company_website=payload.companyWebsite,
        contact_name=payload.contactName,
        designation=payload.designation,
        business_email=str(payload.businessEmail),
        phone_number=payload.phoneNumber,
        alternate_phone_number=payload.alternatePhoneNumber,
        material_categories=list(payload.materialCategories),
        other_material_details=payload.otherMaterialDetails,
        material_specifications=payload.materialSpecifications,
        required_quantity=payload.requiredQuantity,
        unit=payload.unit,
        purchase_frequency=payload.purchaseFrequency,
        target_price_range=payload.targetPriceRange,
        additional_material_requirements=payload.additionalMaterialRequirements,
        state=payload.state,
        city=payload.city,
        pin_code=payload.pinCode,
        delivery_address=payload.deliveryAddress,
        additional_information=payload.additionalInformation,
    )
    sync_record = GoogleSheetsSyncRecord(
        registration_id=registration_id,
        registration_type="buyer",
        operation="upsert",
        target_version=1,
        sync_status="pending",
        attempt_count=0,
        max_attempts=settings.worker_max_attempts,
    )
    response_obj = RegistrationResponse(
        registrationId=registration_id,
        registrationType="buyer",
        submittedAt=now,
        status="received",
    )

    try:
        db.add(record)
        db.add(sync_record)
        if idempotency_key and idempotency_key.strip():
            db.add(
                IdempotencyRecord(
                    endpoint=endpoint,
                    idempotency_key=idempotency_key.strip(),
                    request_hash=request_hash,
                    registration_id=registration_id,
                    registration_type="buyer",
                    response_payload=response_obj.model_dump(mode="json"),
                )
            )
        db.commit()
        db.refresh(record)
        db.refresh(sync_record)
    except IntegrityError as exc:
        db.rollback()
        if idempotency_key and idempotency_key.strip():
            replay = _lookup_idempotent_response(
                db, endpoint, idempotency_key, request_hash
            )
            if replay is not None:
                return replay
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save buyer registration.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save buyer registration.",
        ) from exc

    metrics.increment("registrations_created")

    if settings.sheets_sync_inline and settings.google_sheets_configured:
        sync_single_record(db, sync_record)

    return RegistrationResponse(
        registrationId=record.registration_id,
        registrationType="buyer",
        submittedAt=record.submitted_at,
        status=record.status,
    )


def register_seller(
    db: Session,
    payload: SellerRegistrationCreate,
    idempotency_key: str | None = None,
) -> RegistrationResponse:
    """Persist a seller registration and outbox sync job in one atomic transaction."""
    endpoint = "registrations:sellers"
    request_hash = _hash_payload(payload.model_dump(mode="json"))

    cached = _lookup_idempotent_response(db, endpoint, idempotency_key, request_hash)
    if cached is not None:
        return cached

    now = datetime.now(timezone.utc)
    registration_id = _generate_registration_id("SEL")

    record = SellerRegistration(
        registration_id=registration_id,
        status="received",
        version=1,
        submitted_at=now,
        company_name=payload.companyName,
        business_type=payload.businessType,
        other_business_type=payload.otherBusinessType,
        industry_sector=payload.industrySector,
        company_website=payload.companyWebsite,
        contact_name=payload.contactName,
        designation=payload.designation,
        business_email=str(payload.businessEmail),
        phone_number=payload.phoneNumber,
        alternate_phone_number=payload.alternatePhoneNumber,
        material_categories=list(payload.materialCategories),
        other_material_details=payload.otherMaterialDetails,
        material_specifications=payload.materialSpecifications,
        available_quantity=payload.availableQuantity,
        unit=payload.unit,
        minimum_order_quantity=payload.minimumOrderQuantity,
        supply_frequency=payload.supplyFrequency,
        indicative_price=payload.indicativePrice,
        certifications=payload.certifications,
        additional_material_info=payload.additionalMaterialInfo,
        state=payload.state,
        city=payload.city,
        pin_code=payload.pinCode,
        facility_address=payload.facilityAddress,
        additional_information=payload.additionalInformation,
    )
    sync_record = GoogleSheetsSyncRecord(
        registration_id=registration_id,
        registration_type="seller",
        operation="upsert",
        target_version=1,
        sync_status="pending",
        attempt_count=0,
        max_attempts=settings.worker_max_attempts,
    )
    response_obj = RegistrationResponse(
        registrationId=registration_id,
        registrationType="seller",
        submittedAt=now,
        status="received",
    )

    try:
        db.add(record)
        db.add(sync_record)
        if idempotency_key and idempotency_key.strip():
            db.add(
                IdempotencyRecord(
                    endpoint=endpoint,
                    idempotency_key=idempotency_key.strip(),
                    request_hash=request_hash,
                    registration_id=registration_id,
                    registration_type="seller",
                    response_payload=response_obj.model_dump(mode="json"),
                )
            )
        db.commit()
        db.refresh(record)
        db.refresh(sync_record)
    except IntegrityError as exc:
        db.rollback()
        if idempotency_key and idempotency_key.strip():
            replay = _lookup_idempotent_response(
                db, endpoint, idempotency_key, request_hash
            )
            if replay is not None:
                return replay
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save seller registration.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save seller registration.",
        ) from exc

    metrics.increment("registrations_created")

    if settings.sheets_sync_inline and settings.google_sheets_configured:
        sync_single_record(db, sync_record)

    return RegistrationResponse(
        registrationId=record.registration_id,
        registrationType="seller",
        submittedAt=record.submitted_at,
        status=record.status,
    )
