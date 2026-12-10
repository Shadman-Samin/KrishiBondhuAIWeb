# Data Sources and Provenance

This inventory records what the repository currently reads and what the interface may claim. It is based on the checked-in code and artifacts inspected on **2026-12-04**; it is not a live check of third-party availability. Keep observations, cached records, user inputs, sample fixtures, model outputs and estimates distinct.

## Market data

| Data | Repository path / provider | Current handling | What it does not establish |
|---|---|---|---|
| DAM market board | [`KrishiBondhuVision/api/market.py`](../KrishiBondhuVision/api/market.py), [DAM portal](https://market.dam.gov.bd/) | Backend parses the English homepage marquee price ranges and attempts Bangla labels. The displayed midpoint is calculated from the parsed low/high values. A successful response is cached for the day and saved as a local last-good snapshot with its original metadata. | The marquee parser does not receive a source publication date, market geography, grade, unit or explicit price type for each row. Those fields remain unknown. The fetch date is not the DAM publication date. Parser version and a payload hash are retained, but the hash alone cannot reproduce the original page. |
| Shipped price reference | [`KrishiBondhuWeb/src/data/market-prices.json`](../KrishiBondhuWeb/src/data/market-prices.json) | The file contains 527 rows for eight crop labels, with market, date and `KG` fields. Dates run from 2025-01-15 through 2026-05-15. Backend fallback preserves each observation's price, market, unit and date under `source=dataset`; the frontend selects latest rows per series and history stays separate from DAM. | The rows do not contain a source URL, methodology, or license field. The file alone does not establish that every row is a DAM observation or that it is today's price. Display as a dated fallback/reference only; do not relabel as live. Verify and record the upstream dataset and redistribution terms before claiming provenance or adding attribution. |
| Collected price history | `KrishiBondhuVision/api/market.py`, `KrishiBondhuVision/api/warehouse.py`, `KrishiBondhuVision/market_history.json`, and `KrishiBondhuVision/data/market.duckdb` | The DuckDB observation store uses a stable key covering source, commodity, date and supported series dimensions. Record JSON preserves supplied metadata; v1 queries filter source/series and use calendar-day windows ending at the last available observation. The legacy JSON ring retains commodity/day prices. | Live marquee dates still represent retrieval days because source report dates are absent. Old JSON records have no unit/market/grade metadata; unknown fields stay unknown when migrated. Host persistence across restarts has not been established. These records are not a publication-date-verified historical DAM report series. |
| Community listing fixtures | [`KrishiBondhuWeb/src/data/marketplace.ts`](../KrishiBondhuWeb/src/data/marketplace.ts) | Static buy/sell-shaped records support the local interface. These records are not connected to a transaction or listing service. | Seller names, dates, locations, quantities and prices in this fixture are not verified listings. Keep them visibly marked as sample/demo; do not present them as real people, offers or completed transactions. |

The additive FastAPI endpoints are under `/api/v1/market/`: `commodities`, `prices/latest`, `prices/history`, `prices/compare`, and `health`. Legacy `/market-prices` routes remain for existing clients. Metadata availability does not upgrade an unknown source date or assumed unit into verified provenance. `/api/v1/farm/break-even` is based on explicit user inputs; its response is an estimate and is not market data or a promise of income.

`/market-prices/forecast` returns no forecast points and `status=unevaluated`. Forecasting and Sell/Hold recommendations remain suppressed until chronological baseline evaluation and selling-policy evidence exist.

`KrishiBondhuWeb/src/lib/market-api.ts` supplies the shared Market page, dashboard brief and advisor context: configured v1 REST service, legacy response, then the dated reference dataset. Configuring `VITE_MARKET_API_URL` enables a REST market service alongside Gradio AI; it does not deploy that service or establish its CORS/storage behavior.

## Weather

The existing weather paths call OpenWeather when configured, and the FastAPI compatibility route returns a stub when its key is absent or the provider call fails. See `KrishiBondhuVision/api/server.py` and `KrishiBondhuWeb/src/lib/weather-api.ts`. Provider results are weather observations/forecasts, not crop-specific agronomy. The current generic advisory helper is not a sourced crop-stage rule set; do not present it as a verified disease, spray-window or yield-risk prediction. No live provider availability was checked for this inventory.

## Soil and administrative geography

The soil service distinguishes a geographic area catalog from measured soil inputs. Its bundled boundaries are a dated snapshot of OCHA COD-AB Bangladesh v03, sourced from BBS/OCHA through HDX and attributed under CC BY 3.0 IGO. Bangla names use the referenced `bangladesh-geojson` community files under MIT; unresolved name matches remain English. Source manifests and transformations are recorded in `KrishiBondhuVision/api/soil_data/admin-areas-source.json` and `KrishiBondhuVision/api/soil_data/README.md`.

The soil seed profiles, agronomic thresholds, crop suitability rules, score rubric and fertilizer schedules are **unverified sample data**. The SRDI/AEZ template is header-only. The optional SoilGrids importer exists, but the repository does not establish a successful live agronomic import. A selected area estimate is not a field test. See [`soil-analysis.md`](soil-analysis.md) for full methods, licensing, privacy, ingestion and limitations.

## Crop detection

The backend lazily downloads `jktk_x.pt` from [`hodoly163/krishibondhu-jktk`](https://huggingface.co/hodoly163/krishibondhu-jktk) when the local weight file is absent. The repo's checkpoint notes describe the training mixture as an 89-class public plant-disease base plus 27 classes from Roboflow Universe [`terratrendtest/planttest`](https://universe.roboflow.com/terratrendtest/planttest). Those notes are provenance leads, not an independent audit of the upstream image licenses or class-level composition. Re-check the model card and each dataset's terms before redistributing weights or making training-data claims. The repository records an AGPL-3.0 license field for the Ultralytics checkpoint/code path; that does not by itself establish permissions for every training image. A detector score is not diagnostic accuracy.

The checked-in evaluation summary in [`EVAL_RESULTS.md`](EVAL_RESULTS.md) reports **22/36 (61.1%)** top-1 image-level accuracy at `conf=0.25` on 37 web-sourced images, with one known class-coverage gap excluded. This small, imbalanced set is not field validation, mAP, per-farmer accuracy, or a general accuracy estimate. It does not provide broad per-class sample coverage, a confusion matrix, or calibrated score reliability. Do not claim a confidence score is accuracy.

## AI advice and retrieval

The default retriever uses the repository's Python TF-IDF cosine index and curated knowledge-base chunks. `RAG_VECTOR_STORE=chroma` opts into the optional persistent Chroma store of the same lexical vectors; it does not select learned embeddings or a new knowledge source. The optional Kuzu graph falls back to the existing in-memory graph when initialization fails.

The advisor can use curated RAG passages and weather/market context. In FastAPI Evidence mode, the agent obtains matching market or district-weather facts from backend services and shows a trace with source/date availability and latency. Its verifier normalizes Bangla/English numerals, signed figures and dates, checks supported unit/currency/percentage associations, and replaces answers containing unsupported numeric claims. Fetch/observation timestamps do not ground official report dates. Client-supplied context and knowledge-base prose are not independent numeric evidence. This consistency check does not certify meaning, diagnosis, source accuracy or every nonnumeric claim. An unavailable LLM produces a labeled deterministic evidence summary. Normal chat and the Gradio path do not gain this verifier automatically. No pesticide dose should be presented as validated without reviewed local guidance and product-label context.

Today's Brief uses deterministic evidence-review rules in `src/lib/farm-brief.ts`: complete missing farm context, review saved scan output, verify a matching market quotation and inspect district weather. It displays at most three ordered actions with evidence/limitations. Priority is a workflow order, not an agronomic risk score. A saved scan is not linked to a particular profile crop/field; no such association is inferred. No crop-specific weather, irrigation or spray threshold is applied.

## Finance and demo profiles

The break-even calculator consumes entered quantity, quote, cultivation costs, transport, fees, handling/storage and any entered loss. No yield, cost, spoilage or revenue assumption should be silently supplied. Profile presets are simulated demo scenarios, not farmer records; keep their demo label visible. User-selected/profile inputs must not be represented as observed third-party data.

## Source and claim review checklist

Before adding a data source or user-facing metric, record its owner, URL, access date, license/permission, geography, dates, units, granularity, transformations and raw-data reference. Verify the live source separately. If any field is unknown, preserve it as unknown in the API and UI. Keep observations, user-entered values, calculations, model outputs and simulated examples separately identifiable.
