"""Rule engine and Daily Smog Plan assembly (rules-only mode is also the production fallback)."""
from __future__ import annotations

from datetime import datetime

import numpy as np

from app.core import config
from app.core.schemas import Household
from app.modules import airdata
from app.modules.impact import ImpactEngine, clean_hour, focus_member, goes_to_work, household_tier

BUDGET_ORDER = {"free": 0, "under500": 1, "under5000": 2, "flexible": 3}
COMMUTE_PREFERENCE = ["SWITCH_METRO", "CAR_RECIRCULATE", "QUIET_ROUTE", "WORK_FROM_HOME"]
MAX_ITEMS = 9
FOCUS_LABEL = {
    "en": {"infant": "your baby", "child": "your child", "teen": "your teen", "adult": "your", "elder": "your elder"},
    "hi": {"infant": "आपके शिशु", "child": "आपके बच्चे", "teen": "आपके किशोर", "adult": "आपके", "elder": "आपके बुज़ुर्ग"},
}
DISCLAIMER = {
    "en": "Educational guidance, not a diagnosis. For symptoms or a chronic condition, talk to a doctor.",
    "hi": "यह शैक्षिक जानकारी है, निदान नहीं। लक्षण या पुरानी बीमारी हो तो डॉक्टर से बात करें।",
}


