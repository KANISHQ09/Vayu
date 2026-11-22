"""HTTP plumbing shared by the API routes."""

from __future__ import annotations

import uuid

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core import config
from app.core.limits import ClientRateLimiter

CHAT_LIMIT_PER_MINUTE = 20
# Generous enough for the Indoor Lab sliders, while blocking scripted abuse of the simulation.
COMPUTE_LIMIT_PER_MINUTE = 120

chat_limiter = ClientRateLimiter(CHAT_LIMIT_PER_MINUTE)
compute_limiter = ClientRateLimiter(COMPUTE_LIMIT_PER_MINUTE)


class StripApiPrefix:
    """Vercel forwards /api/... unchanged, while routes are defined without the prefix."""

    def __init__(self, inner: ASGIApp) -> None:
        """Wrap the next ASGI application."""
        self.inner = inner

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Remove a leading /api from the request path."""
        if scope["type"] == "http" and (scope["path"] == "/api" or scope["path"].startswith("/api/")):
            path = scope["path"][4:] or "/"
            scope = {**scope, "path": path, "raw_path": path.encode()}
        await self.inner(scope, receive, send)


def error_response(status: int, code: str, message: str, details: object = None) -> JSONResponse:
    """Build the API's standard JSON error body."""
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message, "details": details, "trace_id": uuid.uuid4().hex}},
    )


def client_key(request: Request) -> str:
    """Identify the caller for rate limiting."""
    if config.TRUST_PROXY:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        if forwarded:
            return forwarded[:64]
    return request.client.host if request.client else "unknown"


def limit_chat(request: Request) -> None:
    """Reject callers over the assistant rate limit."""
    if not chat_limiter.allow(client_key(request)):
        raise HTTPException(status_code=429, detail="Too many messages. Please wait a minute.")


def limit_compute(request: Request) -> None:
    """Reject callers over the simulation rate limit."""
    if not compute_limiter.allow(client_key(request)):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute.")


def require_city(city_id: str) -> None:
    """Reject requests for an unsupported city."""
    if config.city(city_id) is None:
        raise HTTPException(status_code=404, detail="Unknown city")
