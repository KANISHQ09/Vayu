import numpy as np
import pytest

from app.core.schemas import Household, Member
from app.modules.impact import ImpactEngine, indoor_series, purifier_check
from app.modules.scenario import household_tier
from tests.helpers import WINTER_DAY, family


def test_mass_balance_steady_state_matches_hand_calculation():
    # C = lambda*P*Cout / (lambda + k + CADR/V) = 1*0.8*200 / (1 + 0.2 + 100/40) = 43.243
    c_out = np.full((1, 24), 200.0)
    result = indoor_series(
        c_out, np.full((1, 24), 1.0), np.full((1, 24), 100.0), np.zeros((1, 24)), 40.0, np.array([0.8]), np.array([0.2])
    )
    assert result[0, -1] == pytest.approx(43.243, abs=0.01)


def test_mass_balance_source_term():
    # C = (S/V) / (lambda + k) = (4000/40) / (1 + 0.25) = 80
    result = indoor_series(
        np.zeros((1, 24)),
        np.ones((1, 24)),
        np.zeros((1, 24)),
        np.full((1, 24), 4000.0),
        40.0,
        np.array([0.8]),
        np.array([0.25]),
    )
    assert result[0, -1] == pytest.approx(80, abs=0.01)


def test_tiers_follow_srs_definition():
    assert household_tier(Household(members=[Member()])) == 0
    assert household_tier(Household(members=[Member(age_band="elder")])) == 1
    assert household_tier(Household(members=[Member(pregnant=True)])) == 1
    assert household_tier(Household(members=[Member(age_band="child")])) == 2
    assert household_tier(Household(members=[Member(age_band="infant")])) == 3
    assert household_tier(Household(members=[Member(conditions=["copd"])])) == 3


def test_engine_is_deterministic():
    first = ImpactEngine(family(), WINTER_DAY).impact(["MASK_N95_TRIPS"])
    second = ImpactEngine(family(), WINTER_DAY).impact(["MASK_N95_TRIPS"])
    assert first == second


@pytest.mark.parametrize(
    "action",
    [
        "SEAL_GAPS",
        "WET_MOP",
        "COOK_EXHAUST",
        "NO_INCENSE",
        "MASK_N95_TRIPS",
        "VENTILATE_CLEAN_WINDOW",
        "WORK_FROM_HOME",
    ],
)
def test_protective_actions_reduce_exposure_with_ordered_range(action):
    # Daytime ventilation only matters to someone who is home during the day.
    mode = "none" if action == "VENTILATE_CLEAN_WINDOW" else "motorbike"
    adult = family(members=[Member(age_band="adult")], commute_mode=mode)
    impact = ImpactEngine(adult, WINTER_DAY).impact([action])
    span = impact["delta_24h_pm25"]
    assert span["central"] > 0
    assert span["low"] <= span["central"] <= span["high"]


def test_cigarette_equivalent_uses_22_rule():
    impact = ImpactEngine(family(), WINTER_DAY).impact(["MASK_N95_TRIPS"])
    assert impact["cig_equiv_saved"]["central"] == pytest.approx(impact["delta_24h_pm25"]["central"] / 22, abs=0.02)


def test_emissions_golden_value():
    impact = ImpactEngine(family(commute_km=10, members=[Member(age_band="adult")]), WINTER_DAY).impact(
        ["WORK_FROM_HOME"]
    )
    assert impact["emissions"] == {"pm25_g": 0.6, "co2e_kg": 1.2, "per": "day"}


def test_purifier_check():
    result = purifier_check(Household(has_purifier=True, purifier_cadr=300, filter_age_months=0, room_m2=14))
    assert result["room_volume_m3"] == 39
    assert result["target_cadr_m3h"] == 196
    assert result["adequate"] is True
