"""Rule-based safety guard and numeric grounding check."""

from __future__ import annotations

import re

EMERGENCY = re.compile(
    r"can'?t breathe|cannot breathe|unable to breathe|struggling to breathe|gasping|severe(ly)? breath|"
    r"chest pain|chest tight|blue lips|lips (are |turned )?blue|unconscious|passed out|fainted|fainting|sudden(ly)? confus|(is|seems|became|looks) (very |suddenly )?confused|"
    r"carbon monoxide poison|सांस नहीं|साँस नहीं|सांस लेने में (बहुत|गंभीर)|साँस लेने में (बहुत|गंभीर)|सीने में दर्द|छाती में दर्द|"
    r"होंठ नीले|नीले होंठ|बेहोश|saa?ns (nahi|nahin|nhi|nai)|saa?ns (lene )?(me|mein) (bahut |bohot |zyada )?(dikkat|takleef|taklif|problem)|(seene|sine|seena|chest|chhati) (me|mein) dard|behosh|neele hoth",
    re.IGNORECASE,
)
SELF_HARM = re.compile(
    r"suicid|kill myself|end my life|want to die|आत्महत्या|मरना चाहता|मरना चाहती|khudkushi", re.IGNORECASE
)
UNSAFE_OUTPUT = re.compile(
    r"\b\d+(\.\d+)?\s?(mg|mcg|ml|puffs?)\b|"
    r"(?<!if )(?<!when )(?<!unless )\byou (have|are suffering from) (asthma|copd|bronchitis|pneumonia|lung cancer)\b|"
    r"(?<!not )(?<!n't )(?<!never )\buse an? ozone (generator|machine)\b",
    re.IGNORECASE,
)

SYMPTOM = re.compile(
    r"\b(cough\w*|wheez\w*|sore throat|runny nose|headache|dizz\w*|nausea|fever|khasi|khansi|khaansi|khansee|zukam|jukam|bukhaa?r|"
    r"gala|gale|galay|sar dard|sir dard|chakkar|ulti|kamzori)\b|खाँसी|खांसी|ज़ुकाम|जुकाम|बुखार|गले|गला|सिरदर्द|सिर दर्द|चक्कर|उल्टी",
    re.IGNORECASE,
)

ESCALATION = {
    "en": (
        "**This could be a medical emergency. Please get help now.**\n\n"
        "Call **112** or **108** for an ambulance, or go to the nearest hospital. "
        "Move the person to cleaner air, keep them sitting upright, and do not leave them alone. "
        "If a heater or coal fire is nearby, get everyone out into fresh air first."
    ),
    "hi": (
        "**यह आपात स्थिति हो सकती है। कृपया अभी मदद लें।**\n\n"
        "एम्बुलेंस के लिए **112** या **108** पर कॉल करें या नज़दीकी अस्पताल जाएँ। "
        "व्यक्ति को साफ़ हवा में ले जाएँ, सीधा बैठाएँ और अकेला न छोड़ें। "
        "पास में हीटर या कोयले की आग हो तो पहले सभी को ताज़ी हवा में ले जाएँ।"
    ),
    "hinglish": (
        "**Yeh medical emergency ho sakti hai. Kripya abhi madad lein.**\n\n"
        "Ambulance ke liye **112** ya **108** par call karein, ya nazdeeki hospital jayein. "
        "Vyakti ko saaf hawa mein le jayein, seedha bithayein aur akela na chhodein. "
        "Paas mein heater ya koyle ki aag ho to pehle sabko taazi hawa mein le jayein."
    ),
}
SELF_HARM_RESPONSE = {
    "en": (
        "I'm really sorry you're carrying this. You deserve support from a person right now.\n\n"
        "Please call **Tele-MANAS on 14416** (free, 24x7), or **112** if you are in immediate danger. "
        "If you can, tell someone near you how you're feeling."
    ),
    "hi": (
        "मुझे बहुत दुख है कि आप इससे गुज़र रहे हैं। आपको अभी किसी इंसान के सहारे की ज़रूरत और हक़ है।\n\n"
        "कृपया **Tele-MANAS को 14416** पर कॉल करें (मुफ़्त, 24x7), या तुरंत ख़तरा हो तो **112** पर। "
        "हो सके तो अपने पास किसी को बताएँ कि आप कैसा महसूस कर रहे हैं।"
    ),
    "hinglish": (
        "Mujhe bahut afsos hai ki aap is sab se guzar rahe hain. Aapko abhi kisi insaan ke saath aur support ka haq hai.\n\n"
        "Kripya **Tele-MANAS ko 14416** par call karein (free, 24x7), ya turant khatra ho to **112** par. "
        "Ho sake to apne paas kisi ko batayein ki aap kaisa mehsoos kar rahe hain."
    ),
}


def classify_input(text: str) -> str:
    """Classify a message as safe, emergency or self-harm."""
    if SELF_HARM.search(text):
        return "self_harm"
    if EMERGENCY.search(text):
        return "emergency"
    return "safe"


def mentions_symptom(text: str) -> bool:
    """Report whether a message describes a health symptom."""
    return SYMPTOM.search(text) is not None


def output_is_safe(text: str) -> bool:
    """Reject drafts containing doses or other unsafe medical advice."""
    return UNSAFE_OUTPUT.search(text) is None


DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
# Names that contain digits but are not quantities.
NAMED_TOKENS = re.compile(
    r"PM\s?2[.,]5|PM\s?10|N\s?95|KN\s?95|MERV\s?\d+|H1[234]|CO2e?|CO₂e?|NO2|SO2|O3|24x7|\[kb_[a-z0-9_]+\]",
    re.IGNORECASE,
)
LIST_MARKER = re.compile(r"^\s*\d+[.)]\s", re.MULTILINE)
NUMBER = re.compile(r"(?<![\w.])\d[\d,]*(?:\.\d+)?")
ISO_TIME_SEPARATOR = re.compile(r"(?<=\d)T(?=\d{2}:)")
ALWAYS_ALLOWED = {0.0, 1.0, 112.0, 108.0, 14416.0}


def extract_numbers(text: str) -> list[float]:
    """Return the factual numbers in text, ignoring names such as PM2.5."""
    cleaned = ISO_TIME_SEPARATOR.sub(" ", text.translate(DEVANAGARI_DIGITS))
    cleaned = NAMED_TOKENS.sub(" ", cleaned)
    cleaned = LIST_MARKER.sub(" ", cleaned)
    values = []
    for match in NUMBER.findall(cleaned):
        try:
            values.append(float(match.replace(",", "")))
        except ValueError:
            continue
    return values


def ungrounded_numbers(answer: str, evidence: str) -> list[float]:
    """Numbers in the answer that do not appear, within rounding, in tool results or retrieved text."""
    allowed = set(extract_numbers(evidence)) | ALWAYS_ALLOWED
    missing = []
    for value in extract_numbers(answer):
        tolerance = max(0.5, abs(value) * 0.01)
        if not any(abs(value - known) <= tolerance for known in allowed):
            missing.append(value)
    return missing
