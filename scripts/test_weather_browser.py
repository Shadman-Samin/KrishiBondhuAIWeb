"""Smoke-test local weather UI with isolated headless browsers and provider fixtures.

Run Vite on :8080, then use the system Python (with Playwright installed):
  python scripts/test_weather_browser.py
  python scripts/test_weather_browser.py --browser firefox

No personal browser profile, account, provider request, or API key is saved.
Screenshots use a temporary directory. Coordinates below are public test points.
"""
from __future__ import annotations

import argparse
import json
import re
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
DISTRICTS = json.loads((ROOT / "KrishiBondhuWeb/src/data/bd-districts.json").read_text(encoding="utf-8"))
BY_NAME = {district["name"]: district for district in DISTRICTS}
GPS = {"latitude": 24.1234567, "longitude": 90.7654321, "accuracy": 17}
INIT = """(() => {
  localStorage.setItem('kb_demo_user_v1', 'demo-aman');
  localStorage.setItem('lang', 'en');
  window.__weatherGPSMode = 'success';
  navigator.geolocation.getCurrentPosition = (success, failure) => {
    const fix = {coords: {latitude: 24.1234567, longitude: 90.7654321, accuracy: 17}};
    if (window.__weatherGPSMode === 'denied') failure({code: 1});
    else if (window.__weatherGPSMode === 'delayed') window.__completeWeatherGPS = () => success(fix);
    else success(fix);
  };
})();"""


class Provider:
    def __init__(self):
        self.requests = []
        self.failures = set()
        now = datetime.now(timezone.utc).replace(microsecond=0)
        self.start = now.replace(minute=0, second=0) + timedelta(hours=3 - now.hour % 3)
        if (self.start + timedelta(hours=6)).hour == 0:
            self.start += timedelta(hours=3)

    def fulfill(self, route):
        parsed = urlsplit(route.request.url)
        query = parse_qs(parsed.query)
        endpoint = parsed.path.rsplit("/", 1)[-1]
        lat, lon = float(query["lat"][0]), float(query["lon"][0])
        self.requests.append((endpoint, lat, lon))
        if endpoint in self.failures:
            route.fulfill(status=503, json={"message": "isolated test unavailable"})
            return
        district = next((item for item in DISTRICTS if (item["lat"], item["lon"]) == (lat, lon)), None)
        temp = {"Feni": 21, "Dhaka": 26, "Cox's Bazar": 29}.get(district and district["name"], 24)
        current = {
            "dt": int(time.time()),
            "main": {"temp": temp, "feels_like": temp + 0.5, "humidity": 73, "pressure": 1015},
            "weather": [{"main": "Mist", "description": "mist"}],
            "wind": {"speed": 5, "gust": 8, "deg": 180},
            "clouds": {"all": 30}, "visibility": 8000,
            "sys": {"sunrise": int(time.time()) - 3600, "sunset": int(time.time()) + 21600},
        }
        if endpoint == "weather":
            route.fulfill(json=current)
        else:
            intervals = []
            for index in range(40):
                interval = self.start + timedelta(hours=index * 3)
                intervals.append({
                    **current, "dt": int(interval.timestamp()),
                    "dt_txt": interval.strftime("%Y-%m-%d %H:%M:%S"),
                    "main": {**current["main"], "temp": temp + index / 10, "temp_min": temp, "temp_max": temp + 4},
                    "pop": (index % 4) / 10,
                    **({"rain": {"3h": 1.25}} if index % 3 == 0 else {}),
                })
            route.fulfill(json={"list": intervals, "city": {"timezone": 21600}})


def no_overflow(page):
    dimensions = page.evaluate("""() => ({
      screen: innerWidth, document: document.documentElement.scrollWidth,
      main: document.querySelector('main').clientWidth,
      content: document.querySelector('main').scrollWidth,
    })""")
    assert dimensions["document"] <= dimensions["screen"] + 1, dimensions
    assert dimensions["content"] <= dimensions["main"] + 1, dimensions


def choose(page, name):
    page.locator("#weather-search").fill("")
    page.locator("#weather-district").select_option(name)


