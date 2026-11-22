"""12-factor configuration and read-only catalogue loading."""

from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any, cast

from dotenv import load_dotenv

from app.core.types import JsonDict

API_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = API_ROOT / "data"

load_dotenv(API_ROOT / ".env")

LLM_MODEL = os.getenv("LLM_MODEL", "gemini-3.5-flash-lite")
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]
IS_VERCEL = bool(os.getenv("VERCEL"))
IS_PRODUCTION = IS_VERCEL or os.getenv("ENVIRONMENT", "development").strip().lower() == "production"
# Vercel sets X-Forwarded-For itself. Elsewhere, enable only behind a proxy that does.
TRUST_PROXY = IS_VERCEL or os.getenv("TRUST_PROXY", "false").strip().lower() == "true"
# Shared store for the AI spend caps. Vercel's Upstash integration may use the KV_ names.
REDIS_REST_URL = (os.getenv("UPSTASH_REDIS_REST_URL") or os.getenv("KV_REST_API_URL") or "").strip().rstrip("/")
REDIS_REST_TOKEN = (os.getenv("UPSTASH_REDIS_REST_TOKEN") or os.getenv("KV_REST_API_TOKEN") or "").strip()
# Hard caps on AI chats across all visitors. Past them, answers stay rules-only.
LLM_MAX_CHATS_PER_MINUTE = int(os.getenv("LLM_MAX_CHATS_PER_MINUTE", "30"))
LLM_MAX_CHATS_PER_DAY = int(os.getenv("LLM_MAX_CHATS_PER_DAY", "500"))


def gemini_api_key() -> str:
    """Return the Gemini key from the environment, or an empty string."""
    return os.getenv("GEMINI_API_KEY", "").strip()


def llm_enabled() -> bool:
    """Report whether AI answers are configured."""
    return bool(gemini_api_key())


@lru_cache
def load(relative_path: str) -> Any:
    """Load and cache a read-only JSON catalogue from the data directory."""
    with open(DATA_DIR / relative_path, encoding="utf-8") as handle:
        return json.load(handle)


def cities() -> list[JsonDict]:
    """Return every supported city."""
    return cast("list[JsonDict]", load("cities.json"))


def city(city_id: str) -> JsonDict | None:
    """Return one city by ID, or None if it is not supported."""
    return next((item for item in cities() if item["id"] == city_id), None)


def actions() -> dict[str, JsonDict]:
    """Return the action catalogue keyed by action ID."""
    return {item["id"]: item for item in load("actions/actions.json")}


def rules() -> list[JsonDict]:
    """Return the declarative plan rules."""
    return cast("list[JsonDict]", load("rules/rules.json"))


def alternatives() -> list[JsonDict]:
    """Return the sustainable alternatives catalogue."""
    return cast("list[JsonDict]", load("alternatives/alternatives.json"))


def factors() -> JsonDict:
    """Return the transport and cooking emission factors."""
    return cast("JsonDict", load("emission-factors/factors.json"))


def community() -> JsonDict:
    """Return the community advisory templates."""
    return cast("JsonDict", load("community/advisories.json"))


def knowledge_base() -> list[JsonDict]:
    """Return the cited health and air-quality passages."""
    return cast("list[JsonDict]", load("kb/kb.json"))
