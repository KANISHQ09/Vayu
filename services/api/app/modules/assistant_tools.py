"""Allow-listed tools the assistant may call. All numbers come from these engines."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Any

from google.genai import types

from app.core import config
from app.core.schemas import Household
from app.core.types import JsonDict
from app.modules import airdata, alternatives, plan
from app.modules.impact import ImpactEngine

AIR_UNAVAILABLE = {
    "unavailable": True,
    "note": "Live air data is unavailable right now. Say so plainly. Do not state any AQI, PM2.5, forecast time or impact number.",
}
CATEGORIES = ["transport", "cooking", "heating", "waste", "shopping", "community"]

TOOLS = types.Tool(
    function_declarations=[
        types.FunctionDeclaration(
            name="get_air_quality",
            description="Get current PM2.5, PM10, AQI (CPCB and US) and weather for the household's city. Use for any question about air right now.",
        ),
        types.FunctionDeclaration(
            name="get_forecast",
            description="Get the hourly PM2.5 forecast for the household's city, with the cleanest and worst hours. Use for questions about when to go out or open windows.",
            parameters_json_schema={
                "type": "object",
                "properties": {"hours": {"type": "integer", "description": "Hours ahead, from 1 to 72."}},
                "required": ["hours"],
            },
        ),
        types.FunctionDeclaration(
            name="get_plan",
            description="Get today's personalised plan: time-blocked actions and the combined exposure reduction.",
        ),
        types.FunctionDeclaration(
            name="compute_impact",
            description="Compute the exposure and emissions impact of one or more catalogue actions for this household today. Returns low, central and high values.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "action_ids": {"type": "array", "items": {"type": "string", "enum": sorted(config.actions())}}
                },
                "required": ["action_ids"],
            },
        ),
        types.FunctionDeclaration(
            name="search_alternatives",
            description="List ranked lower-emission alternatives for this household with cost, payback and monthly savings.",
            parameters_json_schema={
                "type": "object",
                "properties": {"category": {"type": "string", "enum": CATEGORIES}},
                "required": ["category"],
            },
        ),
    ]
)


async def _air_quality(_: JsonDict, household: Household, __: str) -> JsonDict:
    payload = await airdata.now_payload(household.city)
    return AIR_UNAVAILABLE if payload.get("source") == "demo" else payload


async def _forecast(tool_input: JsonDict, household: Household, _: str) -> JsonDict:
    hours = tool_input.get("hours", 24)
    hours = max(1, min(72, hours if isinstance(hours, int) else 24))
    forecast = await airdata.forecast_payload(household.city, hours)
    if forecast.get("source") == "demo":
        return AIR_UNAVAILABLE
    rows = [{"time": h["time"], "pm25": h["pm25"], "cpcb_aqi": h["aqi"]["cpcb"]["aqi"]} for h in forecast["hours"]]
    return {
        "source": forecast["source"],
        "confidence": forecast["confidence"],
        "cleanest": min(rows, key=lambda row: row["pm25"]),
        "worst": max(rows, key=lambda row: row["pm25"]),
        "hours": rows,
    }


def _plan_item(item: JsonDict) -> JsonDict:
    impact = item["impact"]
    return {
        **{key: item[key] for key in ("action_id", "title", "time_window", "how", "why")},
        "impact_percent": impact["percent"] if impact else None,
        "delta_24h_pm25": impact["delta_24h_pm25"] if impact else None,
    }


async def _plan(_: JsonDict, household: Household, language: str) -> JsonDict:
    result = await plan.build_plan(household, language)
    if result["air"]["source"] == "demo":
        return {**AIR_UNAVAILABLE, "action_titles": [item["title"] for item in result["items"]]}
    return {
        "narrative": result["narrative"],
        "items": [_plan_item(item) for item in result["items"]],
        "combined_percent": result["summary"]["impact"]["percent"],
        "before_24h": result["summary"]["before_24h"],
        "after_24h": result["summary"]["after_24h"],
    }


async def _impact(tool_input: JsonDict, household: Household, language: str) -> JsonDict:
    ids = [item for item in tool_input.get("action_ids", []) if item in config.actions()]
    if not ids:
        raise ValueError("No valid action_ids")
    series = await airdata.get_series(household.city)
    if series["source"] == "demo":
        return AIR_UNAVAILABLE
    return {"action_ids": ids, **ImpactEngine(household, airdata.today_pm25(series), language).impact(ids)}


async def _alternatives(tool_input: JsonDict, household: Household, language: str) -> JsonDict:
    ranked = alternatives.rank(household, language, tool_input.get("category"))
    return {
        "note": "Monthly values are savings versus the household's current habit. A negative value means that measure gets worse or costs more.",
        "options": [
            {
                "title": item["title"],
                "detail": item["detail"],
                "upfront_cost_inr": item["upfront_inr"],
                "payback_months": item["payback_months"],
                "within_budget": item["within_budget"],
                "monthly_pm25_emissions_avoided_g": item["monthly"]["pm25_g"],
                "monthly_co2e_avoided_kg": item["monthly"]["co2e_kg"],
                "monthly_money_saved_inr": item["monthly"]["inr"],
            }
            for item in ranked["items"]
        ],
    }


TOOL_HANDLERS: dict[str, Callable[[JsonDict, Household, str], Awaitable[dict[str, Any]]]] = {
    "get_air_quality": _air_quality,
    "get_forecast": _forecast,
    "get_plan": _plan,
    "compute_impact": _impact,
    "search_alternatives": _alternatives,
}


async def run_tool(name: str, tool_input: JsonDict, household: Household, language: str) -> JsonDict:
    """Run one model-requested tool against the deterministic engine."""
    handler = TOOL_HANDLERS.get(name)
    if handler is None:
        raise ValueError(f"Tool not allowed: {name}")
    return await handler(tool_input, household, language)
