# CREDEX — NTC Cashflow & Affordability Underwriting API

Stateless, explainable bank statement & Account Aggregator underwriting API for 18+ New-to-Credit (NTC) borrowers. Zero external AI/LLM dependencies.

## API Endpoints

- `GET /api/v1/health` — Engine status check
- `POST /api/v1/score` — Stateless underwriting endpoint (requires `x-api-key` header; built-in sandbox key: `cx_sandbox_ntc_2026`)

## Deploy to Vercel (Recommended)

1. Push this folder to a GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository (Framework Preset: **Next.js** — auto-detected).
3. *(Optional)* Add `CREDEX_API_KEYS` in **Environment Variables**.
4. Click **Deploy**.

Or via CLI:
```bash
npx vercel --prod
```

## Deploy to Netlify

`netlify.toml` is pre-configured with `@netlify/plugin-nextjs`.

1. Push this folder to a GitHub repository.
2. Go to [app.netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project**.
3. Build command: `npm run build` | Publish directory: `.next`.
4. *(Optional)* Add `CREDEX_API_KEYS` under **Site configuration → Environment variables**.
5. Click **Deploy site**.

Or via CLI:
```bash
npx netlify-cli deploy --build --prod
```
