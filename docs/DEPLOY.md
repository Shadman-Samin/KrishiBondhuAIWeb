# Deploy — Public Demo (HF Spaces + Vercel + Groq)

## Advisor and marketplace release (2026-12-10)

Chat/Agent selection and `/agent/task` are implemented and verified.
Agent performs bounded weather/market/profile tools with validated browser-local
farm changes and Undo. Both Space bundles were uploaded and reached RUNNING:

- Demo: `8d3c9409e800e09bd0856ca7df31552ea7fdebbd`.
- REST API: `f03450de49bb97f81ef8b752e631f255f9476419`.

Hosted REST probes returned 200 for market latest, divisions, OpenAPI and chat.
The market probe returned the dated dataset fallback; DAM was unreachable from
that host. Successful live responses cache for 15 minutes; fallback responses
retry after five minutes. Publication dates and units remain unknown when DAM
does not supply them. Retrieval time never becomes a publication date.

Vercel production and preview builds have `VITE_MARKET_API_URL`,
`VITE_SOIL_API_URL` and `VITE_AGENT_API_URL` set to the REST Space origin.
The web release is built by the GitHub `main` integration.

Advisor context is selected by question: greetings and general questions do not
attach farm details, explicit crops and districts override saved defaults, and
relevant follow-ups retain recent user context. Marketplace prices, history and
the calculator start collapsed; demo listings, bookmarks and message drafts
persist only in the current account's browser storage.

Release validation: 90 frontend tests, 94 backend tests, frontend typecheck and
focused lint passed. See [agent-mode.md](agent-mode.md) for the agent contract.

## Advisor provider fallback — deployed, hosted probes pending (2026-12-10)

The shared `KrishiBondhuVision/api/llm.py` router is deployed in both Spaces.
Existing Groq remains the `primary`; the tested OpenRouter provider is configured
as `openrouter` with `ADVISE_PROVIDERS=primary,openrouter` and
`ADVISE_STRATEGY=round_robin`. Keys remain Space Secrets and are never stored in
this repository. The low-cost metered backup has no uptime guarantee.

Current Space revisions:

- Demo: `8d3c9409e800e09bd0856ca7df31552ea7fdebbd` — RUNNING.
- API: `f03450de49bb97f81ef8b752e631f255f9476419` — RUNNING.

The provider keys and routing variables are set on both Spaces. Canonical
provider checks passed before deployment for English, Bengali, bilingual JSON and
Bengali streaming at the application token/temperature limits. Hosted functional
probes against the rebuilt Spaces are still pending; do not treat this section as
an endpoint smoke-test claim until those probes complete.

To repeat the sanitized live check locally:

```powershell
& .\KrishiBondhuVision\.venv\Scripts\python.exe scripts/verify-llm-providers.py --provider primary --provider openrouter --output .\provider-check.json
```

The demo bundle must continue to include `app.py`, `api/llm.py` and empty
`api/__init__.py` together. The REST Space bundle includes the full `api/`
directory. Rebuild completion must be confirmed before hosted probes.

## LIVE: App-compat REST backend Space (free ZeroGPU) ✅ 2026-10-19

**https://huggingface.co/spaces/hodoly163/krishibondhu-api**
(API: `https://hodoly163-krishibondhu-api.hf.space`)

