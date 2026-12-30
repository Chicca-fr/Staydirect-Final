# Global geographical data & nationality reference

StayDirect stores **all countries and territories, nationalities, states/provinces/regions,
districts and cities** in its own SQLite database and serves them through indexed, paginated,
searchable API endpoints. The application never calls an external service at runtime: the data
is bundled with the repository in `server/data/geo/` (≈ 5 MB) and imported into SQLite on first
start (or with `npm run geo:import`).

This document covers **dataset sources, licences, attribution requirements, the bundled files,
the database schema, the import/update procedure, non-destructive migrations, normalisation
rules and privacy rules**.

---

## 1. Datasets and licences

| Dataset | Used for | Source | Licence | Attribution requirement |
| --- | --- | --- | --- | --- |
| **GeoNames** | Countries (ISO code, name, capital, coordinates, population/currency fallback), states/provinces/regions (`admin1CodesASCII.txt`), districts/counties (`admin2Codes.txt`), cities with population > 5 000 (`cities5000.zip`) | <https://www.geonames.org> · <https://download.geonames.org/export/dump/> | **CC BY 4.0** (<https://creativecommons.org/licenses/by/4.0/>) | Credit "GeoNames" and link to geonames.org, mention the licence |
| **mledoze/countries** | ISO 3166-1 alpha-2 / alpha-3 / numeric codes, official names, region & subregion, currency code/name, international dialling code, capital, coordinates, UN membership flag, **English demonyms** (nationalities) | <https://github.com/mledoze/countries> (`countries.json`) | **ODbL 1.0** (<https://opendatacommons.org/licenses/odbl/1-0/>) | Credit "mledoze/countries", link to the repository, mention the licence |

RestCountries v3.1 was evaluated and **not used** because that API version is deprecated
(responses return a `version_deprecated` notice).

### Attribution shown in the product

The footer of every page carries:

