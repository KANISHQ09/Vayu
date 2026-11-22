"""Chooses each reply's language from the question: English, Hindi or Hinglish."""

from __future__ import annotations

import re
from typing import Literal

# "roman" means Latin letters whose language is unclear, so the model mirrors the question.
ReplyLanguage = Literal["en", "hi", "hinglish", "roman"]
# One unfamiliar word is too little evidence to infer a language.
MIN_SIGNAL_WORDS = 2

DEVANAGARI = re.compile(r"[ऀ-ॿ]")
LATIN = re.compile(r"[A-Za-z]")
WORD = re.compile(r"[a-z']+")
TECHNICAL = re.compile(
    r"\[kb_[a-z0-9_]+\]|https?://\S+|µg/m³|PM\s?2[.,]5|PM\s?10|KN95|N95|AQI|CPCB|CADR|MERV|HEPA|LPG|COPD|CO2e?|CO₂e?|"
    r"WHO|US EPA|EPA|CDC|NIOSH|NHS|DIY|AC|\bkg\b|\bkm\b|\bg\b",
)

HINGLISH_WORDS = set(
    # Words that are also common in English, such as "the", "mere" and "mat", are left out on purpose.
    "kya kyu kyun kyunki kaise kaisa kaisi kab kaha kahan kaun kaunsa kaunsi konsa konsi kitna kitni kitne "
    "hai hain hoga hogi hota hoti raha rahi rahe tha thi theek thik sahi accha acha achha "
    "mujhe mujhko mera meri humein hamara hamari hamare aapka aapki aapke tumhara "
    "aaj abhi subah shaam raat bahar andar ghar khidki darwaza hawa havaa pradushan dhuan dhuaan "
    "bachha bachhe bachche baccha bacche bachon bachchon buzurg dawai dawa saans khansi "
    "karna karni karne karein karo karu chahiye chahie sakta sakti sakte lagana lagaye lagayein pehnu pehne pehnna "
    "kholna kholni kholu kholein khelna khelne jaana jaaye jaye bhejna bhejun chalana chalaye rakhna rakhein "
    "batao bataye bataiye samjhao nahi nahin bahut zyada jyada thoda lekin agar toh mein "
    # Casual chat spellings and common health words.
    "h hu hoon hun hn muje mjhe mujhey mko mereko nhi nai ni kr krna krni kro krte krta krti rha rhi rhe bhi "
    "ky kyaa kese kaisee mai khasi khaansi khansee zukam jukam bukhar bukhaar gala galay dard takleef taklif dikkat "
    "seena seene sine chhati chakkar kamzori ulti gale sardi thand naak aankh jalan pet pani paani khana kharab saaf "
    "bata btao bolo pata lag lagi lagta lagau kuch koi kaafi bohot bhot sans saas".split()
)
WEAK_HINGLISH_WORDS = set("ka ke ki ko se me ya aur par hum kal".split())
ENGLISH_WORDS = set(
    "a an the is are am was were be do does did can could should would will what which who when where why how "
    "my our your this that these those i we you he she they it in on at for from with about to of and or "
    "safe open close wear use help best today now need want".split()
)
NAMES = {"en": "English", "hi": "Hindi", "hinglish": "Hinglish", "roman": "Same as the question"}
INSTRUCTIONS = {
    "en": "Write the whole answer in clear English. Do not use Hindi or Hinglish.",
    "hi": "Write the whole answer in natural Hindi using Devanagari script. Do not use Roman-script Hindi. Keep only technical names such as PM2.5, AQI and N95 in Latin letters.",
    "hinglish": "Write the whole answer in natural Hinglish: Hindi sentences in Roman letters with common English words. Do not use Devanagari script and do not answer in pure English.",
    "roman": "Mirror the question. If it is Hindi written in Roman letters, reply in natural Roman-script Hinglish. If it is English, reply in English. Do not use Devanagari script.",
}


def detect_reply_language(message: str, ui_language: str) -> ReplyLanguage:
    """Choose the reply language from the question's script and words."""
    devanagari = len(DEVANAGARI.findall(message))
    latin = len(LATIN.findall(TECHNICAL.sub(" ", message)))
    if devanagari:
        return "hi" if devanagari >= latin else "hinglish"
    words = WORD.findall(message.lower())
    if any(word in HINGLISH_WORDS for word in words):
        return "hinglish"
    english = sum(word in ENGLISH_WORDS for word in words)
    if not english and sum(word in WEAK_HINGLISH_WORDS for word in words) >= MIN_SIGNAL_WORDS:
        return "hinglish"
    if english:
        return "en"
    if len(words) >= MIN_SIGNAL_WORDS:
        return "roman"
    return "hi" if ui_language == "hi" else "en"


def matches_language(answer: str, language: ReplyLanguage) -> bool:
    """Checks an AI draft really uses the requested language and script."""
    cleaned = TECHNICAL.sub(" ", answer)
    devanagari = len(DEVANAGARI.findall(cleaned))
    latin = len(LATIN.findall(cleaned))
    if language == "hi":
        return devanagari > 0 and latin <= max(16, 0.2 * (devanagari + latin))
    if devanagari:
        return False
    if language == "hinglish":
        words = WORD.findall(cleaned.lower())
        markers = sum(word in HINGLISH_WORDS or word in WEAK_HINGLISH_WORDS for word in words)
        return markers >= max(2, round(0.15 * len(words)))
    return True
