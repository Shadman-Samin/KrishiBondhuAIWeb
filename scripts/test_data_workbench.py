"""Local workbench checks. Every price here is a synthetic temp-dir fixture."""

import csv
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / "KrishiBondhuVision/scripts/data_workbench.py"
WORKBENCH = None
if SCRIPT.exists():
    spec = importlib.util.spec_from_file_location("data_workbench", SCRIPT)
    WORKBENCH = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(WORKBENCH)


class DataWorkbenchTests(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(WORKBENCH, "CSV/Delta workbench implementation is missing")
        self.temp = tempfile.TemporaryDirectory(prefix="krishi-data-test-", dir=os.environ["TEMP"])
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def csv_fixture(self, rows, headers=None):
        path = self.root / "fixture.csv"
        headers = headers or ["crop", "price", "date", "market", "unit", "source"]
        with path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(headers)
            writer.writerows(rows)
        return path

    def test_csv_normalizes_whitespace_without_replacing_source_date(self):
        path = self.csv_fixture(
            [[" Rice ", " 57.50 ", " 2024-02-29 ", " Test market ", " KG ", " test_fixture "]],
            [" crop ", " price ", " date ", " market ", " unit ", " source "],
        )
        self.assertEqual(WORKBENCH.read_csv(path), [{
            "crop": "Rice", "price": 57.5, "date": "2024-02-29",
            "market": "Test market", "unit": "KG", "source": "test_fixture",
        }])

    def test_csv_rejects_missing_crop_bad_price_and_bad_date(self):
        cases = [
            ("", "57", "2024-02-29"),
            ("   ", "57", "2024-02-29"),
            ("Rice", "", "2024-02-29"),
            ("Rice", "not-a-number", "2024-02-29"),
            ("Rice", "NaN", "2024-02-29"),
            ("Rice", "inf", "2024-02-29"),
            ("Rice", "-Infinity", "2024-02-29"),
            ("Rice", "1e999", "2024-02-29"),
            ("Rice", "57", ""),
            ("Rice", "57", "2023-02-29"),
            ("Rice", "57", "2024-13-01"),
            ("Rice", "57", "2024-2-9"),
            ("Rice", "57", "2024-02-29T12:00:00"),
        ]
        for crop, price, source_date in cases:
            with self.subTest(crop=crop, price=price, date=source_date):
                path = self.csv_fixture([[crop, price, source_date, "", "KG", "test_fixture"]])
                with self.assertRaisesRegex(ValueError, "row 2"):
                    WORKBENCH.read_csv(path)

    def test_csv_rejects_missing_duplicate_headers_and_ragged_rows(self):
        cases = [
            (["crop", "price"], [["Rice", "57"]]),
            (["crop", "price", "date", " price "], [["Rice", "57", "2024-02-29", "58"]]),
            (["crop", "price", "date"], [["Rice", "57", "2024-02-29", "extra"]]),
            (["crop", "price", "date"], [["Rice", "57"]]),
        ]
        for headers, rows in cases:
            with self.subTest(headers=headers, rows=rows):
                with self.assertRaises(ValueError):
                    WORKBENCH.read_csv(self.csv_fixture(rows, headers))

    def test_csv_rejects_empty_input(self):
        with self.assertRaisesRegex(ValueError, "empty"):
            WORKBENCH.read_csv(self.csv_fixture([]))

    def test_minimal_csv_does_not_invent_market_or_unit(self):
        path = self.csv_fixture([["Rice", "0", "2024-02-29"]], ["crop", "price", "date"])
        self.assertEqual(WORKBENCH.read_csv(path), [{
            "crop": "Rice", "price": 0.0, "date": "2024-02-29",
            "market": "", "unit": "", "source": "csv",
        }])

    def test_delta_duckdb_roundtrip_preserves_rows_dates_and_duplicates(self):
        path = self.csv_fixture([
            ["Wheat", "58.25", "2024-02-29", "Test B", "KG", "test_fixture"],
            ["Rice", "57", "2023-01-15", "Test A", "KG", "test_fixture"],
            ["Rice", "57", "2023-01-15", "Test A", "KG", "test_fixture"],
        ])
        result = WORKBENCH.snapshot_csv(path, self.root / "delta")
        self.assertEqual(result["row_count"], 3)
        self.assertEqual(result["duckdb_row_count"], 3)
        self.assertEqual(result["delta_version"], 0)
        self.assertTrue(result["read_back_equal"])
        self.assertEqual(result["readback"], [
            {"crop": "Rice", "price": 57.0, "date": "2023-01-15", "market": "Test A", "unit": "KG", "source": "test_fixture"},
            {"crop": "Rice", "price": 57.0, "date": "2023-01-15", "market": "Test A", "unit": "KG", "source": "test_fixture"},
            {"crop": "Wheat", "price": 58.25, "date": "2024-02-29", "market": "Test B", "unit": "KG", "source": "test_fixture"},
        ])
        self.assertTrue((self.root / "delta/_delta_log/00000000000000000000.json").is_file())

    def test_invalid_csv_never_creates_archive(self):
        path = self.csv_fixture([
            ["Rice", "57", "2024-02-29", "", "KG", "test_fixture"],
            ["Wheat", "NaN", "2024-02-29", "", "KG", "test_fixture"],
        ])
        archive = self.root / "delta"
        with self.assertRaises(ValueError):
            WORKBENCH.snapshot_csv(path, archive)
        self.assertFalse(archive.exists())

    def test_invalid_csv_does_not_modify_existing_archive(self):
        archive = self.root / "delta"
        path = self.csv_fixture([["Rice", "57", "2024-02-29", "", "KG", "test_fixture"]])
        WORKBENCH.snapshot_csv(path, archive)
        before = {str(p.relative_to(archive)): p.read_bytes() for p in archive.rglob("*") if p.is_file()}
        path = self.csv_fixture([["Rice", "NaN", "2024-02-29", "", "KG", "test_fixture"]])
        with self.assertRaises(ValueError):
            WORKBENCH.snapshot_csv(path, archive)
        after = {str(p.relative_to(archive)): p.read_bytes() for p in archive.rglob("*") if p.is_file()}
        self.assertEqual(after, before)

    def test_snapshot_refuses_to_overwrite_existing_archive(self):
        path = self.csv_fixture([["Rice", "57", "2024-02-29", "", "KG", "test_fixture"]])
        archive = self.root / "delta"
        WORKBENCH.snapshot_csv(path, archive)
        with self.assertRaises(FileExistsError):
            WORKBENCH.snapshot_csv(path, archive)

    def test_cli_refuses_existing_or_out_of_scope_output_before_acquisition(self):
        with self.assertRaises(FileExistsError):
            WORKBENCH.main(["--output-dir", str(self.root)])
        forbidden = SCRIPT.parents[1] / "data/forbidden-workbench-test"
        with self.assertRaises(ValueError):
            WORKBENCH.main(["--output-dir", str(forbidden)])
        self.assertFalse(forbidden.exists())

    def test_charts_include_actual_fixture_prices_dates_and_escaped_table(self):
        rows = [{"crop": "Rice <test>", "price": 57.5, "date": "2024-02-29",
                 "market": "Test market", "unit": "KG", "source": "test_fixture"}]
        WORKBENCH.generate_charts(rows, self.root, {"transport": "test_fixture", "fallback": None})
        plotly = json.loads((self.root / "plotly-prices.json").read_text(encoding="utf-8"))
        self.assertEqual(plotly["data"][0]["x"], [57.5])
        self.assertIn("2024-02-29", json.dumps(plotly))
        vega = json.loads((self.root / "vega-lite-prices.vl.json").read_text(encoding="utf-8"))
        self.assertIn("2024-02-29", json.dumps(vega))
        self.assertIn('"price": 57.5', json.dumps(vega))
        for name in ["plotly-prices.html", "vega-lite-prices.html"]:
            html = (self.root / name).read_text(encoding="utf-8")
            self.assertIn("2024-02-29", html)
            self.assertIn("Rice &lt;test&gt;", html)
            self.assertIn("test_fixture", html)

    def test_failed_get_uses_dated_fixture_and_reports_failure(self):
        import requests

        fallback = self.root / "fallback.json"
        fallback.write_text(json.dumps([{
            "crop": "Rice", "price": 57, "date": "2023-01-15", "market": "Test A", "unit": "KG",
        }]), encoding="utf-8")
        with patch.object(requests, "get", side_effect=requests.Timeout("fixture-only timeout")):
            rows, acquisition = WORKBENCH.acquire_prices(fallback)
        self.assertEqual(rows[0]["date"], "2023-01-15")
        self.assertEqual(rows[0]["source"], "dataset")
        self.assertEqual(acquisition["fallback"], "shipped_dataset")
        self.assertEqual(acquisition["api_failure"]["type"], "Timeout")

    def test_api_dataset_is_not_labeled_live_or_redated(self):
        import requests

        response = requests.Response()
        response.status_code = 200
        response._content = json.dumps({
            "updated_at": "2026-11-20", "sources": ["dataset"],
            "rows": [{"crop": "Rice", "price": 57, "date": "2023-01-15",
                      "unit": "kg", "source": "dataset"}],
        }).encode("utf-8")
        with patch.object(requests, "get", return_value=response):
            rows, acquisition = WORKBENCH.acquire_prices(self.root / "unused.json")
        self.assertEqual(rows[0]["date"], "2023-01-15")
        self.assertEqual(acquisition["fallback"], "api_reported_dataset")
        self.assertEqual(acquisition["transport"], "api")

    def test_prefect_ephemeral_api_dependency_contract(self):
        # Prefect 3.4's server still needs FastAPI's deprecated Body(min_items=...) argument.
        with patch.dict(os.environ, {
            "PREFECT_HOME": str(self.root / "prefect"),
            "PREFECT_PROFILES_PATH": str(self.root / "profiles.toml"),
            "PREFECT_API_URL": "", "PREFECT_API_KEY": "",
            "PREFECT_SERVER_ANALYTICS_ENABLED": "false",
        }):
            try:
                from prefect.server.api.server import SubprocessASGIServer
            except Exception as error:
                self.fail(f"Local Prefect server cannot import: {type(error).__name__}: {error}")
        self.assertTrue(callable(SubprocessASGIServer))

    def test_workflow_runtime_keeps_state_in_temp_and_clears_inherited_auth(self):
        self.assertTrue(hasattr(WORKBENCH, "configure_workflow_runtime"), "Isolated runtime configuration is missing")
        with patch.dict(os.environ, {
            "PREFECT_API_URL": "https://invalid.example/test-fixture",
            "PREFECT_API_KEY": "test_fixture_only",
            "PREFECT_API_AUTH_STRING": "test_fixture_only",
            "PREFECT_SERVER_API_AUTH_STRING": "",
        }):
            WORKBENCH.configure_workflow_runtime(self.root)
            from prefect.settings import Settings

            settings = Settings()
            self.assertIsNone(settings.api.url)
            self.assertIsNone(settings.api.key)
            self.assertIsNone(settings.api.auth_string)
            self.assertIsNone(settings.server.api.auth_string)
            self.assertTrue(settings.home.resolve().is_relative_to(self.root))
            self.assertTrue(settings.server.memo_store_path.resolve().is_relative_to(self.root))
            self.assertTrue(settings.results.local_storage_path.resolve().is_relative_to(self.root))
            self.assertFalse(settings.server.register_blocks_on_start)
            self.assertFalse(settings.server.analytics_enabled)


if __name__ == "__main__":
    unittest.main()
