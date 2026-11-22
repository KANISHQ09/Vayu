import asyncio
import json
from types import SimpleNamespace

import numpy as np
import httpx
import pytest
from fastapi.testclient import TestClient
from google.genai import types

from app.main import app

from app.core import config, limits
from app.core.schemas import ChatRequest, Household, Member
from app.modules import airdata, alternatives, assistant, language, plan, safety
from app.modules.impact import ImpactEngine, baseline, household_tier, indoor_series, purifier_check

WINTER_DAY = [260, 255, 250, 245, 250, 270, 300, 330, 340, 300, 240, 190, 150, 120, 110, 125, 160, 210, 260, 290, 310, 300, 285, 270]


def family(**overrides):
    values = dict(city="delhi", members=[Member(age_band="adult"), Member(age_band="child", conditions=["asthma"])],
                  commute_mode="motorbike", cooking_fuel="lpg", uses_incense=True, budget="under5000")
    return Household(**{**values, **overrides})


@pytest.mark.parametrize("pm25,expected", [(0, 0), (30, 50), (45, 75), (60, 100), (75, 150), (105, 250), (185, 350), (250, 400), (380, 500), (900, 500)])
def test_cpcb_golden_values(pm25, expected):
    assert airdata.cpcb_aqi(pm25) == expected


@pytest.mark.parametrize("pm25,expected", [(0, 0), (9, 50), (35.4, 100), (55.4, 150), (125.4, 200), (225.4, 300), (325.4, 500)])
def test_us_aqi_golden_values(pm25, expected):
    assert airdata.us_aqi(pm25) == expected


def test_aqi_takes_worst_pollutant():
    assert airdata.cpcb_aqi(20, 300) == 250


def test_mass_balance_steady_state_matches_hand_calculation():
    # C = lambda*P*Cout / (lambda + k + CADR/V) = 1*0.8*200 / (1 + 0.2 + 100/40) = 43.243
    c_out = np.full((1, 24), 200.0)
    result = indoor_series(c_out, np.full((1, 24), 1.0), np.full((1, 24), 100.0), np.zeros((1, 24)), 40.0, np.array([0.8]), np.array([0.2]))
    assert result[0, -1] == pytest.approx(43.243, abs=0.01)


def test_mass_balance_source_term():
    # C = (S/V) / (lambda + k) = (4000/40) / (1 + 0.25) = 80
    result = indoor_series(np.zeros((1, 24)), np.ones((1, 24)), np.zeros((1, 24)), np.full((1, 24), 4000.0), 40.0, np.array([0.8]), np.array([0.25]))
    assert result[0, -1] == pytest.approx(80, abs=0.01)


def test_tiers_follow_srs_definition():
    assert household_tier(Household(members=[Member()])) == 0
    assert household_tier(Household(members=[Member(age_band="elder")])) == 1
    assert household_tier(Household(members=[Member(pregnant=True)])) == 1
    assert household_tier(Household(members=[Member(age_band="child")])) == 2
    assert household_tier(Household(members=[Member(age_band="infant")])) == 3
    assert household_tier(Household(members=[Member(conditions=["copd"])])) == 3


def test_engine_is_deterministic():
    first = ImpactEngine(family(), WINTER_DAY).impact(["MASK_N95_TRIPS"])
    second = ImpactEngine(family(), WINTER_DAY).impact(["MASK_N95_TRIPS"])
    assert first == second


@pytest.mark.parametrize("action", ["SEAL_GAPS", "WET_MOP", "COOK_EXHAUST", "NO_INCENSE", "MASK_N95_TRIPS", "VENTILATE_CLEAN_WINDOW", "WORK_FROM_HOME"])
def test_protective_actions_reduce_exposure_with_ordered_range(action):
    # Daytime ventilation only matters to someone who is home during the day.
    mode = "none" if action == "VENTILATE_CLEAN_WINDOW" else "motorbike"
    adult = family(members=[Member(age_band="adult")], commute_mode=mode)
    impact = ImpactEngine(adult, WINTER_DAY).impact([action])
    span = impact["delta_24h_pm25"]
    assert span["central"] > 0
    assert span["low"] <= span["central"] <= span["high"]


def test_cigarette_equivalent_uses_22_rule():
    impact = ImpactEngine(family(), WINTER_DAY).impact(["MASK_N95_TRIPS"])
    assert impact["cig_equiv_saved"]["central"] == pytest.approx(impact["delta_24h_pm25"]["central"] / 22, abs=0.02)


