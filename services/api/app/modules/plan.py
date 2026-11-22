"""Rule engine and Daily Smog Plan assembly (rules-only mode is also the production fallback)."""

from __future__ import annotations

from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import numpy as np

from app.core import config
from app.core.schemas import Household
from app.core.types import JsonDict
from app.modules import airdata, alternatives
from app.modules.impact import ImpactEngine
from app.modules.scenario import clean_hour, focus_member, goes_to_work, household_tier, ventilation_minutes

BUDGET_ORDER = {"free": 0, "under500": 1, "under5000": 2, "flexible": 3}
COMMUTE_PREFERENCE = ["SWITCH_METRO", "CAR_RECIRCULATE", "QUIET_ROUTE", "WORK_FROM_HOME"]
VENTILATION = "VENTILATE_CLEAN_WINDOW"
MAX_ITEMS = 9
PLAN_CACHE_SIZE = 256
FOCUS_LABEL = {
    "en": {"infant": "your baby", "child": "your child", "teen": "your teen", "adult": "your", "elder": "your elder"},
    "hi": {"infant": "आपके शिशु", "child": "आपके बच्चे", "teen": "आपके किशोर", "adult": "आपके", "elder": "आपके बुज़ुर्ग"},
}
DISCLAIMER = {
    "en": "Educational guidance, not a diagnosis. For symptoms or a chronic condition, talk to a doctor.",
    "hi": "यह शैक्षिक जानकारी है, निदान नहीं। लक्षण या पुरानी बीमारी हो तो डॉक्टर से बात करें।",
}
_plan_cache: OrderedDict[tuple[object, ...], JsonDict] = OrderedDict()


@dataclass(frozen=True)
class ScoredAction:
    """An eligible action with its ranking score and modelled impact."""

    score: float
    action_id: str
    meta: JsonDict
    action: JsonDict
    impact: JsonDict | None


def clear_plan_cache() -> None:
    """Forget all cached plans."""
    _plan_cache.clear()


def requirement_met(requires: JsonDict, household: Household, tier: int) -> bool:
    """Check an action's declarative requirements against the household."""
    city = config.city(household.city) or {}
    goes_out = household.commute_mode != "none" or household.outdoor_routine
    checks: dict[str, Callable[[Any], bool]] = {
        "purifier": lambda value: household.has_purifier == value,
        "min_filter_age": lambda value: household.filter_age_months >= value,
        "incense": lambda value: household.uses_incense == value,
        "coil": lambda value: household.uses_coil == value,
        "heating": lambda value: household.heating == value,
        "goes_out": lambda value: goes_out == value,
        "outdoor_routine": lambda value: household.outdoor_routine == value,
        "commute_in": lambda value: household.commute_mode in value,
        "metro_city": lambda value: bool(city.get("metro")) == value,
        "min_tier": lambda value: tier >= value,
        "focus_commutes": lambda value: goes_to_work(household) == value,
        # N95s are not sized for young children, so never model one as their protection.
        "focus_can_mask": lambda value: (focus_member(household).age_band not in {"infant", "child"}) == value,
    }
    return all(checks[key](value) for key, value in requires.items())


def _action_eligible(action: JsonDict, household: Household, tier: int) -> bool:
    return BUDGET_ORDER[action["cost_band"]] <= BUDGET_ORDER[household.budget] and requirement_met(
        action["requires"], household, tier
    )


def _remove_conflicts(selected: dict[str, JsonDict]) -> None:
    if "EXERCISE_INDOORS" in selected:
        selected.pop("SHIFT_OUTDOOR", None)
    available = [action_id for action_id in COMMUTE_PREFERENCE if action_id in selected]
    for action_id in available[1:]:
        selected.pop(action_id)


