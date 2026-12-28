from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import inspect
from sqlalchemy.exc import SQLAlchemyError

from app.database import SessionLocal, engine
from app.models.registration import (
    BuyerRegistration,
    GoogleSheetsSyncRecord,
    SellerRegistration,
)
from app.schemas.registration import BuyerRegistrationCreate, SellerRegistrationCreate
from app.services.registration_service import register_buyer, register_seller
from tests.conftest import login_admin, make_buyer_payload, make_seller_payload


def test_buyer_and_seller_registration_and_outbox_creation(client, db_session) -> None:
    buyer_resp = client.post("/api/v1/registrations/buyers", json=make_buyer_payload())
    assert buyer_resp.status_code == 201
    buyer_body = buyer_resp.json()
    assert buyer_body["registrationId"].startswith("GP-BUY-")
    assert buyer_body["registrationType"] == "buyer"
    assert buyer_body["status"] == "received"
    assert "businessEmail" not in buyer_body  # No PII leaked in response

    seller_resp = client.post("/api/v1/registrations/sellers", json=make_seller_payload())
    assert seller_resp.status_code == 201
    seller_body = seller_resp.json()
    assert seller_body["registrationId"].startswith("GP-SEL-")
    assert seller_body["registrationType"] == "seller"

    buyer_row = (
        db_session.query(BuyerRegistration)
        .filter(BuyerRegistration.registration_id == buyer_body["registrationId"])
        .one()
    )
    seller_row = (
        db_session.query(SellerRegistration)
        .filter(SellerRegistration.registration_id == seller_body["registrationId"])
        .one()
    )
    assert buyer_row.version == 1
    assert seller_row.version == 1

    sync_rows = (
        db_session.query(GoogleSheetsSyncRecord)
        .filter(
            GoogleSheetsSyncRecord.registration_id.in_(
                [buyer_body["registrationId"], seller_body["registrationId"]]
            )
        )
        .all()
    )
    assert len(sync_rows) == 2
    assert all(row.sync_status == "pending" for row in sync_rows)


def test_idempotency_key_deduplicates_retries_and_rejects_mismatched_payload(
    client, db_session
) -> None:
    payload = make_buyer_payload(companyName="Idempotent Plastics Co")
    headers = {"Idempotency-Key": "idem-key-12345"}

    first = client.post("/api/v1/registrations/buyers", json=payload, headers=headers)
    second = client.post("/api/v1/registrations/buyers", json=payload, headers=headers)
    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["registrationId"] == second.json()["registrationId"]

    count = (
        db_session.query(BuyerRegistration)
        .filter(BuyerRegistration.company_name == "Idempotent Plastics Co")
        .count()
    )
    assert count == 1

    conflict = client.post(
        "/api/v1/registrations/buyers",
        json=make_buyer_payload(companyName="Different Company Same Key"),
        headers=headers,
    )
    assert conflict.status_code == 409


def test_backward_compatible_api_aliases_emit_deprecation_headers(client) -> None:
    resp = client.post("/api/registrations/buyers", json=make_buyer_payload())
    assert resp.status_code == 201
    assert resp.headers.get("Deprecation") == "true"
    assert "/api/v1" in resp.headers.get("Link", "")
    assert "X-Request-ID" in resp.headers


def test_validation_rejects_invalid_email_empty_categories_and_negative_qty(client) -> None:
    bad_email = client.post(
        "/api/v1/registrations/buyers",
        json=make_buyer_payload(businessEmail="not-an-email"),
    )
    assert bad_email.status_code == 422

    empty_cats = client.post(
        "/api/v1/registrations/buyers",
        json=make_buyer_payload(materialCategories=[]),
    )
    assert empty_cats.status_code == 422

    neg_qty = client.post(
        "/api/v1/registrations/sellers",
        json=make_seller_payload(availableQuantity=-5),
    )
    assert neg_qty.status_code == 422


def test_concurrent_registrations_produce_unique_records(db_session) -> None:
    def submit_buyer(idx: int) -> str:
        with SessionLocal() as local_db:
            payload = BuyerRegistrationCreate(
                **make_buyer_payload(
                    companyName=f"Concurrent Buyer {idx}",
                    businessEmail=f"buyer{idx}@concurrent.example.in",
                )
            )
            res = register_buyer(local_db, payload)
            return res.registrationId

    def submit_seller(idx: int) -> str:
        with SessionLocal() as local_db:
            payload = SellerRegistrationCreate(
                **make_seller_payload(
                    companyName=f"Concurrent Seller {idx}",
                    businessEmail=f"seller{idx}@concurrent.example.in",
                )
            )
            res = register_seller(local_db, payload)
            return res.registrationId

    with ThreadPoolExecutor(max_workers=6) as pool:
        buyer_ids = list(pool.map(submit_buyer, range(6)))
        seller_ids = list(pool.map(submit_seller, range(6)))

    assert len(set(buyer_ids)) == 6
    assert len(set(seller_ids)) == 6
    assert db_session.query(BuyerRegistration).count() == 6
    assert db_session.query(SellerRegistration).count() == 6