def test_emissions_golden_value():
    impact = ImpactEngine(family(commute_km=10, members=[Member(age_band="adult")]), WINTER_DAY).impact(["WORK_FROM_HOME"])
    assert impact["emissions"] == {"pm25_g": 0.6, "co2e_kg": 1.2, "per": "day"}


def test_purifier_check():
    result = purifier_check(Household(has_purifier=True, purifier_cadr=300, filter_age_months=0, room_m2=14))
    assert result["room_volume_m3"] == 39 and result["target_cadr_m3h"] == 196 and result["adequate"] is True


def test_plan_respects_budget_and_requirements():
    selected = plan.select_actions(family(budget="free", has_purifier=False), 250)
    assert "SEAL_GAPS" not in selected and "PURIFIER_BEDROOM_NIGHT" not in selected
    assert "NO_INCENSE" in selected


def test_conflicting_actions_are_not_combined():
    selected = plan.select_actions(family(commute_mode="petrol_car"), 250)
    assert "SHIFT_OUTDOOR" not in selected
    assert sum(item in selected for item in plan.COMMUTE_PREFERENCE) == 1


@pytest.mark.parametrize("language", ["en", "hi"])
def test_plan_items_are_explained(monkeypatch, language):
    async def fake_series(_):
        hours = [{"time": f"2026-01-01T{h:02d}:00", "pm25": WINTER_DAY[h], "pm10": WINTER_DAY[h] * 1.5} for h in range(24)]
        return {"city": config.city("delhi"), "hours": hours, "source": "demo", "confidence": 0.2, "fetched_at": "", "stale": False}
    monkeypatch.setattr(airdata, "get_series", fake_series)
    monkeypatch.setattr(airdata, "today_pm25", lambda _: WINTER_DAY)
    result = asyncio.run(plan.build_plan(family(), language))
    assert result["items"]
    for item in result["items"]:
        assert item["why"] and item["how"] and item["sources"] and "{" not in item["how"] + item["why"]
        assert item["info_only"] or item["impact"]["percent"]["central"] >= 0


def test_young_children_are_never_given_an_n95():
    assert "MASK_N95_TRIPS" not in plan.select_actions(family(members=[Member(age_band="child")]), 250)
    assert "MASK_N95_TRIPS" not in plan.select_actions(family(members=[Member(age_band="infant")]), 250)
    assert "MASK_N95_TRIPS" in plan.select_actions(family(members=[Member(age_band="adult")]), 250)


def test_plan_always_answers_when_to_open_windows(monkeypatch):
    async def fake_series(_):
        return {"city": config.city("delhi"), "hours": [], "source": "demo", "confidence": 0.2, "fetched_at": "", "stale": False}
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
        assert action["title"]["hi"] and action["how"]["hi"] and action["why"]["hi"]
    for rule in config.rules():
        assert set(rule["then"]) <= set(actions)


@pytest.mark.parametrize("text", ["my father has chest pain", "baby cannot breathe", "सीने में दर्द हो रहा है", "bachhe ko saans nahi aa rahi", "her lips turned blue"])
def test_emergency_is_escalated(text):
    assert safety.classify_input(text) == "emergency"


@pytest.mark.parametrize("text", ["I am confused about masks", "when should I open windows", "which purifier for a bedroom"])
def test_ordinary_questions_are_not_escalated(text):
    assert safety.classify_input(text) == "safe"


def test_conditional_health_advice_is_not_treated_as_diagnosis():
    assert safety.output_is_safe("If you have asthma, follow your doctor's plan.")
    assert not safety.output_is_safe("You have asthma.")


def test_unsafe_output_is_blocked():
    assert not safety.output_is_safe("Take 200 mg of this daily")
    assert not safety.output_is_safe("You should use an ozone generator")
    assert safety.output_is_safe("Do not use an ozone generator")


def test_grounding_detects_invented_numbers():
    evidence = '{"pm25": 214.6, "percent": 38}'
    assert safety.ungrounded_numbers("PM2.5 is about 215 and this cuts 38%. Wear an N95.", evidence) == []
    assert safety.ungrounded_numbers("This cuts 72% of exposure", evidence) == [72.0]


def test_grounding_reads_numbers_inside_tool_lists_and_timestamps():
    evidence = json.dumps({"items": [{"percent": {"low": 31, "high": 37}}], "cleanest": {"time": "2026-11-22T15:00"}})
    assert safety.ungrounded_numbers("Open at 15:00. It cuts 31% to 37%.", evidence) == []
    assert safety.ungrounded_numbers("It cuts 64%.", evidence) == [64.0]


