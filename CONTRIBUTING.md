# Contributing to Vayu

## Setup

API (Python 3.12):

```powershell
cd services/api
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

Website (Node.js 22.12 or later):

```powershell
cd apps/web
npm ci
npm run dev
```

## Before opening a pull request

Run the same checks as CI.

```powershell
cd services/api
.venv\Scripts\python -m ruff check app tests
.venv\Scripts\python -m ruff format --check app tests
.venv\Scripts\python -m mypy app
.venv\Scripts\python -m bandit -q -r app
.venv\Scripts\python -m pytest -q --cov
```

```powershell
cd apps/web
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:e2e
```

## Code standards

- **The AI explains. The engine calculates.** Every number shown to users must come from the deterministic engine or a cited source, never from the model.
- Python is fully typed (mypy strict) and every public function has a docstring.
- Functions stay under 80 lines with a cyclomatic complexity of 10 or less. Lint enforces both.
- Every user-facing string goes in both `apps/web/src/lib/messages/en.ts` and `hi.ts`. A test checks they match.
- New screens must pass the automated WCAG A and AA checks in light and dark themes.
- Health content is a draft until clinically reviewed. Cite an official source for every claim.

## Commits

Use short, imperative messages with a type prefix, such as `feat:`, `fix:`, `refactor:`, `docs:` or `test:`.
