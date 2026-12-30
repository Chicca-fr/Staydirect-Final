import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

/**
 * Verifies requirement 15: the geo upgrade is a non-destructive migration.
 * A database created with the previous (pre-geo) schema and populated with real rows is opened
 * through src/db.js; migrations must add the new tables/columns, import the dataset, backfill
 * the legacy listing's location and keep every existing record intact.
 */

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'staydirect-migrate-'));
const dbPath = path.join(tmpDir, 'legacy.db');
process.env.DB_PATH = dbPath;
process.env.TOKEN_SECRET = 'test-secret';

// --- 1. Build a legacy database with the old schema (no geo tables, no geo columns) ----------
{
  const legacy = new Database(dbPath);
  legacy.pragma('foreign_keys = ON');
  legacy.exec(`
    CREATE TABLE users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT    NOT NULL,
      role          TEXT    NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'partner', 'admin')),
      partner_type  TEXT    CHECK (partner_type IN ('abode', 'inn')),
      coins         INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE properties (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name            TEXT    NOT NULL,
      type            TEXT    NOT NULL CHECK (type IN ('abode', 'villa', 'casa', 'inn')),
      city            TEXT    NOT NULL,
      address         TEXT    NOT NULL,
      description     TEXT    NOT NULL,
      price_per_night INTEGER NOT NULL CHECK (price_per_night > 0),
      cleaning_fee    INTEGER NOT NULL DEFAULT 0 CHECK (cleaning_fee >= 0),
      max_guests      INTEGER NOT NULL CHECK (max_guests BETWEEN 1 AND 12),
      bedrooms        INTEGER NOT NULL DEFAULT 1 CHECK (bedrooms >= 0),
      amenities       TEXT    NOT NULL DEFAULT '[]',
      photos          TEXT    NOT NULL DEFAULT '[]',
      suggested_grade INTEGER CHECK (suggested_grade BETWEEN 1 AND 5),
      grade           INTEGER CHECK (grade BETWEEN 1 AND 5),
      status          TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'archived')),
      rejection_reason TEXT,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE bookings (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id       INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      guest_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      check_in          TEXT    NOT NULL,
      check_out         TEXT    NOT NULL,
      nights            INTEGER NOT NULL CHECK (nights > 0),
      guests            INTEGER NOT NULL CHECK (guests > 0),
      nightly_rate      INTEGER NOT NULL,
      cleaning_fee      INTEGER NOT NULL DEFAULT 0,
      discount_amount   INTEGER NOT NULL DEFAULT 0,
      coupon_code       TEXT,
      subtotal          INTEGER NOT NULL,
      commission_rate   REAL    NOT NULL,
      commission_amount INTEGER NOT NULL,
      payout_amount     INTEGER NOT NULL,
      currency          TEXT    NOT NULL DEFAULT 'CNY',
      fx_rate           REAL    NOT NULL DEFAULT 1,
      payment_gateway   TEXT,
      payment_ref       TEXT,
      payment_method    TEXT,
      payment_status    TEXT    NOT NULL DEFAULT 'unpaid',
      paid_at           TEXT,
      refund_ref        TEXT,
      refunded_at       TEXT,
      status            TEXT    NOT NULL DEFAULT 'confirmed',
      cancelled_by      TEXT,
      cancel_reason     TEXT,
      cancelled_at      TEXT,
      created_at        TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    INSERT INTO users (name, email, password_hash, role) VALUES ('Legacy Guest', 'legacy@guest.test', 'x:y', 'guest');
    INSERT INTO users (name, email, password_hash, role, partner_type) VALUES ('Legacy Host', 'legacy@host.test', 'x:y', 'partner', 'abode');
    INSERT INTO properties (owner_id, name, type, city, address, description, price_per_night, cleaning_fee, max_guests, bedrooms, grade, status)
    VALUES (2, 'Legacy Nairobi Abode', 'abode', 'Nairobi', '1 Old Road', 'A listing created before the geographical upgrade existed.', 50000, 5000, 2, 1, 4, 'approved');
    INSERT INTO bookings (property_id, guest_id, check_in, check_out, nights, guests, nightly_rate, cleaning_fee, subtotal, commission_rate, commission_amount, payout_amount, currency, fx_rate, payment_status, status)
    VALUES (1, 1, '2026-01-10', '2026-01-12', 2, 1, 50000, 5000, 105000, 0.03, 3150, 101850, 'KES', 18.2, 'paid', 'completed');
  `);
  legacy.close();
}

// --- 2. Open it through the app: schema + migrations + geo import + backfill run automatically -
const { getDb, closeDb } = await import('../src/db.js');
const { runMigrations, migrationStatus } = await import('../src/migrate.js');
const { ensureGeoData } = await import('../src/geo/import.js');
const { ensureIntlData } = await import('../src/intl/data.js');

