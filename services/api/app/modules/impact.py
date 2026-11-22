"""Impact Engine: the only source of health and emissions numbers shown to users.

Indoor air uses the single-zone mass balance from System Design section 3.1,
C' = lambda*P*C_out - (lambda + k_dep + CADR/V)*C + S/V, solved exactly per hour.
Uncertainty is propagated by Monte Carlo with common random numbers, so baseline
and action scenarios are compared under identical assumptions.
"""
from __future__ import annotations

import copy
import hashlib
from dataclasses import dataclass, field

import numpy as np

from app.core import config
from app.core.schemas import Household

N_DRAWS = 200
CEILING_M = 2.8
CIGARETTE_UG_M3 = 22.0
WINDOW_OPEN_ACH = 6.0
WORKPLACE_FACTOR = 0.55
WORKDAYS_PER_MONTH = 22
BASE_ACH = {"apartment": 0.8, "independent": 1.2, "informal": 2.5}
# Share of cooking emissions that reaches the main living room, not the kitchen peak.
COOKING_UG_H = {"lpg": 4_000, "png": 3_600, "induction": 1_500, "biomass": 60_000}
HEATING_UG_H = {"none": 0, "electric": 0, "gas": 3_000, "coal_wood": 60_000}
BREATHING_M3_H = {"infant": 0.2, "child": 0.4, "teen": 0.55, "adult": 0.6, "elder": 0.55}
ACTIVITY_MULT = {"home": 1.0, "work": 1.2, "commute": 1.5, "outdoor": 2.5}
NIGHT_HOURS = [22, 23, 0, 1, 2, 3, 4, 5, 6]
DEFAULT_PURIFIER_HOURS = [19, 20, 21]
TIER_NAMES = {0: "T0", 1: "T1", 2: "T2", 3: "T3"}

ASSUMPTIONS = {
    "en": ["Single-room model", "Typical home air leakage for your dwelling type", "Outdoor forecast may vary by about 12%"],
    "hi": ["एक कमरे का मॉडल", "आपके घर के प्रकार के अनुसार सामान्य हवा का रिसाव", "बाहरी पूर्वानुमान में लगभग 12% का अंतर संभव"],
}
CIGARETTE_CAVEAT = {
    "en": "A rough comparison from Berkeley Earth (22 µg/m³ for 24 hours ≈ 1 cigarette). It is not a medical measure.",
    "hi": "Berkeley Earth की मोटी तुलना (24 घंटे 22 µg/m³ ≈ 1 सिगरेट)। यह चिकित्सीय माप नहीं है।",
}


def member_tier(member) -> int:
    if member.age_band == "infant" or set(member.conditions) & {"asthma", "copd", "cardiac"}:
        return 3
    if member.age_band == "child":
        return 2
    if member.age_band == "elder" or member.pregnant:
        return 1
    return 0


def household_tier(household: Household) -> int:
    return max(member_tier(member) for member in household.members)


def focus_member(household: Household):
    return max(household.members, key=member_tier)


def clean_hour(c_out: np.ndarray, start: int = 10, end: int = 17) -> int:
    return start + int(np.argmin(c_out[start:end]))


@dataclass
class Scenario:
    ach_base: float
    vent: np.ndarray
    cadr: np.ndarray
    sources: dict[str, np.ndarray]
    micro: list[str]
    commute_factor: float
    k_add: float = 0.0
    mask: tuple[float, float] | None = None
    emissions_mode: str | None = None
    avoid_trip: bool = False
    meta: dict = field(default_factory=dict)


def _hours(values: list[int], amount: float) -> np.ndarray:
    array = np.zeros(24)
    array[values] = amount
    return array


def filter_derate(age_months: int) -> float:
    return max(0.4, 1 - 0.06 * age_months)


def goes_to_work(household: Household) -> bool:
    return household.commute_mode != "none" and focus_member(household).age_band in {"teen", "adult"}


