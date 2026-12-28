# Green Permits — Deployment Guide

## 1. Production Service Topology

The production deployment consists of five cleanly separated components (orchestrated locally via [docker-compose.yml](docker-compose.yml) or independently on cloud VMs / managed containers):

1. **Frontend Web (`frontend.Dockerfile` + `nginx.conf`)** — Serves the static React/Vite bundle and proxies `/api/*` to the FastAPI backend so `HttpOnly` auth cookies operate same-origin over HTTPS.
2. **Backend API (`backend/Dockerfile`)** — FastAPI + Uvicorn web service handling public registrations, employee portal auth, admin management, and openpyxl Excel exports.
3. **Background Outbox Worker (`python -m app.worker`)** — Dedicated worker container/process syncing `google_sheets_sync_records` to Google Sheets.
4. **PostgreSQL 16** — Primary relational database of record with managed backups.
5. **Redis 7** — Shared rate-limiting store across multiple API workers/instances.

---

## 2. Production Environment Variables

Configure backend secrets via your hosting platform's secret manager or protected `.env` file outside Git (see [backend/.env.example](backend/.env.example)):

| Variable | Required in Prod | Description / Guidance |
| --- | --- | --- |
| `APP_ENV` | Yes | Set to `production`. Disables Swagger/ReDoc and enforces strict startup validation (`validate_production_config()`). |
| `DATABASE_URL` | Yes | `postgresql+psycopg://USER:PASSWORD@HOST:5432/greenpermits` (supports `postgres://` normalization). |
| `AUTO_CREATE_TABLES` | Yes | Set to `false`. Always run `alembic upgrade head` in release/pre-start step. |
| `FRONTEND_ORIGIN` | Yes | Exact public HTTPS origin(s), e.g. `https://portal.greenpermits.in` (must NOT contain `localhost` or `127.0.0.1`). |
| `REDIS_URL` | Yes* | `redis://HOST:6379/0` or `rediss://...`. Required if `REQUIRE_REDIS_IN_PRODUCTION=true` (recommended when running >1 API worker/replica). |
| `EMPLOYEE_USERNAME` | Yes | Internal admin username. |
| `EMPLOYEE_PASSWORD` | Yes | Strong unique admin password. |
| `EMPLOYEE_ROLE` | Yes | Keep `admin` for single-account MVP. |
| `JWT_SECRET_KEY` | Yes | High-entropy random secret, **at least 32 characters**. |
| `JWT_EXPIRY_MINUTES` | Yes | Session lifetime in minutes (e.g. `60`). |
| `EMPLOYEE_COOKIE_SAMESITE` | Yes | `lax` (recommended with reverse proxy on same domain). Use `none` only for split HTTPS origins. |
| `TRUST_PROXY_HEADERS` | Yes | Set `true` behind a trusted HTTPS reverse proxy/load balancer so rate limiting sees client IPs properly. |
| `GOOGLE_SHEETS_ENABLED` | Optional | `true` when syncing to Google Sheets. |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | If enabled | Target Google Spreadsheet ID. |
| `GOOGLE_SERVICE_ACCOUNT_FILE` | If enabled | Secret mount path (e.g. `/run/secrets/google-sa.json`), **never baked into Docker images or Git**. |
| `SHEETS_SYNC_INLINE` | Yes | Keep `false` so registration requests commit and return immediately while the worker syncs asynchronously. |
| `LOG_FORMAT` / `LOG_LEVEL` | Recommended | `json` / `INFO`. |

Frontend build variable (see [.env.example](.env.example)):
- Leave `VITE_API_BASE_URL` **unset/empty** when deploying behind the reverse proxy (`nginx.conf` / Cloudflare / ALB) so all requests use relative `/api/v1/*` and the bundle never embeds localhost URLs.

---

## 3. Start Commands & Container Deployment

### Separate Process Commands (VM / PaaS / systemd)

```bash
# 1. Pre-deploy schema migration (from backend/)
alembic upgrade head

# 2. API Web Service (multiple workers safe with PostgreSQL + Redis + separate worker)
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2 --no-proxy-headers

# 3. Dedicated Background Worker
python -m app.worker
```

### Docker Compose Stack

```bash
# Build images and run postgres + redis + alembic migrate + api + worker + nginx frontend
docker compose up -d --build
```

Check container readiness:
```bash
curl -fsS http://localhost:8080/api/v1/health/ready
```

*(Note: Place an HTTPS reverse proxy such as Caddy, Nginx TLS termination, or a cloud load balancer in front of `frontend` in production so `Secure` cookies work over HTTPS.)*

---

## 4. Scaling Guidance

- **API tier**: Safe to scale horizontally (multiple Uvicorn workers or containers) once `DATABASE_URL` points to PostgreSQL and `REDIS_URL` points to Redis so rate limits, revoked JWT checks, and idempotency keys remain shared.
- **Worker tier**: Safe to scale horizontally against PostgreSQL because `claim_next_jobs` uses `SELECT ... FOR UPDATE SKIP LOCKED` with lease timeouts (`WORKER_LEASE_SECONDS`). If Google Sheets API rate quotas are approached, 1–2 worker processes typically handle high throughput comfortably.
- **Local SQLite development**: Supported with `AUTO_CREATE_TABLES=true` and single API + single worker processes; WAL mode + optimistic CAS claiming prevent accidental duplicate job execution locally, though PostgreSQL is required for multi-instance production scaling.

---

## 5. CI/CD Pipeline

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs on every push and pull request:
1. `npm ci`, `npm run typecheck`, `npm run build`, plus a check verifying no `127.0.0.1:8000` or `localhost:8000` leaked into `dist/`.
2. PostgreSQL 16 + Redis 7 service containers running `alembic upgrade head`, `alembic check`, and the full `pytest` suite (with mocked external Google API calls) against both SQLite and PostgreSQL+Redis.
3. `docker build` checks for both `backend/Dockerfile` and `frontend.Dockerfile`.
