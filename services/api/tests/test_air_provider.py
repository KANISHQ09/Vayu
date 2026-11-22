"""Provider, caching and fallback behaviour, using a mock transport instead of the network."""

import asyncio
from datetime import datetime

import httpx
import pytest

from app.modules import airdata


def provider(fail=False, hours=96):
    calls = []

    def handler(request):
        calls.append(request.url.host)
        if fail:
            return httpx.Response(503)
        today = datetime.now(airdata.IST).replace(minute=0, second=0, microsecond=0)
        times = [(today.replace(hour=0) + airdata.timedelta(hours=h)).strftime("%Y-%m-%dT%H:00") for h in range(hours)]
        if "air-quality" in request.url.host:
            pm25 = [120.0] * hours
            pm25[1] = None
            return httpx.Response(
                200, json={"hourly": {"time": times, "pm2_5": pm25, "pm10": [None] + [180.0] * (hours - 1)}}
            )
        return httpx.Response(
            200,
            json={
                "hourly": {
                    "time": times[:-1],
                    "temperature_2m": [15.0] * (hours - 1),
                    "relative_humidity_2m": [60] * (hours - 1),
                    "wind_speed_10m": [5.0] * (hours - 1),
                    "boundary_layer_height": [400.0] * (hours - 1),
                }
            },
        )

    return httpx.MockTransport(handler), calls


def use(monkeypatch, transport):
    monkeypatch.setattr(airdata, "_transport", transport)


def test_live_series_merges_air_and_weather(monkeypatch):
    transport, calls = provider()
    use(monkeypatch, transport)
    series = asyncio.run(airdata.get_series("delhi"))
    assert series["source"] == "open-meteo-cams"
    assert not series["stale"]
    assert len(series["hours"]) == 95  # The null PM2.5 hour is dropped.
    assert series["hours"][0]["pm10"] is None
    assert series["hours"][-1]["temperature"] is None
    assert len(calls) == 2


def test_live_series_is_cached(monkeypatch):
    transport, calls = provider()
    use(monkeypatch, transport)
    asyncio.run(airdata.get_series("delhi"))
    asyncio.run(airdata.get_series("delhi"))
    assert len(calls) == 2


def test_too_few_hours_falls_back_to_labelled_sample(monkeypatch):
    transport, _ = provider(hours=10)
    use(monkeypatch, transport)
    assert asyncio.run(airdata.get_series("delhi"))["source"] == "demo"


def test_provider_failure_uses_sample_and_backs_off(monkeypatch):
    transport, calls = provider(fail=True)
    use(monkeypatch, transport)
    first = asyncio.run(airdata.get_series("delhi"))
    second = asyncio.run(airdata.get_series("delhi"))
    assert first["source"] == second["source"] == "demo"
    assert first["confidence"] < 0.5
    assert len(calls) == 2  # The second request does not wait on the failing provider.


def test_recent_real_reading_beats_sample_during_outage(monkeypatch):
    good, _ = provider()
    use(monkeypatch, good)
    fresh = asyncio.run(airdata.get_series("delhi"))
    stored_at, series = airdata._cache["delhi"]
    airdata._cache["delhi"] = (stored_at - airdata.CACHE_TTL_SECONDS - 1, series)
    bad, calls = provider(fail=True)
    use(monkeypatch, bad)
    stale = asyncio.run(airdata.get_series("delhi"))
    again = asyncio.run(airdata.get_series("delhi"))
    assert stale["source"] == fresh["source"]
    assert stale["stale"]
    assert again["stale"]
    assert len(calls) == 2


def test_now_and_forecast_payloads(monkeypatch):
    transport, _ = provider()
    use(monkeypatch, transport)
    now = asyncio.run(airdata.now_payload("delhi"))
    forecast = asyncio.run(airdata.forecast_payload("delhi", 12))
    assert now["aqi"]["cpcb"]["aqi"] > 0
    assert 1 <= len(forecast["hours"]) <= 12
    assert "aqi" in forecast["hours"][0]


def test_today_series_always_has_24_hours():
    series = {"hours": [{"time": datetime.now(airdata.IST).strftime("%Y-%m-%dT05:00"), "pm25": 88.0}]}
    day = airdata.today_pm25(series)
    assert len(day) == 24
    assert day[5] == 88.0


@pytest.mark.parametrize(
    ("aqi", "category"),
    [(40, "good"), (90, "satisfactory"), (150, "moderate"), (250, "poor"), (350, "very_poor"), (450, "severe")],
)
def test_cpcb_category(aqi, category):
    assert airdata._category(aqi, airdata.CPCB_CATEGORIES) == category
