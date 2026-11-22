"""Sustainable alternatives with a transparent, affiliate-neutral score (SRS-F-041)."""
from __future__ import annotations

from app.core import config
from app.core.schemas import Household
from app.modules.impact import WORKDAYS_PER_MONTH

WEIGHTS = {"impact": 0.5, "cost_fit": 0.3, "effort": 0.2}
BUDGET_LIMIT = {"free": 0, "under500": 500, "under5000": 5000, "flexible": 10_000_000}
CO2E_PER_PM25_G = 0.2  # Normalises PM2.5 grams and CO2e kilograms onto one impact scale.


def _monthly(item: dict, household: Household) -> dict | None:
    factors = config.factors()
    kind = item["kind"]
    if kind == "fixed":
        allowed = item.get("when_heating")
        if allowed and household.heating not in allowed:
            return None
        return dict(item["monthly"])
    if kind == "cooking":
        if household.cooking_fuel not in item["from"]:
            return None
        start, target = factors["cooking_monthly"][household.cooking_fuel], factors["cooking_monthly"][item["to"]]
        return {key: round(start[key] - target[key], 1) for key in ("pm25_g", "co2e_kg", "inr")}
    if household.commute_mode not in item["from"] or household.commute_km <= 0:
        return None
    if household.commute_km > item.get("max_km", 1000):
        return None
    start = factors["transport"][household.commute_mode]
    monthly_km = household.commute_km * 2 * WORKDAYS_PER_MONTH
    if kind == "transport_share":
        share = item["share"]
        return {
            "pm25_g": round(start["pm25_g_km"] * share * monthly_km, 1),
            "co2e_kg": round(start["co2e_kg_km"] * share * monthly_km, 1),
            "inr": round(start["inr_km"] * share * monthly_km),
        }
    target = factors["transport"][item["to"]]
    return {
        "pm25_g": round((start["pm25_g_km"] - target["pm25_g_km"]) * monthly_km, 1),
        "co2e_kg": round((start["co2e_kg_km"] - target["co2e_kg_km"]) * monthly_km, 1),
        "inr": round((start["inr_km"] - target["inr_km"]) * monthly_km),
    }


def rank(household: Household, language: str, category: str | None = None) -> dict:
    rows = []
    for item in config.alternatives():
        if category and item["category"] != category:
            continue
        monthly = _monthly(item, household)
        if monthly is None:
            continue
        rows.append((item, monthly, max(0.0, monthly["pm25_g"] * CO2E_PER_PM25_G + monthly["co2e_kg"])))

    largest = max((row[2] for row in rows), default=1) or 1
    limit = BUDGET_LIMIT[household.budget]
    results = []
    for item, monthly, raw_impact in rows:
        upfront = item["upfront_inr"]
        impact_score = raw_impact / largest
        cost_score = 1.0 if upfront <= limit else max(0.0, 1 - (upfront - limit) / max(upfront, 1))
        effort_score = (3 - item["effort"]) / 2
        score = WEIGHTS["impact"] * impact_score + WEIGHTS["cost_fit"] * cost_score + WEIGHTS["effort"] * effort_score
        payback = round(upfront / monthly["inr"], 1) if upfront > 0 and monthly["inr"] > 0 else None
        results.append({
            "id": item["id"],
            "category": item["category"],
            "title": item["title"][language],
            "detail": item["detail"][language],
            "upfront_inr": upfront,
            "effort": item["effort"],
            "monthly": monthly,
            "payback_months": payback,
            "within_budget": upfront <= limit,
            "score": round(score * 100),
            "score_parts": {
                "impact": round(impact_score * 100),
                "cost_fit": round(cost_score * 100),
                "effort": round(effort_score * 100),
            },
        })
    results.sort(key=lambda row: row["score"], reverse=True)
    return {"weights": WEIGHTS, "factors_version": config.factors()["version"], "items": results}
