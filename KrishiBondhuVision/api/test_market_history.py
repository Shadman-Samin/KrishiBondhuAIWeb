"""Provenance checks for source-specific market history."""
import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch

from . import warehouse
from .warehouse import filter_history_records


class HistorySourceTests(unittest.TestCase):
    def test_dam_series_excludes_other_sources_and_sorts_dates(self):
        records = filter_history_records([
            {"date": "2026-01-03", "price": 30, "source": "dam"},
            {"date": "2026-01-02", "price": 900, "source": "third-party"},
            {"date": "2026-01-01", "price": 10, "source": "DAM"},
            {"date": "2026-01-04", "price": 40},
        ], source="dam")
        self.assertEqual(records, [
            {"date": "2026-01-01", "price": 10.0, "source": "dam"},
            {"date": "2026-01-03", "price": 30.0, "source": "dam"},
        ])

    def test_unknown_source_is_not_relabelled_as_dam(self):
        self.assertEqual(
            filter_history_records([{"date": "2026-01-01", "price": 10}], source="dam"),
            [],
        )

    def test_rejects_invalid_dates_and_nonfinite_or_nonpositive_prices(self):
        self.assertEqual(filter_history_records([
            {"date": "yesterday", "price": 10, "source": "dam"},
            {"date": "2026-01-01", "price": float("nan"), "source": "dam"},
            {"date": "2026-01-01", "price": -1, "source": "dam"},
        ]), [])

    def test_idempotency_keeps_source_and_market_series_separate_after_restart(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(warehouse, "DB_PATH", Path(directory) / "history.duckdb"), patch.object(warehouse, "_conn", None):
            try:
                rows = [
                    {"crop": "Rice", "date": "2026-12-01", "price": 50, "source": "dam", "market": "Dhaka", "unit": "kg"},
                    {"crop": "Rice", "date": "2026-12-01", "price": 55, "source": "dam", "market": "Cumilla", "unit": "kg"},
                    {"crop": "Rice", "date": "2026-12-01", "price": 900, "source": "other", "market": "Dhaka", "unit": "kg"},
                ]
                self.assertEqual(warehouse.append_rows(rows), 3)
                self.assertEqual(warehouse.append_rows(rows), 3)
                self.assertEqual(len(warehouse.history_records("Rice")), 2)
                warehouse._conn.close()
                warehouse._conn = None
                self.assertEqual([r["price"] for r in warehouse.history_records("Rice", market="Dhaka", unit="kg")], [50])
                self.assertEqual([r["price"] for r in warehouse.history_records("Rice", source="other")], [900])
                self.assertEqual(warehouse.history("Rice"), [])
            finally:
                if warehouse._conn:
                    warehouse._conn.close()
                    warehouse._conn = None

    def test_unevaluated_forecasts_never_return_predicted_prices(self):
        result = warehouse.forecast("Rice")
        self.assertEqual(result["points"], [])
        self.assertEqual(result["status"], "unevaluated")


if __name__ == "__main__":
    unittest.main()
