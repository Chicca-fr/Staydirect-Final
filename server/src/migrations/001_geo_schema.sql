-- Migration 001 — geographical reference tables (non-destructive).
-- Creates the ISO 3166 / GeoNames tables and supporting tables on databases created before
-- the geo upgrade. On a fresh database schema.sql has already created them, so every statement
-- is guarded with IF NOT EXISTS. Existing tables and rows are never touched here.

CREATE TABLE IF NOT EXISTS countries (
  code           TEXT PRIMARY KEY,
  iso3           TEXT    NOT NULL,
  numeric_code   TEXT,
  name           TEXT    NOT NULL,
  official_name  TEXT,
  region         TEXT,
  subregion      TEXT,
  currency_code  TEXT,
  currency_name  TEXT,
  phone_code     TEXT,
  capital        TEXT,
  latitude       REAL,
  longitude      REAL,
  geoname_id     INTEGER,
  is_iso         INTEGER NOT NULL DEFAULT 1,
  search_name    TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_countries_search ON countries(search_name);
CREATE INDEX IF NOT EXISTS idx_countries_region ON countries(region);

CREATE TABLE IF NOT EXISTS admin1 (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  country_code TEXT    NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
  code         TEXT    NOT NULL,
  name         TEXT    NOT NULL,
  geoname_id   INTEGER,
  search_name  TEXT    NOT NULL,
  UNIQUE (country_code, code)
);

CREATE INDEX IF NOT EXISTS idx_admin1_country_name ON admin1(country_code, search_name);

CREATE TABLE IF NOT EXISTS admin2 (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  country_code TEXT    NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
  admin1_id    INTEGER NOT NULL REFERENCES admin1(id) ON DELETE CASCADE,
  code         TEXT    NOT NULL,
  name         TEXT    NOT NULL,
  geoname_id   INTEGER,
  search_name  TEXT    NOT NULL,
  UNIQUE (admin1_id, code)
);

CREATE INDEX IF NOT EXISTS idx_admin2_admin1_name ON admin2(admin1_id, search_name);
CREATE INDEX IF NOT EXISTS idx_admin2_country ON admin2(country_code);

CREATE TABLE IF NOT EXISTS cities (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  country_code TEXT    NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
  admin1_id    INTEGER REFERENCES admin1(id) ON DELETE SET NULL,
  admin2_id    INTEGER REFERENCES admin2(id) ON DELETE SET NULL,
  name         TEXT    NOT NULL,
  ascii_name   TEXT,
  search_name  TEXT    NOT NULL,
  geoname_id   INTEGER UNIQUE,
  latitude     REAL    NOT NULL,
  longitude    REAL    NOT NULL,
  population   INTEGER NOT NULL DEFAULT 0,
  timezone     TEXT,
  source       TEXT    NOT NULL DEFAULT 'geonames' CHECK (source IN ('geonames', 'user')),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cities_country_search ON cities(country_code, search_name);
CREATE INDEX IF NOT EXISTS idx_cities_admin1_search ON cities(admin1_id, search_name);
CREATE INDEX IF NOT EXISTS idx_cities_admin2 ON cities(admin2_id);
CREATE INDEX IF NOT EXISTS idx_cities_country_pop ON cities(country_code, population DESC);

CREATE TABLE IF NOT EXISTS nationalities (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  code         TEXT    NOT NULL UNIQUE,
  name         TEXT    NOT NULL,
  female_form  TEXT,
  country_code TEXT REFERENCES countries(code),
  kind         TEXT    NOT NULL DEFAULT 'national' CHECK (kind IN ('national', 'status')),
  search_name  TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nationalities_search ON nationalities(search_name);

CREATE TABLE IF NOT EXISTS user_nationalities (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nationality_id INTEGER NOT NULL REFERENCES nationalities(id) ON DELETE CASCADE,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, nationality_id)
);

CREATE INDEX IF NOT EXISTS idx_user_nationalities_nat ON user_nationalities(nationality_id);

CREATE TABLE IF NOT EXISTS location_requests (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  country_code     TEXT    NOT NULL REFERENCES countries(code),
  region_id        INTEGER REFERENCES admin1(id) ON DELETE SET NULL,
  region_name      TEXT,
  district_name    TEXT,
  city_name        TEXT    NOT NULL,
  latitude         REAL,
  longitude        REAL,
  note             TEXT,
  status           TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note       TEXT,
  reviewed_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at      TEXT,
  created_city_id  INTEGER REFERENCES cities(id) ON DELETE SET NULL,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_location_requests_status ON location_requests(status, created_at);

CREATE TABLE IF NOT EXISTS geo_imports (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset      TEXT    NOT NULL,
  name         TEXT,
  version      TEXT,
  source_url   TEXT,
  licence      TEXT,
  attribution  TEXT,
  record_count INTEGER,
  imported_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  details      TEXT
);
