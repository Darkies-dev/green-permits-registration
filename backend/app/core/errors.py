from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.core.logging import request_id_ctx

logger = logging.getLogger(__name__)


def _error_payload(
    detail: Any,
    error_code: str,
    request_id: str | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "detail": detail,
        "errorCode": error_code,
    }
    rid = request_id or request_id_ctx.get("")
    if rid:
        payload["requestId"] = rid
    return payload


def register_exception_handlers(app: FastAPI) -> None:
    """Install consistent exception handlers without leaking stack traces or PII."""

    @app.exception_handler(HTTPException)
    async def http_exception_handler(
        request: Request, exc: HTTPException
    ) -> JSONResponse:
        rid = getattr(request.state, "request_id", "") or request_id_ctx.get("")
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(
                detail=exc.detail,
                error_code=f"http_{exc.status_code}",
                request_id=rid,
            ),
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        rid = getattr(request.state, "request_id", "") or request_id_ctx.get("")
        return JSONResponse(
            status_code=422,
            content=_error_payload(
                detail=jsonable_encoder(exc.errors()),
                error_code="validation_error",
                request_id=rid,
            ),
        )

    @app.exception_handler(SQLAlchemyError)
    async def sqlalchemy_exception_handler(
        request: Request, exc: SQLAlchemyError
    ) -> JSONResponse:
        rid = getattr(request.state, "request_id", "") or request_id_ctx.get("")
        logger.error("Database error during request (%s)", type(exc).__name__)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=_error_payload(
                detail="Database service is temporarily unavailable. Please try again.",
                error_code="database_unavailable",
                request_id=rid,
            ),
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        rid = getattr(request.state, "request_id", "") or request_id_ctx.get("")
        logger.error("Unhandled error during request (%s)", type(exc).__name__)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_error_payload(
                detail="An unexpected internal error occurred.",
                error_code="internal_error",
                request_id=rid,
            ),
        )
