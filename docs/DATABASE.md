# StayDirect — database reference

**Engine:** SQLite 3 via `better-sqlite3 ^13.2.0` (file: `server/data/staydirect.db`)
**Verified against the live database on 27 December 2026 (v9):** 25 tables, 42 foreign-key
constraints across 20 tables, 4 recorded migrations, 70 271 cities.

---

## 1. Initialisation

```bash
# 1. install the server dependencies
npm install --prefix server

# 2. create the database, apply the migrations and insert the demo data
npm run seed --prefix server

# 3. start the API (serves client/dist when it exists)
npm run build          # from the repository root — builds the Vue client
npm start              # from the repository root
```

`npm run reset --prefix server` deletes the database file and recreates it from scratch.
The API reads `DB_PATH` (default `server/data/staydirect.db`), `PORT` (default `4000`),
`TOKEN_SECRET` and `COMMISSION_RATE` (default `0.03`) from the environment.

Connection settings applied on every open (`server/src/db.js`):

| Setting | Value | Why |
| --- | --- | --- |
| `journal_mode` | `WAL` | concurrent readers while a write transaction is open |
| `foreign_keys` | `ON` | SQLite disables FK enforcement per connection — this turns it on |
| `busy_timeout` | 5 000 ms | avoids `SQLITE_BUSY` when the API and the seed script overlap |
| custom function | `geo_distance_km(lat1, lon1, lat2, lon2)` | Haversine distance in km, used by the proximity search |

Every write that must not be partially applied runs inside `db.transaction(...)`
(a real `BEGIN` / `COMMIT` / `ROLLBACK`), for example the booking creation in
`server/src/routes/bookings.routes.js` and the cancellation in the same file.

---

## 2. Entity-relationship diagram

```mermaid
erDiagram
    users ||--o{ properties : owns
    users ||--o{ bookings : makes
    users ||--o{ sessions : opens
    users ||--o{ coin_transactions : earns
    users ||--o{ coupons : holds
    users ||--o{ user_awards : earns
    users ||--o{ user_nationalities : declares
    users ||--o{ emails : receives
    users ||--o{ location_requests : submits
    nationalities ||--o{ user_nationalities : "listed in"
    countries ||--o{ nationalities : "of"
    countries ||--o{ admin1 : "contains"
    countries ||--o{ cities : "contains"
    countries ||--o{ properties : "hosts"
    countries ||--o{ tax_rules : "charges"
    countries ||--o{ address_formats : "formats"
    countries ||--o{ country_regulations : "documents"
    admin1 ||--o{ admin2 : "contains"
    admin1 ||--o{ cities : "contains"
    admin2 ||--o{ cities : "contains"
    cities ||--o{ landmarks : "has"
    properties ||--o{ bookings : "is booked as"
    properties ||--o{ blocked_dates : "closes"
    properties ||--o{ reviews : "receives"
    properties }o--|| cities : "located in"
    bookings ||--|| payments : "paid by"
    bookings ||--o{ reviews : "reviewed by"
    bookings ||--o{ emails : "triggers"
    bookings ||--o{ coin_transactions : "credits"
    bookings }o--|| coupons : "redeems"
    bookings }o--|| users : "guest"

    users {
        integer id PK
        text name
        text email UK
        text password_hash "scrypt$N$r$p$salt$hash"
        text role "guest|partner|admin"
        text partner_type "abode|inn"
        integer coins
        text locale "en|fr|sw|ar"
        text display_currency
        integer token_version "bumped on logout/password change"
        text password_changed_at
    }
    properties {
        integer id PK
        integer owner_id FK
        text type "abode|villa|casa|inn"
        text city
        text country_code FK
        integer price_per_night "integer CNY cents"
        integer cleaning_fee "integer CNY cents"
        integer max_guests
        integer suggested_grade "host suggestion 1-5"
        integer grade "official grade 1-5, admin only"
        text status "pending|approved|rejected|archived"
    }
    bookings {
        integer id PK
        integer property_id FK
        integer guest_id FK
        text check_in
        text check_out
        integer nights
        integer guests
        integer subtotal "integer CNY cents"
        integer tax_amount "integer CNY cents"
        integer total_amount "integer CNY cents"
        real commission_rate "0.03"
        integer commission_amount
        integer payout_amount
        text currency "stay currency snapshot"
        real fx_rate "historical rate snapshot"
        text payment_currency "transaction currency"
        real payment_amount
        text payment_gateway
        text payment_ref
        text payment_status
        text status "confirmed|checked_in|completed|cancelled"
    }
    payments {
        integer id PK
        integer booking_id FK
        text gateway
        text reference UK "SD-<PREFIX>-XXXXXXXXXX"
        integer amount "integer CNY cents"
        text currency
        real local_amount
        text status
        text details "instrument metadata only — never a card number or CVV"
    }
    sessions {
        integer id PK
        integer user_id FK
        text event "login|register|logout|password_change"
        integer token_version
        text user_agent
        text created_at
    }
```

