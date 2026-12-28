from __future__ import annotations

import logging
import threading

import redis
from redis.exceptions import RedisError

from app.config import settings

logger = logging.getLogger(__name__)

_client_lock = threading.Lock()
_redis_client: redis.Redis | None = None
_redis_url_cached: str = ""


def get_redis_client() -> redis.Redis | None:
    """Return a lazily-initialized Redis client if REDIS_URL is configured."""
    global _redis_client, _redis_url_cached

    configured_url = settings.redis_url.strip()
    if not configured_url:
        return None

    with _client_lock:
        if _redis_client is not None and _redis_url_cached == configured_url:
            return _redis_client
        try:
            _redis_client = redis.Redis.from_url(
                configured_url,
                decode_responses=True,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
                retry_on_timeout=False,
            )
            _redis_url_cached = configured_url
            return _redis_client
        except Exception as exc:
            logger.warning("Failed to initialize Redis client (%s).", type(exc).__name__)
            return None


def check_redis_health() -> str:
    """Return 'disabled', 'ok', or 'unavailable' without throwing exceptions."""
    if not settings.redis_configured:
        return "disabled"

    client = get_redis_client()
    if client is None:
        return "unavailable"

    try:
        client.ping()
        return "ok"
    except RedisError:
        return "unavailable"
    except Exception:
        return "unavailable"


def close_redis_client() -> None:
    global _redis_client, _redis_url_cached
    with _client_lock:
        if _redis_client is not None:
            try:
                _redis_client.close()
            except Exception:
                pass
            _redis_client = None
            _redis_url_cached = ""