def select_actions(household: Household, mean_pm25: float) -> dict[str, JsonDict]:
    """Evaluate declarative rules and return eligible actions with their rule IDs."""
    tier = household_tier(household)
    catalogue = config.actions()
    selected: dict[str, JsonDict] = {}
    for rule in config.rules():
        when = rule["when"]
        if mean_pm25 < when.get("min_pm25", 0) or tier < when.get("min_tier", 0):
            continue
        for action_id in rule["then"]:
            if _action_eligible(catalogue[action_id], household, tier):
                entry = selected.setdefault(action_id, {"rule_ids": [], "priority": 0})
                entry["rule_ids"].append(rule["id"])
                entry["priority"] = max(entry["priority"], rule["priority"])
    _remove_conflicts(selected)
    return selected


def _window(action: JsonDict, hour: int, minutes: int, household: Household) -> tuple[int, str]:
    block = action["block"]
    if action["id"] == VENTILATION:
        return hour, f"{hour:02d}:00-{hour:02d}:{minutes:02d}"
    if block == "clean_window":
        return hour, f"{hour:02d}:00-{hour + 1:02d}:00"
    if block == "commute":
        return (8, "08:00-09:00") if household.commute_mode != "none" else (7, "07:00-08:00")
    return {
        "morning": (7, "07:00-09:00"),
        "cooking": (19, "19:00-20:00"),
        "evening": (20, "20:00-21:00"),
        "night": (22, "22:00-07:00"),
    }[block]


def _confidence(base: float, impact: JsonDict) -> float:
    spread = impact["delta_24h_pm25"]
    width = abs(spread["high"] - spread["low"]) / (2 * abs(spread["central"]) + 1)
    return round(float(base * (1 - min(width, 0.5))), 2)


def _sources(action: JsonDict, series: JsonDict) -> list[JsonDict]:
    kb = {item["id"]: item for item in config.knowledge_base()}
    sources = [
        {"id": ref, "title": kb[ref]["title"], "publisher": kb[ref]["publisher"], "url": kb[ref]["url"]}
        for ref in action["kb_refs"]
        if ref in kb
    ]
    if series["source"] != "demo":
        sources.append(
            {
                "id": "open_meteo",
                "title": "Air Quality API (CAMS)",
                "publisher": "Open-Meteo",
                "url": "https://open-meteo.com/en/docs/air-quality-api",
            }
        )
    return sources


def _score_actions(selected: dict[str, JsonDict], engine: ImpactEngine) -> list[ScoredAction]:
    catalogue = config.actions()
    scored = []
    for action_id, meta in selected.items():
        action = catalogue[action_id]
        impact = None if action.get("info") else engine.impact([action_id])
        benefit = -1.0 if impact is None else impact["percent"]["central"]
        score = benefit * (1 + 0.05 * meta["priority"]) - 0.5 * action["effort"]
        scored.append(ScoredAction(score, action_id, meta, action, impact))
    return sorted(scored, key=lambda row: row.score, reverse=True)


def _is_effective(row: ScoredAction) -> bool:
    if row.impact is None:
        return True
    central = row.impact["percent"]["central"]
    # Ventilation stays even at a near-zero benefit, because "when do I open windows?" is a core question (US-02).
    return central > 0 or (row.action_id == VENTILATION and central >= 0)


def _choose(scored: list[ScoredAction]) -> list[ScoredAction]:
    effective = [row for row in scored if _is_effective(row)]
    measurable = [row for row in effective if row.impact is not None]
    numeric = measurable[: MAX_ITEMS - 2]
    ventilation = next((row for row in measurable if row.action_id == VENTILATION), None)
    if ventilation and ventilation not in numeric:
        numeric[-1] = ventilation
    return numeric + [row for row in effective if row.impact is None]


