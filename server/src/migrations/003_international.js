/**
 * Migration 003 — internationalisation layer (non-destructive).
 *
 * Adds:
 *  - users: phone (country code + national number + E.164), preferred locale and display currency;
 *  - bookings: country taxes (amount + JSON breakdown), grand total and the currency the guest
 *    actually paid in (display-currency checkout snapshot);
 *  - payments: rebuilt once to widen the gateway CHECK constraint (22 international methods) and
 *    store the charged currency/amount/rate next to the stay-currency amount;
 *  - new reference tables: exchange_rates, address_formats, tax_rules, country_regulations, landmarks.
 *
 * Every step is guarded so the migration is idempotent and safe on databases created before the
 * international features existed. Rows are kept untouched: new columns are NULL / defaulted and
 * legacy bookings get total_amount = subtotal (no tax was charged at the time).
 */

function columns(db, table) {
  return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
}

function addColumn(db, table, name, definition) {
  if (columns(db, table).has(name)) return false;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  return true;
}

/** Gateway ids accepted by the rebuilt payments table (keep in sync with src/payments.js). */
export const PAYMENT_GATEWAY_IDS = [
  'card', 'mpesa', 'mtn_momo', 'paypal',
  'apple_pay', 'google_pay', 'sepa', 'ideal', 'bancontact', 'blik', 'klarna',
  'upi', 'alipay', 'wechat_pay', 'paynow', 'pix', 'boleto', 'mercadopago', 'mada', 'fawry',
  'airtel_money', 'orange_money',
];

const gatewayCheck = () => PAYMENT_GATEWAY_IDS.map((g) => `'${g}'`).join(', ');

/**
 * Rebuilds the payments table when its CHECK constraint predates the international gateways.
 * Nothing references payments, so the table can be recreated inside the migration transaction:
 * rows are copied across with their ids, then the old table is dropped and the new one renamed.
 */
function rebuildPayments(db) {
  const existing = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'payments'").get();
  if (!existing) return false;
  if (existing.sql.includes("'apple_pay'")) {
    // Already rebuilt: make sure the charge columns exist (in case a partial upgrade happened).
    addColumn(db, 'payments', 'charge_currency', 'TEXT');
    addColumn(db, 'payments', 'charge_amount', 'REAL');
    addColumn(db, 'payments', 'charge_rate', 'REAL');
    addColumn(db, 'payments', 'refund_amount', 'REAL');
    return false;
  }

  db.exec(`
    CREATE TABLE payments_new (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id      INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      gateway         TEXT    NOT NULL CHECK (gateway IN (${gatewayCheck()})),
      reference       TEXT    NOT NULL UNIQUE,
      method_label    TEXT    NOT NULL,
      amount          INTEGER NOT NULL,               -- cents (CNY), base amount charged (stay subtotal + taxes)
      currency        TEXT    NOT NULL DEFAULT 'CNY', -- stay (local) currency
      local_amount    REAL    NOT NULL DEFAULT 0,     -- amount in the stay's local currency
      charge_currency TEXT,                           -- currency the guest chose to pay in
      charge_amount   REAL,                           -- amount charged in charge_currency
      charge_rate     REAL,                           -- charge_currency units per 1 CNY at payment time
      refund_amount   REAL,                           -- amount refunded, in charge_currency
      status          TEXT    NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded')),
      details         TEXT    NOT NULL DEFAULT '{}',
      refund_ref      TEXT,
      refunded_at     TEXT,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    INSERT INTO payments_new
      (id, booking_id, gateway, reference, method_label, amount, currency, local_amount,
       charge_currency, charge_amount, charge_rate, status, details, refund_ref, refunded_at, created_at)
    SELECT id, booking_id, gateway, reference, method_label, amount, currency, local_amount,
           currency, local_amount, NULL, status, details, refund_ref, refunded_at, created_at
    FROM payments;

    DROP TABLE payments;
    ALTER TABLE payments_new RENAME TO payments;
    CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
  `);
  return true;
}