def test_transaction_rollback_leaves_zero_partial_records(
    client, db_session, monkeypatch
) -> None:
    def broken_commit() -> None:
        raise SQLAlchemyError("Simulated database commit failure")

    monkeypatch.setattr(db_session, "commit", broken_commit)

    from app.database import get_db
    from app.main import app

    app.dependency_overrides[get_db] = lambda: db_session
    try:
        resp = client.post("/api/v1/registrations/buyers", json=make_buyer_payload())
        assert resp.status_code == 500
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert db_session.query(BuyerRegistration).count() == 0
    assert db_session.query(GoogleSheetsSyncRecord).count() == 0


def test_json_material_categories_and_expected_indexes_exist(client, db_session) -> None:
    categories = [
        "Recycled Plastics",
        "Paper & Cardboard",
        "Recovered Battery Materials",
    ]
    r = client.post(
        "/api/v1/registrations/buyers",
        json=make_buyer_payload(materialCategories=categories),
    )
    assert r.status_code == 201
    row = (
        db_session.query(BuyerRegistration)
        .filter(BuyerRegistration.registration_id == r.json()["registrationId"])
        .one()
    )
    assert row.material_categories == categories

    inspector = inspect(engine)
    buyer_indexes = {idx["name"] for idx in inspector.get_indexes("buyer_registrations")}
    sync_indexes = {
        idx["name"] for idx in inspector.get_indexes("google_sheets_sync_records")
    }
    audit_indexes = {idx["name"] for idx in inspector.get_indexes("admin_audit_logs")}

    assert "ix_buyer_reg_is_deleted_submitted_at" in buyer_indexes
    assert "ix_sync_status_next_retry" in sync_indexes
    assert "ix_admin_audit_logs_created_at" in audit_indexes


def test_api_v1_and_legacy_api_compatibility_across_endpoints(
    client, monkeypatch
) -> None:
    from app.config import settings
    from app.services.google_sheets import GoogleSheetsService

    b_legacy = client.post("/api/registrations/buyers", json=make_buyer_payload())
    assert b_legacy.status_code == 201
    assert b_legacy.headers.get("Deprecation") == "true"
    reg_id = b_legacy.json()["registrationId"]

    s_legacy = client.post("/api/registrations/sellers", json=make_seller_payload())
    assert s_legacy.status_code == 201

    login_legacy = client.post(
        "/api/employee/login",
        json={"username": "testadmin", "password": "StrongTestPassword123!"},
        headers={"Origin": "http://localhost:5173"},
    )
    assert login_legacy.status_code == 200
    assert login_legacy.headers.get("Deprecation") == "true"

    admin_list_legacy = client.get("/api/admin/registrations?type=buyer")
    assert admin_list_legacy.status_code == 200
    assert admin_list_legacy.json()["total"] == 1

    edit_legacy = client.put(
        f"/api/admin/registrations/buyer/{reg_id}",
        json=make_buyer_payload(companyName="Legacy Edited Buyer"),
        headers={"Origin": "http://localhost:5173"},
    )
    assert edit_legacy.status_code == 200

    archive_legacy = client.delete(
        f"/api/admin/registrations/buyer/{reg_id}",
        headers={"Origin": "http://localhost:5173"},
    )
    assert archive_legacy.status_code == 200

    restore_legacy = client.post(
        f"/api/admin/registrations/buyer/{reg_id}/restore",
        headers={"Origin": "http://localhost:5173"},
    )
    assert restore_legacy.status_code == 200

    settings.google_sheets_enabled = True
    monkeypatch.setattr(
        GoogleSheetsService,
        "list_sheet_registration_ids",
        lambda self: {"Buyers": set(), "Sellers": set()},
    )
    reconcile_legacy = client.get("/api/admin/reconciliation/sheets")
    assert reconcile_legacy.status_code == 200

    export_legacy = client.get("/api/employee/exports/all.xlsx")
    assert export_legacy.status_code == 200

    err_resp = client.get("/api/v1/admin/registrations/buyer/GP-BUY-DOESNOTEXIST")
    assert err_resp.status_code == 404
    err_json = err_resp.json()
    assert err_json["errorCode"] == "http_404"
    assert "requestId" in err_json