def requirement_met(requires: dict, household: Household, tier: int) -> bool:
    city = config.city(household.city) or {}
    goes_out = household.commute_mode != "none" or household.outdoor_routine
    checks = {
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


def select_actions(household: Household, mean_pm25: float) -> dict[str, dict]:
    """Evaluate declarative rules and return eligible actions with their rule IDs."""
    tier = household_tier(household)
    catalogue = config.actions()
    budget = BUDGET_ORDER[household.budget]
    selected: dict[str, dict] = {}
    for rule in config.rules():
        when = rule["when"]
        if mean_pm25 < when.get("min_pm25", 0) or tier < when.get("min_tier", 0):
            continue
        for action_id in rule["then"]:
            action = catalogue[action_id]
            if BUDGET_ORDER[action["cost_band"]] > budget:
                continue
            if not requirement_met(action["requires"], household, tier):
                continue
            entry = selected.setdefault(action_id, {"rule_ids": [], "priority": 0})
            entry["rule_ids"].append(rule["id"])
            entry["priority"] = max(entry["priority"], rule["priority"])

    if "EXERCISE_INDOORS" in selected:
        selected.pop("SHIFT_OUTDOOR", None)
    available = [action_id for action_id in COMMUTE_PREFERENCE if action_id in selected]
    for action_id in available[1:]:
        selected.pop(action_id)
    return selected


def _window(action: dict, hour: int, minutes: int, household: Household) -> tuple[int, str]:
    block = action["block"]
    if action["id"] == "VENTILATE_CLEAN_WINDOW":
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


def _confidence(base: float, impact: dict) -> float:
    spread = impact["delta_24h_pm25"]
    width = abs(spread["high"] - spread["low"]) / (2 * abs(spread["central"]) + 1)
    return round(base * (1 - min(width, 0.5)), 2)


def _sources(action: dict, series: dict) -> list[dict]:
    kb = {item["id"]: item for item in config.knowledge_base()}
    sources = [
        {"id": ref, "title": kb[ref]["title"], "publisher": kb[ref]["publisher"], "url": kb[ref]["url"]}
        for ref in action["kb_refs"] if ref in kb
    ]
    if series["source"] != "demo":
        sources.append({"id": "open_meteo", "title": "Air Quality API (CAMS)", "publisher": "Open-Meteo", "url": "https://open-meteo.com/en/docs/air-quality-api"})
    return sources


async def build_plan(household: Household, language: str) -> dict:
    series = await airdata.get_series(household.city)
    c_out = airdata.today_pm25(series)
    array = np.asarray(c_out)
    engine = ImpactEngine(household, c_out, language)
    selected = select_actions(household, float(array.mean()))
    catalogue = config.actions()

    hour = clean_hour(array)
    minutes = 20 if array[hour] < 150 else 10
    context = {
        "clean_pm": round(float(array[hour])),
        "clean_window": f"{hour:02d}:00",
        "worst_pm": round(float(array.max())),
        "morning_pm": round(float(array[7])),
        "vent_minutes": minutes,
    }

    scored = []
    for action_id, meta in selected.items():
        action = catalogue[action_id]
        info = bool(action.get("info"))
        impact = None if info else engine.impact([action_id])
        benefit = -1.0 if info else impact["percent"]["central"]
        score = benefit * (1 + 0.05 * meta["priority"]) - 0.5 * action["effort"]
        scored.append((score, action_id, meta, action, impact))
    scored.sort(key=lambda row: row[0], reverse=True)

    # Ventilation stays even at a near-zero benefit, because "when do I open windows?" is a core question (US-02).
    effective = [
        row for row in scored
        if row[4] is None or row[4]["percent"]["central"] > 0
        or (row[1] == "VENTILATE_CLEAN_WINDOW" and row[4]["percent"]["central"] >= 0)
    ]
    measurable = [row for row in effective if row[4] is not None]
    numeric = measurable[: MAX_ITEMS - 2]
    ventilation = next((row for row in measurable if row[1] == "VENTILATE_CLEAN_WINDOW"), None)
    if ventilation and ventilation not in numeric:
        numeric[-1] = ventilation
    informational = [row for row in effective if row[4] is None]
    chosen = numeric + informational

    items = []
    for _, action_id, meta, action, impact in chosen:
        start, window = _window(action, hour, minutes, household)
        items.append({
            "id": f"itm_{action_id.lower()}",
            "action_id": action_id,
            "category": action["category"],
            "time_window": window,
            "sort_hour": start,
            "title": action["title"][language],
            "how": action["how"][language].format(**context),
            "why": action["why"][language].format(**context),
            "impact": impact,
            "info_only": impact is None,
            "cost_band": action["cost_band"],
            "effort": action["effort"],
            "confidence": _confidence(series["confidence"], impact) if impact else None,
            "rule_ids": meta["rule_ids"],
            "sources": _sources(action, series),
        })
    items.sort(key=lambda item: item["sort_hour"])

    action_ids = [item["action_id"] for item in items if not item["info_only"]]
    summary = engine.summary(action_ids)
    focus = focus_member(household)
    city_name = series["city"]["name"][language]
    before, after = summary["before_24h"]["central"], summary["after_24h"]["central"]
    percent = summary["impact"]["percent"]["central"]
    label = FOCUS_LABEL[language][focus.age_band]
    narrative = (
        f"{city_name} averages about {round(float(array.mean()))} µg/m³ of PM2.5 today. "
        f"Following this plan could bring {label} daily exposure from {before:.0f} to {after:.0f} µg/m³, about {percent:.0f}% less."
        if language == "en" and focus.age_band == "adult" else
        f"{city_name} averages about {round(float(array.mean()))} µg/m³ of PM2.5 today. "
        f"Following this plan could bring {label}'s daily exposure from {before:.0f} to {after:.0f} µg/m³, about {percent:.0f}% less."
        if language == "en" else
        f"{city_name} में आज PM2.5 का औसत लगभग {round(float(array.mean()))} µg/m³ है। "
        f"इस योजना से {label} रोज़ का एक्सपोज़र {before:.0f} से घटकर {after:.0f} µg/m³ हो सकता है, यानी लगभग {percent:.0f}% कम।"
    )

    return {
        "date": datetime.now(airdata.IST).strftime("%Y-%m-%d"),
        "mode": "rules",
        "tier": household_tier(household),
        "focus_age_band": focus.age_band,
        "narrative": narrative,
        "items": items,
        "summary": summary,
        "clean_hour": hour,
        "air": {"source": series["source"], "confidence": series["confidence"], "stale": series["stale"], "fetched_at": series["fetched_at"]},
        "disclaimer": DISCLAIMER[language],
    }


async def combined_impact(household: Household, action_ids: list[str], language: str) -> dict:
    series = await airdata.get_series(household.city)
    engine = ImpactEngine(household, airdata.today_pm25(series), language)
    valid = [item for item in action_ids if item in config.actions() and not config.actions()[item].get("info")]
    return {"action_ids": valid, **engine.summary(valid)}