def baseline(household: Household) -> Scenario:
    micro = ["home"] * 24
    focus = focus_member(household)
    if goes_to_work(household):
        micro[8], micro[18] = "commute", "commute"
        for hour in range(9, 18):
            micro[hour] = "work"
    elif focus.age_band == "child":
        micro[8], micro[14] = "commute", "commute"
        for hour in range(9, 14):
            micro[hour] = "work"
    if household.outdoor_routine and focus.age_band != "infant":
        micro[7] = "outdoor"

    cadr = np.zeros(24)
    if household.has_purifier:
        cadr = _hours(DEFAULT_PURIFIER_HOURS, household.purifier_cadr * filter_derate(household.filter_age_months))

    sources = {
        "cooking": _hours([8, 13, 19], COOKING_UG_H[household.cooking_fuel]),
        "heating": _hours([18, 19, 20, 21], HEATING_UG_H[household.heating]),
        "incense": _hours([6], 20_000 if household.uses_incense else 0),
        "coil": _hours([21, 22, 23], 20_000 if household.uses_coil else 0),
    }
    factor = config.factors()["transport"][household.commute_mode]["exposure_factor"]
    # Default habit: windows opened for 30 minutes after breakfast, near the morning peak.
    return Scenario(BASE_ACH[household.home_type], _hours([9], WINDOW_OPEN_ACH * 0.5), cadr, sources, micro, factor)


def _effect_ach(result: Scenario, value, _: Household, __: np.ndarray) -> None:
    result.ach_base *= value


def _effect_deposition(result: Scenario, value, _: Household, __: np.ndarray) -> None:
    result.k_add += value


def _effect_sources(result: Scenario, value: dict, _: Household, __: np.ndarray) -> None:
    for name, multiplier in value.items():
        result.sources[name] = result.sources[name] * multiplier


def _effect_ventilation(result: Scenario, _: bool, __: Household, c_out: np.ndarray) -> None:
    hour = clean_hour(c_out)
    minutes = 20 if c_out[hour] < 150 else 10
    result.vent = _hours([hour], WINDOW_OPEN_ACH * minutes / 60)


def _effect_purifier_night(result: Scenario, _: bool, household: Household, __: np.ndarray) -> None:
    if household.has_purifier:
        result.cadr[NIGHT_HOURS] = household.purifier_cadr * filter_derate(household.filter_age_months)


def _effect_fresh_filter(result: Scenario, _: bool, household: Household, __: np.ndarray) -> None:
    if household.has_purifier:
        result.cadr = result.cadr / filter_derate(household.filter_age_months)


def _effect_add_cadr(result: Scenario, value: dict, _: Household, __: np.ndarray) -> None:
    result.cadr[NIGHT_HOURS] = result.cadr[NIGHT_HOURS] + value["value"]


def _without_outdoor(micro: list[str]) -> list[str]:
    return ["home" if place == "outdoor" else place for place in micro]


def _effect_remove_outdoor(result: Scenario, _: bool, __: Household, ___: np.ndarray) -> None:
    result.micro = _without_outdoor(result.micro)


def _effect_shift_outdoor(result: Scenario, _: bool, __: Household, c_out: np.ndarray) -> None:
    free = [hour for hour in range(10, 17) if result.micro[hour] == "home"]
    if "outdoor" in result.micro and free:
        target = min(free, key=lambda hour: c_out[hour])
        result.micro = _without_outdoor(result.micro)
        result.micro[target] = "outdoor"


def _effect_commute_mult(result: Scenario, value, _: Household, __: np.ndarray) -> None:
    result.commute_factor *= value


def _effect_commute_to(result: Scenario, value: str, _: Household, __: np.ndarray) -> None:
    result.commute_factor = config.factors()["transport"][value]["exposure_factor"]
    result.emissions_mode = value


def _effect_no_commute(result: Scenario, _: bool, __: Household, ___: np.ndarray) -> None:
    result.micro = ["home" if place in {"commute", "work"} else place for place in result.micro]
    result.avoid_trip = True


def _effect_mask(result: Scenario, value: list[float], _: Household, __: np.ndarray) -> None:
    result.mask = (value[0], value[1])


# Applied in this order, so one action's effect is always deterministic.
EFFECT_HANDLERS = (
    ("ach_mult", _effect_ach),
    ("k_add", _effect_deposition),
    ("source_mult", _effect_sources),
    ("shift_ventilation", _effect_ventilation),
    ("purifier_night", _effect_purifier_night),
    ("fresh_filter", _effect_fresh_filter),
    ("add_cadr", _effect_add_cadr),
    ("remove_outdoor", _effect_remove_outdoor),
    ("shift_outdoor", _effect_shift_outdoor),
    ("commute_mult", _effect_commute_mult),
    ("commute_to", _effect_commute_to),
    ("no_commute", _effect_no_commute),
    ("mask", _effect_mask),
)


def apply_effect(scenario: Scenario, effect: dict, household: Household, c_out: np.ndarray) -> Scenario:
    result = copy.deepcopy(scenario)
    for key, handler in EFFECT_HANDLERS:
        if key in effect and effect[key] is not False:
            handler(result, effect[key], household, c_out)
    return result


