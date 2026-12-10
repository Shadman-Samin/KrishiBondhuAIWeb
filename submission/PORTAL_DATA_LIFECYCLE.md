# Data Lifecycle tab — paste-ready (0/25 → target ~20)

Historical pre-integration paste blocks. Current disclosures are in DATA_LIFECYCLE.md, STATUS.md and INTEGRATION_EVIDENCE.md; the old storage/workflow claims below are no longer current.

Tick only what is marked. Every text block below is truthful; do not add vector/graph/lakehouse.

## 1. Data sources — tick 5 (cap)
- [x] Internal / own database or app data
- [x] External APIs (paid or free)
- [x] Public Web (scraping)
- [x] Open Datasets (Kaggle, HF, gov)
- [x] User Uploads / Bulk Import
- [ ] IoT / sensor streams
- [ ] Third-party / partner data
- [ ] Synthetic data

Data source list (details field):
```
Internal: bilingual agronomy knowledge base, crop calendar, shipped dated market dataset.
External APIs: OpenWeather forecast; hosted Groq/OpenAI-compatible LLM.
Public web: DAM daily market marquee (bilingual).
Open datasets: 89-class public plant-disease base + Roboflow terratrendtest/planttest
(27 classes).
User uploads: crop-leaf photos for detection.
```

## 2. Acquisition methods — tick 3
- [x] Web Scrapers (Playwright, Puppeteer, Scrapy)
- [x] MCP Servers for data access
- [x] API Pull / SDK integrations

Scraping tools used:
```
Custom Python urllib + regex scraper for the DAM bilingual marquee pages (?L=E / ?L=B),
merged by row order. No Playwright, Puppeteer, Scrapy or headless browser.
```
MCP servers for data access:
```
krishibondhu-market (read-only, Stdio JSON-RPC): get_market_prices, get_price_history,
get_health. It reads the same /market-prices fallback chain: live DAM -> last-good cache ->
dated shipped dataset.
```

## 3. Formats & parsing — tick 4 (cap)
- [x] JSON
- [x] Markdown
- [x] HTML
- [x] Images (JPG/PNG)
- [ ] CSV / XLSX / PDF / Parquet / Avro / XML / YAML / JSONL / Audio / Video / Protobuf

Parsers used:
```
Regex + HTML marquee parsing for DAM prices; JSON parsing for detections, advice and price
rows; RGB decode for uploaded images. No PDF, OCR or LLM extraction.
```
Formatters / converters:
```
Bilingual EN/BN rows merged by row order into normalized price rows; uploaded image bytes ->
RGB tensor; detections -> top-3 summary; advice -> strict {"en","bn"} pair.
```
Data cleaning & enrichment:
```
Rows dropped when crop, numeric price or unit is missing; whitespace trimmed; numeric
coercion; out-of-vocabulary eval images excluded rather than silently scored.
```
Schema validation:
```
Advice uses a prompt-requested shape with lenient parse + knowledge-base fallback; market
rows validated on required fields. No provider JSON-schema mode or runtime schema library.
```

## 4. Storage targets — tick 1
- [x] Cache / KV (Redis, Memcached)
- [ ] Relational / NoSQL / Vector / Object / Warehouse / Lakehouse / Graph

Storage details:
```
In-process Python dict for last-good market rows (KV-style, not Redis); JSON files
(market_history.json, shipped market-prices.json); in-memory TF-IDF index; browser
localStorage/IndexedDB. No SQL, vector, graph or lakehouse.
```

## 5. Visualization — tick 1
- [x] Recharts
- [ ] Chart.js / D3 / Plotly / ECharts / Vega / Observable / Superset / Metabase / Grafana / Kibana / Streamlit / Dash

Visualization details:
```
Recharts price-history chart (local FastAPI mode only); bilingual price table; weather,
soil and crop-calendar cards. The production Space has no history endpoint, so the chart
is local-only.
```
Dashboards & reports:
```
No BI dashboard. The marketplace page is the only chart surface; /admin/stats and
/admin/audit return JSON, not dashboards.
```

