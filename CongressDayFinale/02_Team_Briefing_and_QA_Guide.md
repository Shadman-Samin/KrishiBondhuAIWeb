# KrishiBondhu AI — Team Briefing & Technical Q&A Guide

**For:** Team PentaFarmers — Congress Day finale, 26 December 2026, Daffodil International University, Ashulia.
**Purpose:** Everything a team member needs to explain the system in plain English, answer judges honestly, and avoid overclaiming.
**Rule of the day:** *Accuracy over hype.* Every number and claim in this guide was checked against the repository or a live probe on **25–26 December 2026**. If a judge asks about something not here, say what we know, say what we have not verified, and offer to show the code or live endpoint.

> **Not for projection.** Everything here is internal team preparation. Never show `.env` files, API keys, admin tokens, or the Space settings to judges. The base-model IDs in Q&A §10 are for judges who ask technical questions; the product's own identity is always **"KrishiBondhu AI."**

---

## 0. The 30-second explanation (memorise this first)

> "KrishiBondhu AI is a bilingual, evidence-first farm assistant for Bangladesh. A farmer can scan a diseased leaf, see what the weather is doing in their district, check market quotations and a cost calculator, and ask an AI advisor or a tool-using agent for a next step — in Bangla or English. What makes it different is not just that it uses AI; it is that it shows its sources, dates and uncertainty, labels fallback data as fallback, refuses to substitute another crop's price, and tells the farmer when the evidence is not good enough to act on. It is live on the web today, with the vision model and APIs running on Hugging Face Spaces."

**One sentence (if someone only has 5 seconds):** "KrishiBondhu AI is a bilingual farm assistant that shows its work — source, date, and uncertainty — before a farmer acts."

**Three layers to keep straight when explaining:**

| Layer | What it is | How to answer questions about it |
|---|---|---|
| **Farmer layer** | The TanStack Start web app at `krishibondhu-ai-web.vercel.app` | Show it; don't lecture on the stack unless asked |
| **AI layer** | KrishiDrishti-11X vision model, hosted LLMs, retrieval (RAG), bounded agent, guardrails | Explain what each does, what it is *not*, and how it is verified |
| **Trust layer** | Rules, schemas, provenance labels, freshness logic, source badges, "needs review" copy, calculator arithmetic, fail-closed validation | This is the differentiator — know it better than the model details |

---

## 1. The product tour: what exists on each screen

All paths are on `https://krishibondhu-ai-web.vercel.app`. Verified in Playwright on 25–26 Dec 2026. Sidebar order: **Dashboard, Weather, Crop Calendar, Disease Detection, Soil Analysis, Marketplace, AI Advisor, Settings.**

### 1.1 Login and accounts

- **What the judge/you see:** `/login` opens in **Bangla** by default with an email/password form, a Google sign-in button, and **Quick showcase** demo profiles (no credentials needed):
  - `আমন ধান চাষি` — Cumilla · Aman rice · 2 bigha
  - `সবজি চাষি` — Rajshahi · Tomato · 1 acre *(use this one for the finale)*
  - `মিশ্র ফসল চাষি` — Sylhet · Tea & potato · 3 acres
- Clicking a showcase profile logs into `/dashboard`; the top bar shows an `EN`/`বাং` language toggle, theme toggle, notifications icon, search, and the demo user badge.
- **Honest answer:** this is a **login gate + local demo profiles**. The demo profiles and their farm data are stored in the browser; no farmer database is created. Email/password and Google sign-in controls exist (Firebase Auth integration), but the judged demo path is the local showcase profiles. The backend APIs do **not** verify Firebase ID tokens; admin endpoints have their own token. Do not market this as enterprise identity management.

### 1.2 Dashboard — Farm profile and Today's Brief

- **Farm profile panel:** district, optional upazila, land area with acre/bigha unit, irrigation (unknown / rainfed / irrigated / mixed), storage (yes/no/unknown), and active crops with optional planting date and stage (unknown / seedling / vegetative / flowering / fruiting / harvest). Unknown values stay blank — nothing is guessed. Demo scenario buttons exist ("Rice farm · demo", "Vegetable farm · demo", reset profile). Stored browser-local per account.
- **Today's Brief:** at most **three prioritised evidence checks** for the next decision, with a **state** (`needs_review`, `monitor`, `unknown`), a reason, a collapsible **Evidence & limitations** row, and an "Open details" link. It is labelled **demo scenario** when the profile is demo data.
- **The rules are deterministic, not AI** (`KrishiBondhuWeb/src/lib/farm-brief.ts`):
  - Missing district/crop/stage/planting date → an `unknown` item to complete the profile.
  - A saved scan exists → "Review the saved crop observation" (earlier model output; **not** linked to a field or crop in the profile). No scan → "Add an observation if symptoms appear" (note: no scan does not mean healthy).
  - Market: exact crop-name match only. A quote is usable only if it has a **report date**, a **unit**, is **not demo**, **not fallback**, and its age is ≤ 1.5 days (fresh). Otherwise the item says "Verify market evidence before a sale" and "No exact profile-crop quote is available. Enter a separately verified price in the planner if needed." **No other crop's price is ever substituted.***The live Tomato profile had no usable quote, so the brief honestly showed "no exact profile-crop quote".*
  - Weather: OpenWeather current observation for the district reference point; if unavailable, an `unknown` item. No crop-specific disease, irrigation or spray threshold is applied.
  - Sorted by priority and sliced to top 3; priorities are explicitly **not risk scores or treatment instructions** (the UI says so under the cards).
- **Soil summary card:** links to `/dashboard/soil`; reflects the soil service profile if available (sample data; see §1.5).

### 1.3 Disease Detection (`/dashboard/disease`)

- Upload/drag-and-drop a leaf photo, or browse the "Common Diseases in Bangladesh" reference cards (Blast Disease, Late Blight, Bacterial Leaf Blight, Fusarium Wilt, Aphid Infestation, etc.).
- **What happens:** web (`VITE_BACKEND=space`) sends the image to the Gradio demo Space's `POST /predict` via `@gradio/client`. The Space runs **KrishiDrishti-11X** (YOLO11x, 116 classes) and returns a summary string plus English and Bangla advice generated in one LLM call (strict JSON `{"en","bn"}`, with a curated knowledge-base fallback if the LLM reply is invalid or unavailable). The web parses detections from the summary, shows a bounding box on the preview image, a **"Possible model match"** card, a confidence bar labelled **"model confidence"**, and an amber **"Needs review"** block:
  - "A model score is not diagnostic accuracy or a confirmed diagnosis. Check the affected plant with a local agricultural extension officer before treatment."
  - "Detector: KrishiDrishti-11X. This response does not include a model version identifier or calibrated diagnostic accuracy. Banana sigatoka is outside its class coverage."
- **AI guidance:** a short bilingual care note below the result. On the Space path it can come from the LLM (KB-grounded prompt) or the deterministic KB fallback; the text is general guidance, not a prescription. The amber warning always sits above it.
- **Scan history:** saved in this browser (up to 24 scans); can be deleted individually or cleared. Not linked to profile crop/field; saved scans change Today's Brief item 3.
- **Observed:** the supplied `rice_blast.jpg` sample returned **Rice Blast, 96% model confidence** on the live Gradio path and `rice blast` at **0.8961** on the REST Space `/predict`. The filename `tomato_late_blight.jpg` from the Space examples returned **Tomato Early Blight, 63%** in the web UI and an empty detection on the REST Space — use `rice_blast.jpg` for the demo, not the tomato example.
- **Do not say:** "96% accurate", "confirmed diagnosis", or "the model identifies 116 diseases with X% accuracy."

### 1.4 Weather (`/dashboard/weather`)

- Live district weather from **OpenWeather** for **64 districts / 8 divisions** with search, current conditions (temperature, feels-like, humidity, wind, pressure, visibility, clouds, sunrise/sunset), and a **5-day forecast**; plus bilingual advisory text. UI shows retrieval time in Bangladesh time (UTC+6) and a refresh button. In our probe, dashboard showed **Rajshahi 19.63°C, 54% humidity**; the REST forecast endpoint returns live forecast data (Dhaka probe: today 29/18°C, cloudy; Rajshahi forecast rows from 2026-12-26: 18–28°C, cloudy, rain chance 0% from the Agent tool).
- **Data source distinction:** current weather on the web comes from OpenWeather with the web key; the REST API `/api/weather/forecast` (used by the Agent tool and app clients) also calls OpenWeather. The forecast is for the **district reference point**, not a field or plot.
- **Not built / not claimed:** field-level microclimate, hyperlocal nowcasting, satellite rainfall, crop-specific spray or irrigation thresholds, or historical weather analytics.

### 1.5 Soil Analysis (`/dashboard/soil`)

- **What it does:** "Find my area's soil" (browser geolocation sent to the soil API, with the UI note that only upazila name is remembered, not GPS coordinates) or choose an area manually. Uses the REST API Space's area catalogue and soil endpoints (`/api/areas`, `/api/soil/by-location`, `/api/soil/by-area/{id}`, `/api/soil/recommendations`, `/api/soil/resolve-location`).
- **Honest truth:** the soil profiles, thresholds, suitability scores and fertilizer schedules are **UNVERIFIED SAMPLE DATA** (an SRDI/AEZ template; the SoilGrids importer is not proven live). The boundary catalogue is built from OpenStreetMap / OCHA COD-AB administrative boundaries. In our live probe, `/api/soil/by-location?lat=23.8103&lng=90.4125` returned a Dhaka area with profile values **null where unknown**. The UI itself says area information is approximate and tells users to test soil at a government soil resource development institute (SRDI) office.
- **Not a lab test; not a fertilizer prescription.** Say: "The soil screen is an honest area-based advisory shell; agronomic values are sample data awaiting validation."

