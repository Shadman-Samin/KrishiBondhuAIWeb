# Location-based soil analysis

The soil page resolves a selected administrative area and presents a stored **area estimate**, with confidence, source and missing-data warnings. It does not test a farmer's field. The bundled geographic catalog is real; the bundled agronomic profiles, crop conditions, fertilizer doses and health-score thresholds are explicitly **unverified sample data**.

## Architecture and storage

- `KrishiBondhuVision/api/soil.py`: FastAPI router, public area lookup, point-in-polygon resolution, estimates, refinements, crop matching and fertilizer conversion. Mounted before the existing SPA catch-all. No model inference or external soil lookup happens in an interactive request.
- `api/soil_data/schema.sql`: SQLite tables `admin_areas`, `soil_profiles`, `aez_zones`, `crop_suitability`, `fertilizer_rules`. Union rows are supported by the hierarchy; initial public data is admin3. SQLite uses Python's standard library, with no new database service or ORM.
- Default database: `KrishiBondhuVision/data/soil.sqlite3`; override with server-side `SOIL_DB_PATH`. Give a hosted backend a persistent writable volume for ingested data. Seed initialization uses `INSERT OR IGNORE`, preserving existing reviewed imports.
- `api/soil_data/admin-areas.json.gz`: bundled country/division/district/admin3 polygon catalog. `admin-areas-source.json` records provenance and unresolved Bangla translations.
- `scripts/ingest-soil-data.py`: administrative boundary import, cached SoilGrids queries, topsoil aggregation, and reviewed SRDI/AEZ CSV merge. An extensionless Python entry point is also supplied.
- Frontend: existing TanStack Start/React/Tailwind components and EN/BN translation helper. Profile preferences remain account-scoped browser storage, consistent with existing app storage; this is not cross-device cloud profile synchronization. Dashboard, Crop Calendar and AI Advisor read the same saved soil context.
- Soil REST calls use the configured `VITE_SOIL_API_URL` origin, or same-origin when unset. In Vite local mode the existing `/api` proxy reaches FastAPI. In hosted Gradio web mode, set `VITE_SOIL_API_URL` to the deployed API Space origin; the Gradio demo does not implement these REST endpoints. No backend hostname is embedded in frontend source.

Public profile responses are cached by resolved area and database modification time. Refinements are applied to a copy and never written to the public soil dataset. API input validation rejects invalid coordinates, unsupported crops, non-finite lab values and unknown fields. Soil routes have a bounded per-process rate limiter; multi-worker deployments should also use a gateway limiter.

## Data sources and current availability

Source checks below were made on **2026-12-04**.

