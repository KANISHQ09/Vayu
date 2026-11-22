import asyncio

import pytest

from app.core import config
from app.core.schemas import Member
from app.modules import airdata, alternatives, plan
from app.modules.scenario import baseline
from tests.helpers import WINTER_DAY, family


def test_plan_respects_budget_and_requirements():
    selected = plan.select_actions(family(budget="free", has_purifier=False), 250)
    assert "SEAL_GAPS" not in selected
    assert "PURIFIER_BEDROOM_NIGHT" not in selected
    assert "NO_INCENSE" in selected


def test_conflicting_actions_are_not_combined():
    selected = plan.select_actions(family(commute_mode="petrol_car"), 250)
    assert "SHIFT_OUTDOOR" not in selected
    assert sum(item in selected for item in plan.COMMUTE_PREFERENCE) == 1


@pytest.mark.parametrize("language", ["en", "hi"])
def test_plan_items_are_explained(monkeypatch, language):
    async def fake_series(_):
        hours = [
            {"time": f"2026-01-01T{h:02d}:00", "pm25": WINTER_DAY[h], "pm10": WINTER_DAY[h] * 1.5} for h in range(24)
        ]
        return {
            "city": config.city("delhi"),
            "hours": hours,
            "source": "demo",
            "confidence": 0.2,
            "fetched_at": "",
            "stale": False,
        }

    monkeypatch.setattr(airdata, "get_series", fake_series)
    monkeypatch.setattr(airdata, "today_pm25", lambda _: WINTER_DAY)
    result = asyncio.run(plan.build_plan(family(), language))
    assert result["items"]
    for item in result["items"]:
        assert item["why"]
        assert item["how"]
        assert item["sources"]
        assert "{" not in item["how"] + item["why"]
        assert item["info_only"] or item["impact"]["percent"]["central"] >= 0


def test_young_children_are_never_given_an_n95():
    assert "MASK_N95_TRIPS" not in plan.select_actions(family(members=[Member(age_band="child")]), 250)
    assert "MASK_N95_TRIPS" not in plan.select_actions(family(members=[Member(age_band="infant")]), 250)
    assert "MASK_N95_TRIPS" in plan.select_actions(family(members=[Member(age_band="adult")]), 250)


def test_plan_always_answers_when_to_open_windows(monkeypatch):
    async def fake_series(_):
        return {
            "city": config.city("delhi"),
            "hours": [],
            "source": "demo",
            "confidence": 0.2,
            "fetched_at": "",
            "stale": False,
        }

    monkeypatch.setattr(airdata, "get_series", fake_series)
    monkeypatch.setattr(airdata, "today_pm25", lambda _: WINTER_DAY)
    busy_home = family(has_purifier=True, filter_age_months=8, uses_coil=True, heating="coal_wood", budget="flexible")
    result = asyncio.run(plan.build_plan(busy_home, "en"))
    assert "VENTILATE_CLEAN_WINDOW" in [item["action_id"] for item in result["items"]]


def test_child_is_not_sent_to_the_office():
    child = family(members=[Member(age_band="child")])
    assert baseline(child).micro[16] == "home"
    assert "WORK_FROM_HOME" not in plan.select_actions(child, 250)


def test_induction_shows_true_co2_tradeoff():
    items = {i["id"]: i for i in alternatives.rank(family(), "en")["items"]}
    assert items["ALT_INDUCTION"]["monthly"]["co2e_kg"] < 0


def test_catalogue_references_are_valid():
    kb = {d["id"] for d in config.knowledge_base()}
    actions = config.actions()
    for action in actions.values():
        assert set(action["kb_refs"]) <= kb
        assert action["title"]["hi"]
        assert action["how"]["hi"]
        assert action["why"]["hi"]
    for rule in config.rules():
        assert set(rule["then"]) <= set(actions)


def test_every_knowledge_entry_records_its_source_check():
    for entry in config.knowledge_base():
        assert entry["url"].startswith("https://")
        assert entry["source_check"]
        assert entry["status"] == "draft_pending_clinical_review"


def test_best_swap_is_affordable_and_cuts_pollution_and_carbon():
    swap = alternatives.best_swap(family(commute_mode="motorbike", budget="under5000"), "en")
    assert swap is not None
    assert swap["within_budget"]
    assert swap["monthly"]["pm25_g"] > 0
    assert swap["monthly"]["co2e_kg"] > 0


def test_best_swap_is_none_when_nothing_qualifies(monkeypatch):
    monkeypatch.setattr(
        alternatives, "rank", lambda *_: {"items": [{"within_budget": False, "monthly": {"pm25_g": 9, "co2e_kg": 9}}]}
    )
    assert alternatives.best_swap(family(), "en") is None
