import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { config } from './config.js';
import { runMigrations } from './migrate.js';
import { ensureGeoData } from './geo/import.js';
import { ensureIntlData } from './intl/data.js';
import { haversineKm } from './geo/normalize.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let db = null;

/**
 * Opens (and lazily creates) the SQLite database, applies schema.sql, runs pending
 * non-destructive migrations and loads the bundled geographical dataset on first use.
 * better-sqlite3 is synchronous, which lets us wrap booking checks in a
 * single transaction so two guests can never book the same dates twice.
 */
export function getDb() {
  if (db) return db;
  const dbPath = config.dbPath;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Custom SQL function for proximity search: geo_distance_km(lat1, lng1, lat2, lng2) → km.
  db.function('geo_distance_km', { deterministic: true }, (lat1, lng1, lat2, lng2) => {
    if (lat1 === null || lng1 === null || lat2 === null || lng2 === null) return null;
    return haversineKm(lat1, lng1, lat2, lng2);
  });

  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schema);

  // Versioned, non-destructive migrations (src/migrations) for databases created earlier.
  runMigrations(db);

  // First run: import countries/regions/districts/cities/nationalities from server/data/geo.
  // Existing databases: skipped, then legacy listings get their structured location backfilled.
  ensureGeoData(db);

  // International reference data: exchange rates, address formats, taxes/regulations, landmarks.
  // Idempotent — only fills empty tables (or refreshes rates when a newer snapshot was fetched).
  ensureIntlData(db);
  return db;
}

export function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}
