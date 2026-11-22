"""Shared test data and a scripted Gemini client, so tests use no network or API credit."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace

from google.genai import types

from app.core.schemas import Household, Member
from app.modules import assistant

WINTER_DAY = [
    260,
    255,
    250,
    245,
    250,
    270,
    300,
    330,
    340,
    300,
    240,
    190,
    150,
    120,
    110,
    125,
    160,
    210,
    260,
    290,
    310,
    300,
    285,
    270,
]


def family(**overrides):
    values = {
        "city": "delhi",
        "members": [Member(age_band="adult"), Member(age_band="child", conditions=["asthma"])],
        "commute_mode": "motorbike",
        "cooking_fuel": "lpg",
        "uses_incense": True,
        "budget": "under5000",
    }
    return Household(**{**values, **overrides})


class FakeClient:
    """Scripted Gemini API."""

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
        parts.append(
            types.Part(
                function_call=types.FunctionCall(id="call_1", name=tool[0], args=tool[1]),
                thought_signature=b"signature",
            )
        )
    candidate = types.Candidate(content=types.Content(role="model", parts=parts), finish_reason=finish)
    return types.GenerateContentResponse(candidates=[candidate])


def collect(request, client):
    async def run():
        return [event async for event in assistant.chat_events(request, client_factory=lambda: client)]

    return asyncio.run(run())


def text_of(events):
    return "".join(e["data"]["text"] for e in events if e["event"] == "delta")
