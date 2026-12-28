from __future__ import annotations

import json
import logging
from types import SimpleNamespace

from fastapi import HTTPException

from app.config import Settings, settings
from app.core.logging import JsonLogFormatter, PIIRedactingFilter
from app.services.rate_limit import SharedRateLimiter, get_client_ip
from app.services.redis_client import check_redis_health


def test_pii_redacting_log_filter_masks_emails_phones_and_tokens() -> None:
    record = logging.LogRecord(
        name="greenpermits.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=10,
        msg="Failed for buyer@company.in phone +91 98765 43210 Authorization: Bearer abc.def.ghi",
        args=(),
        exc_info=None,
    )
    pii_filter = PIIRedactingFilter()
    assert pii_filter.filter(record) is True

    formatted = JsonLogFormatter().format(record)
    parsed = json.loads(formatted)
    msg = parsed["message"]
    assert "buyer@company.in" not in msg
    assert "98765 43210" not in msg
    assert "abc.def.ghi" not in msg
    assert "[REDACTED_EMAIL]" in msg
    assert "[REDACTED_PHONE]" in msg
    assert "Bearer [REDACTED]" in msg


def test_rate_limiter_enforces_limit_with_in_memory_fallback() -> None:
    limiter = SharedRateLimiter()
    for _ in range(3):
        limiter.check("login", "127.0.0.1", max_attempts=3, window_seconds=60)

    try:
        limiter.check("login", "127.0.0.1", max_attempts=3, window_seconds=60)
    except HTTPException as exc:
        assert exc.status_code == 429
        assert int(exc.headers["Retry-After"]) >= 1
    else:
        raise AssertionError("Expected HTTP 429 when limit exceeded.")


def test_forwarding_headers_cannot_spoof_client_ip() -> None:
    req = SimpleNamespace(
        headers={
            "X-Forwarded-For": "1.2.3.4, 203.0.113.99",
            "X-Real-IP": "203.0.113.50",
        },
        client=SimpleNamespace(host="198.51.100.10"),
    )

    settings.trust_proxy_headers = False
    assert get_client_ip(req) == "198.51.100.10"

    settings.trust_proxy_headers = True
    # X-Real-IP set directly by Nginx takes precedence over spoofable left X-Forwarded-For
    assert get_client_ip(req) == "203.0.113.50"

    # Without X-Real-IP, rightmost valid XFF hop prevents left-hand spoofing
    req_xff_only = SimpleNamespace(
        headers={"X-Forwarded-For": "1.2.3.4, 203.0.113.99"},
        client=SimpleNamespace(host="10.0.0.2"),
    )
    assert get_client_ip(req_xff_only) == "203.0.113.99"


def test_strict_production_redis_fails_closed_when_unavailable(monkeypatch) -> None:
    bad_prod = Settings(
        app_env="production",
        frontend_origin="https://portal.greenpermits.in",
        employee_username="admin",
        employee_password="StrongPassword123!",
        jwt_secret_key="a_very_secure_production_secret_key_over_32_chars",
        redis_url="redis://127.0.0.1:59999/0",
        require_redis_in_production=True,
    )
    try:
        bad_prod.validate_production_config()
    except RuntimeError as exc:
        assert "redis" in str(exc).lower()
    else:
        raise AssertionError("Expected production startup failure when required Redis is unreachable.")

    # Also verify runtime limiter fails closed with 503 instead of silent memory fallback
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "require_redis_in_production", True)
    monkeypatch.setattr(settings, "redis_url", "redis://127.0.0.1:59999/0")
    limiter = SharedRateLimiter()
    try:
        limiter.check("login", "203.0.113.10", max_attempts=5, window_seconds=60)
    except HTTPException as exc:
        assert exc.status_code == 503
    else:
        raise AssertionError("Expected HTTP 503 instead of silent in-memory fallback.")


def test_redis_shared_rate_limiter_when_redis_configured() -> None:
    if not settings.redis_configured:
        return

    assert check_redis_health() == "ok"
    limiter_a = SharedRateLimiter()
    limiter_b = SharedRateLimiter()

    limiter_a.check("shared_test", "192.0.2.5", max_attempts=2, window_seconds=30)
    limiter_b.check("shared_test", "192.0.2.5", max_attempts=2, window_seconds=30)

    try:
        limiter_a.check("shared_test", "192.0.2.5", max_attempts=2, window_seconds=30)
    except HTTPException as exc:
        assert exc.status_code == 429
        assert int(exc.headers["Retry-After"]) >= 1
    else:
        raise AssertionError("Expected shared Redis counter to trigger HTTP 429.")
