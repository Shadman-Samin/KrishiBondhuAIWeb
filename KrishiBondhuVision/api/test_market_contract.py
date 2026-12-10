"""Trust-boundary checks for the DAM marquee contract."""
import unittest
import json
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from unittest.mock import patch

from . import market, server


class MarketContractTests(unittest.TestCase):
    def test_market_change_parser_decodes_html_arrow_entities(self):
        rows = market._parse_sticker(
            '<span class="stockbox"><a href="#Rice">Rice</a>:&nbsp;'
            '40 - 42 <span>&#x25BC;1.25%</span></span>'
        )
        self.assertEqual(rows[0]["change_pct"], -1.25)

    def test_dam_fetch_keeps_unknown_report_date_and_unit_unknown(self):
        with (
            patch.object(market, "_fetch_page", return_value=""),
            patch.object(market, "_parse_sticker", return_value=[{"crop": "Rice", "price": 40}]),
            patch.object(market, "_pair_bn"),
        ):
            row = market.fetch_dam()[0]

        self.assertIsNone(row["reported_date"])
        self.assertIsNone(row["unit"])
        self.assertEqual(row["observed_date"], row["date"])
        self.assertTrue(row["fetched_at"])

    def test_live_metadata_does_not_promote_observation_date_to_report_date(self):
        meta = server._market_meta(
            [{
                "crop": "Rice",
                "source": "dam",
                "date": "2026-12-04",
                "observed_date": "2026-12-04",
                "reported_date": None,
                "unit": None,
                "fetched_at": "2026-12-04T00:00:00+00:00",
            }]
        )

        self.assertIsNone(meta["reported_date"])
        self.assertEqual(meta["freshness"], "unknown")
        self.assertIsNone(meta["unit"])

    def test_history_metadata_does_not_assume_unit_or_report_date(self):
        with patch.object(
            market,
            "get_history_records",
            return_value=[{"date": "2026-12-04", "price": 40, "source": "dam"}],
        ):
            result = server.market_history_v1("Rice", 30)

        self.assertIsNone(result["meta"]["reported_date"])
        self.assertEqual(result["meta"]["observation_date"], "2026-12-04")
        self.assertIsNone(result["meta"]["unit"])

    def test_fallback_preserves_original_market_date_unit_and_prices(self):
        with tempfile.TemporaryDirectory() as directory:
            dataset = Path(directory) / "prices.json"
            dataset.write_text(json.dumps([
                {"crop": "Rice", "date": "2026-01-01", "price": 40, "market": "Dhaka", "unit": "KG"},
                {"crop": "Rice", "date": "2026-02-01", "price": 70, "market": "Cumilla", "unit": "KG"},
            ]), encoding="utf-8")
            with patch.object(market, "STATIC_FILE", dataset):
                rows = market._static_rows()
                self.assertEqual(len(rows), 2)
                self.assertEqual({row["reported_date"] for row in rows}, {"2026-01-01", "2026-02-01"})
                self.assertEqual({row["price"] for row in rows}, {40, 70})
                self.assertTrue(all(row["fetched_at"] is None for row in rows))
                points = market.get_history_records("Rice", 30, source="dataset", market="Dhaka", unit="kg")
                self.assertEqual(points[0]["price"], 40)

    def test_saved_live_snapshot_survives_provider_failure_without_relabelling_date(self):
        with tempfile.TemporaryDirectory() as directory:
            snapshot = Path(directory) / "last.json"
            snapshot.write_text(json.dumps([{"crop": "Rice", "date": "2026-01-01", "price": 40,
                                             "source": "dam", "reported_date": None,
                                             "fetched_at": "2026-01-01T00:00:00+00:00"}]))
            with (patch.object(market, "SNAPSHOT_FILE", snapshot),
                  patch.object(market, "_cache", {"day": None, "data": None, "ok": False}),
                  patch.object(market, "_last_good", {"data": None}),
                  patch.object(market, "fetch_dam", side_effect=OSError("offline"))):
                rows, _ = market.get_prices()
            self.assertEqual(rows[0]["date"], "2026-01-01")
            self.assertTrue(rows[0]["is_fallback"])
            self.assertEqual(rows[0]["source"], "dam")

    def test_fallback_is_retried_after_cooldown_and_live_cache_expires(self):
        fallback = [{"crop": "Rice", "date": "2026-12-04", "price": 40, "source": "dam"}]
        live = [{"crop": "Rice", "date": "2026-12-10", "price": 45, "source": "dam"}]
        with (patch.object(market, "_cache", {"day": None, "data": None, "ok": False}),
              patch.object(market, "_last_good", {"data": None}),
              patch.object(market, "_saved_snapshot", return_value=[]),
              patch.object(market, "_static_rows", return_value=fallback),
              patch.object(market, "_save_history"),
              patch("api.warehouse.append_rows"),
              patch.object(market, "fetch_dam", side_effect=[OSError("offline"), live]) as fetcher,
              patch.object(market.time, "monotonic", side_effect=[0, 1, 301, 301])):
            first, _ = market.get_prices()
            cached, refreshed = market.get_prices()
            recovered, _ = market.get_prices()

        self.assertEqual(first[0]["date"], "2026-12-04")
        self.assertTrue(first[0]["is_fallback"])
        self.assertEqual(cached[0]["date"], "2026-12-04")
        self.assertFalse(refreshed)
        self.assertEqual(recovered[0]["date"], "2026-12-10")
        self.assertFalse(recovered[0].get("is_fallback", False))
        self.assertEqual(fetcher.call_count, 2)

    def test_live_cache_expires_after_fifteen_minutes(self):
        first = [{"crop": "Rice", "date": "2026-12-10", "price": 40, "source": "dam"}]
        updated = [{"crop": "Rice", "date": "2026-12-10", "price": 42, "source": "dam"}]
        with (patch.object(market, "_cache", {"day": None, "data": None, "ok": False}),
              patch.object(market, "_last_good", {"data": None}),
              patch.object(market, "_save_history"),
              patch("api.warehouse.append_rows"),
              patch.object(market, "fetch_dam", side_effect=[first, updated]) as fetcher,
              patch.object(market.time, "monotonic", side_effect=[0, 10, 901, 901])):
            initial, _ = market.get_prices()
            cached, refreshed = market.get_prices()
            current, _ = market.get_prices()

        self.assertEqual(initial[0]["price"], 40)
        self.assertEqual(cached[0]["price"], 40)
        self.assertFalse(refreshed)
        self.assertEqual(current[0]["price"], 42)
        self.assertEqual(fetcher.call_count, 2)

    def test_new_bd_calendar_day_bypasses_old_live_cache(self):
        yesterday = [{"crop": "Rice", "date": "2026-12-10", "price": 40, "source": "dam"}]
        today = [{"crop": "Rice", "date": "2026-12-11", "price": 42, "source": "dam"}]
        with (patch.object(market, "_cache", {"day": None, "data": None, "ok": False}),
              patch.object(market, "_last_good", {"data": None}),
              patch.object(market, "_save_history"),
              patch("api.warehouse.append_rows"),
              patch.object(market, "fetch_dam", side_effect=[yesterday, today]) as fetcher,
              patch.object(market, "datetime") as mocked_datetime,
              patch.object(market.time, "monotonic", return_value=10)):
            mocked_datetime.now.side_effect = [
                datetime(2026, 12, 10, 12, tzinfo=timezone.utc),
                datetime(2026, 12, 11, 12, tzinfo=timezone.utc),
            ]
            old, _ = market.get_prices()
            new, _ = market.get_prices()

        self.assertEqual(old[0]["price"], 40)
        self.assertEqual(new[0]["price"], 42)
        self.assertEqual(fetcher.call_count, 2)

    def test_concurrent_requests_fetch_only_once(self):
        def fetch():
            Event().wait(0.05)
            return [{"crop": "Rice", "date": "2026-12-04", "price": 40, "source": "dam"}]

        with (tempfile.TemporaryDirectory() as directory,
              patch.object(market, "SNAPSHOT_FILE", Path(directory) / "last.json"),
              patch.object(market, "_cache", {"day": None, "data": None, "ok": False}),
              patch.object(market, "_last_good", {"data": None}),
              patch.object(market, "_save_history"),
              patch("api.warehouse.append_rows"),
              patch.object(market, "fetch_dam", side_effect=fetch) as fetcher,
              ThreadPoolExecutor(max_workers=4) as pool):
            results = list(pool.map(lambda _: market.get_prices(), range(4)))
        self.assertEqual(fetcher.call_count, 1)
        self.assertTrue(all(result[0][0]["price"] == 40 for result in results))

    def test_old_report_and_failed_refresh_keep_honest_status(self):
        row = {"source": "dam", "reported_date": "2025-01-01", "unit": "kg"}
        self.assertEqual(server._market_meta([row])["freshness"], "stale")
        self.assertEqual(server._market_meta([dict(row, is_fallback=True)])["freshness"], "snapshot")
        self.assertTrue(server._market_meta([dict(row, is_fallback=True)])["is_fallback"])

    def test_latest_keeps_only_latest_per_compatible_market_series(self):
        rows = [{"crop": "Rice", "source": "dataset", "market": name, "unit": "kg",
                 "reported_date": day, "price": price}
                for name, day, price in [("Dhaka", "2026-05-01", 40), ("Dhaka", "2026-05-02", 45),
                                         ("Cumilla", "2026-05-01", 42)]]
        with patch.object(market, "get_prices", return_value=(rows, False)):
            latest = server.market_latest("Rice", market="Dhaka")
        self.assertEqual(len(latest["data"]), 1)
        self.assertEqual(latest["data"][0]["price"], 45)
        self.assertIn("unverified", latest["meta"]["message"])

    def test_history_never_combines_different_markets(self):
        with patch.object(market, "get_history_records", return_value=[
            {"date": "2026-05-01", "price": 40, "source": "dataset", "unit": "kg", "market": "Dhaka"},
            {"date": "2026-05-02", "price": 50, "source": "dataset", "unit": "kg", "market": "Cumilla"},
        ]):
            result = server.market_history_v1("Rice", 30, source="dataset")
        self.assertEqual(result["data"], [])
        self.assertIn("compatible", result["meta"]["message"])

    def test_compare_suppresses_cross_source_change(self):
        with patch.object(market, "get_prices", return_value=([
            {"crop": "Rice", "price": 45, "unit": "kg", "source": "dataset", "reported_date": "2026-05-02"}
        ], False)), patch.object(market, "get_history_records", return_value=[
            {"price": 40, "unit": "kg", "source": "dam", "reported_date": "2026-05-01"}
        ]):
            self.assertIsNone(server.market_compare("Rice", 7)["data"]["change_pct"])


if __name__ == "__main__":
    unittest.main()
