/**
 * Migration 002 — add location columns to users and properties (non-destructive).
 *
 * SQLite has no "ALTER TABLE … ADD COLUMN IF NOT EXISTS", so each column is checked with
 * PRAGMA table_info first. Existing rows are kept untouched; the new columns start as NULL and
 * are backfilled by src/geo/import.js (backfillLegacyGeo) right after the geo data is loaded.
 */

function columns(db, table) {
  return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
}

function addColumn(db, table, name, definition) {
  if (columns(db, table).has(name)) return false;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  return true;
}

export default function up(db) {
  // users: country of residence (nationality is stored separately in user_nationalities)
  addColumn(db, 'users', 'residence_country_code', 'TEXT REFERENCES countries(code)');
  addColumn(db, 'users', 'residence_region_id', 'INTEGER REFERENCES admin1(id)');
  addColumn(db, 'users', 'residence_city_id', 'INTEGER REFERENCES cities(id)');
  addColumn(db, 'users', 'residence_city', 'TEXT');

  // properties: structured location + coordinates
  addColumn(db, 'properties', 'country_code', 'TEXT REFERENCES countries(code)');
  addColumn(db, 'properties', 'region_id', 'INTEGER REFERENCES admin1(id)');
  addColumn(db, 'properties', 'district_id', 'INTEGER REFERENCES admin2(id)');
  addColumn(db, 'properties', 'city_id', 'INTEGER REFERENCES cities(id)');
  addColumn(db, 'properties', 'postal_code', 'TEXT');
  addColumn(db, 'properties', 'latitude', 'REAL');
  addColumn(db, 'properties', 'longitude', 'REAL');

  // Indexes for country / region / city filters and proximity bounding-box queries.
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_properties_country ON properties(status, country_code);
    CREATE INDEX IF NOT EXISTS idx_properties_region ON properties(region_id);
    CREATE INDEX IF NOT EXISTS idx_properties_district ON properties(district_id);
    CREATE INDEX IF NOT EXISTS idx_properties_city_id ON properties(city_id);
    CREATE INDEX IF NOT EXISTS idx_properties_latlng ON properties(latitude, longitude);
  `);
}
