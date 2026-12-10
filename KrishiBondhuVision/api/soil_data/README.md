# Soil data status

`seed.json` and `thresholds.json` are **UNVERIFIED SAMPLE / PLACEHOLDER AGRONOMIC DATA**. Their soil values, crop conditions, fertilizer amounts, split dates and score rubric demonstrate the interface and API. They are not measured area profiles or BARC-endorsed prescriptions. TODO: replace and verify every agronomic fixture with an SRDI/DAE agronomist before field use. All seed fertilizer rows must retain `is_sample=true` until verified against crop, variety, yield target, analytical method and soil class in the BARC FRG.

`admin-areas.json.gz` contains real, dated **geographic** data, not sample agronomy: OCHA COD-AB Bangladesh v03, from BBS/OCHA via HDX, licensed CC BY 3.0 IGO. It includes country, eight divisions, 64 districts and 507 admin3 units (495 upazilas plus 12 city corporations). Polygons were simplified by 0.0001 degrees (~11m north-south); borders remain approximate. See `admin-areas-source.json` for attribution, source, SHA-256 and 136 unmatched Bangla names that deliberately retain English. Geographic catalog coverage does not imply soil-data coverage.

Community administrative Bangla labels are from Fahim Reza and contributors' `bangladesh-geojson` reference files under MIT; retained license is `ADMIN-NAMES-LICENSE.txt`. These names were joined by normalized exact English name within district. Review dated boundaries, missing names and administrative changes before official use.

`srdi-template.csv` is intentionally header-only: no salinity, drainage or AEZ assignment is fabricated. Fill reviewed rows with provenance and `verified=true`; see [soil-analysis documentation](../../../docs/soil-analysis.md).

ISRIC SoilGrids REST was announced temporarily paused when verified on 2026-12-04. The ingestion script caches/retries/throttles but cannot supply missing data while the provider is down. SoilGrids predicts total nitrogen, not plant-available nitrogen, and does not supply available phosphorus or potassium. Unknown properties stay unknown. Organic matter is not silently inferred from organic carbon.