test('non-destructive migration: existing rows survive, geo columns are added and backfilled', () => {
  const db = getDb();

  // Existing records are untouched.
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2);
  assert.equal(db.prepare('SELECT name FROM users WHERE id = 1').get().name, 'Legacy Guest');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
  const booking = db.prepare('SELECT * FROM bookings WHERE id = 1').get();
  assert.equal(booking.subtotal, 105000);
  assert.equal(booking.currency, 'KES');
  assert.equal(booking.status, 'completed');

  // New columns exist on the old tables.
  const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  for (const col of ['residence_country_code', 'residence_region_id', 'residence_city_id', 'residence_city']) {
    assert.ok(userCols.includes(col), `users should have ${col}`);
  }
  const propCols = db.prepare('PRAGMA table_info(properties)').all().map((c) => c.name);
  for (const col of ['country_code', 'region_id', 'district_id', 'city_id', 'postal_code', 'latitude', 'longitude']) {
    assert.ok(propCols.includes(col), `properties should have ${col}`);
  }

  // Geo dataset was imported automatically and migrations were recorded.
  const applied = migrationStatus(db);
  assert.deepEqual(applied.map((m) => m.id), ['001_geo_schema.sql', '002_geo_columns.js', '003_international.js', '004_session_revocation.js']);
  assert.ok(applied.every((m) => m.applied));

  // Migration 003: international columns, the rebuilt payments table and the new reference tables.
  const bookingIntl = db.prepare('SELECT * FROM bookings WHERE id = 1').get();
  assert.equal(bookingIntl.tax_amount, 0, 'legacy bookings were charged no tax');
  assert.equal(bookingIntl.total_amount, 105000, 'legacy total equals the old subtotal');
  assert.equal(bookingIntl.tax_details, '[]');
  assert.equal(bookingIntl.payment_currency, 'KES');
  for (const col of ['phone_country_code', 'phone_national', 'phone_e164', 'locale', 'display_currency']) {
    assert.ok(userCols.includes(col), `users should have ${col}`);
  }
  const paymentsSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'payments'").get().sql;
  assert.ok(paymentsSql.includes("'apple_pay'") && paymentsSql.includes("'upi'") && paymentsSql.includes("'feda'") === false);
  // A row written before the rebuild is still readable and a new international gateway is accepted.
  db.prepare(
    `INSERT INTO payments (booking_id, gateway, reference, method_label, amount, currency, local_amount, status, details)
     VALUES (1, 'card', 'SD-CARD-LEGACY1', 'Visa •••• 4242', 105000, 'KES', 1911000, 'paid', '{}')`
  ).run();
  db.prepare(
    `INSERT INTO payments (booking_id, gateway, reference, method_label, amount, currency, local_amount, status, details)
     VALUES (1, 'upi', 'SD-UPI-MIGRATE1', 'UPI • ab•••@okhdfcbank', 105000, 'KES', 1911000, 'paid', '{}')`
  ).run();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM payments WHERE booking_id = 1 AND gateway IN ('card','upi')").get().n, 2);
  db.prepare("DELETE FROM payments WHERE reference IN ('SD-CARD-LEGACY1', 'SD-UPI-MIGRATE1')").run();
  const paymentCols = db.prepare('PRAGMA table_info(payments)').all().map((c) => c.name);
  for (const col of ['charge_currency', 'charge_amount', 'charge_rate', 'refund_amount']) {
    assert.ok(paymentCols.includes(col), `payments should have ${col}`);
  }
  for (const table of ['exchange_rates', 'address_formats', 'tax_rules', 'country_regulations', 'landmarks']) {
    assert.ok(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get().n > 0, `${table} should be populated`);
  }
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM exchange_rates').get().n >= 150);
  assert.equal(db.prepare('SELECT rate FROM exchange_rates WHERE code = ?').get('CNY').rate, 1);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM tax_rules').get().n >= 50);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM address_formats').get().n >= 50);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM landmarks').get().n >= 100);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM countries').get().n >= 249);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM admin1').get().n > 3000);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM admin2').get().n > 40000);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM cities').get().n > 60000);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM nationalities').get().n >= 250);

  // The legacy listing kept its text fields and got its structured location backfilled.
  const property = db
    .prepare(
      `SELECT p.*, a1.name AS region_name, co.name AS country_name, co.currency_code AS country_currency
       FROM properties p LEFT JOIN admin1 a1 ON a1.id = p.region_id LEFT JOIN countries co ON co.code = p.country_code
       WHERE p.id = 1`
    )
    .get();
  assert.equal(property.name, 'Legacy Nairobi Abode');
  assert.equal(property.city, 'Nairobi');
  assert.equal(property.address, '1 Old Road');
  assert.equal(property.grade, 4);
  assert.equal(property.country_code, 'KE');
  assert.equal(property.country_name, 'Kenya');
  assert.equal(property.country_currency, 'KES');
  assert.equal(property.region_name, 'Nairobi County');
  assert.ok(property.city_id > 0);
  assert.ok(Math.abs(property.latitude - -1.28333) < 0.001);
  assert.ok(Math.abs(property.longitude - 36.81667) < 0.001);
});

test('migrations and geo import are idempotent when the database is reopened', () => {
  const db = getDb();
  const cityCountBefore = db.prepare('SELECT COUNT(*) AS n FROM cities').get().n;
  const firstRun = runMigrations(db);
  assert.deepEqual(firstRun, [], 'already-applied migrations must not run again');
  const result = ensureGeoData(db);
  assert.equal(result.imported, null, 'geo data must not be re-imported when countries already exist');
  assert.equal(result.backfilled, 0, 'no row should be backfilled twice');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cities').get().n, cityCountBefore);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM properties').get().n, 1);

  // The international bootstrap is idempotent too: nothing is re-imported on reopen.
  const ratesBefore = db.prepare('SELECT COUNT(*) AS n FROM exchange_rates').get().n;
  const intl = ensureIntlData(db);
  assert.equal(intl.fx.imported, 0, 'exchange rates must not be re-imported when up to date');
  assert.equal(intl.addresses.formats, 0);
  assert.equal(intl.taxes.rules, 0);
  assert.equal(intl.landmarks.landmarks, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM exchange_rates').get().n, ratesBefore);
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
