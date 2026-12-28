from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.registration import (
    BuyerRegistrationCreate,
    RegistrationResponse,
    SellerRegistrationCreate,
)
from app.services.rate_limit import enforce_registration_rate_limit
from app.services.registration_service import register_buyer, register_seller

router = APIRouter(prefix="/registrations", tags=["Registrations"])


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
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> RegistrationResponse:
    """Validate, persist in SQLite/PostgreSQL, and queue Google Sheets sync."""
    return register_buyer(db, payload, idempotency_key=idempotency_key)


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
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> RegistrationResponse:
    """Validate, persist in SQLite/PostgreSQL, and queue Google Sheets sync."""
    return register_seller(db, payload, idempotency_key=idempotency_key)
