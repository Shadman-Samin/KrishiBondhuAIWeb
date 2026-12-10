"""Build the bundled, attributed area catalog from OCHA COD-AB and MIT name files.

Download inputs separately; see docs/soil-analysis.md. No agronomic data is created.
"""
import argparse
import gzip
import hashlib
import json
import re
from pathlib import Path


def normalize(name):
    name = name.lower()
    for old, new in {"chittagong": "chattogram", "comilla": "cumilla", "barisal": "barishal", "jessore": "jashore", "bogra": "bogura"}.items():
        name = name.replace(old, new)
    return re.sub("[^a-z0-9]", "", name)


def simplify_ring(points, tolerance=0.0001):
    """Douglas-Peucker, retaining ring closure and at least four coordinates."""
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        left, right = stack.pop()
        a, b = points[left], points[right]
        dx, dy = b[0] - a[0], b[1] - a[1]
        denominator = dx * dx + dy * dy
        maximum, index = -1, left
        for i in range(left + 1, right):
            x, y = points[i][0] - a[0], points[i][1] - a[1]
            t = max(0, min(1, (x * dx + y * dy) / denominator)) if denominator else 0
            distance = (x - t * dx) ** 2 + (y - t * dy) ** 2
            if distance > maximum:
                maximum, index = distance, i
        if maximum > tolerance ** 2:
            keep.add(index)
            stack.extend([(left, index), (index, right)])
    selected = sorted(keep) if len(keep) >= 4 else range(len(points))
    return [[round(value, 6) for value in points[i][:2]] for i in selected]


def simplify_geometry(geometry):
    if geometry["type"] not in ("Polygon", "MultiPolygon"):
        raise ValueError("Only Polygon/MultiPolygon administrative boundaries are supported")
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    polygons = [[simplify_ring(ring) for ring in polygon] for polygon in polygons]
    return {"type": geometry["type"], "coordinates": polygons[0] if geometry["type"] == "Polygon" else polygons}


def build(source_dir, names_dir, output):
    reference = {level: json.loads((names_dir / f"bd-{level}.json").read_text(encoding="utf-8"))[level] for level in ("divisions", "districts", "upazilas")}
    divisions = {normalize(a["name"]): a for a in reference["divisions"]}
    districts = {normalize(a["name"]): a for a in reference["districts"]}
    districts_by_id = {a["id"]: a for a in reference["districts"]}
    upazilas = {(normalize(districts_by_id[a["district_id"]]["name"]), normalize(a["name"])): a for a in reference["upazilas"]}
    rows, unmatched = [], []
    for level in range(4):
        source = json.loads((source_dir / f"bgd_admin{level}.geojson").read_text(encoding="utf-8"))
        for feature in source["features"]:
            fields = feature["properties"]
            name = fields[f"adm{level}_name"]
            if level == 0:
                name_bn = "বাংলাদেশ"
            elif level == 1:
                name_bn = divisions.get(normalize(name), {}).get("bn_name", name)
            elif level == 2:
                name_bn = districts.get(normalize(name), {}).get("bn_name", name)
            else:
                name_bn = upazilas.get((normalize(fields["adm2_name"]), normalize(name)), {}).get("bn_name", name)
            if name_bn == name:
                unmatched.append({"id": fields[f"adm{level}_pcode"], "name_en": name, "district": fields.get("adm2_name")})
            rows.append({
                "id": "bd" if level == 0 else fields[f"adm{level}_pcode"],
                "parent_id": None if level == 0 else ("bd" if level == 1 else fields[f"adm{level - 1}_pcode"]),
                "level": ("country", "division", "district", "upazila")[level],
                "name_en": name, "name_bn": name_bn,
                "centroid_lat": fields.get("center_lat"), "centroid_lng": fields.get("center_lon"),
                "boundary_geojson": json.dumps(simplify_geometry(feature["geometry"]), separators=(",", ":")),
                "aez_code": None, "is_sample": 0,
            })
        print(f"Prepared level {level}", flush=True)
    output.mkdir(parents=True, exist_ok=True)
    payload = gzip.compress(json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode(), mtime=0)
    (output / "admin-areas.json.gz").write_bytes(payload)
    metadata = {
        "title": "Bangladesh Subnational Administrative Boundaries COD-AB v03",
        "source_url": "https://data.humdata.org/dataset/cod-ab-bgd",
        "license": "CC BY 3.0 IGO", "license_url": "https://creativecommons.org/licenses/by/3.0/igo/",
        "attribution": "Bangladesh Bureau of Statistics (BBS), OCHA Field Information Services Section (FISS), via Humanitarian Data Exchange (HDX)",
        "valid_on": "2023-05-21", "accessed": "2026-12-04",
        "transform": "Polygon/MultiPolygon retained; Douglas-Peucker tolerance 0.0001 degrees (~11m north-south); coordinates rounded to 6 decimal places. Approximate at edges. Source centroids must be checked inside polygons before querying.",
        "counts": {"country": 1, "division": 8, "district": 64, "admin3": 507},
        "admin3_note": "495 upazilas and 12 city corporations; a dated administrative snapshot, not a current official register.",
        "names_source": "https://github.com/ifahimreza/bangladesh-geojson", "names_license": "MIT, Copyright (c) 2026 Fahim Reza and contributors",
        "name_join": "Normalized exact match within district. Unmatched Bangla names retain English; verify spelling and add reviewed translations.",
        "unmatched_bangla": unmatched, "sha256": hashlib.sha256(payload).hexdigest(),
    }
    (output / "admin-areas-source.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (output / "ADMIN-NAMES-LICENSE.txt").write_bytes((names_dir / "LICENSE").read_bytes())
    print(f"Wrote {len(rows)} areas, {len(payload)} bytes; {len(unmatched)} Bangla names need review")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, required=True)
    parser.add_argument("--names-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("KrishiBondhuVision/api/soil_data"))
    args = parser.parse_args()
    build(args.source_dir, args.names_dir, args.output)
