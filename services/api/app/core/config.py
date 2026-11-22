"""12-factor configuration and read-only catalogue loading."""
from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

API_ROOT = Path(__file__).resolve().parents[2]
REPO_ROOT = API_ROOT.parents[1]
DATA_DIR = REPO_ROOT / "data"

load_dotenv(API_ROOT / ".env")

LLM_MODEL = os.getenv("LLM_MODEL", "gemini-3.5-flash-lite")
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]


def gemini_api_key() -> str:
    return os.getenv("GEMINI_API_KEY", "").strip()


def llm_enabled() -> bool:
    return bool(gemini_api_key())


@lru_cache
def load(relative_path: str) -> Any:
    with open(DATA_DIR / relative_path, encoding="utf-8") as handle:
        return json.load(handle)


def cities() -> list[dict]:
    return load("cities.json")


def city(city_id: str) -> dict | None:
    return next((item for item in cities() if item["id"] == city_id), None)


def actions() -> dict[str, dict]:
    return {item["id"]: item for item in load("actions/actions.json")}


def rules() -> list[dict]:
    return load("rules/rules.json")


def alternatives() -> list[dict]:
    return load("alternatives/alternatives.json")


def factors() -> dict:
    return load("emission-factors/factors.json")


def knowledge_base() -> list[dict]:
    return load("kb/kb.json")
