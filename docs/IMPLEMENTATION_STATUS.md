# Vayu Implementation Status

**Last updated:** 2026-11-22 | **Live demo:** https://vayu-rust.vercel.app/

The PRD, SRS, System Design and Implementation Plan describe the full target product. This page records what the current MVP actually does.

## Where the MVP differs from the target design

| Area | Target design | Current MVP |
| --- | --- | --- |
| LLM | Google Gemini behind an adapter, with fallback models | Gemini only, with a rules-only fallback |
| Hosting | AWS Mumbai, containers, Terraform | Vercel Services, Mumbai region |
| Storage | PostgreSQL, PostGIS, pgvector, TimescaleDB | No database. Profile and journal live in the browser |
| Cache and limits | Redis | In-memory air cache, Upstash Redis for AI spend caps |
| Air data | Fused monitors, satellite and bias-corrected forecast | Open-Meteo CAMS model data at city level |
| Retrieval | Hybrid BM25 and vector search | BM25 over 19 local passages |
| Identity | Phone OTP, JWT, RBAC | No accounts |
| Clients | PWA, Android and WhatsApp | Responsive web app with a PWA manifest |

## Functional requirements

| ID | Requirement | Status | Notes |
| --- | --- | --- | --- |
| FR-01 | Onboarding and household profile | Done | 12 cities, with optional on-device nearest-city detection. Coordinates are never sent |
| FR-02 | Current air and 72-hour forecast | Partial | Model data, no local monitor fusion |
| FR-03 | Daily plan and updates | Partial | Generated on open with a low-emission routine summary and best affordable switch. No scheduled alerts |
| FR-04 | Vulnerability personalisation | Done | Tiers T0 to T3 |
| FR-05 | Indoor guidance | Done | Indoor lab, purifier check, DIY and myth check |
| FR-06 | Sustainable alternatives | Partial | 13 of about 40 planned items |
| FR-07 | Impact Explainer | Done | Ranges, assumptions, sources and caveat |
| FR-08 | Conversational assistant | Partial | Text with citations, no voice |
| FR-09 | Multilingual | Partial | English and Hindi UI. The assistant also supports Hinglish. Other languages not started |
| FR-10 | Habit tracker and Impact Journal | Partial | Copyable summary, no share cards or monthly report |
| FR-11 | Community Mode | Partial | Shareable group advisories and collective estimates. No accounts, stored groups or hotspot reports |
| FR-12 | Purifier and sensor integrations | Not started | |
| FR-13 | Safety layer | Done | Rule-based. Needs clinical review and a full red-team set |
| FR-14 | Admin console | Not started | |
| FR-15 | Data export and deletion | Done | Covers browser-saved data |
| FR-16 | Offline tolerance | Partial | Last plan is cached. There is no service worker yet |

## Product acceptance criteria

| ID | Criterion | Status |
| --- | --- | --- |
| AC-01 | Onboarding in 3 minutes or less | Flow works, not timed with users |
| AC-02 | Numbers trace to engine outputs | Automated check and tests built, needs a larger evaluation |
| AC-03 | 300-prompt red-team set | Not done. A small set was run |
| AC-04 | Each plan item has Why, Impact and sources | Done |
| AC-05 | Hindi and English parity | Built for current MVP screens, with an automated key-parity test |
| AC-06 | Deletion | Browser data is removed immediately. No server account exists |
| AC-07 | Works with the LLM disabled | Done |
| AC-08 | AQI within tolerance of reference monitors | Not tested |

## Quality checks

| Area | Current state |
| --- | --- |
| Backend | Ruff lint and format, mypy strict mode, and unit and API tests with a 90% coverage gate |
| Frontend | ESLint, Prettier, strict TypeScript and unit tests |
| Browser | Playwright journeys, keyboard checks and phone-width checks |
| Accessibility | Automated axe WCAG A/AA scan of every page in light and dark themes. Manual screen-reader testing is still needed |
| Security | Ruff security rules, Bandit, pip-audit and npm audit |
| CI | GitHub Actions on every push and pull request |

## Health source review

All 19 knowledge entries are `draft_pending_clinical_review`.

On 2026-11-22, 17 entries were matched against their cited official pages. Two need a manual check because the source could not be read automatically:

- `kb_who_guideline`: WHO PM2.5 guideline values.
- `kb_cigarette`: Berkeley Earth cigarette comparison.

Matching a source is not clinical approval.

## Before a real public launch

1. Clinical review of all health content.
2. Manual check of the two pending sources.
3. Paid or commercial tiers for Gemini, Vercel and Open-Meteo.
4. Privacy policy, DPDP consent review and a grievance contact.
5. Validation of the indoor model and emission factors.
6. Full AI evaluation, red-team and load tests.