> Geographical data: [GeoNames](https://www.geonames.org) (CC BY 4.0) · country & nationality
> reference: [mledoze/countries](https://github.com/mledoze/countries) (ODbL 1.0)

The admin dashboard's **Global location coverage** card shows the same provenance from the
`geo_imports` table (dataset, source URL, licence, attribution text, import timestamp), and
`GET /api/config` returns the same list as `geoAttribution`.

If you redistribute the database or derived datasets, keep these credits and licence notices.

---

## 2. What is bundled (`server/data/geo/`)

| File | Rows | Contents |
| --- | --- | --- |
| `countries.tsv` | **250** | 249 ISO 3166-1 countries/territories + Kosovo (`XK`, user-assigned code, `is_iso = 0`). Columns: `code, iso3, numeric_code, name, official_name, region, subregion, currency_code, currency_name, phone_code, capital, latitude, longitude, geoname_id, is_iso, search_name` |
| `nationalities.tsv` | **254** | English demonyms for all 250 countries/territories (`kind = national`) plus four statuses (`kind = status`): **Stateless**, **Refugee**, **Asylum seeker**, **Prefer not to say**. Columns: `code, name, female_form, country_code, kind, search_name` |
| `admin1.tsv` | **3 803** | States / provinces / regions from GeoNames `admin1CodesASCII.txt`. Columns: `country_code, code, name, geoname_id, search_name` |
| `admin2.tsv` | **47 802** | Districts / counties from GeoNames `admin2Codes.txt` (only those whose admin1 exists). Columns: `country_code, admin1_code, code, name, geoname_id, search_name` |
| `cities.tsv.gz` | **70 271** | GeoNames cities with population > 5 000 (gzip-compressed TSV). Columns: `geoname_id, name, ascii_name, country_code, admin1_code, admin2_code, latitude, longitude, population, timezone, search_name` |
| `meta.json` | – | Counts, dataset URLs, licences, attribution text, retrieval timestamp and notes — written by `npm run geo:update` |

### Data-cleaning rules applied while building the dataset

- **Countries:** common English names follow ISO/UN usage (e.g. `CI` → "Côte d'Ivoire", `CV` →
  "Cabo Verde", `MO` → "Macao", `FM` → "Micronesia", `SH` → "Saint Helena", `XK` → "Kosovo").
  Kosovo has no ISO numeric code (left empty).
- **Search aliases:** every country's `search_name` contains its common name, its official name
  and extra aliases so alternative spellings are found by the autocomplete — e.g. *Ivory Coast*
  (Côte d'Ivoire), *Cape Verde* (Cabo Verde), *Macau* (Macao), *Swaziland* (Eswatini), *Turkey*
  (Türkiye), *East Timor* (Timor-Leste), *DRC / Congo Kinshasa* (DR Congo), *Congo Brazzaville*
  (Congo), *Macedonia* (North Macedonia), *Czech Republic* (Czechia), *Micronesia*,
  *Saint Helena*, *Holy See* (Vatican City) and *Kosovo*. Accents are folded too (`São Tomé` →
  `sao tome`, `Côte d'Ivoire` → `cote d'ivoire`).
- **Nationalities:** demonyms shared by several countries are disambiguated. If exactly one
  country is a UN member, it keeps the plain name and the others get the country in brackets
  (`French`, `French (French Southern and Antarctic Lands)`; `Indian`, `Indian (British Indian
  Ocean Territory)`; `American`, `American (Northern Mariana Islands)`). Otherwise every
  holder gets brackets (`Congolese (DR Congo)`, `Congolese (Congo)`). A few names are
  overridden for clarity (`CV` → "Cabo Verdean").
- **Regions / districts:** GeoNames admin1 codes referenced by cities but missing from
  `admin1CodesASCII.txt` (e.g. `00`, some city-states) are dropped; cities keep no region.
  Districts are kept only when their admin1 exists.
- **Cities:** sorted by population (descending) so the most relevant city appears first in
  autocomplete results and city lists are ordered by population, then name.
- **Countries without a region level:** 22 countries/territories have no admin1 in GeoNames —
  e.g. **Singapore**, Vatican City, Gibraltar, Aruba, Curaçao, Sint Maarten, the Turks and Caicos
  Islands and several small islands. They simply have zero regions; the picker hides the region
  step and lists cities directly under the country.
- **Member-suggested cities** added later through the admin review flow have `source = 'user'`
  and `geoname_id = NULL`; GeoNames cities have `source = 'geonames'`.

Counts are also stored in `meta.json` and reported by `GET /api/geo/countries/:code`,
`GET /api/admin/stats` (`geo`) and `npm run geo:import`.

---

## 3. Database schema (SQLite)

Defined in `server/src/schema.sql` (fresh databases) and `server/src/migrations/001_geo_schema.sql`
(existing databases). All tables are relational, with foreign keys and indexes used by the
autocomplete queries.

| Table | Columns | Indexes |
| --- | --- | --- |
| `countries` | `code` PK (ISO alpha-2), `iso3`, `numeric_code`, `name`, `official_name`, `region`, `subregion`, `currency_code`, `currency_name`, `phone_code`, `capital`, `latitude`, `longitude`, `geoname_id`, `is_iso`, `search_name` | `idx_countries_search (search_name)`, `idx_countries_region (region)` |
| `nationalities` | `id` PK, `code` UNIQUE, `name`, `female_form`, `country_code → countries(code)`, `kind` (`national` \| `status`), `search_name` | `idx_nationalities_search (search_name)` |
| `admin1` | `id` PK, `country_code → countries(code)`, `code`, `name`, `geoname_id`, `search_name`, UNIQUE `(country_code, code)` | `idx_admin1_country_name (country_code, search_name)` |
| `admin2` | `id` PK, `country_code`, `admin1_id → admin1(id)` ON DELETE CASCADE, `code`, `name`, `geoname_id`, `search_name`, UNIQUE `(admin1_id, code)` | `idx_admin2_admin1_name (admin1_id, search_name)`, `idx_admin2_country (country_code)` |
| `cities` | `id` PK, `country_code`, `admin1_id` (nullable), `admin2_id` (nullable), `name`, `ascii_name`, `search_name`, `geoname_id` UNIQUE, `latitude`, `longitude`, `population`, `timezone`, `source` (`geonames` \| `user`), `created_at` | `idx_cities_country_search (country_code, search_name)`, `idx_cities_admin1_search (admin1_id, search_name)`, `idx_cities_admin2 (admin2_id)`, `idx_cities_country_pop (country_code, population DESC)` |
| `user_nationalities` | `user_id → users(id)` ON DELETE CASCADE, `nationality_id → nationalities(id)`, `created_at`, PK `(user_id, nationality_id)` | `idx_user_nationalities_nat (nationality_id)` |
| `location_requests` | `id` PK, `user_id` (nullable, id only), `country_code`, `region_id`, `region_name`, `district_name`, `city_name`, `latitude`, `longitude`, `note`, `status` (`pending` \| `approved` \| `rejected`), `admin_note`, `reviewed_by`, `reviewed_at`, `created_city_id`, `created_at` | `idx_location_requests_status (status)` |
| `geo_imports` | `id` PK, `dataset`, `name`, `version`, `source_url`, `licence`, `attribution`, `imported_at` | – |
| `schema_migrations` | `name` PK, `applied_at` | – |

Columns added to existing tables (non-destructively, by migration `002_geo_columns.js`):

- `users`: `residence_country_code`, `residence_region_id`, `residence_city_id`, `residence_city`
  (nullable — residence is optional).
- `properties`: `country_code`, `region_id`, `district_id`, `city_id`, `postal_code`, `latitude`,
  `longitude` (nullable for legacy rows, backfilled by the import), plus indexes
  `idx_properties_country (status, country_code)`, `idx_properties_region (region_id)`,
  `idx_properties_district (district_id)`, `idx_properties_city_id (city_id)`,
  `idx_properties_latlng (latitude, longitude)`.

`properties.city` (the legacy display text) is kept and filled from the selected city's name, so
old code and old links (`/explore?city=Nairobi`) keep working.

---

## 4. Import and update procedure

### Automatic on first start

`server/src/db.js` runs, in order:

1. `schema.sql` (idempotent `CREATE TABLE IF NOT EXISTS …`),
2. `runMigrations(db)` — applies pending files from `server/src/migrations/` and records them in
   `schema_migrations`,
3. `ensureGeoData(db)` — if `countries` is empty, imports `server/data/geo/`; then backfills any
   legacy `properties` rows that have no `country_code` yet.

So an existing database is upgraded **in place** on the next `npm start` / `npm run dev` /
`npm run reset` without losing any users, listings, bookings, payments, reviews or emails.

### Manual commands (run from `server/`)

```bash
npm run geo:import            # import the bundled dataset (skips if countries already exist)
npm run geo:import -- --force # re-import / upsert from server/data/geo (after geo:update)
npm run geo:update            # download fresh upstream files, rebuild server/data/geo/* and meta.json
```

`geo:update` downloads from GeoNames and GitHub into a temporary folder, normalises everything
into the compact TSVs and refreshes `meta.json` (counts, retrieval timestamp, licences). It
needs network access and `unzip` on the PATH (macOS/Linux have it) to read `cities5000.zip`.
Then run `npm run geo:import -- --force` to load the new files into SQLite. Upserts are keyed on
natural keys (`countries.code`, `(country_code, code)` for admin1, `(admin1_id, code)` for
admin2, `cities.geoname_id`), so re-importing is safe and idempotent; member-added cities
(`source = 'user'`) are never touched.

Typical refresh cycle (e.g. once or twice a year):

```bash
cd server
npm run geo:update
npm test                       # verify the dataset assertions (counts, cascade, etc.)
npm run geo:import -- --force
```

### Changing the city population threshold

`cities5000.zip` (population > 5 000, 70 271 cities) keeps the bundle small while covering every
town a host is likely to type. To include smaller towns, change the source URL in
`scripts/update-geo-data.js` to `cities15000.zip` (smaller) or `cities1000.zip` (larger,
≈ 150 000 cities) and re-run `geo:update` + `geo:import -- --force`. No application code
changes are required.

---

## 5. API endpoints

All endpoints are public, read-only (except the location suggestion) and paginated. Errors use
the standard shape `{ "error": { "code", "message", "fields"? } }`.

| Method & path | Query / body | Notes |
| --- | --- | --- |
| `GET /api/geo/countries` | `q`, `region`, `page`, `limit` (default 50, max 300) | All ISO 3166 countries/territories; `search_name LIKE %q%` uses `idx_countries_search` |
| `GET /api/geo/countries/:code` | – | Country details incl. `hasRegions`; `404 COUNTRY_NOT_FOUND` |
| `GET /api/geo/countries/:code/regions` | `q`, `page`, `limit` (default 50, max 300) | Regions of one country, prefix matches ranked first; returns `hasRegions: false` and an empty list for countries without regions |
| `GET /api/geo/regions/:id/districts` | `q`, `page`, `limit` | Districts/counties of one region (prefix ranked first, "contains" fallback) |
| `GET /api/geo/cities` | `country` (required), `region`, `district`, `q`, `page`, `limit` (default 20, max 50) | Cities filtered by country and optionally region/district; ordered by population; mismatched ids → `400 VALIDATION_ERROR` with `fields` |
| `GET /api/geo/nationalities` | `q`, `kind` (`national` \| `status`), `page`, `limit` (default 30, max 300) | Nationalities and statuses, `national` first |
| `GET /api/geo/describe` | `country`, `region`, `cityId`, `city` | Resolves labels (and coordinates) for restoring pickers from URL parameters or legacy `?city=` text (aliases like *Marrakech* → *Marrakesh* are resolved) |
| `GET /api/geo/destinations?q=` (v9) | `q` (min 2 chars), `limit` (1–20, default 8) | **Tolerant free-text destination suggestions** across country, city and property name (`server/src/geo/search.js`: normalisation, accent folding, prefix/contains scoring, bounded edit distance). Returns `{ query, fuzzy, suggestions: [{ kind, id, label, subtitle, filter, score }], message }`; `q=Nairboi` → Nairobi, `q=yaounde` → Yaoundé, `q=K` → guidance message, unknown text → `200` with an empty list and "No destinations" message (never an error). Test 39 |
| `POST /api/geo/location-requests` | `{ countryCode, regionId?, regionName?, districtName?, cityName, latitude?, longitude?, note? }` | Public suggestion of a missing city/region; optional bearer token links it to the member id; duplicate pending request → `409 ALREADY_REQUESTED` |
| `GET /api/admin/location-requests` | `status`, `page`, `limit` | Admin: list suggestions (pending first) |
| `POST /api/admin/location-requests/:id/approve` | `{ regionId?, latitude?, longitude?, note? }` | Admin: adds (or links) the city with `source = 'user'`; requires a region when the country has regions |
| `POST /api/admin/location-requests/:id/reject` | `{ reason }` (3–300 chars) | Admin: rejects with a recorded reason |

Related endpoints extended for geography:

- `POST /api/auth/register`, `PUT /api/auth/profile`, `GET /api/auth/me`, `POST /api/auth/login`
  accept / return `residence` (`countryCode`, `regionId`, `cityId`, `cityName`) and
  `nationalities` (array of nationality ids/codes, max 8) — **only to the account owner**.
- `GET /api/properties` accepts `country`, `region`, `district`, `cityId`, legacy `city`,
  `near=lat,lng` + `radius` (km, 1–500, default 50), `sort=distance` (nearest first) and
  `page`/`limit` (default 1 / 24, max 100); items include `countryCode`, `regionName`,
  `districtName`, `cityId`, `cityName`, `postalCode`, `latitude`, `longitude`, `distanceKm`.
- v9: `GET /api/properties` also accepts `q` (free text on country, city and property name; combined with `checkIn`/`checkOut`/`guests` availability and capacity filters — test 40).
- `POST /api/partner/properties` and `PUT /api/partner/properties/:id` accept `countryCode`,
  `regionId`, `districtId`, `cityId`, `city`, `address`, `postalCode`, `latitude`, `longitude`.
- `GET /api/admin/stats` adds `geo`: counts, `topNationalities`, `topResidenceCountries`
  (anonymous counts only) and `imports` (dataset provenance).

---

## 6. Non-destructive migrations

| Migration | Type | What it does |
| --- | --- | --- |
| `001_geo_schema.sql` | SQL | Creates the geo tables and indexes with `IF NOT EXISTS` (no existing table is altered) |
| `002_geo_columns.js` | JS | Adds the residence columns to `users` and the location columns to `properties`, checking `PRAGMA table_info` first (SQLite has no `ADD COLUMN IF NOT EXISTS`), then creates the property location indexes |
| `003_international.js` (v8) | JS | International reference tables (`exchange_rates`, `address_formats`, `tax_rules`, `country_regulations`, `landmarks`), phone/locale/display-currency columns on `users`, payment snapshot columns on `bookings`, rebuilt `payments` with the 22-gateway CHECK |
| `004_session_revocation.js` (v9) | JS | `users.token_version` (default 0), `users.password_changed_at`, `sessions` audit table + `idx_sessions_user`; guarded by `PRAGMA table_info` |

After the columns exist, `backfillLegacyGeo()` fills the new columns for listings that have
`country_code IS NULL`:

1. It looks up the city name (with alias normalisation, e.g. *Marrakech* → *Marrakesh*) using a
   country hint from the legacy `CITY_INFO` currency map, then falls back to the most populous
   city with that name.
2. It copies the country, region, district, city id and coordinates into the listing. The legacy
   `city` text is left untouched.
3. Listings whose city cannot be matched keep `country_code = NULL`; they still display their
   legacy `city` and country/currency from `CITY_INFO`, and can be fixed by editing them.

All four migrations are recorded in `schema_migrations` and never run twice; reopening the database
returns no pending migrations and `ensureGeoData()` reports `{ imported: null, backfilled: 0 }`.
`server/tests/migrations.test.js` builds a database with the **pre-geo schema**, runs the
migrations and asserts that every existing user, listing and booking survives, the new columns
exist and the legacy listing is backfilled.

---

## 7. Normalisation helpers (`server/src/geo/normalize.js`)

| Helper | Purpose |
| --- | --- |
| `foldAscii(text)` | Lower-cases and strips diacritics (`São Tomé` → `sao tome`) |
| `searchKey(text)` | The value stored in every `search_name` column (accent-folded, lower-case, collapsed spaces) |
| `canonicalCityName(name)` | Applies `CITY_ALIASES` (`marrakech` → `Marrakesh`, `new york` → `New York City`, `bombay` → `Mumbai`, `calcutta` → `Kolkata`, `peking` → `Beijing`, `rangoon` → `Yangon`, `saigon` → `Ho Chi Minh City`) |
| `parseLatLng("lat,lng")` | Validates the `near` parameter |
| `haversineKm(lat1, lng1, lat2, lng2)` | Great-circle distance (R = 6371.0088 km); also registered as the SQLite function `geo_distance_km()` for proximity search |

`likeEscape()` in the geo routes escapes `%`, `_` and `\` so user input is matched literally.

---

## 8. Privacy of nationality and residence

- **Nationality is separate from country of residence** in the schema (`user_nationalities` +
  `users.residence_*`), in the API and in the UI.
- Nationality is **only collected where it is useful** — optionally during registration and in
  *My profile*. Both residence and nationality can be left empty, changed or cleared at any
  time.
- `residence` and `nationalities` are returned **only to the account owner** (`/api/auth/me`,
  `/api/auth/login`, `/api/auth/register`, `PUT /api/auth/profile`). `serializeUser()` (used in
  public payloads, bookings, reviews, partner and admin listing views) does not contain them.
- The admin dashboard shows **anonymous aggregates only** (`topNationalities`,
  `topResidenceCountries` with counts) — never which member holds which nationality.
- Location suggestions store only the member id (`user_id`) for follow-up; the admin list
  exposes `submittedBy` as a numeric id, with no names or email addresses.

---

## 9. Performance notes

- Every autocomplete query is filtered server-side by the parent selection and uses a covering
  index (`(country_code, search_name)`, `(admin1_id, search_name)`, `(search_name)`), with
  `LIMIT`/`OFFSET` pagination (max 50–300 rows per request).
- The client caches each query result per key (`client/src/stores/geo.js`) and de-duplicates
  in-flight requests, so reopening a dropdown does not hit the API again.
- Search inputs are debounced (220 ms) and only fire once the user types.
- Proximity search uses a bounding-box prefilter on `idx_properties_latlng (latitude, longitude)`
  and then the exact `geo_distance_km()` great-circle filter, so the index does the heavy
  lifting before any trigonometry.
- The dataset (≈ 5 MB gzipped TSV) is imported once; the app never downloads it at runtime.
