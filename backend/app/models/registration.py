from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class RegistrationCommonMixin:
    """Shared server-generated metadata and soft-delete columns for registrations."""

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    registration_id: Mapped[str] = mapped_column(
        String(32), unique=True, index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="received"
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    is_deleted: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, index=True
    )
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    deleted_by: Mapped[str | None] = mapped_column(
        String(150), nullable=True
    )


class BuyerRegistration(RegistrationCommonMixin, Base):
    """Database model storing submitted buyer procurement registrations."""

    __tablename__ = "buyer_registrations"

    # Section 1: Company Details
    company_name: Mapped[str] = mapped_column(String(255), nullable=False)
    business_type: Mapped[str] = mapped_column(String(100), nullable=False)
    industry_sector: Mapped[str] = mapped_column(String(255), nullable=False)
    company_website: Mapped[str | None] = mapped_column(String(500), nullable=True)

    # Section 2: Contact Details
    contact_name: Mapped[str] = mapped_column(String(255), nullable=False)
    designation: Mapped[str | None] = mapped_column(String(255), nullable=True)
    business_email: Mapped[str] = mapped_column(String(255), nullable=False)
    phone_number: Mapped[str] = mapped_column(String(32), nullable=False)
    alternate_phone_number: Mapped[str | None] = mapped_column(
        String(32), nullable=True
    )

    # Section 3: Procurement Requirements
    material_categories: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    other_material_details: Mapped[str | None] = mapped_column(Text, nullable=True)
    material_specifications: Mapped[str] = mapped_column(Text, nullable=False)
    required_quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(64), nullable=False)
    purchase_frequency: Mapped[str] = mapped_column(String(64), nullable=False)
    target_price_range: Mapped[str | None] = mapped_column(String(255), nullable=True)
    additional_material_requirements: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )

    # Section 4: Location & Additional Information
    state: Mapped[str] = mapped_column(String(100), nullable=False)
    city: Mapped[str] = mapped_column(String(150), nullable=False)
    pin_code: Mapped[str] = mapped_column(String(6), nullable=False)
    delivery_address: Mapped[str] = mapped_column(Text, nullable=False)
    additional_information: Mapped[str | None] = mapped_column(Text, nullable=True)


class SellerRegistration(RegistrationCommonMixin, Base):
    """Database model storing submitted seller material availability registrations."""

    __tablename__ = "seller_registrations"

    # Section 1: Company Details
    company_name: Mapped[str] = mapped_column(String(255), nullable=False)
    business_type: Mapped[str] = mapped_column(String(100), nullable=False)
    other_business_type: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )
    industry_sector: Mapped[str] = mapped_column(String(255), nullable=False)
    company_website: Mapped[str | None] = mapped_column(String(500), nullable=True)

    # Section 2: Contact Details
    contact_name: Mapped[str] = mapped_column(String(255), nullable=False)
    designation: Mapped[str | None] = mapped_column(String(255), nullable=True)
    business_email: Mapped[str] = mapped_column(String(255), nullable=False)
    phone_number: Mapped[str] = mapped_column(String(32), nullable=False)
    alternate_phone_number: Mapped[str | None] = mapped_column(
        String(32), nullable=True
    )

    # Section 3: Material Availability
    material_categories: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    other_material_details: Mapped[str | None] = mapped_column(Text, nullable=True)
    material_specifications: Mapped[str] = mapped_column(Text, nullable=False)
    available_quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(64), nullable=False)
    minimum_order_quantity: Mapped[float] = mapped_column(Float, nullable=False)
    supply_frequency: Mapped[str] = mapped_column(String(64), nullable=False)
    indicative_price: Mapped[str | None] = mapped_column(String(255), nullable=True)
    certifications: Mapped[str | None] = mapped_column(Text, nullable=True)
    additional_material_info: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Section 4: Location & Additional Information
    state: Mapped[str] = mapped_column(String(100), nullable=False)
    city: Mapped[str] = mapped_column(String(150), nullable=False)
    pin_code: Mapped[str] = mapped_column(String(6), nullable=False)
    facility_address: Mapped[str] = mapped_column(Text, nullable=False)
    additional_information: Mapped[str | None] = mapped_column(Text, nullable=True)


class GoogleSheetsSyncRecord(Base):
    """Tracks Google Sheets synchronisation status and operation separately from registration status."""

    __tablename__ = "google_sheets_sync_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    registration_id: Mapped[str] = mapped_column(
        String(32), unique=True, index=True, nullable=False
    )
    registration_type: Mapped[str] = mapped_column(String(16), nullable=False)
    operation: Mapped[str] = mapped_column(
        String(16), nullable=False, default="upsert"
    )
    sync_status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="pending", index=True
    )
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_attempt_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    synced_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


class RevokedEmployeeToken(Base):
    """Tracks logged-out employee JWT IDs until expiry to invalidate sessions server-side."""

    __tablename__ = "revoked_employee_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    jti: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )


class AdminAuditLog(Base):
    """Non-PII audit trail for administrative registration and reconciliation actions."""

    __tablename__ = "admin_audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    admin_username: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    registration_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    registration_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