---

## 3. Tables

Grouped by purpose. "PK" = primary key, "FK" = foreign key.

### 3.1 Identity and access

| Table | Key columns | Purpose |
| --- | --- | --- |
| `users` | `id` PK, `email` unique | Accounts: guest, partner (`partner_type` = abode/inn) and admin. Stores the scrypt hash, coin balance, interface `locale`, `display_currency`, `token_version` and `password_changed_at`. |
| `sessions` | `id` PK, `user_id` FK → `users` | Authentication audit trail written on every `login`, `register`, `logout` and `password_change`. Stores the `token_version` that was current at the time. |
| `user_nationalities` | `user_id` + `nationality_id` composite PK, `nationality_id` FK → `nationalities` | A traveller may declare several nationalities. |
| `nationalities` | `id` PK, `code`, `country_code` FK → `countries` | ISO 3166-1 nationalities with distinct female forms. |

### 3.2 Geography

| Table | Key columns | Purpose |
| --- | --- | --- |
| `countries` | `code` PK (ISO 3166-1 alpha-2) | 249 countries with currency, phone code, capital and coordinates. |
| `admin1` | `id` PK, `country_code` FK → `countries` | States / provinces / regions. |
| `admin2` | `id` PK, `admin1_id` FK → `admin1` | Districts. |
| `cities` | `id` PK, `country_code` FK, `admin1_id` FK, `admin2_id` FK | 70 271 cities with latitude, longitude, population and timezone. |
| `landmarks` | `id` PK, `city_id` FK → `cities` | Airports, stations and attractions used for the distance panel. |
| `address_formats` | `country_code` PK → `countries` | Local address layout (field order, labels, postal rule) per country. |
| `country_regulations` | `country_code` PK → `countries` | ID requirement, tourist-tax note and check-in note. |
| `location_requests` | `id` PK, `user_id` FK → `users` | "Suggest a location" requests reviewed by an admin. |
| `geo_imports` | `id` PK | Provenance of every imported dataset (source URL, licence, record count). |

### 3.3 Listings and stays

| Table | Key columns | Purpose |
| --- | --- | --- |
| `properties` | `id` PK, `owner_id` FK → `users`, `country_code` FK, `region_id`/`district_id`/`city_id` FK | The listing. All money in integer CNY cents (`price_per_night`, `cleaning_fee`). `suggested_grade` is the host's proposal; `grade` is the official 1–5 grade and may only be written by an admin. `status` = pending → approved / rejected, plus archived. |
| `blocked_dates` | `id` PK, `property_id` FK → `properties` | Dates the host closes manually. |
| `bookings` | `id` PK, `property_id` FK, `guest_id` FK, `coupon_code` FK → `coupons` | The reservation. Money columns are integer CNY cents; `currency`, `fx_rate`, `payment_currency`, `payment_amount` and `payment_rate` are the immutable currency snapshot taken at booking time. `status` = confirmed → checked_in → completed, or cancelled. |
| `payments` | `id` PK, `booking_id` FK → `bookings` | One row per sandbox transaction: gateway, reference, amount, currency, local amount, status and refund data. `details` holds instrument metadata only — never a card number, CVV or PIN. |
| `reviews` | `id` PK, `booking_id` FK, `property_id` FK, `guest_id` FK | One review per completed stay (enforced in the route layer). |
| `tax_rules` | `id` PK, `country_code` FK → `countries` | Country VAT/GST, city tax and per-night levies. `rate_bp` is basis points. |

### 3.4 Money and rewards

