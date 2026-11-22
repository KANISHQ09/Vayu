"""Air data: AQI conversion, Open-Meteo (CAMS) adapter, caching and disclosed fallback."""

from __future__ import annotations

import asyncio
import logging
import math
import time
from collections.abc import Sequence
from datetime import datetime, timedelta, timezone

import httpx

from app.core import config
from app.core.types import JsonDict

log = logging.getLogger("vayu.air")
IST = timezone(timedelta(hours=5, minutes=30))
CACHE_TTL_SECONDS = 600
STALE_AFTER_SECONDS = 3 * 3600
PROVIDER_RETRY_SECONDS = 60
_cache: dict[str, tuple[float, JsonDict]] = {}
_retry_at: dict[str, float] = {}
_transport: httpx.AsyncBaseTransport | None = None  # Replaced in tests so no network is used.


def clear_cache() -> None:
    """Forget cached air data and provider backoff."""
    _cache.clear()
    _retry_at.clear()


MIN_PROVIDER_HOURS = 48

# Breakpoints are concentration low, concentration high, AQI low, AQI high.
CPCB_PM25 = [
    (0, 30, 0, 50),
    (30, 60, 50, 100),
    (60, 90, 100, 200),
    (90, 120, 200, 300),
    (120, 250, 300, 400),
    (250, 380, 400, 500),
]
CPCB_PM10 = [
    (0, 50, 0, 50),
    (50, 100, 50, 100),
    (100, 250, 100, 200),
    (250, 350, 200, 300),
    (350, 430, 300, 400),
    (430, 510, 400, 500),
]
# US EPA breakpoints, 2024 PM2.5 revision.
US_PM25 = [
    (0, 9, 0, 50),
    (9, 35.4, 50, 100),
    (35.4, 55.4, 100, 150),
    (55.4, 125.4, 150, 200),
    (125.4, 225.4, 200, 300),
    (225.4, 325.4, 300, 500),
]
US_PM10 = [
    (0, 54, 0, 50),
    (54, 154, 50, 100),
    (154, 254, 100, 150),
    (254, 354, 150, 200),
    (354, 424, 200, 300),
    (424, 604, 300, 500),
]

CPCB_CATEGORIES = [
    (50, "good"),
    (100, "satisfactory"),
    (200, "moderate"),
    (300, "poor"),
    (400, "very_poor"),
    (500, "severe"),
]
US_CATEGORIES = [
    (50, "good"),
    (100, "moderate"),
    (150, "usg"),
    (200, "unhealthy"),
    (300, "very_unhealthy"),
    (500, "hazardous"),
]


def _sub_index(value: float, table: Sequence[tuple[float, float, int, int]]) -> int:
    value = max(0.0, value)
    for c_low, c_high, i_low, i_high in table:
        if value <= c_high:
            return round(i_low + (value - c_low) * (i_high - i_low) / (c_high - c_low))
    return table[-1][3]


def _category(aqi: int, table: list[tuple[int, str]]) -> str:
    return next((name for ceiling, name in table if aqi <= ceiling), table[-1][1])


def cpcb_aqi(pm25: float, pm10: float | None = None) -> int:
    """Compute the Indian CPCB AQI from PM2.5 and PM10."""
    indices = [_sub_index(pm25, CPCB_PM25)]
    if pm10 is not None:
        indices.append(_sub_index(pm10, CPCB_PM10))
    return max(indices)


def us_aqi(pm25: float, pm10: float | None = None) -> int:
    """Compute the US EPA AQI from PM2.5 and PM10."""
    indices = [_sub_index(pm25, US_PM25)]
    if pm10 is not None:
        indices.append(_sub_index(pm10, US_PM10))
    return max(indices)


def describe(pm25: float, pm10: float | None) -> JsonDict:
    """Attach CPCB and US AQI readings to one hourly record."""
    cpcb = cpcb_aqi(pm25, pm10)
    us = us_aqi(pm25, pm10)
    return {
        "cpcb": {"aqi": cpcb, "category": _category(cpcb, CPCB_CATEGORIES)},
        "us": {"aqi": us, "category": _category(us, US_CATEGORIES)},
    }


def _demo_hours(city: JsonDict, now: datetime) -> list[JsonDict]:
    """Deterministic winter pattern, used only when live data is unavailable and always disclosed."""
    start = now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=1)
    base = city["demo_base"]
    hours = []
    for index in range(24 * 5):
        moment = start + timedelta(hours=index)
        hour = moment.hour
        morning = math.exp(-(((hour - 8) / 3.2) ** 2))
        night = math.exp(-(((hour - 22) / 3.4) ** 2)) + math.exp(-(((hour + 2) / 3.4) ** 2))
        afternoon = math.exp(-(((hour - 14.5) / 3.0) ** 2))
        drift = 1 + 0.12 * math.sin(index / 19 + len(city["id"]))
        pm25 = base * drift * (0.92 + 0.34 * morning + 0.26 * night - 0.42 * afternoon)
        hours.append(
            {
                "time": moment.strftime("%Y-%m-%dT%H:00"),
                "pm25": round(pm25, 1),
                "pm10": round(pm25 * 1.55, 1),
                "temperature": round(13 + 8 * math.exp(-(((hour - 14) / 5) ** 2)), 1),
                "humidity": round(82 - 34 * math.exp(-(((hour - 14) / 5) ** 2))),
                "wind": round(3 + 7 * afternoon, 1),
                "mixing_height": round(180 + 900 * afternoon),
            }
        )
    return hours


async def _fetch_live(city: JsonDict) -> list[JsonDict]:
    shared = {
        "latitude": city["lat"],
        "longitude": city["lon"],
        "timezone": "Asia/Kolkata",
        "past_days": 1,
        "forecast_days": 4,
    }
    async with httpx.AsyncClient(timeout=6.0, transport=_transport) as client:
        air_response, weather_response = await asyncio.gather(
            client.get(
                "https://air-quality-api.open-meteo.com/v1/air-quality", params={**shared, "hourly": "pm2_5,pm10"}
            ),
            client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={**shared, "hourly": "temperature_2m,relative_humidity_2m,wind_speed_10m,boundary_layer_height"},
            ),
        )
    air_response.raise_for_status()
    weather_response.raise_for_status()
    hours = _merge_hours(air_response.json()["hourly"], weather_response.json()["hourly"])
    if len(hours) < MIN_PROVIDER_HOURS:
        raise ValueError("Provider returned too few hours")
    return hours


def _merge_hours(air: JsonDict, weather: JsonDict) -> list[JsonDict]:
    weather_by_time = {moment: index for index, moment in enumerate(weather["time"])}

    def pick(key: str, moment: str) -> float | None:
        index = weather_by_time.get(moment)
        return weather[key][index] if index is not None else None

    hours = []
    for index, moment in enumerate(air["time"]):
        pm25, pm10 = air["pm2_5"][index], air["pm10"][index]
        if pm25 is None:
            continue
        hours.append(
            {
                "time": moment,
                "pm25": round(pm25, 1),
                "pm10": round(pm10, 1) if pm10 is not None else None,
                "temperature": pick("temperature_2m", moment),
                "humidity": pick("relative_humidity_2m", moment),
                "wind": pick("wind_speed_10m", moment),
                "mixing_height": pick("boundary_layer_height", moment),
            }
        )
    return hours


def _store_demo_series(city: JsonDict, clock: float, now: datetime) -> JsonDict:
    """Cache and return a clearly labelled sample day."""
    series = {
        "city": city,
        "hours": _demo_hours(city, now),
        "source": "demo",
        "confidence": 0.2,
        "fetched_at": now.isoformat(),
        "stale": False,
    }
    _cache[city["id"]] = (clock, series)
    return series


