"""Run: .venv/Scripts/python.exe -m unittest discover -s scripts -p test_soil.py"""
import json
import logging
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api import soil


class SoilLogicTests(unittest.TestCase):
    def test_level_threshold_edges_and_unknowns(self):
        for name, config in soil.THRESHOLDS["levels"].items():
            lower, middle, upper = config["bounds"]
            self.assertEqual(soil.derive_level(name, lower - 0.001), "low")
            self.assertEqual(soil.derive_level(name, lower), "medium")
            self.assertEqual(soil.derive_level(name, middle), "high")
            self.assertEqual(soil.derive_level(name, upper), "very_high")
            self.assertEqual(soil.derive_level(name, None), "unknown")
        self.assertEqual(soil.derive_level("acidity", 4.5), "strongly_acidic")
        self.assertEqual(soil.derive_level("acidity", 5.2), "acidic")
        self.assertEqual(soil.derive_level("acidity", 6.5), "balanced")
        self.assertEqual(soil.derive_level("acidity", 8), "alkaline")
        self.assertEqual(soil.derive_level("nitrogen", float("nan")), "unknown")

    def test_score_uses_available_properties_and_requires_three(self):
        levels = {"acidity": "balanced", "nitrogen": "high", "phosphorus": "high", "potassium": "high", "organic_matter": "high"}
        self.assertEqual(soil.health_score(levels), 100)
        levels.update(nitrogen="low", phosphorus="unknown", potassium="unknown", organic_matter="medium")
        self.assertEqual(soil.health_score(levels), 68)
        levels["organic_matter"] = "unknown"
        self.assertIsNone(soil.health_score(levels))

    def test_land_conversions_are_server_side_and_bigha_is_33_decimals(self):
        amounts = soil.convert_amount(1000)
        self.assertAlmostEqual(amounts["acre"], 404.6856, places=4)
        self.assertAlmostEqual(amounts["decimal"], 4.0469, places=4)
        self.assertAlmostEqual(amounts["bigha"], 133.5463, places=4)
        self.assertEqual(soil.convert_amount(0), {"acre": 0, "decimal": 0, "bigha": 0})

    def test_verdict_uses_threshold_configuration(self):
        self.assertEqual(soil.score_verdict(None), "unknown_verdict")
        self.assertEqual(soil.score_verdict(70), "good_verdict")
        self.assertEqual(soil.score_verdict(45), "fair_verdict")
        self.assertEqual(soil.score_verdict(44), "poor_verdict")
        with patch.dict(soil.THRESHOLDS["score"], {"verdict": {"good_at": 90, "fair_at": 60}}):
            self.assertEqual(soil.score_verdict(70), "fair_verdict")
            self.assertEqual(soil.score_verdict(50), "poor_verdict")

    def test_polygon_holes_edges_and_multipolygon(self):
        shell = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]
        hole = [[3, 3], [7, 3], [7, 7], [3, 7], [3, 3]]
        polygon = {"type": "Polygon", "coordinates": [shell, hole]}
        self.assertTrue(soil.point_in_geometry(1, 1, polygon))
        self.assertTrue(soil.point_in_geometry(0, 5, polygon))
        self.assertFalse(soil.point_in_geometry(5, 5, polygon))
        self.assertFalse(soil.point_in_geometry(20, 5, polygon))
        multi = {"type": "MultiPolygon", "coordinates": [[shell, hole], [[[20, 20], [22, 20], [22, 22], [20, 22], [20, 20]]]]}
        self.assertTrue(soil.point_in_geometry(21, 21, multi))
        self.assertFalse(soil.point_in_geometry(5, 5, multi))

    def test_get_gps_is_redacted_from_uvicorn_access_records(self):
        record = logging.LogRecord("uvicorn.access", logging.INFO, "", 0, '%s - "%s %s HTTP/%s" %s', ("127.0.0.1", "GET", "/api/soil/by-location?lat=23.46&lng=91.18", "1.1", 200), None)
        self.assertTrue(soil._SoilLocationLogFilter().filter(record))
        self.assertNotIn("23.46", record.getMessage())
        self.assertIn("/api/soil/by-location", record.getMessage())


class SoilApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.path = Path(cls.temp.name) / "soil.sqlite3"
        cls.env = patch.dict(os.environ, {"SOIL_DB_PATH": str(cls.path)})
        cls.env.start()
        soil.init_database(cls.path)
        cls.app = FastAPI()
        cls.app.include_router(soil.router)
        cls.client = TestClient(cls.app)
        with soil.connect_db(cls.path) as db:
            cls.area_id = soil.seed_area_id(db, "cumilla-adarsha")
            cls.savar_id = soil.seed_area_id(db, "savar")
            cls.dumuria_id = soil.seed_area_id(db, "dumuria")

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        cls.env.stop()
        cls.temp.cleanup()

    def test_hierarchy_cascades_to_upazila(self):
        response = self.client.get("/api/areas")
        self.assertEqual(response.status_code, 200)
        divisions = response.json()["areas"]
        self.assertEqual(len(divisions), 8)
        self.assertTrue(all(row["level"] == "division" for row in divisions))
        for division in divisions:
            districts = self.client.get("/api/areas", params={"parent": division["id"]}).json()["areas"]
            self.assertTrue(districts)
            upazilas = self.client.get("/api/areas", params={"parent": districts[0]["id"]}).json()["areas"]
            self.assertTrue(upazilas)
            self.assertEqual(upazilas[0]["level"], "upazila")
        self.assertEqual(self.client.get("/api/areas?parent=missing").status_code, 404)

    def test_by_area_honest_sample_values_and_unknowns(self):
        response = self.client.get(f"/api/soil/by-area/{self.area_id}")
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertTrue(result["is_sample"])
        self.assertEqual(result["confidence"]["level"], "low")
        self.assertIsNone(result["profile"]["phosphorus"]["value"])
        self.assertEqual(result["levels"]["phosphorus"], "unknown")
        self.assertIn("total_nitrogen_only", result["warnings"])
        self.assertEqual(len(result["crops"]), 8)
        self.assertIn("organic_matter", result["ideal_ranges"])
        self.assertEqual(result["fertilizer_plan"]["status"], "sample_only")
        self.assertEqual(self.client.get("/api/soil/by-area/nowhere").status_code, 404)

    def test_location_resolves_real_polygon_and_does_not_return_coordinates(self):
        with soil.connect_db(self.path) as db:
            area = db.execute("SELECT boundary_geojson,centroid_lat,centroid_lng FROM admin_areas WHERE id=?", (self.area_id,)).fetchone()
        if not area[0]:
            self.skipTest("Licensed full boundary catalog not installed")
        response = self.client.get("/api/soil/by-location", params={"lat": area[1], "lng": area[2]})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["area"]["id"], self.area_id)
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertNotIn("centroid_lat", response.text)
        self.assertNotIn(str(area[2]), response.text)
        private = self.client.post("/api/soil/resolve-location", json={"lat": area[1], "lng": area[2]})
        self.assertEqual(private.status_code, 200)
        self.assertEqual(private.json()["area"]["id"], self.area_id)
        self.assertEqual(private.headers["cache-control"], "no-store")

    def test_outside_bangladesh_and_invalid_coordinates(self):
        for lat, lng in [(51.5, -0.1), (24.8, 88.1)]:
            response = self.client.get("/api/soil/by-location", params={"lat": lat, "lng": lng})
            self.assertEqual(response.status_code, 422)
            self.assertEqual(response.json()["detail"], "outside_bangladesh")
        for query in ["lat=NaN&lng=90", "lat=91&lng=90", "lat=23&lng=181", "lat=23"]:
            self.assertEqual(self.client.get(f"/api/soil/by-location?{query}").status_code, 422)
        self.assertEqual(self.client.post("/api/soil/resolve-location", json={"lat": 200, "lng": 91}).status_code, 422)

    def test_partial_lab_refinement_does_not_upgrade_other_confidence(self):
        refined = self.client.post("/api/soil/recommendations", json={"upazilaId": self.area_id, "crop": "aman", "refinements": {"optional_lab_values": {"ph": 7}}}).json()
        self.assertEqual(refined["profile"]["ph"]["confidence"], 1)
        self.assertLess(refined["profile"]["nitrogen"]["confidence"], 1)
        self.assertEqual(refined["confidence"]["level"], "low")
        self.assertTrue(refined["confidence"]["your_test"])

    def test_refinements_override_only_submitted_fields_and_never_mutate_area(self):
        response = self.client.post("/api/soil/recommendations", json={"upazilaId": self.area_id, "crop": "potato", "refinements": {"soil_feel": "sandy", "drainage": "waterlogged", "optional_lab_values": {"ph": 4.5, "N": 0.18, "P": 15, "K": 0.2, "om": 3}}})
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result["profile"]["ph"]["value"], 4.5)
        self.assertEqual(result["profile"]["ph"]["confidence"], 1)
        self.assertEqual(result["profile"]["ph"]["method"], "your_test")
        self.assertEqual(result["confidence"]["level"], "high")
        self.assertTrue(result["confidence"]["your_test"])
        self.assertEqual(result["profile"]["texture"]["value"], "sandy")
        self.assertFalse(result["is_sample"])
        self.assertNotIn("sample_data", result["warnings"])
        self.assertIn("sample_methodology", result["warnings"])
        self.assertIn("strong_acidity", result["warnings"])
        self.assertIn("waterlogging", result["warnings"])
        self.assertEqual(result["applied_refinements"]["optional_lab_values"]["ph"], 4.5)
        changed_crop = self.client.post("/api/soil/recommendations", json={"upazilaId": self.area_id, "crop": "wheat", "refinements": result["applied_refinements"]}).json()
        self.assertEqual(changed_crop["profile"]["ph"]["value"], 4.5)
        original = self.client.get(f"/api/soil/by-area/{self.area_id}").json()
        self.assertEqual(original["profile"]["ph"]["value"], 6.2)
        self.assertEqual(original["chosen_crop"], "aman")

    def test_recommendations_validation(self):
        for body in [
            {"upazilaId": self.area_id, "crop": "invented"},
            {"upazilaId": self.area_id, "crop": "aman", "refinements": {"optional_lab_values": {"ph": 15}}},
            {"upazilaId": self.area_id, "crop": "aman", "refinements": {"optional_lab_values": {"N": -1}}},
            {"upazilaId": self.area_id, "crop": "aman", "refinements": {"soil_feel": "mud"}},
            {"upazilaId": self.area_id, "crop": "aman", "lat": 23.4},
            {"upazilaId": self.area_id, "crop": "aman", "refinements": {"optional_lab_values": {"ph": True}}},
            {"upazilaId": self.area_id, "crop": "aman", "refinements": {"optional_lab_values": {"ph": "6.5"}}},
        ]:
            self.assertEqual(self.client.post("/api/soil/recommendations", json=body).status_code, 422)
        self.assertEqual(self.client.post("/api/soil/resolve-location", json={"lat": True, "lng": 90}).status_code, 422)

    def test_fertilizer_lookup_prefers_specific_class_without_duplicate_doses(self):
        levels = {"nitrogen": "low", "phosphorus": "medium", "potassium": "high", "organic_matter": "low"}
        with soil.connect_db(self.path) as db:
            db.execute("INSERT INTO fertilizer_rules VALUES (?,?,?,?,?,?,?,?)", ("unit-test-rule", "maize", "low/medium/high/low", "urea", 123, json.dumps([{"stage": "basal", "days": 0, "fraction": 1}]), 1, "test fixture"))
            result = soil.fertilizer_plan(db, "maize", levels)
            self.assertEqual(len(result["items"]), 1)
            self.assertEqual(result["items"][0]["kg_per_hectare"], 123)
            db.execute("DELETE FROM fertilizer_rules WHERE id='unit-test-rule'")

    def test_duplicate_fertilizer_imports_never_duplicate_doses(self):
        levels = {"nitrogen": "low", "phosphorus": "medium", "potassium": "high", "organic_matter": "low"}
        with soil.connect_db(self.path) as db:
            db.execute("INSERT INTO fertilizer_rules VALUES (?,?,?,?,?,?,?,?)", ("duplicate-import", "maize", "*", "urea", 999, json.dumps([{"stage": "basal", "days": 0, "fraction": 1}]), 1, "test fixture"))
            result = soil.fertilizer_plan(db, "maize", levels)
            self.assertEqual(sum(item["fertilizer"] == "urea" for item in result["items"]), 1)
            db.execute("DELETE FROM fertilizer_rules WHERE id='duplicate-import'")

    def test_conflicting_approved_doses_are_withheld(self):
        levels = {"nitrogen": "low", "phosphorus": "medium", "potassium": "high", "organic_matter": "low"}
        with soil.connect_db(self.path) as db:
            schedule = json.dumps([{"stage": "basal", "days": 0, "fraction": 1}])
            for rule_id, dose in (("conflict-first", 100), ("conflict-second", 200)):
                db.execute("INSERT INTO fertilizer_rules VALUES (?,?,?,?,?,?,?,?)", (rule_id, "maize", "low/medium/high/low", "urea", dose, schedule, 0, "test fixture"))
            result = soil.fertilizer_plan(db, "maize", levels)
            self.assertEqual(result["status"], "unavailable")
            self.assertEqual(result["items"], [])
            self.assertEqual(result["reason"], "conflicting_reviewed_rules")
            db.execute("DELETE FROM fertilizer_rules WHERE id IN ('conflict-first','conflict-second')")

    def test_verified_rule_cannot_issue_doses_with_missing_or_sample_inputs(self):
        levels = {"nitrogen": "low", "phosphorus": "medium", "potassium": "high", "organic_matter": "low"}
        profile = {name: soil.property_value(1, confidence=0.9, source="srdi") for name in ("ph", "nitrogen", "phosphorus", "potassium", "organic_matter")}
        with soil.connect_db(self.path) as db:
            db.execute("UPDATE fertilizer_rules SET is_sample=0 WHERE crop='wheat'")
            try:
                self.assertEqual(soil.fertilizer_plan(db, "wheat", levels, profile)["status"], "unavailable")
                with patch.dict(soil.THRESHOLDS, {"is_sample": False}):
                    self.assertEqual(soil.fertilizer_plan(db, "wheat", levels, profile)["status"], "verified")
                    profile["nitrogen"]["value"] = None
                    self.assertEqual(soil.fertilizer_plan(db, "wheat", levels, profile)["items"], [])
                    profile["nitrogen"]["value"] = 0.1
                    profile["nitrogen"]["is_sample"] = True
                    self.assertEqual(soil.fertilizer_plan(db, "wheat", levels, profile)["items"], [])
            finally:
                db.execute("UPDATE fertilizer_rules SET is_sample=1 WHERE crop='wheat'")

    def test_reinitializing_database_does_not_duplicate_rows(self):
        with soil.connect_db(self.path) as db:
            before = {table: db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in ("admin_areas", "soil_profiles", "fertilizer_rules")}
        soil._initialized.discard(str(self.path.resolve()))
        soil.init_database(self.path)
        with soil.connect_db(self.path) as db:
            after = {table: db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in before}
        self.assertEqual(before, after)

    def test_partial_local_profile_keeps_local_observation_and_falls_back_for_missing_chemistry(self):
        with soil.connect_db(self.path) as db:
            district = soil.seed_area_id(db, "rajshahi-district")
            candidate = db.execute("SELECT id FROM admin_areas WHERE parent_id=? AND level='upazila' LIMIT 1", (district,)).fetchone()[0]
            properties = {"drainage": soil.property_value("waterlogged", confidence=0.9, source="srdi")}
            db.execute("INSERT INTO soil_profiles VALUES (?,?,?,?,?)", (candidate, json.dumps(properties), "2026-12-04", 0, "test SRDI"))
        try:
            result = self.client.get(f"/api/soil/by-area/{candidate}").json()
            self.assertEqual(result["fallback"], "district")
            self.assertEqual(result["profile"]["drainage"]["value"], "waterlogged")
            self.assertEqual(result["profile"]["drainage"]["confidence"], 0.9)
            self.assertEqual(result["profile"]["ph"]["value"], 6.7)
            self.assertEqual(result["profile"]["ph"]["scope"], "district")
            self.assertIn("waterlogging", result["warnings"])
        finally:
            with soil.connect_db(self.path) as db:
                db.execute("DELETE FROM soil_profiles WHERE area_id=?", (candidate,))

    def test_result_cache_returns_isolated_copies(self):
        first = soil.soil_result(self.area_id, path=self.path)
        first["profile"]["ph"]["value"] = 12
        first["fertilizer_plan"]["items"].clear()
        second = soil.soil_result(self.area_id, path=self.path)
        self.assertEqual(second["profile"]["ph"]["value"], 6.2)
        self.assertTrue(second["fertilizer_plan"]["items"])

    def test_district_fallback_is_explicit_and_unknown_area_has_no_fake_score(self):
        with soil.connect_db(self.path) as db:
            district = soil.seed_area_id(db, "rajshahi-district")
            candidate = db.execute("SELECT id FROM admin_areas WHERE parent_id=? AND level='upazila' LIMIT 1", (district,)).fetchone()[0]
        result = self.client.get(f"/api/soil/by-area/{candidate}").json()
        self.assertEqual(result["fallback"], "district")
        self.assertIn("fallback_district", result["warnings"])
        with soil.connect_db(self.path) as db:
            candidate = db.execute("SELECT a.id FROM admin_areas a WHERE a.level='upazila' AND a.aez_code IS NULL AND a.id NOT IN (SELECT area_id FROM soil_profiles) AND a.parent_id NOT IN (SELECT area_id FROM soil_profiles) LIMIT 1").fetchone()[0]
        empty = self.client.get(f"/api/soil/by-area/{candidate}").json()
        self.assertEqual(empty["fallback"], "none")
        self.assertIsNone(empty["score"])
        self.assertTrue(all(item["value"] is None for item in empty["profile"].values()))

    def test_aez_fallback_caps_confidence_and_surfaces_reviewed_problem_flags(self):
        with soil.connect_db(self.path) as db:
            candidate = db.execute("SELECT a.id FROM admin_areas a WHERE a.level='upazila' AND a.aez_code IS NULL AND a.id NOT IN (SELECT area_id FROM soil_profiles) AND a.parent_id NOT IN (SELECT area_id FROM soil_profiles) LIMIT 1").fetchone()[0]
            properties = {"ph": soil.property_value(5.8, "pH", 0.9, "srdi"), "problem_flags": soil.property_value(["waterlogging"], confidence=0.8, source="srdi")}
            db.execute("INSERT INTO aez_zones VALUES (?,?,?,?,?,?,?,?)", ("test-zone", "Test zone", "পরীক্ষা", "{}", "[]", json.dumps(properties), "2026-12-04", 0))
            db.execute("UPDATE admin_areas SET aez_code='test-zone' WHERE id=?", (candidate,))
        try:
            result = self.client.get(f"/api/soil/by-area/{candidate}").json()
            self.assertEqual(result["fallback"], "aez")
            self.assertEqual(result["profile"]["ph"]["confidence"], soil.THRESHOLDS["confidence"]["fallback_cap"])
            self.assertIn("waterlogging", result["warnings"])
        finally:
            with soil.connect_db(self.path) as db:
                db.execute("UPDATE admin_areas SET aez_code=NULL WHERE id=?", (candidate,))
                db.execute("DELETE FROM aez_zones WHERE code='test-zone'")

    def test_rate_limiter_returns_retry_after(self):
        with patch.object(soil, "_hits", soil.OrderedDict()):
            for _ in range(120):
                response = self.client.get("/api/areas")
            self.assertEqual(response.status_code, 200)
            blocked = self.client.get("/api/areas")
            self.assertEqual(blocked.status_code, 429)
            self.assertIn("retry-after", blocked.headers)


class SoilServerIntegrationTests(unittest.TestCase):
    def test_private_route_errors_are_never_cached_by_the_app(self):
        from api.server import app

        with TestClient(app) as client:
            responses = [
                client.get("/api/soil/by-location", params={"lat": 100, "lng": 90}),
                client.post("/api/soil/resolve-location", json={"lat": 0, "lng": 0}),
                client.post("/api/soil/recommendations", json={"upazilaId": "missing", "crop": "aman"}),
            ]
        for response in responses:
            self.assertGreaterEqual(response.status_code, 400)
            self.assertEqual(response.headers.get("cache-control"), "no-store")


if __name__ == "__main__":
    unittest.main()
