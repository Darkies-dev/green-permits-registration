import math
import re
from datetime import datetime
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

INDIAN_PHONE_PATTERN = re.compile(r"^(?:\+91|91|0)?[6-9]\d{9}$")
PIN_CODE_PATTERN = re.compile(r"^[1-9]\d{5}$")

BuyerBusinessType = Literal[
    "Manufacturer",
    "Packaging Company",
    "Recycling Business",
    "Trading Company",
    "Other",
]

SellerBusinessType = Literal[
    "Registered Recycler",
    "Waste Processor",
    "Manufacturer",
    "Material Aggregator / Trader",
    "Other",
]

MaterialCategory = Literal[
    "Recycled Plastics",
    "Paper & Cardboard",
    "Recovered Metals",
    "Recycled Glass",
    "Recycled Rubber",
    "Recovered Battery Materials",
    "Recycled Construction & Demolition Materials",
    "Other",
]

FrequencyOption = Literal["One-time", "Weekly", "Monthly", "Ongoing"]

IndianStateOrUT = Literal[
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chhattisgarh",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
    "Andaman and Nicobar Islands",
    "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Jammu and Kashmir",
    "Ladakh",
    "Lakshadweep",
    "Puducherry",
]


def _empty_to_none(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


def _require_min_length(value: str, label: str, min_length: int) -> str:
    stripped = value.strip()
    if len(stripped) < min_length:
        raise ValueError(f"{label} must be at least {min_length} characters.")
    return stripped


def _validate_indian_phone(value: str) -> str:
    stripped = value.strip()
    normalized = re.sub(r"[\s\-()]", "", stripped)
    if not INDIAN_PHONE_PATTERN.match(normalized):
        raise ValueError(
            "Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210 or 9876543210)."
        )
    return stripped


def _validate_optional_website(value: str | None) -> str | None:
    cleaned = _empty_to_none(value)
    if cleaned is None:
        return None
    candidate = cleaned if re.match(r"^https?://", cleaned, re.IGNORECASE) else f"https://{cleaned}"
    parsed = urlparse(candidate)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.netloc
        or "." not in parsed.netloc
        or len(parsed.netloc) < 4
    ):
        raise ValueError("Enter a valid website URL (e.g. https://www.company.in).")
    return cleaned


def _validate_positive_quantity(value: float, label: str) -> float:
    if not math.isfinite(value) or value <= 0 or value > 1_000_000_000:
        raise ValueError(
            f"{label} must be a positive number between 0 and 1,000,000,000."
        )
    return value


