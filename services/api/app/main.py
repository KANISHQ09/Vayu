"""Vayu API: modular monolith entry point."""
from __future__ import annotations

import json
import logging
import time
import uuid
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from app.core import config
from app.core.schemas import AlternativesRequest, ChatRequest, CombinedRequest, IndoorRequest, PlanRequest
from app.modules import airdata, alternatives, assistant, plan
from app.modules.impact import ImpactEngine, purifier_check

logging.basicConfig(level=logging.INFO, format='{"level":"%(levelname)s","logger":"%(name)s","message":"%(message)s"}')
_docs = {"docs_url": None, "redoc_url": None, "openapi_url": None} if config.IS_PRODUCTION else {}
app = FastAPI(title="Vayu API", version="0.1.0", **_docs)


class StripApiPrefix:
    """Vercel forwards /api/... unchanged, while routes are defined without the prefix."""

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and (scope["path"] == "/api" or scope["path"].startswith("/api/")):
            path = scope["path"][4:] or "/"
            scope = {**scope, "path": path, "raw_path": path.encode()}
        await self.inner(scope, receive, send)


app.add_middleware(StripApiPrefix)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

CHAT_LIMIT_PER_MINUTE = 20
MAX_TRACKED_CLIENTS = 10_000
_chat_hits: dict[str, deque] = defaultdict(deque)


def _envelope(status: int, code: str, message: str, details=None) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message, "details": details, "trace_id": uuid.uuid4().hex}})


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, error: RequestValidationError):
    details = [{"field": ".".join(str(part) for part in item["loc"]), "message": item["msg"]} for item in error.errors()]
    return _envelope(422, "invalid_input", "Some fields need attention.", details)


@app.exception_handler(HTTPException)
async def http_error(_: Request, error: HTTPException):
    return _envelope(error.status_code, "request_failed", str(error.detail))


def _require_city(city_id: str) -> None:
    if config.city(city_id) is None:
        raise HTTPException(status_code=404, detail="Unknown city")


def _client_key(request: Request) -> str:
    if config.TRUST_PROXY:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        if forwarded:
            return forwarded[:64]
    return request.client.host if request.client else "unknown"


def _rate_limit(request: Request) -> None:
    if len(_chat_hits) > MAX_TRACKED_CLIENTS:
        _chat_hits.clear()  # Forged client addresses must not grow memory without limit.
    key = _client_key(request)
    now = time.monotonic()
    hits = _chat_hits[key]
    while hits and now - hits[0] > 60:
        hits.popleft()
    if len(hits) >= CHAT_LIMIT_PER_MINUTE:
        raise HTTPException(status_code=429, detail="Too many messages. Please wait a minute.")
    hits.append(now)


@app.get("/health")
async def health():
    if config.IS_PRODUCTION:
        # Booleans only, so a deployment can be diagnosed without exposing any secret.
        has_store = bool(config.REDIS_REST_URL and config.REDIS_REST_TOKEN)
        return {"status": "ok", "ai_setup": {"gemini_key": config.llm_enabled(), "spend_cap_store": has_store}}
    return {"status": "ok", "llm_enabled": config.llm_enabled(), "model": config.LLM_MODEL if config.llm_enabled() else None}


@app.get("/v1/cities")
async def list_cities():
    return [{"id": c["id"], "name": c["name"]} for c in config.cities()]


@app.get("/v1/air/now")
async def air_now(city: str = Query("delhi")):
    _require_city(city)
    return await airdata.now_payload(city)


@app.get("/v1/air/forecast")
async def air_forecast(city: str = Query("delhi"), hours: int = Query(72, ge=1, le=72)):
    _require_city(city)
    return await airdata.forecast_payload(city, hours)


@app.post("/v1/plan/today")
async def plan_today(body: PlanRequest):
    _require_city(body.household.city)
    return await plan.build_plan(body.household, body.language)


@app.post("/v1/impact/combined")
async def impact_combined(body: CombinedRequest):
    _require_city(body.household.city)
    return await plan.combined_impact(body.household, body.action_ids, body.language)


@app.post("/v1/indoor/advice")
async def indoor_advice(body: IndoorRequest):
    _require_city(body.household.city)
    series = await airdata.get_series(body.household.city)
    engine = ImpactEngine(body.household, airdata.today_pm25(series), body.language)
    return {
        **engine.indoor_scenario(body.windows_open_minutes, body.sealed, body.purifier_on, body.cooking_vented),
        "purifier": purifier_check(body.household),
        "air_source": series["source"],
    }


@app.post("/v1/alternatives")
async def list_alternatives(body: AlternativesRequest):
    return alternatives.rank(body.household, body.language, body.category)


@app.post("/v1/assistant/chat")
async def assistant_chat(body: ChatRequest, request: Request):
    _require_city(body.household.city)
    _rate_limit(request)

    async def stream():
        try:
            async for item in assistant.chat_events(body):
                yield f"event: {item['event']}\ndata: {json.dumps(item['data'], ensure_ascii=False)}\n\n"
        except Exception:  # The stream has started, so report failure in-band.
            logging.getLogger("vayu.assistant").exception("Chat stream failed")
            yield 'event: error\ndata: {"code":"assistant_unavailable"}\n\n'

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
