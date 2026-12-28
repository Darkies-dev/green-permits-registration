# Green Permits Registration Portal — Architecture

## 1. High-Level Overview

Green Permits connects Indian businesses looking to purchase recycled materials with businesses supplying them. The application is structured as decoupled layers so the web UI, API service, background outbox worker, relational database, and shared coordination store can scale independently:

```text
  [ React 19 + TypeScript + Vite SPA ]
                   │
                   │ HTTPS (Same-Origin /api/v1/* via Reverse Proxy)
                   ▼
  [ FastAPI API Service (uvicorn) ] ─────────► [ Redis (Shared Rate Limits) ]
          │                                       (in-memory fallback in local dev)
          │ Atomic DB + Outbox Commit
          ▼
  [ PostgreSQL (prod) / SQLite (local dev) ]
          ▲
          │ Claim Outbox Jobs (SKIP LOCKED / CAS Lease)
          │
  [ Background Outbox Worker (python -m app.worker) ]
          │
          │ Idempotent Row Upsert / Delete (RAW values)
          ▼
  [ Google Sheets ("Buyers" & "Sellers" tabs) ]
```

---

## 2. Frontend Architecture (`src/`)

Visual design and form UX remain unchanged while data fetching, error handling, and typing are cleanly separated:

| Layer | Location | Responsibility |
| --- | --- | --- |
| **HTTP Client** | [apiClient.ts](src/services/apiClient.ts) | Shared `apiFetch`, `ApiError`, FastAPI validation/HTTP error parsing, `Content-Disposition` filename extraction, and `VITE_API_BASE_URL` / same-origin resolution. |
| **Domain APIs** | [registrationApi.ts](src/services/registrationApi.ts), [employeeApi.ts](src/services/employeeApi.ts) | Typed calls to `/api/v1/registrations/*`, `/api/v1/employee/*`, and `/api/v1/admin/*`, with `Idempotency-Key` support on public submissions and cookie credentials on employee/admin requests. |
| **Custom Hooks** | [useEmployeeDashboard.ts](src/hooks/useEmployeeDashboard.ts) | Encapsulates dashboard stats, paginated admin listings, search, archived filters, Excel exports, reconciliation preview/archive state, and logout lifecycle. |
| **Utilities** | [dateFormat.ts](src/utils/dateFormat.ts) | Shared IST date/time formatting across success and management views. |
| **Types & Validation** | `src/types/`, `src/utils/buyerValidation.ts`, `src/utils/sellerValidation.ts` | Strongly typed buyer/seller/admin/dashboard payloads and inline client validation. |
| **Pages & UI** | `src/pages/`, `src/components/` | Landing page, Buyer & Seller registration forms (each tracking per-attempt `Idempotency-Key`), success page, employee login, and admin dashboard. |

---

## 3. Backend Architecture (`backend/app/`)

The FastAPI backend separates transport routers, business services, persistence models, and cross-cutting infrastructure:

| Module | Responsibility |
| --- | --- |
| **Application Bootstrap** | [main.py](backend/app/main.py) configures structured logging, production config validation, security headers, `X-Request-ID` correlation, request body size limits, CORS, exception handlers, and clean DB/Redis shutdown. |
| **Routers (`routers/`)** | Thin HTTP adapters ([health.py](backend/app/routers/health.py), [registrations.py](backend/app/routers/registrations.py), [employee.py](backend/app/routers/employee.py), [admin.py](backend/app/routers/admin.py)) mounted under `/api/v1` and aliased under `/api`. |
| **Services (`services/`)** | Business logic decoupled from HTTP handlers: [registration_service.py](backend/app/services/registration_service.py), [admin_service.py](backend/app/services/admin_service.py), [employee_service.py](backend/app/services/employee_service.py), [excel_export.py](backend/app/services/excel_export.py), [google_sheets.py](backend/app/services/google_sheets.py), [worker.py](backend/app/services/worker.py), [rate_limit.py](backend/app/services/rate_limit.py), [redis_client.py](backend/app/services/redis_client.py), [auth.py](backend/app/services/auth.py). |
| **Persistence (`models/`, `database.py`, `alembic/`)** | SQLAlchemy 2 ORM supporting PostgreSQL (`psycopg` + connection pooling + `pool_pre_ping`) and local SQLite (WAL + `check_same_thread=False`), versioned via Alembic migrations. |
| **Core Reliability (`core/`)** | [logging.py](backend/app/core/logging.py) (`JsonLogFormatter`, `PIIRedactingFilter`, `request_id_ctx`), [errors.py](backend/app/core/errors.py) (safe error envelope with `requestId` and `errorCode`), [metrics.py](backend/app/core/metrics.py) (in-process counters exposed on health summary). |

