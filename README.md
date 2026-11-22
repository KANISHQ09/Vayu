# Vayu

**A GenAI assistant that helps families and communities get through severe winter smog.**

Vayu (वायु, "air") turns a raw AQI number into a daily plan for a family's city, home, health and budget, and shows what each choice actually changes.

**Live demo:** https://vayu-rust.vercel.app/

> Vayu is an MVP for demonstration. It gives educational guidance, not medical advice. In an emergency in India, call **112** or **108**.

## Core principle

**The AI explains. The engine calculates.**

Exposure, emissions and cost figures come from a deterministic engine. Gemini explains them in plain language. Before an answer is shown, Vayu checks every number against engine output or a cited source. If a number can't be traced, Vayu regenerates the answer once and then falls back to a rules-only answer.

## Features

| Feature | What it does |
| --- | --- |
| Live air | Current PM2.5, PM10, CPCB and US AQI, weather and a 72-hour forecast for Delhi-NCR, Lucknow, Bhopal and Patna |
| Daily Smog Plan | Time-blocked actions based on air, vulnerability, home and budget |
| Why & Impact | Reason, exposure change, low-to-high range, assumptions and sources for each step |
| Indoor Air Lab | Test windows, sealing, purifier use and cooking against an indoor air model |
| Cleaner switches | Lower-emission options ranked by impact, cost and effort, with payback and trade-offs |
| Ask Vayu | Gemini assistant that replies in the language of each question: English, Hindi or Roman-script Hinglish, with tools, citations and safety checks |
| Impact Journal | Tracks completed steps and combined impact in the browser |
| Privacy controls | Export or delete saved data, with no account required |
| Experience | Hindi and English, light and dark themes, responsive layout, reduced-motion support |

For a requirement-by-requirement view, see [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

## Architecture

```text
Browser
  |  profile and journal saved in localStorage
  v
Vercel
  |-- Next.js website
  `-- FastAPI at /api
        |-- Rules and Impact Engine
        |-- Open-Meteo (CAMS air quality and weather)
        |-- Google Gemini (assistant)
        `-- Upstash Redis (global AI spend cap)
```

## Tech stack

| Layer | Technology |
| --- | --- |
| Web | Next.js 15, React 18, TypeScript, Tailwind CSS, Framer Motion |
| API | Python 3.12, FastAPI, Pydantic, NumPy |
| AI | Google Gemini (`gemini-3.5-flash-lite`) through `google-genai` |
| Air data | Open-Meteo Air Quality (CAMS) and Weather APIs |
| Spend cap | Upstash Redis REST API |
| Hosting | Vercel Services, Mumbai region (`bom1`) |

## Run locally

You need Python 3.12 and Node 20.9 or later. Use two terminals from the repository root.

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

Open http://localhost:3000. Add `GEMINI_API_KEY` to `services/api/.env` to enable AI answers. Without it, the assistant gives rules-only answers.

## Environment variables

| Variable | Needed | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI answers | Gemini API key |
| `LLM_MODEL` | No | Gemini model. Default: `gemini-3.5-flash-lite` |
| `LLM_MAX_CHATS_PER_MINUTE` | No | Global AI cap. Default: `30` |
| `LLM_MAX_CHATS_PER_DAY` | No | Global AI cap. Default: `500` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | For AI on Vercel | Shared spend-cap store. `KV_REST_API_URL` and `KV_REST_API_TOKEN` also work |
| `CORS_ORIGINS`, `ENVIRONMENT`, `TRUST_PROXY` | Local or non-Vercel hosting | API runtime settings |
| `API_ORIGIN` | Local web only | Where the dev website forwards `/api` |

Never commit `.env` files. Git ignores them.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Service health and non-secret AI setup status |
| GET | `/api/v1/cities` | Supported cities |
| GET | `/api/v1/air/now?city=` | Current air quality |
| GET | `/api/v1/air/forecast?city=&hours=` | Forecast up to 72 hours |
| POST | `/api/v1/plan/today` | Personalised daily plan |
| POST | `/api/v1/impact/combined` | Combined impact of selected actions |
| POST | `/api/v1/indoor/advice` | Indoor scenario and purifier check |
| POST | `/api/v1/alternatives` | Ranked lower-emission options |
| POST | `/api/v1/assistant/chat` | Streaming assistant (server-sent events) |

## Test and build

```powershell
cd services/api
.venv\Scripts\python -m pytest -q
```

```powershell
cd apps/web
npm run build
```

## Deploy

The website and API deploy together on Vercel. Follow [DEPLOYMENT.md](DEPLOYMENT.md).

## Safety and privacy

- Emergency and self-harm messages get a fixed response and never reach the AI model.
- The assistant refuses diagnosis and medicine dosing, and unsafe output is blocked.
- Profiles and journals are saved in the browser. The API uses household details to calculate results and has no database.
- Ask Vayu sends the question, city, age groups and health flags to Google Gemini. Vayu doesn't collect names or addresses, so users shouldn't type them into chat.

## Known limitations

- The knowledge base, actions and safety messages are **drafts awaiting clinical review**.
- The WHO guideline and Berkeley Earth cigarette entries still need a manual source check.
- Emission factors, cooking and heating source rates are planning values in `services/api/data/`.
- The indoor model hasn't been validated against real sensors.
- Air data is a CAMS model estimate, not a reading from a local monitor.
- Assistant replies can take several seconds because each answer is verified before display.

## Project structure

```text
apps/web/               Next.js website
services/api/app/       FastAPI app, engines, safety and assistant
services/api/data/      Actions, rules, alternatives, factors, cities, knowledge base
services/api/tests/     Engine, safety, assistant and API tests
docs/                   Implementation status
vercel.json             One Vercel project for web and API
DEPLOYMENT.md           Deployment guide
*.md (root)             PRD, SRS, System Design and Implementation Plan
```

## Data attribution

Air quality and weather data from [Open-Meteo](https://open-meteo.com/), including CAMS. Health guidance references WHO, US EPA, CDC/NIOSH and NHS. The cigarette comparison follows Berkeley Earth's published heuristic.
