# Local Demo and Operations Runbook

This runbook describes the current local FastAPI + TanStack web path. It does not imply that a hosted deployment has been updated or that third-party services are available. Check [`DEPLOY.md`](DEPLOY.md) for historical deployment notes and verify live services before presenting them.

## Required local setup

- Windows checkout with the repo's dependencies installed: Python 3.10 venv in `KrishiBondhuVision/.venv/` and Bun dependencies in `KrishiBondhuWeb/`.
- Firebase web configuration for dashboard sign-in, or the dev-only Firebase Auth emulator configured in `KrishiBondhuWeb/.env.example`. The dashboard intentionally does not bypass sign-in when Firebase is unconfigured.
- Model weights at `KrishiBondhuVision/models/jktk_x.pt`, or network access for the backend's Hugging Face lazy download on first prediction.
- Optional provider credentials, set only in local ignored env files: OpenWeather for live weather and an OpenAI-compatible LLM URL/key/model for advisor responses. Never paste secret values into source control, screenshots or logs.

Use `KrishiBondhuWeb/.env.example` as the frontend variable-name reference. Backend variable names are listed in root `AGENTS.md`; create a local ignored `KrishiBondhuVision/.env` as needed. Keep `.env`, `.env.local` and real API keys untracked. For local REST mode, set the web app's `VITE_BACKEND=fastapi`; leave its API origin empty to use the Vite same-origin proxies. The source sets `VITE_BACKEND=space` for the hosted Gradio path.

For Gradio AI plus a separate REST market service, set `VITE_MARKET_API_URL` to that REST origin and rebuild. Market Intelligence, the brief and advisor context use the shared market client. This variable does not deploy the API; verify the intended origin, v1 routes and CORS on the actual host before claiming production integration.

## Start the services

Use the repository's `start-dev.bat` launcher in Explorer or run it from PowerShell:

```powershell
& .\start-dev.bat
```

It builds the web client and starts SSR, FastAPI and the configured ngrok tunnel. Per `AGENTS.md`, it also stops processes on ports 8000/8001/8080/4040 before starting; do not run it if you need those processes left untouched.

For manual startup, use separate PowerShell windows:

```powershell
Push-Location .\KrishiBondhuVision
.\.venv\Scripts\python.exe -m uvicorn api.server:app --host 127.0.0.1 --port 8000
Pop-Location
```

```powershell
Push-Location .\KrishiBondhuWeb
bun install
bun run dev
Pop-Location
```

The Vite configuration proxies API paths to FastAPI at `http://localhost:8000`. The web app's `vite.config.ts` owns the actual development port; use the URL printed by Vite. LM Studio is optional if the local LLM endpoint is configured; hosted provider keys belong only in the backend's ignored environment file.

## Warm-up and smoke checks

Retrieval defaults to the existing Python TF-IDF implementation. Set backend `RAG_VECTOR_STORE=chroma` only to opt into the optional persistent Chroma store, which uses the same lexical vectors. Chroma's dependency import measured 13.42 seconds on this demo machine; it is excluded from the default request path. Optional graph-database failures use the in-memory graph. A stopped local LLM is checked with a 0.25-second connection budget before Evidence mode returns its labeled deterministic summary.

Warm the Evidence route once after a backend restart; its first request also imports the optional LangGraph runtime. DAM HTTP requests each have a five-second timeout; English and Bangla fetches are sequential, and concurrent price requests share one fetch.

The model route `GET /health` calls the model loader. Its first request after a restart may download and load weights; it is not a cheap liveness endpoint. For a local demo, allow the first call to finish before opening the scan flow.

Check service responses without exposing credentials:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
Invoke-RestMethod http://127.0.0.1:8000/api/v1/market/health
Invoke-RestMethod http://127.0.0.1:8000/market-prices
Invoke-RestMethod http://127.0.0.1:8000/agent/run -Method Post -ContentType application/json -Body '{"message":"rice blast","lang":"en","context":{}}'
```

`/health` reports model readiness. Market health attempts the market service and reports whether rows are available; it does not confirm DAM's publication date, unit, production deployment, or durable host storage. On DAM failure, the market service uses in-memory last-good rows, a saved local last-good snapshot, the shipped dated dataset, then an empty result. Dates and source metadata stay attached to those rows. Read `sources`/metadata and never describe a fallback as live.

Smoke test new API contracts from `KrishiBondhuVision`:

```powershell
Push-Location .\KrishiBondhuVision
.\.venv\Scripts\python.exe -m unittest api.test_finance api.test_market_contract api.test_market_history api.test_decision_grounding api.test_retrieval_startup api.test_advice_safety scripts.test_submission_integrations -v
.\.venv\Scripts\python.exe -m scripts.test_retrieval_chunks
.\.venv\Scripts\python.exe -m scripts.test_soil
Pop-Location
```

For the web app, from `KrishiBondhuWeb`:

```powershell
bun test
bunx tsc --noEmit
bun run build
```

Use the focused lint commands from the relevant feature docs. A repository-wide ESLint run may include known failures in existing files listed in the root `AGENTS.md`; distinguish those from changed-file regressions.

## Hosted service cautions

- The hosted web path uses the Gradio demo Space (`VITE_BACKEND=space`). It does not automatically expose every local FastAPI-only route, including the local agent trace and market v1 routes.
- Soil REST requires a deployed REST origin via `VITE_SOIL_API_URL`; the Gradio demo does not serve those soil routes. See [`soil-analysis.md`](soil-analysis.md).
- Free Hugging Face Spaces can sleep, cold-start or hit per-visitor ZeroGPU limits. Test the exact account, device and network before a presentation. Do not count on an unverified warm-up ping as a reliability guarantee.
- Local JSON/DuckDB history is not proof of durable hosted storage. Do not claim history survives a host restart until that deployment's storage behavior has been tested.
- The local `market_history.json`/DuckDB stores do not establish report-date-verified DAM coverage. The forecast route returns `status=unevaluated` without points; forecasting and Sell/Hold advice are suppressed.
- The current code may stamp a fetch-day into historical storage even when DAM supplies no report date. Preserve the UI's explicit unknown publication date; a backend fetch timestamp is not a report date.

## Current decision scope

Today's Brief shows at most three deterministic evidence-review actions with priority, source/date, limitations and detail links. Missing context, old/unknown-date quotations and saved model observations lead to review/unknown states. No reviewed crop-specific weather threshold is implemented. FastAPI Evidence mode adds source-aware tool traces and numeral/date/supported-unit consistency checks; it does not certify meaning, source accuracy or all advice. If its LLM is unavailable, it returns a labeled deterministic evidence summary. The Gradio chat path does not automatically include those checks. Notifications currently show an honest empty state; there is no connected notification feed.

The external acceptance gates remain separate: a dated official DAM report with verified unit/series metadata, production API/CORS verification, and persistence across a deployed restart. The current local reliability/trust changes do not establish those facts.

## Incident fallback

If a provider fails, use the data's labeled state (snapshot, stale, demo or unavailable). Continue the demonstration with Farm Profile, scan trust note and entered-cost economics. Do not invent a price, change a cached row's date, switch the UI to “live,” or use a forecast as a substitute. If login or the backend fails, use the screen recording listed in `docs/YOUTUBE_SCRIPT.md` only if it represents the current build; otherwise pause and use the local app after service recovery.
