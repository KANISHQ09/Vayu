import pytest
from fastapi.testclient import TestClient

from app.core import config
from app.main import app
from app.modules import airdata, community

client = TestClient(app)


def air(monkeypatch, aqi=250, category="poor", source="open-meteo-cams"):
    async def fake_now(_):
        return {
            "source": source,
            "city": {"id": "delhi", "name": config.city("delhi")["name"]},
            "aqi": {"cpcb": {"aqi": aqi, "category": category}},
        }

    monkeypatch.setattr(airdata, "now_payload", fake_now)


@pytest.mark.parametrize(
    ("aqi", "level"), [(50, "low"), (100, "low"), (101, "caution"), (200, "caution"), (201, "high"), (500, "high")]
)
def test_advisory_levels(aqi, level):
    assert community.advisory_level(aqi) == level


def test_collective_impact_golden_values():
    # 200 households at 50% adopt two pledges: (90 + 6) g and (3 + 4) kg each month.
    result = community.collective_impact(200, 50, ["ALT_NO_BURN_LEAVES", "ALT_NO_IDLE"], "en")
    assert result["adopting_households"] == 100
    assert result["pm25_kg_month"] == 9.6
    assert result["co2e_kg_month"] == 700


def test_duplicate_pledges_are_not_double_counted():
    once = community.collective_impact(100, 100, ["ALT_COMPOST"], "en")
    twice = community.collective_impact(100, 100, ["ALT_COMPOST", "ALT_COMPOST"], "en")
    assert once == twice


@pytest.mark.parametrize("group", ["school", "rwa", "workplace"])
@pytest.mark.parametrize("language", ["en", "hi"])
def test_advisory_is_complete_for_every_group(monkeypatch, group, language):
    air(monkeypatch)
    body = client.post("/v1/community/advisory", json={"group_type": group, "language": language}).json()
    assert body["level"] == "high"
    assert len(body["steps"]) == 3
    assert "250" in body["headline"]
    assert "112" in body["share_text"]


def test_sample_air_numbers_are_never_shared(monkeypatch):
    air(monkeypatch, aqi=389, category="very_poor", source="demo")
    body = client.post("/v1/community/advisory", json={"group_type": "school"}).json()
    assert body["air_available"] is False
    assert body["aqi"] is None
    assert "389" not in body["share_text"]


@pytest.mark.parametrize(
    "payload",
    [
        {"households": 0},
        {"households": 5001},
        {"participation_percent": 5},
        {"group_type": "club"},
        {"pledges": ["ALT_EV"]},
    ],
)
def test_invalid_community_input_is_rejected(payload):
    assert client.post("/v1/community/advisory", json=payload).status_code == 422


def test_unknown_city_is_rejected():
    assert client.post("/v1/community/advisory", json={"city": "atlantis"}).status_code == 404