---

## 4. Database Schema & Indexing

Seven relational tables form the system of record:

1. `buyer_registrations` — Buyer business, contact, procurement quantity/frequency, location, soft-delete fields (`is_deleted`, `deleted_at`, `deleted_by`), and optimistic `version` counter.
2. `seller_registrations` — Seller business, contact, supply/MOQ/price/certification fields, location, soft-delete fields, and `version`.
3. `google_sheets_sync_records` — Transactional outbox table tracking `operation` (`upsert` / `delete`), `target_version`, `sync_status` (`pending` / `processing` / `synced` / `failed`), `attempt_count`, `next_retry_at`, lease metadata (`locked_by`, `locked_until`), and sanitised `last_error`.
4. `admin_audit_logs` — Non-PII audit trail recording actor username, action, registration ID, type, short metadata details, and timestamp.
5. `revoked_employee_tokens` — JWT `jti` blocklist supporting logout invalidation across API instances.
6. `idempotency_keys` — Stores SHA-256 request digests and cached registration responses to safely deduplicate network retries via `Idempotency-Key`.
7. `worker_heartbeats` — Stores worker liveness timestamps and processed/failed counters for `/api/v1/health` monitoring.

Indexes cover lookup/filter/worker hot paths (`registration_id`, `company_name`, `contact_name`, `business_email`, `submitted_at`, composite `(is_deleted, submitted_at)`, `(sync_status, next_retry_at)`, `locked_until`, and `admin_audit_logs.created_at`).

---

## 5. Outbox Pattern & Google Sheets Synchronisation

PostgreSQL (or SQLite in local dev) is the sole source of truth. Google Sheets is a derived employee-facing copy:

1. `POST /api/v1/registrations/buyers` (or `/sellers`) validates input, checks optional `Idempotency-Key`, inserts the registration (`version=1`), inserts a `google_sheets_sync_records` row (`sync_status='pending'`, `operation='upsert'`, `target_version=1`), and optionally stores the idempotency record in a **single database transaction**.
2. Once committed, the API immediately returns HTTP `201 Created` without waiting on Google Sheets latency or availability.
3. The standalone background worker (`python -m app.worker`) claims due jobs atomically (`FOR UPDATE SKIP LOCKED` on PostgreSQL, conditional CAS update on SQLite), executes idempotent Google Sheets row upserts/deletions with `RAW` value input, checks `version` after the external call to catch concurrent edits (re-queueing stale jobs instead of marking outdated state `synced`), and applies bounded exponential backoff on failures.
4. Crashed workers are automatically recovered once `locked_until` expires.

---

## 6. Modular Authentication Architecture

Current MVP authentication uses one environment-configured administrator/employee account (`EMPLOYEE_USERNAME`, `EMPLOYEE_PASSWORD`, `EMPLOYEE_ROLE=admin`), HS256 JWTs inside `HttpOnly` cookies, CSRF `Origin` validation on state-changing requests, `revoked_employee_tokens`, and shared login rate limiting.

In [auth.py](backend/app/services/auth.py), credential validation and role lookup sit behind the `EmployeeAuthProvider` protocol (`EnvEmployeeAuthProvider` today). Adding multi-user database accounts later only requires implementing a `DatabaseEmployeeAuthProvider` without altering registration endpoints, outbox processing, or router authorization dependencies (`get_current_employee`, `require_admin`).

---

## 7. API Versioning & Deprecation Policy

- **Primary endpoints**: `/api/v1/registrations/*`, `/api/v1/employee/*`, `/api/v1/admin/*`, `/api/v1/health*`.
- **Backward-compatible aliases**: Legacy `/api/*` endpoints remain mounted (`include_in_schema=False`) so existing bookmarks or integrations continue functioning cleanly. Non-health legacy `/api/*` responses include `Deprecation: true` and `Link: </api/v1/...>; rel="successor-version"`.
- **Safe future sunset process**:
  1. Monitor traffic hitting `/api/*` without `/api/v1/*` in structured JSON access logs (`path` field).
  2. Confirm all frontend builds and external callers exclusively target `/api/v1/*`.
  3. Add an `Expires` / `Sunset` header ahead of a scheduled release, then remove the legacy `/api` router mounts in [main.py](backend/app/main.py).
