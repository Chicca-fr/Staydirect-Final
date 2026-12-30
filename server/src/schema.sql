-- StayDirect SQLite schema
-- All money columns are stored as INTEGER cents (CNY fen, base currency) to avoid floating point errors.
-- Prices are displayed to guests in the local currency of the stay's country (see currencies.js).

PRAGMA foreign_keys = ON;

-- =====================================================================
-- Geography (ISO 3166 countries, nationalities, GeoNames regions,
-- districts and cities). Imported from server/data/geo by
-- src/geo/import.js; see docs/GEO_DATA.md for sources and licences.
-- =====================================================================

CREATE TABLE IF NOT EXISTS countries (
  code           TEXT PRIMARY KEY,              -- ISO 3166-1 alpha-2 (e.g. KE)
  iso3           TEXT    NOT NULL,              -- ISO 3166-1 alpha-3 (e.g. KEN)
  numeric_code   TEXT,                          -- ISO 3166-1 numeric (e.g. 404)
  name           TEXT    NOT NULL,
  official_name  TEXT,
  region         TEXT,                          -- Africa / Americas / Asia / Europe / Oceania / Antarctic
  subregion      TEXT,
  currency_code  TEXT,                          -- ISO 4217 (e.g. KES)
  currency_name  TEXT,
  phone_code     TEXT,
  capital        TEXT,
  latitude       REAL,
  longitude      REAL,
  geoname_id     INTEGER,
  is_iso         INTEGER NOT NULL DEFAULT 1,    -- 1 = ISO 3166-1 assigned, 0 = user-assigned (XK)
  search_name    TEXT    NOT NULL               -- lowercase, accent-free, includes aliases
);

CREATE INDEX IF NOT EXISTS idx_countries_search ON countries(search_name);
CREATE INDEX IF NOT EXISTS idx_countries_region ON countries(region);

-- First-level divisions: states, provinces, regions, counties, governorates…
CREATE TABLE IF NOT EXISTS admin1 (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  country_code TEXT    NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
  code         TEXT    NOT NULL,                -- GeoNames admin1 code (e.g. "05")
  name         TEXT    NOT NULL,
  geoname_id   INTEGER,
  search_name  TEXT    NOT NULL,
  UNIQUE (country_code, code)
);

CREATE INDEX IF NOT EXISTS idx_admin1_country_name ON admin1(country_code, search_name);

-- Second-level divisions: districts, municipalities, counties, departments…
CREATE TABLE IF NOT EXISTS admin2 (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  country_code TEXT    NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
  admin1_id    INTEGER NOT NULL REFERENCES admin1(id) ON DELETE CASCADE,
  code         TEXT    NOT NULL,                -- GeoNames admin2 code (e.g. "01")
  name         TEXT    NOT NULL,
  geoname_id   INTEGER,
  search_name  TEXT    NOT NULL,
  UNIQUE (admin1_id, code)
);

CREATE INDEX IF NOT EXISTS idx_admin2_admin1_name ON admin2(admin1_id, search_name);
CREATE INDEX IF NOT EXISTS idx_admin2_country ON admin2(country_code);