## 6. Insights — tick 3
- [x] Deep Learning (PyTorch, TensorFlow, JAX)
- [x] LLM Inference / RAG over data
- [x] Rule Engine / Heuristics (non-AI)
- [ ] Classical ML / Forecasting / Anomaly / Clustering / Statistical

AI/ML details:
```
YOLO11x detector, 116 classes, conf=0.25 (mAP50 0.699; 61.1% top-1 on our 36-image eval);
hosted LLM for bilingual advice/chat; TF-IDF retrieval top-2; deterministic keyword intent
+ safe-use rules.
```
Non-AI analytics:
```
Price-table aggregates and dated history points; no statistical modelling or forecasting.
```
Insights delivery:
```
Bilingual UI cards, chat replies, marketplace table/chart, REST JSON and MCP tools.
```

## 7. Pipelines & orchestration
Orchestration:
```
Demand-driven: DAM scrape -> validate -> daily cache -> on success a history snapshot ->
/market-prices -> RAG/chat context and MCP tools. Weather is fetched per request with a
~10-minute cache. No scheduler.
```
Scheduling / triggers:
```
None. Refresh is demand-driven with a daily cache; docs/n8n-dam-scrape.json is an inactive
template.
```
Streaming / real-time:
```
No real-time data streaming. SSE exists only for chat token responses in the REST backend;
market data is cached daily.
```

## 8. Outbound
Outbound APIs:
```
REST: /predict, /advise, /chat, /chat/stream, /agent/run, /market-prices, /weather/forecast,
app-compat routes; SSE for chat; public Swagger at /docs.
```
Webhooks & exports:
```
None exposed.
```
Embeddings / model serving:
```
YOLO detection served on HF ZeroGPU with CPU fallback; the LLM is served via a hosted
Groq/OpenAI-compatible API or local LM Studio; no embedding service.
```

## 9. Open source stack
```
Ultralytics YOLO + PyTorch (detection), FastAPI/Starlette (REST/SSE), Gradio + @gradio/client
(Space + web adapter), TanStack Start/React/Tailwind/shadcn (web), Recharts (charts),
Hugging Face Hub/Spaces (weights + hosting), Python-stdlib MCP server. No license claim for
upstream training data.
```

## 10. Quality & governance
Data quality:
```
DAM rows require crop + numeric price + unit; malformed rows are dropped; fallback is
live -> last-good -> dated dataset -> []; eval excludes out-of-vocabulary classes; RAG seed
docs mirror the knowledge base. Not a never-500s guarantee.
```
Privacy & compliance:
```
No application-managed server archive of uploads or chats; framework multipart temp
spooling, browser localStorage/IndexedDB and hosted providers still exist. The audit ring
keeps IP/path/status in memory. Admin uses a shared token, not RBAC. No GDPR certification.
```
Lineage & observability:
```
Source labels and updated_at; dated snapshots; audit middleware ring; /admin/stats counters
with chars/4 token estimates; agent traces. No OpenTelemetry, LangSmith or uptime monitor.
```
Cost & performance:
```
Free-tier hosting (Vercel + two HF Spaces); CPU fallback on ZeroGPU quota; daily market and
~10-minute weather caches; GZip; top-3 detections and top-2 RAG. No billed-token accounting.
```
Anything else:
```
Satellite analysis and soil-lab testing are roadmap only; soil guidance is regional/static;
market prices are national retail, not district buyer/seller matching.
```

## 11. Tunneling
- [x] ngrok

Tunneling notes:
```
ngrok http 8000 --domain=... exposes the local FastAPI dev server for testing (free tier
~1 Mbps + interstitial). Dev-only; production judging uses Vercel + HF Spaces, so no tunnel
URL is submitted.
```