def run(base, engine, executable=None):
    expect.set_options(timeout=20000)
    artifacts = Path(tempfile.mkdtemp(prefix=f"krishi-weather-{engine}-"))
    provider = Provider()
    passed = []

    def check(label):
        passed.append(label)
        print(f"PASS: {label}", flush=True)

    with sync_playwright() as playwright:
        browser = getattr(playwright, engine).launch(
            headless=True, **({"executable_path": executable} if executable else {}),
        )
        context = browser.new_context(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
        context.add_init_script(INIT)
        context.route("https://api.openweathermap.org/data/2.5/**", provider.fulfill)
        context.route(re.compile(r"https://fonts\.(?:googleapis|gstatic)\.com/"), lambda route: route.abort())
        context.route(re.compile(r"https://(?:identitytoolkit|securetoken)\.googleapis\.com/"), lambda route: route.abort())
        page = context.new_page()
        page.set_default_timeout(20000)
        app_errors = []
        page.on("pageerror", lambda error: app_errors.append(str(error)))
        try:
            page.goto(f"{base}/dashboard/weather", wait_until="domcontentloaded", timeout=90000)
            expect(page.get_by_role("heading", name="Know your local sky", exact=True)).to_be_visible()
            current = page.locator('section[aria-labelledby="current-weather-heading"]')
            expect(current).to_contain_text("Comilla")
            expect(page.locator("#weather-district optgroup option")).to_have_count(64)
            expect(page.locator("#weather-district optgroup")).to_have_count(8)
            check("64 district options grouped into eight divisions; demo farm district loads")

            for query, expected, count in [("Cumilla", "Comilla", 1), ("Chattogram", "Chittagong", 11), ("ফেনী", "Feni", 1), ("কক্সবাজার", "Cox's Bazar", 1)]:
                page.locator("#weather-search").fill(query)
                expect(page.locator("#weather-district optgroup option")).to_have_count(count)
                expect(page.locator("#weather-district optgroup option").filter(has_text=expected)).to_have_attribute("value", expected)
            check("English aliases and Bangla search resolve the intended district")

            for name, temp in [("Feni", 21), ("Dhaka", 26), ("Cox's Bazar", 29)]:
                choose(page, name)
                expect(current).to_contain_text(name)
                expect(current).to_contain_text(f"{temp}°")
                coordinates = (BY_NAME[name]["lat"], BY_NAME[name]["lon"])
                assert all((endpoint, *coordinates) in provider.requests for endpoint in ("weather", "forecast"))
                print(f"REQUEST: weather+forecast lat={coordinates[0]} lon={coordinates[1]}", flush=True)
            expect(current).to_contain_text("mist", ignore_case=True)
            check("Different districts request exact directory coordinates and show distinct current observations")

            daily = page.locator('section[aria-labelledby="daily-weather-heading"] button')
            expect(daily).to_have_count(6)
            table = page.locator('section[aria-labelledby="weather-interval-heading"]')
            before_day, before_values = table.locator("h2").inner_text(), table.locator("tbody").inner_text()
            daily.nth(1).click()
            expect(daily.nth(1)).to_have_attribute("aria-pressed", "true")
            expect(table.locator("h2")).not_to_have_text(before_day)
            assert table.locator("tbody").inner_text() != before_values
            expect(table.locator("tbody tr")).to_have_count(8)
            chart = page.locator('section[aria-labelledby="weather-chart-heading"]')
            expect(chart).to_contain_text("Selected day")
            assert chart.locator(".recharts-bar-rectangle").count() == table.locator("tbody tr").count()
            expect(daily.last).to_contain_text("Partial day")
            check("Daily selection changes the matching chart/table and labels partial forecast days")

            no_overflow(page)
            page.locator("main").evaluate("element => element.scrollTop = 0")
            page.screenshot(path=str(artifacts / "desktop.png"))
            page.set_viewport_size({"width": 390, "height": 844})
            page.locator("main").evaluate("element => element.scrollTop = 0")
            no_overflow(page)
            page.screenshot(path=str(artifacts / "mobile-390.png"))
            check("Desktop and 390px mobile layouts contain page overflow; forecast table scrolls internally")
            page.set_viewport_size({"width": 1440, "height": 1000})

            page.get_by_role("button", name="Toggle language", exact=True).click()
            expect(page.get_by_role("heading", name="আপনার এলাকার আবহাওয়া", exact=True)).to_be_visible()
            expect(current).to_contain_text("হালকা কুয়াশা")
            page.get_by_role("button", name="Toggle language", exact=True).click()
            check("Bangla heading and detailed observed condition translate")

            provider.failures = {"weather", "forecast"}
            choose(page, "Pabna")
            expect(page.get_by_role("heading", name="Weather update unavailable", exact=True)).to_be_visible()
            expect(current).to_have_count(0)
            expect(daily).to_have_count(0)
            expect(chart).to_have_count(0)
            check("Unavailable new district clears previous-location conditions and forecast without example fallback")

            provider.failures = {"weather"}
            choose(page, "Rangpur")
            expect(page.get_by_text("Current observations are unavailable. The forecast below is still available.", exact=True)).to_be_visible()
            expect(current).to_have_count(0)
            expect(daily.first).to_be_visible()
            check("Current-product failure preserves only available forecast values")

            provider.failures = {"forecast"}
            choose(page, "Khulna")
            expect(current).to_contain_text("Khulna")
            expect(page.get_by_text("The five-day forecast is unavailable. Please refresh to try again.", exact=True)).to_be_visible()
            expect(daily).to_have_count(0)
            check("Forecast-product failure preserves current observations without fabricated daily values")

            provider.failures = {"weather", "forecast"}
            page.get_by_role("button", name="Refresh", exact=True).click()
            expect(page.get_by_text("Refresh failed. Showing the last retrieved weather below; check the observation and forecast dates.", exact=True)).to_be_visible()
            expect(current).to_contain_text("Khulna")
            check("Failed refresh explicitly labels retained last-success data")

            provider.failures = set()
            page.evaluate("window.__weatherGPSMode = 'denied'")
            page.get_by_role("button", name="Use my location", exact=True).click()
            expect(page.get_by_role("alert").filter(has_text="Location permission was denied")).to_be_visible()
            expect(current).to_contain_text("Khulna")
            page.evaluate("window.__weatherGPSMode = 'success'")
            page.get_by_role("button", name="Use my location", exact=True).click()
            expect(current).to_contain_text("Your GPS location")
            expect(page.locator(".weather-page")).to_contain_text("GPS accuracy ±17 m")
            assert all((endpoint, GPS["latitude"], GPS["longitude"]) in provider.requests for endpoint in ("weather", "forecast"))
            print(f"REQUEST: weather+forecast lat={GPS['latitude']} lon={GPS['longitude']}", flush=True)
            check("Denied GPS retains district; successful GPS requests exact device coordinates")

            choose(page, "Dhaka")
            expect(current).to_contain_text("Dhaka")
            page.evaluate("window.__weatherGPSMode = 'delayed'")
            page.get_by_role("button", name="Use my location", exact=True).click()
            expect(page.get_by_role("button", name="Locating…", exact=True)).to_be_disabled()
            choose(page, "Feni")
            expect(current).to_contain_text("Feni")
            requests_before = len(provider.requests)
            page.evaluate("window.__completeWeatherGPS()")
            page.wait_for_timeout(150)
            expect(page.locator("#weather-district")).to_have_value("Feni")
            expect(current).to_contain_text("Feni")
            assert len(provider.requests) == requests_before, "Late GPS issued a request after manual district selection"
            check("Delayed GPS cannot override a newer manual district selection")

            assert not app_errors, "Browser page errors: " + "; ".join(app_errors)
            print(f"RESULT: {len(passed)} checks passed ({engine}); screenshots: {artifacts}", flush=True)
        except Exception:
            page.screenshot(path=str(artifacts / "failure.png"))
            print(f"Failure screenshot: {artifacts / 'failure.png'}", flush=True)
            raise
        finally:
            context.close()
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8080")
    parser.add_argument("--browser", choices=("chromium", "firefox"), default="chromium")
    parser.add_argument("--executable", help="Optional installed Playwright browser binary; always headless and isolated")
    args = parser.parse_args()
    run(args.base.rstrip("/"), args.browser, args.executable)
