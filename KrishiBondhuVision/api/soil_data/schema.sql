PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS admin_areas (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES admin_areas(id),
  level TEXT NOT NULL CHECK (level IN ('country','division','district','upazila','union')),
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  centroid_lat REAL,
  centroid_lng REAL,
  boundary_geojson TEXT,
  aez_code TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0,1))
);
CREATE INDEX IF NOT EXISTS admin_parent ON admin_areas(parent_id);
CREATE TABLE IF NOT EXISTS soil_profiles (
  area_id TEXT PRIMARY KEY REFERENCES admin_areas(id),
  properties_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0,1)),
  source_note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS aez_zones (
  code TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  soil_notes_json TEXT NOT NULL DEFAULT '{}',
  common_problems_json TEXT NOT NULL DEFAULT '[]',
  properties_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT,
  is_sample INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS crop_suitability (
  crop TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  season TEXT NOT NULL CHECK (season IN ('rabi','kharif1','kharif2')),
  conditions_json TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS fertilizer_rules (
  id TEXT PRIMARY KEY,
  crop TEXT NOT NULL REFERENCES crop_suitability(crop),
  soil_class TEXT NOT NULL,
  fertilizer TEXT NOT NULL,
  kg_per_hectare REAL NOT NULL CHECK (kg_per_hectare >= 0),
  split_schedule_json TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 1,
  source_note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS fertilizer_lookup ON fertilizer_rules(crop,soil_class);
