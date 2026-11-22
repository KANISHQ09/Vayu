"""Global spend guard for AI chats.

Hosted deployments run several API instances, so the caps live in Redis. If Redis
is missing or failing in production, AI is refused and users get rules-only answers.
"""

from __future__ import annotations

import logging
import time
from collections import deque
from datetime import UTC, datetime

import httpx

from app.core import config

SECONDS_PER_MINUTE = 60
SECONDS_PER_DAY = 86_400
log = logging.getLogger("vayu.limits")
REDIS_TIMEOUT_SECONDS = 2.0
# Atomic, so concurrent instances cannot overshoot and refused chats are not counted.
RESERVE_SCRIPT = """
local minute = tonumber(redis.call('GET', KEYS[1]) or '0')
local day = tonumber(redis.call('GET', KEYS[2]) or '0')
if minute >= tonumber(ARGV[1]) or day >= tonumber(ARGV[2]) then return 0 end
redis.call('INCR', KEYS[1]); redis.call('EXPIRE', KEYS[1], 120)
redis.call('INCR', KEYS[2]); redis.call('EXPIRE', KEYS[2], 172800)
return 1
"""

_minute: deque[float] = deque()
_day: deque[float] = deque()


def allow_llm_chat(now: float | None = None) -> bool:
    """In-memory budget for local development."""
    moment = time.monotonic() if now is None else now
    while _minute and moment - _minute[0] >= SECONDS_PER_MINUTE:
        _minute.popleft()
    while _day and moment - _day[0] >= SECONDS_PER_DAY:
        _day.popleft()
    if len(_minute) >= config.LLM_MAX_CHATS_PER_MINUTE or len(_day) >= config.LLM_MAX_CHATS_PER_DAY:
        return False
    _minute.append(moment)
    _day.append(moment)
    return True


async def reserve_llm_chat(transport: httpx.AsyncBaseTransport | None = None) -> bool:
    """Reserve one AI chat against the global budget."""
    if not config.REDIS_REST_URL or not config.REDIS_REST_TOKEN:
        if config.IS_PRODUCTION:
            log.warning("AI disabled: spend-cap store is not configured")
            return False
        return allow_llm_chat()

    now = datetime.now(UTC)
    command = [
        "EVAL",
        RESERVE_SCRIPT,
        "2",
        f"vayu:llm:minute:{now:%Y%m%d%H%M}",
        f"vayu:llm:day:{now:%Y%m%d}",
        str(config.LLM_MAX_CHATS_PER_MINUTE),
        str(config.LLM_MAX_CHATS_PER_DAY),
    ]
    try:
        async with httpx.AsyncClient(timeout=REDIS_TIMEOUT_SECONDS, transport=transport) as client:
            response = await client.post(
                config.REDIS_REST_URL,
                headers={"Authorization": f"Bearer {config.REDIS_REST_TOKEN}"},
                json=command,
            )
        response.raise_for_status()
        return bool(response.json().get("result") == 1)
    except (httpx.HTTPError, ValueError, AttributeError) as error:
        log.warning("AI disabled: spend-cap store failed (%s)", type(error).__name__)
        return False


class ClientRateLimiter:
    """Sliding one-minute limit per client. It is per instance and bounded in memory."""

    MAX_TRACKED_CLIENTS = 10_000

    def __init__(self, per_minute: int) -> None:
        """Allow each client this many requests per minute."""
        self.per_minute = per_minute
        self._hits: dict[str, deque[float]] = {}

    def allow(self, key: str, now: float | None = None) -> bool:
        """Record a request and report whether it is within the limit."""
        moment = time.monotonic() if now is None else now
        if key not in self._hits and len(self._hits) >= self.MAX_TRACKED_CLIENTS:
            self._hits.clear()  # Forged client addresses must not grow memory without limit.
        hits = self._hits.setdefault(key, deque())
        while hits and moment - hits[0] >= SECONDS_PER_MINUTE:
            hits.popleft()
        if len(hits) >= self.per_minute:
            return False
        hits.append(moment)
        return True

    def clear(self) -> None:
        """Forget all recorded requests."""
        self._hits.clear()


def reset() -> None:
    """Clear all in-process limit state."""
    _minute.clear()
    _day.clear()
