"""Sustainable alternatives with a transparent, affiliate-neutral score (SRS-F-041)."""

from __future__ import annotations

from app.core import config
from app.core.schemas import Household
from app.core.types import JsonDict
from app.modules.scenario import WORKDAYS_PER_MONTH

WEIGHTS = {"impact": 0.5, "cost_fit": 0.3, "effort": 0.2}
BUDGET_LIMIT = {"free": 0, "under500": 500, "under5000": 5000, "flexible": 10_000_000}
CO2E_PER_PM25_G = 0.2  # Normalises PM2.5 grams and CO2e kilograms onto one impact scale.
DEFAULT_MAX_KM = 1000
MAX_EFFORT = 3


def _fixed_monthly(item: JsonDict, household: Household) -> JsonDict | None:
    allowed = item.get("when_heating")
    if allowed and household.heating not in allowed:
        return None
    return dict(item["monthly"])


def _cooking_monthly(item: JsonDict, household: Household) -> JsonDict | None:
    if household.cooking_fuel not in item["from"]:
        return None
    table = config.factors()["cooking_monthly"]
    start, target = table[household.cooking_fuel], table[item["to"]]
    return {key: round(start[key] - target[key], 1) for key in ("pm25_g", "co2e_kg", "inr")}


def _transport_monthly(item: JsonDict, household: Household) -> JsonDict | None:
    if household.commute_mode not in item["from"] or household.commute_km <= 0:
        return None
    if household.commute_km > item.get("max_km", DEFAULT_MAX_KM):
        return None
    table = config.factors()["transport"]
    start = table[household.commute_mode]
    monthly_km = household.commute_km * 2 * WORKDAYS_PER_MONTH
    if item["kind"] == "transport_share":
        share = item["share"]
        return {
            "pm25_g": round(start["pm25_g_km"] * share * monthly_km, 1),
            "co2e_kg": round(start["co2e_kg_km"] * share * monthly_km, 1),
            "inr": round(start["inr_km"] * share * monthly_km),
        }
    target = table[item["to"]]
    return {
        "pm25_g": round((start["pm25_g_km"] - target["pm25_g_km"]) * monthly_km, 1),
        "co2e_kg": round((start["co2e_kg_km"] - target["co2e_kg_km"]) * monthly_km, 1),
        "inr": round((start["inr_km"] - target["inr_km"]) * monthly_km),
    }


def _monthly(item: JsonDict, household: Household) -> JsonDict | None:
    if item["kind"] == "fixed":
        return _fixed_monthly(item, household)
    if item["kind"] == "cooking":
        return _cooking_monthly(item, household)
    return _transport_monthly(item, household)


def _raw_impact(monthly: JsonDict) -> float:
    return max(0.0, float(monthly["pm25_g"]) * CO2E_PER_PM25_G + float(monthly["co2e_kg"]))


def _scored_item(item: JsonDict, monthly: JsonDict, largest: float, limit: int, language: str) -> JsonDict:
    upfront = item["upfront_inr"]
    impact_score = _raw_impact(monthly) / largest
    cost_score = 1.0 if upfront <= limit else max(0.0, 1 - (upfront - limit) / max(upfront, 1))
    effort_score = (MAX_EFFORT - item["effort"]) / (MAX_EFFORT - 1)
    score = WEIGHTS["impact"] * impact_score + WEIGHTS["cost_fit"] * cost_score + WEIGHTS["effort"] * effort_score
    return {
        "id": item["id"],
        "category": item["category"],
        "title": item["title"][language],
        "detail": item["detail"][language],
        "upfront_inr": upfront,
        "effort": item["effort"],
        "monthly": monthly,
        "payback_months": round(upfront / monthly["inr"], 1) if upfront > 0 and monthly["inr"] > 0 else None,
        "within_budget": upfront <= limit,
        "score": round(score * 100),
        "score_parts": {
            "impact": round(impact_score * 100),
            "cost_fit": round(cost_score * 100),
            "effort": round(effort_score * 100),
        },
    }


def rank(household: Household, language: str, category: str | None = None) -> JsonDict:
    """Score every alternative that applies to this household, best first."""
    rows = []
    for item in config.alternatives():
        if category and item["category"] != category:
            continue
        monthly = _monthly(item, household)
        if monthly is not None:
            rows.append((item, monthly))

    largest = max((_raw_impact(monthly) for _, monthly in rows), default=1) or 1
    limit = BUDGET_LIMIT[household.budget]
    results = [_scored_item(item, monthly, largest, limit, language) for item, monthly in rows]
    results.sort(key=lambda row: row["score"], reverse=True)
    return {"weights": WEIGHTS, "factors_version": config.factors()["version"], "items": results}


def best_swap(household: Household, language: str) -> JsonDict | None:
    """The top-ranked affordable switch that cuts both PM2.5 and CO2e for this household."""
    items: list[JsonDict] = rank(household, language)["items"]
    for item in items:
        monthly = item["monthly"]
        if item["within_budget"] and monthly["pm25_g"] > 0 and monthly["co2e_kg"] > 0:
            return item
    return None
