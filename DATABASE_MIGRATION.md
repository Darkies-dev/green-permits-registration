# Green Permits — Database Migration Guide (Alembic & SQLite → PostgreSQL)

## 1. Schema Versioning with Alembic

Schema changes are managed in version control under [backend/alembic/](backend/alembic/):

- [0001_baseline_schema.py](backend/alembic/versions/0001_baseline_schema.py) (`0001_baseline`) — Baseline matching the pre-upgrade SQLite tables (`buyer_registrations`, `seller_registrations`, `google_sheets_sync_records`, `admin_audit_logs`, `revoked_employee_tokens`).
- [0002_scalable_architecture.py](backend/alembic/versions/0002_scalable_architecture.py) (`0002_scalable_architecture`) — Adds optimistic locking `version` columns, outbox scheduling/leasing columns (`target_version`, `max_attempts`, `next_retry_at`, `locked_by`, `locked_until`), query/outbox indexes, `idempotency_keys`, and `worker_heartbeats`.

### Running Migrations

From `backend/`:

```powershell
# Inspect current database revision
.\.venv\Scripts\alembic.exe current

# Apply all pending migrations to SQLite or PostgreSQL (via DATABASE_URL)
.\.venv\Scripts\alembic.exe upgrade head

# Create a new migration after model edits (always review generated SQL/script first)
.\.venv\Scripts\alembic.exe revision --autogenerate -m "describe_change"
```

> **Production rule:** Set `AUTO_CREATE_TABLES=false` in production so schema updates only occur deliberately via reviewed `alembic upgrade head` deployments.

---

## 2. Pre-Migration Backup (Mandatory)

Never run schema changes or data transfers without taking a consistent backup first.

### Backing up SQLite safely (online-safe SQLite backup API)

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -c "import sqlite3, pathlib; pathlib.Path('backups').mkdir(exist_ok=True); src=sqlite3.connect('greenpermits.db'); dst=sqlite3.connect('backups/greenpermits-pre-migration.db'); src.backup(dst); dst.close(); src.close()"
```

*(Using Python's `sqlite3.Connection.backup()` guarantees a consistent snapshot even while WAL mode is active.)*

### Backing up PostgreSQL

```bash
pg_dump --format=custom --no-owner --file=greenpermits-pre-migration.dump "$DATABASE_URL"
```

---

## 3. Safe SQLite → PostgreSQL Data Migration Utility

[migrate_sqlite_to_postgres.py](backend/app/migrate_sqlite_to_postgres.py) transfers every record from an existing SQLite database into a PostgreSQL database while preserving:

- Primary key `id` values
- Server-generated `registration_id` values (`GP-BUY-*`, `GP-SEL-*`)
- Original `submitted_at` timestamps and registration `status`
- Archived records (`is_deleted`, `deleted_at`, `deleted_by`)
- Google Sheets sync history, `operation`, `target_version`, `attempt_count`, and retry metadata
- Non-PII `admin_audit_logs`
- Active `revoked_employee_tokens`
- PostgreSQL `SERIAL` sequence counters (`setval(pg_get_serial_sequence(...))`)

### Step-by-Step Procedure

1. **Create backup** of `backend/greenpermits.db` (see Section 2).
2. **Pause new writes** briefly (stop or put public API in maintenance mode) so SQLite does not change mid-transfer.
3. **Provision the target PostgreSQL database and apply Alembic schema**:
   ```powershell
   $env:DATABASE_URL="postgresql+psycopg://USER:PASSWORD@HOST:5432/greenpermits"
   .\.venv\Scripts\alembic.exe upgrade head
   ```
4. **Run Dry-Run Inspection** (no writes performed):
   ```powershell
   .\.venv\Scripts\python.exe -m app.migrate_sqlite_to_postgres `
     --sqlite-path ./greenpermits.db `
     --postgres-url postgresql+psycopg://USER:PASSWORD@HOST:5432/greenpermits `
     --dry-run
   ```
   Review the JSON report to confirm source row counts and verify that all destination tables currently have `0` rows.
5. **Run Explicit Apply Mode**:
   ```powershell
   .\.venv\Scripts\python.exe -m app.migrate_sqlite_to_postgres `
     --sqlite-path ./greenpermits.db `
     --postgres-url postgresql+psycopg://USER:PASSWORD@HOST:5432/greenpermits `
     --apply
   ```
   The utility commits atomically across all tables, resets PostgreSQL `id` sequences, and verifies:
   - Exact source vs. destination row count equality per table (`countMatch: true`)
   - Zero missing `registration_id` values across buyers, sellers, and outbox sync records (`registrationIdsMatch: true`)
   - `"verified": true` in the final JSON report.
6. **Switch configuration & verify**:
   Point API and worker `DATABASE_URL` to PostgreSQL, start services, and verify `/api/v1/health/ready`, `/api/v1/employee/dashboard` counts, and sample detail reads before resuming public traffic.

---

## 4. Recovery & Rollback Plan

If any verification check fails or unexpected behavior appears after switching to PostgreSQL:

1. Because the utility refuses to overwrite non-empty tables and never modifies `greenpermits.db`, your original SQLite database and `backups/*.db` snapshot remain completely intact.
2. Point `DATABASE_URL` back to SQLite (or restore `backups/greenpermits-pre-migration.db` if needed) and restart the API/worker if rolling back prior to accepting new PostgreSQL-only registrations.
3. To re-run the PostgreSQL import after fixing an issue (only while PostgreSQL has not received new production data), recreate an empty PostgreSQL database, re-run `alembic upgrade head`, and re-run `--apply`.