def _seed(household: Household, c_out: np.ndarray) -> int:
    payload = household.model_dump_json() + np.round(c_out, 1).tobytes().hex()
    return int(hashlib.sha256(payload.encode()).hexdigest()[:8], 16)


class Draws:
    def __init__(self, seed: int):
        rng = np.random.default_rng(seed)
        self.penetration = rng.uniform(0.6, 0.9, N_DRAWS)
        self.k_dep = rng.uniform(0.1, 0.4, N_DRAWS)
        self.ach = rng.lognormal(0, 0.25, N_DRAWS)
        self.cadr = rng.uniform(0.7, 1.0, N_DRAWS)
        self.source = rng.uniform(0.6, 1.4, N_DRAWS)
        self.outdoor = np.clip(rng.normal(1, 0.12, N_DRAWS), 0.7, 1.3)
        self.mask = rng.uniform(0, 1, N_DRAWS)


def indoor_series(c_out, ach, cadr, source, volume, penetration, k_dep) -> np.ndarray:
    """Hour-averaged indoor PM2.5 for each draw, after a two-day spin-up. Arrays are draws x 24."""
    loss = ach + k_dep[:, None] + cadr / volume
    steady = (ach * penetration[:, None] * c_out + source / volume) / loss
    decay = np.exp(-loss)
    average_factor = (1 - decay) / loss
    current = steady[:, 0].copy()
    result = np.zeros_like(c_out)
    for _ in range(3):
        for hour in range(24):
            result[:, hour] = steady[:, hour] + (current - steady[:, hour]) * average_factor[:, hour]
            current = steady[:, hour] + (current - steady[:, hour]) * decay[:, hour]
    return result


def simulate(scenario: Scenario, household: Household, c_out: np.ndarray, draws: Draws) -> dict:
    volume = household.room_m2 * CEILING_M
    outdoor = c_out[None, :] * draws.outdoor[:, None]
    ach = (scenario.ach_base + scenario.vent)[None, :] * draws.ach[:, None]
    cadr = scenario.cadr[None, :] * draws.cadr[:, None]
    source = np.sum(list(scenario.sources.values()), axis=0)[None, :] * draws.source[:, None]
    indoor = indoor_series(outdoor, ach, cadr, source, volume, draws.penetration, draws.k_dep + scenario.k_add)

    exposure = indoor.copy()
    mask_pass = np.ones(N_DRAWS)
    if scenario.mask:
        low, high = scenario.mask
        mask_pass = 1 - (low + draws.mask * (high - low))
    breathing = np.zeros(24)
    rate = BREATHING_M3_H[focus_member(household).age_band]
    for hour, place in enumerate(scenario.micro):
        breathing[hour] = rate * ACTIVITY_MULT[place]
        if place == "outdoor":
            exposure[:, hour] = outdoor[:, hour] * mask_pass
        elif place == "commute":
            exposure[:, hour] = outdoor[:, hour] * scenario.commute_factor * mask_pass
        elif place == "work":
            exposure[:, hour] = outdoor[:, hour] * WORKPLACE_FACTOR
    return {
        "indoor": indoor,
        "exposure": exposure,
        "total": exposure.sum(axis=1),
        "dose": (exposure * breathing).sum(axis=1),
    }


def _range(values: np.ndarray, digits: int, unit: str | None = None) -> dict:
    low, central, high = np.percentile(values, [10, 50, 90])
    payload: dict[str, float | str] = {"low": round(float(low), digits), "central": round(float(central), digits), "high": round(float(high), digits)}
    if unit:
        payload["unit"] = unit
    return payload


def emissions_avoided(scenario: Scenario, household: Household) -> dict | None:
    table = config.factors()["transport"]
    start = table[household.commute_mode]
    daily_km = household.commute_km * 2
    if scenario.avoid_trip:
        target = table["none"]
    elif scenario.emissions_mode:
        target = table[scenario.emissions_mode]
    else:
        return None
    return {
        "pm25_g": round((start["pm25_g_km"] - target["pm25_g_km"]) * daily_km, 2),
        "co2e_kg": round((start["co2e_kg_km"] - target["co2e_kg_km"]) * daily_km, 2),
        "per": "day",
    }


def compare(base: dict, action: dict, scenario: Scenario, household: Household, language: str) -> dict:
    delta_total = base["total"] - action["total"]
    delta_24h = delta_total / 24
    percent = 100 * delta_total / base["total"]
    return {
        "delta_exposure": _range(delta_total, 0, "µg/m³·h"),
        "delta_24h_pm25": _range(delta_24h, 1, "µg/m³"),
        "percent": _range(percent, 0, "%"),
        "dose_avoided_ug": _range(base["dose"] - action["dose"], 0, "µg"),
        "cig_equiv_saved": _range(delta_24h / CIGARETTE_UG_M3, 2),
        "cig_caveat": CIGARETTE_CAVEAT[language],
        "emissions": emissions_avoided(scenario, household),
        "assumptions": ASSUMPTIONS[language],
    }