class RegistrationBaseRequest(BaseModel):
    """Shared request fields matching the Green Permits frontend form payloads."""

    model_config = ConfigDict(extra="ignore")

    # Section 1: Shared Company Fields
    companyName: str = Field(..., max_length=255)
    industrySector: str = Field(..., max_length=255)
    companyWebsite: str | None = Field(default=None, max_length=500)

    # Section 2: Contact Details
    contactName: str = Field(..., max_length=255)
    designation: str | None = Field(default=None, max_length=255)
    businessEmail: EmailStr = Field(..., max_length=255)
    phoneNumber: str = Field(..., max_length=32)
    alternatePhoneNumber: str | None = Field(default=None, max_length=32)

    # Section 3: Shared Material Fields
    materialCategories: list[MaterialCategory] = Field(..., min_length=1, max_length=8)
    otherMaterialDetails: str | None = Field(default=None, max_length=300)
    materialSpecifications: str = Field(..., max_length=2000)
    unit: Literal["Tonnes per Month"] = "Tonnes per Month"

    # Section 4: Shared Location & Additional Fields
    state: IndianStateOrUT
    city: str = Field(..., max_length=150)
    pinCode: str = Field(..., max_length=6)
    additionalInformation: str | None = Field(default=None, max_length=2000)

    @field_validator("companyName")
    @classmethod
    def validate_company_name(cls, value: str) -> str:
        return _require_min_length(value, "Company / Organisation Name", 2)

    @field_validator("industrySector")
    @classmethod
    def validate_industry_sector(cls, value: str) -> str:
        return _require_min_length(value, "Industry / Sector", 2)

    @field_validator("companyWebsite")
    @classmethod
    def validate_company_website(cls, value: str | None) -> str | None:
        return _validate_optional_website(value)

    @field_validator("contactName")
    @classmethod
    def validate_contact_name(cls, value: str) -> str:
        return _require_min_length(value, "Contact Person Name", 2)

    @field_validator("designation", "additionalInformation", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        return _empty_to_none(value)

    @field_validator("businessEmail", mode="before")
    @classmethod
    def strip_email(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value

    @field_validator("phoneNumber")
    @classmethod
    def validate_phone_number(cls, value: str) -> str:
        return _validate_indian_phone(value)

    @field_validator("alternatePhoneNumber")
    @classmethod
    def validate_alternate_phone(cls, value: str | None) -> str | None:
        cleaned = _empty_to_none(value)
        if cleaned is None:
            return None
        return _validate_indian_phone(cleaned)

    @field_validator("materialCategories")
    @classmethod
    def deduplicate_categories(
        cls, categories: list[MaterialCategory]
    ) -> list[MaterialCategory]:
        seen: set[MaterialCategory] = set()
        unique: list[MaterialCategory] = []
        for category in categories:
            if category not in seen:
                seen.add(category)
                unique.append(category)
        if not unique:
            raise ValueError("Select at least one material category.")
        return unique

    @field_validator("otherMaterialDetails", mode="before")
    @classmethod
    def normalize_other_material(cls, value: str | None) -> str | None:
        return _empty_to_none(value)

    @field_validator("materialSpecifications")
    @classmethod
    def validate_specifications(cls, value: str) -> str:
        return _require_min_length(value, "Material Specifications / Grade", 3)

    @field_validator("city")
    @classmethod
    def validate_city(cls, value: str) -> str:
        return _require_min_length(value, "City", 2)

    @field_validator("pinCode")
    @classmethod
    def validate_pin_code(cls, value: str) -> str:
        stripped = value.strip()
        if not PIN_CODE_PATTERN.match(stripped):
            raise ValueError("Enter a valid 6-digit Indian PIN code (e.g. 411001).")
        return stripped

    @model_validator(mode="after")
    def validate_other_material_conditional(self) -> "RegistrationBaseRequest":
        if "Other" in self.materialCategories:
            if not self.otherMaterialDetails or len(self.otherMaterialDetails) < 2:
                raise ValueError(
                    "Please specify the other recycled material (at least 2 characters)."
                )
        else:
            self.otherMaterialDetails = None
        return self


class BuyerRegistrationCreate(RegistrationBaseRequest):
    """Request schema matching BuyerRegistrationFormData."""

    businessType: BuyerBusinessType
    requiredQuantity: float
    purchaseFrequency: FrequencyOption
    targetPriceRange: str | None = Field(default=None, max_length=255)
    additionalMaterialRequirements: str | None = Field(default=None, max_length=2000)
    deliveryAddress: str = Field(..., max_length=1000)

    @field_validator("requiredQuantity")
    @classmethod
    def validate_required_quantity(cls, value: float) -> float:
        return _validate_positive_quantity(value, "Required Quantity")

    @field_validator(
        "targetPriceRange", "additionalMaterialRequirements", mode="before"
    )
    @classmethod
    def normalize_buyer_optional(cls, value: str | None) -> str | None:
        return _empty_to_none(value)

    @field_validator("deliveryAddress")
    @classmethod
    def validate_delivery_address(cls, value: str) -> str:
        return _require_min_length(value, "Delivery Location / Address", 5)


class SellerRegistrationCreate(RegistrationBaseRequest):
    """Request schema matching SellerRegistrationFormData."""

    businessType: SellerBusinessType
    otherBusinessType: str | None = Field(default=None, max_length=255)
    availableQuantity: float
    minimumOrderQuantity: float
    supplyFrequency: FrequencyOption
    indicativePrice: str | None = Field(default=None, max_length=255)
    certifications: str | None = Field(default=None, max_length=2000)
    additionalMaterialInfo: str | None = Field(default=None, max_length=2000)
    facilityAddress: str = Field(..., max_length=1000)

    @field_validator("otherBusinessType", mode="before")
    @classmethod
    def normalize_other_business_type(cls, value: str | None) -> str | None:
        return _empty_to_none(value)

    @field_validator("availableQuantity")
    @classmethod
    def validate_available_quantity(cls, value: float) -> float:
        return _validate_positive_quantity(value, "Available Quantity")

    @field_validator("minimumOrderQuantity")
    @classmethod
    def validate_minimum_order_quantity(cls, value: float) -> float:
        return _validate_positive_quantity(value, "Minimum Order Quantity")

    @field_validator(
        "indicativePrice",
        "certifications",
        "additionalMaterialInfo",
        mode="before",
    )
    @classmethod
    def normalize_seller_optional(cls, value: str | None) -> str | None:
        return _empty_to_none(value)

    @field_validator("facilityAddress")
    @classmethod
    def validate_facility_address(cls, value: str) -> str:
        return _require_min_length(value, "Facility / Warehouse Address", 5)

    @model_validator(mode="after")
    def validate_other_business_type_conditional(self) -> "SellerRegistrationCreate":
        if self.businessType == "Other":
            if not self.otherBusinessType or len(self.otherBusinessType) < 2:
                raise ValueError(
                    "Please specify your business type (at least 2 characters)."
                )
        else:
            self.otherBusinessType = None
        return self


class RegistrationResponse(BaseModel):
    """Minimal confirmation payload returned after persisting a registration."""

    registrationId: str
    registrationType: Literal["buyer", "seller"]
    submittedAt: datetime
    status: str
