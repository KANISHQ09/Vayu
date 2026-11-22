# System Design Document

**Product:** Vayu | **Document 3 of 4** | **Version:** 1.0

> **Implementation status (2026-11-22):** This document describes the full target product. The live MVP is narrower and runs on Vercel with Google Gemini. See [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

---

## 1. Technology Stack & Rationale

| Layer | Choice | Why | Alternatives (trade-off) |
| --- | --- | --- | --- |
| Mobile | React Native (Expo) + TypeScript | One codebase for Android/iOS, OTA updates, large talent pool | Flutter (great perf, smaller JS ecosystem); native (cost) |
| Web | Next.js 14 PWA, Tailwind | SSR for fast first paint on 4G, installable, shared TS types | SvelteKit (lighter, smaller ecosystem) |
| Backend (core) | Python 3.12 + FastAPI | Same language as data/ML, async, auto OpenAPI, Pydantic validation | NestJS (TS unity, weaker ML tooling) |
| Workers | Celery + Redis (or Arq) / AWS SQS | Mature scheduling for ingestion and notifications | Temporal (heavier, better workflows later) |
| Database | PostgreSQL 16 + PostGIS + pgvector + TimescaleDB | One engine for relational, geo, vectors, time-series; fewer moving parts at MVP | Dedicated vector DB (Qdrant) if scale > 10M chunks |
| Cache | Redis 7 | Low-latency AQI tiles, sessions, rate limits | Memcached (no data structures) |
| Object storage | S3 | Photos, exports, KB source docs, model artefacts | GCS/MinIO |
| LLM | Google Gemini via the Gemini API (`gemini-3.5-flash-lite` for plan/chat, configurable) behind an adapter | Fast, low-cost, multilingual, function calling | Other hosted or self-hosted models (for fallback and cost) |
| Embeddings | Multilingual embedding model (e.g., multilingual-e5-large or API equivalent) | Hindi/English retrieval quality | English-only models (poor Hindi) |
| ML | scikit-learn / LightGBM, PyTorch only if needed | Bias-correction forecast is tabular | Deep time-series (overkill at MVP) |
| Orchestration | Custom thin orchestrator (Python) + LangGraph optional | Explicit control, testability, avoids framework lock-in | LangChain (more abstraction) |
| Cloud | AWS ap-south-1 (Mumbai) primary, ap-south-2 (Hyderabad) DR | Data residency, latency, managed services | GCP/Azure (equivalent) |
| Compute | EKS (Kubernetes) or ECS Fargate (start with Fargate) | Simpler ops at MVP; migrate to EKS when service count grows | Lambda (cold starts for streaming chat) |
| IaC / CI-CD | Terraform, GitHub Actions, Argo CD (later) | Standard, auditable | CircleCI, GitLab CI |
| Observability | OpenTelemetry, Prometheus/Grafana, Loki, Sentry, Langfuse (LLM traces) | Open standards, LLM-specific tracing | Datadog (cost) |
| Auth | Keycloak or AWS Cognito + custom OTP service | OTP-first India flow, OIDC | Auth0 (cost at scale) |
| Messaging | WhatsApp Cloud API, FCM, APNs, SNS | Reach and reliability | Twilio (higher cost) |
| Feature flags | Unleash | Self-hostable | LaunchDarkly |

## 2. High-Level Architecture

```mermaid
flowchart TB
  subgraph Clients
    PWA[Next.js PWA]
    APP[React Native App]
    WA[WhatsApp Bot]
  end
  CDN[CloudFront CDN + WAF] --> GW[API Gateway / Ingress]
  PWA --> CDN
  APP --> CDN
  WA --> WH[Webhook Service]
  WH --> GW
  GW --> AUTH[Auth Service]
  GW --> PROF[Profile & Household Service]
  GW --> AIRS[Air Data Service]
  GW --> PLAN[Plan Service]
  GW --> CHAT[Assistant Service]
  GW --> COMM[Community Service]
  GW --> NOTI[Notification Service]
  PLAN --> RULE[Rule Engine]
  PLAN --> IMP[Impact Engine]
  PLAN --> ORCH[AI Orchestrator]
  CHAT --> ORCH
  ORCH --> RAG[Retriever]
  ORCH --> SAFE[Safety Guard]
  ORCH --> LLM[LLM Adapter]
  ORCH --> TOOLS[Tool Layer]
  TOOLS --> AIRS
  TOOLS --> IMP
  TOOLS --> RULE
  ING[Ingestion Workers] --> AIRS
  FCST[Forecast ML Service] --> AIRS
  PG[(PostgreSQL / PostGIS / pgvector)]
  RD[(Redis)]
  S3[(S3)]
  PROF --> PG
  AIRS --> PG
  AIRS --> RD
  RAG --> PG
  PLAN --> PG
  NOTI --> Q[[Queue]]
  ING --> EXT[External Data APIs]
```

**Architecture style:** modular monolith for MVP (single deployable with strict module boundaries) with three separately deployed services where scaling and failure isolation matter: **Ingestion/Forecast workers**, **AI Orchestrator**, and **Notification workers**. Extract further services only when metrics justify it (see Section 17).

## 3. Low-Level Architecture: Key Engines

### 3.1 Impact Engine (deterministic, the source of truth for numbers)

**Inputs:** member profile, hourly outdoor PM2.5 (observed/forecast), home profile, action definition, time-activity pattern.

**Indoor model (single-zone mass balance, hourly):**

`C_in(t+1) = C_in(t) + Δt · [ λ · P · C_out(t) − (λ + k_dep + CADR/V) · C_in(t) + S/V ]`

- λ = air-exchange rate (ACH; default by dwelling type, reduced if sealed, increased if windows open)
- P = penetration factor (0.6–0.9), k\_dep = deposition rate, V = room volume, S = indoor source emission (cooking, incense)
- CADR = purifier clean-air-delivery-rate (0 if none; derated by filter age)

**Exposure:** `E_member = Σ (C_microenv(t) · Δt)` across microenvironments (indoor home, commute, outdoor, school/work) using member schedule; breathing-rate multiplier by age/activity gives **inhaled dose** (µg).

**Action impact:** run baseline vs action scenario → `ΔE`, `Δ C24h`, percent reduction. Parameter uncertainty is propagated by Monte Carlo (200 draws) → low/central/high.

**Cigarette-equivalent (communication heuristic):** `cig = C24h / 22` with range and caveat string; never used for medical claims.

**Emission avoided:** `kg = activity_amount × emission_factor` (e.g., km × g PM2.5/km, CO₂e/km by mode and fuel; cooking fuel kWh-equivalent × factor). Factor library is versioned with sources (CPCB, ICCT, IPCC).

### 3.2 Rule Engine

- Declarative YAML/JSON rules (`when` AQI band, tier, home, budget → `then` candidate action IDs with priority).
- Example: `PM2.5_24h_forecast > 150 AND tier>=T2 → [AVOID_OUTDOOR_PLAY, MASK_N95_FOR_NEEDED_TRIPS, PURIFIER_BEDROOM_NIGHT]`.
- Engine returns ranked actions with rule IDs (for explainability).

### 3.3 AI Orchestrator

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Assistant API
  participant S as Safety Guard
  participant O as Orchestrator
  participant R as Retriever
  participant T as Tools (AQ, Plan, Impact)
  participant L as LLM
  C->>A: question (stream)
  A->>S: input classification
  S-->>A: safe / escalate
  A->>O: question + profile summary (no PII)
  O->>R: hybrid search (BM25 + vector), filters
  R-->>O: top-k vetted passages with citations
  O->>L: system prompt + context + tools
  L->>T: tool_call(get_air_quality / compute_impact)
  T-->>L: structured results
  L-->>O: draft answer with citation IDs
  O->>S: output check + numeric grounding check
  S-->>A: approved / repaired / templated fallback
  A-->>C: streamed answer + sources + impact card
```

**Numeric grounding check:** extract all numbers/units from the LLM output; each must exist in tool results or retrieved text (tolerance for rounding). Failure → regenerate once with stricter instructions → else templated response.

**Prompt structure:** (1) role and safety policy, (2) style rules (grade-8, language, empathy, no alarmism), (3) tool policy, (4) household summary (age bands, tiers, budget), (5) retrieved context, (6) output JSON schema (plans) or markdown (chat).

**Cost controls:** prompt caching for system and KB prefix, semantic cache for identical city/tier/AQI-band plans (plans are generated per **segment**, then personalised with light edits), small-model routing for classification and translation.

## 4. Component Diagram (Backend Modules)

| Module | Responsibility |
| --- | --- |
| `auth` | OTP, tokens, sessions, RBAC claims |
| `profile` | Users, households, members, consents, devices |
| `airdata` | Provider adapters, normalisation, hyperlocal fusion, AQI conversion |
| `forecast` | Feature building, bias-corrected PM2.5 forecast, model registry |
| `rules` | Rule engine and Action Catalogue |
| `impact` | Indoor model, exposure, emissions, uncertainty |
| `alternatives` | Catalogue, ranking, cost/payback |
| `plan` | Daily plan assembly, scheduling, caching |
| `assistant` | Chat API, orchestrator, retriever, safety, tools |
| `kb` | Ingestion, chunking, embeddings, clinical approval workflow |
| `notify` | Rules for alerts, templates, channel delivery, throttling |
| `community` | Groups, advisories, aggregates, reports |
| `admin` | Console APIs, prompt registry, moderation |
| `platform` | Config, logging, tracing, feature flags, i18n |

## 5. Data Flow

```mermaid
flowchart LR
  P1[CPCB / OpenAQ] --> I[Ingestion Workers]
  P2[Open-Meteo / CAMS] --> I
  P3[NASA FIRMS] --> I
  I --> N[Normalise + QC + Calibrate]
  N --> TS[(Readings Time-series)]
  TS --> F[Fusion + Forecast]
  F --> GRID[(Hyperlocal Grid Cache - Redis)]
  GRID --> API[Air Data API]
  PROF[(Household Profile)] --> PLAN[Plan Service]
  API --> PLAN
  PLAN --> RULE[Rules] --> IMP[Impact Engine] --> ORCH[AI Orchestrator]
  ORCH --> OUT[Daily Plan JSON]
  OUT --> DB[(Plans)] --> NOTI[Notification Service] --> USR[User]
```

## 6. Request Flow: "Open the app in the morning"

1. Client calls `GET /v1/plan/today` with JWT.
2. Gateway validates token, rate-limits, forwards to Plan Service.
3. Plan Service checks Redis for plan keyed by `household_id:date:forecast_hash`.
4. Cache hit → return (< 100 ms). Miss → fetch hyperlocal AQ + forecast, run Rules → Impact Engine → AI Orchestrator (narrative) → validate schema → store → return.
5. Client renders plan cards; each card lazily loads "Why & Impact" panel from the stored payload.

## 7. Database Design

### 7.1 Main Tables

| Table | Key columns |
| --- | --- |
| `users` | id, phone\_hash, email, locale, created\_at, status |
| `consents` | id, user\_id, purpose, granted, policy\_version, ts |
| `households` | id, owner\_id, city\_id, geo (PostGIS point, coarse), home\_type, floor, cooking\_fuel, heating, budget\_band |
| `members` | id, household\_id, age\_band, tier, conditions (encrypted), pregnancy, sensitivity |
| `appliances` | id, household\_id, type, model, cadr, filter\_installed\_at |
| `vehicles_commutes` | id, household\_id, mode, distance\_km, schedule |
| `stations` | id, provider, geo, type (reference/low-cost), city\_id |
| `readings` | station\_id, ts, pm25, pm10, no2, o3, co, so2 (hypertable) |
| `grid_estimates` | cell\_id, ts, pm25, confidence, kind (obs/forecast) |
| `actions` | id, category, title\_i18n, steps\_i18n, cost\_band, effort, emission\_params, rule\_tags, kb\_refs |
| `alternatives` | id, category, current\_behaviour, alternative, cost\_delta, payback, emission\_factors, city\_availability |
| `plans` | id, household\_id, date, payload (JSONB), forecast\_hash, model\_version, prompt\_version |
| `plan_items` | id, plan\_id, action\_id, member\_id, impact (JSONB), confidence |
| `kb_documents` | id, title, source\_url, publisher, licence, language, status, approved\_by |
| `kb_chunks` | id, document\_id, text, embedding (vector), metadata |
| `chat_sessions` / `chat_messages` | id, user\_id, role, content\_redacted, tool\_calls, citations, flags, ts |
| `feedback` | id, message\_id, rating, reason |
| `impact_journal` | id, household\_id, week, delta\_exposure, delta\_pm\_g, delta\_co2e\_kg |
| `groups` / `group_members` / `advisories` / `reports` | community entities |
| `notifications` | id, user\_id, channel, template, status, sent\_at |
| `audit_log` | id, actor, action, entity, ts, ip\_hash |
| `prompts` | id, name, version, body, status |

### 7.2 ER Diagram

```mermaid
erDiagram
  USERS ||--o{ CONSENTS : grants
  USERS ||--o{ HOUSEHOLDS : owns
  HOUSEHOLDS ||--|{ MEMBERS : has
  HOUSEHOLDS ||--o{ APPLIANCES : has
  HOUSEHOLDS ||--o{ PLANS : receives
  PLANS ||--|{ PLAN_ITEMS : contains
  ACTIONS ||--o{ PLAN_ITEMS : instantiates
  STATIONS ||--o{ READINGS : records
  KB_DOCUMENTS ||--|{ KB_CHUNKS : splits_into
  USERS ||--o{ CHAT_SESSIONS : starts
  CHAT_SESSIONS ||--|{ CHAT_MESSAGES : contains
  CHAT_MESSAGES ||--o{ FEEDBACK : rated_by
  HOUSEHOLDS ||--o{ IMPACT_JOURNAL : tracks
  GROUPS ||--o{ GROUP_MEMBERS : includes
  GROUPS ||--o{ ADVISORIES : publishes
```

## 8. API Architecture

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/v1/auth/otp/request`, `/verify` | POST | Phone OTP login |
| `/v1/auth/refresh` | POST | Rotate tokens |
| `/v1/households`, `/v1/households/{id}/members` | CRUD | Profile management |
| `/v1/air/now?lat&lon` | GET | Current hyperlocal AQ + confidence |
| `/v1/air/forecast?lat&lon&hours=72` | GET | Forecast |
| `/v1/plan/today` | GET | Daily plan |
| `/v1/plan/{id}/items/{itemId}/impact` | GET | Impact details |
| `/v1/indoor/advice` | POST | Indoor scenario evaluation |
| `/v1/alternatives?category=` | GET | Ranked alternatives |
| `/v1/assistant/chat` | POST (SSE) | Streaming assistant |
| `/v1/journal/summary?period=` | GET | Impact Journal |
| `/v1/notifications/preferences` | GET/PUT | Alert settings |
| `/v1/community/groups` + advisories/reports | CRUD | Community features |
| `/v1/privacy/export`, `/v1/privacy/delete` | POST | DSR |
| `/v1/admin/kb`, `/prompts`, `/moderation` | CRUD | Admin |
| `/webhooks/whatsapp` | POST | Inbound messages |

**Sample plan item payload:**

```json
{
  "id": "itm_91",
  "time_window": "13:00-15:00",
  "action_id": "VENTILATE_WINDOW",
  "title": "Open windows for 20 minutes",
  "why": "Outdoor PM2.5 is forecast to dip to 96 µg/m³ after the noon wind pickup.",
  "impact": { "delta_24h_pm25": {"low": 6, "central": 11, "high": 15, "unit": "µg/m³"}, "cig_equiv_saved": {"low":0.3,"central":0.5,"high":0.7}, "assumptions": ["ACH 1.2", "no indoor source"] },
  "confidence": 0.78,
  "sources": ["kb_204", "cpcb_station_17"]
}
```

## 9. Authentication Flow

```mermaid
sequenceDiagram
  participant U as User
  participant C as Client
  participant A as Auth Service
  participant M as OTP Provider
  U->>C: Enter phone
  C->>A: POST /otp/request (captcha token)
  A->>M: Send OTP (hashed, TTL 5m)
  M-->>U: SMS/WhatsApp code
  U->>C: Enter code
  C->>A: POST /otp/verify (code, device id)
  A-->>C: access JWT (15m) + refresh token (30d, rotating)
  C->>A: refresh when expired
```

## 10. Authorization Flow

1. Gateway validates JWT signature/expiry and extracts claims.
2. Service layer calls policy function `can(user, action, resource)`.
3. Household resources require `household_id ∈ claims.household_ids` (or community admin role for group resources).
4. PostgreSQL RLS (`SET app.household_ids`) enforces isolation as defence in depth.
5. Admin actions require MFA-backed admin role and are audit-logged.

## 11. AI Pipeline

### 11.1 Knowledge Base Pipeline

```mermaid
flowchart LR
  SRC[WHO, CPCB, ICMR, EPA, peer-reviewed, NGO guides] --> CUR[Editorial curation]
  CUR --> CLIN[Clinical review & approval]
  CLIN --> CH[Chunk: 300-500 tokens, heading-aware]
  CH --> TR[Translate + native review]
  TR --> EMB[Embed multilingual]
  EMB --> VDB[(pgvector + BM25 index)]
  VDB --> RET[Hybrid retrieval + reranker]
```

- Only `approved` chunks are retrievable; each has publisher, date, licence and URL for citation.
- Quarterly re-review; stale content auto-flagged.

### 11.2 Evaluation & Guardrails

- **Offline evals** (CI gate): groundedness, citation correctness, safety, numeric-grounding, language parity, regression vs previous prompt version.
- **Online:** sampled human review (1% of chats), thumbs-down triage, drift dashboards.
- **Guardrails:** input classifier (self-harm, emergency symptoms, abuse, off-topic), output classifier (medical dosing, diagnosis, unsafe DIY such as ozone generators or burning anything indoors), regex PII scrub, tool allow-list, max tool-iterations 4.
- **Policy:** always recommend seeing a clinician for chronic conditions; emergency symptoms (severe breathlessness, chest pain, blue lips, confusion) → fixed escalation text.

### 11.3 Forecast Pipeline

- Features: CAMS/ECMWF forecast PM2.5, wind, boundary-layer height, humidity, temperature, FIRMS upwind fire counts, hour-of-day, day-of-week, recent observed bias.
- Model: LightGBM per city predicting residual vs CAMS; retrained weekly; evaluated with MAE/RMSE and category accuracy; champion/challenger registry (MLflow).

## 12. Cloud Architecture

```mermaid
flowchart TB
  R53[Route 53] --> CF[CloudFront + WAF]
  CF --> ALB[ALB]
  subgraph VPC ap-south-1
    subgraph Private subnets - 3 AZ
      ECS[ECS Fargate: api, ai-orchestrator, workers]
      RDS[(RDS PostgreSQL Multi-AZ + read replica)]
      REDIS[(ElastiCache Redis)]
    end
    NAT[NAT + egress allow-list]
  end
  ALB --> ECS
  ECS --> RDS
  ECS --> REDIS
  ECS --> S3[(S3)]
  ECS --> SQS[[SQS]]
  ECS --> SM[Secrets Manager / KMS]
  ECS --> NAT --> EXT[LLM + Data APIs + WhatsApp]
  RDS -.cross-region replica.-> DR[(ap-south-2)]
```

## 13. Storage, Caching, Queues

| Area | Design |
| --- | --- |
| Storage | S3 buckets: `uploads` (photos, lifecycle 90 d), `exports` (7 d TTL), `kb-sources`, `ml-artifacts`; SSE-KMS; block public access |
| Caching | L1 in-process (config, action catalogue); L2 Redis: hyperlocal grid tiles (TTL 10 min), forecast (30 min), plans (until forecast\_hash changes), rate limits, sessions; semantic plan-segment cache; CDN for static and public AQI pages |
| Queues | SQS (or Redis streams) topics: `ingest.fetch`, `forecast.run`, `plan.generate`, `notify.send`, `kb.embed`, `report.moderate`; DLQ per topic; idempotency keys; scheduled fan-out by timezone and preferred time |

## 14. Microservices Decision

Start as a **modular monolith** plus 3 independently scaled deployables (ingestion/forecast, AI orchestrator, notification workers). Triggers to split further: team > 15 engineers, module needs independent scaling (assistant), different release cadence (impact engine owned by data team), or compliance isolation (health data store).

## 15. CI/CD Pipeline

```mermaid
flowchart LR
  PR[Pull Request] --> L[Lint + Types]
  L --> UT[Unit tests]
  UT --> SEC[SAST + deps + secrets scan]
  SEC --> B[Build image + SBOM]
  B --> EV[AI eval suite on prompts/KB changes]
  EV --> PREV[Ephemeral preview env + E2E]
  PREV --> MERGE[Merge main]
  MERGE --> STG[Deploy staging]
  STG --> SMK[Smoke + load subset]
  SMK --> APP{Manual approval}
  APP --> CAN[Canary 10%]
  CAN --> PROD[Full rollout]
  CAN -.auto rollback on SLO breach.-> RB[Rollback]
```

Mobile: Fastlane + EAS builds, internal track → closed beta → staged production.

## 16. Monitoring, Logging, Security Architecture

**Monitoring:** RED metrics per endpoint, data freshness per provider, queue depth and age, LLM latency/error/cost per prompt version, notification delivery rate, grounding-failure counter, synthetic probes from Indian ISPs. Dashboards + SLO burn-rate alerts.

**Logging:** OpenTelemetry traces; JSON logs to Loki/CloudWatch; Langfuse for LLM traces with redaction; 30-day hot, 12-month cold.

**Security architecture (defence in depth):**

- Edge: WAF, bot control, DDoS (Shield).
- Network: private subnets, security groups, egress allow-list, VPC endpoints.
- App: input validation (Pydantic), output encoding, CSRF protection for web, signed webhooks.
- Data: KMS, column encryption (conditions, precise location), RLS, tokenised phone numbers.
- AI: prompt-injection filters on retrieved and user content, tool scopes, no direct DB access from LLM, canary tokens in system prompt.
- Supply chain: pinned deps, SBOM, image signing (cosign), Dependabot.
- Governance: least-privilege IAM, quarterly access review, DPIA.

## 17. Folder Structure (Monorepo)

```text
vayu/
├── apps/
│   ├── mobile/                # React Native (Expo)
│   ├── web/                   # Next.js PWA
│   └── admin/                 # Admin console
├── services/
│   ├── api/                   # FastAPI modular monolith
│   │   └── app/
│   │       ├── modules/{auth,profile,airdata,rules,impact,alternatives,plan,assistant,kb,notify,community,admin}/
│   │       ├── core/{config,db,security,logging,i18n}/
│   │       └── main.py
│   ├── ai-orchestrator/       # Orchestrator, safety, retrieval, tools
│   ├── workers/               # ingestion, forecast, notifications
│   └── whatsapp-gateway/
├── packages/
│   ├── shared-types/          # OpenAPI-generated TS client + schemas
│   ├── ui/                    # Design system
│   └── i18n/                  # ICU message catalogues (en, hi, ...)
├── services/api/data/        # Lives inside the API so Vercel bundles it
│   ├── actions/               # Action catalogue (JSON)
│   ├── alternatives/
│   ├── emission-factors/
│   ├── rules/
│   └── kb/                    # KB sources + metadata
├── ml/                        # notebooks, training, model registry configs
├── evals/                     # golden sets, red-team prompts, graders
├── infra/                     # Terraform, Helm/ECS, Argo
├── .github/workflows/
└── docs/                      # ADRs, runbooks, API docs
```

## 18. Design Patterns

| Pattern | Use |
| --- | --- |
| Adapter | Data providers, LLM, messaging |
| Strategy | Hyperlocal interpolation methods, ranking strategies |
| Rules engine / Specification | Action selection |
| CQRS-lite | Read-optimised plan/AQ endpoints vs write paths |
| Outbox | Reliable event publishing from DB transactions |
| Circuit breaker + bulkhead | External APIs, LLM |
| Retrieval-Augmented Generation + Tool use | Grounded assistant |
| Template method / Fallback chain | LLM → alt model → template |
| Feature flag | Staged AI and region rollouts |

## 19. Scalability Strategy

- Stateless services with HPA on CPU, queue depth and p95 latency.
- Hyperlocal grid precomputed per city (e.g., 1 km cells), served from Redis, not computed per request.
- Plans generated per **segment** (city × AQI band × tier × home archetype) then personalised cheaply; this reduces LLM calls by 10–50× during spikes.
- Read replicas for analytics and reporting; partition/hypertable chunks by week.
- Pre-warm capacity ahead of known smog events (Diwali, stubble-burning peak) and on forecast-triggered scaling.
- Notification fan-out sharded by timezone/city with token-bucket throttling.

## 20. Fault Tolerance

| Failure | Mitigation |
| --- | --- |
| AZ outage | Multi-AZ DB, Redis, tasks spread across 3 AZs |
| LLM outage/rate-limit | Fallback model, queue and retry, templated plan |
| Data provider outage | Cache, nearest valid monitor, secondary provider |
| Queue backlog | Autoscale workers, priority lanes (alerts > digests) |
| Poison messages | DLQ + replay tooling |
| Bad deploy | Canary + auto rollback, DB expand/contract migrations |
| Prompt regression | Prompt versioning, eval gate, instant rollback flag |

## 21. Disaster Recovery

- **Strategy:** warm standby in ap-south-2: cross-region RDS replica, S3 CRR, IaC to bring up compute within 60 min.
- **Targets:** RPO ≤ 5 min, RTO ≤ 60 min.
- **Drills:** quarterly failover game-day; monthly backup restore test.
- **Runbooks:** region failover, credential compromise, data-provider loss, LLM-provider loss, harmful-output incident (disable feature flag, notify, post-mortem within 72 h).
