# Definitive plan: local implementation status

## Weather update — 10 December 2026

The local weather view now covers all 64 districts/8 divisions using sourced district DC-office reference coordinates, English/Bangla labels and aliases, with optional GPS targeting. Actual current observations are fetched separately from five-day/three-hour forecasts. Detailed metrics, observation/retrieval times, selected-day chart/table and Bangladesh-local daily aggregation replace the earlier three-city sample fallback. Brief/advisor weather context preserves current-observation timestamps. The app API uses the same directory and rejects unknown districts instead of substituting Dhaka. Its pre-existing provider-failure stub remains separate and marked with `_note`.

Current validation: 51 frontend tests, TypeScript, focused ESLint, client/SSR production build and 71 backend tests pass. Twelve browser checks pass in both isolated Chromium and Firefox, including mobile layout, district switching, GPS, partial outages and failed refreshes. Live Feni current/forecast requests succeeded; all 64 coordinate paths are covered with mocked provider calls. This remains local work; no push or hosted deployment. See [weather.md](weather.md) for coverage, coordinate provenance, precision limits and reproducible browser checks.

Verified on 4 December 2026, on `dev/definitive-master-plan`. Changes are uncommitted. This records the local implementation and its limits; it does not certify every hosted release gate in the master plan.

## Implemented

- Shared, locally persisted farm profile, explicit demo scenarios, unknown planting stage, and bilingual prioritized Today's Brief with evidence and limitations.
- One market client for Market Intelligence, brief and advisor context. Distinct source/market/unit/type/grade/currency/granularity series, honest fallback states, functional history ranges and accessible history table.
- Source-preserving market storage, duplicate-safe upsert, local restart fallback and concurrent-request protection. Historical dataset rows retain their original dates and market identity.
- Break-even/net-proceeds planner with explicit costs, losses, prices and units, including a user-entered price path when a quotation's unit is unknown.
- Read-only evidence advisor trace with source, service facts, timing and numeric/unit consistency checks. An unavailable language service returns a labelled deterministic evidence summary.
- Scan review limitations and safe treatment text. Detector confidence is not used as disease severity in the app-compatible response.
- Removed fabricated weather/disease/price notifications. Profile district is shared rather than silently defaulting in the sidebar.

## Local services

The visible Firefox preview uses `http://127.0.0.1:8080/dashboard`, FastAPI at `127.0.0.1:8000`, and the official local Firebase Auth emulator at `127.0.0.1:9099`. The preview account is simulated and exists only in that emulator. Ignored `.env.development.local` configures this development preview; production authentication is still required independently.

No push, hosted deployment, or real Firebase account creation was performed. The original Gradio and mobile contracts remain, with additive market routes and safer app scan text.

## API/data flow

`DAM backend adapter → cached observations/local DuckDB → /api/v1/market/* → shared web market client → Market Intelligence / Brief / Advisor context`.

Market routes: `commodities`, `prices/latest`, `prices/history`, `prices/compare`, `health`. History accepts source and supported series dimensions and suppresses mixed-series charts. `POST /internal/market/sync` requires a configured admin token and is rate limited. Legacy `/market-prices*` routes remain. `/market-prices/forecast` returns `unevaluated` with no predictions. `POST /api/v1/farm/break-even` calculates only from supplied assumptions.

Frontend origin variables: `VITE_MARKET_API_URL`, `VITE_MODEL_API_URL`, `VITE_SOIL_API_URL`. Secrets remain server-side. See [RUNBOOK.md](RUNBOOK.md) for configuration and checks.

## Validation

- Frontend: 42 Bun tests; TypeScript; focused ESLint; final client and SSR production build.
- Backend: finance, source/history isolation, date preservation, single-flight refresh, local restart/idempotency, forecast suppression, bilingual grounding, advice safety and integration checks.
- Existing retrieval chunk checks: 3 passed. Existing soil checks: 24 passed.
- Firefox: local sign-in, all six main feature routes, demo profile/brief, manual calculator (quantity 100, price 50, cultivation 2000, other costs 200, loss 10% → break-even 20, net proceeds 4300), history range interaction, evidence fallback, and mobile layout.
- Real model: `/health` returned 116 classes; a test-image prediction returned a valid detection.

## Gates that remain external or data limited

The current DAM marquee returned 22 quotations, but supplies neither a publication date nor a verified unit. Those values remain unknown. The shipped 527-row reference file spans 2025-01-15 to 2026-05-15 across eight crop labels, but its upstream methodology/license is unverified; it is not promoted to an official historical feed.

The production web/API connection, CORS and hosted storage persistence have not been deployed or lifecycle-tested by this work. Local disk restart checks do not prove hosted durability. Crop-specific weather rules require reviewed local agronomy references; unavailable evidence stays unknown. Numeric verification checks consistency rather than semantic truth or agronomic safety. No validated forecast, Sell/Hold signal, satellite analytics or outbreak surveillance is claimed.

See [DATA_SOURCES.md](DATA_SOURCES.md), [DEMO_SCRIPT.md](DEMO_SCRIPT.md) and [RUNBOOK.md](RUNBOOK.md) for provenance, the presentation flow and operating details.
