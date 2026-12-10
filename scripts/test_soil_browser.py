"""Exercise the local soil UI against FastAPI, with Firebase REST isolated in-browser.

Run Vite on :8080 and FastAPI on :8000, then:
  python -m playwright install chromium
  python scripts/test_soil_browser.py

Vite needs its four VITE_FIREBASE_* config variables (test values are sufficient).
The test runner needs playwright and pypdf; optional PyMuPDF checks PDF contrast.
This script creates no real account: all Firebase identity/token requests are
intercepted. Soil requests use the running API and its explicitly marked data.
The final chat request is inspected with weather/market/AI replies stubbed.
Screenshots go to a temporary directory; no browser state or GPS trace is saved.
"""
from __future__ import annotations

import argparse
import base64
import json
import re
import sys
import tempfile
import time
from pathlib import Path
from urllib.parse import quote, urlsplit
from urllib.request import urlopen

from playwright.sync_api import Page, expect, sync_playwright


UID = "soil-browser-test-farmer"
EMAIL = "soil-browser-test@example.test"
GPS = {"latitude": 23.8583, "longitude": 90.2667}


def jwt() -> str:
    def encode(value):
        return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")
    now = int(time.time())
    return ".".join([
        encode({"alg": "none", "typ": "JWT"}),
        encode({"iss": "https://securetoken.google.com/soil-browser-test", "aud": "soil-browser-test",
                "auth_time": now, "user_id": UID, "sub": UID, "iat": now, "exp": now + 3600,
                "email": EMAIL, "email_verified": True,
                "firebase": {"identities": {"email": [EMAIL]}, "sign_in_provider": "password"}}),
        "test-signature",
    ])


def identity_stub(route):
    path = urlsplit(route.request.url).path
    if "signInWithPassword" in path:
        route.fulfill(json={"localId": UID, "email": EMAIL, "displayName": "Soil browser test",
                            "idToken": jwt(), "refreshToken": "browser-test-only", "expiresIn": "3600",
                            "registered": True})
    elif "accounts:lookup" in path:
        route.fulfill(json={"users": [{"localId": UID, "email": EMAIL, "displayName": "Soil browser test",
                                       "emailVerified": True, "providerUserInfo": [],
                                       "createdAt": "1700000000000", "lastLoginAt": "1700000000000"}]})
    elif path.endswith("/token"):
        route.fulfill(json={"user_id": UID, "id_token": jwt(), "refresh_token": "browser-test-only", "expires_in": "3600"})
    elif "projects" in path:
        route.fulfill(json={"authorizedDomains": ["localhost", "127.0.0.1"]})
    else:
        route.fulfill(status=400, json={"error": {"message": "TEST_IDENTITY_ENDPOINT_NOT_SUPPORTED"}})


def get_json(url):
    with urlopen(url, timeout=15) as response:
        return json.load(response)


def find_area(api, parent, name):
    suffix = f"?parent={quote(parent)}" if parent else ""
    areas = get_json(f"{api}/api/areas{suffix}")["areas"]
    return next(area for area in areas if area["name_en"].lower() == name.lower())


def sign_in(page: Page, base):
    page.goto(f"{base}/login?redirect=%2Fdashboard%2Fsoil", wait_until="domcontentloaded", timeout=90000)
    if page.get_by_text("Sign-in unavailable", exact=True).count():
        raise RuntimeError("Vite authentication is unconfigured. Restart Vite with test VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID and VITE_FIREBASE_APP_ID.")
    page.locator("#email").fill(EMAIL, timeout=60000)
    page.locator("#password").fill("TestPassword123!")
    page.locator("form button[type=submit]").click()
    expect(page.locator(".soil-page")).to_be_visible(timeout=60000)