1. **Administrative geometry:** [OCHA COD-AB Bangladesh](https://data.humdata.org/dataset/cod-ab-bgd), sourced from BBS/OCHA, v03, valid-on date 2023-05-21. The [HDX metadata API](https://data.humdata.org/api/3/action/package_show?id=cod-ab-bgd) states [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/). There are 8 divisions, 64 districts and 507 admin3 units (495 upazilas and 12 city corporations). All are retained. This dated snapshot is not a claim that there are exactly 507 current upazilas.
2. **Bangla administrative labels:** community reference files from [Fahim Reza and contributors' bangladesh-geojson](https://github.com/ifahimreza/bangladesh-geojson), MIT. Its full license is retained. Labels were matched by normalized exact English name within district; 136 unmatched names deliberately retain English and are listed in source metadata. No guessed translations or fuzzy joins were used.
3. **SoilGrids:** [ISRIC access documentation](https://docs.isric.org/globaldata/soilgrids/SoilGrids_faqs_02.html) currently announces the REST API temporarily paused, with no restoration date. Data is CC BY 4.0. [REST fair-use policy](https://rest.isric.org/) specifies five calls per minute and no uptime guarantee. The documented property query endpoint is `https://rest.isric.org/soilgrids/v2.0/properties/query`. The importer exists, but no successful live agronomic import is claimed. Use a separately reviewed WebDAV/WCS raster extraction pipeline for stable bulk ingestion if REST remains unavailable; this change does not implement raster ingestion.
4. **BARC:** [Fertilizer Recommendation Guide 2024](https://apps.barc.gov.bd/fertilizer_recommendation/FRG%20English%2030.10.2024.pdf) structures recommendations around soil test results, crop/variety and yield goal. The schema follows that shape (crop + soil class + fertilizer dose + split schedule). Seed numbers were **not transcribed from or endorsed by BARC**. They are interface fixtures requiring replacement and review.
5. **SRDI/AEZ:** no licensed agronomic dataset was supplied. `srdi-template.csv` is intentionally empty. No nationwide salinity, drainage or AEZ assignment is invented.

Geometries retain Polygon/MultiPolygon and holes. Douglas-Peucker simplification at `0.0001` degrees (~11m north-south) and six-decimal coordinates reduce payload size. Resolution is approximate at borders; allow manual area correction. Sampling validates each public centroid against its polygon; if necessary, a deterministic interior grid supplies sample points. Neither geographic coverage nor a valid centroid implies soil-data coverage.

## Run ingestion

From the repository root, initialize the bundled geography and sample database without network calls:

```powershell
KrishiBondhuVision/.venv/Scripts/python.exe scripts/ingest-soil-data.py
```

After checking ISRIC status, query one real administrative area:

```powershell
KrishiBondhuVision/.venv/Scripts/python.exe scripts/ingest-soil-data.py --query-soilgrids --area BD30260072 --samples 1
```

`BD30260072` is Savar in the bundled HDX catalog. Omit `--area` to process all admin3 units; `--limit 5` supports a bounded first run. Use repeated `--area` flags for a subset. No network ingestion runs unless `--query-soilgrids` is explicitly passed. This prevents repeatedly hammering a provider that has announced a pause.

Queries request pH, organic carbon, total nitrogen, sand, silt and clay, each at 0–5, 5–15 and 15–30cm and mean/5th/median/95th quantiles. Means are thickness-weighted over 0–30cm and then averaged equally across selected points. A partial depth profile is not silently labeled as a complete 0–30cm estimate. Selected sample points are public administrative locations, never visitor GPS.

Successful raw responses are atomically cached under `KrishiBondhuVision/data/soilgrids-cache/`, keyed by endpoint and full query. Retries preserve a minimum 13 seconds between requests, persist the last attempt time across restarts, use exponential backoff and respect numeric `Retry-After`; cached reruns make no network calls. Run one importer per cache directory. Failed responses are not marked successful. Each area's write is transactional; interruptions are resumable by repeating the command. Failed areas produce a nonzero exit status. `--offline` imports only existing cached responses. `--retries` accepts 0–5; `--interval` cannot be below 13 seconds. Public estimates are upserted, not duplicated, and real imports remove old sample properties while preserving reviewed manual/SRDI attributes.

Import updated WGS84 upazila polygons with `--boundaries path/to/upazilas.geojson`. By default each feature needs `id`, `parent_id`, `name_en`, `name_bn`, optional `centroid_lat` and `centroid_lng`; parents must already exist. For other field names, pass a JSON `--field-map` mapping these keys (with `lat`/`lng` as centroid keys) to the input property's names. Preserve HDX IDs to avoid orphaning saved profiles. This command does not automatically guess joins or create missing parent relationships.

The bundled catalog can be reproduced with `scripts/build-soil-admin-data.py --source-dir path/to/extracted-hdx --names-dir path/to/mit-name-files`. The first directory contains `bgd_admin0.geojson` through `bgd_admin3.geojson` from the HDX GeoJSON ZIP; the second contains `bd-divisions.json`, `bd-districts.json`, `bd-upazilas.json` and `LICENSE` from the referenced repository. Generated files include a source/transform manifest and SHA-256.

### Units and uncertainty

The [official ISRIC layer table](https://docs.isric.org/globaldata/soilgrids/SoilGrids_faqs_01.html) defines the stored units. The importer converts pH ×10 by `/10`, nitrogen cg/kg to total-N percent by `/1000`, SOC dg/kg to carbon percent by `/100`, and sand/silt/clay g/kg to percent by `/10`. It preserves texture fractions; an unverified texture classifier is not used. **Total nitrogen is not plant-available N**. SoilGrids does not provide available P or exchangeable K; those stay unknown unless imported from a reviewed source or entered from a lab report.

Organic carbon is not silently equated to organic matter. Default OM is unknown. An agronomist may explicitly approve `--soc-to-om-factor 1.724` or another supported factor, recorded in the property method; this conversion is an assumption and confidence is capped at 0.4. [USDA's laboratory manual](https://www.nrcs.usda.gov/sites/default/files/2022-10/SSIR45.pdf) documents conventional estimation, while soil-specific calibration is still required.

The UI confidence index is an **uncalibrated heuristic**, not a statistical probability: `min(0.8, 1 / (1 + (Q95-Q05)/max(mean, epsilon)))`, using the most conservative sample. Missing quantile bounds yield 0.2. Raw quantiles are retained for later review. Averaged depth quantiles are a summary of depth intervals, not a formal prediction interval for the entire area. Confidence does not establish field-level accuracy.

### SRDI/AEZ merge

Copy `api/soil_data/srdi-template.csv` and add reviewed rows. Required: `upazila_id`, `confidence` (0–1), `source_url`, `updated_at`, `verified=true`. Optional: `aez_code`, bilingual AEZ names, `salinity_level` (`low|medium|high|very_high`), `drainage_class` (`fast|moderate|slow|waterlogged`; `well` is accepted and normalized to `moderate`), `problem_flags` separated with `|`. Unknown area IDs, unreviewed rows and invalid categories fail validation. Example invocation:

```powershell
KrishiBondhuVision/.venv/Scripts/python.exe scripts/ingest-soil-data.py --srdi path/to/reviewed-srdi.csv
```

Nothing is submitted to SRDI or DAE by this importer. The source URL is provenance, not fetched content. Have an agronomist confirm the observation date, area representativeness and permission to redistribute it.

## Thresholds, score and fertilizer rules

`api/soil_data/thresholds.json` is the single numeric configuration for nutrient levels, acidity, ideal-range displays, score weights, confidence boundaries and land-area conversions. Bounds are exclusive on the upper side: a value equal to a cutoff enters the next class. Null values remain `unknown`. All current cutoffs are sample defaults pending method-specific review.

The health indicator is a weighted mean of available acidity/N/P/K/OM class points, rounded to 0–100; it requires at least three measured/estimated properties. Each weight is currently 1. Sample points: low 35, medium 70, high 100, very-high 75; acidity points: strongly acidic 20, acidic 55, balanced 100, alkaline 50. Unknown properties are excluded, not scored as zero. The sentence verdict uses `score.verdict.good_at` (70) and `fair_at` (45) from the same configuration, returned as the API's `verdict` localization key. This is a documented display heuristic, not an SRDI soil-health index, and it does not measure yield potential. Even after importing real SoilGrids values, classifications, score and crop conditions remain sample methodology; the API exposes `methodology_is_sample:true` and a `sample_methodology` warning until that configuration is reviewed. Only set `thresholds.is_sample=false` after agronomist approval of that methodology.

To add a crop, add a `crop_suitability` row with a stable ID, bilingual names, season (`rabi|kharif1|kharif2`) and JSON conditions: `ph` interval, allowed `textures`, `salinity` and `drainage` lists. Missing conditions in the area profile downgrade matching to “Possible” with insufficient-data reasoning. Keep `is_sample=1` until reviewed. The current crop fixture set is defined in `seed.json`.

Fertilizer lookup uses the N/P/K/OM class tuple in that order, joined with `/`, e.g. `low/medium/high/low`. Add rows per crop and soil class with fertilizer product name, **product kilograms** per hectare, and schedule fractions summing to one. Exact class rows take precedence over the `*` generic sample set. Review a complete class-specific set together; the engine does not sum a generic and specific dose or duplicate the same fertilizer. Conflicting reviewed rules with different doses/schedules return an unavailable plan. Non-sample recommendations are withheld unless `thresholds.is_sample=false` and pH/N/P/K/OM are complete, non-sample inputs; approved fertilizer rows alone do not make incomplete soil data suitable for a prescription. Seed plans remain display-only examples. Include original guide page/table, analytical methods, variety, yield goal, product composition and reviewer/date in provenance. Restart after replacing configuration/seeds; existing databases need an explicit reviewed SQL migration because init never overwrites data.

Server-side conversion uses 1 acre = 4046.8564224m², 100 decimals per acre, **33 decimals per bigha**, 1 hectare = 10000m². Amounts are product kg for one selected land unit; split fractions apply to that amount. Bigha varies regionally, so the 33-decimal basis must remain visible. Do not round small amounts to zero or confuse elemental nutrients with fertilizer product mass.

## API and privacy

- `GET /api/areas?parent=bd`: divisions; parent division ID gives districts; district ID gives admin3 units. Names are bilingual where an exact source-name join exists; translations still need local review.
- `POST /api/soil/resolve-location` with `{lat,lng}`: the browser's location lookup, validating Bangladesh polygon coverage and resolving admin3 by point-in-polygon. POST keeps coordinates out of URL histories and access-log query strings. Returns a localization key on outside-country/uncovered-area failures.
- `GET /api/soil/by-location?lat=&lng=`: compatible lookup for existing clients. A dedicated Uvicorn access-log filter redacts its query parameters; prefer POST for new clients. Neither lookup response/request may enter browser/local caches.
- `GET /api/soil/by-area/{upazilaId}`: same result for a manual selection, including fallback (`upazila|district|aez|none`), property sources, confidence, warnings and `is_sample`.
- `POST /api/soil/recommendations`: `{upazilaId,crop,refinements?}`; optional `soil_feel`, `drainage`, and `optional_lab_values:{ph,N,P,K,om}`. Lab units must match threshold methods (total N %, available P mg/kg, exchangeable K cmol/kg, OM %). Reported properties override estimates with “your test” provenance; this does not verify a document or raise confidence of untested properties.

Only the resolved area ID, chosen crop, results and voluntary refinements are saved in browser profile storage; raw visitor GPS is not persisted. GPS parameters exist transiently in the POST request body. The API returns `Cache-Control: no-store` for coordinate lookup/refinements, including validation and lookup failures; application audit entries use only URL paths. The compatibility GET is redacted in Uvicorn logs, but operators must also configure proxy/platform access logs to redact GPS query parameters since framework code cannot control third-party HTTP logging. No user coordinate opt-in feature is introduced.

No-data behavior is honest and property-wise: upazila observations → known district profile → assigned AEZ profile → unknown values. A local observation can therefore coexist with missing-property estimates from the district or AEZ. Each property exposes `scope`, its own date and confidence; district/AEZ confidence is capped. The system never substitutes the nearest arbitrary profile or a national fictional average. Offline behavior uses a previously cached resolved result with a visible stale/offline banner. A first-time offline user still needs an initial result.

## Verification

```powershell
KrishiBondhuVision/.venv/Scripts/python.exe -m unittest discover -s scripts -p test_soil_ingestion.py -v
Push-Location KrishiBondhuVision
.venv/Scripts/python.exe -m unittest discover -s scripts -p test_soil.py -v
Pop-Location
```

Ingestion checks cover official-unit conversion, null/partial depth handling, retry, durable cache reuse after restart, failed-response exclusion, polygon holes, inside-boundary sampling, sample removal on real import, drainage vocabulary normalization, and geographic counts. API/domain tests cover threshold classes, score, conversions, polygon resolution, fertilizer lookup, route validation and refinements.

From `KrishiBondhuWeb`, run frontend checks:

```powershell
npx bun test
npx tsc --noEmit
npx eslint src/routes/dashboard/soil.tsx src/components/dashboard/soil-summary.tsx src/lib/soil-api.ts src/lib/soil-i18n.ts src/lib/soil-profile.ts
npx bun run build
```

Scope lint to the changed soil files (adjust paths if modules are reorganized); the repository also has documented pre-existing lint errors in other pages. The full `npx bun run lint` remains useful to distinguish those existing issues from regressions. Component/API-state tests run in the Bun suite. Optional browser checks use `scripts/test_soil_browser.py` with local Vite on :8080 and FastAPI on :8000. Install Python `playwright` and `pypdf`, then install Chromium with `python -m playwright install chromium` and run the script from the repository root. Optional `pymupdf` adds a PDF background-contrast check. Supply dummy local-only `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` values to Vite; its identity requests are intercepted in-browser, so no real account or cloud write is made. Never put test configuration in a production deployment. External AI/weather/market responses are stubbed; these checks do not validate agronomic correctness or live AI quality.

Verified locally on **2026-12-04**: 27 Bun tests, 24 backend/domain/API tests, 11 ingestion tests, TypeScript, scoped ESLint/Prettier and the production client/SSR build passed. The isolated browser script passed 14 flows covering Bangla/English, denied GPS/manual selection, outside-Bangladesh GPS, no-data disclosure, refinements across reload and crop changes, exact failed-request retries, saved/offline reports, dashboard and calendar integration, GPS privacy, a 390px mobile viewport, four-page PDF export and the actual Advisor request body. Changing the Advisor district excludes mismatched saved soil context. Unsupported calendar crops show an unavailable message without unrelated crop cards. Sample crop/rating rules remain labeled after user refinements replace sample soil values. Hosted deployment is separate: upload the REST API files and configure `VITE_SOIL_API_URL` before deploying the web client.

## Data that needs agronomist verification

- Replace every sample area profile; verify field representativeness, date/depth, analytical method, lab provenance and sampling uncertainty. Do not call sample numbers measured data.
- Verify all nutrient cutoffs and ideal ranges against Bangladesh SRDI/BARC analytical methods, crop and season. Confirm how total N should inform a plant-available nutrient decision.
- Approve any SOC→OM conversion and texture classifier. Preserve unknowns until an approved method exists.
- Supply reviewed AEZ assignments, soil notes, salinity, drainage and problem flags. Administrative areas can span AEZs; one code is a simplification.
- Replace every seed fertilizer dose/split with reviewed BARC FRG recommendations by crop, variety, yield goal, soil class and product composition; include guide references and local constraints. SoilGrids alone cannot justify a precise fertilizer prescription.
- Validate crop tolerance ranges and “Excellent/Good/Possible” terminology for local varieties, seasons, irrigation and drainage.
- Validate or replace the health-score rubric and confidence heuristic; neither is an official or calibrated agronomic measure.
- Review missing Bangla place names, crop/fertilizer translations, current administrative changes, and border simplification with local users.

Recommended follow-up: reviewed union-level profiles, SRDI Soil Health Card imports with method metadata, cloud profile synchronization with authorization rules, calibrated uncertainty from representative field samples, and a deliberate SMS/offline distribution workflow.
