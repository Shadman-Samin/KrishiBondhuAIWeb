"""Area soil estimates. No GPS or farmer refinements are written to the soil database.

SQLite stores public area data; user profile persistence belongs to the web client.
The shipped soil/crop/fertilizer fixtures are explicitly unverified sample data.
"""
from __future__ import annotations

import copy
import gzip
import hashlib
import json
import logging
import math
import os
import sqlite3
import threading
import time
from collections import OrderedDict, deque
from contextlib import contextmanager
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Path as PathParam, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field

DATA_DIR = Path(__file__).with_name("soil_data")
THRESHOLDS = json.loads((DATA_DIR / "thresholds.json").read_text(encoding="utf-8"))
PROPERTY_UNITS = {"ph": "pH", "nitrogen": "total_pct", "phosphorus": "mg/kg",
                  "potassium": "cmol/kg", "organic_matter": "%", "texture": "",
                  "salinity": "", "drainage": ""}
_init_lock = threading.Lock()
_initialized: set[str] = set()
_cache: OrderedDict = OrderedDict()
_cache_lock = threading.Lock()
_limit_lock = threading.Lock()
_hits: OrderedDict = OrderedDict()


class _SoilLocationLogFilter(logging.Filter):
    def filter(self, record):
        # GET is kept for API compatibility; the browser uses POST to keep GPS out of URLs.
        if isinstance(record.args, tuple) and len(record.args) >= 3:
            args = list(record.args)
            if isinstance(args[2], str) and args[2].split("?", 1)[0] == "/api/soil/by-location":
                args[2] = "/api/soil/by-location"
                record.args = tuple(args)
        return True


logging.getLogger("uvicorn.access").addFilter(_SoilLocationLogFilter())


def database_path(path=None) -> Path:
    return Path(path or os.environ.get("SOIL_DB_PATH", str(DATA_DIR.parent.parent / "data" / "soil.sqlite3")))