Serves the plain REST shapes app integrators expect (`/disease/detect`,
`/assistant/chat`, `/market/prices`, `/weather/forecast`, `/health`, ...); a separately
maintained Flutter client consumes it.
Glue: `space-api/` in this repo. `app.py` forces `GRADIO_SERVER_NAME/PORT=127.0.0.1/7861`
*before* `import gradio` (Gradio reads the port at import; HF exports
`GRADIO_SERVER_PORT=7860`, and Gradio 6 serves its SPA as the front door, so the
API cannot be mounted inside the Gradio app), then runs uvicorn on the public
`:7860` serving `api/server.py`. Gradio is launched privately on `:7861` in a
daemon thread purely to satisfy ZeroGPU (it reports its `@spaces.GPU` functions
from inside `gr.Blocks.launch()`; without it the Space dies with "No @spaces.GPU
function detected during startup"). `get_model` proxy → `@spaces.GPU` with
CPU-emulation fallback; requirements torchless (ZeroGPU image provides torch 2.13.0).

Verified live 2026-10-19: `/health` → `{"ok":true,"model":"jktk_x.pt","classes":116}`,
`/predict` + `/disease/detect` → detections, `/market/prices` (live DAM scrape),
`/weather/forecast`, `/` landing page and `/docs` Swagger, and `/assistant/chat`
(EN + BN) / `/chat` / `/advise` with real Groq replies once the LLM secrets are
set in Space settings.

Update 2026-10-20 (verified live after restart):
- `/market/prices` and `/market-prices` **never 500**: live DAM → last-good in-memory →
  shipped dataset (`data/market-prices.json`, 8 crops, dated) → `[]`; `/market-prices`
  reports the source (`sources:["dam"]` or `["dataset"]`). Both branches observed live the
  same day: while DAM was unreachable the API returned the dataset rows
  (`sources:["dataset"]`, `date` 2026-05-15); minutes later the feed answered and it
  returned 22 live rows (`sources:["dam"]`, `date` 2026-10-19).
- `/weather/forecast` is **live** (no `_note`): `OPENWEATHER_API_KEY` set as a Space secret.
- `/admin/stats` `/admin/audit` are **gated**: `403` bare, `200` with `X-Admin-Token`
  (`ADMIN_TOKEN` is set in Space secrets and mirrored in `KrishiBondhuVision/.env`).
- Stray `__pycache__`/`.pyc` removed from the Space repo.
- `/chat/stream` emits the upstream model's `delta.reasoning` chunks (~110 of 114 in a
  short reply) — clients must read only `choices[0].delta.content` (documented in
  `docs/API_FOR_APP.md`).
- First `/disease/detect` after a container restart loads the weights: ~10 s when cached,
  up to ~2–5 min if they must re-download. `/health` calls `get_model()`, so it warms the
  model too — do not use it as a cheap liveness poll.

Deploy: assemble `space-api/` glue files + `KrishiBondhuVision/api/` (minus
`__pycache__`; pass `delete_patterns` so stale `.pyc` are dropped) + the market
dataset (`data/market-prices.json`) into a staging dir →
`HfApi().upload_folder(..., repo_type='space')`. Secrets on the Space:
`ADVISE_API_KEY`, `ADVISE_URL=https://api.groq.com/openai/v1`,
`ADVISE_MODEL=openai/gpt-oss-20b` (hosted LLM), `OPENWEATHER_API_KEY` (live weather),
`ADMIN_TOKEN` (admin RBAC). Changing a secret triggers a rebuild + restart.
Ledger of behaviour: `docs/API_FOR_APP.md` §2.

## Demo Space (the web app's AI backend) — Gradio on free ZeroGPU ✅ VERIFIED 2026-10-16

**https://huggingface.co/spaces/hodoly163/krishibondhu-demo**
(API: `https://hodoly163-krishibondhu-demo.hf.space`)

Source: `space-demo/` (`app.py`, `requirements.txt`, `README.md`, `examples/`).
Verified live: `/predict` (rice blast 0.96 + Groq advice), `/chat` (real reply),
`/market` (graceful fallback). Use this URL for the **Live Demo** submission field.
Secrets live in Space Settings → Secrets (`ADVISE_API_KEY` set; never in code).
Re-push: stage a complete bundle with `scripts/stage-demo-space.py`, then use
`upload_folder` via huggingface_hub so `app.py` and shared router ship together
(`hf upload` 402s on free accounts; git push needs XET for images).

## Frontend → Vercel, powered by the Space (✅ LIVE 2026-10-16)

- **Site:** https://krishibondhu-ai-web.vercel.app (`krishibondhu-ai-web`, root `KrishiBondhuWeb/`)
- Fixes applied via Vercel MCP: `rootDirectory=KrishiBondhuWeb` (was building monorepo root → vite 127),
  `@tanstack/react-start` XSS CVE bump (1.169.2), TanStack alignment (router 1.170.44 / plugin 1.168.46).
- Env: `VITE_BACKEND=space` + `VITE_SPACE_URL=https://hodoly163-krishibondhu-demo.hf.space` (production + preview).
- `KrishiBondhuWeb/src/lib/space-client.ts` (@gradio/client) mirrors `model-api.ts`:
  disease+advice, chat (non-streaming degrade), market table parsing.
