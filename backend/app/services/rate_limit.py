from __future__ import annotations

import math
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from app.config import settings


class SlidingWindowRateLimiter:
    """Lightweight in-process sliding-window rate limiter per client IP and bucket.

    Note: In-memory state applies per worker process. Run a single Uvicorn worker
    with SQLite or enforce distributed rate limits at the reverse proxy/CDN.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._events: dict[str, deque[float]] = defaultdict(deque)

    def check(self, bucket: str, client_key: str, max_attempts: int, window_seconds: int) -> None:
        if max_attempts <= 0 or window_seconds <= 0:
            return

        key = f"{bucket}:{client_key}"
        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            queue = self._events[key]
            while queue and queue[0] <= cutoff:
                queue.popleft()

            if len(queue) >= max_attempts:
                retry_after = max(1, math.ceil(window_seconds - (now - queue[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please wait a few minutes and try again.",
                    headers={"Retry-After": str(retry_after)},
                )

            queue.append(now)

    def reset(self) -> None:
        with self._lock:
            self._events.clear()


rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    """Extract client IP, trusting X-Forwarded-For only when explicitly enabled."""
    if settings.trust_proxy_headers:
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            first_hop = forwarded_for.split(",")[0].strip()
            if first_hop:
                return first_hop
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
