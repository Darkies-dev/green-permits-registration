from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

RegistrationType = Literal["buyer", "seller"]


class AdminRegistrationSummary(BaseModel):
    """Summary row for the admin Registration Management table."""

    registrationId: str
    registrationType: RegistrationType
    status: str
    submittedAt: datetime
    companyName: str
    contactName: str
    materialCategories: list[str]
    city: str
    state: str
    isDeleted: bool
    deletedAt: datetime | None = None
    deletedBy: str | None = None
    syncStatus: str | None = None
    syncOperation: str | None = None


class AdminRegistrationListResponse(BaseModel):
    """Paginated registration list response for administrators."""

    items: list[AdminRegistrationSummary]
    total: int
    page: int
    pageSize: int
    totalPages: int


class AdminBuyerDetailResponse(BaseModel):
    """Full buyer registration record using exact frontend form field names."""

    registrationId: str
    registrationType: Literal["buyer"]
    status: str
    submittedAt: datetime
    isDeleted: bool
    deletedAt: datetime | None = None
    deletedBy: str | None = None
    syncStatus: str | None = None

    companyName: str
    businessType: str
    industrySector: str
    companyWebsite: str | None = None
    contactName: str
    designation: str | None = None
    businessEmail: str
    phoneNumber: str
    alternatePhoneNumber: str | None = None
    materialCategories: list[str]
    otherMaterialDetails: str | None = None
    materialSpecifications: str
    requiredQuantity: float
    unit: str
    purchaseFrequency: str
    targetPriceRange: str | None = None
    additionalMaterialRequirements: str | None = None
    state: str
    city: str
    pinCode: str
    deliveryAddress: str
    additionalInformation: str | None = None


class AdminSellerDetailResponse(BaseModel):
    """Full seller registration record using exact frontend form field names."""

    registrationId: str
    registrationType: Literal["seller"]
    status: str
    submittedAt: datetime
    isDeleted: bool
    deletedAt: datetime | None = None
    deletedBy: str | None = None
    syncStatus: str | None = None

    companyName: str
    businessType: str
    otherBusinessType: str | None = None
    industrySector: str
    companyWebsite: str | None = None
    contactName: str
    designation: str | None = None
    businessEmail: str
    phoneNumber: str
    alternatePhoneNumber: str | None = None
    materialCategories: list[str]
    otherMaterialDetails: str | None = None
    materialSpecifications: str
    availableQuantity: float
    unit: str
    minimumOrderQuantity: float
    supplyFrequency: str
    indicativePrice: str | None = None
    certifications: str | None = None
    additionalMaterialInfo: str | None = None
    state: str
    city: str
    pinCode: str
    facilityAddress: str
    additionalInformation: str | None = None


class AdminMutationResponse(BaseModel):
    """Confirmation returned after editing, archiving, or restoring a registration."""

    registrationId: str
    registrationType: RegistrationType
    action: Literal["edited", "archived", "restored"]
    isDeleted: bool
    syncStatus: str
    message: str


class ReconciliationMismatchItem(BaseModel):
    """Active SQLite/PostgreSQL registration missing from its Google Sheets tab."""

    registrationId: str
    registrationType: RegistrationType
    companyName: str
    contactName: str
    city: str
    state: str
    submittedAt: datetime
    syncStatus: str | None = None


class ReconciliationPreviewResponse(BaseModel):
    """Read-only comparison between active DB rows and Google Sheets tabs."""

    checkedAt: datetime
    activeBuyerCount: int
    activeSellerCount: int
    sheetBuyerCount: int
    sheetSellerCount: int
    mismatches: list[ReconciliationMismatchItem]


class ReconciliationArchiveTarget(BaseModel):
    registrationType: RegistrationType
    registrationId: str = Field(..., min_length=3, max_length=32)


class ReconciliationArchiveRequest(BaseModel):
    items: list[ReconciliationArchiveTarget] = Field(..., min_length=1, max_length=100)


class ReconciliationArchiveResponse(BaseModel):
    archivedIds: list[str]
    skippedIds: list[str]
    message: str


class AdminAuditLogItem(BaseModel):
    id: int
    adminUsername: str
    action: str
    registrationId: str | None = None
    registrationType: str | None = None
    details: str | None = None
    createdAt: datetime


class AdminAuditLogListResponse(BaseModel):
    items: list[AdminAuditLogItem]
    total: int
    page: int
    pageSize: int
    totalPages: int