def choose_area(page: Page, division, district, upazila, change=False, retry_failure=False):
    if change:
        page.get_by_role("button", name="পরিবর্তন", exact=True).click()
    form = page.locator(".soil-page form").first
    selects = form.locator("select")
    selects.nth(0).select_option(division["id"])
    expect(selects.nth(1)).to_be_enabled()
    selects.nth(1).select_option(district["id"])
    expect(selects.nth(2)).to_be_enabled()
    selects.nth(2).select_option(upazila["id"])
    form.get_by_role("button", name="মাটির তথ্য দেখুন", exact=True).click()
    if retry_failure:
        expect(page.get_by_role("alert")).to_contain_text("মাটির তথ্য আনা যায়নি")
        expect(page.locator("#soil-health")).to_have_count(0)
        page.get_by_role("button", name="আবার চেষ্টা করুন", exact=True).click()
    expect(page.locator("#soil-health")).to_be_visible(timeout=30000)


def current_report(page: Page):
    return page.evaluate("""() => {
      const key = Object.keys(localStorage).find(key => key.startsWith('kb_soil_last_v1_'));
      return key ? JSON.parse(localStorage.getItem(key)) : null;
    }""")


def assert_no_gps_storage(page: Page):
    saved = page.evaluate("""() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith('kb_soil_')))""")
    serialized = json.dumps(saved)
    assert str(GPS["latitude"]) not in serialized, "Raw latitude persisted"
    assert str(GPS["longitude"]) not in serialized, "Raw longitude persisted"
    assert not re.search(r'\\?"(?:latitude|longitude|coords|coordinates|lat|lng)\\?"\s*:', serialized), "GPS field persisted"


