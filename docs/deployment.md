# Deploying Vayu on Vercel

**Current deployment:** https://vayu-rust.vercel.app/

The website and API deploy as one Vercel project on one domain. Vercel sends `/api/*` to FastAPI and everything else to Next.js. The Gemini key stays on the server.

```text
Browser -> Vercel -> Next.js website
                  -> FastAPI (/api/*) -> Gemini, Open-Meteo, Upstash Redis
```

## 1. Before you deploy

- Commit and push your code. Check that `git status` does not list `services/api/.env`.
- Set a budget alert for your Gemini key.
- Read the plan limits below if this is more than a personal or hackathon demo.

## 2. Create the Vercel project

1. In Vercel, choose **Add New > Project** and import `KANISHQ09/Vayu`.
2. Keep **Root Directory** at the repository root. Do not set it to `apps/web`.
3. Set **Framework Preset** to **Services**.
4. Add these environment variables for Production and Preview:

| Name | Value |
| --- | --- |
| `GEMINI_API_KEY` | Your Gemini key |
| `LLM_MODEL` | `gemini-3.5-flash-lite` |
| `LLM_MAX_CHATS_PER_MINUTE` | `30` |
| `LLM_MAX_CHATS_PER_DAY` | `500` |

## 3. Add the spend-cap store

1. In the Vercel project, open **Storage** and add **Upstash for Redis** on its free plan.
2. Connect it to Production and Preview.
3. Confirm the project now has `KV_REST_API_URL` and `KV_REST_API_TOKEN`, or the `UPSTASH_REDIS_REST_` equivalents.

Without this store, the site still works, but the assistant stays in rules-only mode. This is deliberate, so Gemini spending can never run uncapped.

## 4. Deploy

Click **Deploy**. If you added variables or storage after the first deploy, choose **Redeploy** so they take effect.

Check **Settings > Functions > Function Region** shows **Mumbai (bom1)**. If your plan does not allow it, pick the closest available region and update `vercel.json`.

## 5. Check the live site

- `https://YOUR-SITE.vercel.app/api/health` shows `"status":"ok"`, and `ai_setup` shows `true` for both `gemini_key` and `spend_cap_store`.
- The landing page shows a Delhi AQI labelled **Model estimate**, not **Sample data**.
- Finish onboarding and confirm a plan appears.
- Toggle a habit in the "Try it" section and confirm the number changes.
- Ask "When should I open the windows today?" and look for **AI answer, numbers verified**.
- Ask "My father has chest pain" and confirm the 112/108 message appears.
- Switch to Hindi and reload.

If the assistant says **Rules-only answer**:

1. Open `/api/health`.
2. If `gemini_key` is `false`, add `GEMINI_API_KEY` and redeploy.
3. If `spend_cap_store` is `false`, connect Upstash and redeploy. The variables must be named `KV_REST_API_URL` and `KV_REST_API_TOKEN`, or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, with no custom prefix.
4. If both are `true`, check the Function logs for `spend-cap store` or `Gemini API error`.

## Updating

Each push to `main` deploys to production. Pull requests and other branches get preview URLs. GitHub Actions also runs the full test suite, but it does not block Vercel unless you add it as a required check.

## Limits of this setup

- Vercel Services is in beta.
- Vercel's Hobby plan is for personal or non-commercial use, and its terms allow Hobby content to be used for AI model training. Use a paid plan for commercial use or real family data.
- Use a paid Gemini tier before real families enter health details.
- Open-Meteo's free API is for non-commercial use.
- Per-visitor limits are per server instance. The global AI caps are shared across all instances.
- This is a public demo. Login, a database, clinical sign-off and the rest of the checklist in [the implementation plan](implementation-plan.md) are still needed for a real launch.