### 1.6 Crop Calendar (`/dashboard/crop-calendar`)

- Static, bundled crop/season reference: crops, suitable seasons, tasks/stages, optional filter to soil-profile-suitable crops, and `?crop=` deep link. Deterministic, not AI. No live pest or weather alerts.
- **Be honest:** it is general guidance and structured reference, not a personalised planting plan or official extension calendar.

### 1.7 Marketplace / Market Intelligence (`/dashboard/marketplace`)

The live page title is **Market Intelligence** ("Official quotations, genuine history, and farmer-entered economics in one view") followed by the **Community Board** ("Buy & sell with nearby farmers"). Verified live 26 Dec 2026:

- **Latest prices & trends** (collapsible):
  - Live requests go to the REST API Space market v1 endpoints (`/api/v1/market/prices/latest`, `/prices/history`, `/commodities`, `/health`), configured via `VITE_MARKET_API_URL`.
  - Every quotation carries provenance — source, report date, unit, market/location, price type, granularity, freshness state. UI labels observed: **"Dated snapshot / fallback"**, `dataset`, **Report date: 15 May 2026**, price type unknown. **This was not a live DAM quotation on the day we checked.**
  - Freshness rules: demo → `demo`; fallback → `snapshot`; report age ≤ 1.5 days → `fresh`; ≤ 3 days → `delayed`; older → `stale`; missing/unparseable date → `unknown`.
  - Rows are never averaged across markets/grades/units; series are keyed by crop + source + unit + currency + market + district + upazila + grade + price type + granularity + estimated/demo flags. No crop substitution in the farm context banner ("no crop or market substitution is assumed").
  - **Observed price history:** compatible-series only; gaps preserved; no forecast is shown. For the default Chilli · Amtali series the UI said **"Not enough compatible history yet."** Backend `/market-prices/forecast` returns `status:"unevaluated"`, empty points, and a reason: *"No validated forecast/backtest is available. Use observed history and the break-even planner."*
  - **Break-even & net proceeds calculator:** user enters sale quantity (kg), cultivation cost, transport cost, selling/fees, handling/storage, expected loss %, currency/unit, optionally own sale price/unit. Outputs break-even per unit and estimated net proceeds. It inserts **no default yields, costs, losses or hidden assumptions**; the UI says "Estimate only. Quoted price is an observed reference and may not match your sale." Arithmetic is deterministic (`calculateNetProceeds`).
- **Community Board:** "Buy & sell with nearby farmers." Listings are **example/sample fixtures** (e.g., Premium Boro Rice, Fresh Jute Fiber, Organic Mustard Seeds, Looking to Buy Wheat) marked "Sample farmer" / "Sample offer · contact details not provided". Posting listings, saving, and messages stay **in this browser**; not sent to other users. No real marketplace, no payments, no verified users.
- **Backend truth about the market feed:** `api/market.py` scrapes the Department of Agricultural Marketing (DAM) homepage marquee in English (`?L=E`) and Bangla (`?L=B`) by row order with regex and a daily cache. When live data is reachable, history is written to `market_history.json` and the DuckDB observation store; when not, `/market-prices` falls back in order: last-good in-memory → shipped static dataset (`KrishiBondhuWeb/src/data/market-prices.json`, **527 rows, 8 crops, dates 2025-01-15 to 2026-05-15**) → empty list. It never 500s for an empty feed. Our live API health check reported `is_fallback:true`, `freshness:"snapshot"`, `source:"dataset"`, 527 rows, latest 2026-05-15. Upstream dataset methodology, licence and field completeness are **unverified**; DAM marquee rows have no publication date/market/unit/grade/price type (unknown).
- **Not built / not claimed:** live official prices right now, price predictions, futures, yield forecasts, guaranteed buyer offers, real farmer listings, payments, or price alerts.

### 1.8 AI Advisor (`/dashboard/chat`) — Chat and Agent modes

- Left: chat sessions saved in this browser; top-right: district selector (64 districts; default from farm profile); toggle **Chat / Agent**; streaming-style message area; language follows the UI toggle. Agent mode placeholder: "Tell me what to do for your farm…"; Chat placeholder: "Ask about crops, pests, weather…".
- **Chat mode (Gradio Space path in production):**
  - Web folds the last ~6 turns, the selected district's current weather, top-5 market prices and a knowledge-base context into **one message** (`composeMessage` + `buildContext`) and submits it to the Gradio Space's `/chat`; the Space responds with the assistant's reply, which the web renders progressively if Gradio streams partial outputs. (The FastAPI Space separately exposes `POST /chat` and SSE `POST /chat/stream` for API clients; don't claim the Gradio path is a token-level SSE stream.)
  - System prompt rules: identity **"KrishiBondhu AI"** (never reveal underlying model or provider); concise answers; no assumed rice-farmer context; safe general pesticide guidance for garden plants; ≤150-word answers on the Space path; greeting mirroring. The Space uses curated knowledge-base text in its prompts. In the FastAPI path (`/advise`, `/chat`), top-2 passages from the TF-IDF + contextual-chunking RAG store with a light crop→disease→treatment graph boost are injected silently.
  - We verified a real end-to-end chat: *"My tomato leaves have yellow patches and dark spots. What should I do?"* → a structured checklist (early blight vs late blight vs nutrient deficiency vs over-watering) with a follow-up question, in about 8 seconds.
  - Errors are translated into useful copy (e.g., quota exceeded vs service waking); request retry with backoff once before surfacing an error.
  - No LoRA or LLM fine-tuning. No conversation database on our servers — chat history is browser-local.
- **Agent mode (FastAPI Space `/agent/task`, configured via `VITE_AGENT_API_URL`):**
  - A **bounded plan → read → reflect loop**: max **6 distinct tool steps**, max **4 planning rounds**. Reads execute server-side against live services; writes are only *proposed* and returned to the browser as validated actions; the browser applies them to the browser-local farm profile.
  - **Read tools:** `read_farm`, `get_weather` (OpenWeather forecast through the API), `get_market_prices` (exact crop matching against market quotations).
  - **Site actions:** `add_crop`, `update_crop`, `update_profile` (district, upazila, land area/unit, irrigation, storage), `open_page` (weather, marketplace, crop-calendar, disease, soil). Explicit change words are required for mutations; conditional tasks require observed tool facts; ambiguous/unsupported tasks produce a clarification with **no action**.
  - **Validation & undo:** the server whitelists allowed fields, validates districts/dates/units and returns actions only; the web re-validates each action with zod (`parseAgentActions`) before applying. Undo reverts the latest agent result's fields while the chat page stays open (preserving later edits). If the farm changed while the task ran, no actions are applied.
  - **Not supported (fails closed, tells the user):** custom schedules/reminders, deletions, purchases, messaging, arbitrary code, or tools beyond the three read tools.
  - **Verified live (26 Dec 2026):**
    - *"Check district weather and market prices for tomato before selling"* → `response_mode:"tools"`; trace `plan → get_weather → get_market_prices`; reply read Rajshahi forecast (Cloudy, rain chance 0%, 2026-12-26: 18–28°C, etc.) and *"No matching market quotation is available. These are quotations, not buyer offers or predictions of future prices."*
    - *"Update my tomato stage to fruiting"* → proposed action `{"type":"update_crop","cropId":"crop-tomato","patch":{"stage":"fruiting"}}`, reply: *"…ready for your browser; they are not applied yet."*
    - *"Remind me tomorrow at 8am to spray pesticide"* → `clarification`, no task run and no farm change.
  - **Response and trace:** API returns `reply`, `trace`, `actions`, `response_mode` (`tools` / `clarification` / `unavailable`); the UI shows an "Agent activity" card with **Steps and sources**.
  - Hosted Agent mode works live through Vercel's `VITE_AGENT_API_URL` pointing at the API Space. The Gradio demo Space itself does not host `/agent/task`; the web calls the REST Space.
- **Do not say:** "the AI autonomously runs the farm", "it sends reminders", "it learns from your data", "it predicts prices", or "it works without internet".

### 1.9 Settings and mobile

- Settings holds display/account controls (language/theme are also in the top bar). Not a focus of the pitch.
- **Mobile:** layout is responsive; the **Android app** is a separately maintained Flutter project (V1 APK listed in the root README) with on-device Bangla TTS/STT and backend migration toward the API Space in progress. The local `Krsishi-Bondhu-AI-App/` folder is a stale mock-only snapshot — **do not present it as the current app** and do not claim web voice features. The web app has no voice/TTS.

---

## 2. Architecture in plain English

