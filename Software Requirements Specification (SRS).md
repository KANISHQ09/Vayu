# Software Requirements Specification (SRS)

**Product:** Vayu | **Document 2 of 4** | **Version:** 1.0 | **Format:** IEEE 830 / 29148-style

> **Implementation status (2026-11-22):** This document describes the full target product. The live MVP is narrower and runs on Vercel with Google Gemini. See [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

---

## 1. Introduction

### 1.1 Purpose

This SRS defines the functional, non-functional, security, data and interface requirements of Vayu so that engineering, QA and operations teams can design, build, verify and run the system. It derives from the PRD (Document 1).

### 1.2 Scope

Vayu is a multi-channel (PWA, Android, WhatsApp) system that ingests air quality and weather data, maintains household profiles, runs a deterministic exposure/impact engine, and uses a retrieval-grounded LLM to generate personalised plans and conversational answers. It excludes medical diagnosis, device firmware and hardware sales.

### 1.3 Definitions

| Term | Meaning |
| --- | --- |
| AQI | Air Quality Index (CPCB-India and US EPA scales supported) |
| PM2.5 / PM10 | Particulate matter ≤ 2.5 / 10 µm |
| Impact Engine | Deterministic service computing exposure and emissions deltas |
| RAG | Retrieval-Augmented Generation |
| KB | Curated knowledge base of vetted guidance with citations |
| Vulnerability tier | T0 general, T1 elderly/pregnant, T2 child < 12, T3 infant < 2 or chronic respiratory/cardiac |
| ACH | Air changes per hour |
| CADR | Clean Air Delivery Rate of a purifier |
| DPDP | Digital Personal Data Protection Act, 2023 (India) |
| PII | Personally identifiable information |

### 1.4 References

PRD v1.0; CPCB AQI technical note; WHO Air Quality Guidelines 2021; US EPA AirNow guidance; Berkeley Earth cigarette-equivalence note; OpenAPI 3.1; OWASP ASVS 4.0; WCAG 2.1.

## 2. System Overview

```mermaid
flowchart LR
  U[Users: PWA / Android / WhatsApp] --> GW[API Gateway]
  GW --> CORE[Core Services]
  CORE --> IE[Impact Engine]
  CORE --> AI[AI Orchestrator + RAG]
  CORE --> DB[(PostgreSQL + PostGIS)]
  ING[Data Ingestion] --> DB
  EXT[CPCB / OpenAQ / Open-Meteo / FIRMS] --> ING
  AI --> LLM[LLM Provider]
```

**Operating environment:** Cloud-hosted (AWS ap-south-1), containerised services; clients on Android 8+, iOS 15+, evergreen browsers; WhatsApp Business Cloud API.

**Design constraints:** numeric outputs only from Impact Engine; LLM never supplies medical dosing or diagnosis; all external calls are cached and rate-limited.

## 3. User Roles

| Role | Description | Key permissions |
| --- | --- | --- |
| Guest | Unauthenticated visitor | View public AQI, limited Q&A (rate-limited) |
| Member | Registered individual | Own profile, plans, assistant, journal |
| Household Owner | Creates household | Manage members, consents, devices |
| Community Admin | RWA/school admin | Manage group, send advisories, view aggregates |
| Clinical Reviewer | Medical advisor | Review and approve KB items |
| Content Editor | Editorial staff | Draft KB and alternatives |
| Platform Admin | Operations | Config, moderation, analytics, user support (audit-logged) |
| Service Account | Machine identity | Scoped inter-service access |

## 4. Functional Requirements

### 4.1 Account & Profile

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-001 | Register/login via phone OTP (primary), email magic link, Google sign-in. | Must |
| SRS-F-002 | Create a household with 1–12 members; each member has age band, conditions (checklist), pregnancy flag, sensitivity override. | Must |
| SRS-F-003 | Capture home profile: city, locality (lat/lon rounded to \~500 m), dwelling type, floor, windows orientation (optional), appliances, cooking fuel, purifier model/CADR, heating, vehicle(s), commute pattern, budget band. | Must |
| SRS-F-004 | Capture consent records per purpose (location, health, notifications, community sharing) with timestamp and policy version. | Must |
| SRS-F-005 | Allow export (JSON/PDF) and deletion of all personal data. | Must |

### 4.2 Air Data

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-010 | Ingest PM2.5, PM10, NO₂, O₃, CO, SO₂ from government monitors every 15 min and satellite/model products hourly. | Must |
| SRS-F-011 | Produce a hyperlocal estimate for any coordinate via inverse-distance/kriging blending of monitors, calibrated low-cost sensors and CAMS model output, with a confidence score. | Must |
| SRS-F-012 | Produce 72 h hourly forecast (PM2.5, wind, boundary-layer height, humidity) using model data plus a gradient-boosting bias-correction model per city. | Must |
| SRS-F-013 | Convert concentrations to CPCB and US AQI; display category and health message key. | Must |
| SRS-F-014 | Flag stale or missing data (> 3 h) and fall back to nearest valid monitor with disclosure. | Must |
| SRS-F-015 | Ingest NASA FIRMS fire detections to show upwind biomass-burning indicator. | Should |

### 4.3 Daily Smog Plan

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-020 | Generate plan at user-configured morning time containing time-blocked items: ventilation window, purifier schedule, commute advice, outdoor activity window, school guidance, cooking guidance, mask guidance, hydration and rest. | Must |
| SRS-F-021 | Rule engine selects candidate actions from the Action Catalogue based on AQI band, forecast, vulnerability tier, home profile and budget. | Must |
| SRS-F-022 | AI Orchestrator composes the plan narrative from rule-engine output; the plan JSON schema validates before display. | Must |
| SRS-F-023 | Re-plan and notify when forecast PM2.5 changes by ≥ 25% or crosses a category boundary. | Must |
| SRS-F-024 | Every plan item stores `why`, `impact`, `sources[]`, `confidence`. | Must |

### 4.4 Indoor Air Lab

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-030 | Recommend ventilation timing by comparing predicted outdoor PM2.5 with estimated indoor concentration (single-zone mass-balance model). | Must |
| SRS-F-031 | Provide purifier guidance: room-size-to-CADR check, placement, speed mode, filter-life tracker with reminders. | Should |
| SRS-F-032 | Provide DIY options (e.g., box-fan + MERV/HEPA filter, door-gap sealing, wet mopping, cooking-with-hood) with cost and safety notes. | Must |
| SRS-F-033 | Flag indoor-source hazards (incense, mosquito coils, unvented coal/wood heating, CO risk) with safe alternatives. | Must |
| SRS-F-034 | Accept optional manual or device PM2.5 readings and refine the indoor estimate. | Could |

### 4.5 Sustainable Alternatives

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-040 | Maintain an Alternatives Catalogue (transport, cooking, heating, waste, shopping, community actions) with cost, effort, availability by city and emission factors. | Must |
| SRS-F-041 | Rank alternatives by weighted score of impact, cost-fit, effort and household context; ranking logic is transparent and affiliate-neutral. | Must |
| SRS-F-042 | Show "switch cost vs payback" where applicable. | Should |

### 4.6 Impact Explainer

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-050 | Compute for every recommended action: Δ exposure (µg/m³·h and %), Δ 24 h-average PM2.5 for the member, cigarette-equivalent range, avoided emissions (g PM2.5, kg CO₂e) when the action reduces emissions. | Must |
| SRS-F-051 | Return a range (low/central/high) and list of assumptions for each value. | Must |
| SRS-F-052 | Generate a plain-language explanation (reading level ≤ grade 8) using only engine values passed in the prompt context. | Must |
| SRS-F-053 | Aggregate weekly and monthly household impact in the Impact Journal. | Should |

### 4.7 Assistant

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-060 | Chat (text) with streaming responses; voice input/output (post-MVP). | Must |
| SRS-F-061 | Retrieve top-k KB passages, filtered by language, region and clinical-approved flag; cite each claim. | Must |
| SRS-F-062 | Safety classifier runs on input and output; emergency symptoms trigger a fixed escalation message (seek medical care/call local emergency number). | Must |
| SRS-F-063 | Tool-calling: assistant may call `get_air_quality`, `get_forecast`, `get_plan`, `compute_impact`, `search_alternatives` only; no free-form numerics. | Must |
| SRS-F-064 | Responds in user's language; code-mixed Hinglish supported. | Must |
| SRS-F-065 | Feedback (thumbs, reason codes) stored with trace ID for evaluation. | Must |

### 4.8 Notifications

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-070 | Channels: push, WhatsApp template messages, SMS fallback (opt-in). | Must |
| SRS-F-071 | Quiet hours, daily cap (default 3), severity tiers, per-member sensitivity thresholds. | Must |

### 4.9 Community (Phase 2)

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-080 | Create/join groups by invite; admins publish advisories. | Should |
| SRS-F-081 | Aggregated, anonymised impact (k-anonymity ≥ 10) for group dashboards. | Should |
| SRS-F-082 | Hotspot report (photo, coarse location, category); moderation workflow. | Could |

### 4.10 Administration

| ID | Requirement | Priority |
| --- | --- | --- |
| SRS-F-090 | KB editor with versioning, clinical approval workflow and citation validation. | Must |
| SRS-F-091 | Prompt registry with versions, A/B flags and rollback. | Must |
| SRS-F-092 | Moderation queue, abuse reports, audit trail. | Must |

## 5. Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-01 | Usability: onboarding ≤ 3 min; core flows achievable in ≤ 3 taps from home. |
| NFR-02 | Accessibility: WCAG 2.1 AA, scalable fonts, colour-blind-safe AQI palette, icon-plus-text. |
| NFR-03 | Localisation: i18n via ICU message format; RTL support (Urdu). |
| NFR-04 | Explainability: every recommendation exposes rule IDs and sources. |
| NFR-05 | Cost governance: per-user token budget, prompt caching, model routing. |

## 6. Security Requirements

| ID | Requirement |
| --- | --- |
| SEC-01 | TLS 1.2+ everywhere (HSTS), mTLS between internal services (service mesh or private networking). |
| SEC-02 | Encryption at rest (AES-256, KMS-managed keys); field-level encryption for health attributes and precise location. |
| SEC-03 | Secrets in a managed vault; no secrets in code or images. |
| SEC-04 | OWASP ASVS L2 compliance; dependency, container and IaC scanning in CI. |
| SEC-05 | Prompt-injection defences: strict system/user separation, content sanitisation for retrieved text, tool allow-lists, output schema validation, no secret in prompts. |
| SEC-06 | PII minimisation: send LLM only age band, condition flags and coarse location (never name, phone, exact address). |
| SEC-07 | Rate limiting and bot protection on OTP, chat and public endpoints. |
| SEC-08 | Annual third-party penetration test; vulnerability disclosure policy. |
| SEC-09 | Audit logs for admin and data-access events, immutable for 1 year. |

## 7. Authentication

- Phone OTP (SMS/WhatsApp) with 6-digit code, 5-minute expiry, 5 attempts, device binding.
- OAuth 2.0 / OIDC for Google sign-in.
- Short-lived JWT access tokens (15 min) and rotating refresh tokens (30 days) stored in secure storage / HttpOnly cookies.
- Step-up verification for data export and deletion.
- WhatsApp users linked via verified phone; limited session scope.

## 8. Authorization

- RBAC with resource-level checks (household membership, group admin).
- Policy evaluated in the API layer (e.g., OPA or Casbin) using claims: `sub`, `roles[]`, `household_ids[]`.
- Row-level security in PostgreSQL for tenant-style isolation by `household_id`.
- Service-to-service scopes (`impact:compute`, `kb:read`, `notify:send`).

## 9. Performance Requirements

| Metric | Requirement |
| --- | --- |
| API p95 latency (read) | < 300 ms |
| Plan fetch (cached) | < 500 ms; generation < 6 s |
| Assistant TTFT | < 2.5 s p95 |
| AQI point query | < 200 ms p95 (from cache) |
| Throughput | 1,500 RPS sustained, 5,000 RPS burst (smog-spike days) |
| Ingestion lag | < 10 min from source publish |

## 10. Reliability, Availability, Scalability

- **Reliability:** idempotent jobs, retries with exponential backoff and jitter, circuit breakers on external APIs, dead-letter queues. Error budget 0.1%.
- **Availability:** 99.9% monthly; multi-AZ; graceful degradation tiers (LLM off → templated plan; data provider off → cached/nearest monitor).
- **Scalability:** stateless services behind autoscaling; horizontal read replicas; queue-based fan-out for notifications; designed for 2 M MAU with 10× seasonal spikes.

## 11. Maintainability & Portability

- Modular monorepo, typed APIs (OpenAPI, Pydantic/Zod), ≥ 80% unit-test coverage on engines.
- 12-factor config; infrastructure as code (Terraform); container-based, cloud-agnostic where practical (S3-compatible storage, Postgres, Redis, OpenTelemetry).
- LLM and data provider access via adapter interfaces for swap-ability.

## 12. Database Requirements

| ID | Requirement |
| --- | --- |
| DB-01 | PostgreSQL 16 with PostGIS and pgvector; TimescaleDB extension (or partitioning) for time-series readings. |
| DB-02 | Schema migrations versioned (Alembic), zero-downtime strategy (expand/contract). |
| DB-03 | Retention: raw readings 2 years; hourly aggregates 7 years; chat logs 12 months (redacted); audit logs 1 year+. |
| DB-04 | Row-level security on household-scoped tables; encrypted columns for sensitive attributes. |
| DB-05 | Point-in-time recovery (PITR) with 5-minute RPO. |

## 13. API Requirements

- REST (JSON) over HTTPS with OpenAPI 3.1; SSE for streaming chat; WebSocket optional for live AQI.
- Versioned (`/v1`), cursor-based pagination, idempotency keys on POSTs.
- Standard error envelope: `{ "error": { "code", "message", "details", "trace_id" } }`.
- Rate limits: 60 req/min/user general, 20 chat msgs/min, per-IP limits for guests.
- Webhooks: WhatsApp inbound/status, provider callbacks.

## 14. Third-Party Integrations

| Integration | Purpose | Fallback |
| --- | --- | --- |
| CPCB / state PCB feeds (via OpenAQ and official endpoints) | Reference monitors | OpenAQ |
| Open-Meteo (CAMS) Air Quality + Weather | Forecast, meteorology | NOAA GFS / ECMWF open data |
| NASA FIRMS | Fire detections | None (feature hidden) |
| IQAir / PurpleAir (licensed, optional) | Low-cost sensor density | Monitors only |
| LLM API (Google Gemini) | Plan narrative, chat | Alternate provider; templated text |
| Embedding model | RAG vectors | Alternate embedding model |
| WhatsApp Business Cloud API | Messaging | SMS/Push |
| FCM / APNs | Push | WhatsApp |
| Google Maps / OSM (Nominatim, OSRM) | Geocoding, routing | OSM stack |
| Sentry, Grafana Cloud/Prometheus | Observability | Self-hosted |

## 15. External Interfaces

- **User interface:** mobile-first responsive UI; AQI colour scale per CPCB; icon-led cards; dark mode; low-data mode.
- **Hardware:** optional BLE/Wi-Fi air sensors via vendor cloud APIs only.
- **Software:** REST/Webhooks as above.
- **Communications:** HTTPS, WebSocket/SSE, SMTP for email.

## 16. Error Handling

| Scenario | Behaviour |
| --- | --- |
| Data provider timeout | Serve cached value with "updated X min ago" badge; log + alert on repeated failure |
| LLM failure/timeout (> 8 s) | Retry once on fallback model; else templated plan from rule engine |
| LLM output fails schema | Repair attempt once; else template |
| Safety classifier trigger | Return fixed safe response; log with category |
| Invalid input | 4xx with field-level messages |
| Partial failure in plan generation | Return plan with degraded sections flagged |

## 17. Logging

- Structured JSON logs with `trace_id`, `user_hash`, `service`, `latency_ms`.
- No raw PII or chat content in application logs; chat traces stored separately with redaction and TTL.
- LLM traces (prompt version, tokens, retrieved doc IDs, tool calls, safety flags) captured for evaluation.

## 18. Monitoring

- **SLIs/SLOs:** availability, latency, data freshness, plan-generation success, LLM error rate, notification delivery rate.
- **AI quality monitors:** citation coverage, numeric-grounding failures (target 0), refusal rate, thumbs-down rate, drift on eval set weekly.
- **Alerting:** on-call via PagerDuty/Opsgenie; severity matrix (P1 < 15 min response).

## 19. Backup Strategy

- PostgreSQL: continuous WAL archiving + daily snapshots, cross-region copy, PITR 14 days; monthly restore drill.
- Object storage: versioning + cross-region replication.
- Config/IaC in Git; KB exported nightly to versioned storage.
- RPO ≤ 5 min (DB), RTO ≤ 60 min.

## 20. Compliance

| Area | Requirement |
| --- | --- |
| DPDP Act 2023 | Notice and consent, purpose limitation, grievance officer, data-principal rights, children's data (< 18) verifiable parental consent, no tracking/behavioural ads for children |
| GDPR (for expansion) | Lawful basis, DPIA, DSR within 30 days |
| Health content | Educational disclaimer; clinical review sign-off; no diagnosis |
| Data licences | Attribution for CPCB, OpenAQ (CC BY), Open-Meteo, NASA |
| Accessibility | WCAG 2.1 AA |
| AI governance | Model cards, evaluation records, incident response for harmful outputs |

## 21. Testing Requirements

| Level | Requirement |
| --- | --- |
| Unit | Impact Engine, rule engine, unit conversions (golden-value tests against published formulas); ≥ 80% coverage |
| Integration | Provider adapters (recorded fixtures), DB migrations, queue flows |
| Contract | OpenAPI contract tests between clients and API |
| E2E | Onboarding → plan → chat → notification (Playwright/Detox) |
| AI evaluation | Golden set of ≥ 500 Q&A across languages; groundedness, citation accuracy, safety (red-team ≥ 300 prompts), numeric-grounding assertion |
| Performance | k6 load tests at 3× expected peak; soak test 24 h |
| Security | SAST, DAST, dependency scan, annual pen test |
| Accessibility | axe-core automation + manual screen-reader review |
| Field | Pilot with 200 households; compare predicted vs sensor-measured indoor PM2.5 |

## 22. Deployment Requirements

- Containers (OCI) on Kubernetes (EKS) or ECS Fargate; blue/green or canary releases.
- Environments: dev, staging (prod-like), prod; ephemeral preview environments per PR.
- IaC via Terraform; GitOps (Argo CD) optional.
- Feature flags (Unleash/LaunchDarkly) for AI features and regional rollout.
- Database migrations executed as a gated pipeline step with automatic rollback plan.
- Mobile: Play Store staged rollout (5% → 25% → 100%); PWA via CDN with versioned service worker.

## 23. Traceability Matrix (Summary)

| PRD Requirement | SRS Requirements |
| --- | --- |
| FR-02 Air data | SRS-F-010 to 015 |
| FR-03/04 Daily plan & personalisation | SRS-F-020 to 024 |
| FR-05 Indoor | SRS-F-030 to 034 |
| FR-06 Alternatives | SRS-F-040 to 042 |
| FR-07 Impact Explainer | SRS-F-050 to 053 |
| FR-08/09/13 Assistant, languages, safety | SRS-F-060 to 065, SEC-05/06 |
| FR-11 Community | SRS-F-080 to 082 |
| FR-14 Admin | SRS-F-090 to 092 |
| FR-15 Privacy | SRS-F-004/005, Compliance |
