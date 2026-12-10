"""Offline checks: conversion, missing data, cache/retry, and safe area sampling."""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

SPEC = importlib.util.spec_from_file_location("ingest_soil", Path(__file__).with_name("ingest-soil-data.py"))
ingest = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ingest)


def fixture():
    layers = []
    for name, value in {"phh2o": 65, "nitrogen": 150, "soc": 120, "sand": 400, "silt": 400, "clay": 200}.items():
        layers.append({"name": name, "depths": [{"label": depth, "values": {"mean": value, "Q0.05": value * 0.5, "Q0.95": value * 1.5}} for depth in ingest.DEPTHS]})
    return {"properties": {"layers": layers}}


class Response:
    def __enter__(self):
        import io
        return io.StringIO(json.dumps(fixture()))

    def __exit__(self, *args):
        pass


class SoilIngestionTests(unittest.TestCase):
    def test_units_and_no_fabricated_nutrients(self):
        data = ingest.aggregate_soilgrids([fixture()])
        self.assertEqual(data["ph"]["value"], 6.5)
        self.assertEqual(data["nitrogen"]["value"], 0.15)
        self.assertEqual(data["nitrogen"]["method"], "total_nitrogen")
        self.assertEqual(data["organic_carbon"]["value"], 1.2)
        self.assertEqual(data["sand"]["value"], 40)
        self.assertNotIn("phosphorus", data)
        self.assertNotIn("potassium", data)
        self.assertNotIn("organic_matter", data)
        self.assertEqual(ingest.aggregate_soilgrids([fixture()], 1.724)["organic_matter"]["value"], 2.0688)

    def test_partial_depth_and_null_do_not_become_zero(self):
        payload = fixture()
        payload["properties"]["layers"][0]["depths"].pop()
        payload["properties"]["layers"][1]["depths"][0]["values"]["mean"] = None
        data = ingest.aggregate_soilgrids([payload])
        self.assertNotIn("ph", data)
        self.assertNotIn("nitrogen", data)

    def test_thickness_and_sample_weighting(self):
        first, second = fixture(), fixture()
        for depth, value in zip(first["properties"]["layers"][0]["depths"], (40, 60, 80)):
            depth["values"]["mean"] = value
        second["properties"]["layers"][0]["depths"] = first["properties"]["layers"][0]["depths"]
        data = ingest.aggregate_soilgrids([first, second])
        self.assertAlmostEqual(data["ph"]["value"], (40 * 5 + 60 * 10 + 80 * 15) / 30 / 10, places=5)
        self.assertEqual(data["ph"]["sample_count"], 2)

    def test_nodata_sentinel_is_not_a_soil_measurement(self):
        payload = fixture()
        payload["properties"]["layers"][0]["depths"][0]["values"]["mean"] = 65535
        self.assertNotIn("ph", ingest.aggregate_soilgrids([payload]))
        with self.assertRaises(ValueError):
            ingest.SoilGridsClient(Path("cache"), interval=float("nan"))

    def test_network_retry_and_restart_use_successful_disk_cache(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(ingest, "urlopen", side_effect=[HTTPError("test", 503, "Unavailable", {}, None), Response()]) as network, patch.object(ingest.time, "sleep"):
                client = ingest.SoilGridsClient(Path(directory))
                client.query(23.9, 90.2)
                self.assertEqual(network.call_count, 2)
            with patch.object(ingest, "urlopen", side_effect=AssertionError("Offline restart must not call network")):
                restored = ingest.SoilGridsClient(Path(directory), offline=True).query(23.9, 90.2)
                self.assertEqual(restored, fixture())
            self.assertEqual(len(list(Path(directory).glob("*.json"))), 1)

    def test_failed_request_is_not_cached(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(ingest, "urlopen", side_effect=HTTPError("test", 503, "Unavailable", {}, None)), patch.object(ingest.time, "sleep"):
            with self.assertRaises(HTTPError):
                ingest.SoilGridsClient(Path(directory), retries=1).query(23.9, 90.2)
            self.assertEqual(list(Path(directory).glob("*.json")), [])

    def test_sampling_avoids_polygon_holes_and_external_centroid(self):
        geometry = {"type": "Polygon", "coordinates": [[[90, 23], [91, 23], [91, 24], [90, 24], [90, 23]], [[90.4, 23.4], [90.6, 23.4], [90.6, 23.6], [90.4, 23.6], [90.4, 23.4]]]}
        area = {"centroid_lat": 23.5, "centroid_lng": 90.5, "boundary_geojson": json.dumps(geometry)}
        points = ingest.sample_points(area, 3)
        self.assertEqual(len(points), 3)
        self.assertNotIn((23.5, 90.5), points)
        self.assertTrue(all(ingest.soil.point_in_geometry(lng, lat, geometry) for lat, lng in points))

    def test_real_import_removes_seed_properties_and_preserves_srdi(self):
        with tempfile.TemporaryDirectory() as directory:
            target = ingest.soil.init_database(Path(directory) / "soil.sqlite3")
            with ingest.soil.connect_db(target) as db:
                db.execute("DELETE FROM soil_profiles WHERE area_id='BD30260072'")
                ingest.save_properties(db, "BD30260072", {"phosphorus": ingest.soil.property_value(99, "mg/kg", .2, is_sample=True), "salinity": ingest.soil.property_value("high", "", .8, "srdi")}, "fixture")
                ingest.save_properties(db, "BD30260072", ingest.aggregate_soilgrids([fixture()]), "real import")
                row = db.execute("SELECT * FROM soil_profiles WHERE area_id='BD30260072'").fetchone()
                data = json.loads(row["properties_json"])
                self.assertNotIn("phosphorus", data)
                self.assertEqual(data["salinity"]["source"], "srdi")
                self.assertEqual(row["is_sample"], 0)

    def test_srdi_well_drained_normalizes_to_shared_vocabulary(self):
        with tempfile.TemporaryDirectory() as directory:
            target = ingest.soil.init_database(Path(directory) / "soil.sqlite3")
            path = Path(directory) / "srdi.csv"
            for drainage in ("well", "moderate"):
                path.write_text("upazila_id,drainage_class,confidence,source_url,updated_at,verified\nBD30260072," + drainage + ",0.7,https://example.test/reviewed,2026-12-04,true\n", encoding="utf-8")
                with ingest.soil.connect_db(target) as db:
                    ingest.merge_srdi(db, path)
                    row = db.execute("SELECT properties_json FROM soil_profiles WHERE area_id='BD30260072'").fetchone()
                    self.assertEqual(json.loads(row[0])["drainage"]["value"], "moderate")

    def test_partial_import_preserves_each_property_date(self):
        with tempfile.TemporaryDirectory() as directory:
            target = ingest.soil.init_database(Path(directory) / "soil.sqlite3")
            with ingest.soil.connect_db(target) as db:
                old = {"ph": ingest.soil.property_value(6.5, "pH", .8, "soilgrids")}
                db.execute("UPDATE soil_profiles SET properties_json=?,updated_at=?,is_sample=0 WHERE area_id=?",
                           (json.dumps(old), "2025-01-01", "BD30260072"))
                salinity = ingest.soil.property_value("high", confidence=.8, source="srdi")
                salinity["updated_at"] = "2026-01-01"
                with patch.object(ingest, "now", return_value="2026-12-04"):
                    ingest.save_properties(db, "BD30260072", {"salinity": salinity}, "reviewed import")
                row = db.execute("SELECT * FROM soil_profiles WHERE area_id=?", ("BD30260072",)).fetchone()
                data = json.loads(row["properties_json"])
                self.assertEqual(data["ph"]["updated_at"], "2025-01-01")
                self.assertEqual(data["salinity"]["updated_at"], "2026-01-01")
                self.assertEqual(row["updated_at"], "2026-12-04")

    def test_bundled_catalog_has_real_national_coverage(self):
        import gzip
        with gzip.open(ingest.soil.DATA_DIR / "admin-areas.json.gz", "rt", encoding="utf-8") as stream:
            areas = json.load(stream)
        self.assertEqual(sum(a["level"] == "division" for a in areas), 8)
        self.assertEqual(sum(a["level"] == "district" for a in areas), 64)
        self.assertEqual(sum(a["level"] == "upazila" for a in areas), 507)
        self.assertTrue(all(a["boundary_geojson"] and not a["is_sample"] for a in areas))


if __name__ == "__main__":
    unittest.main()