def _fallback_series(city: JsonDict, cached: tuple[float, JsonDict] | None, clock: float, now: datetime) -> JsonDict:
    """Prefer a recent real reading, then a clearly labelled sample pattern."""
    _retry_at[city["id"]] = clock + PROVIDER_RETRY_SECONDS
    if cached and cached[1]["source"] != "demo" and clock - cached[0] < STALE_AFTER_SECONDS:
        return {**cached[1], "stale": True}
    return _store_demo_series(city, clock, now)


async def get_series(city_id: str) -> JsonDict:
    """Return hourly air data, degrading to stale or labelled sample data on failure."""
    city = config.city(city_id) or config.cities()[0]
    clock = time.time()
    cached = _cache.get(city["id"])
    if cached and cached[1]["source"] != "demo" and clock - cached[0] < CACHE_TTL_SECONDS:
        return cached[1]
    if clock < _retry_at.get(city["id"], 0):
        return _fallback_series_without_retry(city, cached, clock)

    now = datetime.now(IST)
    try:
        hours = await _fetch_live(city)
    except Exception as error:  # Any provider failure must degrade rather than break the app.
        log.warning("Air provider failed for %s: %s", city["id"], type(error).__name__)
        return _fallback_series(city, cached, clock, now)
    series = {
        "city": city,
        "hours": hours,
        "source": "open-meteo-cams",
        "confidence": 0.7,
        "fetched_at": now.isoformat(),
        "stale": False,
    }
    _cache[city["id"]] = (clock, series)
    _retry_at.pop(city["id"], None)
    return series


def _fallback_series_without_retry(city: JsonDict, cached: tuple[float, JsonDict] | None, clock: float) -> JsonDict:
    """During provider backoff, reuse what is held so every request does not wait on a timeout."""
    if cached and cached[1]["source"] == "demo":
        return cached[1]
    if cached and clock - cached[0] < STALE_AFTER_SECONDS:
        return {**cached[1], "stale": True}
    now = datetime.now(IST)
    return _store_demo_series(city, clock, now)


def _current_index(hours: list[JsonDict], now: datetime) -> int:
    stamp = now.strftime("%Y-%m-%dT%H:00")
    for index, hour in enumerate(hours):
        if hour["time"] >= stamp:
            return index
    return len(hours) - 1


def today_pm25(series: JsonDict) -> list[float]:
    """Hourly PM2.5 for the local calendar day, padded if the provider has gaps."""
    today = datetime.now(IST).strftime("%Y-%m-%d")
    by_hour = {int(h["time"][11:13]): h["pm25"] for h in series["hours"] if h["time"].startswith(today)}
    fallback = sum(by_hour.values()) / len(by_hour) if by_hour else series["hours"][0]["pm25"]
    return [by_hour.get(hour, fallback) for hour in range(24)]


def _public_meta(series: JsonDict) -> JsonDict:
    return {
        "city": {"id": series["city"]["id"], "name": series["city"]["name"]},
        "source": series["source"],
        "confidence": series["confidence"],
        "fetched_at": series["fetched_at"],
        "stale": series["stale"],
    }


async def now_payload(city_id: str) -> JsonDict:
    """Build the current-air API response for a city."""
    series = await get_series(city_id)
    current = series["hours"][_current_index(series["hours"], datetime.now(IST))]
    return {**_public_meta(series), "current": current, "aqi": describe(current["pm25"], current["pm10"])}


async def forecast_payload(city_id: str, hours: int = 72) -> JsonDict:
    """Build the hourly forecast API response for a city."""
    series = await get_series(city_id)
    start = _current_index(series["hours"], datetime.now(IST))
    window = series["hours"][start : start + hours]
    return {
        **_public_meta(series),
        "hours": [{**hour, "aqi": describe(hour["pm25"], hour["pm10"])} for hour in window],
    }
