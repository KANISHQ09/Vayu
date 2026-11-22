import asyncio
import json

import httpx
import pytest

from app.core import config, limits


def test_budget_windows_reopen(monkeypatch):
    limits.reset()
    monkeypatch.setattr(config, "LLM_MAX_CHATS_PER_MINUTE", 1)
    monkeypatch.setattr(config, "LLM_MAX_CHATS_PER_DAY", 2)
    assert limits.allow_llm_chat(0)
    assert not limits.allow_llm_chat(30)
    assert limits.allow_llm_chat(61)
    assert not limits.allow_llm_chat(200)
    assert limits.allow_llm_chat(86_500)
    limits.reset()


@pytest.mark.parametrize(("result", "allowed"), [(1, True), (0, False)])
def test_shared_budget_follows_redis(redis_on, result, allowed):
    seen = {}

    def handler(request):
        seen["auth"] = request.headers["authorization"]
        seen["command"] = json.loads(request.content)
        return httpx.Response(200, json={"result": result})

    assert asyncio.run(limits.reserve_llm_chat(httpx.MockTransport(handler))) is allowed
    assert seen["auth"] == "Bearer token"
    assert seen["command"][0] == "EVAL"


@pytest.mark.parametrize(
    "response", [httpx.Response(500), httpx.Response(200, text="not json"), httpx.Response(200, json={"error": "ERR"})]
)
def test_redis_failure_blocks_ai(redis_on, response):
    assert asyncio.run(limits.reserve_llm_chat(httpx.MockTransport(lambda _: response))) is False


def test_production_without_redis_blocks_ai(monkeypatch):
    monkeypatch.setattr(config, "REDIS_REST_URL", "")
    monkeypatch.setattr(config, "REDIS_REST_TOKEN", "")
    monkeypatch.setattr(config, "IS_PRODUCTION", True)
    assert asyncio.run(limits.reserve_llm_chat()) is False
