# Product Requirements Document (PRD)

**Product:** Vayu: a GenAI assistant for families and communities navigating severe winter smog **Document 1 of 4** (PRD → SRS → System Design → Implementation Plan) **Version:** 1.0 | **Status:** Ready for engineering kickoff

> **Implementation status (2026-11-22):** This document describes the full target product. The live MVP is narrower and runs on Vercel with Google Gemini. See [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

---

## 1. Project Title

**Vayu**: Personalised, location-aware smog routines, indoor air quality hacks and sustainable alternatives, with a clear explanation of the direct impact of every choice.

## 2. Executive Summary

Every winter, cities across the Indo-Gangetic Plain (Delhi-NCR, Lucknow, Kanpur, Patna, Bhopal, Lahore) and other basins (Beijing, Kathmandu, Salt Lake City, Santiago) are covered by smog. Temperature inversions trap PM2.5 near the ground, crop and waste burning and heating add emissions, and AQI regularly exceeds 300–500. Families get raw numbers ("AQI 412") but not guidance they can act on, and rarely understand how their own choices (commute mode, cooking, heating, air purifier placement, window opening) change their family's exposure or the city's emissions.

Vayu combines **hyperlocal air quality data, a deterministic exposure and emissions model, and a retrieval-grounded GenAI assistant** to deliver a daily plan per household: when to ventilate, when to go out, which mask, how to run a purifier, how to commute with lower emissions, and what each action is worth in **µg/m³ avoided, estimated cigarette-equivalents, and kg CO₂/PM saved**.

**Core design principle:** *the LLM explains, the engine calculates.* All numbers shown to users come from auditable models, never from free-form LLM generation.

## 3. Vision Statement

Every family in a smog-affected city can make confident, low-cost, low-emission decisions every day, and see proof that those decisions matter, individually and as a community.

## 4. Problem Statement

| # | Problem | Evidence / Insight |
| --- | --- | --- |
| P1 | AQI numbers are not actionable | Users know "it's bad" but not what to change today |
| P2 | Advice is generic and often wrong for the household | Ignores infants, asthma, elders, income, home type, no purifier |
| P3 | Indoor air is neglected | Indoor PM2.5 can reach 50–80% of outdoor levels in leaky homes; cooking and incense add more |
| P4 | Low-income households cannot buy purifiers | Need DIY and low-cost options (e.g., box-fan filters, wet mopping, sealing gaps) |
| P5 | People don't see the impact of their choices | No feedback loop; fatalism ("nothing I do matters") |
| P6 | Misinformation | Dubious remedies (steam, jaggery, unverified masks) spread on social media |
| P7 | Communities lack coordination | Schools, RWAs, and NGOs lack tools for collective action and local alerts |

## 5. Proposed Solution

A multilingual mobile-first app (PWA + React Native) and WhatsApp bot with:

1. **Hyperlocal AQI + forecast** (fused from government monitors, low-cost sensors, satellite and meteorology).
2. **Household profile** (members, vulnerabilities, home type, appliances, commute, budget).
3. **Daily Smog Plan**: personalised, time-blocked routine (commute, school run, exercise, ventilation, purifier schedule, cooking).
4. **Indoor Air Lab**: room-level guidance, DIY solutions, filter-life tracking, optional sensor integration.
5. **Sustainable Alternatives Engine**: lower-emission options for transport, cooking, heating, waste and shopping, ranked by cost and impact.
6. **Impact Explainer**: for every recommendation, "Why this, and what it does" in plain language with numbers, units and uncertainty.
7. **Ask Vayu**: conversational GenAI (voice and text) grounded in a curated, cited knowledge base.
8. **Community Mode**: neighbourhood/school groups, shared alerts, collective impact leaderboards, civic reporting of local burning.

## 6. Target Users

- **Primary:** Urban families (with children, elders, or members with respiratory/cardiac conditions) in smog-prone cities.
- **Secondary:** Schools and teachers, RWAs/housing societies, community health workers, NGOs, local governments.
- **Tertiary:** Employers (for commute/work-from-home advisories), clinics (patient education).

## 7. User Personas

| Persona | Profile | Goals | Pain points |
| --- | --- | --- | --- |
| **Priya, 34**, working mother, Bhopal | 2 kids (4 and 9), husband, in-laws; 2BHK, 1 purifier; drives to work | Keep kids safe, decide school-run and outdoor play | Doesn't know when to open windows; purifier noise; guilt |
| **Ramesh, 58**, retired, Lucknow | Has COPD; lives with son's family; low budget | Safe morning walk time; affordable protection | Can't afford purifier; confused about masks |
| **Ms. Anita, 41**, school principal | 1,200 students | Decide outdoor activities and assembly; communicate to parents | Inconsistent AQI sources; parent pressure |
| **Imran, 29**, gig delivery rider | Outdoors 9 hours; rents a room | Realistic mask use, hydration, breaks | No time, low income, no indoor control |
| **RWA Secretary, Mr. Verma** | 300-flat society | Reduce local emissions (generators, waste burning, idling) | No data, no way to rally residents |

## 8. User Stories

| ID | As a… | I want… | So that… | Priority |
| --- | --- | --- | --- | --- |
| US-01 | Parent | a daily plan telling me when it is safest to walk my child to school | I reduce exposure | Must |
| US-02 | Parent | to know whether to open windows today and at what hour | I ventilate without importing smog | Must |
| US-03 | User with asthma | alerts tuned to my sensitivity threshold | I avoid triggers | Must |
| US-04 | Low-income user | no-cost and under ₹500 options ranked by effect | I protect my family on a budget | Must |
| US-05 | Any user | to see what each action does in numbers | I stay motivated | Must |
| US-06 | Commuter | route and mode options with exposure vs emissions trade-offs | I choose cleaner trips | Should |
| US-07 | Purifier owner | placement, schedule and filter-life guidance | I get the most from it | Should |
| US-08 | User | to ask questions in Hindi by voice | I don't need to type | Must |
| US-09 | Principal | a school-level advisory and parent-ready message | I can act and communicate | Should |
| US-10 | RWA member | to report local burning with a photo and location | Authorities and neighbours see it | Could |
| US-11 | User | to see my household's monthly avoided exposure and emissions | I see progress | Should |
| US-12 | User | to know when the AI is unsure or when to see a doctor | I stay safe | Must |
| US-13 | Privacy-conscious user | to control and delete my data | I trust the product | Must |

## 9. Functional Requirements

| ID | Requirement |
| --- | --- |
| FR-01 | Onboarding captures city/locality (GPS or manual), household members (age bands, conditions), home type, appliances (purifier, AC, chulha/LPG/induction, heater), commute modes, budget band, language. |
| FR-02 | Display current and 72-hour forecast PM2.5, PM10, AQI (CPCB and US EPA scales), temperature, humidity, wind, mixing height, with a data-confidence indicator. |
| FR-03 | Generate a Daily Smog Plan each morning (local time) and update on material AQI change (push, WhatsApp). |
| FR-04 | Personalise advice by vulnerability tier (infant, child, pregnant, elder, respiratory/cardiac). |
| FR-05 | Provide indoor guidance: ventilation windows, purifier mode/placement, DIY filters, cooking and heating practices, humidity, plants myth-busting. |
| FR-06 | Recommend sustainable alternatives with cost, effort, and impact, filtered by availability and budget. |
| FR-07 | Impact Explainer: each recommendation shows (a) exposure change in µg/m³ and %, (b) cigarette-equivalent heuristic with caveat, (c) emissions avoided (PM2.5 g, CO₂e kg) where applicable, (d) uncertainty range and sources. |
| FR-08 | Conversational assistant (text, voice) with RAG over a vetted knowledge base; every health claim carries a citation. |
| FR-09 | Multilingual: English and Hindi at MVP; Marathi, Bengali, Urdu, Punjabi, Tamil next. |
| FR-10 | Habit tracker and "Impact Journal" with weekly and monthly summaries and shareable cards. |
| FR-11 | Community Mode: groups, shared advisory, aggregated anonymous impact, local hotspot reports. |
| FR-12 | Optional integrations with consumer purifier/sensor APIs and manual PM2.5 entry. |
| FR-13 | Safety layer: emergency symptoms detection, medical disclaimer, escalation guidance (e.g., helpline). |
| FR-14 | Admin console: knowledge base curation, prompt/version management, moderation, analytics. |
| FR-15 | Data export and account deletion (self-serve). |
| FR-16 | Offline-tolerant: cached last plan and static guides available without network. |

## 10. Non-Functional Requirements

| Category | Target |
| --- | --- |
| Performance | Home screen p95 < 2 s on 4G; assistant first token p95 < 2.5 s; plan generation p95 < 6 s |
| Availability | 99.9% monthly; degraded mode (cached plan + rules-only advice) if LLM or data provider is down |
| Accessibility | WCAG 2.1 AA; voice-first option; low-literacy icon-led UI |
| Device support | Android 8+ (low-end, 2 GB RAM), iOS 15+, modern browsers; app bundle < 25 MB |
| Privacy | Data minimisation, DPDP Act 2023 and GDPR-aligned consent and deletion |
| Accuracy | AQI nowcast MAE ≤ 15% vs reference monitors; zero numeric hallucination in impact figures (all engine-sourced) |
| Cost | LLM cost per active user per month ≤ ₹6 (≈ $0.07) via caching and model routing |
| Localisation | Locale-aware units, scales, season dates, local brand/product availability |

## 11. Features

### Core (MVP)

- Hyperlocal AQI and 72 h forecast
- Household profile and vulnerability tiers
- Daily Smog Plan with time blocks
- Indoor air hacks library with personalised ranking
- Impact Explainer (deterministic engine)
- Ask Vayu (text, English and Hindi)
- Push and WhatsApp alerts
- Privacy controls

### Advanced

- Voice assistant, additional languages
- Commute planner (exposure-aware routing, metro/bus/walk/cycle/EV)
- Purifier and sensor integrations, filter-life prediction
- Community Mode, school dashboards, civic hotspot reporting
- Personal exposure estimate (time-activity-microenvironment model)
- Family Impact Journal and sharable cards

### Future Scope

- Wearable and health-app integration (opt-in)
- Clinician mode (patient handouts)
- City dashboards for local governments (aggregated, anonymised)
- Carbon/PM credits and local-business partnerships (clean cooking, EV, e-rickshaw)
- Computer-vision burning detection from user photos
- Multi-city, multi-hazard expansion (heat, wildfire smoke, dust)

## 12. Success Metrics

| Metric | Target (12 months post-launch) |
| --- | --- |
| WAU in launch cities | 250k |
| Daily Plan open rate (D7) | ≥ 45% |
| Recommendation adoption (self-reported done) | ≥ 35% |
| Retention D30 | ≥ 30% |
| Median reduction in estimated household exposure vs baseline | ≥ 15% |
| Assistant helpfulness (thumbs-up) | ≥ 85% |
| Harmful/incorrect health response rate (audited sample) | < 0.5% |
| Community groups created | 5,000 |
| NPS | ≥ 50 |

## 13. Competitive Analysis

| Product | Strength | Gap Vayu fills |
| --- | --- | --- |
| IQAir AirVisual | Strong data, global | Generic advice, limited household personalisation, no impact model |
| SAFAR / CPCB (Sameer) apps | Official data, trust | Poor UX, no personalised routine |
| AQI.in, Plume | Clean UX, forecasts | Little guidance on indoor and sustainable actions |
| Purifier brand apps | Device control | Brand-locked, no behavioural guidance |
| Generic chatbots | Flexible Q&A | Ungrounded, no local data, hallucination risk, no impact quantification |

**Differentiators:** personalised plan × deterministic impact numbers × budget-aware DIY options × community mode × vernacular voice.

## 14. Business Value

- **Social impact:** lower exposure for vulnerable groups; normalises low-emission behaviour.
- **Revenue (sustainable, non-intrusive):** B2B2C (schools, employers, insurers, housing societies), city and CSR partnerships, affiliate for vetted clean products (clearly labelled, never affecting ranking), freemium Plus tier (sensor integrations, multi-home, advanced analytics). **No health-data monetisation. No ads.**
- **Strategic:** high-quality local air data layer (aggregated) for research and policy.

## 15. Risks

| Risk | Impact | Likelihood | Mitigation |
| --- | --- | --- | --- |
| LLM hallucination or unsafe medical advice | High | Medium | RAG with citations, rule-based guardrails, red-team set, human-reviewed KB, refusal and escalation patterns |
| Inaccurate hyperlocal AQI | High | Medium | Multi-source fusion, calibration, confidence indicators, fall back to nearest reference monitor |
| Data provider outage or licence change | Med | Medium | Multiple providers (CPCB, OpenAQ, Open-Meteo/CAMS), caching |
| Cigarette-equivalent misinterpreted | Med | Medium | Label as heuristic, show ranges, avoid alarmist framing |
| Privacy breach (location, health) | High | Low | Encryption, minimisation, coarse location, DPIA, pen-testing |
| Alert fatigue | Med | High | Smart thresholds, quiet hours, tiered alerts |
| Commercial bias in recommendations | Med | Low | Transparent ranking logic, affiliate firewall |
| Low adoption among low-income users | High | Medium | WhatsApp, voice, lightweight PWA, DIY content, NGO partnerships |
| LLM cost overruns | Med | Medium | Caching, templates, small-model routing, budgets and rate limits |

## 16. Assumptions

1. Launch region: North and Central India (Delhi-NCR, Lucknow, Bhopal, Patna) with architecture ready for global expansion.
2. Smog season is approx. October to February; the product is useful year-round for air quality but marketed seasonally.
3. Data sources are available under permissible terms: CPCB/state PCB feeds, OpenAQ, Open-Meteo Air Quality (CAMS), NASA FIRMS fire data, and optionally IQAir/PurpleAir commercial licences.
4. Primary channels are Android app/PWA and WhatsApp Business API.
5. LLM provider: Google Gemini (Gemini API) via a provider-agnostic abstraction.
6. Medical content is educational, not diagnostic; clinical review board of 2–3 pulmonologists/paediatricians is available.
7. Team: 1 PM, 1 designer, 2 mobile/frontend, 3 backend, 1 data/ML, 1 AI engineer, 1 DevOps, 1 QA, part-time clinical advisor.
8. MVP budget supports \~50k MAU of cloud and LLM cost.
9. Cigarette-equivalent uses the commonly cited Berkeley Earth heuristic (≈ 22 µg/m³ PM2.5 24 h average ≈ 1 cigarette/day), shown with caveats.

## 17. Constraints

- Must function on low-end phones and unreliable networks.
- Must not provide diagnosis or prescribe medication.
- Regulatory: DPDP Act 2023 (India), consent for health-related data, children's data protections.
- Government data licences and attribution requirements.
- Launch before the next smog season (target: September).

## 18. Acceptance Criteria (Product-Level)

| ID | Criterion |
| --- | --- |
| AC-01 | A new user completes onboarding in ≤ 3 minutes and receives a personalised plan immediately. |
| AC-02 | 100% of numeric impact values in UI/LLM responses trace to engine outputs (verified by automated test comparing response numbers to engine payload). |
| AC-03 | For a defined red-team set of ≥ 300 prompts, unsafe-response rate < 1% and all medical-emergency prompts trigger the escalation message. |
| AC-04 | Each plan item displays "Why" and "Impact" with source links. |
| AC-05 | Hindi and English parity for all MVP screens and assistant flows. |
| AC-06 | Account deletion removes personal data within 30 days and revokes tokens immediately. |
| AC-07 | With LLM disabled, the app still shows AQI, a rule-based plan and cached guides. |
| AC-08 | AQI shown is within configured tolerance of the nearest reference monitor on QA fixtures. |

## 19. MVP Scope

**In:** one launch region (4 cities), PWA + Android, English and Hindi, AQI + forecast, household profile, Daily Plan, Indoor hacks (≈ 60 vetted items), Sustainable Alternatives (≈ 40 items), Impact Explainer, text assistant with RAG, push + WhatsApp alerts, consent and deletion, admin KB console.

**Out (post-MVP):** voice, commute routing, sensor integrations, community mode, civic reporting, iOS native, extra languages.

## 20. Future Roadmap

| Horizon | Theme | Key deliverables |
| --- | --- | --- |
| MVP (0–4 months) | Prove value | Personalised plan, impact engine, assistant |
| Q+1 | Reach | Voice, 4 more languages, iOS, school dashboards |
| Q+2 | Depth | Commute planner, sensor integrations, personal exposure model |
| Q+3 | Community | Community mode, hotspot reporting, RWA toolkits |
| Q+4 | Scale | Multi-city and international data adapters, clinician mode, B2B analytics |
| Beyond | Resilience | Wildfire smoke, heat, dust and multi-hazard guidance |
