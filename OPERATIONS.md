# Green Permits — Operations Runbook

## 1. Health Checks & Monitoring

### Probe Endpoints

| Endpoint | Purpose | Expected Healthy Output |
| --- | --- | --- |
| `GET /api/v1/health/live` | Container/process liveness check (no external DB I/O). | HTTP `200`, `{"status": "alive"}` |
| `GET /api/v1/health/ready` | Load-balancer readiness check verifying PostgreSQL/SQLite connectivity and Redis readiness (when `REQUIRE_REDIS_IN_PRODUCTION=true`). | HTTP `200`, `{"status": "ready", "database": "ok", ...}` (HTTP `503` if unready) |
| `GET /api/v1/health` | Operational summary without exposing PII or secrets: DB backend, Redis status, `googleSheets` config flags, outbox `queue` counts (`pending`, `processing`, `failed`, `synced`), active worker count/heartbeat timestamp, and in-process counters (`metrics`). | HTTP `200` (`status: "ok"` when DB up) |

### Structured Logging & Correlation IDs

- Backend logs emit single-line JSON (`LOG_FORMAT=json`) with `timestamp`, `level`, `logger`, `message`, and `request_id`.
- Every HTTP request accepts or generates `X-Request-ID` and returns it in the response header and error JSON payload (`requestId`) for tracing across frontend error banners, Nginx, API, and worker logs.
- `PIIRedactingFilter` in [logging.py](backend/app/core/logging.py) scrubs emails, Indian phone numbers, Bearer tokens, and secret key-value patterns before log formatting.

---

## 2. Background Worker Operations

### Running & Inspecting the Worker

```bash
# Run continuously (production worker service)
python -m app.worker

# Process all currently due outbox jobs once and exit (useful for cron/diagnostics)
python -m app.worker --once

# Force immediate retry of all pending/failed jobs (ignores exponential backoff wait)
python -m app.sync_pending
```

### How Outbox Failure, Retry & Crash Recovery Work

1. If Google Sheets returns an error or network failure:
   - The registration remains safely committed in PostgreSQL/SQLite.
   - The outbox row in `google_sheets_sync_records` stores a sanitised `last_error` (never raw secrets/stack traces), sets `sync_status='failed'`, increments `attempt_count`, and schedules `next_retry_at` with exponential backoff (`WORKER_BACKOFF_BASE_SECONDS * 2^(attempt-1)`, capped at `WORKER_BACKOFF_MAX_SECONDS`).
2. If a worker crashes mid-job:
   - Its lease (`locked_until`, default 60s) expires automatically, allowing another healthy worker to reclaim and reprocess the job.
3. If an admin edits or archives a record while a worker sync is in flight:
   - Post-sync stale-version detection compares `buyer_registrations.version` / `seller_registrations.version` against the observed version and re-queues the outbox job immediately so Google Sheets never retains stale edits.

---

## 3. Google Sheets Outage & Reconciliation Procedure

### During a Google Sheets Outage
- Public registration forms continue succeeding (`HTTP 201`) because outbox persistence is decoupled from Google API calls (`SHEETS_SYNC_INLINE=false`).
- Monitor `queue.pending` and `queue.failed` on `/api/v1/health` or on `/employee/dashboard`.
- Once connectivity/quotas recover, the running worker drains queued jobs automatically (or run `python -m app.sync_pending` to flush failed items immediately without waiting for backoff).

### Manual Sheet Drift / Missing Rows
- If rows were manually removed from the Google Sheet without using the admin portal, log into `/employee/dashboard` and click **Compare with Google Sheets** (`GET /api/v1/admin/reconciliation/sheets`).
- Review missing registration IDs (read-only preview) and archive only intended items (`POST /api/v1/admin/reconciliation/archive`). Failed Google API calls never trigger automatic archiving.

---

## 4. Database Backup, Restore & Maintenance

### Automated Daily Backups (PostgreSQL)

Schedule daily `pg_dump --format=custom` snapshots to encrypted off-host object storage and test periodic restores:

```bash
# Backup
pg_dump --format=custom --no-owner -f "greenpermits-$(date -u +%Y%m%dT%H%M%SZ).dump" "$DATABASE_URL"

# Restore into a fresh database
pg_restore --clean --if-exists --no-owner --dbname="$RESTORE_DATABASE_URL" greenpermits-backup.dump
```

### Local SQLite Backup

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -c "import sqlite3, datetime; ts=datetime.datetime.now().strftime('%Y%m%d-%H%M%S'); src=sqlite3.connect('greenpermits.db'); dst=sqlite3.connect(f'backups/greenpermits-{ts}.db'); src.backup(dst); dst.close(); src.close()"
```

---

## 5. Incident Response & Security Checklist

- **Suspected compromised employee password or JWT key**:
  1. Rotate `EMPLOYEE_PASSWORD` and `JWT_SECRET_KEY` (32+ chars) in production secrets and restart the API service (invalidates all active cookies immediately).
  2. Review `admin_audit_logs` (`GET /api/v1/admin/audit-logs`) for unexpected edits, archives, or reconciliations.
- **Redis temporary unavailability**:
  - `SharedRateLimiter` catches Redis connection errors and fails safely to local in-memory rate limiting while logging a warning (`FAILSAFE` degradation), keeping public registration and login flows available. Restore Redis and check `/api/v1/health` (`redis: "ok"`) to regain cross-instance limit sharing.
- **Database schema rollout check**:
  - Run `alembic current` and `alembic check` in CI/staging before every production release.