```
Farmer's browser (phone or laptop)
  └─ KrishiBondhu AI web app  — TanStack Start (SSR) + React 19 + Vite + Tailwind v4 + shadcn/Radix
     hosted on Vercel (auto-deploy from GitHub main; rootDir KrishiBondhuWeb)
     farm profile · Today's Brief · scan history · chat sessions · listings  → browser storage
     │
     ├─► Hugging Face Space: hodoly163/krishibondhu-demo  (Gradio app, GPU class)
     │      • /predict : KrishiDrishti-11X YOLO11x (jktk_x.pt, 116 classes)
     │        → summary + EN/BN advice (1 LLM call, strict JSON, KB fallback)
     │        → ZeroGPU first, automatic CPU fallback; weights lazy-loaded from HF
     │      • /chat    : bilingual advisor (KB-grounded system prompt)
     │      • /market  : DAM scrape with fallback
     │      • demo.launch(mcp_server=True) → also an MCP server
     │
     ├─► Hugging Face Space: hodoly163/krishibondhu-api  (REST API, FastAPI on uvicorn :7860;
     │      Gradio runs privately on :7861 only to satisfy ZeroGPU reporting)
     │      • 39 documented paths in live /openapi.json
     │      • native: /predict /advise /chat /chat/stream /agent/run /agent/task /health
     │                /market-prices(+history/forecast/ingest) /admin/stats /admin/audit
     │      • REST v1: /api/v1/market/* (health, commodities, prices/latest, history, compare)
     │                /api/v1/farm/break-even
     │                /api/soil/*, /api/areas
     │      • app-compat for Flutter: /disease/detect /assistant/chat /market/prices
     │                /weather/forecast /satellite/analysis /soil/analyze (+ /api aliases)
     │      • RAG store, TF-IDF + context chunks + graph boost, agent loops
     │
     ├─► OpenWeather API  (current weather on web; forecast via API Space)
     ├─► DAM website scrape → DuckDB observation store / market_history.json → static dataset fallback
     ├─► Hosted LLM providers (Groq primary, OpenRouter backup) via shared api/llm.py router
     └─► Hugging Face Hub (model weights hodoly163/krishibondhu-jktk, 436 MB, lazy download)
```

- **Production backend switch:** Vercel builds with `VITE_BACKEND=space`, so detection, advice and chat use the Gradio demo Space. Market intelligence, soil and Agent mode call the REST API Space through `VITE_MARKET_API_URL`, `VITE_SOIL_API_URL`, `VITE_AGENT_API_URL` (set in Vercel; no absolute backend URLs are hard-coded in the frontend). Local development can use `VITE_BACKEND=fastapi` with the FastAPI server on `:8000` and Vite proxy.
- **Shared LLM router (`api/llm.py`, used by both Spaces):** OpenAI-compatible endpoint(s), configured with `ADVISE_PROVIDERS=primary,openrouter`, strategy `round_robin` (alternatives: failover), per-provider cooldowns that honour `Retry-After`; redirects are blocked so bearer keys never get forwarded to another URL. In our local dev docs the primary is LM Studio; hosted uses Groq primary `openai/gpt-oss-20b` and an OpenRouter `openai/gpt-oss-20b` backup.*(Model/provider names are internal; never surface them in the farmer UI.)* `llama-3.3-70b-versatile` is **not** usable on Groq's free tier (403) — do not promise it.
- **39 routes:** the live API Space OpenAPI document lists 39 paths. Not all are used by the web; some are app-compat wrappers, admin, ingest or roadmap stubs (satellite and soil analyze are stubs). Saying "39 documented API routes" is true; "39 working production features" is **not** — don't say that.

---

## 3. Implemented vs partial vs planned — the honest ledger

**Status key**
- ✅ **Live-verified** — observed working end-to-end on the production URL or live API Space on 25–26 Dec 2026.
- 🟡 **Live, but data is fallback/sample** — code path works, data quality is explicitly limited and labelled in the UI.
- 🧪 **In repo / local only** — works in the checkout or tests but not part of the currently deployed public demo; do not present as live.
- 🗺️ **Planned / roadmap** — not built; can be described only as future direction.
- ❌ **Not supported** — agent/platform explicitly refuses.

| Capability | Status | Notes for judges |
|---|---|---|
| Bilingual web app (EN/BN), responsive | ✅ | Verified; language toggle in top bar; default Bangla at `/login` |
| Showcase profiles & browser-local demo data | ✅ | No credentials on stage; browser storage per uid |
| Today's Brief deterministic evidence checks | ✅ | 3 prioritised items; not risk scores; verified with Rajshahi Tomato profile |
| Rice-leaf scan via KrishiDrishti-11X + EN/BN advice | ✅ | Verified live with `rice_blast.jpg` (96% web; 0.8961 API); "Needs review" always shown |
| Model evaluation metrics | ✅ (evidence) | 22/36 = 61.1% top-1 on a 36-image web-sourced test set at conf 0.25; checkpoint val mAP50 0.699; **not** field accuracy |
| Weather — current + 5-day forecast, 64 districts | ✅ | OpenWeather live; district reference point only |
| Chat advisor (Gradio Space, KB-grounded) | ✅ | Live reply verified; error copy for quota/wake |
| Agent mode `/agent/task` via REST Space | ✅ | Live web UI + direct API probes verified 26 Dec; bounded 6 steps / 4 rounds; edits proposed, browser applies + undo |
| Marketplace v1 API: quotation provenance, freshness, series | ✅ | Endpoint live; label "Dated snapshot / fallback" |
| Market quotations content | 🟡 | Currently 527-row reference dataset, report date 15 May 2026, `is_fallback:true`; DAM scrape code exists, live data not available in probe |
| Observed price history chart | 🟡 | UI exists, uses compatible series only; default series showed "Not enough compatible history yet" |
| Break-even & net proceeds calculator | ✅ | Live in Marketplace; deterministic user-input arithmetic; no hidden assumptions |
| Price/commodity forecast | ❌ / 🗺️ | `/market-prices/forecast` returns `status:"unevaluated"`; no validated forecast/backtest. UI deliberately shows no forecast |
| Community board | 🟡 | Works, but listings are sample fixtures; posts/messages are browser-local only; no real users or contact exchange |
| Soil area lookup + sample advisory | 🟡 | API live-returns areas/profiles, but agronomy is UNVERIFIED SAMPLE DATA; unknown values are null; not a lab test |
| Crop calendar | ✅ (static) | Bundled crop/season data; deterministic; not personalised to live weather |
| RAG (TF-IDF contextual chunks + graph boost) | ✅ (REST API path) | Injected into FastAPI `/advise` + `/chat`, and used by the `/agent/run` loop; optional Chroma/Kuzu with lexical/dict fallback. **Not** used by the web's Gradio chat/predict path, which uses curated KB strings. Do not claim neural embeddings/vector DB |
| Provider router (round-robin/failover, cooldowns) | ✅ (replies verified; failover not separately probed) | In both Spaces per deploy docs (10 Dec). Live `/chat` and Agent replies succeeded 26 Dec through the deployed router; provider failover itself was not separately probed — avoid latency/quota claims. Keys live in Space Secrets only |
| Scanner guardrails (confidence ≠ accuracy, coverage gap) | ✅ | "Needs review" block on result; banana sigatoka excluded from coverage; no calibrated diagnostic accuracy claimed |
| Admin stats/audit + token RBAC | ✅ (docs/live earlier) | `/admin/*` return 403 without `X-Admin-Token`, 200 with it; do not demo without a reason; never show the token |
| Rate limiting on AI endpoints | ✅ | 30/min per IP on `/predict /chat /chat/stream /agent/run` per server config; not a DDoS guarantee |
| MCP | ✅ separate integration | Gradio Space launches with `mcp_server=True`; standalone `mcp-server/` exposes market tools over Stdio + SSE |
| Android app (Flutter, Bangla on-device TTS/STT) | separate product | Independently maintained repo, APK V1; not in the 3-min web demo |
| Satellite analysis routes | ❌ stub | `/satellite/analysis` and `/api/satellite/analysis` carry a `_note` stub; no satellite analytics product |
| Custom reminders, schedules, deletions, purchases, messaging in Agent | ❌ | Explicitly clarified as unsupported; no action taken |
| Enterprise auth / RBAC for farmer APIs | ❌ | Login is a gate + browser-local demo accounts on web; admin token separate; API doesn't verify Firebase tokens |
| Payment/monetisation, real farmer traction, partners | 🗺️ hypothesis | No users, revenue, MOUs, pilots or adoption to claim. B2B2C licensing to input dealers/cooperatives/programmes is a plan to validate |

**⚠️ Uncommitted local edits in the working tree (not part of the deployed app):** `KrishiBondhuWeb/src/routes/dashboard/marketplace.tsx`, `src/lib/market-intelligence.ts`, `tests/market-intelligence.test.ts`, `KrishiBondhuWeb/README.md`, `docs/PORTAL_SUBMISSION.md`, `docs/SUBMISSION_NOTES.md` contain local changes (e.g., a grouped commodity-quotation card layout) that were not committed or deployed at the time of verification. **Do not describe those local-only changes as live.** The deployed Marketplace does contain the Latest prices, observed history, break-even calculator and community board verified above.

---

## 4. The AI stack in plain English

### 4.1 KrishiDrishti-11X — the vision model

