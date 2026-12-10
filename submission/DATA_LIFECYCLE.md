# Data Lifecycle & Engineering — KrishiBondhu AI

Scope note: the production web talks to a Gradio Space; retrieval, history snapshots and the agent loop live in the separate REST/local FastAPI backend. Each stage below is labelled with where it actually runs.

## 1. Data Sources

- **Open datasets** — an 89-class public plant-disease base plus Roboflow Universe `terratrendtest/planttest` (27 cassava/corn/tomato field-disease classes); merged into a 116-class detector vocabulary. The public-base dataset's full source/license is not reconstructed and is not asserted.
- **External APIs** — OpenWeather (district weather; key in server env / Vercel env / Space secret), Bangladesh Department of Agricultural Marketing (DAM) public marquee pages for national retail prices.
- **Public web scraping** — DAM `?L=E` and `?L=B` pages, parsed with `urllib` + regex (no Playwright/Scrapy).
- **User uploads** — crop photos sent per request to the detector; **not** persisted server-side.
- **Internal curated data** — bilingual agronomy KB (`_DISEASE_KB` + RAG seed docs), crop calendar, soil guidance. n8n template, IoT, partner feeds and synthetic data are **not** sources in production.

## 2. Acquisition

- API pull for weather; scraper/crawler for DAM; in-memory user upload for detection.
- Production refresh remains demand-driven with a daily cache. A separate local n8n workflow (docs/n8n-dam-scrape.local.json) was imported and executed via CLI: GET /market-prices -> POST /market-prices/ingest; 22 rows were upserted. No production schedule is enabled.
- MCP market tools (`mcp-server/server.py`) are read-only consumers of the same backend, over Stdio and SSE.
- Optional local research CLI validates CSV intake and archives Delta snapshots. A real Ollama extraction probe parsed a dated sample sentence into crop/price JSON, with exact-source validation; it is not production ingestion.

## 3. Parsing, formats and cleaning

Formats: JSON (detections, advice, price rows, config), HTML (DAM marquee), Markdown (KB/spec docs), images (uploaded photos). YAML only if the portal counts config.

- DAM: bilingual EN/BN marquees merged by row order, regex-parsed; rows need crop + numeric price + unit or are dropped.
- Advise prompts **request** a strict `{"en","bn"}` JSON shape (no fences); the reply is parsed leniently and falls back to KB text on malformed output — prompt-enforced, **not** provider JSON-schema mode.
- Detection eval explicitly excludes out-of-vocabulary images (e.g. banana sigatoka) rather than silently scoring them.

## 4. Storage

- DuckDB market warehouse: market_history keyed by crop/day, upserted on live scrapes or explicit ingestion; JSON history remains a fallback. Chroma embedded vector database: normalized lexical TF-IDF vectors, no learned embedding model. Kuzu embedded graph database: curated crop/disease/treatment nodes and relationships. In-memory cache and Python retrieval fallbacks remain. Space-local database files are not guaranteed durable across rebuilds.
- Optional local Delta Lake version-0 archives held 22 source-dated rows with equal committed-file DuckDB read-back; see DATA_WORKBENCH.md. These archives are not a deployed lakehouse.
- The shipped dated dataset `KrishiBondhuWeb/src/data/market-prices.json` is a fallback, never presented as today's prices.
- Browser: chat in `localStorage`, scan images in `IndexedDB`. Server: no upload/chat persistence; retrofit account scoping is being implemented separately and is **not** part of this submission.

## 5. Visualization

Recharts on the marketplace page; bilingual price tables. Price-history charts populate in local `fastapi` mode only — the production Space has no history endpoint. Weather and soil pages render API/statically-guided data.

Local Plotly and Vega-Lite artifacts show 22 source-dated price points, inspected in desktop Firefox. Prefect and Dagster validation/snapshot workflows both completed locally; no active schedule. Mobile chart QA remains pending.

## 6. Insights

Deep learning (YOLO11x/PyTorch detection), LLM inference, lexical retrieval, deterministic rules, and scikit-learn LinearRegression over DuckDB price history. GET /market-prices/forecast returns a trend only when at least three dated observations exist; otherwise points is empty. Local synthetic-history tests exercised the regression, not a validated economic forecast or a production accuracy benchmark.

## 7. Pipelines & orchestration

DAM scrape -> validate -> cache -> JSON/DuckDB snapshot -> REST and MCP consumers. The local n8n workflow snapshots the backend's parsed rows rather than parsing DAM HTML itself. The LangGraph agent retrieves agronomy passages; it does not autonomously invoke market MCP tools. No production scheduler is configured.

## 8. Outbound

REST endpoints include /market-prices/history and /market-prices/forecast. POST /market-prices/ingest is an inbound batch write for automation, gated by the configured admin token; it is not an outbound webhook or export. Existing AI/weather REST endpoints and read-only MCP calls remain. Hosted LLM and weather providers receive request payloads.

## 9. Open-source stack

Ultralytics YOLO, PyTorch, FastAPI, Gradio, TanStack Start, React, Tailwind, Recharts, Hugging Face Hub/Spaces, MCP SDK. No license claim for upstream training data.

## 10. Quality / governance

Three-step market degradation: live DAM → last-good in-memory → dated shipped dataset → `[]`, with `sources` reported. This is best-effort, **not** a "never 500s" guarantee: `_save_history()` sits outside the scrape exception handler, and history snapshots can include last-good rows rather than only live scrapes. RAG seed docs mirror the curated KB so advice and retrieval should not contradict. Eval scripts gate model swaps; probes cover retrieval, JSON contract, SSE completion, identity and submission char floors. `audit_submission.py` = 35/35 (formatting/artifacts, **not** AI quality).

## 11. Privacy & compliance

No **application-managed** server-side upload/chat archive; district/weather context is per-request. Framework multipart handling can use spooled temp files. The 500-event audit ring keeps method/path/status/IP in memory; admin routes require a shared `X-Admin-Token` (gated on the public API Space), **not** multi-role RBAC, and rate limits cover native REST routes only. Secrets live only in host secret stores/`.env` (gitignored) and are never logged or pasted into the portal. The browser keeps chat in `localStorage` and scan images in `IndexedDB`. CORS defaults to `*` on the public demo and can be locked via `CORS_ORIGINS`. We make no legal/GDPR certification claim.

## 12. Lineage & observability

Every REST request passes audit middleware; `/admin/stats` reports per-endpoint counters and token estimates (`chars/4`); `/agent/run` returns intent/retrieve/advise/verify traces. Data lineage is timestamped via `updated_at` and snapshot dates. Availability is judged against the live Space with CPU fallback plus the cache/dataset market fallback — **no third-party uptime monitor is configured**. LangSmith/Phoenix tracing hooks are **not** present in the current code; do not claim them.

## 13. Tunneling

`start-dev.bat` uses ngrok (`http 8000 --domain=surgery-glowworm-lumpish.ngrok-free.dev`) as a single dev origin in front of FastAPI :8000; free-tier ~1 Mbps plus a one-time interstitial is expected. Production judging uses Vercel + two Hugging Face Spaces, so tunnels are **dev-only** and no tunnel URL should be pasted into the portal.
