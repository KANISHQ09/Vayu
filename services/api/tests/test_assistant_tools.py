import asyncio
import json

import pytest

from app.core import config
from app.modules import airdata, assistant_tools
from tests.helpers import WINTER_DAY, family


def run(name, tool_input=None):
    return asyncio.run(assistant_tools.run_tool(name, tool_input or {}, family(), "en"))


@pytest.fixture(params=["open-meteo-cams", "demo"])
def air(request, monkeypatch):
    source = request.param
    hours = [
        {"time": f"2026-11-22T{h:02d}:00", "pm25": float(WINTER_DAY[h]), "aqi": {"cpcb": {"aqi": 300 + h}}}
        for h in range(24)
    ]
    series = {
        "city": config.city("delhi"),
        "hours": hours,
        "source": source,
        "confidence": 0.7,
        "fetched_at": f"{source}-time",
        "stale": False,
    }

    async def fake_series(_):
        return series

    async def fake_now(_):
        return {"source": source, "aqi": {"cpcb": {"aqi": 333}}}

    async def fake_forecast(_, count):
        return {"source": source, "confidence": 0.7, "hours": hours[:count]}

    monkeypatch.setattr(airdata, "get_series", fake_series)
    monkeypatch.setattr(airdata, "today_pm25", lambda _: WINTER_DAY)
    monkeypatch.setattr(airdata, "now_payload", fake_now)
    monkeypatch.setattr(airdata, "forecast_payload", fake_forecast)
    return source


@pytest.mark.parametrize(
    ("name", "tool_input"),
    [
        ("get_air_quality", {}),
        ("get_forecast", {"hours": 6}),
        ("get_plan", {}),
        ("compute_impact", {"action_ids": ["NO_INCENSE"]}),
    ],
)
def test_tools_never_expose_sample_numbers(air, name, tool_input):
    result = run(name, tool_input)
    if air == "demo":
        assert result["unavailable"] is True
        assert "impact_percent" not in json.dumps(result)
        assert "333" not in json.dumps(result)
    else:
        assert "unavailable" not in result


def test_forecast_reports_cleanest_and_worst(air):
    if air == "demo":
        pytest.skip("Sample data has no forecast output")
    result = run("get_forecast", {"hours": 24})
    assert result["cleanest"]["pm25"] == min(WINTER_DAY)
    assert result["worst"]["pm25"] == max(WINTER_DAY)


@pytest.mark.parametrize("hours", [-5, 999, "many"])
def test_forecast_hours_are_clamped(air, hours):
    if air == "demo":
        pytest.skip("Sample data has no forecast output")
    assert 1 <= len(run("get_forecast", {"hours": hours})["hours"]) <= 72


def test_impact_rejects_unknown_actions():
    with pytest.raises(ValueError, match="No valid"):
        run("compute_impact", {"action_ids": ["DROP_TABLE"]})


def test_only_allow_listed_tools_run():
    with pytest.raises(ValueError, match="not allowed"):
        run("read_secrets")
    declared = {declaration.name for declaration in assistant_tools.TOOLS.function_declarations}
    assert declared == set(assistant_tools.TOOL_HANDLERS)