-- Cities / towns. admin1_id is NULL for countries without a region level (e.g. Singapore).
-- Rows with source = 'user' are created when an admin approves a missing-location request.
CREATE TABLE IF NOT EXISTS cities (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  country_code TEXT    NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
  admin1_id    INTEGER REFERENCES admin1(id) ON DELETE SET NULL,
  admin2_id    INTEGER REFERENCES admin2(id) ON DELETE SET NULL,
  name         TEXT    NOT NULL,
  ascii_name   TEXT,
  search_name  TEXT    NOT NULL,
  geoname_id   INTEGER UNIQUE,                  -- NULL for user-submitted cities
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

-- Nationalities: one per country/territory (demonym) plus statuses such as
-- Stateless / Refugee / Asylum seeker / Prefer not to say (kind = 'status').
CREATE TABLE IF NOT EXISTS nationalities (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  code         TEXT    NOT NULL UNIQUE,         -- ISO2 country code or status key (STATELESS…)
  name         TEXT    NOT NULL,                -- e.g. "Kenyan", "Stateless"
  female_form  TEXT,
  country_code TEXT REFERENCES countries(code),
  kind         TEXT    NOT NULL DEFAULT 'national' CHECK (kind IN ('national', 'status')),
  search_name  TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nationalities_search ON nationalities(search_name);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL DEFAULT 'guest' CHECK (role IN ('guest', 'partner', 'admin')),
  -- 'abode' = Abode host (lists Abodes, Villas and Casas), 'inn' = Inn partner (lists Inns)
  partner_type  TEXT    CHECK (partner_type IN ('abode', 'inn')),
  -- Rewards: coin balance (1 coin = CNY 0.10). Every change is also written to coin_transactions.
  coins         INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  -- Country of residence (optional, kept separate from nationality — see user_nationalities).
  residence_country_code TEXT REFERENCES countries(code),
  residence_region_id    INTEGER REFERENCES admin1(id),
  residence_city_id      INTEGER REFERENCES cities(id),
  residence_city         TEXT,
  -- International phone number: ISO2 country of the dial code, national digits and E.164 form.
  phone_country_code TEXT,
  phone_national     TEXT,
  phone_e164         TEXT,
  -- Interface preferences: language (en, fr, sw, ar) and the currency prices are shown in.
  locale           TEXT,
  display_currency TEXT,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (role <> 'partner' OR partner_type IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS user_nationalities (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nationality_id INTEGER NOT NULL REFERENCES nationalities(id) ON DELETE CASCADE,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, nationality_id)
);

CREATE INDEX IF NOT EXISTS idx_user_nationalities_nat ON user_nationalities(nationality_id);

CREATE TABLE IF NOT EXISTS properties (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT    NOT NULL,
  -- abode = home, villa = luxurious home, casa = distinct home-style stay, inn = hotel
  type            TEXT    NOT NULL CHECK (type IN ('abode', 'villa', 'casa', 'inn')),
  city            TEXT    NOT NULL,                                 -- display city name (kept in sync with city_id)
  address         TEXT    NOT NULL,                                 -- street address
  -- Structured location (relational geo tables). Nullable for legacy rows; backfilled on import.
  country_code    TEXT REFERENCES countries(code),
  region_id       INTEGER REFERENCES admin1(id),                    -- state / province / region
  district_id     INTEGER REFERENCES admin2(id),                    -- district / county (optional)
  city_id         INTEGER REFERENCES cities(id),
  postal_code     TEXT,                                             -- optional
  latitude        REAL,
  longitude       REAL,
  description     TEXT    NOT NULL,
  price_per_night INTEGER NOT NULL CHECK (price_per_night > 0),   -- cents (base CNY)
  cleaning_fee    INTEGER NOT NULL DEFAULT 0 CHECK (cleaning_fee >= 0), -- cents (base CNY)
  max_guests      INTEGER NOT NULL CHECK (max_guests BETWEEN 1 AND 12),
  bedrooms        INTEGER NOT NULL DEFAULT 1 CHECK (bedrooms >= 0),
  amenities       TEXT    NOT NULL DEFAULT '[]',                   -- JSON array of strings
  -- Photos shown on the stay: JSON array of image paths/URLs. The first photo is the cover.
  photos          TEXT    NOT NULL DEFAULT '[]',                   -- e.g. ["/stays/riad-1.jpg", "https://…"]
  -- Hosts may only SUGGEST a grade (1-5). The official grade below is set by admins only.
  suggested_grade INTEGER CHECK (suggested_grade BETWEEN 1 AND 5),
  grade           INTEGER CHECK (grade BETWEEN 1 AND 5),           -- official StayDirect grade, NULL = not graded
  status          TEXT    NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected', 'archived')),
  rejection_reason TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_properties_status_city ON properties(status, city);
CREATE INDEX IF NOT EXISTS idx_properties_owner ON properties(owner_id);
-- NOTE: indexes on the geo columns added by migrations/002_geo_columns.js are created by that
-- migration (not here) so schema.sql stays safe to run against databases created before the
-- geo upgrade, where those columns do not exist yet.

-- Date ranges blocked by the host (maintenance, personal use, ...).
-- Range semantics are half-open: [start_date, end_date) — the end date is free for check-in.
CREATE TABLE IF NOT EXISTS blocked_dates (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  start_date  TEXT    NOT NULL,
  end_date    TEXT    NOT NULL,
  reason      TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (start_date < end_date)
);

CREATE INDEX IF NOT EXISTS idx_blocked_property ON blocked_dates(property_id, start_date, end_date);

CREATE TABLE IF NOT EXISTS bookings (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  property_id       INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  guest_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  check_in          TEXT    NOT NULL,
  check_out         TEXT    NOT NULL,
  nights            INTEGER NOT NULL CHECK (nights > 0),
  guests            INTEGER NOT NULL CHECK (guests > 0),
  nightly_rate      INTEGER NOT NULL,             -- cents (CNY), snapshot of price at booking time
  cleaning_fee      INTEGER NOT NULL DEFAULT 0,   -- cents (CNY), snapshot
  discount_amount   INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0), -- cents, coupon discount
  coupon_code       TEXT,
  subtotal          INTEGER NOT NULL,             -- cents, what the guest pays AFTER any coupon discount (host amount)
  -- Country-specific taxes (VAT/GST, city tax, levies) added on top of the subtotal.
  tax_amount        INTEGER NOT NULL DEFAULT 0,   -- cents (CNY), sum of the tax lines
  tax_details       TEXT    NOT NULL DEFAULT '[]',-- JSON: [{ code, name, kind, rateBp, amountCents, note }]
  total_amount      INTEGER,                      -- cents (CNY), subtotal + tax_amount (what the guest is charged)
  commission_rate   REAL    NOT NULL,             -- 0.03 = 3%
  commission_amount INTEGER NOT NULL,             -- cents, platform fee (3% of subtotal — taxes are never commissioned)
  payout_amount     INTEGER NOT NULL,             -- cents, host receives (97% of subtotal)
  -- Local-currency snapshot so historical bookings keep the currency of the stay's country.
  currency          TEXT    NOT NULL DEFAULT 'CNY',
  fx_rate           REAL    NOT NULL DEFAULT 1,   -- local currency units per 1 CNY at booking time
  -- Currency the guest chose to pay in at checkout (may differ from the stay's local currency).
  payment_currency  TEXT,
  payment_amount    REAL,                         -- amount charged in payment_currency (including taxes)
  payment_rate      REAL,                         -- payment_currency units per 1 CNY at payment time
  -- Integrated payment gateway record (simulated sandbox gateway).
  payment_gateway   TEXT,
  payment_ref       TEXT,
  payment_method    TEXT,                         -- masked label, e.g. "Visa •••• 4242"
  payment_status    TEXT    NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  paid_at           TEXT,
  refund_ref        TEXT,
  refunded_at       TEXT,
  status            TEXT    NOT NULL DEFAULT 'confirmed'
                    CHECK (status IN ('confirmed', 'checked_in', 'completed', 'cancelled')),
  -- Two-sided check-in / check-out handshake: the guest and the host each confirm.
  guest_checked_in_at  TEXT,
  host_checked_in_at   TEXT,
  guest_checked_out_at TEXT,
  host_checked_out_at  TEXT,
  cancelled_by      TEXT    CHECK (cancelled_by IN ('guest', 'host', 'admin')),
  cancel_reason     TEXT,
  cancelled_at      TEXT,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (check_in < check_out)
);

CREATE INDEX IF NOT EXISTS idx_bookings_property_dates ON bookings(property_id, status, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_bookings_guest ON bookings(guest_id, check_in);

-- Payment gateway transactions (one per paid booking; refunded when the booking is cancelled).
-- gateway CHECK lists the 22 international methods accepted by src/payments.js; migration 003
-- rebuilds this table on databases created before the international upgrade.
CREATE TABLE IF NOT EXISTS payments (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id      INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  gateway         TEXT    NOT NULL CHECK (gateway IN (
                    'card', 'mpesa', 'mtn_momo', 'paypal',
                    'apple_pay', 'google_pay', 'sepa', 'ideal', 'bancontact', 'blik', 'klarna',
                    'upi', 'alipay', 'wechat_pay', 'paynow', 'pix', 'boleto', 'mercadopago',
                    'mada', 'fawry', 'airtel_money', 'orange_money'
                  )),
  reference       TEXT    NOT NULL UNIQUE,
  method_label    TEXT    NOT NULL,                  -- masked label shown to guests and hosts
  amount          INTEGER NOT NULL,                  -- cents (CNY), base amount charged (subtotal + taxes)
  currency        TEXT    NOT NULL DEFAULT 'CNY',    -- stay (local) currency
  local_amount    REAL    NOT NULL DEFAULT 0,        -- amount in the stay's local currency
  charge_currency TEXT,                              -- currency the guest chose to pay in
  charge_amount   REAL,                              -- amount charged in charge_currency
  charge_rate     REAL,                              -- charge_currency units per 1 CNY at payment time
  refund_amount   REAL,                              -- amount refunded, in charge_currency
  status          TEXT    NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded')),
  details         TEXT    NOT NULL DEFAULT '{}',     -- JSON: last4/brand/phone/email (masked)
  refund_ref      TEXT,
  refunded_at     TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);

-- Transactional email outbox (booking confirmations, review requests, review notifications...).
-- There is no external SMTP in this assessment project: every email is rendered and stored here
-- so guests, hosts and admins can read exactly what was sent.
CREATE TABLE IF NOT EXISTS emails (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
  to_email   TEXT    NOT NULL,
  subject    TEXT    NOT NULL,
  kind       TEXT    NOT NULL,                    -- booking_confirmation | host_new_booking | booking_cancelled | review_request | review_received | review_thanks | welcome
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  body       TEXT    NOT NULL,
  read_at    TEXT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_emails_user ON emails(user_id, created_at);

-- Guest feedback / reviews left after a completed stay. Earns coins and awards.
CREATE TABLE IF NOT EXISTS reviews (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id    INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  property_id   INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  guest_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment       TEXT    NOT NULL,
  coins_awarded INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_reviews_property ON reviews(property_id, created_at);

-- Coupons (fixed CNY amount off or percentage off), earned by feedback or redeemed with coins.
CREATE TABLE IF NOT EXISTS coupons (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code            TEXT    NOT NULL UNIQUE,
  label           TEXT    NOT NULL,
  kind            TEXT    NOT NULL CHECK (kind IN ('fixed', 'percent')),
  value           REAL    NOT NULL CHECK (value > 0),         -- fixed: cents (CNY); percent: 1-100
  min_spend       INTEGER NOT NULL DEFAULT 0,                 -- cents (CNY)
  max_discount    INTEGER,                                    -- cents (CNY), NULL = no cap
  source          TEXT    NOT NULL DEFAULT 'promo',           -- welcome | feedback | redemption | promo
  status          TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'expired')),
  expires_at      TEXT,
  used_booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  used_at         TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_coupons_user ON coupons(user_id, status);

-- Awards (badges) earned through bookings and feedback.
CREATE TABLE IF NOT EXISTS user_awards (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code      TEXT    NOT NULL,
  earned_at TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, code)
);

-- Coin ledger: every earn/spend is recorded so the balance is fully auditable.
CREATE TABLE IF NOT EXISTS coin_transactions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount     INTEGER NOT NULL,                    -- positive = earned, negative = redeemed
  reason     TEXT    NOT NULL,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_coins_user ON coin_transactions(user_id, created_at);

-- Requests from users for a city/region that is missing from the geo dataset.
-- Admins review them in the dashboard; approving creates a cities row (source = 'user').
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

-- Provenance of each geo dataset import (shown in the admin dashboard and docs/GEO_DATA.md).
CREATE TABLE IF NOT EXISTS geo_imports (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  dataset      TEXT    NOT NULL,                 -- geonames | mledoze | bundled
  name         TEXT,
  version      TEXT,
  source_url   TEXT,
  licence      TEXT,
  attribution  TEXT,
  record_count INTEGER,
  imported_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  details      TEXT
);

-- =====================================================================
-- International layer (migration 003 — see docs/INTERNATIONAL.md)
-- Populated at startup by src/intl/data.js from bundled data files.
-- =====================================================================

-- One row per supported currency: rate = units of the currency per 1 CNY (base currency).
CREATE TABLE IF NOT EXISTS exchange_rates (
  code       TEXT    PRIMARY KEY,              -- ISO 4217 (e.g. KES)
  name       TEXT    NOT NULL,
  symbol     TEXT,
  decimals   INTEGER NOT NULL DEFAULT 2,
  rate       REAL    NOT NULL CHECK (rate > 0),
  updated_at TEXT    NOT NULL,
  source     TEXT    NOT NULL DEFAULT 'bundled'
);

-- Country-specific address layouts. country_code = '*' is the fallback for other countries.
CREATE TABLE IF NOT EXISTS address_formats (
  country_code    TEXT    PRIMARY KEY,         -- ISO 3166-1 alpha-2 or '*'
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
  rate_bp                INTEGER NOT NULL DEFAULT 0 CHECK (rate_bp >= 0),                -- basis points of subtotal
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
  iata         TEXT,                           -- airport code when kind = 'airport'
  latitude     REAL    NOT NULL,
  longitude    REAL    NOT NULL,
  source       TEXT    NOT NULL DEFAULT 'bundled',
  UNIQUE (city_id, name, kind)
);

CREATE INDEX IF NOT EXISTS idx_landmarks_city_kind ON landmarks(city_id, kind);
CREATE INDEX IF NOT EXISTS idx_landmarks_latlng ON landmarks(latitude, longitude);

-- Applied database migrations (see src/migrate.js and src/migrations/).
CREATE TABLE IF NOT EXISTS schema_migrations (
  id         TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);
