import logging
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging, request_id_ctx
from app.database import engine, init_database
from app.models import registration as _registration_models  # noqa: F401
from app.routers import (
    admin_router,
    employee_router,
    health_router,
    registrations_router,
)
from app.services.redis_client import close_redis_client

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Validate production security config, initialize dev tables if enabled, and clean up on shutdown."""
    configure_logging()
    settings.validate_production_config()
    if settings.auto_create_tables:
        init_database(engine)

    logger.info("Green Permits API started (env=%s).", settings.app_env)
    try:
        yield
    finally:
        close_redis_client()
        engine.dispose()
        logger.info("Green Permits API shut down cleanly.")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Versioned backend API for the Green Permits Buyer-Seller Registration Portal.",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)

register_exception_handlers(app)


@app.middleware("http")
async def security_correlation_and_size_middleware(
    request: Request, call_next: Any
) -> Any:
    """Attach correlation ID, enforce max request size, log request metrics, and set headers."""
    raw_req_id = request.headers.get("X-Request-ID", "").strip()
    request_id = raw_req_id[:64] if raw_req_id else uuid.uuid4().hex
    request.state.request_id = request_id
    token = request_id_ctx.set(request_id)
    started_at = time.monotonic()

    try:
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > settings.max_request_body_bytes:
                    return JSONResponse(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        content={
                            "detail": "Request payload is too large.",
                            "errorCode": "payload_too_large",
                            "requestId": request_id,
                        },
                    )
            except ValueError:
                return JSONResponse(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    content={
                        "detail": "Invalid Content-Length header.",
                        "errorCode": "invalid_content_length",
                        "requestId": request_id,
                    },
                )

        if request.method in {"POST", "PUT", "PATCH"}:
            body = await request.body()
            if len(body) > settings.max_request_body_bytes:
                return JSONResponse(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    content={
                        "detail": "Request payload is too large.",
                        "errorCode": "payload_too_large",
                        "requestId": request_id,
                    },
                )

        response = await call_next(request)
        duration_ms = round((time.monotonic() - started_at) * 1000, 2)

        response.headers["X-Request-ID"] = request_id
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")

        path = request.url.path
        if (
            path.startswith("/api/v1/employee")
            or path.startswith("/api/v1/admin")
            or path.startswith("/api/employee")
            or path.startswith("/api/admin")
        ):
            response.headers["Cache-Control"] = "no-store"

        # Mark legacy unversioned /api/* paths (except /api/health*) as deprecated aliases.
        if (
            path.startswith("/api/")
            and not path.startswith("/api/v1/")
            and not path.startswith("/api/health")
        ):
            response.headers.setdefault("Deprecation", "true")
            successor = f"/api/v1{path[len('/api'):]}"
            response.headers.setdefault(
                "Link", f'<{successor}>; rel="successor-version"'
            )

        logger.info(
            "HTTP %s %s -> %s (%.2fms)",
            request.method,
            path,
            response.status_code,
            duration_ms,
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )
        return response
    finally:
        request_id_ctx.reset(token)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "Idempotency-Key", "X-Request-ID"],
    expose_headers=["X-Request-ID", "Content-Disposition"],
)

# Primary versioned API routes (/api/v1/...)
for router in (health_router, registrations_router, employee_router, admin_router):
    app.include_router(router, prefix="/api/v1")

# Backward-compatible unversioned aliases (/api/...) preserved during migration
for router in (health_router, registrations_router, employee_router, admin_router):
    app.include_router(router, prefix="/api", include_in_schema=False)
