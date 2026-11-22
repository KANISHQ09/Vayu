"""Impact Engine: the only source of health and emissions numbers shown to users.

Indoor air uses the single-zone mass balance from System Design section 3.1,
C' = lambda*P*C_out - (lambda + k_dep + CADR/V)*C + S/V, solved exactly per hour.
Uncertainty is propagated by Monte Carlo with common random numbers, so baseline
and action scenarios are compared under identical assumptions.
"""

from __future__ import annotations

import copy
import hashlib

import numpy as np

from app.core import config
from app.core.schemas import Household
from app.core.types import JsonDict
from app.modules.scenario import (
    WINDOW_OPEN_ACH,
    WORKPLACE_FACTOR,
    Scenario,
    _hours,
    apply_effect,
    baseline,
    filter_derate,
    focus_member,
)

N_DRAWS = 200
CEILING_M = 2.8
CIGARETTE_UG_M3 = 22.0
BREATHING_M3_H = {"infant": 0.2, "child": 0.4, "teen": 0.55, "adult": 0.6, "elder": 0.55}
ACTIVITY_MULT = {"home": 1.0, "work": 1.2, "commute": 1.5, "outdoor": 2.5}

ASSUMPTIONS = {
    "en": [
        "Single-room model",
        "Typical home air leakage for your dwelling type",
        "Outdoor forecast may vary by about 12%",
    ],
    "hi": ["एक कमरे का मॉडल", "आपके घर के प्रकार के अनुसार सामान्य हवा का रिसाव", "बाहरी पूर्वानुमान में लगभग 12% का अंतर संभव"],
}
CIGARETTE_CAVEAT = {
    "en": "A rough comparison from Berkeley Earth (22 µg/m³ for 24 hours ≈ 1 cigarette). It is not a medical measure.",
    "hi": "Berkeley Earth की मोटी तुलना (24 घंटे 22 µg/m³ ≈ 1 सिगरेट)। यह चिकित्सीय माप नहीं है।",
}


def _seed(household: Household, c_out: np.ndarray) -> int:
    payload = household.model_dump_json() + np.round(c_out, 1).tobytes().hex()
    return int(hashlib.sha256(payload.encode()).hexdigest()[:8], 16)


class Draws:
    """Shared random draws, so scenarios are compared under identical assumptions."""

    def __init__(self, seed: int) -> None:
        """Sample every uncertain model input from a deterministic seed."""
        rng = np.random.default_rng(seed)
        self.penetration = rng.uniform(0.6, 0.9, N_DRAWS)
        self.k_dep = rng.uniform(0.1, 0.4, N_DRAWS)
        self.ach = rng.lognormal(0, 0.25, N_DRAWS)
        self.cadr = rng.uniform(0.7, 1.0, N_DRAWS)
        self.source = rng.uniform(0.6, 1.4, N_DRAWS)
        self.outdoor = np.clip(rng.normal(1, 0.12, N_DRAWS), 0.7, 1.3)
        self.mask = rng.uniform(0, 1, N_DRAWS)


def indoor_series(
    c_out: np.ndarray,
    ach: np.ndarray,
    cadr: np.ndarray,
    source: np.ndarray,
    volume: float,
    penetration: np.ndarray,
    k_dep: np.ndarray,
) -> np.ndarray:
    """Hour-averaged indoor PM2.5 for each draw, after a two-day spin-up. Arrays are draws x 24."""
    loss = ach + k_dep[:, None] + cadr / volume
    steady = (ach * penetration[:, None] * c_out + source / volume) / loss
    decay = np.exp(-loss)
    average_factor = (1 - decay) / loss
    current = steady[:, 0].copy()
    result: np.ndarray = np.zeros_like(c_out)
    for _ in range(3):
        for hour in range(24):
            result[:, hour] = steady[:, hour] + (current - steady[:, hour]) * average_factor[:, hour]
            current = steady[:, hour] + (current - steady[:, hour]) * decay[:, hour]
    return result


def simulate(scenario: Scenario, household: Household, c_out: np.ndarray, draws: Draws) -> JsonDict:
    """Simulate one scenario's indoor air, exposure and inhaled dose for every draw."""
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


def _range(values: np.ndarray, digits: int, unit: str | None = None) -> JsonDict:
    low, central, high = np.percentile(values, [10, 50, 90])
    payload: dict[str, float | str] = {
        "low": round(float(low), digits),
        "central": round(float(central), digits),
        "high": round(float(high), digits),
    }
    if unit:
        payload["unit"] = unit
    return payload


def emissions_avoided(scenario: Scenario, household: Household) -> JsonDict | None:
    """Return daily emissions avoided by a commute change, if the scenario has one."""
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


def compare(base: JsonDict, action: JsonDict, scenario: Scenario, household: Household, language: str) -> JsonDict:
    """Summarise how a scenario differs from the baseline, with uncertainty ranges."""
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

    def __init__(self, household: Household, c_out: list[float], language: str = "en") -> None:
        """Prepare the household's baseline day."""
        self.household = household
        self.c_out = np.asarray(c_out, dtype=float)
        self.language = language
        self.draws = Draws(_seed(household, self.c_out))
        self.base_scenario = baseline(household)
        self.base = simulate(self.base_scenario, household, self.c_out, self.draws)

    def scenario_for(self, action_ids: list[str]) -> Scenario:
        """Apply actions to the baseline in a well-defined order."""
        catalogue = config.actions()
        scenario = self.base_scenario
        # Moving activity must run before removing it, so the combination stays well defined.
        ordered = sorted(action_ids, key=lambda item: "remove_outdoor" in catalogue.get(item, {}).get("effect", {}))
        for action_id in ordered:
            if action_id in catalogue:
                scenario = apply_effect(scenario, catalogue[action_id]["effect"], self.household, self.c_out)
        return scenario

    def impact(self, action_ids: list[str]) -> JsonDict:
        """Return the impact of a set of actions against the baseline."""
        scenario = self.scenario_for(action_ids)
        result = simulate(scenario, self.household, self.c_out, self.draws)
        return compare(self.base, result, scenario, self.household, self.language)

    def summary(self, action_ids: list[str]) -> JsonDict:
        """Return before and after exposure with hourly series for a set of actions."""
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

    def indoor_scenario(
        self, windows_open_minutes: int, sealed: bool, purifier_on: bool, cooking_vented: bool
    ) -> JsonDict:
        """Simulate one Indoor Air Lab configuration."""
        scenario = copy.deepcopy(self.base_scenario)
        scenario.vent = _hours([9], WINDOW_OPEN_ACH * windows_open_minutes / 60)
        if sealed:
            scenario.ach_base *= 0.7
        if purifier_on:
            cadr = self.household.purifier_cadr if self.household.has_purifier else 170
            scenario.cadr = np.full(
                24, cadr * (filter_derate(self.household.filter_age_months) if self.household.has_purifier else 1)
            )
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


def purifier_check(household: Household) -> JsonDict:
    """Compare a purifier's effective clean air rate with the room's needs."""
    volume = household.room_m2 * CEILING_M
    target_cadr = round(volume * 5)  # About five clean air changes per hour.
    effective = (
        round(household.purifier_cadr * filter_derate(household.filter_age_months)) if household.has_purifier else 0
    )
    return {
        "room_volume_m3": round(volume),
        "target_cadr_m3h": target_cadr,
        "effective_cadr_m3h": effective,
        "adequate": effective >= target_cadr,
        "clean_air_changes": round(effective / volume, 1),
        "filter_health_percent": round(filter_derate(household.filter_age_months) * 100)
        if household.has_purifier
        else None,
    }
