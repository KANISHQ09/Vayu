"""Request models. The household holds no names, phone numbers or addresses (SEC-06)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

AgeBand = Literal["infant", "child", "teen", "adult", "elder"]
Condition = Literal["asthma", "copd", "cardiac", "allergy"]
CommuteMode = Literal["none", "walk", "cycle", "bus", "metro", "motorbike", "auto", "petrol_car", "diesel_car", "ev"]
Language = Literal["en", "hi"]


class Member(BaseModel):
    age_band: AgeBand = "adult"
    conditions: list[Condition] = Field(default_factory=list, max_length=4)
    pregnant: bool = False


class Household(BaseModel):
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
    household: Household
    language: Language = "en"


class CombinedRequest(PlanRequest):
    action_ids: list[str] = Field(default_factory=list, max_length=25)


class IndoorRequest(PlanRequest):
    windows_open_minutes: int = Field(default=30, ge=0, le=240)
    sealed: bool = False
    purifier_on: bool = False
    cooking_vented: bool = False


class AlternativesRequest(PlanRequest):
    category: str | None = None


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(PlanRequest):
    message: str = Field(min_length=1, max_length=1000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)