def test_only_real_citations_survive():
    cleaned = assistant._strip_unknown_citations("AQI is 167 [get_air_quality]. Try metro [ALT_METRO]. Wear a mask [kb_masks].")
    assert cleaned == "AQI is 167. Try metro. Wear a mask [kb_masks]."


def test_alternatives_tool_labels_savings_clearly():
    result = asyncio.run(assistant.run_tool("search_alternatives", {"category": "transport"}, family(commute_mode="petrol_car"), "en"))
    assert "savings" in result["note"]
    assert result["options"][0]["monthly_money_saved_inr"] > 0


def test_grounding_reads_devanagari_digits():
    assert safety.ungrounded_numbers("यह ७२% घटाता है", '{"percent": 38}') == [72.0]


def test_retrieval_works_in_both_languages():
    assert assistant.retrieve("which mask n95 should I use", "en")[0]["id"] == "kb_masks"
    assert "kb_plants" in [p["id"] for p in assistant.retrieve("क्या पौधे हवा साफ़ करते हैं", "hi")]


def test_llm_context_has_no_identifiers():
    summary = json.loads(assistant.household_summary(family(), "en"))
    assert set(summary) >= {"city", "vulnerability_tier", "budget_band"}
    assert not {"name", "phone", "address", "lat", "lon"} & set(summary)


