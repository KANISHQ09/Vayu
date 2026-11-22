"""Route-level tests through the real FastAPI app, with no external network."""

import pytest
from fastapi.testclient import TestClient

from app.core import config, http
from app.main import app
from app.modules import airdata
from tests.helpers import WINTER_DAY

client = TestClient(app)
HOME = {
    "city": "delhi",
    "members": [{"age_band": "adult"}, {"age_band": "child", "conditions": ["asthma"]}],
    "commute_mode": "petrol_car",
    "uses_incense": True,
}


@pytest.fixture
def live_air(monkeypatch):
    hours = [
        {
            "time": f"2026-11-22T{h:02d}:00",
            "pm25": float(WINTER_DAY[h]),
            "pm10": WINTER_DAY[h] * 1.5,
            "temperature": 15,
            "humidity": 60,
            "wind": 5,
            "mixing_height": 400,
        }
        for h in range(24)
    ]
    series = {
        "city": config.city("delhi"),
        "hours": hours,
        "source": "open-meteo-cams",
        "confidence": 0.7,
        "fetched_at": "2026-11-22T10:00:00+05:30",
        "stale": False,
    }

    async def fake_series(_):
        return series

    monkeypatch.setattr(airdata, "get_series", fake_series)
    monkeypatch.setattr(airdata, "today_pm25", lambda _: WINTER_DAY)


@pytest.mark.parametrize("path", ["/health", "/api/health"])
def test_routes_work_with_and_without_vercel_prefix(path):
    assert client.get(path).status_code == 200


def test_production_health_exposes_only_setup_booleans(monkeypatch):
    monkeypatch.setattr(config, "IS_PRODUCTION", True)
    body = client.get("/health").json()
    assert set(body) == {"status", "ai_setup"}
    assert all(isinstance(value, bool) for value in body["ai_setup"].values())


def test_cities():
    cities = client.get("/v1/cities").json()
    assert len(cities) == 12
    assert {"delhi", "kanpur", "kolkata"} <= {city["id"] for city in cities}
    assert all(city["name"]["hi"] and -90 <= city["lat"] <= 90 and -180 <= city["lon"] <= 180 for city in cities)


@pytest.mark.parametrize("path", ["/v1/air/now?city=atlantis", "/v1/air/forecast?city=atlantis"])
def test_unknown_city_uses_error_envelope(path):
    response = client.get(path)
    assert response.status_code == 404
    assert response.json()["error"]["trace_id"]


def test_invalid_input_returns_field_errors():
    response = client.post("/v1/plan/today", json={"household": {**HOME, "room_m2": 9999}})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_input"
    assert any("room_m2" in item["field"] for item in response.json()["error"]["details"])


def test_air_routes(live_air):
    assert client.get("/v1/air/now?city=delhi").json()["source"] == "open-meteo-cams"
    assert len(client.get("/v1/air/forecast?city=delhi&hours=6").json()["hours"]) <= 6


@pytest.mark.parametrize("language", ["en", "hi"])
def test_plan_route(live_air, language):
    body = client.post("/v1/plan/today", json={"household": HOME, "language": language}).json()
    assert body["items"]
    assert body["summary"]["after_24h"]["central"] < body["summary"]["before_24h"]["central"]


def test_combined_ignores_unknown_and_comfort_actions(live_air):
    body = client.post(
        "/v1/impact/combined", json={"household": HOME, "action_ids": ["NO_INCENSE", "HYDRATE_REST", "NOT_REAL"]}
    ).json()
    assert body["action_ids"] == ["NO_INCENSE"]


def test_indoor_route(live_air):
    closed = client.post(
        "/v1/indoor/advice", json={"household": HOME, "windows_open_minutes": 0, "purifier_on": True}
    ).json()
    open_window = client.post("/v1/indoor/advice", json={"household": HOME, "windows_open_minutes": 120}).json()
    assert closed["indoor_24h"]["central"] < open_window["indoor_24h"]["central"]


def test_alternatives_route():
    body = client.post("/v1/alternatives", json={"household": HOME, "category": "transport"}).json()
    assert body["items"]
    assert all(item["category"] == "transport" for item in body["items"])


def test_chat_stream_for_emergency_never_needs_ai():
    response = client.post("/v1/assistant/chat", json={"household": HOME, "message": "my father has chest pain"})
    assert response.headers["content-type"].startswith("text/event-stream")
    assert "112" in response.text
    assert '"mode": "safety"' in response.text


def test_chat_is_rate_limited():
    payload = {"household": HOME, "message": "my father has chest pain"}
    codes = [client.post("/v1/assistant/chat", json=payload).status_code for _ in range(http.CHAT_LIMIT_PER_MINUTE + 1)]
    assert codes[-2] == 200
    assert codes[-1] == 429


def test_compute_routes_are_rate_limited(monkeypatch):
    monkeypatch.setattr(http.compute_limiter, "per_minute", 2)
    payload = {"household": HOME}
    codes = [client.post("/v1/alternatives", json=payload).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_forwarded_client_is_only_trusted_behind_a_proxy(monkeypatch):
    monkeypatch.setattr(http.compute_limiter, "per_minute", 1)
    monkeypatch.setattr(config, "TRUST_PROXY", False)
    payload = {"household": HOME}
    assert client.post("/v1/alternatives", json=payload, headers={"x-forwarded-for": "203.0.113.1"}).status_code == 200
    assert client.post("/v1/alternatives", json=payload, headers={"x-forwarded-for": "203.0.113.2"}).status_code == 429
    http.compute_limiter.clear()
    monkeypatch.setattr(config, "TRUST_PROXY", True)
    assert client.post("/v1/alternatives", json=payload, headers={"x-forwarded-for": "203.0.113.1"}).status_code == 200
    assert client.post("/v1/alternatives", json=payload, headers={"x-forwarded-for": "203.0.113.2"}).status_code == 200


def test_plan_is_cached_until_air_changes(live_air, monkeypatch):
    from app.modules import plan

    calls = []
    original = plan._build
    monkeypatch.setattr(plan, "_build", lambda *args: calls.append(1) or original(*args))
    payload = {"household": HOME, "language": "en"}
    client.post("/v1/plan/today", json=payload)
    client.post("/v1/plan/today", json=payload)
    assert len(calls) == 1
