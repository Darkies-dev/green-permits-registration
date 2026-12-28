from __future__ import annotations

import ipaddress
import logging
import math
import threading
import time
import uuid
from collections import defaultdict, deque
from typing import Protocol

from fastapi import HTTPException, Request, status
from redis.exceptions import RedisError

from app.config import settings
from app.core.metrics import metrics
from app.services.redis_client import get_redis_client

logger = logging.getLogger(__name__)


class RateLimiterBackend(Protocol):
    def check(
        self, bucket: str, client_key: str, max_attempts: int, window_seconds: int
    ) -> None: ...


class InMemoryRateLimiterBackend:
    """Process-local sliding-window rate limiter for local development or Redis fallback."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._events: dict[str, deque[float]] = defaultdict(deque)

    def check(
        self, bucket: str, client_key: str, max_attempts: int, window_seconds: int
    ) -> None:
        key = f"{bucket}:{client_key}"
        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            queue = self._events[key]
            while queue and queue[0] <= cutoff:
                queue.popleft()

            if len(queue) >= max_attempts:
                retry_after = max(1, math.ceil(window_seconds - (now - queue[0])))
                metrics.increment("rate_limited_requests")
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait a few minutes and try again.",
                    headers={"Retry-After": str(retry_after)},
                )

            queue.append(now)

    def reset(self) -> None:
        with self._lock:
            self._events.clear()


class RedisRateLimiterBackend:
    """Distributed sliding-window rate limiter using Redis sorted sets."""

    _SLIDING_WINDOW_LUA = """
    local key = KEYS[1]
    local now_ms = tonumber(ARGV[1])
    local window_ms = tonumber(ARGV[2])
    local max_attempts = tonumber(ARGV[3])
    local member = ARGV[4]

    redis.call('ZREMRANGEBYSCORE', key, 0, now_ms - window_ms)
    local current = redis.call('ZCARD', key)
    if current >= max_attempts then
        local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
        local retry_ms = window_ms
        if oldest and #oldest >= 2 then
            retry_ms = math.max(1000, window_ms - (now_ms - tonumber(oldest[2])))
        end
        return {0, math.ceil(retry_ms / 1000)}
    end
    redis.call('ZADD', key, now_ms, member)
    redis.call('PEXPIRE', key, window_ms)
    return {1, 0}
    """

    def __init__(self, fallback: InMemoryRateLimiterBackend) -> None:
        self._fallback = fallback

    def _handle_redis_unavailable(
        self, bucket: str, client_key: str, max_attempts: int, window_seconds: int
    ) -> None:
        if settings.is_production and settings.require_redis_in_production:
            metrics.increment("rate_limit_backend_unavailable")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Rate-limiting service is temporarily unavailable. Please try again shortly.",
                headers={"Retry-After": "10"},
            )
        self._fallback.check(bucket, client_key, max_attempts, window_seconds)

    def check(
        self, bucket: str, client_key: str, max_attempts: int, window_seconds: int
    ) -> None:
        client = get_redis_client()
        if client is None:
            self._handle_redis_unavailable(bucket, client_key, max_attempts, window_seconds)
            return

        redis_key = f"{settings.redis_key_prefix}:ratelimit:{bucket}:{client_key}"
        now_ms = int(time.time() * 1000)
        window_ms = window_seconds * 1000
        member = f"{now_ms}:{uuid.uuid4().hex[:8]}"

        try:
            result = client.eval(
                self._SLIDING_WINDOW_LUA,
                1,
                redis_key,
                now_ms,
                window_ms,
                max_attempts,
                member,
            )
            allowed = int(result[0]) == 1
            retry_after = int(result[1])
        except RedisError as exc:
            logger.warning(
                "Redis unavailable during rate limit check (%s).",
                type(exc).__name__,
            )
            self._handle_redis_unavailable(bucket, client_key, max_attempts, window_seconds)
            return

        if not allowed:
            metrics.increment("rate_limited_requests")
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please wait a few minutes and try again.",
                headers={"Retry-After": str(max(1, retry_after))},
            )


class SharedRateLimiter:
    """Routes rate limiting to Redis when configured, with automatic safe fallback."""

    def __init__(self) -> None:
        self._memory = InMemoryRateLimiterBackend()
        self._redis = RedisRateLimiterBackend(self._memory)

    def check(
        self, bucket: str, client_key: str, max_attempts: int, window_seconds: int
    ) -> None:
        if max_attempts <= 0 or window_seconds <= 0:
            return
        if settings.redis_configured:
            self._redis.check(bucket, client_key, max_attempts, window_seconds)
        else:
            self._memory.check(bucket, client_key, max_attempts, window_seconds)

    def reset(self) -> None:
        self._memory.reset()


rate_limiter = SharedRateLimiter()


def _parse_valid_ip(candidate: str | None) -> str | None:
    if not candidate:
        return None
    cleaned = candidate.strip()
    try:
        return str(ipaddress.ip_address(cleaned))
    except ValueError:
        return None


def get_client_ip(request: Request) -> str:
    """Extract client IP, trusting proxy headers only when behind a configured proxy.

    When trust_proxy_headers=True (e.g. behind Nginx setting X-Real-IP $remote_addr
    and appending to X-Forwarded-For), prefer X-Real-IP and then the rightmost valid
    X-Forwarded-For hop so client-supplied left-hand headers cannot spoof the IP.
    """
    if settings.trust_proxy_headers:
        real_ip = _parse_valid_ip(request.headers.get("X-Real-IP"))
        if real_ip:
            return real_ip
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            for hop in reversed(forwarded_for.split(",")):
                valid_hop = _parse_valid_ip(hop)
                if valid_hop:
                    return valid_hop
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_login_rate_limit(request: Request) -> None:
    rate_limiter.check(
        bucket="employee_login",
        client_key=get_client_ip(request),
        max_attempts=settings.login_rate_limit_max_attempts,
        window_seconds=settings.login_rate_limit_window_seconds,
    )


def enforce_registration_rate_limit(request: Request) -> None:
    rate_limiter.check(
        bucket="public_registration",
        client_key=get_client_ip(request),
        max_attempts=settings.registration_rate_limit_max_attempts,
        window_seconds=settings.registration_rate_limit_window_seconds,
    )
