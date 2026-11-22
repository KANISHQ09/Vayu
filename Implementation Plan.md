# Implementation Plan

**Product:** Vayu | **Document 4 of 4** | **Version:** 1.0

**Goal:** Ship MVP to production in **\~20 weeks** (10 two-week sprints), ahead of the next October smog season, then iterate through the season.

**Team assumed (from PRD):** 1 PM, 1 designer, 2 frontend/mobile, 3 backend, 1 data/ML, 1 AI engineer, 1 DevOps, 1 QA, part-time clinical advisor and content editor.

> **Implementation status (2026-11-22):** This document describes the full target product. The live MVP is narrower and runs on Vercel with Google Gemini. See [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

---

## 1. Phase Overview

```mermaid
gantt
  title Vayu MVP Timeline (20 weeks)
  dateFormat  YYYY-MM-DD
  axisFormat  W%W
  section Foundation
  Phase 0 Discovery & Setup        :p0, 2027-01-04, 14d
  Phase 1 Core Platform            :p1, after p0, 28d
  section Data & Engines
  Phase 2 Air Data & Forecast      :p2, after p1, 28d
  Phase 3 Rules & Impact Engine    :p3, after p1, 28d
  section AI & Product
  Phase 4 Knowledge Base & Assistant :p4, after p2, 28d
  Phase 5 Apps & Notifications     :p5, after p2, 42d
  section Launch
  Phase 6 Hardening & Pilot        :p6, after p4, 28d
  Phase 7 Production Launch        :p7, after p6, 14d
```

## 2. Phases

### Phase 0: Discovery, Design & Setup (Weeks 1–2)

| Item | Detail |
| --- | --- |
| **Tasks** | Stakeholder and user interviews (15 households, 3 schools); finalise personas and MVP scope; data-licence checks (CPCB, OpenAQ, Open-Meteo, FIRMS); clinical advisory board onboarding; UX wireframes (onboarding, plan, impact card, chat); design system tokens (AQI palette, icons); ADRs for stack; repo, environments, CI skeleton; DPIA draft |
| **Deliverables** | Signed-off PRD/SRS, clickable prototype, ADR set, monorepo + CI skeleton, DPIA v0, licence matrix |
| **Dependencies** | Stakeholder availability, legal review |
| **Estimate** | 2 weeks |

### Phase 1: Core Platform (Weeks 3–6)

| Item | Detail |
| --- | --- |
| **Tasks** | Terraform base (VPC, RDS, Redis, S3, ECS, secrets); FastAPI app skeleton and module layout; auth (OTP, JWT, refresh); user/household/member CRUD; consent ledger; i18n framework (en, hi); RLS policies; audit logging; API gateway + WAF; observability baseline (OTel, Grafana, Sentry); mobile and web app shells with login and onboarding |
| **Deliverables** | Working login → onboarding → household profile on staging; OpenAPI spec v1; dashboards; CI/CD to staging |
| **Dependencies** | Phase 0; OTP provider account; AWS accounts |
| **Estimate** | 4 weeks |

### Phase 2: Air Data & Forecast (Weeks 7–10)

| Item | Detail |
| --- | --- |
| **Tasks** | Provider adapters (OpenAQ/CPCB, Open-Meteo, FIRMS); normalisation and QC (range, spike, flatline checks); AQI conversion (CPCB, US EPA); hyperlocal fusion (IDW + CAMS blend) on 1 km grid; Redis grid cache; staleness fallback; LightGBM bias-correction training and weekly retraining job; accuracy dashboards vs reference monitors; Air Data API + client AQI screens |
| **Deliverables** | `/air/now`, `/air/forecast`; 4-city grids; forecast MAE report; data-freshness alerts |
| **Dependencies** | Phase 1 infra; ≥ 6 months historical data for training |
| **Estimate** | 4 weeks (parallel with Phase 3) |

### Phase 3: Rules & Impact Engine (Weeks 7–10)

| Item | Detail |
| --- | --- |
| **Tasks** | Action Catalogue authoring (≈ 60 indoor/behaviour actions) and Alternatives Catalogue (≈ 40) with clinical review; rule DSL + evaluator; indoor mass-balance model; exposure and dose calculators; emission-factor library; Monte Carlo uncertainty; golden-value unit tests against hand-calculated cases; cigarette-equivalent module with caveat strings; Plan Service (rule → impact → JSON) without LLM; templated narrative fallback |
| **Deliverables** | Impact Engine v1 library + API; rules repo; plan generated end-to-end in rules-only mode (also the production fallback) |
| **Dependencies** | Phase 1; clinical advisor time; content editor |
| **Estimate** | 4 weeks |

### Phase 4: Knowledge Base & AI Assistant (Weeks 11–14)

| Item | Detail |
| --- | --- |
| **Tasks** | KB sourcing (WHO, CPCB, ICMR, EPA, peer-reviewed); chunking, translation (Hindi) + native review; clinical approval workflow; embeddings + hybrid retrieval + reranker; LLM adapter; orchestrator with tool-calling (`get_air_quality`, `get_forecast`, `compute_impact`, `search_alternatives`); safety guard (input/output), numeric-grounding checker; prompt registry; plan narrative generation; streaming chat API + UI; Langfuse tracing; golden eval set (500 Q&A) and red-team set (300) in CI |
| **Deliverables** | Assistant v1 (en, hi); eval report meeting gates (groundedness ≥ 95%, unsafe < 1%, numeric-grounding failures = 0 shipped); cost-per-user dashboard |
| **Dependencies** | Phases 2–3; KB approved content; LLM API access |
| **Estimate** | 4 weeks |

### Phase 5: Apps, Notifications & Admin (Weeks 11–16)

| Item | Detail |
| --- | --- |
| **Tasks** | Plan screen (time blocks, Why & Impact panel); Indoor Air Lab screens; Alternatives browser; Impact Journal; settings, privacy (export/delete); push (FCM) and WhatsApp templates; notification rules (change thresholds, quiet hours, caps); offline cache and low-data mode; accessibility pass; admin console (KB editor, prompts, moderation); analytics events (privacy-safe) |
| **Deliverables** | Feature-complete beta on Android + PWA; admin console; WhatsApp bot (daily plan + Q&A) |
| **Dependencies** | Phases 1–3 (APIs), Phase 4 for chat |
| **Estimate** | 6 weeks |

### Phase 6: Hardening, Pilot & Compliance (Weeks 15–18)

| Item | Detail |
| --- | --- |
| **Tasks** | Load test (3× peak), chaos tests (provider and LLM failure drills); third-party pen test and fixes; DPIA finalisation and consent-copy legal review; pilot with 200 households in 2 cities, with 30 given low-cost PM2.5 sensors to validate indoor model; collect feedback; tune prompts, thresholds, copy; DR drill and restore test; runbooks and on-call rotation |
| **Deliverables** | Pilot report (predicted vs measured indoor PM2.5, adoption, NPS); pen-test report closed; load-test report; runbooks |
| **Dependencies** | Beta build; recruited pilot partners (schools/RWAs/NGOs) |
| **Estimate** | 4 weeks |

### Phase 7: Production Launch (Weeks 19–20)

| Item | Detail |
| --- | --- |
| **Tasks** | Go/no-go review; staged rollout (5% → 25% → 100%); city-by-city enable via flags; pre-scale for season; launch comms with partners; hypercare war-room (daily triage) |
| **Deliverables** | Public launch in 4 cities; live dashboards; hypercare log |
| **Dependencies** | Phase 6 exit criteria met |
| **Estimate** | 2 weeks |

## 3. Sprint Planning (2-week sprints)

| Sprint | Weeks | Goal | Key stories |
| --- | --- | --- | --- |
| S0 | 1–2 | Discovery & scaffolding | Interviews, prototype, ADRs, CI, Terraform base |
| S1 | 3–4 | Identity & profile | OTP auth, households/members, consent, onboarding UI |
| S2 | 5–6 | Platform hardening | RLS, audit log, observability, i18n, app shells |
| S3 | 7–8 | Data ingestion + rules/impact core | Adapters, QC, AQI conversion; rule DSL; indoor model |
| S4 | 9–10 | Fusion, forecast, plan (rules-only) | Hyperlocal grid, forecast v1, plan API, AQI UI |
| S5 | 11–12 | KB + retrieval + orchestrator | KB pipeline, hybrid search, LLM adapter, safety guard |
| S6 | 13–14 | Assistant & narrative | Tool-calling, grounding check, chat UI, eval CI gate |
| S7 | 15–16 | Beta features | Plan UI, indoor lab, alternatives, notifications, admin |
| S8 | 17–18 | Pilot & hardening | Load/pen tests, pilot, fixes, DR drill |
| S9 | 19–20 | Launch | Staged rollout, hypercare, retro |

**Ceremonies:** planning (Mon wk1), daily stand-up (15 min), mid-sprint backlog refinement, review/demo (Fri wk2), retro; weekly clinical/content sync; bi-weekly AI quality review.

## 4. Milestones

| ID | Milestone | Target | Exit criteria |
| --- | --- | --- | --- |
| M0 | Scope & design freeze | Week 2 | PRD/SRS/prototype approved |
| M1 | Platform alpha | Week 6 | Login, profile, CI/CD, observability live on staging |
| M2 | Data + engines alpha | Week 10 | Hyperlocal AQI, forecast, rules-only plan, impact engine verified by golden tests |
| M3 | AI alpha | Week 14 | Assistant passes eval and safety gates |
| M4 | Feature-complete beta | Week 16 | All MVP features on Android + PWA + WhatsApp |
| M5 | Pilot complete | Week 18 | Pilot KPIs, pen test closed, DR drill passed |
| M6 | Public launch | Week 20 | 100% rollout in 4 cities, SLOs met |

## 5. Git Branch Strategy

- **Trunk-based with short-lived branches** (recommended: fast CI/CD, fewer merge conflicts). Alternative: GitFlow (heavier; only if formal release trains required).
- Branches: `main` (always deployable), `feat/<ticket>-slug`, `fix/<ticket>-slug`, `hotfix/<ticket>`, `release/<version>` (mobile store builds only).
- Rules: PRs ≤ 400 lines where possible; 1 approval (2 for `impact/`, `safety/`, `auth/`, `services/api/data/rules/` via CODEOWNERS); required checks (lint, tests, security scan, eval suite for prompt/KB changes); squash merge; Conventional Commits; semantic versioning; protected `main`; signed commits for infra.
- Content (KB/rules/catalogues) changes follow the same PR flow plus clinical reviewer approval label.

## 6. Folder Creation Order

1. Repo root: `.github/`, `docs/` (ADRs, runbooks), `infra/`
2. `services/api/app/core` (config, db, security, logging, i18n)
3. `services/api/app/modules/auth`, `profile`
4. `packages/shared-types`, `packages/i18n`, `packages/ui`
5. `apps/mobile`, `apps/web`
6. `modules/airdata`, `services/workers` (ingestion), `ml/`
7. `services/api/data/rules`, `actions`, `alternatives`, `emission-factors`; `modules/rules`, `modules/impact`
8. `modules/plan`, `modules/alternatives`
9. `services/api/data/kb`, `modules/kb`, `services/ai-orchestrator`, `evals/`
10. `modules/notify`, `services/whatsapp-gateway`
11. `modules/community`, `apps/admin`, `modules/admin`

## 7. Database Creation Steps

1. Provision RDS PostgreSQL 16; enable extensions `postgis`, `pgvector`, `timescaledb` (or native partitioning), `pgcrypto`.
2. Set up Alembic; baseline migration; migration CI check (apply + rollback on a clean DB).
3. Create identity tables: `users`, `consents`, `households`, `members`, `appliances`, `vehicles_commutes`; add RLS policies and `app.household_ids` session setting.
4. Create geo/time-series: `stations`, `readings` (hypertable), `grid_estimates`.
5. Create catalogue tables: `actions`, `alternatives`; seed from `data/` YAML via idempotent loader.
6. Create `plans`, `plan_items`, `impact_journal`.
7. Create KB: `kb_documents`, `kb_chunks` with HNSW vector index and GIN full-text index.
8. Create `chat_sessions`, `chat_messages`, `feedback`, `prompts`.
9. Create `notifications`, `groups`, `group_members`, `advisories`, `reports`, `audit_log`.
10. Configure encryption (KMS), PITR, read replica, retention jobs, and DSR deletion procedures; test restore.

## 8. Backend Development Order

1. Core: config, DB session, logging, error envelope, i18n, health checks
2. Auth + profile + consent
3. Airdata adapters → QC → AQI conversion → fusion → cache
4. Rules engine and catalogues
5. Impact Engine (indoor model → exposure → emissions → uncertainty)
6. Plan service (rules-only), then templated narrative
7. Forecast service and model registry
8. KB pipeline and retriever
9. LLM adapter, safety guard, tools, orchestrator, grounding checker
10. Assistant API (SSE) and plan-narrative generation
11. Notifications (rules, templates, channels, throttle)
12. Journal aggregates, community, admin APIs
13. Privacy export/delete jobs

## 9. API Development Order

| Order | Endpoints |
| --- | --- |
| 1 | `/auth/*`, `/households*`, `/members*`, `/privacy/*` |
| 2 | `/air/now`, `/air/forecast` |
| 3 | `/plan/today`, `/plan/{id}/items/{id}/impact` |
| 4 | `/indoor/advice`, `/alternatives` |
| 5 | `/assistant/chat` (SSE), feedback |
| 6 | `/notifications/preferences`, `/webhooks/whatsapp` |
| 7 | `/journal/summary` |
| 8 | `/admin/*`, `/community/*` (phase 2) |

API-first: OpenAPI spec reviewed before implementation; mock server for frontend; contract tests in CI.

## 10. Frontend Development Order

1. Design system (tokens, AQI palette, icon set, components) and i18n wiring
2. Auth + onboarding wizard (household, members, home, budget)
3. Home: current AQI card + 72 h forecast + confidence badge
4. Daily Plan: time-blocks, item card, "Why & Impact" bottom-sheet
5. Indoor Air Lab: ventilation advisor, purifier check, DIY guides
6. Alternatives browser with cost/impact chips
7. Assistant chat (streaming, citations, impact cards, quick-reply chips, feedback)
8. Impact Journal and shareable cards
9. Notifications settings, privacy centre, language switch
10. Offline caching, low-data mode, accessibility audit, performance budget (bundle < 25 MB, TTI < 3 s on 4G)
11. Admin console (KB, prompts, moderation)

## 11. Authentication Implementation

1. Choose provider (Cognito or Keycloak) + custom OTP microflow via WhatsApp/SMS vendor with DLT registration (India).
2. Implement OTP request/verify with hashed codes, TTL 5 min, attempt limits, captcha, device binding.
3. Issue JWT (15 min) + rotating refresh (30 d); store in Keychain/Keystore (mobile) and HttpOnly SameSite cookies (web).
4. RBAC claims and policy module; PostgreSQL RLS.
5. Step-up re-verification for export/delete; session list and revoke.
6. Abuse controls: per-phone and per-IP rate limits; anomaly alerts.
7. Security tests: token replay, OTP brute force, IDOR across households.

## 12. Testing Strategy

| Layer | What | Tooling | Gate |
| --- | --- | --- | --- |
| Unit | Impact, rules, AQI conversion, ranking | pytest, hypothesis | ≥ 80% coverage; golden-value tests must pass |
| Integration | DB, adapters (VCR fixtures), queues | pytest + Testcontainers | Required on PR |
| Contract | Client–API | Schemathesis, OpenAPI diff | Breaking-change block |
| E2E | Onboarding → plan → chat | Playwright, Detox | Nightly + release |
| AI evals | Groundedness, citations, safety, numerics, language parity | Custom harness + LLM-judge + human sample | Block prompt/KB change on regression |
| Performance | 3× peak, 24 h soak, LLM burst | k6 | Release candidate |
| Security | SAST, DAST, deps, secrets, pen test | Semgrep, ZAP, Trivy | No high/critical open |
| Accessibility | axe, TalkBack/VoiceOver | axe-core + manual | WCAG 2.1 AA |
| Field validation | Indoor model vs sensors | Pilot data analysis | Median abs. error ≤ 25% |
| Chaos | Provider/LLM/AZ failure | Fault injection | Degradation modes verified |

## 13. Deployment Checklist

- [ ] All migrations applied on staging, rollback tested
- [ ] Terraform plan reviewed; prod secrets in Secrets Manager
- [ ] WAF rules, rate limits, CORS and CSP configured
- [ ] Data licences/attributions displayed in app
- [ ] Consent copy, privacy policy, grievance officer published
- [ ] Clinical sign-off on KB and safety messages recorded
- [ ] Eval gates green on release prompt/KB versions
- [ ] Load test at 3× peak passed; autoscaling verified
- [ ] Backups + PITR verified; DR drill completed
- [ ] Dashboards and alerts live; on-call rota and runbooks published
- [ ] Feature flags set (LLM features default on; kill-switch tested)
- [ ] WhatsApp templates approved by Meta; DLT templates approved
- [ ] Store listings, screenshots, data-safety forms complete
- [ ] Canary release 10% → observe 24 h → 25% → 100%
- [ ] Rollback plan rehearsed; comms plan ready

## 14. Post-Deployment Tasks

- Daily hypercare triage for the first 2 weeks; review thumbs-down and safety flags every day.
- Weekly: forecast accuracy report, data-provider health, LLM cost and quality review, KB gap analysis from unanswered queries.
- Monthly: model retrain review, red-team refresh, access review, restore drill.
- Quarterly: clinical KB re-review, pen test follow-up, DR game-day, DPIA update.
- Publish an annual transparency report (aggregated impact, accuracy, incidents).

## 15. Future Enhancements

Voice assistant and more Indian languages; commute exposure-aware routing; sensor/purifier integrations and filter-life prediction; Community Mode and civic hotspot reporting; school and employer dashboards; clinician mode; wearable integration; city-government dashboards (aggregated); multi-hazard (heat, wildfire smoke, dust); international data adapters and expansion.

## 16. Team Responsibilities

| Role | Responsibilities |
| --- | --- |
| Product Manager | Roadmap, prioritisation, stakeholder/partner management, success metrics |
| UX Designer | Research, flows, design system, accessibility, copy tone with content editor |
| Mobile/Frontend (2) | RN app, PWA, offline, performance, accessibility |
| Backend (3) | Core services, data adapters, plan/notify services, privacy jobs |
| Data/ML Engineer | Fusion, forecast model, emission factors, Impact Engine validation |
| AI Engineer | Orchestrator, RAG, safety guard, evals, prompt registry, cost control |
| DevOps/SRE | IaC, CI/CD, observability, security hardening, DR, on-call |
| QA Engineer | Test strategy, automation, release gates, field pilot testing |
| Clinical Advisor (part-time) | KB and safety-message approval, red-team review |
| Content Editor (part-time) | Action/alternative catalogues, translation QA, tone |
| Legal/Privacy Counsel (as needed) | DPIA, consent, terms, data licences |

## 17. Risk Mitigation

| Risk | Mitigation in plan | Owner |
| --- | --- | --- |
| LLM unsafe or ungrounded output | Eval and red-team gates in CI, numeric-grounding check, safety guard, kill-switch, rules-only fallback built in Phase 3 | AI Eng |
| Forecast accuracy below target | Multi-source fusion, per-city bias correction, show confidence, never overstate precision | Data/ML |
| Data licence or API changes | Adapter pattern, secondary providers, legal check in Phase 0 | Backend/PM |
| Schedule slip on clinical review | Start content early (Phase 0), reviewer SLA of 5 days, prioritise top 30 actions | PM |
| Low trust or misread of cigarette-equivalent | Always show ranges and caveats; user-test copy; allow hide | PM/UX |
| Privacy incident | Data minimisation, encryption, pen test, incident runbook, DPIA | DevOps/Legal |
| Seasonal traffic spike | Pre-scaling, segment-level plan caching, load test at 3× | DevOps |
| Low adoption in low-income segments | WhatsApp and Hindi voice-ready design, DIY content, NGO partners, free tier | PM/UX |
| LLM cost overrun | Token budgets, caching, small-model routing, cost dashboards and alarms | AI Eng |
| Alert fatigue | Caps, quiet hours, severity tiers, A/B notification tuning | PM/Backend |

## 18. Time & Effort Estimates

| Workstream | Calendar time | Effort (person-weeks, approx.) |
| --- | --- | --- |
| Discovery & design | 2 wks | 10 |
| Core platform + auth | 4 wks | 28 |
| Air data + forecast | 4 wks | 22 |
| Rules + Impact Engine + catalogues | 4 wks | 24 |
| KB + AI assistant | 4 wks | 22 |
| Apps + notifications + admin | 6 wks | 40 |
| Hardening, pilot, compliance | 4 wks | 26 |
| Launch + hypercare | 2 wks | 14 |
| **Total** | **20 wks (parallelised)** | **\~186 person-weeks** |

**Rough budget envelope (MVP):** team cost dominates; cloud + LLM + data at pilot scale ≈ $4–6k/month, rising to $15–25k/month at \~250k WAU with caching and routing controls. Contingency: 15% schedule buffer built into Phase 6.

## 19. Exit Criteria for Production Readiness

1. All PRD acceptance criteria (AC-01 to AC-08) verified.
2. SLOs hit in load test: p95 latency targets and 99.9% availability model.
3. Zero open critical/high security findings.
4. AI gates: groundedness ≥ 95%, unsafe response rate < 1%, numeric-grounding failures = 0 in sample audits.
5. Pilot: indoor-model median error ≤ 25%, ≥ 70% of pilot users rate plan "useful".
6. DR and rollback drills passed; on-call and runbooks in place.