- `VITE_BACKEND=space` + `VITE_SPACE_URL` switches the whole site to the Space; default `fastapi` keeps local/ngrok intact.
- Parsers unit-verified; `bun run build` green locally AND clean-room; Vercel deploy READY.
- 2026-10-17 chat-context fix: `space-client.ts` folds live weather/market + recent
  history into the Space message (Space `/chat` takes a single message); Space `app.py`
  chat `max_tokens` 512→1024 + ≤150-word instruction (Bengali answers were cut mid-sentence);
  `VITE_OPENWEATHER_API_KEY` added to Vercel env (was local-only). Verified live with the
  Dhaka guava question in en + bn: uses real 31°C/78% facts, complete 2-day-away plan.
- 2026-10-18 bilingual guidance fix: Space `/predict` now returns 3 outputs
  (summary, advice_en, advice_bn) from ONE LLM call (JSON en/bn, KB fallback); client
  caches both → UI language toggle re-renders instantly, no refetch, no DOM-lang guess.
  Verified live: rice_blast → English + Bengali advice, distinct strings.
- 2026-10-18 ZeroGPU quota fix: visitors get a small daily GPU run quota; when it runs
  out the Space now auto-falls back to CPU (`predict_any` catches the allocation error;
  hidden `predict_cpu` api for probes). Model loads plain (`YOLO(path)`, no init
  `.to("cuda")`) — the virtual-CUDA stub gave garbage CPU detections
  (both examples → "corn rust 0.50"); after the fix CPU matches GPU exactly
  (rice blast 0.96, tomato blight 0.63). `cache_examples=False` stops example-gallery
  views from burning visitor quota. Works for app traffic: ~4-6 s CPU roundtrip incl LLM.
- Vercel MCP is connected (project `krishibondhu-ai-web`); deploys still auto-run on push
  to `main`, and MCP is used for env/inspection work.

## 1. Backend → Hugging Face Spaces (Docker, CPU Basic) — reference only, not usable on a free account

1. huggingface.co → New Space → SDK **Docker**, visibility Public, port **7860**.
2. Push the contents of `KrishiBondhuVision/` (`Dockerfile`, `api/`, `requirements.txt`).
   The 436MB YOLO model is NOT pushed — it auto-downloads from `HF_MODEL_REPO` on
   first use (lazy load; `/health` calls the loader, so the first call waits for the
   weights instead of returning early).
3. Space Settings → Secrets, add:
   | Secret | Value |
   |---|---|
   | `ADVISE_URL` | `https://api.groq.com/openai/v1` |
   | `ADVISE_MODEL` | `openai/gpt-oss-20b` (verified working on Groq) |
   | `ADVISE_API_KEY` | your `gsk_...` key (paste here, nowhere else) |
   | `OPENWEATHER_API_KEY` | your OpenWeather key |
   | `ADMIN_TOKEN` | any long random string (gates `/admin/*`) |
   | `CORS_ORIGINS` | `https://<your-app>.vercel.app` (unset = `*`, which is the live demo's setting) |
4. Verify from public internet: `GET /health` → `ok:true`, then `POST /predict`,
   `POST /chat`, `POST /agent/run`, `GET /market-prices`.

> Free accounts cannot use this Docker path: `request_space_hardware('cpu-basic')` →
> `402 ... Without a PRO subscription, you can't downgrade this Space to cpu-basic`.
> That is why the REST backend ships on ZeroGPU with the private Gradio handshake
> (first section). Steps above are kept as reference only.

## 2. Frontend → Vercel (free hobby) — historical steps (env is now `VITE_BACKEND`/`VITE_SPACE_URL`)

1. Import the repo, root directory `KrishiBondhuWeb/` (`vercel.json` handles the rest).
2. Env vars: `VITE_BACKEND=space` + `VITE_SPACE_URL=https://hodoly163-krishibondhu-demo.hf.space`
   (the old `VITE_MODEL_API_URL` was replaced by this mode switch).
3. Verify: disease upload → advice, chat streams, marketplace loads.

## 3. Keep it warm + submit

- Optional uptime ping: HTTP monitor on the **API Space** `/health` every 10 min. Note it
  loads the model on the first call after a restart, so a 10-min ping also keeps it warm;
  free-tier sleep otherwise means a ~1–2 min cold wake (the UI shows "waking up").
- Record the video on the LIVE url (`docs/YOUTUBE_SCRIPT.md`), publish Figma
  (`docs/FIGMA_PLAN.md`), submit on cloudcampbd.com by Oct 31, 11:59 PM GMT+6.

## Rollback

Anything red → local path still works: `start-dev.bat` (LM Studio `:1234` + ngrok).
Setting `ADVISE_HOSTED=false` forces the legacy LM Studio streaming path.
