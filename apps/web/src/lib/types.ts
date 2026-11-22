export type Language = "en" | "hi";
export type Scale = "cpcb" | "us";
export type ThemeChoice = "system" | "light" | "dark";
export type AgeBand = "infant" | "child" | "teen" | "adult" | "elder";
export type Condition = "asthma" | "copd" | "cardiac" | "allergy";
export type CommuteMode =
  | "none"
  | "walk"
  | "cycle"
  | "bus"
  | "metro"
  | "motorbike"
  | "auto"
  | "petrol_car"
  | "diesel_car"
  | "ev";
export type Budget = "free" | "under500" | "under5000" | "flexible";
export interface City {
  id: string;
  name: Record<Language, string>;
  lat: number;
  lon: number;
}

export interface Member {
  age_band: AgeBand;
  conditions: Condition[];
  pregnant: boolean;
}

export interface Household {
  city: string;
  members: Member[];
  home_type: "apartment" | "independent" | "informal";
  room_m2: number;
  has_purifier: boolean;
  purifier_cadr: number;
  filter_age_months: number;
  cooking_fuel: "lpg" | "png" | "induction" | "biomass";
  heating: "none" | "electric" | "gas" | "coal_wood";
  uses_incense: boolean;
  uses_coil: boolean;
  commute_mode: CommuteMode;
  commute_km: number;
  outdoor_routine: boolean;
  budget: Budget;
}

export interface Range {
  low: number;
  central: number;
  high: number;
  unit?: string;
}
export interface AqiValue {
  aqi: number;
  category: string;
}
export interface AqiPair {
  cpcb: AqiValue;
  us: AqiValue;
}
export interface AirHour {
  time: string;
  pm25: number;
  pm10: number | null;
  temperature: number | null;
  humidity: number | null;
  wind: number | null;
  mixing_height: number | null;
  aqi?: AqiPair;
}
export interface AirMeta {
  city: { id: string; name: Record<Language, string> };
  source: "open-meteo-cams" | "demo";
  confidence: number;
  fetched_at: string;
  stale: boolean;
}
export interface AirNow extends AirMeta {
  current: AirHour;
  aqi: AqiPair;
}
export interface AirForecast extends AirMeta {
  hours: (AirHour & { aqi: AqiPair })[];
}

export interface Impact {
  delta_exposure: Range;
  delta_24h_pm25: Range;
  percent: Range;
  dose_avoided_ug: Range;
  cig_equiv_saved: Range;
  cig_caveat: string;
  emissions: { pm25_g: number; co2e_kg: number; per: string } | null;
  assumptions: string[];
}
export interface Source {
  id: string;
  title: string;
  publisher: string;
  url: string;
}
export interface PlanItem {
  id: string;
  action_id: string;
  category: string;
  time_window: string;
  sort_hour: number;
  title: string;
  how: string;
  why: string;
  impact: Impact | null;
  info_only: boolean;
  cost_band: Budget;
  effort: number;
  confidence: number | null;
  rule_ids: string[];
  sources: Source[];
}
export interface Summary {
  before_24h: Range;
  after_24h: Range;
  cig_before: number;
  cig_after: number;
  impact: Impact;
  hourly_before: number[];
  hourly_after: number[];
  hourly_outdoor: number[];
}
export interface Plan {
  date: string;
  mode: string;
  tier: number;
  focus_age_band: AgeBand;
  narrative: string;
  items: PlanItem[];
  summary: Summary;
  clean_hour: number;
  best_swap?: Alternative | null;
  air: { source: string; confidence: number; stale: boolean; fetched_at: string };
  disclaimer: string;
}
export interface IndoorResult {
  hourly_indoor: number[];
  hourly_baseline: number[];
  hourly_outdoor: number[];
  indoor_24h: Range;
  baseline_24h: Range;
  outdoor_24h: number;
  indoor_share_percent: number;
  assumptions: string[];
  purifier: {
    room_volume_m3: number;
    target_cadr_m3h: number;
    effective_cadr_m3h: number;
    adequate: boolean;
    clean_air_changes: number;
    filter_health_percent: number | null;
  };
  air_source: string;
}
export interface Alternative {
  id: string;
  category: string;
  title: string;
  detail: string;
  upfront_inr: number;
  effort: number;
  monthly: { pm25_g: number; co2e_kg: number; inr: number };
  payback_months: number | null;
  within_budget: boolean;
  score: number;
  score_parts: { impact: number; cost_fit: number; effort: number };
}
export type GroupType = "school" | "rwa" | "workplace";
export type PledgeId = "ALT_NO_BURN_LEAVES" | "ALT_COMPOST" | "ALT_NO_IDLE" | "ALT_LOCAL_BUY";
export interface CommunityAdvisory {
  air_available: boolean;
  aqi: number | null;
  category: string | null;
  level: "low" | "caution" | "high";
  title: string;
  headline: string;
  steps: string[];
  share_text: string;
  impact: { adopting_households: number; pm25_kg_month: number; co2e_kg_month: number; assumptions: string[] };
}
export interface JournalDay {
  date: string;
  actions: number;
  percent: number;
  avoided_24h: number;
  co2e_kg: number;
  pm25_g: number;
}