| Table | Key columns | Purpose |
| --- | --- | --- |
| `coupons` | `id` PK, `user_id` FK → `users`, `used_booking_id` FK → `bookings` | Reward coupons (`kind` = fixed / percent, `value`, `min_spend`, `max_discount`) with an expiry and a single-use link to the booking that consumed them. |
| `coin_transactions` | `id` PK, `user_id` FK, `booking_id` FK | The coin ledger: every earn and redemption with its reason. |
| `user_awards` | `id` PK, `user_id` FK → `users` | Milestone awards earned by a traveller. |
| `exchange_rates` | `code` PK | Display currencies with their decimal count and indicative rate against CNY. |

### 3.5 Communications and metadata

| Table | Key columns | Purpose |
| --- | --- | --- |
| `emails` | `id` PK, `user_id` FK, `booking_id` FK | The outbox: confirmation, receipt, cancellation, refund and welcome messages, readable from the guest's inbox. |
| `schema_migrations` | `id` PK, `applied_at` | Which migrations have run. |

---

## 4. Foreign keys (42 across 20 tables)

| Table | Foreign keys |
| --- | --- |
| `admin1` | `country_code` → `countries` |
| `admin2` | `country_code` → `countries`, `admin1_id` → `admin1` |
| `bookings` | `property_id` → `properties`, `guest_id` → `users`, `coupon_code` → `coupons` |
| `blocked_dates` | `property_id` → `properties` |
| `cities` | `country_code` → `countries`, `admin1_id` → `admin1`, `admin2_id` → `admin2` |
| `coin_transactions` | `user_id` → `users`, `booking_id` → `bookings` |
| `coupons` | `user_id` → `users`, `used_booking_id` → `bookings` |
| `emails` | `user_id` → `users`, `booking_id` → `bookings` |
| `landmarks` | `city_id` → `cities`, `country_code` → `countries`, `region_id` → `admin1` |
| `location_requests` | `user_id` → `users`, `reviewed_by` → `users`, `created_city_id` → `cities` |
| `nationalities` | `country_code` → `countries` |
| `payments` | `booking_id` → `bookings` |
| `properties` | `owner_id` → `users`, `country_code` → `countries`, `region_id` → `admin1`, `district_id` → `admin2`, `city_id` → `cities` |
| `reviews` | `booking_id` → `bookings`, `property_id` → `properties`, `guest_id` → `users` |
| `sessions` | `user_id` → `users` |
| `tax_rules` | `country_code` → `countries` |
| `user_awards` | `user_id` → `users` |
| `user_nationalities` | `user_id` → `users`, `nationality_id` → `nationalities` |