class FakeClient:
    """Scripted Gemini API, so the loop is tested without network or cost."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = []
        self.aio = SimpleNamespace(models=SimpleNamespace(generate_content=self._create))

    async def _create(self, **kwargs):
        self.calls.append({**kwargs, "contents": list(kwargs["contents"])})
        return self.replies.pop(0)


def reply(text=None, tool=None, finish=types.FinishReason.STOP):
    parts = []
    if text:
        parts.append(types.Part(text=text))
    if tool:
        parts.append(types.Part(function_call=types.FunctionCall(id="call_1", name=tool[0], args=tool[1]), thought_signature=b"signature"))
    candidate = types.Candidate(content=types.Content(role="model", parts=parts), finish_reason=finish)
    return types.GenerateContentResponse(candidates=[candidate])


def collect(request, client):
    async def run():
        return [event async for event in assistant.chat_events(request, client_factory=lambda: client)]
    return asyncio.run(run())


@pytest.fixture
def llm_on(monkeypatch):
    async def fake_now(_):
        return {"city": {"id": "delhi", "name": config.city("delhi")["name"]}, "current": {"pm25": 214.0, "pm10": 300.0},
                "aqi": {"cpcb": {"aqi": 372, "category": "very_poor"}, "us": {"aqi": 289, "category": "very_unhealthy"}}}
    monkeypatch.setattr(config, "llm_enabled", lambda: True)
    monkeypatch.setattr(airdata, "now_payload", fake_now)


def text_of(events):
    return "".join(e["data"]["text"] for e in events if e["event"] == "delta")


def test_chat_runs_tool_then_returns_grounded_answer(llm_on):
    client = FakeClient([reply(tool=("get_air_quality", {})), reply("AQI is 372 today. Wear a fitted N95 [kb_masks].")])
    events = collect(ChatRequest(household=family(), message="is it safe to walk, which mask?"), client)
    assert "372" in text_of(events)
    done = events[-1]["data"]
    assert done["mode"] == "ai" and done["sources"][0]["id"] == "kb_masks"
    sent = client.calls[1]["contents"]
    assert sent[-1].parts[0].function_response.name == "get_air_quality"
    assert sent[-1].parts[0].function_response.id == "call_1"
    assert sent[-2].parts[0].thought_signature == b"signature"


def test_chat_regenerates_then_falls_back_on_invented_numbers(llm_on):
    client = FakeClient([reply("This cuts exposure by 77%."), reply("Still 77% lower.")])
    events = collect(ChatRequest(household=family(), message="how good is a mask"), client)
    assert len(client.calls) == 2
    assert "77" not in text_of(events)
    assert events[-1]["data"]["mode"] == "rules"


def test_emergency_never_reaches_llm(llm_on):
    client = FakeClient([])
    events = collect(ChatRequest(household=family(), message="my mother has chest pain"), client)
    assert client.calls == [] and "112" in text_of(events)


def test_provider_failure_falls_back_to_rules(llm_on):
    class BrokenClient(FakeClient):
        async def _create(self, **kwargs):
            raise ConnectionError("network down")
    events = collect(ChatRequest(household=family(), message="what about masks"), BrokenClient([]))
    assert events[-1]["data"]["mode"] == "rules"


def test_truncated_answer_is_not_shown(llm_on):
    client = FakeClient([reply("Cut-off draft sentence", finish=types.FinishReason.MAX_TOKENS)])
    events = collect(ChatRequest(household=family(), message="what about masks"), client)
    assert "Cut-off" not in text_of(events) and events[-1]["data"]["mode"] == "rules"


@pytest.mark.parametrize("message,ui,expected", [
    ("Which mask should I wear?", "hi", "en"),
    ("Is it safe to walk now?", "en", "en"),
    ("When should I open the windows today?", "hi", "en"),
    ("The air looks bad, what now?", "hi", "en"),
    ("मुझे कौन सा मास्क पहनना चाहिए?", "en", "hi"),
    ("क्या N95 ठीक है?", "en", "hi"),
    ("aaj bachhe ko bahar khelne bhejna theek hai kya?", "en", "hinglish"),
    ("kaunsa mask pehnu?", "hi", "hinglish"),
    ("N95 mask kaisa hai", "en", "hinglish"),
    ("muje khasi h", "en", "hinglish"),
    ("mjhe bukhar hai", "en", "hinglish"),
    ("gale me dard ho rha h", "en", "hinglish"),
    ("I have a cough", "hi", "en"),
    ("dry cough", "en", "roman"),
    ("mask", "hi", "hi"),
    ("mask", "en", "en"),
])
def test_reply_language_follows_the_question(message, ui, expected):
    assert language.detect_reply_language(message, ui) == expected


@pytest.mark.parametrize("answer,target,ok", [
    ("Wear a fitted N95 outdoors [kb_masks].", "en", True),
    ("घर के अंदर रहें।", "en", False),
    ("बाहर N95 पहनें और AQI देखें [kb_masks]।", "hi", True),
    ("N95 respirator kapde ke mask se behtar hai aur fit zaroori hai", "hi", False),
    ("Aaj bahar jaana theek nahi hai.", "hinglish", True),
    ("Please stay indoors today.", "hinglish", False),
    ("If symptoms continue, please see a doctor and keep the windows closed today.", "hinglish", False),
    ("Aaj बाहर मत जाइए.", "hinglish", False),
])
def test_language_check(answer, target, ok):
    assert language.matches_language(answer, target) is ok


def test_chat_regenerates_wrong_script(llm_on):
    client = FakeClient([
        reply("N95 respirator kapde ke mask se behtar hai aur fit zaroori hai [kb_masks]."),
        reply("N95 कपड़े के मास्क से बेहतर बचाता है [kb_masks]।"),
    ])
    events = collect(ChatRequest(household=family(), language="hi", message="कौन सा मास्क अच्छा है?"), client)
    assert len(client.calls) == 2 and "कपड़े" in text_of(events) and events[-1]["data"]["mode"] == "ai"


@pytest.mark.parametrize("message,marker", [
    ("my father has chest pain", "Call"),
    ("सीने में दर्द हो रहा है", "कॉल"),
    ("papa ko seene me dard hai", "call karein"),
])
def test_emergency_reply_uses_question_language(llm_on, message, marker):
    events = collect(ChatRequest(household=family(), language="hi", message=message), FakeClient([]))
    assert marker in text_of(events)


@pytest.mark.parametrize("text", ["muje khasi h", "I have a cough", "मुझे खाँसी है", "bachhe ko bukhar hai"])
def test_symptoms_are_recognised(text):
    assert safety.mentions_symptom(text)


@pytest.mark.parametrize("text", ["saans lene me dikkat ho rahi hai", "sans nhi aa rahi", "sine me dard hai"])
def test_hinglish_emergencies_escalate(text):
    assert safety.classify_input(text) == "emergency"


def test_symptom_chat_gets_warning_signs_and_direct_instruction(llm_on):
    client = FakeClient([reply("Aapko khansi hai to ghar ke andar rahein aur doctor se milein [kb_emergency].")])
    events = collect(ChatRequest(household=family(), language="en", message="muje khasi h"), client)
    prompt = client.calls[0]["contents"][-1].parts[0].text
    assert "kb_emergency" in prompt and "Speak to them directly" in prompt and "Roman" in prompt
    assert events[-1]["data"]["mode"] == "ai" and events[-1]["data"]["sources"][0]["id"] == "kb_emergency"


def test_sample_air_data_is_never_given_to_the_model(monkeypatch):
    async def demo_now(_):
        return {"source": "demo", "current": {"pm25": 300.0}, "aqi": {"cpcb": {"aqi": 389}}}
    monkeypatch.setattr(airdata, "now_payload", demo_now)
    result = asyncio.run(assistant.run_tool("get_air_quality", {}, family(), "en"))
    assert result["unavailable"] is True and "389" not in json.dumps(result)


def test_rules_answer_hides_sample_air_numbers(monkeypatch):
    async def demo_now(_):
        return {"source": "demo", "city": {"name": config.city("delhi")["name"]}, "current": {"pm25": 300.0}, "aqi": {"cpcb": {"aqi": 389}}}
    monkeypatch.setattr(airdata, "now_payload", demo_now)
    request = ChatRequest(household=family(), message="kaunsa mask pehnu?")
    answer = asyncio.run(assistant._rules_only_answer(request, [], "hinglish"))
    assert "389" not in answer and "available nahi" in answer


def test_rules_fallback_supports_hinglish(llm_on):
    client = FakeClient([reply(finish=types.FinishReason.SAFETY)])
    events = collect(ChatRequest(household=family(), language="en", message="kaunsa mask pehnu?"), client)
    assert "abhi CPCB AQI" in text_of(events) and events[-1]["data"]["mode"] == "rules"


def test_every_knowledge_entry_records_its_source_check():
    for entry in config.knowledge_base():
        assert entry["url"].startswith("https://") and entry["source_check"]
        assert entry["status"] == "draft_pending_clinical_review"


def test_global_budget_stops_ai_calls(llm_on, monkeypatch):
    limits.reset()
    monkeypatch.setattr(config, "LLM_MAX_CHATS_PER_MINUTE", 1)
    client = FakeClient([reply("Wear a fitted N95 [kb_masks].")])
    first = collect(ChatRequest(household=family(), message="what about masks"), client)
    second = collect(ChatRequest(household=family(), message="what about masks"), client)
    limits.reset()
    assert first[-1]["data"]["mode"] == "ai" and second[-1]["data"]["mode"] == "rules"
    assert len(client.calls) == 1


def test_budget_windows_reopen(monkeypatch):
    limits.reset()
    monkeypatch.setattr(config, "LLM_MAX_CHATS_PER_MINUTE", 1)
    monkeypatch.setattr(config, "LLM_MAX_CHATS_PER_DAY", 2)
    assert limits.allow_llm_chat(0) and not limits.allow_llm_chat(30)
    assert limits.allow_llm_chat(61) and not limits.allow_llm_chat(200)
    assert limits.allow_llm_chat(86_500)
    limits.reset()


def redis_transport(handler):
    return httpx.MockTransport(handler)


@pytest.fixture
def redis_on(monkeypatch):
    monkeypatch.setattr(config, "REDIS_REST_URL", "https://redis.test")
    monkeypatch.setattr(config, "REDIS_REST_TOKEN", "token")


@pytest.mark.parametrize("result,allowed", [(1, True), (0, False)])
def test_shared_budget_follows_redis(redis_on, result, allowed):
    seen = {}

    def handler(request):
        seen["auth"] = request.headers["authorization"]
        seen["command"] = json.loads(request.content)
        return httpx.Response(200, json={"result": result})

    assert asyncio.run(limits.reserve_llm_chat(redis_transport(handler))) is allowed
    assert seen["auth"] == "Bearer token" and seen["command"][0] == "EVAL"


@pytest.mark.parametrize("response", [httpx.Response(500), httpx.Response(200, text="not json"), httpx.Response(200, json={"error": "ERR"})])
def test_redis_failure_blocks_ai(redis_on, response):
    assert asyncio.run(limits.reserve_llm_chat(redis_transport(lambda _: response))) is False


def test_production_without_redis_blocks_ai(monkeypatch):
    monkeypatch.setattr(config, "REDIS_REST_URL", "")
    monkeypatch.setattr(config, "REDIS_REST_TOKEN", "")
    monkeypatch.setattr(config, "IS_PRODUCTION", True)
    assert asyncio.run(limits.reserve_llm_chat()) is False


@pytest.mark.parametrize("path", ["/health", "/api/health"])
def test_routes_work_with_and_without_vercel_prefix(path):
    assert TestClient(app).get(path).status_code == 200


def test_refusal_falls_back_to_rules(llm_on):
    client = FakeClient([reply(finish=types.FinishReason.SAFETY)])
    events = collect(ChatRequest(household=family(), message="what about masks"), client)
    assert events[-1]["data"]["mode"] == "rules"