@contextmanager
def connect_db(path=None):
    connection = sqlite3.connect(str(database_path(path)), timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def property_value(value=None, unit="", confidence=0.0, source="manual", *, is_sample=False, method=None):
    result = {"value": value, "unit": unit, "confidence": confidence,
              "source": source, "is_sample": is_sample}
    if method:
        result["method"] = method
    return result


def init_database(path=None) -> Path:
    target = database_path(path)
    key = str(target.resolve())
    if key in _initialized and target.exists():
        return target
    with _init_lock:
        if key in _initialized and target.exists():
            return target
        target.parent.mkdir(parents=True, exist_ok=True)
        with connect_db(target) as db:
            db.executescript((DATA_DIR / "schema.sql").read_text(encoding="utf-8"))
            seed = json.loads((DATA_DIR / "seed.json").read_text(encoding="utf-8"))
            catalog = DATA_DIR / "admin-areas.json.gz"
            if catalog.exists():
                with gzip.open(catalog, "rt", encoding="utf-8") as stream:
                    areas = json.load(stream)
                if isinstance(areas, dict):
                    areas = areas.get("areas", areas.get("admin_areas", []))
            else:
                areas = seed["admin_areas"]
            # Parents precede children in both shipped catalogs.
            for area in areas:
                boundary = area.get("boundary_geojson")
                if isinstance(boundary, dict):
                    boundary = json.dumps(boundary)
                db.execute("INSERT OR IGNORE INTO admin_areas VALUES (?,?,?,?,?,?,?,?,?,?)",
                           (area["id"], area.get("parent_id"), area["level"], area["name_en"],
                            area.get("name_bn") or area["name_en"], area.get("centroid_lat"),
                            area.get("centroid_lng"), boundary, area.get("aez_code"), area.get("is_sample", 0)))
            for zone in seed["aez_zones"]:
                db.execute("INSERT OR IGNORE INTO aez_zones (code,name_en,name_bn,soil_notes_json,common_problems_json,is_sample) VALUES (?,?,?,?,?,1)",
                           (zone["code"], zone["name_en"], zone["name_bn"], json.dumps(zone["soil_notes"]), json.dumps(zone["common_problems"])))
            for entry in seed["soil_profiles"]:
                area_id = seed_area_id(db, entry["area_id"])
                if not area_id:
                    continue
                properties = {name: property_value(value, PROPERTY_UNITS[name], 0.2 if value is not None else 0,
                                                   is_sample=True, method="total_nitrogen" if name == "nitrogen" else None)
                              for name, value in entry["values"].items()}
                db.execute("INSERT OR IGNORE INTO soil_profiles VALUES (?,?,?,?,?)", (area_id, json.dumps(properties), seed["updated_at"], 1, seed["_note"]))
            for crop in seed["crop_suitability"]:
                db.execute("INSERT OR IGNORE INTO crop_suitability VALUES (?,?,?,?,?,1)",
                           (crop["crop"], crop["name_en"], crop["name_bn"], crop["season"], json.dumps(crop["conditions"])))
                for item in seed["fertilizer_sample"]["items"]:
                    rule_id = f"sample-{crop['crop']}-{item['fertilizer']}"
                    db.execute("INSERT OR IGNORE INTO fertilizer_rules VALUES (?,?,?,?,?,?,1,?)", (rule_id, crop["crop"], "*", item["fertilizer"], item["kg_per_hectare"], json.dumps(item["schedule"]), seed["fertilizer_sample"]["_note"]))
        _initialized.add(key)
    return target


def seed_area_id(db, alias):
    if db.execute("SELECT 1 FROM admin_areas WHERE id=?", (alias,)).fetchone():
        return alias
    # Keep seed fixtures linked to real administrative IDs when the HDX catalog is installed.
    aliases = {"savar": ("Savar", "upazila"), "cumilla-adarsha": ("Adarsha Sadar", "upazila"),
               "rajshahi-district": ("Rajshahi", "district"), "dumuria": ("Dumuria", "upazila")}
    name, level = aliases.get(alias, (alias, "upazila"))
    row = db.execute("SELECT id FROM admin_areas WHERE name_en=? COLLATE NOCASE AND level=?", (name, level)).fetchone()
    if not row and alias == "cumilla-adarsha":
        row = db.execute("SELECT id FROM admin_areas WHERE name_en LIKE '%Adarsha%' AND level='upazila'").fetchone()
    return row["id"] if row else None


def derive_level(name: str, value: float | None) -> str:
    if value is None or not math.isfinite(value):
        return "unknown"
    if name == "acidity":
        config = THRESHOLDS["acidity"]
        if value < config["strongly_acidic_below"]:
            return "strongly_acidic"
        if value < config["acidic_below"]:
            return "acidic"
        return "alkaline" if value > config["alkaline_above"] else "balanced"
    bounds = THRESHOLDS["levels"][name]["bounds"]
    return ("low", "medium", "high", "very_high")[sum(value >= limit for limit in bounds)]


def health_score(levels: dict) -> int | None:
    config = THRESHOLDS["score"]
    points = [(config["acidity_points"] if key == "acidity" else config["level_points"]).get(level)
              for key, level in levels.items() if key in config["weights"]]
    if sum(point is not None for point in points) < config["minimum_properties"]:
        return None
    weighted = [(config["weights"][key], (config["acidity_points"] if key == "acidity" else config["level_points"]).get(level))
                for key, level in levels.items() if key in config["weights"] and level != "unknown"]
    return round(sum(weight * point for weight, point in weighted) / sum(weight for weight, _ in weighted))


def score_verdict(score: int | None) -> str:
    if score is None:
        return "unknown_verdict"
    limits = THRESHOLDS["score"]["verdict"]
    return "good_verdict" if score >= limits["good_at"] else "fair_verdict" if score >= limits["fair_at"] else "poor_verdict"


def convert_amount(kg_per_hectare: float) -> dict:
    units = THRESHOLDS["units"]
    acre = kg_per_hectare * units["acre_sqm"] / units["hectare_sqm"]
    decimal = acre / units["decimals_per_acre"]
    return {"decimal": round(decimal, 4), "bigha": round(decimal * units["decimals_per_bigha"], 4), "acre": round(acre, 4)}


def _ring_contains(lng, lat, ring):
    inside = False
    for index, (x1, y1, *_) in enumerate(ring):
        x2, y2 = ring[(index + 1) % len(ring)][:2]
        cross = (lng - x1) * (y2 - y1) - (lat - y1) * (x2 - x1)
        if abs(cross) < 1e-10 and min(x1, x2) - 1e-10 <= lng <= max(x1, x2) + 1e-10 and min(y1, y2) - 1e-10 <= lat <= max(y1, y2) + 1e-10:
            return True
        if (y1 > lat) != (y2 > lat) and lng < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def point_in_geometry(lng: float, lat: float, geometry: dict) -> bool:
    if geometry.get("type") == "Feature":
        geometry = geometry["geometry"]
    if geometry.get("type") == "FeatureCollection":
        return any(point_in_geometry(lng, lat, feature) for feature in geometry["features"])
    kind = geometry.get("type")
    polygons = [geometry["coordinates"]] if kind == "Polygon" else geometry.get("coordinates", []) if kind == "MultiPolygon" else []
    return any(polygon and _ring_contains(lng, lat, polygon[0]) and not any(_ring_contains(lng, lat, hole) for hole in polygon[1:]) for polygon in polygons)


def resolve_area(db, lat: float, lng: float):
    if not math.isfinite(lat) or not math.isfinite(lng) or not (20.5 <= lat <= 26.8 and 88 <= lng <= 92.8):
        raise HTTPException(422, detail="outside_bangladesh")
    country = db.execute("SELECT boundary_geojson FROM admin_areas WHERE level='country' AND boundary_geojson IS NOT NULL LIMIT 1").fetchone()
    if country and not point_in_geometry(lng, lat, json.loads(country[0])):
        raise HTTPException(422, detail="outside_bangladesh")
    rows = db.execute("SELECT * FROM admin_areas WHERE level='upazila' AND boundary_geojson IS NOT NULL AND is_sample=0 ORDER BY id").fetchall()
    for row in rows:
        if point_in_geometry(lng, lat, json.loads(row["boundary_geojson"])):
            return row["id"]
    # Centroids never stand in for administrative boundaries.
    raise HTTPException(404, detail="area_boundary_unavailable")


def _area_detail(db, area):
    district = area if area["level"] == "district" else db.execute("SELECT * FROM admin_areas WHERE id=?", (area["parent_id"],)).fetchone()
    if area["level"] == "union":
        district = db.execute("SELECT * FROM admin_areas WHERE id=?", (district["parent_id"],)).fetchone()
    division = db.execute("SELECT * FROM admin_areas WHERE id=?", (district["parent_id"],)).fetchone()
    return {"id": area["id"], "name_en": area["name_en"], "name_bn": area["name_bn"],
            "district_id": district["id"], "district_en": district["name_en"], "district_bn": district["name_bn"],
            "division_id": division["id"], "division_en": division["name_en"], "division_bn": division["name_bn"], "aez_code": area["aez_code"]}


def _load_profile(db, area_id):
    area = db.execute("SELECT * FROM admin_areas WHERE id=? AND level IN ('upazila','union')", (area_id,)).fetchone()
    if not area:
        raise HTTPException(404, detail="area_not_found")
    detail = _area_detail(db, area)
    candidates = []
    for scope, candidate_id in (("upazila", area_id), ("district", detail["district_id"])):
        row = db.execute("SELECT * FROM soil_profiles WHERE area_id=?", (candidate_id,)).fetchone()
        if row:
            candidates.append((scope, json.loads(row["properties_json"]), bool(row["is_sample"]), row["updated_at"], row["source_note"]))
    zone = db.execute("SELECT * FROM aez_zones WHERE code=?", (area["aez_code"],)).fetchone()
    if zone:
        candidates.append(("aez", json.loads(zone["properties_json"]), bool(zone["is_sample"]), zone["updated_at"], "aez"))
    profile = {}
    scopes, dates, notes = set(), set(), set()
    for name in (*PROPERTY_UNITS, "organic_carbon", "sand", "silt", "clay", "problem_flags"):
        for scope, raw, sample, updated, note in candidates:
            prop = raw.get(name)
            if prop is None or prop.get("value") is None:
                continue
            prop = dict(prop)
            prop.setdefault("is_sample", sample)
            prop.setdefault("updated_at", updated)
            prop["scope"] = scope
            if scope in ("district", "aez"):
                prop["confidence"] = min(prop.get("confidence", 0), THRESHOLDS["confidence"]["fallback_cap"])
            profile[name] = prop
            scopes.add(scope)
            if updated:
                dates.add(updated)
            if note:
                notes.add(note)
            break
        if name in PROPERTY_UNITS and name not in profile:
            profile[name] = property_value(unit=PROPERTY_UNITS[name])
    # A partial local SRDI row must not hide an available district/AEZ nutrient estimate.
    fallback = "aez" if "aez" in scopes else "district" if "district" in scopes else "upazila" if scopes else "none"
    return detail, profile, fallback, any(prop["is_sample"] for prop in profile.values()), max(dates) if dates else None, "; ".join(sorted(notes))


class LabValues(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    ph: float | None = Field(default=None, ge=0, le=14, strict=True)
    N: float | None = Field(default=None, ge=0, le=5, strict=True)
    P: float | None = Field(default=None, ge=0, le=1000, strict=True)
    K: float | None = Field(default=None, ge=0, le=20, strict=True)
    om: float | None = Field(default=None, ge=0, le=100, strict=True)


class Refinements(BaseModel):
    model_config = ConfigDict(extra="forbid")
    soil_feel: Literal["sandy", "loamy", "sticky"] | None = None
    drainage: Literal["fast", "slow", "waterlogged"] | None = None
    optional_lab_values: LabValues | None = None


class RecommendationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    upazilaId: str = Field(min_length=1, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")
    crop: str = Field(min_length=1, max_length=40, pattern=r"^[a-z0-9_-]+$")
    refinements: Refinements | None = None


class LocationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    lat: float = Field(ge=-90, le=90, strict=True)
    lng: float = Field(ge=-180, le=180, strict=True)


def apply_refinements(profile, refinements):
    if not refinements:
        return
    if refinements.soil_feel:
        texture = {"sandy": "sandy", "loamy": "loam", "sticky": "clay"}[refinements.soil_feel]
        profile["texture"] = property_value(texture, confidence=0.6, method="farmer_observation")
    if refinements.drainage:
        profile["drainage"] = property_value(refinements.drainage, confidence=0.6, method="farmer_observation")
    if refinements.optional_lab_values:
        for field, name in {"ph": "ph", "N": "nitrogen", "P": "phosphorus", "K": "potassium", "om": "organic_matter"}.items():
            value = getattr(refinements.optional_lab_values, field)
            if value is not None:
                profile[name] = property_value(value, PROPERTY_UNITS[name], 1, method="your_test")


def suitability(db, profile):
    results = []
    for row in db.execute("SELECT * FROM crop_suitability ORDER BY crop"):
        conditions = json.loads(row["conditions_json"])
        missing = any(profile[name]["value"] is None for name in ("ph", "texture", "salinity", "drainage"))
        reasons = []
        ph = profile["ph"]["value"]
        if ph is not None and not conditions["ph"][0] <= ph <= conditions["ph"][1]:
            reasons.append("check_acidity")
        if profile["drainage"]["value"] is not None and profile["drainage"]["value"] not in conditions["drainage"]:
            reasons.append("check_drainage")
        if profile["salinity"]["value"] is not None and profile["salinity"]["value"] not in conditions["salinity"]:
            reasons.append("check_salinity")
        texture_match = profile["texture"]["value"] in conditions["textures"]
        rating = "possible" if reasons or missing else "excellent" if texture_match else "good"
        results.append({"id": row["crop"], "name_en": row["name_en"], "name_bn": row["name_bn"], "season": row["season"],
                        "suitability": rating, "reason": reasons[0] if reasons else "insufficient_data" if missing else "matches_soil",
                        "is_sample": bool(row["is_sample"])})
    return sorted(results, key=lambda result: ({"excellent": 0, "good": 1, "possible": 2}[result["suitability"]], result["id"]))


def fertilizer_plan(db, crop, levels, profile=None):
    if not db.execute("SELECT 1 FROM crop_suitability WHERE crop=?", (crop,)).fetchone():
        raise HTTPException(422, detail="crop_not_supported")
    soil_class = "/".join(levels[key] for key in ("nitrogen", "phosphorus", "potassium", "organic_matter"))
    rules = db.execute("SELECT * FROM fertilizer_rules WHERE crop=? AND soil_class IN (?, '*') ORDER BY is_sample, soil_class DESC, fertilizer, id", (crop, soil_class)).fetchall()
    # A full class-specific set wins over a generic set, never sum two doses.
    exact = [row for row in rules if row["soil_class"] == soil_class]
    # Multiple imports must never create two doses of the same fertilizer.
    by_fertilizer = {}
    for row in exact or rules:
        previous = by_fertilizer.get(row["fertilizer"])
        if previous is not None and not row["is_sample"] and not previous["is_sample"] and (row["kg_per_hectare"], row["split_schedule_json"]) != (previous["kg_per_hectare"], previous["split_schedule_json"]):
            return {"is_sample": False, "status": "unavailable", "soil_class": soil_class, "items": [], "reason": "conflicting_reviewed_rules"}
        by_fertilizer.setdefault(row["fertilizer"], row)
    rules = list(by_fertilizer.values())
    is_sample = any(bool(row["is_sample"]) for row in rules)
    if rules and not is_sample:
        required = ("ph", "nitrogen", "phosphorus", "potassium", "organic_matter")
        complete = profile is not None and all(profile[name]["value"] is not None and not profile[name].get("is_sample", False) for name in required)
        if THRESHOLDS.get("is_sample", True) or not complete or "unknown" in soil_class:
            return {"is_sample": False, "status": "unavailable", "soil_class": soil_class, "items": [], "reason": "soil_test_and_reviewed_rules_required"}
    items = [{"fertilizer": row["fertilizer"], "kg_per_hectare": row["kg_per_hectare"],
              "amounts": convert_amount(row["kg_per_hectare"]), "schedule": json.loads(row["split_schedule_json"]),
              "is_sample": bool(row["is_sample"])} for row in rules]
    is_sample = any(item["is_sample"] for item in items)
    return {"is_sample": is_sample, "status": "sample_only" if is_sample else "verified" if items else "unavailable",
            "soil_class": soil_class, "items": items}


def soil_result(area_id, crop="aman", refinements=None, path=None):
    target = init_database(path)
    cache_key = (str(target), target.stat().st_mtime_ns, area_id, crop)
    with _cache_lock:
        cached = _cache.get(cache_key)
    if refinements is None and cached is not None:
        return copy.deepcopy(cached)
    with connect_db(target) as db:
        area, profile, fallback, is_sample, updated, note = _load_profile(db, area_id)
        apply_refinements(profile, refinements)
        is_sample = any(prop.get("is_sample", False) for prop in profile.values())
        levels = {name: derive_level(name, profile["ph" if name == "acidity" else name]["value"])
                  for name in ("acidity", "nitrogen", "phosphorus", "potassium", "organic_matter")}
        confidences = [profile[name]["confidence"] if profile[name]["value"] is not None else 0 for name in PROPERTY_UNITS]
        confidence = sum(confidences) / len(confidences)
        your_test = any(prop.get("method") == "your_test" for prop in profile.values())
        numeric_test = all(profile[name].get("method") == "your_test" for name in ("ph", "nitrogen", "phosphorus", "potassium", "organic_matter"))
        conf_level = "high" if numeric_test else "high" if confidence >= THRESHOLDS["confidence"]["high_at"] else "medium" if confidence >= THRESHOLDS["confidence"]["medium_at"] else "low"
        warnings = ["sample_methodology"] if THRESHOLDS.get("is_sample", True) else []
        if is_sample:
            warnings.append("sample_data")
        if any(prop["value"] is None for prop in profile.values()):
            warnings.append("missing_properties")
        if levels["acidity"] == "strongly_acidic":
            warnings.append("strong_acidity")
        if profile["salinity"]["value"] in ("medium", "high", "very_high"):
            warnings.append("salinity")
        if profile["drainage"]["value"] == "waterlogged":
            warnings.append("waterlogging")
        flags = profile.get("problem_flags", {}).get("value", [])
        for flag in ("salinity", "strong_acidity", "waterlogging"):
            if flag in flags and flag not in warnings:
                warnings.append(flag)
        if profile["nitrogen"]["value"] is not None:
            warnings.append("total_nitrogen_only")
        if fallback != "upazila":
            warnings.append("no_data" if fallback == "none" else f"fallback_{fallback}")
        ideal = {name: f"{config['ideal'][0]}–{config['ideal'][1]} {config['unit']}" for name, config in THRESHOLDS["levels"].items()}
        ideal["ph"] = f"{THRESHOLDS['acidity']['ideal'][0]}–{THRESHOLDS['acidity']['ideal'][1]} pH"
        score = health_score(levels)
        result = {"area": area, "profile": profile, "levels": levels, "confidence": {"level": conf_level, "value": round(confidence, 3), "your_test": your_test},
                  "score": score, "verdict": score_verdict(score), "warnings": warnings, "is_sample": is_sample, "methodology_is_sample": THRESHOLDS.get("is_sample", True), "fallback": fallback, "updated_at": updated,
                  "source_note": note, "ideal_ranges": ideal, "crops": suitability(db, profile), "fertilizer_plan": fertilizer_plan(db, crop, levels, profile), "chosen_crop": crop,
                  "applied_refinements": refinements.model_dump(exclude_none=True) if refinements else {}}
    if refinements is None:
        with _cache_lock:
            _cache[cache_key] = copy.deepcopy(result)
            while len(_cache) > 512:
                _cache.popitem(last=False)
    return result


def soil_rate_limit(request: Request):
    # ponytail: per-worker limit; use a shared gateway limiter for multi-worker deployments.
    key = hashlib.sha256((request.client.host if request.client else "unknown").encode()).hexdigest()
    now = time.monotonic()
    with _limit_lock:
        hits = _hits.setdefault(key, deque())
        while hits and now - hits[0] >= 60:
            hits.popleft()
        if len(hits) >= 120:
            raise HTTPException(429, detail="rate_limited", headers={"Retry-After": "60"})
        hits.append(now)
        _hits.move_to_end(key)
        while len(_hits) > 10000:
            _hits.popitem(last=False)


router = APIRouter(prefix="/api", tags=["soil"], dependencies=[Depends(soil_rate_limit)])


@router.get("/areas")
def areas(response: Response, parent: str = Query(default="bd", max_length=80)):
    target = init_database()
    with connect_db(target) as db:
        if not db.execute("SELECT 1 FROM admin_areas WHERE id=?", (parent,)).fetchone():
            raise HTTPException(404, detail="area_not_found")
        rows = db.execute("SELECT id,parent_id,level,name_en,name_bn,aez_code FROM admin_areas WHERE parent_id=? ORDER BY name_en", (parent,)).fetchall()
    response.headers["Cache-Control"] = "public, max-age=86400"
    return {"areas": [dict(row) for row in rows]}


@router.get("/soil/by-area/{upazila_id}")
def by_area(response: Response, upazila_id: str = PathParam(min_length=1, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")):
    response.headers["Cache-Control"] = "public, max-age=3600"
    return soil_result(upazila_id)


@router.get("/soil/by-location")
def by_location(response: Response, lat: float = Query(ge=-90, le=90, allow_inf_nan=False), lng: float = Query(ge=-180, le=180, allow_inf_nan=False)):
    target = init_database()
    with connect_db(target) as db:
        area_id = resolve_area(db, lat, lng)
    # Do not cache a URL containing a visitor's coordinates.
    response.headers["Cache-Control"] = "no-store"
    return soil_result(area_id)


@router.post("/soil/recommendations")
def recommendations(payload: RecommendationRequest, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return soil_result(payload.upazilaId, payload.crop, payload.refinements)


@router.post("/soil/resolve-location")
def resolve_location(payload: LocationRequest, response: Response):
    return by_location(response, payload.lat, payload.lng)
