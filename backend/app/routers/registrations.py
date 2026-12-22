import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.registration import (
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    SellerRegistration,
)
from app.schemas.registration import (
    BuyerRegistrationCreate,
    RegistrationResponse,
    SellerRegistrationCreate,
)
from app.services.google_sheets import sync_single_record
from app.services.rate_limit import enforce_registration_rate_limit

router = APIRouter(prefix="/api/registrations", tags=["Registrations"])


def _generate_registration_id(prefix: str) -> str:
    return f"GP-{prefix}-{uuid.uuid4().hex[:12].upper()}"


@router.post(
    "/buyers",
    response_model=RegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a buyer registration",
    dependencies=[Depends(enforce_registration_rate_limit)],
)
def create_buyer_registration(
    payload: BuyerRegistrationCreate,
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    """Validate, persist in SQLite, and trigger best-effort Google Sheets sync."""
    now = datetime.now(timezone.utc)
    registration_id = _generate_registration_id("BUY")

    record = BuyerRegistration(
        registration_id=registration_id,
        status="received",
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
        sync_status="pending",
        attempt_count=0,
    )

    try:
        db.add(record)
        db.add(sync_record)
        db.commit()
        db.refresh(record)
        db.refresh(sync_record)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save buyer registration.",
        ) from exc

    # SQLite is the source of truth; Google Sheets errors never fail the registration.
    sync_single_record(db, sync_record)

    return RegistrationResponse(
        registrationId=record.registration_id,
        registrationType="buyer",
        submittedAt=record.submitted_at,
        status=record.status,
    )


@router.post(
    "/sellers",
    response_model=RegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a seller registration",
    dependencies=[Depends(enforce_registration_rate_limit)],
)
def create_seller_registration(
    payload: SellerRegistrationCreate,
    db: Session = Depends(get_db),
) -> RegistrationResponse:
    """Validate, persist in SQLite, and trigger best-effort Google Sheets sync."""
    now = datetime.now(timezone.utc)
    registration_id = _generate_registration_id("SEL")

    record = SellerRegistration(
        registration_id=registration_id,
        status="received",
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
        sync_status="pending",
        attempt_count=0,
    )

    try:
        db.add(record)
        db.add(sync_record)
        db.commit()
        db.refresh(record)
        db.refresh(sync_record)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save seller registration.",
        ) from exc

    # SQLite is the source of truth; Google Sheets errors never fail the registration.
    sync_single_record(db, sync_record)

    return RegistrationResponse(
        registrationId=record.registration_id,
        registrationType="seller",
        submittedAt=record.submitted_at,
        status=record.status,
    )