def _plan_item(
    row: ScoredAction, context: JsonDict, hour: int, household: Household, series: JsonDict, language: str
) -> JsonDict:
    action = row.action
    start, window = _window(action, hour, context["vent_minutes"], household)
    return {
        "id": f"itm_{row.action_id.lower()}",
        "action_id": row.action_id,
        "category": action["category"],
        "time_window": window,
        "sort_hour": start,
        "title": action["title"][language],
        "how": action["how"][language].format(**context),
        "why": action["why"][language].format(**context),
        "impact": row.impact,
        "info_only": row.impact is None,
        "cost_band": action["cost_band"],
        "effort": action["effort"],
        "confidence": _confidence(series["confidence"], row.impact) if row.impact else None,
        "rule_ids": row.meta["rule_ids"],
        "sources": _sources(action, series),
    }


def _narrative(city: str, mean_pm25: float, summary: JsonDict, age_band: str, language: str) -> str:
    before, after = summary["before_24h"]["central"], summary["after_24h"]["central"]
    percent = summary["impact"]["percent"]["central"]
    label = FOCUS_LABEL[language][age_band]
    average = round(mean_pm25)
    if language == "hi":
        return (
            f"{city} में आज PM2.5 का औसत लगभग {average} µg/m³ है। "
            f"इस योजना से {label} रोज़ का एक्सपोज़र {before:.0f} से घटकर {after:.0f} µg/m³ हो सकता है, "
            f"यानी लगभग {percent:.0f}% कम।"
        )
    owner = label if age_band == "adult" else f"{label}'s"
    return (
        f"{city} averages about {average} µg/m³ of PM2.5 today. "
        f"Following this plan could bring {owner} daily exposure from {before:.0f} to {after:.0f} µg/m³, "
        f"about {percent:.0f}% less."
    )


def _build(household: Household, language: str, series: JsonDict) -> JsonDict:
    c_out = airdata.today_pm25(series)
    array = np.asarray(c_out)
    engine = ImpactEngine(household, c_out, language)
    hour = clean_hour(array)
    context = {
        "clean_pm": round(float(array[hour])),
        "clean_window": f"{hour:02d}:00",
        "worst_pm": round(float(array.max())),
        "morning_pm": round(float(array[7])),
        "vent_minutes": ventilation_minutes(float(array[hour])),
    }
    chosen = _choose(_score_actions(select_actions(household, float(array.mean())), engine))
    items = sorted(
        (_plan_item(row, context, hour, household, series, language) for row in chosen),
        key=lambda item: item["sort_hour"],
    )
    summary = engine.summary([item["action_id"] for item in items if not item["info_only"]])
    focus = focus_member(household)
    return {
        "date": datetime.now(airdata.IST).strftime("%Y-%m-%d"),
        "mode": "rules",
        "tier": household_tier(household),
        "focus_age_band": focus.age_band,
        "narrative": _narrative(
            series["city"]["name"][language], float(array.mean()), summary, focus.age_band, language
        ),
        "items": items,
        "summary": summary,
        "best_swap": alternatives.best_swap(household, language),
        "clean_hour": hour,
        "air": {
            "source": series["source"],
            "confidence": series["confidence"],
            "stale": series["stale"],
            "fetched_at": series["fetched_at"],
        },
        "disclaimer": DISCLAIMER[language],
    }


async def build_plan(household: Household, language: str) -> JsonDict:
    """Plans are cached until the household, language, air reading or date changes."""
    series = await airdata.get_series(household.city)
    key = (
        household.model_dump_json(),
        language,
        series["source"],
        series["fetched_at"],
        datetime.now(airdata.IST).date(),
    )
    if key in _plan_cache:
        _plan_cache.move_to_end(key)
        return _plan_cache[key]
    result = _build(household, language, series)
    _plan_cache[key] = result
    while len(_plan_cache) > PLAN_CACHE_SIZE:
        _plan_cache.popitem(last=False)
    return result


async def combined_impact(household: Household, action_ids: list[str], language: str) -> JsonDict:
    """Return the combined impact of the chosen actions for today."""
    series = await airdata.get_series(household.city)
    engine = ImpactEngine(household, airdata.today_pm25(series), language)
    valid = [item for item in action_ids if item in config.actions() and not config.actions()[item].get("info")]
    return {"action_ids": valid, **engine.summary(valid)}