def run(base, api, executable=None):
    expect.set_options(timeout=30000)
    artifacts = Path(tempfile.mkdtemp(prefix="krishi-soil-browser-"))
    division = find_area(api, None, "Dhaka")
    district = find_area(api, division["id"], "Dhaka")
    savar = find_area(api, district["id"], "Savar")
    dhamrai = find_area(api, district["id"], "Dhamrai")
    passed = []
    def check(label):
        passed.append(label)
        print(f"PASS: {label}", flush=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, **({"executable_path": executable} if executable else {}))
        context = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="bn-BD", reduced_motion="reduce")
        context.route(re.compile(r"https://fonts\.(?:googleapis|gstatic)\.com/"), lambda route: route.abort())
        context.route(re.compile(r"https://(?:identitytoolkit|securetoken)\.googleapis\.com/"), identity_stub)
        context.add_init_script("""(() => {
          localStorage.setItem('theme', 'dark');
          const nativeGPS = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
          navigator.geolocation.getCurrentPosition = (...args) => window.__soilAllowNativeGPS
            ? nativeGPS(...args) : args[1]({ code: 1, message: 'Denied in isolated browser test' });
        })();""")
        page = context.new_page()
        page.set_default_timeout(15000)
        app_errors = []
        page.on("pageerror", lambda error: app_errors.append(str(error)))
        sign_in(page, base)
        expect(page.get_by_role("heading", name="মাটি চিনুন, নিশ্চিন্তে চাষ করুন।", exact=True)).to_be_visible()
        page.get_by_role("button", name="অবস্থান জানতে দিন", exact=True).click()
        expect(page.get_by_role("alert")).to_contain_text("অবস্থান পাওয়া যায়নি")
        context.route(f"**/api/soil/by-area/{savar['id']}",
                      lambda route: route.fulfill(status=503, json={"detail": "test_failure"}), times=1)
        choose_area(page, division, district, savar, retry_failure=True)
        assert current_report(page)["result"]["area"]["id"] == savar["id"]
        check("Bangla-first permission-denied/manual flow and first-request error retry")

        choose_area(page, division, district, dhamrai, change=True)
        expect(page.get_by_text("এই এলাকার মাটির পরীক্ষিত তথ্য এখনো নেই।", exact=False)).to_be_visible()
        assert current_report(page)["result"]["fallback"] == "none"
        check("No-data area is disclosed without made-up values")
        choose_area(page, division, district, savar, change=True)

        details = page.locator(".soil-page details").filter(has=page.locator("summary").filter(has_text="আপনার জমির সঙ্গে আরও মিলিয়ে নিন")).first
        details.locator("summary").first.click()
        details.get_by_text("আমার মাটি পরীক্ষার রিপোর্ট আছে", exact=True).click()
        lab_input = details.locator("input[type=number]").first
        lab_input.fill("7.1")
        with page.expect_response(lambda response: "/api/soil/recommendations" in response.url and response.request.method == "POST") as refined:
            details.get_by_role("button", name="মাটির তথ্য মিলিয়ে নিন", exact=True).click()
        assert refined.value.status == 200
        expect(page.locator("#soil-health")).to_be_visible()
        assert current_report(page)["result"]["profile"]["ph"]["value"] == 7.1
        assert current_report(page)["result"]["confidence"]["your_test"]
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#soil-health")).to_be_visible()
        crop_select = page.locator("section[aria-labelledby=fertilizer-title] select")
        with page.expect_response(lambda response: "/api/soil/recommendations" in response.url and response.request.method == "POST") as changed:
            crop_select.select_option("wheat")
        assert changed.value.status == 200
        expect(crop_select).to_have_value("wheat")
        assert current_report(page)["result"]["profile"]["ph"]["value"] == 7.1, "Crop change lost reloaded lab override"
        check("Lab refinement survives reload and crop change")

        # A retry must replay the failed crop/refinement request, not the unrefined area lookup.
        refinements_sent = []
        def fail_refinement_once(route):
            refinements_sent.append(route.request.post_data_json)
            if len(refinements_sent) == 1:
                route.fulfill(status=503, json={"detail": "test_failure"})
            else:
                route.continue_()
        page.route("**/api/soil/recommendations", fail_refinement_once)
        details.locator("summary").first.click()
        details.get_by_text("আমার মাটি পরীক্ষার রিপোর্ট আছে", exact=True).click()
        details.locator("input[type=number]").first.fill("7.2")
        details.get_by_role("button", name="মাটির তথ্য মিলিয়ে নিন", exact=True).click()
        expect(page.get_by_role("alert")).to_contain_text("মাটির তথ্য আনা যায়নি")
        assert current_report(page)["result"]["profile"]["ph"]["value"] == 7.1
        page.get_by_role("button", name="আবার চেষ্টা করুন", exact=True).click()
        expect(page.locator("#soil-health")).to_be_visible()
        assert len(refinements_sent) == 2 and refinements_sent[0] == refinements_sent[1]
        assert current_report(page)["result"]["profile"]["ph"]["value"] == 7.2
        assert current_report(page)["crop"] == "wheat"
        page.unroute("**/api/soil/recommendations", fail_refinement_once)
        check("Failed refinement retry preserves crop, lab input and last good report")

        context.set_offline(True)
        expect(page.get_by_role("status").filter(has_text="ইন্টারনেট নেই")).to_be_visible()
        expect(page.get_by_role("button", name="মাটির প্রতিবেদন হালনাগাদ করুন")).to_be_disabled()
        expect(page.locator("#soil-health")).to_be_visible()
        assert current_report(page)["result"]["profile"]["ph"]["value"] == 7.2
        context.set_offline(False)
        expect(page.get_by_role("status").filter(has_text="ইন্টারনেট নেই")).to_have_count(0)
        check("Offline state retains the cached report and disables network refresh")

        page.get_by_role("button", name="আমার প্রোফাইলে রাখুন", exact=True).click()
        assert_no_gps_storage(page)
        page.get_by_role("button", name="Toggle language").click()
        expect(page.get_by_role("heading", name="Know your soil. Grow with confidence.", exact=True)).to_be_visible()
        expect(page.get_by_text("Estimated for your area", exact=True).first).to_be_visible()
        page.get_by_role("button", name="Toggle language").click()
        check("English/Bangla toggle and saved profile")

        context.grant_permissions(["geolocation"], origin=base)
        context.set_geolocation({"latitude": 0, "longitude": 0})
        page.evaluate("window.__soilAllowNativeGPS = true")
        page.get_by_role("button", name="পরিবর্তন", exact=True).click()
        page.get_by_role("button", name="অবস্থান জানতে দিন", exact=True).click()
        expect(page.get_by_role("alert")).to_contain_text("এই সেবা বাংলাদেশের জন্য")
        expect(page.locator("#soil-health")).to_be_visible()
        check("Outside-Bangladesh GPS shows an explicit message and retains the last report")

        context.set_geolocation(GPS)
        # Refresh Chromium's cached fix after changing the emulated OS location.
        page.evaluate("() => new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(() => resolve(true), reject, { maximumAge: 0 }))")
        with page.expect_response(lambda response: "/api/soil/resolve-location" in response.url) as located:
            page.get_by_role("button", name="অবস্থান জানতে দিন", exact=True).click()
        assert located.value.status == 200, "Restart FastAPI if POST /api/soil/resolve-location is unavailable"
        assert located.value.request.method == "POST"
        assert "?" not in located.value.request.url, "GPS must not enter URL logs"
        expect(page.locator("#soil-health")).to_be_visible()
        assert current_report(page)["result"]["area"]["id"] == savar["id"]
        assert_no_gps_storage(page)
        check("GPS resolves area through POST without persisted coordinates")

        page.screenshot(path=str(artifacts / "soil-desktop.png"), full_page=True)
        page.set_viewport_size({"width": 390, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile page overflows horizontally"
        page.screenshot(path=str(artifacts / "soil-mobile.png"), full_page=True)
        check("390px mobile layout has no horizontal overflow")

        page.set_viewport_size({"width": 1440, "height": 1000})
        page.get_by_role("button", name="Toggle language").click()
        expect(page.get_by_role("heading", name="Know your soil. Grow with confidence.", exact=True)).to_be_visible()
        page.emulate_media(media="print")
        pdf_path = artifacts / "soil-report.pdf"
        page.pdf(path=str(pdf_path), format="A4", print_background=True)
        page.emulate_media(media="screen")
        from pypdf import PdfReader
        pdf = PdfReader(pdf_path)
        pdf_text = "\n".join(part.extract_text() for part in pdf.pages)
        assert "Your fertilizer plan" in pdf_text, "PDF clipped the fertilizer plan"
        assert "SRDI" in pdf_text and "DAE" in pdf_text, "PDF clipped the final disclaimer"
        assert "Estimated for your area" in pdf_text, "PDF omitted estimate disclosure"
        try:
            import pymupdf
        except ImportError:
            pass
        else:
            with pymupdf.open(pdf_path) as rendered:
                for pdf_page in rendered:
                    pixels = rendered[pdf_page.number].get_pixmap(matrix=pymupdf.Matrix(0.15, 0.15)).samples
                    assert sum(pixels) / len(pixels) > 180, "PDF retains a dark background under its print ink"
        check(f"PDF includes fertilizer plan, estimate label and final disclaimer ({len(pdf.pages)} pages)")
        page.get_by_role("button", name="Toggle language").click()

        captured = []
        def chat_stub(route):
            captured.append(route.request.post_data_json)
            route.fulfill(content_type="text/event-stream", body='data: {"choices":[{"delta":{"content":"Browser test reply"}}]}\n\ndata: [DONE]\n\n')
        page.route("**/chat/stream", chat_stub)
        page.route("**/market-prices", lambda route: route.fulfill(json={"rows": [], "sources": [], "updated_at": "2026-12-04"}))
        page.route("https://api.openweathermap.org/**", lambda route: route.abort())
        page.get_by_role("button", name="আমার প্রোফাইলে রাখুন", exact=True).click()
        page.goto(f"{base}/dashboard", wait_until="domcontentloaded")
        summary = page.get_by_role("region", name="আপনার মাটির সারাংশ")
        expect(summary).to_contain_text("সাভার")
        expect(summary).to_contain_text("যাচাই না করা নমুনা")
        summary.get_by_role("link", name="মাটির তথ্য দেখুন").click()
        expect(page.locator("#soil-health")).to_be_visible()
        page.locator(".soil-page article").filter(has=page.get_by_role("heading", name="গম", exact=True)).get_by_role("link").click()
        expect(page).to_have_url(re.compile(r"/dashboard/crop-calendar\?crop=Wheat"))
        expect(page.get_by_role("heading", level=3)).to_have_count(1)
        expect(page.get_by_role("heading", level=3, name="গম", exact=True)).to_be_visible()
        page.goto(f"{base}/dashboard/crop-calendar?crop=not-in-calendar", wait_until="domcontentloaded")
        expect(page.get_by_text("এই ফসলের বিস্তারিত পঞ্জিকা এখনও নেই।", exact=False)).to_be_visible()
        expect(page.get_by_role("heading", level=3)).to_have_count(0)

        # Tested inputs can remove the sample-data flag while the matching rubric remains sample.
        profile_key = f"kb_soil_profile_v1_{UID}"
        original_profile = page.evaluate("key => localStorage.getItem(key)", profile_key)
        tested_profile = json.loads(original_profile)
        tested_profile["result"]["is_sample"] = False
        tested_profile["result"]["methodology_is_sample"] = True
        for crop in tested_profile["result"]["crops"]:
            crop["is_sample"] = True
        page.evaluate("([key, value]) => localStorage.setItem(key, value)",
                      [profile_key, json.dumps(tested_profile)])
        page.reload(wait_until="domcontentloaded")
        saved_crops = page.locator("section").filter(has=page.get_by_role("heading", name="সংরক্ষিত মাটির তথ্য অনুযায়ী ফসল"))
        expect(saved_crops.get_by_role("link")).to_have_count(len(tested_profile["result"]["crops"]))
        for crop_link in saved_crops.get_by_role("link").all():
            expect(crop_link).to_contain_text("যাচাই না করা নমুনা")
        page.goto(f"{base}/dashboard", wait_until="domcontentloaded")
        expect(page.get_by_role("region", name="আপনার মাটির সারাংশ")).to_contain_text("মূল্যায়নের নিয়ম নমুনাভিত্তিক")
        page.evaluate("([key, value]) => localStorage.setItem(key, value)", [profile_key, original_profile])
        check("Sample crop/rating disclosures survive non-sample soil inputs")

        page.goto(f"{base}/dashboard/soil", wait_until="domcontentloaded")
        expect(page.locator("#soil-health")).to_be_visible()
        check("Saved dashboard summary and crop-specific calendar links")

        page.locator('a[href*="/dashboard/chat?soil=true"]').click()
        expect(page).to_have_url(re.compile(r"/dashboard/chat\?soil=true"))
        chat_input = page.locator('form input:not([type="radio"]):not([type="number"])')
        expect(chat_input).to_have_value(re.compile("সাভার"))
        with page.expect_response(lambda response: "/chat/stream" in response.url):
            page.locator("form button[type=submit]").click()
        assert captured and captured[0]["context"]["soil"]["area"]["upazila_id"] == savar["id"]
        assert captured[0]["context"]["soil"]["chosen_crop"]
        assert captured[0]["context"]["soil"]["is_sample"]
        expect(page.locator("p").filter(has_text="Browser test reply")).to_be_visible()
        check("Advisor prefill and actual chat request include local soil context")

        page.get_by_role("combobox", name="জেলা", exact=True).select_option("Comilla")
        expect(page.get_by_text("এলাকার মাটির তথ্য যুক্ত আছে", exact=False)).to_have_count(0)
        chat_input.fill("আমার এলাকার মাটির তথ্য কী আছে?")
        with page.expect_response(lambda response: "/chat/stream" in response.url):
            page.locator("form button[type=submit]").click()
        assert captured[-1]["context"]["farmer"]["district"] == "Comilla"
        assert captured[-1]["context"]["soil"] is None, "Old district's soil context leaked into the new district"
        check("Changing advisor district drops the previous area's soil context")
        assert not app_errors, f"Browser runtime errors: {app_errors[:2]}"
        browser.close()
    print(f"Screenshots: {artifacts}")
    return artifacts


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--api-url", default="http://127.0.0.1:8000")
    parser.add_argument("--executable", help="Optional installed Chromium executable")
    args = parser.parse_args()
    run(args.base_url.rstrip("/"), args.api_url.rstrip("/"), args.executable)
