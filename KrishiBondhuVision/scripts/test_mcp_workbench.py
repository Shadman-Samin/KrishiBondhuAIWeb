"""Focused read-only workbench checks; no network success is mocked."""
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SERVICE = ROOT / "mcp-server" / "workbench_services.py"


class WorkbenchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert SERVICE.exists(), "read-only MCP services have not been implemented"
        spec = importlib.util.spec_from_file_location("workbench_services", SERVICE)
        cls.services = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.services)

    def test_curated_lookup_rejects_unknown_cards(self):
        card = self.services.lookup_agronomy_card("rice_blast")
        self.assertEqual(card["id"], "rice_blast")
        self.assertIn("Magnaporthe oryzae", card["text"])
        with self.assertRaises(ValueError):
            self.services.lookup_agronomy_card("../../secret")

    def test_snapshot_aggregate_keeps_provenance(self):
        result = self.services.summarize_price_snapshot()
        self.assertEqual(result["row_count"], 22)
        rice = next(r for r in result["groups"] if r["crop"] == "Aman-Coarse")
        self.assertEqual((rice["count"], rice["mean_price"], rice["date"], rice["source"]),
                         (1, 49.0, "2026-11-20", "dam"))
        self.assertTrue(result["local_only"])

    def test_weather_failure_is_not_fallback_success(self):
        with patch.object(self.services, "urlopen", side_effect=OSError("network unavailable")):
            with self.assertRaisesRegex(OSError, "network unavailable"):
                self.services.get_dhaka_weather()


if __name__ == "__main__":
    unittest.main()
