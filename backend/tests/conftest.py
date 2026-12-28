from __future__ import annotations

import os
import shutil
import tempfile
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

# Configure isolated test environment BEFORE importing app modules.
_TEST_TMP_DIR = Path(tempfile.mkdtemp(prefix="gp_pytest_"))
_TEST_DB_PATH = _TEST_TMP_DIR / "test_greenpermits.db"

os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_POSTGRES_URL", f"sqlite:///{_TEST_DB_PATH.as_posix()}"
)
os.environ["FRONTEND_ORIGIN"] = "http://localhost:5173"
os.environ["AUTO_CREATE_TABLES"] = "true"
os.environ["GOOGLE_SHEETS_ENABLED"] = "false"
os.environ["SHEETS_SYNC_INLINE"] = "false"
os.environ["EMPLOYEE_USERNAME"] = "testadmin"
os.environ["EMPLOYEE_PASSWORD"] = "StrongTestPassword123!"
os.environ["EMPLOYEE_ROLE"] = "admin"
os.environ["JWT_SECRET_KEY"] = "pytest_secret_key_that_is_over_32_characters_long"
os.environ["JWT_EXPIRY_MINUTES"] = "30"
os.environ["REDIS_URL"] = os.environ.get("TEST_REDIS_URL", "")
os.environ["LOGIN_RATE_LIMIT_MAX_ATTEMPTS"] = "25"
os.environ["REGISTRATION_RATE_LIMIT_MAX_ATTEMPTS"] = "50"
os.environ["LOG_FORMAT"] = "json"

from app.config import settings  # noqa: E402
from app.core.metrics import metrics  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.registration import (  # noqa: E402
    AdminAuditLog,
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    IdempotencyRecord,
    RevokedEmployeeToken,
    SellerRegistration,
    WorkerHeartbeat,
)
from app.services.rate_limit import rate_limiter  # noqa: E402

Base.metadata.create_all(bind=engine)


@pytest.fixture(autouse=True)
def clean_test_state() -> Generator[None, None, None]:
    """Reset tables, rate limiter, metrics, and mutable settings between tests."""
    with SessionLocal() as db:
        for model in (
            IdempotencyRecord,
            AdminAuditLog,
            GoogleSheetsSyncRecord,
            RevokedEmployeeToken,
            WorkerHeartbeat,
            BuyerRegistration,
            SellerRegistration,
        ):
            db.execute(delete(model))
        db.commit()

    rate_limiter.reset()
    if settings.redis_configured:
        from app.services.redis_client import get_redis_client

        redis_client = get_redis_client()
        if redis_client is not None:
            for key in redis_client.scan_iter(
                match=f"{settings.redis_key_prefix}:ratelimit:*"
            ):
                redis_client.delete(key)

    metrics.reset()
    settings.app_env = "test"
    settings.employee_role = "admin"
    settings.google_sheets_enabled = False
    settings.sheets_sync_inline = False
    settings.require_redis_in_production = False
    settings.trust_proxy_headers = False
    yield


@pytest.fixture(scope="session", autouse=True)
def cleanup_temp_dir() -> Generator[None, None, None]:
    yield
    engine.dispose()
    shutil.rmtree(_TEST_TMP_DIR, ignore_errors=True)


@pytest.fixture()
def db_session():
    with SessionLocal() as session:
        yield session


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    with TestClient(app) as test_client:
        yield test_client


def make_buyer_payload(**overrides) -> dict:
    payload = {
        "companyName": "Test Eco Polymers Pvt Ltd",
        "businessType": "Packaging Company",
        "industrySector": "Flexible Packaging",
        "companyWebsite": "https://ecopolymers.example.in",
        "contactName": "Rohan Sharma",
        "designation": "Procurement Head",
        "businessEmail": "procurement@ecopolymers.example.in",
        "phoneNumber": "+91 98765 43210",
        "alternatePhoneNumber": "",
        "materialCategories": ["Recycled Plastics", "Paper & Cardboard"],
        "otherMaterialDetails": "",
        "materialSpecifications": "Natural rHDPE granules MFI 0.4 to 0.8",
        "requiredQuantity": 45,
        "unit": "Tonnes per Month",
        "purchaseFrequency": "Monthly",
        "targetPriceRange": "INR 72,000 - 78,000 / tonne",
        "additionalMaterialRequirements": "Moisture below 1%",
        "state": "Maharashtra",
        "city": "Pune",
        "pinCode": "411001",
        "deliveryAddress": "Plot 14, Chakan MIDC Phase II, Pune",
        "additionalInformation": "Require regular monthly dispatches",
    }
    payload.update(overrides)
    return payload


def make_seller_payload(**overrides) -> dict:
    payload = {
        "companyName": "Test Bharat Reclaimers LLP",
        "businessType": "Registered Recycler",
        "otherBusinessType": "",
        "industrySector": "Plastic Recycling",
        "companyWebsite": "https://bharatreclaimers.example.in",
        "contactName": "Ananya Deshmukh",
        "designation": "Operations Director",
        "businessEmail": "sales@bharatreclaimers.example.in",
        "phoneNumber": "9820012345",
        "alternatePhoneNumber": "",
        "materialCategories": ["Recycled Plastics", "Other"],
        "otherMaterialDetails": "rLDPE film regrind",
        "materialSpecifications": "Washed rPP & rHDPE pellets",
        "availableQuantity": 80,
        "unit": "Tonnes per Month",
        "minimumOrderQuantity": 10,
        "supplyFrequency": "Monthly",
        "indicativePrice": "75000",
        "certifications": "CPCB EPR registered unit",
        "additionalMaterialInfo": "Jumbo bags of 1000 kg",
        "state": "Gujarat",
        "city": "Ahmedabad",
        "pinCode": "380015",
        "facilityAddress": "Survey 88, Naroda GIDC Phase III, Ahmedabad",
        "additionalInformation": "Ex-works dispatch ready",
    }
    payload.update(overrides)
    return payload


def login_admin(client: TestClient) -> None:
    response = client.post(
        "/api/v1/employee/login",
        json={"username": "testadmin", "password": "StrongTestPassword123!"},
        headers={"Origin": "http://localhost:5173"},
    )
    assert response.status_code == 200
