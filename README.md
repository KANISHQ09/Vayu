# Vayu

A GenAI assistant that helps families get through severe winter smog. It builds a daily plan around their city, home, health and budget, and shows the measured effect of every choice.

**Core principle: the AI explains, the engine calculates.** Every number comes from a deterministic model. Gemini's answers are rejected if they contain a number that can't be traced to engine output or a vetted source.

## What is built

| Area | Status |
| --- | --- |
| Live PM2.5 and 72-hour forecast (Open-Meteo / CAMS), CPCB and US AQI | Built |
| Impact Engine: indoor mass balance, exposure, dose, emissions, Monte Carlo ranges | Built, with golden-value tests |
| Rule engine, Daily Smog Plan, Why & Impact panel | Built |
| Indoor Air Lab, purifier check, myth check | Built |
| Sustainable alternatives with transparent scoring and payback | Built |
| Assistant: retrieval, tools, safety guard, numeric grounding, rules-only fallback | Built |
| English and Hindi, light and dark, responsive, reduced motion | Built |
| Impact Journal, data export and deletion | Built, stored in the browser |
| Auth, PostgreSQL, WhatsApp and push alerts, React Native, admin console, community mode, AWS | Not built yet |

## Run it

You need Python 3.12 and Node 22. Use two terminals from the repository root.

**API**

```powershell
cd services/api
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

**Web**

```powershell
cd apps/web
npm install
npm run dev
```

Open http://localhost:3000.

To turn on the AI assistant, set `GEMINI_API_KEY` in `services/api/.env`. Without it, the assistant gives rules-only answers from the vetted knowledge base.

## Test

```powershell
cd services/api
.venv\Scripts\python -m pytest -q
```

## Deploy

The website and API deploy together on Vercel. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Before real users

- The knowledge base, actions and safety messages are drafts and need the clinical sign-off the PRD requires.
- Emission factors and indoor source rates are planning values (`services/api/data/emission-factors/factors.json`) and need review.
- The indoor model hasn't been validated against real sensors.
- CAMS is a modelled estimate, not a reading from a local monitor.

## Layout

```text
apps/web/          Next.js 14 PWA
services/api/      FastAPI modular monolith and tests
services/api/data/ Actions, rules, alternatives, emission factors, knowledge base
vercel.json        Deploys the website and API as one Vercel project
```
