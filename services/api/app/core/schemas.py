"""Request models. The household holds no names, phone numbers or addresses (SEC-06)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

AgeBand = Literal["infant", "child", "teen", "adult", "elder"]
Condition = Literal["asthma", "copd", "cardiac", "allergy"]
CommuteMode = Literal["none", "walk", "cycle", "bus", "metro", "motorbike", "auto", "petrol_car", "diesel_car", "ev"]
Language = Literal["en", "hi"]
Pledge = Literal["ALT_NO_BURN_LEAVES", "ALT_COMPOST", "ALT_NO_IDLE", "ALT_LOCAL_BUY"]


class Member(BaseModel):
    """One household member, described only by coarse health attributes."""

    age_band: AgeBand = "adult"
    conditions: list[Condition] = Field(default_factory=list, max_length=4)
    pregnant: bool = False


class Household(BaseModel):
    """The home, habits and budget that personalise a plan."""

    city: str = "delhi"
    members: list[Member] = Field(default_factory=lambda: [Member()], min_length=1, max_length=12)
    home_type: Literal["apartment", "independent", "informal"] = "apartment"
    room_m2: float = Field(default=14, ge=6, le=60)
    has_purifier: bool = False
    purifier_cadr: float = Field(default=250, ge=0, le=1200)
    filter_age_months: int = Field(default=3, ge=0, le=36)
    cooking_fuel: Literal["lpg", "png", "induction", "biomass"] = "lpg"
    heating: Literal["none", "electric", "gas", "coal_wood"] = "none"
    uses_incense: bool = False
    uses_coil: bool = False
    commute_mode: CommuteMode = "none"
    commute_km: float = Field(default=8, ge=0, le=80)
    outdoor_routine: bool = True
    budget: Literal["free", "under500", "under5000", "flexible"] = "under500"


class PlanRequest(BaseModel):
    """Request for a household's daily plan."""

    household: Household
    language: Language = "en"


class CombinedRequest(PlanRequest):
    """Request for the combined impact of several actions."""

    action_ids: list[str] = Field(default_factory=list, max_length=25)


class IndoorRequest(PlanRequest):
    """What-if settings for the Indoor Air Lab."""

    windows_open_minutes: int = Field(default=30, ge=0, le=240)
    sealed: bool = False
    purifier_on: bool = False
    cooking_vented: bool = False


class AlternativesRequest(PlanRequest):
    """Request for ranked sustainable alternatives."""

    category: str | None = None


def _default_pledges() -> list[Pledge]:
    return ["ALT_NO_BURN_LEAVES", "ALT_NO_IDLE"]


class CommunityRequest(BaseModel):
    """Group details for a shareable community advisory."""

    city: str = "delhi"
    group_type: Literal["school", "rwa", "workplace"] = "rwa"
    households: int = Field(default=100, ge=1, le=5000)
    participation_percent: int = Field(default=50, ge=10, le=100)
    pledges: list[Pledge] = Field(default_factory=_default_pledges, max_length=4)
    language: Language = "en"


class ChatTurn(BaseModel):
    """One earlier message in an assistant conversation."""

    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(PlanRequest):
    """A question for the assistant with its recent history."""

    message: str = Field(min_length=1, max_length=1000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)
