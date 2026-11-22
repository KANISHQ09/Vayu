import json

import pytest

from app.modules import safety


@pytest.mark.parametrize(
    "text",
    [
        "my father has chest pain",
        "baby cannot breathe",
        "सीने में दर्द हो रहा है",
        "bachhe ko saans nahi aa rahi",
        "her lips turned blue",
    ],
)
def test_emergency_is_escalated(text):
    assert safety.classify_input(text) == "emergency"


@pytest.mark.parametrize(
    "text", ["I am confused about masks", "when should I open windows", "which purifier for a bedroom"]
)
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


def test_grounding_reads_devanagari_digits():
    assert safety.ungrounded_numbers("यह ७२% घटाता है", '{"percent": 38}') == [72.0]


@pytest.mark.parametrize("text", ["muje khasi h", "I have a cough", "मुझे खाँसी है", "bachhe ko bukhar hai"])
def test_symptoms_are_recognised(text):
    assert safety.mentions_symptom(text)


@pytest.mark.parametrize("text", ["saans lene me dikkat ho rahi hai", "sans nhi aa rahi", "sine me dard hai"])
def test_hinglish_emergencies_escalate(text):
    assert safety.classify_input(text) == "emergency"
