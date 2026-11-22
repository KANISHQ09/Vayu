"""Community advisories and collective-impact estimates. Nothing here is stored."""

from __future__ import annotations

from app.core import config
from app.core.schemas import CommunityRequest
from app.core.types import JsonDict
from app.modules import airdata

LOW_AQI_LIMIT = 100
CAUTION_AQI_LIMIT = 200


def advisory_level(aqi: int) -> str:
    """Map an AQI reading to a group advisory level."""
    if aqi <= LOW_AQI_LIMIT:
        return "low"
    return "caution" if aqi <= CAUTION_AQI_LIMIT else "high"


def collective_impact(households: int, participation_percent: int, pledges: list[str], language: str) -> JsonDict:
    """Scales the fixed per-household monthly factors by the households who take part."""
    catalogue = {item["id"]: item for item in config.alternatives()}
    adopting = max(1, round(households * participation_percent / 100))
    chosen = [catalogue[pledge] for pledge in dict.fromkeys(pledges)]
    pm25_g = sum(item["monthly"]["pm25_g"] for item in chosen) * adopting
    co2e_kg = sum(item["monthly"]["co2e_kg"] for item in chosen) * adopting
    return {
        "adopting_households": adopting,
        "pm25_kg_month": round(pm25_g / 1000, 1),
        "co2e_kg_month": round(co2e_kg),
        "assumptions": config.community()["assumptions"][language],
    }


async def build_advisory(body: CommunityRequest) -> JsonDict:
    """Build a shareable advisory and the group's collective impact estimate."""
    content = config.community()
    language = body.language
    now = await airdata.now_payload(body.city)
    available = now["source"] != "demo"
    reading = now["aqi"]["cpcb"]
    level = advisory_level(reading["aqi"]) if available else "caution"
    group = content["groups"][body.group_type]
    steps = content["low"][language] if level == "low" else group[level][language]
    city = now["city"]["name"][language]
    if available:
        category = content["categories"][reading["category"]][language]
        headline = f"{city}: CPCB AQI {reading['aqi']} ({category})"
    else:
        headline = f"{city}: {content['unavailable'][language]}"
    bullets = "\n".join(f"- {step}" for step in steps)
    return {
        "air_available": available,
        "aqi": reading["aqi"] if available else None,
        "category": reading["category"] if available else None,
        "level": level,
        "title": group["title"][language],
        "headline": headline,
        "steps": steps,
        "share_text": f"{group['title'][language]}\n{headline}\n\n{bullets}\n\n{content['footer'][language]}",
        "impact": collective_impact(body.households, body.participation_percent, list(body.pledges), language),
    }
