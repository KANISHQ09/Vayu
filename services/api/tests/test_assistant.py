import asyncio
import json

import pytest
from google.genai import types

from app.core import config, limits
from app.core.schemas import ChatRequest
from app.modules import airdata, assistant, assistant_tools, knowledge
from tests.helpers import FakeClient, collect, family, reply, text_of


def test_only_real_citations_survive():
    cleaned = knowledge.strip_unknown_citations(
        "AQI is 167 [get_air_quality]. Try metro [ALT_METRO]. Wear a mask [kb_masks]."
    )
    assert cleaned == "AQI is 167. Try metro. Wear a mask [kb_masks]."


def test_alternatives_tool_labels_savings_clearly():
    result = asyncio.run(
        assistant_tools.run_tool(
            "search_alternatives", {"category": "transport"}, family(commute_mode="petrol_car"), "en"
        )
    )
    assert "savings" in result["note"]
    assert result["options"][0]["monthly_money_saved_inr"] > 0


def test_retrieval_works_in_both_languages():
    assert knowledge.retrieve("which mask n95 should I use", "en")[0]["id"] == "kb_masks"
    assert "kb_plants" in [p["id"] for p in knowledge.retrieve("क्या पौधे हवा साफ़ करते हैं", "hi")]


def test_llm_context_has_no_identifiers():
    summary = json.loads(assistant.household_summary(family(), "en"))
    assert set(summary) >= {"city", "vulnerability_tier", "budget_band"}
    assert not {"name", "phone", "address", "lat", "lon"} & set(summary)


def test_chat_runs_tool_then_returns_grounded_answer(llm_on):
    client = FakeClient([reply(tool=("get_air_quality", {})), reply("AQI is 372 today. Wear a fitted N95 [kb_masks].")])
    events = collect(ChatRequest(household=family(), message="is it safe to walk, which mask?"), client)
    assert "372" in text_of(events)
    done = events[-1]["data"]
    assert done["mode"] == "ai"
    assert done["sources"][0]["id"] == "kb_masks"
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
    assert client.calls == []
    assert "112" in text_of(events)


def test_provider_failure_falls_back_to_rules(llm_on):
    class BrokenClient(FakeClient):
        async def _create(self, **kwargs):
            raise ConnectionError("network down")

    events = collect(ChatRequest(household=family(), message="what about masks"), BrokenClient([]))
    assert events[-1]["data"]["mode"] == "rules"


def test_truncated_answer_is_not_shown(llm_on):
    client = FakeClient([reply("Cut-off draft sentence", finish=types.FinishReason.MAX_TOKENS)])
    events = collect(ChatRequest(household=family(), message="what about masks"), client)
    assert "Cut-off" not in text_of(events)
    assert events[-1]["data"]["mode"] == "rules"


def test_chat_regenerates_wrong_script(llm_on):
    client = FakeClient(
        [
            reply("N95 respirator kapde ke mask se behtar hai aur fit zaroori hai [kb_masks]."),
            reply("N95 कपड़े के मास्क से बेहतर बचाता है [kb_masks]।"),
        ]
    )
    events = collect(ChatRequest(household=family(), language="hi", message="कौन सा मास्क अच्छा है?"), client)
    assert len(client.calls) == 2
    assert "कपड़े" in text_of(events)
    assert events[-1]["data"]["mode"] == "ai"


@pytest.mark.parametrize(
    ("message", "marker"),
    [
        ("my father has chest pain", "Call"),
        ("सीने में दर्द हो रहा है", "कॉल"),
        ("papa ko seene me dard hai", "call karein"),
    ],
)
def test_emergency_reply_uses_question_language(llm_on, message, marker):
    events = collect(ChatRequest(household=family(), language="hi", message=message), FakeClient([]))
    assert marker in text_of(events)


def test_symptom_chat_gets_warning_signs_and_direct_instruction(llm_on):
    client = FakeClient([reply("Aapko khansi hai to ghar ke andar rahein aur doctor se milein [kb_emergency].")])
    events = collect(ChatRequest(household=family(), language="en", message="muje khasi h"), client)
    prompt = client.calls[0]["contents"][-1].parts[0].text
    assert "kb_emergency" in prompt
    assert "Speak to them directly" in prompt
    assert "Roman" in prompt
    assert events[-1]["data"]["mode"] == "ai"
    assert events[-1]["data"]["sources"][0]["id"] == "kb_emergency"


def test_sample_air_data_is_never_given_to_the_model(monkeypatch):
    async def demo_now(_):
        return {"source": "demo", "current": {"pm25": 300.0}, "aqi": {"cpcb": {"aqi": 389}}}

    monkeypatch.setattr(airdata, "now_payload", demo_now)
    result = asyncio.run(assistant_tools.run_tool("get_air_quality", {}, family(), "en"))
    assert result["unavailable"] is True
    assert "389" not in json.dumps(result)


def test_rules_answer_hides_sample_air_numbers(monkeypatch):
    async def demo_now(_):
        return {
            "source": "demo",
            "city": {"name": config.city("delhi")["name"]},
            "current": {"pm25": 300.0},
            "aqi": {"cpcb": {"aqi": 389}},
        }

    monkeypatch.setattr(airdata, "now_payload", demo_now)
    request = ChatRequest(household=family(), message="kaunsa mask pehnu?")
    answer = asyncio.run(assistant._rules_only_answer(request, [], "hinglish"))
    assert "389" not in answer
    assert "available nahi" in answer


def test_rules_fallback_supports_hinglish(llm_on):
    client = FakeClient([reply(finish=types.FinishReason.SAFETY)])
    events = collect(ChatRequest(household=family(), language="en", message="kaunsa mask pehnu?"), client)
    assert "abhi CPCB AQI" in text_of(events)
    assert events[-1]["data"]["mode"] == "rules"


def test_global_budget_stops_ai_calls(llm_on, monkeypatch):
    limits.reset()
    monkeypatch.setattr(config, "LLM_MAX_CHATS_PER_MINUTE", 1)
    client = FakeClient([reply("Wear a fitted N95 [kb_masks].")])
    first = collect(ChatRequest(household=family(), message="what about masks"), client)
    second = collect(ChatRequest(household=family(), message="what about masks"), client)
    limits.reset()
    assert first[-1]["data"]["mode"] == "ai"
    assert second[-1]["data"]["mode"] == "rules"
    assert len(client.calls) == 1


def test_refusal_falls_back_to_rules(llm_on):
    client = FakeClient([reply(finish=types.FinishReason.SAFETY)])
    events = collect(ChatRequest(household=family(), message="what about masks"), client)
    assert events[-1]["data"]["mode"] == "rules"