class ImpactEngine:
    """Holds one household-day so many actions are compared against one baseline."""

    def __init__(self, household: Household, c_out: list[float], language: str = "en"):
        self.household = household
        self.c_out = np.asarray(c_out, dtype=float)
        self.language = language
        self.draws = Draws(_seed(household, self.c_out))
        self.base_scenario = baseline(household)
        self.base = simulate(self.base_scenario, household, self.c_out, self.draws)

    def scenario_for(self, action_ids: list[str]) -> Scenario:
        catalogue = config.actions()
        scenario = self.base_scenario
        # Moving activity must run before removing it, so the combination stays well defined.
        ordered = sorted(action_ids, key=lambda item: "remove_outdoor" in catalogue.get(item, {}).get("effect", {}))
        for action_id in ordered:
            if action_id in catalogue:
                scenario = apply_effect(scenario, catalogue[action_id]["effect"], self.household, self.c_out)
        return scenario

    def impact(self, action_ids: list[str]) -> dict:
        scenario = self.scenario_for(action_ids)
        result = simulate(scenario, self.household, self.c_out, self.draws)
        return compare(self.base, result, scenario, self.household, self.language)

    def summary(self, action_ids: list[str]) -> dict:
        scenario = self.scenario_for(action_ids)
        result = simulate(scenario, self.household, self.c_out, self.draws)
        before = self.base["total"] / 24
        after = result["total"] / 24
        return {
            "before_24h": _range(before, 0, "µg/m³"),
            "after_24h": _range(after, 0, "µg/m³"),
            "cig_before": round(float(np.median(before)) / CIGARETTE_UG_M3, 1),
            "cig_after": round(float(np.median(after)) / CIGARETTE_UG_M3, 1),
            "impact": compare(self.base, result, scenario, self.household, self.language),
            "hourly_before": np.round(np.median(self.base["exposure"], axis=0), 0).tolist(),
            "hourly_after": np.round(np.median(result["exposure"], axis=0), 0).tolist(),
            "hourly_outdoor": np.round(self.c_out, 0).tolist(),
        }

    def indoor_scenario(self, windows_open_minutes: int, sealed: bool, purifier_on: bool, cooking_vented: bool) -> dict:
        scenario = copy.deepcopy(self.base_scenario)
        scenario.vent = _hours([9], WINDOW_OPEN_ACH * windows_open_minutes / 60)
        if sealed:
            scenario.ach_base *= 0.7
        if purifier_on:
            cadr = self.household.purifier_cadr if self.household.has_purifier else 170
            scenario.cadr = np.full(24, cadr * (filter_derate(self.household.filter_age_months) if self.household.has_purifier else 1))
        if cooking_vented:
            scenario.sources["cooking"] = scenario.sources["cooking"] * 0.55
        result = simulate(scenario, self.household, self.c_out, self.draws)
        indoor = np.median(result["indoor"], axis=0)
        base_indoor = np.median(self.base["indoor"], axis=0)
        return {
            "hourly_indoor": np.round(indoor, 0).tolist(),
            "hourly_baseline": np.round(base_indoor, 0).tolist(),
            "hourly_outdoor": np.round(self.c_out, 0).tolist(),
            "indoor_24h": _range(result["indoor"].mean(axis=1), 0, "µg/m³"),
            "baseline_24h": _range(self.base["indoor"].mean(axis=1), 0, "µg/m³"),
            "outdoor_24h": round(float(self.c_out.mean())),
            "indoor_share_percent": round(100 * float(indoor.mean()) / max(float(self.c_out.mean()), 1)),
            "assumptions": ASSUMPTIONS[self.language],
        }


def purifier_check(household: Household) -> dict:
    volume = household.room_m2 * CEILING_M
    target_cadr = round(volume * 5)  # About five clean air changes per hour.
    effective = round(household.purifier_cadr * filter_derate(household.filter_age_months)) if household.has_purifier else 0
    return {
        "room_volume_m3": round(volume),
        "target_cadr_m3h": target_cadr,
        "effective_cadr_m3h": effective,
        "adequate": effective >= target_cadr,
        "clean_air_changes": round(effective / volume, 1),
        "filter_health_percent": round(filter_derate(household.filter_age_months) * 100) if household.has_purifier else None,
    }