- **What it is:** an Ultralytics **YOLO11x** object detector fine-tuned for plant disease detection. File `jktk_x.pt` on HF repo `hodoly163/krishibondhu-jktk` (~436 MB), lazy-downloaded at startup if missing (or via `hf_hub_download` fallback). **116 classes**. Code licence of Ultralytics is AGPL-3.0; the HF model card was corrected to AGPL-3.0 (an earlier Apache-2.0 label was wrong). Our application code is our own.
- **Verified provenance from checkpoint metadata:** trained in Google Colab, 100 epochs, batch 64, imgsz 640, AdamW lr0 0.001, AMP, mosaic 0.2, mixup 0.2, copy-paste 0.2, RandAugment; resumed from a team May run; finished 2026-05-01. **89-class** public plant-disease base (classes 0–88) + **27 Roboflow Universe classes** (`terratrendtest/planttest`, classes 89–115). Final validation dashboard: **mAP50 0.699, mAP50-95 0.686, precision 0.635, recall 0.682**.
- **Inference settings:** `conf=0.25`, `imgsz=640`, plain `YOLO(model_path)` load. Do **not** reintroduce `.to("cuda")` on the ZeroGPU path (it caused garbage CPU output in an earlier incident; plain load matches GPU output after fix).
- **Serving:** Gradio demo Space wraps prediction with `@spaces.GPU(duration=30)` and falls back to a CPU implementation on quota/GPU errors (`predict_any` tries GPU → `predict_cpu`); the REST API Space proxies the model with a GPU function that also CPU-emulates. ZeroGPU is a free-tier resource and can be exhausted — when it is, error copy explains quota/wake and the UI can retry. `cache_examples=False` to prevent stale cached outputs.
- **Measured quality — say it exactly:** test set of 37 web-sourced images, 36 evaluable (`banana_sigatoka_1.jpg` excluded because the model has no sigatoka class); **image-level top-1 accuracy 22/36 = 61.1%** at `conf=0.25`. Small, hard, corn-heavy set (36.4%). **Not field accuracy, not mAP, not diagnostic accuracy.** The old landing-page "95% accuracy" claim was removed for this reason. Known coverage gap: banana sigatoka. Unknowns: real field conditions, Bangladeshi farmer phone photos, class-wise calibration.
- **Why the confidence bar is not accuracy:** YOLO confidence is the detector's score for that class/box. It is not calibrated to the probability that a plant pathologist would confirm the diagnosis, and the UI explicitly says so.
- **Do not say:** "our model is 96% accurate" (even when the confidence bar reads 96% — that is a score for one image, not accuracy), "field-validated", "we fine-tuned for every crop in Bangladesh", or "it replaces a plant pathologist."

### 4.2 Hosted bilingual LLMs and the provider router

