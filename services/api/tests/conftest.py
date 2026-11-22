import pytest

from app.core import config, http, limits
from app.modules import airdata, plan


@pytest.fixture(autouse=True)
def isolated_state():
    """Each test starts with empty caches and limits."""
    airdata.clear_cache()
    plan.clear_plan_cache()
    limits.reset()
    http.chat_limiter.clear()
    http.compute_limiter.clear()
    yield


@pytest.fixture
def llm_on(monkeypatch):
    async def fake_now(_):
        return {
            "city": {"id": "delhi", "name": config.city("delhi")["name"]},
            "current": {"pm25": 214.0, "pm10": 300.0},
            "aqi": {"cpcb": {"aqi": 372, "category": "very_poor"}, "us": {"aqi": 289, "category": "very_unhealthy"}},
        }

    monkeypatch.setattr(config, "llm_enabled", lambda: True)
    monkeypatch.setattr(airdata, "now_payload", fake_now)


@pytest.fixture
def redis_on(monkeypatch):
    monkeypatch.setattr(config, "REDIS_REST_URL", "https://redis.test")
    monkeypatch.setattr(config, "REDIS_REST_TOKEN", "token")
