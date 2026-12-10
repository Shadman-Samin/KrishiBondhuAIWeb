# Bangladesh weather reference locations

`weather_districts.json` bundles all 64 districts across eight divisions for API-only deployments. It is an exact copy of the monorepo's `KrishiBondhuWeb/src/data/bd-districts.json`. Coordinates and Bengali names are adapted from [Bangladesh GeoCode](https://github.com/nuhil/bangladesh-geocode/tree/c4b950b5cd2a65d42d75b12f7fad459e12777df6), MIT licensed, retrieved 2026-12-10.

Pinned source files:

- [Districts](https://raw.githubusercontent.com/nuhil/bangladesh-geocode/c4b950b5cd2a65d42d75b12f7fad459e12777df6/districts/districts.json), SHA-256 `966edc85af81d49bf3caf8bcde6b33949341fbe87de26693a8b8a2b0006cc4b8`.
- [Divisions](https://raw.githubusercontent.com/nuhil/bangladesh-geocode/c4b950b5cd2a65d42d75b12f7fad459e12777df6/divisions/divisions.json), SHA-256 `b0d392e7643d31b39a32ccd4c651a404253a361766b419e107ed0438b9085903`.

The upstream README describes district coordinates as District Commissioner's (DC) office points. We preserve its numeric coordinates; we have not independently surveyed them or certified the upstream positional-accuracy claim. Each point represents a district reference location, not every farm or an area average.

English names Comilla, Chittagong and Jessore stay compatible with saved profiles; modern Cumilla, Chattogram and Jashore and other spelling variants resolve to the same district. Divisions use the upstream modern names. `code` preserves the upstream BBS/UN P-code. Coordinates are not rounded before requesting weather.

The app-compatible weather endpoint requests OpenWeather's [five-day / three-hour forecast](https://openweathermap.org/forecast5) at the selected reference point. Forecast dates are grouped in Asia/Dhaka; the legacy response fields summarize forecast slots, not measured current conditions. Existing provider-failure responses retain their `_note` and example values. Those fallbacks and the generic advisory rules are separate from this district-resolution change.

## Upstream license

The MIT License (MIT)

Copyright (c) 2014 Nuhil Mehdy

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