- **Where LLMs are used:** (a) Gradio `/predict` — generating EN/BN advice from the detection and KB string in strict JSON; (b) Gradio `/chat` and FastAPI `/chat` — bilingual advisory chat; (c) FastAPI `/advise` — structured advice from detections; (d) `/agent/run` and `/agent/task` — agent planning and drafting. The deterministic checks (Today's Brief, freshness, break-even, schemas) are not LLM work.
- **Router:** `api/llm.py` is shared by both Spaces. Each provider is defined by name/URL/model/key in Space Secrets (`ADVISE_*`, optional named backups `ADVISE_<NAME>_*`). Strategies: `round_robin` (current hosted setting; spreads requests) or `failover` (prefers list order). Failed providers enter a cooldown (default 60 s, honours `Retry-After`); each request tries each available provider once. For streaming, fallback happens only before visible text. Redirects are not followed, so credentials never leak to a redirected host.
- **Hosted configuration per deploy log:** Groq primary `openai/gpt-oss-20b`, OpenRouter `openai/gpt-oss-20b` backup, both Spaces rebuilt; functional probes after the rebuild were marked pending in the deploy log. We did verify live chat and Agent replies on 26 Dec 2026, but do not quote latency/cost numbers or "provider A handled N% of traffic."
- **Adaptation:** **no LLM fine-tuning / no LoRA**. Behaviour comes from system prompts, output contracts (strict JSON where needed) and curated knowledge strings/RAG. The vision detector *was* fine-tuned (YOLO11x); the LLM was not. If a judge asks "did you train your own LLM?" the honest answer is "No — we adapted capable hosted models with strict prompts, knowledge grounding, routing and verification; our original ML work is the fine-tuned vision model and the retrieval/agent system around the LLM."
- **Local dev:** LM Studio on `:1234` with a local model (documented for dev); LM Studio must be running for local AI features. Not part of the hosted demo.
- **Identity & guardrails:** prompts require the assistant to identify only as "KrishiBondhu AI," never disclose base model/provider/company, keep answers concise (≤150 words on the Space chat path, max_tokens 1024 for `/predict` JSON), not assume every farmer grows rice, and give safe general guidance. Prompt rules are not a proof — the team should test for leaks rather than claim "unbreakable." Do not mention the developer easter egg unless directly relevant and appropriate; it is not part of the pitch.

### 4.3 Retrieval (RAG) — what it is and isn't

- `api/rag/store.py`: lexical **TF-IDF cosine** retrieval over a curated agronomy seed knowledge base, with **semantic/contextual chunking**: variable-length chunks with a context prefix (e.g., rice blast context, late blight context, general hygiene). Optional **Chroma** collection stores lexical TF-IDF vectors (the code comment says explicitly: *not learned embeddings*). Optional **Kuzu** embedded graph (`api/graph.py`) seeds `Crop → Disease → Treatment` relationships; if Kuzu is unavailable it falls back to an in-memory dictionary. The graph gives a light multi-hop boost to passages for the detected crop/disease.
- **Where it runs:** injected silently (top-2 passages) into FastAPI `/advise` and `/chat`; also used by the `/agent/run` loop (`intent → retrieve → advise → verify`, with optional LangGraph StateGraph and a procedural fallback; returns the node trace).
- **What we do NOT claim:** neural embeddings, a production vector database at scale, a trained knowledge graph / GNN, or that RAG makes answers always correct. **The web's Gradio Space chat and predict-advice path do not run this RAG module** — they use curated KB strings in the prompt plus the KB fallback. If asked "which path does the live demo use?" answer precisely.
- **Why this design:** lexical retrieval is transparent, deterministic, cheap and has no embedding-service dependency; the corpus is small and curated. Scaling to thousands of documents would need a proper evaluation of retrieval quality and likely better indexing.

### 4.4 The agents — two different things with similar names

| | `/agent/run` (FastAPI) | `/agent/task` (used by the web Agent mode) |
|---|---|---|
| Input | detections / top disease/advice request | user message + language + farm snapshot + recent history |
| Pattern | bounded `intent → retrieve → advise → verify` loop | bounded `plan → read tools → reflect` loop |
| Limits | one retrieve + one verify pass | ≤6 distinct tool steps, ≤4 planning rounds |
| Tools | RAG retrieval + verifier | `read_farm`, `get_weather`, `get_market_prices`; actions `add_crop`, `update_crop`, `update_profile`, `open_page` |
| Output | advice + node trace | `reply`, `trace`, `actions`, `response_mode` |
| Live verified? | Code/tests in repo; not the judged path | **Yes — web UI and direct API**, 26 Dec 2026 |

- **Plan validation (`site.py`):** the planner LLM must output strict JSON. Steps are checked against an allow-list; unknown tools/fields fail; change requests must contain an explicit change intent and not be negated/hypothetical; conditional tasks are rejected unless observed tool facts support them; district names must resolve to one of the 64 districts; planting dates must be valid ISO dates; profile fields are whitelisted; crop IDs must exist in the supplied farm snapshot. On any validation failure the loop retries/fails closed with `clarification` or `unavailable`.
- **Truthfulness of tool facts:** the final reply is composed from observed tool outputs plus validated actions; the trace shows plan/read nodes. Weather and market facts came from live tools in our probe; the model does not invent those values in a tool run. (That is a property we verified for the flows we tested — not a mathematical guarantee for every possible utterance.)
- **Site actions are not server-side mutations.** The server has no farmer account database. It returns proposed actions; the browser validates them (`agent-actions.ts`) and applies them to the local profile. Undo works for the latest agent result while the chat page stays open; undo will not overwrite fields edited later. If the farm changes during a run, actions are discarded.
- **Verifier (`api/agent/loop.py` evidence checks / `docs/agent-mode.md`):** normalizes Bangla/English numerals and checks numbers, dates, units and consistency between an answer and the evidence summary; if the LLM is unavailable it can return a deterministic evidence summary labelled as such. It checks *consistency*, not ground-truth correctness. Do not call it a "fact-checking AI."

### 4.5 Deterministic guardrails (the trust layer)

| Guardrail | What it does | Where |
|---|---|---|
| Today's Brief rules | Fixed priority/state logic; unknowns explicit; no crop substitution; quote usable only if exact crop + report date + unit + fresh state | `farm-brief.ts` |
| Market freshness | Demo → snapshot → fresh/delayed/stale/unknown based on report age; provenance badges | `market-intelligence.ts`, marketplace UI |
| Compatible history | Only chart/compare rows sharing crop/source/unit/currency/market/grade/price-type etc.; no averages across series; gaps preserved; no forecast | `market-intelligence.ts`, market API |
| Break-even math | Decimal arithmetic using only user inputs; no hidden yields/costs/losses; estimate caveat | `marketplace.tsx`, `api/finance.py` |
| Quote/advice JSON contracts | Advice must be valid JSON `{"en","bn"}`; invalid → deterministic KB fallback; Agent plan strict JSON validated on server | `space-demo/app.py`, `api/server.py`, `api/agent/site.py` |
| Zod validation in the browser | Parses model API responses and agent actions before display/apply; rejects malformed/unknown actions | `lib/model-api.ts`, `lib/agent-actions.ts` |
| No-substitution matching | Agent market read only reports quotations matching the requested crop; missing → "No matching market quotation is available" | `api/agent/loop.py`, `site.py` |
| Fail-closed/unsupported | Unknown tools, fields, districts, dates, crop IDs, ambiguous/conditional requests → clarification/no action; reminders etc. refused | `api/agent/site.py` |
| Scan warning | Persistent "Needs review" panel: confidence ≠ diagnostic accuracy; extension officer; sigatoka coverage gap | `routes/dashboard/disease.tsx` |
| Error copy | Translates provider quota vs Space wake vs network failures into actionable bilingual messages, with one retry | `space-client.ts`, `chat-errors.ts` |

---

## 5. Data sources, provenance and what each can/can't support

| Data | Source | Verified status | Limits you must state |
|---|---|---|---|
| Crop-disease model | Trained on merged 89-class public base + 27 Roboflow classes; weights on HF | Live `jktk_x.pt`, 116 classes | 61.1% top-1 on 36 web images; not field accuracy; sigatoka gap; confidence ≠ accuracy |
| Market quotations | DAM homepage scrape (EN/BN marquee) → DuckDB/JSON history; shipped static dataset fallback (527 rows, 8 crops, 15 Jan 2025–15 May 2026) | API live; **fallback dataset active** in probes | Query returns **"Dated snapshot / fallback"** (report date 15 May 2026); no publication date/market/unit/grade/price-type from DAM marquee; dataset methodology/licence unverified; not official advice |
| Price history & forecast | Compatible-series history from observation store / history file; forecast returns `unevaluated` | History endpoint live (empty for default series); forecast honestly unevaluated | No price forecast, no validated backtest, no guarantee of enough history |
| Weather | OpenWeather current + 5-day forecast for 64 district reference points | Live (dashboard 19.63°C/54% Rajshahi; forecast API live) | District reference point; not field microclimate; no crop thresholds |
| Soil & areas | Bundled administrative boundaries (OSM / OCHA COD-AB), sample soil profiles/rules/fertilizer schedules | API live: areas, by-location, etc. | **UNVERIFIED SAMPLE DATA**; nulls where unknown; not a lab test or prescription; SoilGrids importer not proven live |
| Community board | Static sample listing fixtures + browser-local posts/saves/messages | UI live | Sample data; no real farmers, no transmission to others, no contact exchange, no payments |
| Crop calendar | Bundled crop/season reference data | Static, live UI | General reference; not live-alert-driven or a personalised plan |
| Crop & symptom reference cards | Curated in-app content (KrishiBondhu KB) | Static, live UI | "Publication source is not recorded for this entry" per UI; not a diagnosis or prescription |
| RAG knowledge base | Small curated seed docs + graph triples in repo | Code/test verified | Not a comprehensive agronomy corpus; lexical retrieval; RAG on FastAPI path only |
| Location / maps | OSM/OCHA boundaries; optional browser geolocation with area-only note | API live | Upazila-level approximation; no parcel-level advice |
| Model weights | HF Hub `hodoly163/krishibondhu-jktk` | Public model card | AGPL-3.0 for Ultralytics components; review before commercial redistribution |
| Users / payments | None | — | No real users, revenue, partners, or personal data at scale; all present data is demo/sample |

---

## 6. Live deployment and verification log (25–26 Dec 2026)

**Production**
- Web: `https://krishibondhu-ai-web.vercel.app` (login `/login`) — Vercel project `krishibondhu-ai-web`, auto-deploys from GitHub `main` (`Shadman-Samin/KrishiBondhuAIWeb`). Latest commit at check: `ae15537` (20 Dec 2026).
- Demo Space (Gradio): `https://hodoly163-krishibondhu-demo.hf.space` — `/health` and `/predict` via web; live.
- REST API Space (FastAPI): `https://hodoly163-krishibondhu-api.hf.space` — `/health`, `/openapi.json` (39 paths), `/api/v1/market/*`, `/api/soil/*`, `/agent/task`, `/chat`, etc.; live.
- Both Spaces use `jktk_x.pt` (116 classes) and share `api/llm.py` provider routing. Deploy record (docs/DEPLOY.md, 10 Dec): Demo Space revision `8d3c9409…`, API Space revision `f03450de…`; functional probes for the provider router after rebuild marked pending — avoid latency/quota claims.

**Live probes actually run (26 Dec 2026, before writing this guide)**
| Probe | Result |
|---|---|
| `GET /health` (API Space) | `{"ok":true,"model":"jktk_x.pt","classes":116}` |
| `GET /openapi.json` (API Space) | 39 paths incl. `/api/v1/farm/break-even`, `/api/v1/market/*`, `/api/soil/*`, `/agent/task` |
| `GET /api/v1/market/health` | 200; rows 527; `source:"dataset"`, `freshness:"snapshot"`, `is_fallback:true`, `latest 2026-05-15`, BDT/kg |
| `GET /api/weather/forecast?district=Dhaka` | 200; live forecast (today 29/18°C, Cloudy, rain 0%, daily rows incl. 2026-12-26) |
| `GET /api/soil/by-location?lat=23.8103&lng=90.4125` | 200; Dhaka North City Corporation area; profile values null where unknown |
| `POST /predict` API Space with `rice_blast.jpg` | 200; `{"class":"rice blast","conf":0.8961}` |
| `POST /predict` API Space with `tomato_late_blight.jpg`; `eval/corn_rust__01.jpg` | Empty detections; `lettuce downy mildew 0.7531` (mismatch to filename) — shows the model's limits; use `rice_blast.jpg` on stage |
| Web: showcase login → dashboard EN → Today's Brief | Loaded with 3 evidence items; Rajshahi 19.63°C, 54%; no exact tomato quote; no saved scan (screenshot 01) |
| Web: upload `rice_blast.jpg` on Disease Detection | **Rice Blast, 96% model confidence**, Needs-review block, AI guidance (screenshot 02) |
| Web: Marketplace expanded | **Dated snapshot / fallback**; dataset; report 15 May 2026; "Not enough compatible history yet."; break-even calculator present; community fixture listings (screenshots 04, 08) |
| Web: AI Advisor Chat | Real reply to tomato yellow-patches question in ~8s (screenshot 05) |
| Web: AI Advisor Agent prompt | Weather + "No matching market quotation is available"; Agent activity (screenshot 03) |
| `POST /agent/task` (same prompt) | 200 in ~2s; trace `plan → get_weather → get_market_prices`; Rajshahi forecast Cloudy, rain 0%, 2026-12-26: 18–28°C; no matching quote |
| `POST /agent/task` "Update my tomato stage to fruiting" | 200; proposed `update_crop` stage fruiting; not applied server-side |
| `POST /agent/task` "Remind me tomorrow at 8am to spray pesticide" | 200; `clarification`, no task run, no farm change |
| `GET /market-prices/forecast?crop=Tomato&days=7` | 200; points `[]`, `model:null`, `status:"unevaluated"`, reason "No validated forecast/backtest is available." |
| `GET /api/v1/market/prices/history?commodity=Tomato&days=30` | Data `[]`; meta freshness "unavailable"; message "No market observation is available." |
| Lead capture/email endpoints, payments, real user records | None observed / not implemented |

**Raw captures** are saved in `screenshots/` beside this guide; the 3-minute script references them. Full test inventory in the checkout: **143 Python test functions** (under `KrishiBondhuVision/api`, `api/agent`, `scripts`) and **87 Bun web test cases** (`KrishiBondhuWeb/tests`). Those are static counts, not a claim that all pass on the venue laptop — if a judge asks "do tests pass?", say what you have actually run and offer to run them. Do not quote the portal's 425/425 completion score as a judge award; those are submission-form completion points.

---

## 7. Privacy, safety, and security — straight answers

- **Where does farm data live?** Farm profile, demo account, crop/chat sessions, saved scans and community-board posts are stored in the browser (`localStorage`/IndexedDB keyed by account). There is no server-side farmer profile database in this deployment.
- **What leaves the device?** The scan image goes to the Hugging Face Gradio/API Spaces for inference; chat/agent messages and the selected context (district weather, top-5 market prices, farm snapshot for Agent mode) go to the Spaces and then to the hosted LLM provider; latitude/longitude goes to the soil API for area lookup; weather queries go to OpenWeather; the API Space keeps operational counters and a bounded audit ring (admin-token gated). Never claim "no data leaves the browser."
- **API auth:** farmer endpoints are public and do **not** verify Firebase tokens. Protection is rate limits on the four heavy AI endpoints (30/min/IP per server code), CORS configuration (default `*` on the live Space per docs), input validation, and size limits. Admin endpoints require `X-Admin-Token`; without it they return 403. This is a demo/prototype security posture, not an audited enterprise platform.
- **Secrets:** API keys and admin tokens are in Space Secrets / server env only. Nothing sensitive is in the repo or frontend bundle. Do not paste `.env`, tokens, or Space settings in front of judges, and do not read values aloud.
- **Prompt safety:** the Agent has no shell/code tool, no payment/order capability and no arbitrary HTTP fetch; actions are whitelisted and validated in the browser before applying; unsupported requests fail closed. Still, do not claim it is immune to prompt injection — call it "bounded by validated tools and client-side checks."
- **Pesticide/agronomy safety:** results and advice are framed as information needing local confirmation; the UI directs users to a local agricultural extension officer and to follow approved product labels. Logos/chemical names in the KB are examples, not prescriptions. The break-even tool is an estimate, not financial advice.
- **AI usage disclosure (competition code of conduct):** disclose honestly that the team used AI coding agents/tools in development under human direction. The team owns the design, verification, and every spoken claim, and can explain the system. Do not say "we wrote every line by hand" and do not hide AI assistance. (The repo docs also record this AI-DLC process.)
- **Data licences:** OSM/OCHA boundaries and third-party datasets have their own terms; the shipped market dataset's licence is unverified; Ultralytics components are AGPL-3.0. If asked about commercial use, say licence and dataset provenance review is part of the pilot plan.

---

## 8. Known limitations & failure modes (say them before judges find them)

1. **Vision generalisation is unproven in the field.** 61.1% top-1 on 36 hard web images; the model is confident-sounding even when wrong (we observed a tomato sample labelled Early Blight and a corn-rust image labelled lettuce downy mildew). The UI insists on local confirmation.
2. **Market feed is not live official data right now.** Currently a dated snapshot/fallback with unknown upstream methodology, shown as such. DAM parsing is inherently fragile (homepage marquee, row-order matching, no publication metadata).
3. **Weather is point forecast for a district, not a farm.** No crop-stage water balance or disease-risk model yet.
4. **Soil agronomy is sample data.** The service architecture is real; the numbers are a placeholder awaiting SRDI/AEZ datasets and validation.
5. **No price or yield forecast.** The endpoint explicitly refuses (`unevaluated`); forecast claims are roadmap.
6. **Agent scope is narrow on purpose.** Read three tools, propose crop/profile edits, open pages; it cannot schedule reminders, message buyers, buy inputs, delete anything, or run custom tools. It also depends on a reachable LLM provider and API Space.
7. **Cold starts and quota.** Free-tier ZeroGPU Spaces sleep and have daily GPU quotas; cold wake can take a minute or two; GPU limit errors trigger CPU fallback (slower) or user-facing messages. Rehearse on venue network; pre-warm.
8. **Hosted LLM reliability/cost.** Free provider tiers can rate-limit; the router helps with failover but cannot guarantee uptime or latency. No unit economics have been validated. The demo runs on free/low-cost tiers; two ZeroGPU Spaces is the free-tier max (both slots used).
9. **Community board is not a live marketplace.** Sample listings only; browser-local posts/messages; no user verification, escrow, or money movement.
10. **Web/API auth is demo-grade; RAG is lexical; LLM is not fine-tuned; responses can still be wrong.** Guardrails reduce and label errors; they do not eliminate them.
11. **Deck/demo depends on network.** Use the pre-verified screenshots and Appendix C if the venue network fails; never pretend fallback is live.

---

## 9. Rubric-aligned talking points (30 seconds each, not memorised verbatim)

Use these if judges ask "why should this win?" or during Q&A.

| Rubric area | Our honest strength | Proof / where to point |
|---|---|---|
| **Innovation 20%** | Evidence-first design: every claim has source/date/uncertainty; "unknown" and fallback are first-class states; Agent reads tools before answering and refuses when data is missing | Today's Brief; "Dated snapshot / fallback"; "No matching market quotation"; "Needs review" |
| **Technical Excellence & Architecture 20%** | Real end-to-end system: 116-class YOLO11x on ZeroGPU→CPU, dual-provider LLM router, Gradio + FastAPI Spaces, 39 API routes, bounded validated agent, RAG + graph boost on API path, browser-local state, deterministic guardrails | Live OpenAPI; `/agent/task` trace; code files listed below |
| **Business Value & Commercial Viability 20%** | Clear buyer and value hypothesis (B2B2C licensing to input dealers, cooperatives, development programmes); free/low-cost farmer access by design; break-even tool helps the farmer work out their own economics. **State that revenue, pricing, adoption and unit economics are unvalidated and pilots are planned** | Do not invent market size or TAM numbers unless sourced; no traction claims |
| **Global Scalability & Real-World Impact 20%** | Built for 64 districts, EN/BN, install-free web app (no app store needed); architecture is language/locale-portable; 3-minute demo shows real tasks: diagnose a leaf, check weather, check market, get a grounded next step | Live URL; 64-district weather; knowledge base/crop coverage growth is roadmap |
| **Responsible AI, Data Sovereignty & Presentation 20%** | Honest evaluation published (61.1%), explicit non-diagnosis warning, no crop-price substitution, calibrated confidence warning, unknowns left blank, demo data labelled, no personal server-side DB, token-gated admin, AI-assistance disclosed | `docs/EVAL_RESULTS.md`, UI warning blocks, this guide |
| **Presentation 10%** | Tight 3:00 live demo following problem → solution → demo → AI → impact; a single memorable thesis ("it shows its work"); rehearsed fallbacks | Script `01_Presentation_Script_3min.md`; deck slides 1–6 |

---

## 10. Judge Q&A — 38 likely questions with concise answers

Answers are written to be spoken in 20–40 seconds. The bracketed "if pushed" notes add technical depth.

### A. Problem, product and differentiation

**Q1. What problem are you solving?**
A Bangladeshi farmer with a crop problem has to juggle separate, disconnected tools: disease identification, weather, market prices, and general advice. Each answer arrives without context or confidence. Our product connects them into one evidence-first workflow, in Bangla and English, so a farmer sees what is known, what is unknown, and why a next step is being suggested.

**Q2. Isn't this just ChatGPT with a fancy UI?**
No. A generic chatbot has no live district weather tool, no market quotation service with provenance labels, no fine-tuned 116-class crop-disease detector, no deterministic Today's Brief, no break-even calculator, and no validated, bounded farm-edit actions with undo. The LLM is one component; the product is the tool layer and the trust layer around it. We also do not claim the LLM is always right — we validate its output and show uncertainty.

**Q3. How is it different from existing agri apps or Google Lens?**
We are not claiming better raw disease accuracy. The difference is visible provenance and decision support: the result is labelled "Needs review, not a confirmed diagnosis," market data shows its source and report date and refuses crop substitution, unknown farm details stay blank, and the Agent reads live tools before answering. That is the trust gap we are targeting.

**Q4. Who is the customer?**
The user is a Bangladeshi smallholder/tenant farmer reached through institutions: agri-input dealers, farmer cooperatives/FPOs, and development programmes. The B2B2C licensing model is a hypothesis to validate; we have no signed partners or revenue yet.

**Q5. What is genuinely novel here?**
Not a new model architecture. The original contribution is the connected evidence-first product design and the bounded agent workflow built around local data: prioritising evidence checks rather than "risk scores", explicit fallback labels, tool-reading agent with fail-closed actions, and bilingual farmer UX.

### B. The live demo and features

**Q6. Walk me through what the demo actually does.**
Showcase login to a browser-local demo Tomato farm in Rajshahi → Today's Brief shows three prioritised evidence checks (market quote missing for tomato, live district weather, no scan yet) → upload a leaf image → KrishiDrishti-11X returns Rice Blast with confidence and a "Needs review" warning plus bilingual guidance → AI Advisor in Agent mode reads the live Rajshahi forecast and market quotations, answers "No matching market quotation is available" instead of substituting another crop, and lists its steps. Farm edits are proposed by the Agent and validated/applied in the browser.

**Q7. Was the scan result real-time?**
Yes, on the live web app, which calls the Hugging Face Gradio Space. For `rice_blast.jpg` we observed Rice Blast at 96% model confidence on the web (Gradio path) and 0.8961 via the REST Space's `/predict`. Confidence is not accuracy. If a judge asks for exact numbers, note GPU/CPU paths can differ slightly and read them from the screen.

**Q8. Why did you say 61.1%? That sounds low.**
Because it is the honest measured number on our test: 36 web-sourced images, 22 correct top-1 at confidence 0.25, after excluding banana sigatoka because the model lacks that class. The training validation mAP50 is 0.699 on the checkpoint dashboard. It is not field accuracy, and we removed an old "95% accuracy" claim. Field validation on farmer-photographed images is planned before any accuracy claim.

**Q9. Why does the app show a "No exact profile-crop quote" message?**
Because on our live probe no tomato quotation with a usable date/unit matched the profile crop, and our rule is never to substitute another crop's price. Showing a chili price as "tomato" would be misleading. The Today's Brief and Agent both report the gap explicitly rather than filling it.

**Q10. Is the market data live?**
Not right now. The market API is live, but during our probes it served the shipped dated reference dataset and labelled it "Dated snapshot / fallback" with report date 15 May 2026, source `dataset`, and price type unknown. The DAM scrape pipeline exists with observed-history storage, but I will not claim today's price is live. The UI makes this distinction visible.

**Q11. Why don't you show a price forecast?**
Because we do not have a validated forecast or backtest. Our forecast endpoint returns `status: "unevaluated"` and the UI shows observed, compatible history only — and if there isn't enough, it says "Not enough compatible history yet." We would rather show nothing than invent a prediction.

**Q12. What does the break-even calculator do?**
It computes break-even price per unit and estimated net proceeds from only the inputs the farmer enters — sale quantity, cultivation, transport, selling fees, handling/storage, expected loss, and optionally own price/unit. No hidden yield or cost assumptions. It is labelled an estimate; a published quotation may not match the actual sale.

**Q13. What about the "Community Board" — is that a real marketplace?**
No. It is a working browser-local prototype with sample listings clearly labelled "Sample farmer" and "Sample offer · contact details not provided." Posts and messages stay in that browser. We are not claiming real users, transactions or payments.

**Q14. Tell me about the soil page.**
It is location-based (geolocation or manual area selection) and calls live soil/area endpoints. The data is explicitly sample agronomy, not a soil test: values are null where unknown and the UI directs users to SRDI for testing. The solution architecture is real, but the agronomy must be validated with official datasets before it can be sold as a recommendation engine.

**Q15. Is the weather forecast for my farm?**
It is OpenWeather current conditions plus a 5-day forecast for the district reference point. We don't apply crop-specific spray/irrigation thresholds or field-level modelling. Weather is live for 64 districts, verified in our probes.

**Q16. Does the agent work, or is it just a chat reply?**
It works and is bounded. We verified three API behaviors live: (1) a weather + market request executed `get_weather` and `get_market_prices` and answered from their outputs; (2) "Update my tomato stage to fruiting" returned a proposed action but explicitly did not apply it server-side; (3) a reminder request was refused with a clarification and no change. The browser validates actions and applies them locally with undo. Limits: 6 tool steps, 4 planning rounds, only whitelisted tools.

**Q17. Can it send reminders or automate spraying?**
No, and it says so. Custom schedules, reminders, deletions, purchases, messaging and arbitrary code are out of scope and fail closed. It can read weather/market/farm data and propose validated farm-profile edits or page navigation.

### C. AI and technical depth

**Q18. Which models do you use?**
Vision is KrishiDrishti-11X, our fine-tuned YOLO11x with 116 classes. Text is hosted OpenAI-compatible LLMs behind our own provider router — Groq primary and OpenRouter backup in the hosted deployment, using `openai/gpt-oss-20b` per the deploy docs — and a local LM Studio model in local dev. We did not fine-tune the LLM. The product identity is simply "KrishiBondhu AI"; we don't show vendor names to farmers.

**Q19. Did you train the LLM or use LoRA?**
No. The detector is fine-tuned; the LLM is adapted via system prompts, strict output contracts (strict JSON where structured), curated knowledge, provider routing and verification. That is a deliberate choice: we put original ML effort into the vision model and the retrieval/agent layer.

**Q20. Explain your RAG.**
On the FastAPI path, `/advise` and `/chat` retrieve top-2 passages from a curated agronomy knowledge base using TF-IDF cosine over semantically chunked, context-prefixed passages, with a light crop→disease→treatment graph boost. Optional Chroma stores lexical TF-IDF vectors, not learned embeddings; optional Kuzu graph falls back to an in-memory dictionary. The Agent loop can do retrieve → advise → verify. The web's Gradio chat uses curated KB strings in its prompt instead. We don't claim neural embeddings or a production-scale vector database.

**Q21. Why use TF-IDF instead of embeddings?**
The corpus is small, curated, and we need transparency and zero extra service dependencies. TF-IDF is deterministic and cheap, and the graph boost covers crop–disease–treatment hops. Scaling the corpus would require a retrieval-quality evaluation and likely stronger indexing — that's roadmap, not a current claim.

**Q22. What stops the LLM from inventing numbers or pesticide dosages?**
Several layers: prompts restrict answers to supplied evidence and label advice as general; structured outputs are parsed and validated; if `/predict` advice JSON is invalid, a deterministic knowledge-base fallback is used; the Agent only reports tool outputs and validated actions; evidence checks verify numeric/unit/date consistency; and the UI says results are not a prescription and to follow local extension advice and product labels. These reduce risk; they do not guarantee correctness, and we say so.

**Q23. How does the model run on Hugging Face?**
The Gradio Space tries a ZeroGPU-decorated function (`@spaces.GPU(duration=30)`) and automatically falls back to a CPU implementation on quota/GPU errors. The API Space mounts FastAPI on uvicorn; Gradio runs privately only to satisfy ZeroGPU reporting. The model weights are lazy-downloaded from HF Hub. ZeroGPU is free-tier with visitor quotas and cold starts, which is why error copy and a pre-warm plan matter.

**Q24. How do you handle the free-tier limits?**
For the demo we pre-warm before the slot and label cold-wake/quota failures. For production we would need paid inference/caching and cost modelling; we do not have validated unit economics yet. Two ZeroGPU Spaces is the free-tier limit and both are in use.

**Q25. What is in the 39 API routes?**
Native inference/advice/chat/agent, market v1 endpoints (health, commodities, latest, history, compare), break-even, soil/area endpoints, app-compat wrappers for the Flutter client, weather/forecast, admin stats/audit, and stubs for satellite/soil analyze. "39 routes" is an OpenAPI count, not 39 finished products.

**Q26. What about satellite analysis?**
The route exists as a stub with a note; we do not claim satellite analytics. It's roadmap only.

**Q27. Why two backend Spaces instead of one?**
The demo Space is the Gradio app that ZeroGPU hosts, also an MCP server. The FastAPI Space exists to expose a plain REST API for app clients and our own web's market, soil and agent features — the original Flutter client needed REST, and Gradio's SPA front door prevented mounting REST inside the Gradio app. Sharing `api/llm.py` keeps the provider logic in one place.

**Q28. How do you test and evaluate?**
The checkout has 143 Python test functions and 87 Bun web test cases covering contract, unit, guardrail and integration behaviors; our evaluation records the vision test set and metrics in `docs/EVAL_RESULTS.md`. Live probes on 25–26 Dec verified key endpoints and flows. The numbers in this guide come from those probes and the repo.

### D. Data, privacy, safety

**Q29. Where is farmer data stored, and is that secure?**
Farm profiles, chat sessions, scans and listings stay in the browser for this release; there is no server-side farmer database. Images/prompts are sent to hosted inference providers. API protection is rate limits and validation; admin routes are token-gated. It is a demo-grade posture, not an audited enterprise platform. Explicit consent and a clear privacy notice would be added before any pilot.

**Q30. Is the app safe for a farmer to follow its advice?**
The UI frames outputs as decision support: the scan is "Needs review", not a diagnosis; users are told to consult a local agricultural extension officer; pesticide lines are general and say to follow approved labels. The Agent cannot execute external actions. We still need agronomist review of the Bangla content and field testing — we don't claim it is a replacement for extension officers.

**Q31. What about bias or coverage for other crops/regions?**
The model has 116 classes and known gaps (e.g., banana sigatoka); its test set is small, web-sourced and corn-heavy. Weather covers 64 Bangladesh districts; market fallback data covers 8 crops at specific markets. It is currently Bangladesh-focused. Other crops/regions need data, retraining, local agronomy validation and language review. We state these limits rather than implying universal coverage.

**Q32. Can a farmer game or misuse the Agent?**
The Agent has no arbitrary tool execution, no messaging/purchase capability, and actions must pass server allow-lists and client-side zod validation. Prompt injection could affect the LLM's text, so we do not claim immunity — but it cannot turn into arbitrary code execution or server-side data writes in the current architecture.

**Q33. What is the system's biggest weakness?**
Vision generalisation and data quality: a 61.1% top-1 on 36 hard web images and sample soil/fallback market data. The engineering is built to be honest about those weaknesses rather than hide them, and our road to a credible commercial product runs through field validation and official data partnerships.

### E. Business, scalability, impact

**Q34. How will you make money?**
Our hypothesis is B2B2C licensing to agri-input dealers, cooperatives/FPOs and development programmes, with farmer access kept free or low-cost. No pricing, revenue, contracts or pilots are confirmed yet. The next milestone is two district pilots to validate usage, willingness to pay, and the accuracy of agronomic content.

**Q35. How do you scale?**
The web app needs no install and runs in the browser (responsive UI); new districts/crops are data and content expansion; model inference scales via hosted services or moving to dedicated inference. The real bottlenecks are validated agronomy content, market data reliability, field-validated accuracy and unit economics — we would validate those before scaling claims.

**Q36. What is your impact thesis?**
If a farmer sees uncertainty before spending on the wrong pesticide or selling at an unverified price, that saves money and reduces unnecessary chemical use. We have not yet measured that impact in the field; it is the outcome our pilot design must measure (e.g., correct diagnosis confirmation, cost/loss avoided, verified-price usage).

### F. Team, process, demo

**Q37. Did AI write this project? How do we know you understand it?**
We used AI coding agents during development, under human direction, and we disclose that. The team defined the product, evidence rules, evaluations and checks; we can explain every layer in this guide and show live probes and code. Ask us about any guardrail, endpoint or data source on this list.

**Q38. What if I ask for something not in your demo?**
We'll show what exists or say plainly it doesn't. For example, satellite analytics and yield forecasting are not built; voice is in the separately maintained Android app, not the web; reminders are refused by the Agent. If it's in the repo but not deployed (like the commodity-card layout edits in our working tree), we'll say that too.

---

## 11. Quick-fire answers (if a judge only wants 2 sentences)

- **What is it?** A bilingual, evidence-first crop and market assistant for Bangladeshi farmers. Scan a leaf, check district weather and market quotations, use a cost calculator, and ask a bounded AI advisor that shows its sources and uncertainty.
- **What is live today?** Web app on Vercel; 116-class YOLO11x on HF Spaces; OpenWeather forecast for 64 districts; market API using a labelled dated snapshot/fallback; break-even calculator; AI chat; Agent mode on the REST Space.
- **What is AI?** Vision detector, hosted LLM advisory/planning, lexical retrieval + graph boost on the FastAPI path, agent tool selection.
- **What is not AI?** Today's Brief priorities, freshness rules, crop matching/no-substitution, price formatting, break-even arithmetic, schema and whitelist validation, undo in the browser.
- **Strongest number?** 22/36 (61.1%) top-1 on a 36-image web test set — small, not field accuracy; checkpoint mAP50 0.699. We say this before anyone asks.
- **Real users/revenue?** None yet. Pilot plan; no fake traction.
- **Model license?** Ultralytics components AGPL-3.0; weights on HF; review before commercial use.
- **Privacy?** Farm/chat/scan/listing data stay in the browser; images and prompts go to hosted services for processing.
- **Biggest risk?** Field accuracy and data quality; next step is field validation and official data partnerships.

---

## 12. Claims ledger: say this / never say that

| Topic | Say this | Never say this |
|---|---|---|
| Demo result | "Rice Blast on this image at 96% model confidence; it's a model score, not a confirmed diagnosis." | "96% accurate", "confirmed diagnosis", "field-proven accuracy" |
| Evaluation | "22 of 36 evaluable images correct top-1 = 61.1% on a small web-sourced test set; checkpoint val mAP50 0.699; not field accuracy." | "95% accuracy", "validated in fields", "works on all crops" |
| Market data | "The market API is live; right now it serves the dated dataset labelled 'Dated snapshot / fallback', report date 15 May 2026; it won't substitute another crop's price." | "Live market prices", "today's official price", "price forecast" |
| DATA QUALITY | "Upstream methodology/licence unverified; no publication dates from DAM marquee." | "Official verified data", "we have permission/partnership with DAM" |
| Soil | "Area lookup works; agronomy is sample data, not a lab test." | "Lab-grade soil analysis", "fertilizer prescription" |
| Weather | "Live OpenWeather for 64 district reference points." | "Farm-level forecast", "crop-specific spray threshold" |
| Agent | "Bounded read tools + proposed validated farm edits with browser-side undo; max 6 steps/4 rounds; refuses reminders/schedules." | "Autonomous agent", "schedules tasks", "runs your farm", "agentic AI that acts on its own" |
| Chat/RAG | "KB-grounded chat on Gradio; TF-IDF + graph-boost RAG on the FastAPI advise/chat path." | "Vector database/neural RAG", "RAG runs on the demo web chat", "never hallucinates" |
| LLM | "Hosted bilingual LLMs via two-provider router with failover; prompts + structured outputs; no LLM fine-tuning." | "We trained our own LLM", "LoRA", "our proprietary foundation model" |
| Traction/business | "B2B2C licensing hypothesis; next milestone two district pilots; no revenue/users yet." | "We have X users/partners", "TAM is $X billion" (unless sourced), "portal score proves judge approval" |
| Community board | "Prototype with sample listings, browser-local." | "Real farmers trading", "marketplace with buyer offers" |
| Satellite/mobile/voice | "Satellite routes are stubs; mobile app is a separate Flutter project with on-device Bangla voice." | "Satellite crop monitoring", "web voice assistant", "our app is fully integrated" |
| Security | "Rate-limited public demo endpoints, token-gated admin, secrets server-side, no verified enterprise auth." | "Bank-grade security", "fully private", "GDPR certified" |
| Competition | "Finalist, International AI Builders Congress 2026 (Idea to Unicorn — AgriSphere track), team PentaFarmers." | Any invented award, ranking, or judge score |

*Note: docs/PORTAL_SUBMISSION.md's 425/425 and 215/215 are portal form-completion points, not a competition result. Do not cite them as an award.*

---

## 13. Where the truth lives in the repo (for follow-up and judges who want receipts)

| Topic | Files |
|---|---|
| Live URLs, architecture, ground rules | `AGENTS.md` (repo root), `README.md` |
| Product behavior | `KrishiBondhuWeb/src/routes/dashboard/*.tsx`, `components/dashboard/*.tsx`, `lib/farm-brief.ts`, `lib/market-intelligence.ts`, `lib/space-client.ts`, `lib/model-api.ts`, `lib/agent-actions.ts`, `lib/chat-context.ts`, `lib/scan-store.ts` |
| Backend server & endpoints | `KrishiBondhuVision/api/server.py`, `api/finance.py`, `api/soil.py`, `api/market.py`, `api/warehouse.py`, `api/admin.py`, `api/graph.py` |
| LLM router | `KrishiBondhuVision/api/llm.py`, `docs/llm-providers.md` |
| Agent loops | `KrishiBondhuVision/api/agent/site.py`, `api/agent/loop.py`, `docs/agent-mode.md`, tests `api/agent/test_site.py` |
| RAG & evaluation | `KrishiBondhuVision/api/rag/store.py`, `scripts/eval_accuracy.py`, `docs/EVAL_RESULTS.md` |
| Gradio & REST Spaces | `space-demo/app.py`, `space-api/app.py`, `docs/DEPLOY.md` |
| Data sources & limits | `docs/DATA_SOURCES.md`, `docs/soil-analysis.md`, `docs/UPGRADE_STATUS.md` |
| Submission / rubric copy | `docs/PORTAL_SUBMISSION.md`, `docs/SUBMISSION_NOTES.md`, `docs/MASTER_PROMPT.md` |
| Demo & Q&A | `CongressDayFinale/01_Presentation_Script_3min.md`, this guide, `CongressDayFinale/screenshots/`, `CongressDayFinale/demo_assets/rice_blast.jpg` |
| Live evidence to re-run | `Invoke-RestMethod https://hodoly163-krishibondhu-api.hf.space/health`; `/openapi.json`; `/api/v1/market/health`; `/api/weather/forecast?district=Dhaka`; open the web URL and follow the script |

### Reproduction commands (PowerShell, read-only probes)

```powershell
$api = "https://hodoly163-krishibondhu-api.hf.space"
Invoke-RestMethod "$api/health" | ConvertTo-Json -Depth 4
(Invoke-RestMethod "$api/openapi.json").paths.PSObject.Properties.Name.Count   # expect 39
Invoke-RestMethod "$api/api/v1/market/health" | ConvertTo-Json -Depth 5
Invoke-RestMethod "$api/api/weather/forecast?district=Dhaka" | ConvertTo-Json -Depth 4
Invoke-RestMethod "$api/market-prices/forecast?crop=Tomato&days=7" | ConvertTo-Json -Depth 4
```

**Upload probe (Python from repo root with the backend venv):**

```powershell
$env:PYTHONIOENCODING = "utf-8"
@'
import requests
base = "https://hodoly163-krishibondhu-api.hf.space"
for name in ["rice_blast.jpg", "tomato_late_blight.jpg"]:
    with open(rf"space-demo/examples/{name}", "rb") as f:
        r = requests.post(f"{base}/predict", files={"file": (name, f, "image/jpeg")}, timeout=120)
    print(name, r.status_code, r.text[:240])
'@ | python -
```

**Agent probe (live):**

```powershell
@'
import json, urllib.request
base = "https://hodoly163-krishibondhu-api.hf.space"
farm = {"district": "Rajshahi", "landArea": "1", "landUnit": "acre", "isDemo": True,
        "crops": [{"id": "crop-tomato", "name": "Tomato", "nameBn": "টমেটো", "stage": "flowering"}]}
payload = {"message": "Check district weather and market prices for tomato before selling",
           "lang": "en", "context": {"farm": farm, "farmer": {"district": "Rajshahi"}}, "history": []}
req = urllib.request.Request(base + "/agent/task", data=json.dumps(payload).encode(),
                             headers={"Content-Type": "application/json"}, method="POST")
with urllib.request.urlopen(req, timeout=180) as r:
    data = json.loads(r.read())
print(data["response_mode"], [t["node"] for t in data["trace"]])
print(data["reply"][:300])
'@ | python -
```

*(Note: farm fields passed to `/agent/task` must include crop `id`, `name`, `nameBn`; `landArea` must be a numeric string. Passing a numeric `landArea` or missing crop fields returns 422 "Invalid farm snapshot or district" — this is input validation, not service failure.)*

---

## 14. Demo-day incident playbook (team)

| Symptom | What to do | What to say |
|---|---|---|
| Login page slow | Wait up to 5 s, refresh once; use backup browser/device; show Slide 3 / Appendix C | Use fallback line A in the script |
| Showcase button in Bangla only | Click the second card with `সবজি` + `রাজশাহী · টমেটো · ১ একর`; toggle `EN` after login | "We'll show it in English; the Bangla version is one toggle away." |
| Dashboard Today's Brief stuck on "Checking available evidence…" | Wait 3–4 s; refresh once; keep speaking; if still stuck use Appendix C dashboard capture | "The evidence checks are loading from live services…" |
| Upload button/file picker issue | Drag the image onto the drop zone if supported; or use another browser; fallback Slide 3 | Use fallback line B |
| Scan returns empty detection or wrong label | Do not argue; say "the model reports what it sees with a confidence score and always adds Needs review"; show verified capture; move on | Use fallback line F |
| Agent reply times out / error pill | Check tab still on Agent mode; retry once only if time allows; otherwise show Slide 4 capture | Use fallback line C |
| Agent replies without "No matching…" | Read the actual quotation, source/date/unit; continue with "quotations, not predictions" | Use fallback line D |
| Wi-Fi dead | Phone hotspot; if still dead use Appendix C and deliver from captures; never say "live" | Use fallback line G |
| Projector shows wrong resolution/too small | Operator confirms mirroring; use browser zoom 110–125%; do not spend pitch time fixing | Keep speaking; operator fixes silently |
| Judge interrupts with a question mid-demo | Answer in one sentence, then return to the next demo beat; Q&A is separate but judges may ask | "Short answer: … — and I'll show that on the next screen." |
| Timekeeper signals 2:35 and not on Slide 6 | Jump to Slide 6 and deliver the close verbatim; skip remaining detail | Closing line as written |

---

## 15. Final pre-walk briefing (read aloud as a team 10 minutes before)

1. We are not here to say we have a perfect model. We are here to show a working, honest system that connects a leaf photo, district weather, market evidence, a cost calculator and a bounded assistant — and clearly tells a farmer what is known, what is uncertain, and what is not being done.
2. The three moments that must land: **Today's Brief refuses to fake a price**, **the scan says "Needs review"**, and **the Agent says "No matching market quotation" instead of inventing one**.
3. Never say 96% accurate, live market prices today, lab-grade soil, satellite analytics, or any traction numbers. Do say 61.1% top-one on 36 web images when evaluation comes up, and say what it is not.
4. One speaker, one operator, one timekeeper. At 2:35, close. At 3:00, stop — "Thank you."
5. Team answers during Q&A: whoever owns the topic answers briefly; no one talks over a judge or each other; offer to show the live probe or code.
