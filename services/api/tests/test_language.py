import pytest

from app.modules import language


@pytest.mark.parametrize(
    ("message", "ui", "expected"),
    [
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
    ],
)
def test_reply_language_follows_the_question(message, ui, expected):
    assert language.detect_reply_language(message, ui) == expected


@pytest.mark.parametrize(
    ("answer", "target", "ok"),
    [
        ("Wear a fitted N95 outdoors [kb_masks].", "en", True),
        ("घर के अंदर रहें।", "en", False),
        ("बाहर N95 पहनें और AQI देखें [kb_masks]।", "hi", True),
        ("N95 respirator kapde ke mask se behtar hai aur fit zaroori hai", "hi", False),
        ("Aaj bahar jaana theek nahi hai.", "hinglish", True),
        ("Please stay indoors today.", "hinglish", False),
        ("If symptoms continue, please see a doctor and keep the windows closed today.", "hinglish", False),
        ("Aaj बाहर मत जाइए.", "hinglish", False),
    ],
)
def test_language_check(answer, target, ok):
    assert language.matches_language(answer, target) is ok