export default function up(db) {
  /* ----------------------------- users ----------------------------- */
  addColumn(db, 'users', 'phone_country_code', 'TEXT');
  addColumn(db, 'users', 'phone_national', 'TEXT');
  addColumn(db, 'users', 'phone_e164', 'TEXT');
  addColumn(db, 'users', 'locale', 'TEXT');
  addColumn(db, 'users', 'display_currency', 'TEXT');

  /* ---------------------------- bookings ---------------------------- */
  addColumn(db, 'bookings', 'tax_amount', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'bookings', 'tax_details', "TEXT NOT NULL DEFAULT '[]'");
  addColumn(db, 'bookings', 'total_amount', 'INTEGER');
  addColumn(db, 'bookings', 'payment_currency', 'TEXT');
  addColumn(db, 'bookings', 'payment_amount', 'REAL');
  addColumn(db, 'bookings', 'payment_rate', 'REAL');

  // Legacy bookings were charged their subtotal with no tax line.
  db.exec('UPDATE bookings SET total_amount = subtotal + tax_amount WHERE total_amount IS NULL');
  db.exec(
    `UPDATE bookings SET payment_currency = currency, payment_amount = NULL, payment_rate = fx_rate
     WHERE payment_currency IS NULL`
  );

  /* ---------------------------- payments ---------------------------- */
  rebuildPayments(db);

  /* ------------------- international reference tables ------------------- */
  db.exec(`
    -- One row per supported currency: rate = units of the currency per 1 CNY (base currency).
    CREATE TABLE IF NOT EXISTS exchange_rates (
      code       TEXT    PRIMARY KEY,             -- ISO 4217 (e.g. KES)
      name       TEXT    NOT NULL,
      symbol     TEXT,
      decimals   INTEGER NOT NULL DEFAULT 2,
      rate       REAL    NOT NULL CHECK (rate > 0),
      updated_at TEXT    NOT NULL,
      source     TEXT    NOT NULL DEFAULT 'bundled'
    );

    -- Country-specific address layouts. country_code = '*' is the fallback for other countries.
    CREATE TABLE IF NOT EXISTS address_formats (
      country_code    TEXT    PRIMARY KEY,        -- ISO 3166-1 alpha-2 or '*'
      region_label    TEXT    NOT NULL,
      locality_label  TEXT    NOT NULL,
      postal_label    TEXT    NOT NULL,
      postal_required INTEGER NOT NULL DEFAULT 0,
      postal_regex    TEXT,
      field_order     TEXT    NOT NULL DEFAULT '["street","district","locality","region","postal"]', -- JSON array
      note            TEXT,
      source          TEXT    NOT NULL DEFAULT 'bundled',
      updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    -- Indicative country taxes on accommodation (VAT/GST, city tax, levies).
    CREATE TABLE IF NOT EXISTS tax_rules (
      id                     INTEGER PRIMARY KEY AUTOINCREMENT,
      country_code           TEXT    NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
      code                   TEXT    NOT NULL,     -- stable key, e.g. KE_VAT
      name                   TEXT    NOT NULL,
      kind                   TEXT    NOT NULL CHECK (kind IN ('vat', 'gst', 'occupancy', 'city_tax', 'levy', 'service')),
      rate_bp                INTEGER NOT NULL DEFAULT 0 CHECK (rate_bp >= 0),          -- basis points of subtotal
      per_guest_night_cents  INTEGER NOT NULL DEFAULT 0 CHECK (per_guest_night_cents >= 0), -- CNY cents
      per_night_cents        INTEGER NOT NULL DEFAULT 0 CHECK (per_night_cents >= 0),       -- CNY cents
      note                   TEXT,
      active                 INTEGER NOT NULL DEFAULT 1,
      UNIQUE (country_code, code)
    );

    CREATE INDEX IF NOT EXISTS idx_tax_rules_country ON tax_rules(country_code, active);

    -- Accommodation regulations shown to guests before they book.
    CREATE TABLE IF NOT EXISTS country_regulations (
      country_code     TEXT    PRIMARY KEY REFERENCES countries(code) ON UPDATE CASCADE,
      summary          TEXT    NOT NULL,
      id_requirement   TEXT,
      tourist_tax_note TEXT,
      check_in_note    TEXT,
      source           TEXT,
      updated_at       TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    -- City centre, airports and tourist attractions used to compute distances from a stay.
    CREATE TABLE IF NOT EXISTS landmarks (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id      INTEGER NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
      country_code TEXT    NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
      region_id    INTEGER REFERENCES admin1(id) ON DELETE SET NULL,
      name         TEXT    NOT NULL,
      kind         TEXT    NOT NULL CHECK (kind IN ('centre', 'airport', 'attraction')),
      iata         TEXT,                            -- airport code when kind = 'airport'
      latitude     REAL    NOT NULL,
      longitude    REAL    NOT NULL,
      source       TEXT    NOT NULL DEFAULT 'bundled',
      UNIQUE (city_id, name, kind)
    );

    CREATE INDEX IF NOT EXISTS idx_landmarks_city_kind ON landmarks(city_id, kind);
    CREATE INDEX IF NOT EXISTS idx_landmarks_latlng ON landmarks(latitude, longitude);
  `);
}
