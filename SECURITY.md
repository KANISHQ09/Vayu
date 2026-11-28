# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** button on this repository's Security tab. Don't open a public issue.

Include the affected URL or file, steps to reproduce and the impact. We aim to reply within 7 days.

## Scope

- The website and API at https://vayu-rust.vercel.app/
- The code in this repository

## Protections in place

- No accounts, passwords or database. Profiles stay in the user's browser.
- Strict Content Security Policy and security headers in production.
- Per-client rate limits, plus a global daily cap on AI requests.
- Emergency and self-harm messages never reach the AI model.
- CI runs Bandit, pip-audit and npm audit on every push.
