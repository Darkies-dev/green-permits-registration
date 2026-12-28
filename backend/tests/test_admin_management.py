from __future__ import annotations

from app.models.registration import AdminAuditLog, BuyerRegistration, GoogleSheetsSyncRecord
from app.services.google_sheets import GoogleSheetsService
from app.services.worker import run_worker_batch
from tests.conftest import login_admin, make_buyer_payload, make_seller_payload


def test_admin_endpoints_reject_unauthenticated_and_non_admin(client) -> None:
    unauth = client.get("/api/v1/admin/registrations")
    assert unauth.status_code == 401

    login_admin(client)
    from app.config import settings

    settings.employee_role = "viewer"
    forbidden = client.get("/api/v1/admin/registrations")
    assert forbidden.status_code == 403


def test_admin_pagination_edit_archive_restore_and_audit_logs(
    client, db_session, monkeypatch
) -> None:
    created_ids = []
    for i in range(4):
        r = client.post(
            "/api/v1/registrations/buyers",
            json=make_buyer_payload(
                companyName=f"Admin List Co {i}",
                businessEmail=f"admin{i}@example.in",
            ),
        )
        assert r.status_code == 201
        created_ids.append(r.json()["registrationId"])

    seller_r = client.post("/api/v1/registrations/sellers", json=make_seller_payload())
    assert seller_r.status_code == 201

    login_admin(client)

    page1 = client.get("/api/v1/admin/registrations?type=buyer&page=1&page_size=2")
    assert page1.status_code == 200
    p1_data = page1.json()
    assert len(p1_data["items"]) == 2
    assert p1_data["total"] == 4
    assert p1_data["totalPages"] == 2

    target_id = created_ids[0]
    edited_payload = make_buyer_payload(
        companyName="Admin List Co 0 Updated",
        requiredQuantity=95,
    )
    edit_resp = client.put(
        f"/api/v1/admin/registrations/buyer/{target_id}",
        json=edited_payload,
        headers={"Origin": "http://localhost:5173"},
    )
    assert edit_resp.status_code == 200

    row = (
        db_session.query(BuyerRegistration)
        .filter(BuyerRegistration.registration_id == target_id)
        .one()
    )
    assert row.version == 2
    assert row.required_quantity == 95

    from app.config import settings

    settings.google_sheets_enabled = True
    deleted_sheets_ids: list[str] = []
    upserted_sheets_ids: list[str] = []
    monkeypatch.setattr(
        GoogleSheetsService,
        "delete_registration_row",
        lambda self, ws, reg_id: deleted_sheets_ids.append(reg_id),
    )
    monkeypatch.setattr(
        GoogleSheetsService,
        "sync_buyer",
        lambda self, rec: upserted_sheets_ids.append(rec.registration_id),
    )
    monkeypatch.setattr(
        GoogleSheetsService,
        "sync_seller",
        lambda self, rec: upserted_sheets_ids.append(rec.registration_id),
    )

    archive_resp = client.delete(
        f"/api/v1/admin/registrations/buyer/{target_id}",
        headers={"Origin": "http://localhost:5173"},
    )
    assert archive_resp.status_code == 200

    stats_after_archive = client.get("/api/v1/employee/dashboard").json()
    assert stats_after_archive["totalBuyerRegistrations"] == 3
    assert stats_after_archive["archivedBuyerRegistrations"] == 1

    run_worker_batch(db_session, worker_id="admin-test-worker", batch_size=10, ignore_backoff=True)
    assert target_id in deleted_sheets_ids

    restore_resp = client.post(
        f"/api/v1/admin/registrations/buyer/{target_id}/restore",
        headers={"Origin": "http://localhost:5173"},
    )
    assert restore_resp.status_code == 200
    stats_after_restore = client.get("/api/v1/employee/dashboard").json()
    assert stats_after_restore["totalBuyerRegistrations"] == 4
    assert stats_after_restore["archivedBuyerRegistrations"] == 0

    sync_rec = (
        db_session.query(GoogleSheetsSyncRecord)
        .filter(GoogleSheetsSyncRecord.registration_id == target_id)
        .one()
    )
    assert sync_rec.operation == "upsert"
    run_worker_batch(db_session, worker_id="admin-test-worker", batch_size=10, ignore_backoff=True)
    assert target_id in upserted_sheets_ids

    audit_resp = client.get("/api/v1/admin/audit-logs?page=1&page_size=10")
    assert audit_resp.status_code == 200
    actions = [item["action"] for item in audit_resp.json()["items"]]
    assert {"registration_edited", "registration_archived", "registration_restored"}.issubset(
        set(actions)
    )
    assert db_session.query(AdminAuditLog).count() >= 3
