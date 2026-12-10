# District and GPS weather

The local weather page supports all 64 Bangladesh districts across eight divisions, with English/Bangla names, modern and legacy spelling aliases, searchable division groups, farm-profile selection and optional device GPS. Selecting another district changes only the weather view; it does not overwrite the farm profile. GPS coordinates stay in page memory and are sent to OpenWeather for the requested forecast; the page does not save them to local storage.

District coordinates represent the district DC-office reference point, not district boundaries, an area average, or every farm. They come from the pinned MIT-licensed Bangladesh GeoCode dataset. Source, hashes and license are bundled in `KrishiBondhuWeb/src/data/bd-districts-source.md`; the API carries an identical dataset and attribution for standalone deployment. Coordinates are sent without rounding; the page rounds only the displayed coordinate label. GPS targeting still depends on device accuracy and weather-provider resolution.

The frontend uses the existing `VITE_OPENWEATHER_API_KEY` for two independent OpenWeather products: `/data/2.5/weather` for actual current observations and `/data/2.5/forecast` for five days of three-hour forecast intervals. Neither a paid seven-day product nor a new provider is required. Data refreshes every ten minutes while the page is open. Each request has a fifteen-second timeout and is cancelled when changing location. Missing current or forecast products remain explicitly unavailable; the other product can still be shown. Failed refreshes identify retained data and its original retrieval time. No sample weather is substituted on the page.

Observation time, retrieval time, selected coordinates and Bangladesh local time are displayed separately. Details include temperature/feels-like, humidity, wind direction/speed/gust, pressure, cloud cover, visibility, sunrise/sunset, daily forecast interval temperature extrema, maximum interval rain probability, interval rainfall totals, a selected-day temperature/rain chart and an equivalent accessible three-hour table. Daily groups use `Asia/Dhaka` from provider Unix timestamps. Edge days are labeled partial; forecasts can span six calendar dates because five days is a duration. Rain probability is not rain intensity; rainfall amounts refer to available three-hour intervals, not complete-day measured rain.

The same directory is used by profile district choices, Today's Brief and advisor current-weather context. Provider observation and original retrieval timestamps are preserved through the district cache. App-compatible `/weather/forecast` and `/api/weather/forecast` use all 64 reference points and support aliases; unsupported districts return HTTP 422. Their existing app fields remain forecast values, with additive location/forecast provenance. The older app-compatible provider-failure stub is still labeled with `_note`; it is separate from the web weather page and is not a live observation.

This change is local. Hosted frontend changes require a Vercel rebuild; hosted app API changes require a separate Space upload. Weather resolution is not certified field-level accuracy or a crop-specific agronomy recommendation.

Checks:

```powershell
# KrishiBondhuWeb
bun test
bun x --no-install tsc --noEmit
bun run build

# KrishiBondhuVision
.\.venv\Scripts\python.exe -m unittest api.test_weather_locations -v

# Repo root; system Python with Playwright and an installed browser
python scripts/test_weather_browser.py
```

The browser check intercepts provider requests with labeled deterministic fixtures; it creates no real account and does not consume weather quota. Unit tests cover every district, aliases, exact coordinate requests, units, Bangladesh midnight grouping, incomplete forecasts, partial errors and preserved timestamps.