`ON DELETE` behaviour: `CASCADE` for dependent rows that cannot exist alone (a property's
blocked dates, a booking's payment), `SET NULL` for optional audit links
(`coupons.used_booking_id`, `emails.booking_id`, `location_requests.created_city_id`),
`RESTRICT` (SQLite's default) for identity links such as `bookings.guest_id`.

---

## 5. Migrations

| # | File | Type | What it does |
| --- | --- | --- | --- |
| 001 | `server/src/migrations/001_geo_schema.sql` | SQL | Creates the geography tables (`countries`, `admin1`, `admin2`, `cities`, `landmarks`), the `geo_imports` provenance table and the `geo_distance_km` helper. Adds the geography columns to `properties` and `users`. |
| 002 | `server/src/migrations/002_geo_columns.js` | JS | Adds `search_name` / `search_index` columns and the indexes used by the autocomplete, plus the `properties.country_code` back-fill from the legacy `city` text. |
| 003 | `server/src/migrations/003_international.js` | JS | Adds `nationalities`, `user_nationalities`, `address_formats`, `country_regulations`, `tax_rules`, `exchange_rates` and the international columns on `users`, `properties` and `bookings` (currency snapshots, payment columns). |
| 004 | `server/src/migrations/004_session_revocation.js` | JS | Adds the `sessions` table, `users.token_version` and `users.password_changed_at` — the columns that make server-side logout revocation possible. |

Migrations are applied by `server/src/migrate.js` on every start, inside a transaction, and
recorded in `schema_migrations`. The SQL migration is read from disk; the JS migrations are
functions in the `JS_MIGRATIONS` array. Applying a migration twice is impossible because the
script skips any `id` already present in `schema_migrations`.

```bash
node server/src/migrate.js     # apply pending migrations only
```

---

## 6. Read-only inspection queries

Every query below only reads. Run them against a copy of the database if you want to be
certain nothing writes.

```sql
-- 6.1 Table and row counts
SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name;

SELECT 'properties' AS t, COUNT(*) FROM properties
UNION ALL SELECT 'bookings', COUNT(*) FROM bookings
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'cities', COUNT(*) FROM cities
UNION ALL SELECT 'payments', COUNT(*) FROM payments;

-- 6.2 Every foreign key in the database
SELECT m.name AS table_name, f."from" AS column_name, f."table" AS target_table, f."to" AS target_column
FROM sqlite_master m
JOIN pragma_foreign_key_list(m.name) f
WHERE m.type = 'table'
ORDER BY m.name, f.id;

-- 6.3 Migrations applied
SELECT id, applied_at FROM schema_migrations ORDER BY id;

-- 6.4 Listings with their host and their official grade
SELECT p.id, p.name, p.city, p.status, p.grade, u.name AS host
FROM properties p JOIN users u ON u.id = p.owner_id
ORDER BY p.status, p.id;

-- 6.5 Bookings with the money split (all amounts in integer CNY cents)
SELECT b.id, p.name, u.name AS guest, b.check_in, b.check_out, b.nights,
       b.subtotal, b.tax_amount, b.total_amount, b.commission_amount, b.payout_amount,
       b.currency, b.payment_currency, b.status
FROM bookings b
JOIN properties p ON p.id = b.property_id
JOIN users u ON u.id = b.guest_id
ORDER BY b.created_at DESC;

-- 6.6 Overlapping confirmed bookings on the same property (should always return 0 rows)
SELECT a.id AS booking_a, b.id AS booking_b, a.property_id
FROM bookings a JOIN bookings b
  ON a.property_id = b.property_id AND a.id <> b.id
WHERE a.status IN ('confirmed','checked_in')
  AND b.status IN ('confirmed','checked_in')
  AND a.check_in < b.check_out AND b.check_in < a.check_out;

-- 6.7 Commission actually charged — must equal round(subtotal × 0.03)
SELECT id, subtotal, commission_amount,
       ROUND(subtotal * 0.03) AS expected_commission,
       CASE WHEN commission_amount = ROUND(subtotal * 0.03) THEN 'ok' ELSE 'MISMATCH' END AS check_result
FROM bookings;

-- 6.8 Payout reconciliation — subtotal − commission must equal the payout
SELECT id, subtotal, commission_amount, payout_amount,
       CASE WHEN subtotal - commission_amount = payout_amount THEN 'ok' ELSE 'MISMATCH' END AS check_result
FROM bookings;

-- 6.9 Platform revenue in the reporting currency (CNY, integer cents)
SELECT COUNT(*) AS eligible_bookings,
       SUM(subtotal) AS gmv_cents,
       SUM(commission_amount) AS commission_cents,
       SUM(payout_amount) AS payout_cents,
       SUM(tax_amount) AS tax_cents
FROM bookings
WHERE status IN ('confirmed','checked_in','completed');

-- 6.10 Most booked destinations
SELECT p.city, COUNT(*) AS bookings, SUM(b.subtotal) AS gmv_cents
FROM bookings b JOIN properties p ON p.id = b.property_id
WHERE b.status IN ('confirmed','checked_in','completed')
GROUP BY p.city ORDER BY bookings DESC, gmv_cents DESC;

-- 6.11 Occupancy over a period (reserved nights ÷ approved listings × days)
SELECT
  (SELECT COUNT(*) FROM bookings
    WHERE status IN ('confirmed','checked_in','completed')
      AND check_in >= '2026-01-01' AND check_in <= '2026-12-31') AS bookings,
  (SELECT COALESCE(SUM(nights),0) FROM bookings
    WHERE status IN ('confirmed','checked_in','completed')
      AND check_in >= '2026-01-01' AND check_in <= '2026-12-31') AS reserved_nights,
  (SELECT COUNT(*) FROM properties WHERE status = 'approved') AS approved_properties;

-- 6.12 Session audit trail
SELECT s.id, u.email, s.event, s.token_version, s.created_at
FROM sessions s JOIN users u ON u.id = s.user_id
ORDER BY s.created_at DESC LIMIT 20;

-- 6.13 Coins ledger per user
SELECT u.email, SUM(ct.amount) AS balance
FROM users u LEFT JOIN coin_transactions ct ON ct.user_id = u.id
GROUP BY u.id ORDER BY balance DESC;

-- 6.14 Coupons and their bookings
SELECT c.code, c.label, c.status, c.value, c.kind, c.used_booking_id, c.expires_at
FROM coupons c ORDER BY c.created_at DESC;

-- 6.15 Cancelled bookings — excluded from every revenue figure
SELECT id, property_id, guest_id, cancelled_by, cancel_reason, cancelled_at, refund_ref
FROM bookings WHERE status = 'cancelled' ORDER BY cancelled_at DESC;
```

---

## 7. How a booking updates the related records

`POST /api/bookings` (`server/src/routes/bookings.routes.js`) performs every write inside
one `db.transaction(...)`, so a failure at any step rolls the whole booking back.

| Step | Table(s) | What happens |
| --- | --- | --- |
| 1. Validate | — | Dates (`validateStayRange`), guest count, capacity, coupon, payment instrument. Nothing is written yet. |
| 2. Price | — | `gross = price_per_night × nights + cleaning_fee` (integer cents) → `discount` from the coupon → `subtotal = gross − discount` → `tax` from `tax_rules` → `total = subtotal + tax` → `commission = round(subtotal × 0.03)` → `payout = subtotal − commission`. |
| 3. Currency snapshot | `bookings` | `currency` (stay currency), `fx_rate`, `payment_currency`, `payment_amount` and `payment_rate` are stored so the receipt stays correct even if the rate table changes later. |
| 4. Insert | `bookings` | One row with `status = 'confirmed'`, `payment_status = 'paid'`, `paid_at` and the payment metadata. |
| 5. Insert | `payments` | One sandbox transaction row: `reference = SD-<PREFIX>-XXXXXXXXXX`, the amount in CNY cents, the currency, the local amount and the status. |
| 6. Update | `coupons` | The applied coupon is marked `status = 'used'`, `used_booking_id` and `used_at`. |
| 7. Insert | `coin_transactions` | The guest earns coins (`amount > 0`, `reason = 'booking'`). |
| 8. Insert | `user_awards` | Milestone awards reached by this booking are recorded (a user can hold each award once). |
| 9. Insert | `emails` | Two outbox rows: the guest confirmation (with receipt) and the host notification. Both are readable in the interface inbox. |
| 10. Update | `properties` | Not written — availability is derived from the bookings and `blocked_dates` tables, so the two can never drift apart. |

**Cancellation** (`POST /api/bookings/:id/cancel`) does the reverse, in one transaction:

| Step | Table(s) | What happens |
| --- | --- | --- |
| 1 | `bookings` | `status = 'cancelled'`, `cancelled_by`, `cancel_reason`, `cancelled_at` recorded. The dates are released automatically because availability ignores cancelled bookings. |
| 2 | `payments` | `status = 'refunded'`, `refund_amount`, `refund_ref`, `refunded_at` set. |
| 3 | `coupons` | The coupon returns to `active` and its `used_booking_id` is cleared. |
| 4 | `coin_transactions` | The coins earned by the booking are taken back (a negative row, so the ledger stays auditable). |
| 5 | `emails` | A cancellation / refund notice is queued for the guest and the host. |

**Check-in and check-out** (`POST /api/bookings/:id/check-in` and `/check-out`) update
`bookings.status` and the corresponding timestamp columns (`guest_checked_in_at`,
`host_checked_in_at`, `guest_checked_out_at`, `host_checked_out_at`). A review may only be
posted for a `completed` booking that has no review yet — the review route checks both
conditions inside the transaction that inserts the review.

---

## 8. Backup and reset

```bash
# safe copy of a live database (WAL mode — copy the -wal file too, or use .backup)
sqlite3 server/data/staydirect.db ".backup '/tmp/staydirect-backup.db'"

# destructive reset (development only)
npm run reset --prefix server
```

The reset script removes the database file, recreates the schema, applies every migration and
re-seeds the demo accounts. It never touches the repository's committed files.
