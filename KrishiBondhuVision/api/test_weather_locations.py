"""All district requests must use their sourced reference point, without upstream calls."""
import json
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from . import server
from .agent import loop


def forecast_slot(timestamp, high=30, low=20):
    instant = datetime.fromisoformat(timestamp).replace(tzinfo=timezone.utc)
    return {
        "dt": int(instant.timestamp()), "dt_txt": instant.strftime("%Y-%m-%d %H:%M:%S"),
        "main": {"temp": high, "temp_max": high, "temp_min": low, "humidity": 70},
        "weather": [{"main": "Clouds", "description": "scattered clouds"}], "pop": 0.2,
    }


class WeatherLocationTests(unittest.TestCase):
    def setUp(self):
        self.key = patch.object(server, "OPENWEATHER_API_KEY", "test-key")
        self.cache = patch.object(server, "_WEATHER_CACHE", {})
        self.fetch = patch.object(server, "_fetch_openweather", return_value={
            "list": [forecast_slot("2026-12-10T17:00:00", 32, 28),
                     forecast_slot("2026-12-10T20:00:00", 25, 20),
                     forecast_slot("2026-12-10T23:00:00", 24, 19)],
        })
        self.key.start()
        self.cache.start()
        self.provider = self.fetch.start()
        self.addCleanup(self.key.stop)
        self.addCleanup(self.cache.stop)
        self.addCleanup(self.fetch.stop)

    def test_all_64_districts_use_their_distinct_sourced_coordinates(self):
        districts = server._WEATHER_DISTRICTS
        self.assertEqual(len(districts), 64)
        self.assertEqual(len({district["code"] for district in districts}), 64)
        self.assertEqual(len({(district["lat"], district["lon"]) for district in districts}), 64)
        for district in districts:
            with self.subTest(district=district["name"]):
                result = server.weather_forecast_compat(district["name"])
                self.provider.assert_called_with(district["lat"], district["lon"])
                self.assertEqual(result["district"], district["name"])
                self.assertEqual(result["location"]["lat"], district["lat"])
                self.assertEqual(result["location"]["lon"], district["lon"])
                self.assertIn("reference point", result["location"]["basis"])
        self.assertEqual(self.provider.call_count, 64)

    def test_english_case_bangla_and_legacy_aliases_share_canonical_cache(self):
        for district in server._WEATHER_DISTRICTS:
            names = [district["name"].upper(), district["nameBn"], *district["aliases"]]
            for name in names:
                with self.subTest(name=name):
                    result = server.weather_forecast_compat(f"  {name}  ")
                    self.assertEqual(result["district"], district["name"])
                    self.assertEqual(result["location"]["code"], district["code"])
        self.assertEqual(self.provider.call_count, 64)
        result = server.weather_forecast_compat("COX’S-BAZAR")
        self.assertEqual(result["district"], "Cox's Bazar")
        self.assertEqual(self.provider.call_count, 64)

    def test_agent_weather_intent_supports_all_districts_and_aliases(self):
        with patch("api.rag.retrieve", return_value=[]):
            for district in server._WEATHER_DISTRICTS:
                for name in [district["name"], district["nameBn"], *district["aliases"]]:
                    with self.subTest(district=name):
                        state = {"message": "weather forecast", "context": {"farmer": {"district": name}}}
                        result = loop._node_retrieve({**state, **loop._node_intent(state)})
                        weather = result["facts"]["weather"]
                        self.assertEqual(weather["district"], district["name"])
                        self.assertEqual((weather["location"]["lat"], weather["location"]["lon"]),
                                         (district["lat"], district["lon"]))
                        self.assertFalse(weather["meta"]["is_observation"])
                        self.assertEqual(result["trace"][-1]["output"], "Forecast retrieved.")
        self.assertEqual(self.provider.call_count, 64)

    def test_agent_weather_reads_district_from_farm_profile(self):
        with patch("api.rag.retrieve", return_value=[]):
            state = {"message": "weather forecast", "context": {"farm": {"district": "Rajshahi"}}}
            result = loop._node_retrieve({**state, **loop._node_intent(state)})
        self.assertEqual(result["facts"]["weather"]["district"], "Rajshahi")

    def test_agent_unknown_or_missing_district_never_invents_weather_facts(self):
        with patch("api.rag.retrieve", return_value=[]):
            for district in ("Atlantis", "ঢাকার-বাইরে", "", None):
                with self.subTest(district=district):
                    state = {"message": "weather forecast", "context": {"farmer": {"district": district}}}
                    result = loop._node_retrieve({**state, **loop._node_intent(state)})
                    self.assertNotIn("weather", result["facts"])
                    self.assertIsNone(result["trace"][-1]["source"])
        self.provider.assert_not_called()

    def test_unknown_district_returns_422_before_missing_key_or_provider(self):
        with TestClient(server.app) as client, patch.object(server, "OPENWEATHER_API_KEY", ""):
            for route in ("/weather/forecast", "/api/weather/forecast"):
                for district in ("Atlantis", "ঢাকার-বাইরে", ""):
                    with self.subTest(route=route, district=district):
                        response = client.get(route, params={"district": district})
                        self.assertEqual(response.status_code, 422)
                        self.assertIn("Unsupported Bangladesh district", response.json()["detail"])
        self.provider.assert_not_called()

    def test_utc_slots_are_grouped_by_dhaka_date_with_forecast_provenance(self):
        result = server.weather_forecast_compat("Dhaka")
        self.assertEqual([day["date"] for day in result["daily"]], ["2026-12-10", "2026-12-11"])
        self.assertEqual((result["todayHigh"], result["todayLow"]), (32, 28))
        self.assertEqual((result["daily"][1]["high"], result["daily"][1]["low"]), (25, 19))
        self.assertEqual(result["meta"]["forecast_valid_from"], "2026-12-10T23:00:00+06:00")
        self.assertEqual(result["meta"]["forecast_valid_to"], "2026-12-11T05:00:00+06:00")
        self.assertEqual(result["meta"]["timezone"], "Asia/Dhaka")
        self.assertFalse(result["meta"]["is_observation"])
        self.assertIn("fetched_at", result["meta"])
        self.assertNotIn("_note", result)
        self.assertTrue({"condition", "humidity", "rainChance", "advisoryBn", "advisoryEn", "alerts", "daily"} <= result.keys())

    def test_utc_text_fallback_and_bangla_day_names(self):
        for slot in self.provider.return_value["list"]:
            del slot["dt"]
        result = server.weather_forecast_compat("ঢাকা", "bn")
        self.assertEqual([day["day"] for day in result["daily"]], ["বৃহঃ", "শুক্র"])
        self.assertEqual([day["date"] for day in result["daily"]], ["2026-12-10", "2026-12-11"])

    def test_backend_data_matches_frontend_when_monorepo_is_present(self):
        frontend = Path(__file__).resolve().parents[2] / "KrishiBondhuWeb/src/data/bd-districts.json"
        if not frontend.exists():
            self.skipTest("API-only deployment has its own bundled district data")
        self.assertEqual(server._WEATHER_DISTRICTS, json.loads(frontend.read_text(encoding="utf-8")))


if __name__ == "__main__":
    unittest.main()
