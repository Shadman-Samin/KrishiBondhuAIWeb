#!/usr/bin/env python3
"""Import public area soil estimates; never accepts or stores farmer GPS.

ISRIC's REST service was announced paused on 2026-12-04. Network ingestion is
opt-in (--query-soilgrids); cached responses remain usable with --offline.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "KrishiBondhuVision"))
from api import soil

ENDPOINT = "https://rest.isric.org/soilgrids/v2.0/properties/query"
DEPTHS = {"0-5cm": 5, "5-15cm": 10, "15-30cm": 15}
PROPERTIES = {"phh2o": ("ph", 10, "pH"), "nitrogen": ("nitrogen", 1000, "total_pct"),
              "soc": ("organic_carbon", 100, "%"), "sand": ("sand", 10, "%"),
              "silt": ("silt", 10, "%"), "clay": ("clay", 10, "%")}


def now():
    return datetime.now(timezone.utc).isoformat()


def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    pending = path.with_suffix(path.suffix + ".tmp")
    pending.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False), encoding="utf-8")
    pending.replace(path)


class SoilGridsClient:
    def __init__(self, cache, *, interval=13, retries=3, offline=False, endpoint=ENDPOINT):
        if not math.isfinite(interval) or interval < 13:
            raise ValueError("ISRIC fair use: allow at least 13 seconds between requests")
        self.cache, self.interval, self.retries = cache, interval, retries
        self.offline, self.endpoint, self.last_call = offline, endpoint, None

    def query(self, lat, lng):
        parameters = [("lat", lat), ("lon", lng)]
        parameters += [("property", name) for name in PROPERTIES]
        parameters += [("depth", depth) for depth in DEPTHS]
        parameters += [("value", value) for value in ("mean", "Q0.05", "Q0.5", "Q0.95")]
        url = self.endpoint + "?" + urlencode(parameters)
        cache_path = self.cache / (hashlib.sha256(url.encode()).hexdigest() + ".json")
        if cache_path.exists():
            cached = json.loads(cache_path.read_text(encoding="utf-8"))
            if cached.get("url") == url:
                return cached["response"]
        if self.offline:
            raise FileNotFoundError("No cached SoilGrids response")
        for attempt in range(self.retries + 1):
            if self.last_call is not None:
                time.sleep(max(0, self.interval - (time.monotonic() - self.last_call)))
            # Persist the last request time so an interrupted run cannot exceed
            # fair use by immediately restarting. Run one importer per cache.
            throttle = self.cache / ".last-request"
            if throttle.exists():
                last_request = float(throttle.read_text(encoding="ascii"))
                time.sleep(max(0, min(self.interval, self.interval - (time.time() - last_request))))
            self.cache.mkdir(parents=True, exist_ok=True)
            throttle.write_text(str(time.time()), encoding="ascii")
            self.last_call = time.monotonic()
            try:
                request = Request(url, headers={"User-Agent": "KrishiBondhu-soil-ingestion/1.0", "Accept": "application/json"})
                with urlopen(request, timeout=40) as response:
                    payload = json.load(response)
                if not isinstance(payload.get("properties", {}).get("layers"), list):
                    raise ValueError("Unexpected SoilGrids response schema")
                atomic_json(cache_path, {"url": url, "fetched_at": now(), "license": "CC BY 4.0", "response": payload})
                return payload
            except (HTTPError, URLError, TimeoutError) as exc:
                if isinstance(exc, HTTPError) and exc.code not in (429, 500, 502, 503, 504):
                    raise
                if attempt == self.retries:
                    raise
                retry_after = exc.headers.get("Retry-After", "0") if isinstance(exc, HTTPError) else "0"
                wait = max(self.interval * (2 ** attempt), float(retry_after) if retry_after.isdigit() else 0)
                time.sleep(min(wait, 300))


def numeric(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value >= 0


def aggregate_soilgrids(responses, soc_to_om_factor=None):
    """Equal point weights and thickness-weighted topsoil means (0-30 cm).

    The confidence index is a conservative UX heuristic, NOT a calibrated
    probability: 1/(1+relative Q95-Q05 width), capped at .8. Missing bounds=.2.
    Full raw responses/quantiles stay in the ingestion cache for reprocessing.
    """
    gathered = {key: [] for key in PROPERTIES}
    for payload in responses:
        for layer in payload.get("properties", {}).get("layers", []):
            name = layer.get("name")
            if name not in PROPERTIES:
                continue
            depths = {depth.get("label"): depth for depth in layer.get("depths", [])}
            if not all(depth in depths for depth in DEPTHS):
                continue  # Partial depths must not be represented as a 0-30 cm profile.
            mean, low, high, bounds = 0.0, 0.0, 0.0, True
            for label, weight in DEPTHS.items():
                values = depths[label].get("values", {})
                maximum = {"phh2o": 140, "nitrogen": 5000, "soc": 6000, "sand": 1000, "silt": 1000, "clay": 1000}[name]
                if not numeric(values.get("mean")) or values["mean"] > maximum:
                    break
                mean += values["mean"] * weight / 30
                q05, q95 = values.get("Q0.05"), values.get("Q0.95")
                if numeric(q05) and numeric(q95) and q95 >= q05:
                    low += q05 * weight / 30
                    high += q95 * weight / 30
                else:
                    bounds = False
            else:
                confidence = min(0.8, 1 / (1 + (high - low) / max(mean, 1e-9))) if bounds else 0.2
                gathered[name].append((mean, confidence, low if bounds else None, high if bounds else None))
    properties = {}
    for raw_name, rows in gathered.items():
        if not rows:
            continue
        field, factor, unit = PROPERTIES[raw_name]
        value = sum(row[0] for row in rows) / len(rows) / factor
        properties[field] = soil.property_value(round(value, 5), unit, round(min(row[1] for row in rows), 3), "soilgrids",
                                                 method="total_nitrogen" if field == "nitrogen" else "topsoil_0_30cm_area_samples")
        properties[field]["sample_count"] = len(rows)
    if soc_to_om_factor is not None and "organic_carbon" in properties:
        carbon = properties["organic_carbon"]
        estimate = carbon["value"] * soc_to_om_factor
        if estimate <= 100:
            properties["organic_matter"] = soil.property_value(round(estimate, 5), "%", min(0.4, carbon["confidence"]), "soilgrids", method=f"SOC_pct_times_{soc_to_om_factor}_agronomist_assumption")
    # SoilGrids does not measure available P/K, salinity or drainage. Fractions
    # are retained; no unverified texture classifier or nutrient imputation.
    return properties


def sample_points(area, count=1):
    geometry = json.loads(area["boundary_geojson"]) if area["boundary_geojson"] else None
    if not geometry:
        raise ValueError("Boundary required to validate sampling points")
    points = []
    lat, lng = area["centroid_lat"], area["centroid_lng"]
    if lat is not None and lng is not None and soil.point_in_geometry(lng, lat, geometry):
        points.append((lat, lng))
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    vertices = [point for polygon in polygons for point in polygon[0]]
    west, east = min(p[0] for p in vertices), max(p[0] for p in vertices)
    south, north = min(p[1] for p in vertices), max(p[1] for p in vertices)
    # Deterministic interior grid also handles centroids outside concave polygons.
    for denominator in (4, 8, 16, 32):
        for y in range(1, denominator):
            for x in range(1, denominator):
                lat, lng = south + (north - south) * y / denominator, west + (east - west) * x / denominator
                if len(points) >= count:
                    return points
                if (lat, lng) not in points and soil.point_in_geometry(lng, lat, geometry):
                    points.append((lat, lng))
    if len(points) < count:
        raise ValueError("Could not find requested interior sample points")
    return points


def save_properties(db, area_id, new_properties, note):
    existing = db.execute("SELECT * FROM soil_profiles WHERE area_id=?", (area_id,)).fetchone()
    previous = json.loads(existing["properties_json"]) if existing else {}
    imported_at = now()
    # Never carry fictitious seed values into an imported real area profile.
    properties = {key: value for key, value in previous.items() if not value.get("is_sample")}
    for value in properties.values():
        value.setdefault("updated_at", existing["updated_at"])
    for key, value in new_properties.items():
        if properties.get(key, {}).get("source") in ("srdi", "manual") and value.get("source") == "soilgrids":
            continue
        properties[key] = {"updated_at": imported_at, **value}
    db.execute("INSERT INTO soil_profiles VALUES (?,?,?,?,?) ON CONFLICT(area_id) DO UPDATE SET properties_json=excluded.properties_json,updated_at=excluded.updated_at,is_sample=excluded.is_sample,source_note=excluded.source_note",
               (area_id, json.dumps(properties, allow_nan=False), imported_at, int(any(p.get("is_sample") for p in properties.values())), note))


def merge_srdi(db, path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            area_id = row.get("upazila_id", "").strip()
            if not area_id:
                continue
            if row.get("verified", "").lower() != "true":
                raise ValueError(f"SRDI row {area_id}: requires verified=true and reviewed provenance")
            if not row.get("source_url") or not row.get("updated_at"):
                raise ValueError(f"SRDI row {area_id}: source_url and updated_at are required")
            if not db.execute("SELECT 1 FROM admin_areas WHERE id=?", (area_id,)).fetchone():
                raise ValueError(f"Unknown SRDI upazila_id: {area_id}")
            confidence = float(row["confidence"])
            if not math.isfinite(confidence) or not 0 <= confidence <= 1:
                raise ValueError("SRDI confidence must be 0..1")
            properties = {}
            for column, field, allowed in (("salinity_level", "salinity", {"low", "medium", "high", "very_high"}), ("drainage_class", "drainage", {"fast", "slow", "waterlogged", "moderate"})):
                value = row.get(column, "").strip()
                if column == "drainage_class" and value == "well":
                    value = "moderate"
                if value:
                    if value not in allowed:
                        raise ValueError(f"Unsupported {column}: {value}")
                    properties[field] = soil.property_value(value, "", confidence, "srdi", method=row["source_url"])
                    properties[field]["updated_at"] = row["updated_at"]
            if row.get("problem_flags"):
                properties["problem_flags"] = soil.property_value(row["problem_flags"].split("|"), "", confidence, "srdi", method=row["source_url"])
            aez = row.get("aez_code", "").strip()
            if aez:
                db.execute("UPDATE admin_areas SET aez_code=? WHERE id=?", (aez, area_id))
                if row.get("aez_name_en") and row.get("aez_name_bn"):
                    db.execute("INSERT INTO aez_zones (code,name_en,name_bn,updated_at,is_sample) VALUES (?,?,?,?,0) ON CONFLICT(code) DO UPDATE SET name_en=excluded.name_en,name_bn=excluded.name_bn,updated_at=excluded.updated_at,is_sample=0", (aez, row["aez_name_en"], row["aez_name_bn"], row["updated_at"]))
            save_properties(db, area_id, properties, f"SRDI/AEZ reviewed import: {row['source_url']}")


def load_boundaries(db, path, mapping):
    collection = json.loads(path.read_text(encoding="utf-8"))
    if collection.get("type") != "FeatureCollection":
        raise ValueError("Boundaries must be WGS84 GeoJSON FeatureCollection")
    if "crs" in collection:
        raise ValueError("Reproject input to RFC 7946 WGS84 GeoJSON without a crs member")
    for feature in collection["features"]:
        fields, geometry = feature["properties"], feature["geometry"]
        if geometry.get("type") not in ("Polygon", "MultiPolygon"):
            raise ValueError("Administrative boundaries must be Polygon/MultiPolygon")
        polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
        if not polygons or any(not polygon for polygon in polygons):
            raise ValueError("Administrative geometry cannot be empty")
        for polygon in polygons:
            for ring in polygon:
                if len(ring) < 4 or ring[0] != ring[-1]:
                    raise ValueError("Polygon rings must be closed and have at least four positions")
                for lng, lat, *_ in ring:
                    if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in (lat, lng)) or not (-90 <= lat <= 90 and -180 <= lng <= 180):
                        raise ValueError("Boundary positions must be finite WGS84 longitude/latitude")
        values = {key: fields.get(column) for key, column in mapping.items()}
        if not all(values.get(key) for key in ("id", "parent_id", "name_en", "name_bn")):
            raise ValueError("Boundary feature missing required mapped fields")
        # Parent catalog must be present first; retain reviewed AEZ codes.
        db.execute("INSERT INTO admin_areas (id,parent_id,level,name_en,name_bn,centroid_lat,centroid_lng,boundary_geojson,is_sample) VALUES (?,?,?,?,?,?,?,?,0) ON CONFLICT(id) DO UPDATE SET parent_id=excluded.parent_id,name_en=excluded.name_en,name_bn=excluded.name_bn,centroid_lat=excluded.centroid_lat,centroid_lng=excluded.centroid_lng,boundary_geojson=excluded.boundary_geojson,is_sample=0", (str(values["id"]), str(values["parent_id"]), "upazila", values["name_en"], values["name_bn"], values.get("lat"), values.get("lng"), json.dumps(geometry)))


def run(args):
    target = soil.init_database(args.db)
    with soil.connect_db(target) as db:
        if args.boundaries:
            load_boundaries(db, args.boundaries, json.loads(args.field_map))
        if args.srdi:
            merge_srdi(db, args.srdi)
        areas = [dict(row) for row in db.execute("SELECT * FROM admin_areas WHERE level='upazila' ORDER BY id")]
    if args.area:
        areas = [area for area in areas if area["id"] in args.area]
        if {area["id"] for area in areas} != set(args.area):
            raise ValueError("One or more --area IDs are not in the catalog")
    if not (args.query_soilgrids or args.offline):
        print(f"Area catalog ready ({len(areas)} admin3 units). Network query disabled: ISRIC REST was paused; use --query-soilgrids after checking status, or --offline for cached data.")
        return 0
    client = SoilGridsClient(args.cache, interval=args.interval, retries=args.retries, offline=args.offline)
    failures = 0
    for area in areas[:args.limit] if args.limit is not None else areas:
        try:
            responses = [client.query(lat, lng) for lat, lng in sample_points(area, args.samples)]
            properties = aggregate_soilgrids(responses, args.soc_to_om_factor)
            if not properties:
                raise ValueError("No complete topsoil properties returned")
            with soil.connect_db(target) as db:
                save_properties(db, area["id"], properties, "ISRIC SoilGrids 2.0, CC BY 4.0; 0-30cm sampled area estimate; confidence is an uncalibrated heuristic")
            print(f"Imported {area['id']}: {len(properties)} properties", flush=True)
        except (HTTPError, URLError, TimeoutError, ValueError, FileNotFoundError) as exc:
            failures += 1
            # Do not echo full URLs or coordinates into deployment logs.
            print(f"Deferred {area['id']}: {type(exc).__name__}", file=sys.stderr, flush=True)
    return 1 if failures else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path)
    parser.add_argument("--boundaries", type=Path, help="Optional additional/replacement upazila GeoJSON")
    parser.add_argument("--field-map", default=json.dumps({"id": "id", "parent_id": "parent_id", "name_en": "name_en", "name_bn": "name_bn", "lat": "centroid_lat", "lng": "centroid_lng"}))
    parser.add_argument("--srdi", type=Path)
    parser.add_argument("--cache", type=Path, default=ROOT / "KrishiBondhuVision/data/soilgrids-cache")
    parser.add_argument("--query-soilgrids", action="store_true")
    parser.add_argument("--offline", action="store_true", help="Import only from successful cached responses")
    parser.add_argument("--interval", type=float, default=13)
    parser.add_argument("--retries", type=int, choices=range(0, 6), default=3)
    parser.add_argument("--samples", type=int, choices=range(1, 10), default=1)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--area", action="append")
    parser.add_argument("--soc-to-om-factor", type=float, help="Explicit agronomist-approved SOC%% -> OM%% multiplier; default leaves OM unknown")
    args = parser.parse_args()
    if args.limit is not None and args.limit < 0:
        parser.error("--limit must be nonnegative")
    if args.soc_to_om_factor is not None and (not math.isfinite(args.soc_to_om_factor) or not 1 <= args.soc_to_om_factor <= 3):
        parser.error("--soc-to-om-factor must be finite between 1 and 3")
    return run(args)


if __name__ == "__main__":
    raise SystemExit(main())
