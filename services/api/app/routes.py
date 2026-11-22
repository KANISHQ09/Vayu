"""Public API routes."""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse

from app.core import config
from app.core.http import limit_chat, limit_compute, require_city
from app.core.schemas import (
    AlternativesRequest,
    ChatRequest,
    CombinedRequest,
    CommunityRequest,
    IndoorRequest,
    PlanRequest,
)
from app.core.types import JsonDict
from app.modules import airdata, alternatives, assistant, community, plan
from app.modules.impact import ImpactEngine, purifier_check

router = APIRouter()
compute = [Depends(limit_compute)]


@router.get("/health")
async def health() -> JsonDict:
    """Report service health without exposing secrets."""
    if config.IS_PRODUCTION:
        # Booleans only, so a deployment can be diagnosed without exposing any secret.
        has_store = bool(config.REDIS_REST_URL and config.REDIS_REST_TOKEN)
        return {"status": "ok", "ai_setup": {"gemini_key": config.llm_enabled(), "spend_cap_store": has_store}}
    return {
        "status": "ok",
        "llm_enabled": config.llm_enabled(),
        "model": config.LLM_MODEL if config.llm_enabled() else None,
    }


@router.get("/v1/cities")
async def list_cities() -> list[JsonDict]:
    """List supported cities with their coordinates."""
    return [{"id": c["id"], "name": c["name"], "lat": c["lat"], "lon": c["lon"]} for c in config.cities()]


@router.get("/v1/air/now")
async def air_now(city: str = Query("delhi")) -> JsonDict:
    """Return current air quality for a city."""
    require_city(city)
    return await airdata.now_payload(city)


@router.get("/v1/air/forecast")
async def air_forecast(city: str = Query("delhi"), hours: int = Query(72, ge=1, le=72)) -> JsonDict:
    """Return the hourly air forecast for a city."""
    require_city(city)
    return await airdata.forecast_payload(city, hours)


@router.post("/v1/plan/today", dependencies=compute)
async def plan_today(body: PlanRequest) -> JsonDict:
    """Build today's personalised smog plan."""
    require_city(body.household.city)
    return await plan.build_plan(body.household, body.language)


@router.post("/v1/impact/combined", dependencies=compute)
async def impact_combined(body: CombinedRequest) -> JsonDict:
    """Calculate the combined impact of selected actions."""
    require_city(body.household.city)
    return await plan.combined_impact(body.household, body.action_ids, body.language)


@router.post("/v1/indoor/advice", dependencies=compute)
async def indoor_advice(body: IndoorRequest) -> JsonDict:
    """Simulate an Indoor Air Lab configuration."""
    require_city(body.household.city)
    series = await airdata.get_series(body.household.city)
    engine = ImpactEngine(body.household, airdata.today_pm25(series), body.language)
    return {
        **engine.indoor_scenario(body.windows_open_minutes, body.sealed, body.purifier_on, body.cooking_vented),
        "purifier": purifier_check(body.household),
        "air_source": series["source"],
    }


@router.post("/v1/alternatives", dependencies=compute)
async def list_alternatives(body: AlternativesRequest) -> JsonDict:
    """Rank sustainable alternatives for a household."""
    return alternatives.rank(body.household, body.language, body.category)


@router.post("/v1/community/advisory", dependencies=compute)
async def community_advisory(body: CommunityRequest) -> JsonDict:
    """Create a shareable community advisory."""
    require_city(body.city)
    return await community.build_advisory(body)


@router.post("/v1/assistant/chat", dependencies=[Depends(limit_chat)])
async def assistant_chat(body: ChatRequest) -> StreamingResponse:
    """Stream a grounded assistant answer as server-sent events."""
    require_city(body.household.city)

    async def stream() -> AsyncIterator[str]:
        try:
            async for item in assistant.chat_events(body):
                yield f"event: {item['event']}\ndata: {json.dumps(item['data'], ensure_ascii=False)}\n\n"
        except Exception:  # The stream has started, so report failure in-band.
            logging.getLogger("vayu.assistant").exception("Chat stream failed")
            yield 'event: error\ndata: {"code":"assistant_unavailable"}\n\n'

    return StreamingResponse(
        stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )
