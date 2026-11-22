"""Search and citation helpers for the local knowledge base."""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass
from functools import lru_cache

from app.core import config
from app.core.types import JsonDict
from app.modules import safety

TOKEN = re.compile(r"[a-z0-9.]+|[ऀ-ॿ]+")
STOP_WORDS = set(
    "a an and are at be can could do does for from how i in is it its me my of on or our should so that the this to "
    "use used we what when which who why will with would you your "
    "kya hai hain ka ki ke ko se mein par aur ya mujhe mera meri mere chahiye "
    "kaise kab kaun kaunsa konsa aaj theek nahi "
    "क्या कब कैसे कौन है हैं का की के को में से पर और मेरे मेरी मेरा चाहिए".split()
)
SYMPTOM_PASSAGES = ("kb_emergency", "kb_vulnerable")
K1 = 1.2
B = 0.75


@dataclass(frozen=True)
class SearchIndex:
    """Precomputed BM25 statistics for one language."""

    documents: tuple[JsonDict, ...]
    terms: tuple[Counter[str], ...]
    lengths: tuple[int, ...]
    average_length: float
    document_frequency: Counter[str]


@lru_cache(maxsize=1)
def _index() -> SearchIndex:
    documents = tuple(config.knowledge_base())
    terms = tuple(
        Counter(
            TOKEN.findall(
                f"{d['title']} {d['tags']} {d['text']['en']} {d['text']['hi']} {d['text']['hinglish']}".lower()
            )
        )
        for d in documents
    )
    lengths = tuple(sum(counter.values()) for counter in terms)
    frequency: Counter[str] = Counter()
    for counter in terms:
        frequency.update(counter.keys())
    return SearchIndex(documents, terms, lengths, sum(lengths) / len(lengths), frequency)


def _passage(document: JsonDict, language: str) -> JsonDict:
    return {
        "id": document["id"],
        "title": document["title"],
        "publisher": document["publisher"],
        "url": document["url"],
        "text": document["text"][language],
    }


def retrieve(query: str, language: str, top_k: int = 4) -> list[JsonDict]:
    """BM25 retrieval over the local knowledge base."""
    index = _index()
    query_terms = set(TOKEN.findall(query.lower())) - STOP_WORDS
    total = len(index.documents)
    scored = []
    for document, terms, length in zip(index.documents, index.terms, index.lengths, strict=True):
        score = 0.0
        for term in query_terms:
            frequency = terms.get(term, 0)
            if frequency:
                containing = index.document_frequency[term]
                idf = math.log(1 + (total - containing + 0.5) / (containing + 0.5))
                score += idf * frequency * (K1 + 1) / (frequency + K1 * (1 - B + B * length / index.average_length))
        if score > 0:
            scored.append((score, document))
    scored.sort(key=lambda row: row[0], reverse=True)
    # Drop weak matches so an answer never drifts onto an unrelated topic.
    floor = scored[0][0] * 0.5 if scored else 0
    return [_passage(document, language) for score, document in scored[:top_k] if score >= floor]


def passages_for(message: str, language: str) -> list[JsonDict]:
    """Return the knowledge passages most relevant to a question."""
    found = retrieve(message, language)
    if not safety.mentions_symptom(message):
        return found
    known = {d["id"]: d for d in config.knowledge_base()}
    urgent = [_passage(known[key], language) for key in SYMPTOM_PASSAGES]
    return urgent + [passage for passage in found if passage["id"] not in SYMPTOM_PASSAGES]


def public_sources(answer: str, passages: list[JsonDict]) -> list[JsonDict]:
    """List the sources actually cited in an answer."""
    cited = set(re.findall(r"\[(kb_[a-z0-9_]+)\]", answer))
    known = {d["id"]: d for d in config.knowledge_base()}
    ordered = [passage["id"] for passage in passages if passage["id"] in cited] + sorted(
        cited - {p["id"] for p in passages}
    )
    return [
        {"id": item, "title": known[item]["title"], "publisher": known[item]["publisher"], "url": known[item]["url"]}
        for item in ordered
        if item in known
    ]


def strip_unknown_citations(answer: str) -> str:
    """Remove citation markers that do not match a known passage."""
    known = {d["id"] for d in config.knowledge_base()}
    return re.sub(r"\s?\[([A-Za-z][A-Za-z0-9_]*)\]", lambda m: m.group(0) if m.group(1) in known else "", answer)
