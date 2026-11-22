"""Household scenarios: the daily baseline and the effect of each action on it."""

from __future__ import annotations

import copy
from dataclasses import dataclass, field

import numpy as np

from app.core import config
from app.core.schemas import Household, Member
from app.core.types import JsonDict

WINDOW_OPEN_ACH = 6.0
WORKPLACE_FACTOR = 0.55
WORKDAYS_PER_MONTH = 22
BASE_ACH = {"apartment": 0.8, "independent": 1.2, "informal": 2.5}
# Indoor PM2.5 source strength while each fuel is burning.
COOKING_UG_H = {"lpg": 4_000, "png": 3_600, "induction": 1_500, "biomass": 60_000}
HEATING_UG_H = {"none": 0, "electric": 0, "gas": 3_000, "coal_wood": 60_000}
NIGHT_HOURS = [22, 23, 0, 1, 2, 3, 4, 5, 6]
DEFAULT_PURIFIER_HOURS = [19, 20, 21]


def member_tier(member: Member) -> int:
    if member.age_band == "infant" or set(member.conditions) & {"asthma", "copd", "cardiac"}:
        return 3
    if member.age_band == "child":
        return 2
    if member.age_band == "elder" or member.pregnant:
        return 1
    return 0


def household_tier(household: Household) -> int:
    return max(member_tier(member) for member in household.members)


def focus_member(household: Household) -> Member:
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
    meta: JsonDict = field(default_factory=JsonDict)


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


def _effect_ach(result: Scenario, value: float, _: Household, __: np.ndarray) -> None:
    result.ach_base *= value


def _effect_deposition(result: Scenario, value: float, _: Household, __: np.ndarray) -> None:
    result.k_add += value


def _effect_sources(result: Scenario, value: JsonDict, _: Household, __: np.ndarray) -> None:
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


def _effect_add_cadr(result: Scenario, value: JsonDict, _: Household, __: np.ndarray) -> None:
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


def _effect_commute_mult(result: Scenario, value: float, _: Household, __: np.ndarray) -> None:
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


def apply_effect(scenario: Scenario, effect: JsonDict, household: Household, c_out: np.ndarray) -> Scenario:
    result = copy.deepcopy(scenario)
    for key, handler in EFFECT_HANDLERS:
        if key in effect and effect[key] is not False:
            handler(result, effect[key], household, c_out)
    return result
