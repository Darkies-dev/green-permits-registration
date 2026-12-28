from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from app.config import settings
from app.database import SessionLocal
from app.models.registration import BuyerRegistration, GoogleSheetsSyncRecord
from app.services.google_sheets import GoogleSheetsService, GoogleSheetsSyncError
from app.services.worker import claim_next_jobs, process_claimed_job, run_worker_batch
from tests.conftest import make_buyer_payload


def test_worker_processes_upsert_and_recovers_after_sheets_outage(
    client, db_session, monkeypatch
) -> None:
    settings.google_sheets_enabled = True
    resp = client.post("/api/v1/registrations/buyers", json=make_buyer_payload())
    assert resp.status_code == 201
    reg_id = resp.json()["registrationId"]

    synced_calls: list[str] = []

    def fail_sync(self, record):
        raise GoogleSheetsSyncError("Simulated Google Sheets API 503 outage.")

    def succeed_sync(self, record):
        synced_calls.append(record.registration_id)

    monkeypatch.setattr(GoogleSheetsService, "sync_buyer", fail_sync)
    first_results = run_worker_batch(db_session, worker_id="test-worker-1", batch_size=5)
    assert len(first_results) == 1
    assert first_results[0]["syncStatus"] == "failed"

    # Registration must still exist in database despite Sheets outage.
    buyer = (
        db_session.query(BuyerRegistration)
        .filter(BuyerRegistration.registration_id == reg_id)
        .one()
    )
    assert buyer.company_name == "Test Eco Polymers Pvt Ltd"

    sync_rec = (
        db_session.query(GoogleSheetsSyncRecord)
        .filter(GoogleSheetsSyncRecord.registration_id == reg_id)
        .one()
    )
    assert sync_rec.sync_status == "failed"
    assert sync_rec.attempt_count == 1
    assert sync_rec.next_retry_at is not None

    # Normal poll respecting backoff should NOT immediately retry before next_retry_at.
    skipped_results = run_worker_batch(
        db_session, worker_id="test-worker-1", batch_size=5, ignore_backoff=False
    )
    assert skipped_results == []

    # After outage recovers and retry becomes due / manual ignore_backoff runs, job succeeds.
    monkeypatch.setattr(GoogleSheetsService, "sync_buyer", succeed_sync)
    retry_results = run_worker_batch(
        db_session, worker_id="test-worker-1", batch_size=5, ignore_backoff=True
    )
    assert len(retry_results) == 1
    assert retry_results[0]["syncStatus"] == "synced"
    assert synced_calls == [reg_id]


def test_worker_crash_recovery_reclaims_expired_lease(client, db_session, monkeypatch) -> None:
    settings.google_sheets_enabled = True
    resp = client.post("/api/v1/registrations/buyers", json=make_buyer_payload())
    reg_id = resp.json()["registrationId"]

    sync_rec = (
        db_session.query(GoogleSheetsSyncRecord)
        .filter(GoogleSheetsSyncRecord.registration_id == reg_id)
        .one()
    )
    sync_rec.sync_status = "processing"
    sync_rec.locked_by = "crashed-worker"
    sync_rec.locked_until = datetime.now(timezone.utc) - timedelta(minutes=5)
    db_session.commit()

    synced_ids: list[str] = []
    monkeypatch.setattr(
        GoogleSheetsService, "sync_buyer", lambda self, rec: synced_ids.append(rec.registration_id)
    )

    results = run_worker_batch(db_session, worker_id="recovery-worker", batch_size=5)
    assert len(results) == 1
    assert results[0]["syncStatus"] == "synced"
    assert synced_ids == [reg_id]


def test_concurrent_workers_do_not_double_claim_same_job(client, db_session) -> None:
    for i in range(4):
        resp = client.post(
            "/api/v1/registrations/buyers",
            json=make_buyer_payload(companyName=f"Claim Corp {i}"),
        )
        assert resp.status_code == 201

    def claim_once(worker_name: str) -> list[int]:
        with SessionLocal() as local_db:
            return claim_next_jobs(local_db, worker_id=worker_name, batch_size=2)

    with ThreadPoolExecutor(max_workers=2) as pool:
        claimed_lists = list(pool.map(claim_once, ["worker-a", "worker-b"]))

    all_claimed = claimed_lists[0] + claimed_lists[1]
    assert len(all_claimed) == len(set(all_claimed))
    assert len(all_claimed) == 4


def test_concurrent_workers_drain_all_eligible_jobs_without_duplicates(
    client, db_session
) -> None:
    expected_ids: set[str] = set()
    for i in range(10):
        resp = client.post(
            "/api/v1/registrations/buyers",
            json=make_buyer_payload(companyName=f"Drain Corp {i}"),
        )
        assert resp.status_code == 201
        expected_ids.add(resp.json()["registrationId"])

    def drain_worker(worker_name: str) -> list[int]:
        claimed: list[int] = []
        while True:
            with SessionLocal() as local_db:
                batch = claim_next_jobs(local_db, worker_id=worker_name, batch_size=2)
                if not batch:
                    break
                claimed.extend(batch)
        return claimed

    with ThreadPoolExecutor(max_workers=3) as pool:
        worker_batches = list(
            pool.map(drain_worker, ["worker-1", "worker-2", "worker-3"])
        )

    combined = [job_id for batch in worker_batches for job_id in batch]
    assert len(combined) == len(set(combined))
    assert len(combined) == 10

    db_reg_ids = {
        row.registration_id
        for row in db_session.query(GoogleSheetsSyncRecord)
        .filter(GoogleSheetsSyncRecord.id.in_(combined))
        .all()
    }
    assert db_reg_ids == expected_ids


def test_stale_version_edit_during_sync_requeues_job(client, db_session, monkeypatch) -> None:
    resp = client.post("/api/v1/registrations/buyers", json=make_buyer_payload())
    reg_id = resp.json()["registrationId"]

    job_ids = claim_next_jobs(db_session, worker_id="worker-v1", batch_size=1)
    assert len(job_ids) == 1

    def simulate_concurrent_edit_during_sheets_call(self, record):
        with SessionLocal() as other_db:
            b = (
                other_db.query(BuyerRegistration)
                .filter(BuyerRegistration.registration_id == record.registration_id)
                .one()
            )
            b.version += 1
            other_db.commit()

    monkeypatch.setattr(
        GoogleSheetsService, "sync_buyer", simulate_concurrent_edit_during_sheets_call
    )

    result = process_claimed_job(db_session, job_ids[0], worker_id="worker-v1")
    assert result["syncStatus"] == "pending"

    job = db_session.get(GoogleSheetsSyncRecord, job_ids[0])
    assert job is not None
    assert job.target_version == 2
