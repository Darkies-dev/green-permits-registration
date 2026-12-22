import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.config import settings
from app.database import SessionLocal, engine, init_database
from app.models import registration as _registration_models  # noqa: F401
from app.routers import admin_router, employee_router, registrations_router
from app.services.google_sheets import sync_pending_records

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Validate production security settings, init/migrate SQLite tables, and retry syncs."""
    settings.validate_production_config()
    init_database(engine)

    if settings.google_sheets_configured:
        db = SessionLocal()
        try:
            sync_pending_records(db)
        except Exception:
            logger.warning("Startup Google Sheets pending-sync sweep encountered an error.")
        finally:
            db.close()

    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Backend API for the Green Permits Buyer-Seller Registration Portal.",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)


@app.middleware("http")
async def security_and_size_middleware(request: Request, call_next: Any) -> Any:
    """Enforce maximum request body size and attach defensive HTTP headers."""
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > settings.max_request_body_bytes:
                return JSONResponse(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    content={"detail": "Request payload is too large."},
                )
        except ValueError:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"detail": "Invalid Content-Length header."},
            )

    if request.method in {"POST", "PUT", "PATCH"}:
        body = await request.body()
        if len(body) > settings.max_request_body_bytes:
            return JSONResponse(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                content={"detail": "Request payload is too large."},
            )

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/api/employee") or request.url.path.startswith("/api/admin"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(registrations_router)
app.include_router(employee_router)
app.include_router(admin_router)


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, Any]:
    """Return API, database, and safe Google Sheets configuration status."""
    db_status = "ok"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"

    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "database": db_status,
        "googleSheets": {
            "enabled": settings.google_sheets_enabled,
            "configured": settings.google_sheets_configured,
        },
    }
