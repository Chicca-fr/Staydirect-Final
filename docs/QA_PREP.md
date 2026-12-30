# StayDirect — Q&A Preparation Notes

Study notes for the Q&A and operational tasks (refreshed for **v9**, 2026-12-27). Part A covers the sample questions from the appendix (`https://eduwaker.top/sample/`), Part B covers project-specific questions about StayDirect (Q1–Q41, first written for v8 and refreshed for v9), Part C adds the v9 questions (Q42–Q71), Part D has 26 practical exercises, Part E is the lecturer appendix (glossary, file map, commands, common follow-ups).

---

## Part A — Appendix sample questions

### 1. The sample site

| Question | Answer |
| --- | --- |
| What is this? | It is a sample web page served by a web server at `eduwaker.top` under the `/sample/` path. The browser sends an HTTP `GET /sample/` request; the server returns an HTML document (status `200 OK`) that the browser parses and renders. |
| What is the root path of it? | `/` — the top of the website's domain (`https://eduwaker.top/`). `/sample/` is a sub-path of that root. |
| It shows "404 Not Found". What is 404? | HTTP status code meaning **Not Found**: the server was reached, but no resource exists at the requested path. It is a client error (4xx). In StayDirect, unknown API routes also return 404 JSON: `{ "error": { "code": "NOT_FOUND", "message": "API endpoint not found." } }`. |

### 2. HTML / CSS questions (general)

- **Where to write "hello" so it shows on the page?** Inside `<body>`, e.g. `<p>hello</p>`. Content inside `<head>` (like `<title>`) is not shown in the page body.
- **Point a tag to me:** tags are the markup between angle brackets, e.g. `<p>` (opening tag), `</p>` (closing tag), `<img src="..." />` (self-closing).
- **File type: HTML, CSS or JS?** If it contains `<html>`, `<head>`, `<body>`, `<p>` etc. → **HTML**. CSS has selectors and `property: value;` rules; JS has `let/const/function` statements.
- **Is this file styled by CSS?** Yes if it links a stylesheet (`<link rel="stylesheet" href="style.css">`), contains a `<style>` block, or uses `style="..."` attributes. In StayDirect, all styling comes from `client/src/styles.css`.
- **What happens if I change the text in `<title>`?** Only the **browser tab / window title** (and the default bookmark name) changes — the visible page content does not change.
- **Style "love" red and larger:**

```html
<!-- Option 1: wrap it in a tag and style the tag -->
<p>I <span class="love">love</span> coding.</p>
<style>
  .love { color: red; font-size: 2em; }
</style>

<!-- Option 2: inline style -->
<span style="color: red; font-size: 32px;">love</span>
```

- **Block element with id "stu2", class "student", text "Jack":**

```html
<div id="stu2" class="student">Jack</div>
```

(`<p>` also works; `<div>` and `<p>` are block-level elements.)

- **Style the element with id "student" blue:**

```css
#student { color: blue; }
```

`#` selects an **id**, `.` selects a **class**.

### 3. Images and links (file structure questions)

Assume `index.html` is in the site root and the other pages/images are in sub-folders — always write the path **relative to the HTML file that contains the tag**:

```html
<!-- linguine.html (same folder as the images folder) -->
<img src="images/spoon.gif" alt="Spoon" />

<!-- index.html (root) -->
<img src="images/jenskitchen.gif" alt="Jen's Kitchen" />

<!-- link from the home page to couscous.html -->
<a href="couscous.html">Couscous recipe</a>

<!-- link from couscous.html back to the home page -->
<a href="index.html">Back to home</a>
```

Key points: `<img>` uses `src`, links use `<a href="...">text</a>`; `../` goes up one folder; `index.html` is the default home page file name.

### 4. What is SVG? How is it different from JPG?

- **SVG (Scalable Vector Graphics)** describes images as **vector shapes** (XML text: paths, circles, fills). It scales to any size without losing quality, stays sharp on high-resolution screens, and file size is usually small for simple graphics.
- **JPG/JPEG** is a **raster (bitmap)** format made of pixels with lossy compression; great for photographs, but zooming in shows pixelation and transparency is not supported.
- StayDirect uses inline SVG for its logo, icons and generated property cover art (crisp at any size, no external image downloads); SVG also needs no separate image files.

### 5. Form to collect a user's name and password

```html
<form action="/login" method="post">
  <label for="username">Name</label>
  <input id="username" type="text" name="username" required />

  <label for="password">Password</label>
  <input id="password" type="password" name="password" required />

  <button type="submit">Sign in</button>
</form>
```

`type="password"` masks the characters. In StayDirect the real form is in `client/src/views/AuthView.vue` (ids `#au-name`, `#au-email`, `#au-pass`), submitted with `@submit.prevent="submit"`.

### 6. Multiple-choice question with answers to select from

```html
<p>Which layer stores the data?</p>
<label><input type="radio" name="q1" value="frontend" /> Frontend</label>
<label><input type="radio" name="q1" value="api" /> REST API</label>
<label><input type="radio" name="q1" value="database" /> SQLite database</label>
```

Radio buttons with the **same `name`** allow only one selection.

### 7. Question with checkboxes

```html
<p>Which have you used?</p>
<label><input type="checkbox" name="skills" value="vue" /> Vue 3</label>
<label><input type="checkbox" name="skills" value="express" /> Express</label>
<label><input type="checkbox" name="skills" value="sqlite" /> SQLite</label>
```

Checkboxes allow multiple selections; each checked box sends its `value`.

### 8. JavaScript file that declares and assigns the string "123"

```js
// app.js
const code = "123"; // a string (text), not the number 123
console.log(code);
```

To run it in a page: `<script src="app.js"></script>`. Without quotes (`const code = 123;`) it would be a number.

### 9. Explain the codes in a JS file

Typical things to point out:
- `const` / `let` — declare variables (`const` cannot be reassigned).
- `function name(args) { ... }` or arrow functions `const f = (x) => x * 2` — reusable blocks.
- `document.querySelector('#id')` — select an element from the DOM; `.textContent`, `.addEventListener('click', ...)` — change it / react to events.
- `async` / `await` + `fetch('/api/...')` — send HTTP requests and wait for JSON.
- `if / else`, `for`, array methods (`map`, `filter`) — logic and data shaping.

In StayDirect, `client/src/api.js` is a compact example: it adds the Bearer token, calls `fetch`, parses JSON and throws `ApiError` on failure.

### 10. Edit the project and push it to the cloud repository

```bash
git status                      # see changed files
git add .                       # stage changes
git commit -m "Describe change"
git push origin main            # push to Gitee/GitHub
```

For a new repository: `git remote add origin https://gitee.com/<user>/<repo>.git`, then `git push -u origin main --tags`. For a tagged submission version: `git tag v1.0.0-assessment && git push origin v1.0.0-assessment`.

### 11. Show chats on the progress of the final web app development

The requirements prompt and the follow-up prompt that changed the theme are saved in `docs/REQUIREMENTS_PROMPT.md`; the build conversation history is in the WorkBuddy session used to create the project.

### 12. How does a user action / data travel from one place to another?

Trace of clicking **Pay … & reserve** on a property page:

1. `client/src/components/BookingWidget.vue` — `submit()` runs `validate()` (dates, guests, coupon minimum spend, and the payment fields for the chosen gateway), then calls `bookings.create({ propertyId, checkIn, checkOut, guests, couponCode, payment })`.
2. `client/src/stores/bookings.js` — `create()` calls `api('/bookings', { method: 'POST', body })`.
3. `client/src/api.js` — `api()` adds `Authorization: Bearer <token>` and sends `fetch('/api/bookings', ...)`. (In dev, Vite proxies `/api` to `localhost:4000`.)
4. `server/src/app.js` — `express.json()` parses the body, then routes `/api/bookings` to `routes/bookings.routes.js`.
5. `server/src/auth.js` — `requireAuth` verifies the HMAC token and loads the user.
6. `routes/bookings.routes.js` — validates input (`validateStayRange`), loads the property, checks status/ownership/capacity, **validates the payment** (`validatePayment` in `payments.js` → gateway, masked method label, `SD-…` reference), **validates the coupon** (`couponValidity` / `couponDiscountCents` in `rewards.js`), computes nights, gross, discount, subtotal, 3% commission and payout, snapshots the **local currency + FX rate**, then inside a `db.transaction` checks overlaps (`findOverlappingBooking`, `findOverlappingBlock`), inserts the booking (status `confirmed`, `payment_status='paid'`), inserts the `payments` row, marks the coupon `used`, adds coins + awards (`addCoins`, `evaluateAwards`) and queues the confirmation emails (`queueBookingConfirmedEmails` → `emails` table).
7. `server/src/db.js` → `better-sqlite3` executes the prepared statements in `server/data/staydirect.db`.
8. The server responds `201 { booking, payment, emails, coinsEarned, newAwards }`; `api.js` returns JSON → the store returns it → `BookingWidget` sets `result.value` → Vue re-renders the confirmation card with the receipt, local-currency breakdown, coins and email preview.
9. Visiting *My trips* calls `GET /api/bookings/me` → `SELECT ... JOIN properties, users WHERE guest_id = ?` → cards rendered by `TripsView.vue`; the **Inbox** tab calls `GET /api/emails`.

### 13. Show the database in the back end

```bash
cd server
sqlite3 data/staydirect.db ".tables"
# address_formats     countries           landmarks           schema_migrations
# admin2              coupons             location_requests   sessions
# blocked_dates       emails              nationalities       tax_rules
# bookings            exchange_rates      payments            user_awards
# cities              geo_imports         properties          user_nationalities
# coin_transactions   country_regulations reviews             users
# (25 tables in total; run `sqlite3 data/staydirect.db ".tables"` to see the live list)

# The original 10 business tables, now with location columns on users and properties
sqlite3 -header -column data/staydirect.db "SELECT id, name, type, country_code, region_id, district_id, city_id, city, postal_code, latitude, longitude, suggested_grade, grade, status FROM properties;"
sqlite3 -header -column data/staydirect.db "SELECT id, name, role, residence_country_code, residence_region_id, residence_city_id, residence_city FROM users;"
sqlite3 -header -column data/staydirect.db "SELECT u.email, n.name AS nationality, n.kind FROM user_nationalities un JOIN users u ON u.id = un.user_id JOIN nationalities n ON n.id = un.nationality_id ORDER BY u.id, n.name;"
sqlite3 -header -column data/staydirect.db "SELECT id, property_id, check_in, check_out, subtotal, discount_amount, currency, payment_method, commission_amount, payout_amount, status FROM bookings;"

# The new geography tables (250 countries, 254 nationalities, 3 803 regions, 47 802 districts, 70 271 cities)
sqlite3 -header -column data/staydirect.db "SELECT code, name, region, currency_code, capital, (SELECT COUNT(*) FROM admin1 a WHERE a.country_code = countries.code) AS regions FROM countries WHERE code IN ('KE','SG','MA');"
sqlite3 -header -column data/staydirect.db "SELECT a.id, a.name, c.name AS country FROM admin1 a JOIN countries c ON c.code = a.country_code WHERE c.code = 'KE';"
sqlite3 -header -column data/staydirect.db "SELECT id, name, admin1_id, latitude, longitude, population, source FROM cities WHERE search_name LIKE 'nairobi%' ORDER BY population DESC LIMIT 5;"
sqlite3 -header -column data/staydirect.db "SELECT id, code, name, kind FROM nationalities WHERE kind = 'status' ORDER BY id;"
sqlite3 -header -column data/staydirect.db "SELECT id, country_code, region_name, city_name, latitude, longitude, status, user_id, created_city_id FROM location_requests;"
sqlite3 -header -column data/staydirect.db "SELECT id, dataset, licence, attribution, imported_at FROM geo_imports;"
```

Schema: `server/src/schema.sql` (fresh databases) → `server/src/migrations/` (four non-destructive upgrades: `001_geo_schema.sql`, `002_geo_columns.js`, `003_international.js`, `004_session_revocation.js`, tracked by `id` in `schema_migrations`) → `server/src/geo/import.js` (imports the bundled TSVs into the geo tables on first start and backfills legacy `city` text) → `server/src/intl/data.js` / `currencies.js` / `taxes.js` / `landmarks.js` (currencies, address formats, tax rules, regulations, landmarks). Initial data: `server/src/seed.js`; connection: `server/src/db.js`. Full data notes: [`GEO_DATA.md`](GEO_DATA.md).

### 14. Explain files and codes / use of a file in the project

| File | Purpose |
| --- | --- |
| `server/src/index.js` | Entry point: opens DB, starts Express on port 4000 |
| `server/src/app.js` | Builds the Express app, mounts `/api/*` routers, serves `client/dist`, central error handler |
| `server/src/config.js` | Port, DB path, **commission rate 0.03**, token secret/TTL |
| `server/src/constants.js` | Stay types (`abode`, `villa`, `casa`, `inn`), partner types (`abode`, `inn`), allowed types per partner, grade scale 1–5 |
| `server/src/schema.sql` | Tables, CHECK constraints, foreign keys, indexes — includes the geo tables (`countries`, `admin1`, `admin2`, `cities`, `nationalities`) and the new location columns |
| `server/src/db.js` | Opens SQLite (WAL, foreign keys), runs `schema.sql`, `runMigrations(db)`, `ensureGeoData(db)` and the international reference-data seeders (`ensureExchangeRates`, `ensureIntlData`, `ensureTaxData`, `ensureLandmarkData`); registers the `geo_distance_km()` SQL function |
| `server/src/migrate.js` | Non-destructive migrations: runs `migrations/*.sql` and `migrations/*.js` in order, records each by `id` in `schema_migrations (id, applied_at)`, `migrationStatus(db)` |
| `server/src/migrations/001_geo_schema.sql` | `CREATE TABLE/INDEX IF NOT EXISTS` for the five geo reference tables |
| `server/src/migrations/002_geo_columns.js` | JS migration: `ALTER TABLE users ADD COLUMN …` / `ALTER TABLE properties ADD COLUMN …` guarded by `PRAGMA table_info`, then `idx_properties_country/region/district/city_id/latlng` |
| `server/src/migrations/003_international.js` | Rebuilds `payments` with currency/rate/amount columns; adds `exchange_rates`, `address_formats`, `tax_rules`, `country_regulations`, `landmarks` |
| `server/src/migrations/004_session_revocation.js` (v9) | Adds `users.token_version` (default 0), `users.password_changed_at`, and the `sessions` audit table (`event IN ('login','register','logout','password_change')`) |
| `server/src/geo/import.js` | `importBundledGeo(db, {force})` (reads `server/data/geo/*.tsv[.gz]`), `backfillLegacyGeo(db)` (fills `country_code`/geo ids from the legacy `city` text), `ensureGeoData(db)`, `geoCounts(db)` |
| `server/src/geo/service.js` | Geo lookups & validation: `resolvePropertyLocation`, `parseResidenceInput`, `parseNationalityInput`, `setUserNationalities`, `nationalitiesForUser`, `residenceForUser`, `describeGeo`, `serializeLocationRequest` |
| `server/src/geo/normalize.js` | `foldAscii`, `searchKey` (lowercase, accent-free), `cleanText`, `CITY_ALIASES` / `canonicalCityName`, `parseLatLng`, `haversineKm` |
| `server/scripts/update-geo-data.js` | `npm run geo:update` — downloads GeoNames + mledoze/countries, cleans and writes `server/data/geo/*.tsv[.gz]` + `meta.json` |
| `server/scripts/import-geo.js` | `npm run geo:import` (`-- --force` to re-import) — CLI wrapper around `importBundledGeo` |
| `server/src/auth.js` | `hashPassword` / `verifyPassword` (scrypt N=32768, r=8, p=3, 64-byte key, `scrypt$N$r$p$salt$hash`, legacy `salt:hash` re-hash), `signToken` / `verifyToken` (HMAC-SHA256, 7-day TTL, `tv` token version check), `requireAuth`, `requireRole`, `optionalAuth` |
| `server/src/availability.js` | `findOverlappingBooking`, `findOverlappingBlock`, `getUnavailableRanges`, `settlePastBookings`, `syncStayStatus` (two-sided check-in/out) |
| `server/src/money.js` (v9) | One rounding policy: `decimalsFor`, `toMinorUnits`, `fromMinorUnits`, `convertCents`, `lineMinor`, `commissionOf(subtotalCents, 300)` |
| `server/src/analytics.js` (v9) | `computeKpis(db, { from, to })` — GMV, eligible commission, reservations by status, averages, length of stay, cancellation rate, occupancy, destinations, top properties, 12-month trend; `ELIGIBLE_STATUSES = ['confirmed','checked_in','completed']` |
| `server/src/receipt.js` (v9) | `renderReceiptHtml(booking, { guest, property })` — standalone A4 HTML receipt built only from booking snapshots; `formatMoney` |
| `server/src/geo/search.js` (v9) | `editDistance` (optimal string alignment), `similarity`, `suggestDestinations`, `resolveDestinations` — tolerant search across country, region, district, city and property name |
| `server/src/intl/*.js` | `currencies.js` (FX snapshot, `ensureExchangeRates`, `rateFor`, `currencyForCountry`), `data.js` (`ensureIntlData`), `phone.js` (`parsePhone`, `formatPhone`, `listPhoneCodes`), `address.js` (55 formats, `validatePostalCode`, `formatAddressLine`), `taxes.js` (`computeTaxes`, 54 rules, 20 regulations), `landmarks.js` (112 landmarks, `distancesForProperty`, `travelEstimate`), `recommendations.js`, `locales.js` |
| `server/src/currencies.js` | Currencies + FX rates, `currencyMeta()`, `CITY_INFO`/`cityInfo()` (legacy fallback when a listing has no country) |
| `server/src/payments.js` | `PAYMENT_GATEWAYS` (**22** sandbox methods), `publicGateways()`, `methodsForCountry()`, `validatePayment(payment)` (Card/mada Luhn/expiry/CVV, mobile money phone, wallets e-mail, SEPA IBAN, iDEAL bank, UPI VPA, Pix key, PayNow phone …), masking, `SD-…` references, refunds |
| `server/src/rewards.js` | `COIN_VALUE_CNY = 0.1`, `coinsForBooking()`, `REDEEM_TIERS`, `AWARDS`, `addCoins()`, `reverseBookingCoins()`, `issueCoupon()`, `couponDiscountCents()`, `couponValidity()`, `evaluateAwards()` |
| `server/src/mailer.js` | Email outbox: `queueEmail()` and builders for confirmation, host notice, cancellation, review request, review emails, welcome |
| `server/src/utils.js` | `ApiError`, money (yuan ↔ cents), date validation, row serializers (user, property with country/region/district/city/postal/coords/currency, booking, review, coupon, email) |
| `server/src/routes/*.js` | REST endpoints grouped by area: auth, properties, bookings, partner, rewards, emails, admin, geo, **intl**, **recommendations** — **64 route handlers across 10 routers**, plus `GET /api/config` and `GET /api/health` in `app.js` (full list in [`ARCHITECTURE.md`](ARCHITECTURE.md) §5) |
| `server/src/routes/bookings.routes.js` | `POST /`, `GET /me`, **`GET /:id/receipt`** (v9), `POST /:id/check-in`, `/:id/check-out`, `/:id/cancel`, `/:id/review` |
| `server/src/routes/admin.routes.js` | `GET /properties`, `POST /properties/:id/approve`, `…/grade`, `…/reject`, **`GET /analytics`** (v9), `GET /stats`, location-request review (3 endpoints) |
| `server/src/routes/intl.routes.js` | `GET /currencies`, `/currencies/:code`, `/phone-codes`, `/phone/validate`, `/address-formats`, `/address-format/:country`, `/address/validate-postal`, `/locales`, `/taxes`, `/payment-methods`, `/landmarks`, `/summary`, `/locale/:code` |
| `server/src/routes/geo.routes.js` | `GET /countries`, `/countries/:code`, `/countries/:code/regions`, `/regions/:id/districts`, **`/destinations`** (v9), `/cities`, `/nationalities`, `/describe`, `POST /location-requests` |
| `server/src/routes/geo.routes.js` | `GET /countries`, `/countries/:code`, `/countries/:code/regions`, `/regions/:id/districts`, `/cities`, `/nationalities`, `/describe`, `POST /location-requests` — all paginated + `q` autocomplete |
| `server/src/seed.js` | Demo data: 5 accounts (admin, abode host, inn partner, 2 guests — e.g. `alex@guest.test / Guest123!`), 9 seeded listings in 5 countries (7 approved, 2 pending)/regions with geo ids, photos, grades, bookings in several states, payments, e-mails, reviews, coupons, awards, location requests |
| `server/data/geo/` | Bundled dataset: `countries.tsv` (250), `nationalities.tsv` (254), `admin1.tsv` (3 803), `admin2.tsv` (47 802), `cities.tsv.gz` (70 271), `meta.json` — see [`GEO_DATA.md`](GEO_DATA.md) |
| `server/tests/api.test.js` | Tests 1–28: API groups incl. geo and international features (`npm test`) |
| `server/tests/migrations.test.js` | Tests 29–30: legacy DB upgraded non-destructively with geo columns + backfill; migrations and geo import are idempotent |
| `server/tests/v9.test.js` (v9) | Tests 31–42: money policy, scrypt + logout revocation, roles, setup flow, date/capacity rules, authoritative amounts, currency snapshot, receipt, tolerant search, `q=` filter, analytics KPIs, migration 004 |
| `e2e/run.mjs`, `e2e/screenshots.mjs` (v9) | Playwright runner — 12 browser journeys on an isolated DB (`cd e2e && npm test`) and preliminary screenshot capture into `docs/screenshots-v9/` |
| `server/scripts/update-fx-rates.js` | `npm run fx:update` — refreshes `server/data/intl/exchange-rates.json` from open.er-api.com (indicative) |
| `client/src/main.js` | Creates Vue app, installs Pinia and router |
| `client/src/router.js` | Routes and navigation guards (login + role checks), incl. `/rewards`, `/profile` |
| `client/src/api.js` | fetch wrapper, token header, `ApiError` |
| `client/src/constants.js` | Client-side stay types, partner labels, grade names, badge classes, payment gateways, `couponValueLabel()` |
| `client/src/format.js` | `money(value, currency, rate)`, **`minorUnits` / `moneyMinor` / `lineMinor`** (v9, mirrors `server/src/money.js`), `moneyDisplay`, `moneyPair`, `moneyBooking`, `coins()`, dates, status/email labels |
| `client/src/i18n/index.js` (v9) | 4 locales en/fr/sw/ar, **231 keys each**, `t()`, `translate()`, `setLocale()`, `coverageReport()`, `reportMissingKey()`, RTL via `applyDocument()` |
| `client/src/data/cities.js` | Legacy helper list — popular-city chips / fallback hints only; the real location data now comes from the API (`/api/geo`) |
| `client/src/data/currencies.js` | Currencies + FX rates (mirrors `server/src/currencies.js`) |
| `client/src/stores/*.js` | Pinia stores: auth, properties, bookings, partner, admin, rewards, emails, geo, **intl** (9 stores) |
| `client/src/views/*.vue` | Pages: Home, Hosts, Explore, Property, Auth, Trips, Rewards, Profile, Partner, Admin (**Business intelligence** panel `data-testid="bi-panel"` with date filter + geo coverage, provenance, location requests) — 10 views |
| `client/src/components/*.vue` | **18** components: BrandLogo, GradeBadge, NavBar (account menu with reward redemption, skip link, mobile toggle), PropertyCard, PropertyCover, StayRail, BookingWidget, PropertyForm, BlocksModal, GeoSearchSelect, GeoPicker, NationalityPicker, LocationRequestModal, **PhoneInput**, **LocalTime**, **BookingReceipt** (v9), **CurrencySwitcher** (v9), **LanguageSwitcher** (v9) — see [`ARCHITECTURE.md`](ARCHITECTURE.md) §6tyPicker** (multi-select + statuses), **LocationRequestModal** — 13 components |
| `client/public/stays/*.jpg` | 28 stay photos (2–3 per seeded stay) + 4 built-in fallback covers — free-licensed, credits in `docs/PHOTO_CREDITS.md` |
| `client/src/styles.css` | Whole design system (CSS variables, cards, buttons, payments, rewards, rails/gallery/photo editor, geo pickers/combobox, admin geo, responsive) |

---

## Part B — Project-specific questions

**Q: Why is the home page a guest booking view while the 3% pitch is on `/hosts`?**
Guests are the primary audience of the marketplace — the home page shows what a traveler sees while booking: a search card, a live booking preview of a real stay (dates, guests, nights × rate, cleaning fee, "Guest service fee 0", total on the Reserve button — all in the stay's local currency), clickable stay-type cards that jump to a filtered Explore list, featured stays and the booking steps. The host pitch (payout receipt, 3% / ¥0 / 97% stats, how hosting works, earnings calculator) lives on its own `/hosts` route (`HostsView.vue`), linked from the navbar, footer and a compact CTA at the bottom of the home page.

**Q: How does the home page's Reserve button pre-fill the booking form?**
`HomeView` computes `previewLink = { name: 'property', params: { id }, query: { checkIn, checkOut, guests } }`. `BookingWidget.vue` reads `route.query` in `initialForm()` and validates it (`DATE_RE`, check-in not in the past, check-out after check-in, guests within `maxGuests`) before seeding its reactive `form`, and re-applies it when the property id changes — so an invalid or stale link falls back to empty dates instead of breaking the form.

**Q: Where is the 3% commission implemented?**
`server/src/config.js` defines `commissionRate: 0.03` (override with the `COMMISSION_RATE` environment variable). In `routes/bookings.routes.js` when a booking is created (v9): `subtotalCents = price_per_night * nights + cleaning_fee − couponDiscount`, `commissionCents = commissionOf(subtotalCents, 300)` from `server/src/money.js` (integer arithmetic `Math.round(subtotalCents * 300 / 10000)`), `payoutCents = subtotalCents - commissionCents`. Taxes are added **after** the subtotal and are **not** commissionable (the commission base is the host subtotal only). All values plus the rate are snapshotted on the booking row; the client never sends amounts — the server ignores them (`server/tests/v9.test.js` test 36). Partner/admin stats sum `commission_amount` and `payout_amount` only for `status IN ('confirmed','checked_in','completed')`, so cancelled bookings contribute nothing.

**Q: Why store money in cents (integers)?**
Floating point cannot represent decimals like 0.1 exactly; `0.03 * 1600` style math can drift. Integer CNY cents + `Math.round` gives exact results. v9 centralises the policy in `server/src/money.js` (`toMinorUnits`, `lineMinor`, `convertCents`, `commissionOf`, `decimalsFor`) and mirrors it in `client/src/format.js` (`minorUnits`, `moneyMinor`, `lineMinor`). Each converted line is rounded once to the target currency's minor unit (2 decimals, or **0** for KES, NGN, JPY …) and totals are sums of already-rounded lines: MAD 1,680 → 2,583.24; × 3 nights → **7,749.72** (naive floats give 7,749.71 — kept as regression test 31). The API converts cents → yuan with `toYuan()` only for display.

**Q: How do you prevent double bookings?**
A stay occupies the half-open range `[checkIn, checkOut)` (the check-out day is free for the next check-in). Before inserting, the server looks for a confirmed booking on the same property where `check_in < newCheckOut AND check_out > newCheckIn` (and the same for `blocked_dates`). The check and the insert run inside one `better-sqlite3` transaction (`db.transaction(...)`), and SQLite serialises writes, so two simultaneous requests cannot both succeed. The second one receives `409 DATES_UNAVAILABLE`.

**Q: How does login work without a session database?**
`POST /api/auth/login` checks the password with `verifyPassword()` (`server/src/auth.js`): scrypt with N=32768, r=8, p=3, 64-byte key, per-user 16-byte salt, stored as `scrypt$N$r$p$salt$hash` and compared with `crypto.timingSafeEqual` (legacy `salt:hash` hashes are re-hashed on next login). It then signs a token: `base64url(JSON payload).base64url(HMAC-SHA256(payload, secret))`; payload `{ sub, role, iat, exp, tv }`, TTL 7 days (`config.tokenTtlHours = 168`). Every protected request sends `Authorization: Bearer <token>`; `requireAuth` recomputes the HMAC, checks expiry, checks `payload.tv === users.token_version` and `iat >= password_changed_at`, then loads the fresh user row. `requireRole(...)` checks the role. **v9 added server-side revocation:** `POST /api/auth/logout` increments `users.token_version` and `POST /api/auth/password` changes the hash and increments it too (migration `004_session_revocation.js`, unit test 32), so every earlier token is rejected with 401; the `sessions` table is an audit log of login / register / logout / password_change events.

**Q: Why does a booking become "completed" by itself?**
`settlePastBookings()` runs at the start of booking/partner/admin handlers: any stay with `status IN ('confirmed','checked_in') AND check_out < today` becomes `completed` and its feedback-request email is queued once. On the check-out day itself the booking stays active so the guest and host can press *Confirm check-out* (both confirming also completes it). So past stays move on automatically without a cron job, and guests can only cancel before check-in day.

**Q: Where is Pinia used and why?**
Nine stores: `auth` (session/user, persists token), `intl` (166 currencies + FX rates, locales, phone codes, address formats, payment methods, `displayCurrency` persisted in `localStorage['staydirect_display_currency']`, `applyUserPreferences()`), `properties` (search results, pagination state `page/pages/hasMore/lastFilters`, `loadMore()`, detail, unavailable ranges, reviews), `bookings` (my trips, create, cancel, check-in, check-out, review), `partner` (summary, listings, bookings, blocks, check-in/out), `admin` (stats incl. `geo`, moderation queue, location requests + approve/reject), `rewards` (coin balance, coupons, awards, redeem), `emails` (inbox, unread count, mark read) and **`geo`** (cached reference data: countries, country details, regions, districts, cities, nationalities, `describe()`; per-query cache + in-flight de-duplication so typing in several pickers never fires duplicate requests). Stores hold shared server state and actions that call the API, so components stay thin and pages stay in sync after mutations (e.g. cancelling updates the list, restores the coupon and reverses coins; the header coin chip reads the rewards store; every picker on a page reads the same `geo` cache).

**Q: How are routes protected in the frontend?**
`client/src/router.js` `beforeEach`: `await auth.init()` restores the session from the token, then checks `meta.requiresAuth` (redirect to `/auth?redirect=...`) and `meta.role` (`partner` for `/partner`, `admin` for `/admin`). The server enforces the same rules independently — the frontend guard is only UX.

**Q: What is the difference between 400, 401, 403, 404 and 409 in this app?**
400 validation error with `fields`; 401 missing/invalid token or wrong login; 403 logged in but wrong role/not the owner (e.g. booking your own listing); 404 resource not found; 409 business conflict (dates unavailable, invalid status transition, listing has active bookings, duplicate email).

**Q: How does a partner's new listing become visible?**
Created with `status='pending'` → public list/detail queries filter `status='approved'` → admin calls `POST /api/admin/properties/:id/approve` (optionally with `{ grade }`) → status becomes `approved`, the official grade is stored and it appears in search. Rejected listings keep `rejection_reason`; `PUT /api/partner/properties/:id` sets a rejected listing back to `pending`.

**Q: What is the difference between Abode, Villa, Casa and Inn?**
They are the four stay types stored in `properties.type`. **Abode** is a home (house, flat, apartment), **Villa** is a luxurious home, **Casa** is a distinct home-style stay added to tell it apart from an Abode or Villa, and **Inn** is a hotel/guesthouse. Partner accounts are **Abode hosts** (`partner_type = 'abode'`), who may list Abode, Villa or Casa, and **Inn partners** (`partner_type = 'inn'`), who may only list Inn. `PARTNER_TYPE_TYPES` in `constants.js` (server) and `PARTNER_TYPE_TYPES` in `client/src/constants.js` define the mapping, and `validatePropertyInput` enforces it on create and edit.

**Q: How does grading work? Why can't hosts grade their own house?**
Grading is deliberately a platform decision so the badge means something to guests. Each listing has two columns: `suggested_grade` (optional 1–5, written by the host from the listing form) and `grade` (official 1–5, `NULL` until an admin assigns it). `validatePropertyInput` rejects any partner request that includes `grade` with `400` and a field error telling the host to suggest a grade instead, and the partner `INSERT`/`UPDATE` statements never touch the `grade` column. Admins set it in `POST /api/admin/properties/:id/approve` (body `{ grade }`) or later with `POST /api/admin/properties/:id/grade` (body `{ grade: 1-5 | null }`), both protected by `requireRole('admin')`. The public detail page and cards show only the official grade (or "Not yet graded"), never the suggestion.

**Q: How are locations stored now that the 54 African cities were replaced by a global system?**
The hard-coded `<select>` lists are gone from the forms. Locations are relational rows in SQLite, imported from bundled GeoNames + mledoze/countries data: `countries` (250 ISO 3166-1 entries, with `region`, `currency_code`, `capital`, `search_name`), `admin1` (3 803 states/provinces/regions), `admin2` (47 802 districts/counties), `cities` (70 271 cities with population > 5 000, latitude/longitude, `search_name`) and `nationalities` (254: one per country plus `STATELESS`, `REFUGEE`, `ASYLUM_SEEKER`, `PREFER_NOT_TO_SAY`). `properties` stores `country_code`, `region_id`, `district_id`, `city_id`, the legacy `city` name (kept in sync for display and old links), `address`, `postal_code`, `latitude`, `longitude`; `users` stores `residence_country_code`, `residence_region_id`, `residence_city_id`, `residence_city`; multiple citizenships live in `user_nationalities (user_id, nationality_id)`. `client/src/data/cities.js` still exists but only supplies the "Popular cities" chips on the home page (`FEATURED_AFRICAN_CITIES`). See [`GEO_DATA.md`](GEO_DATA.md) for the full schema and datasets.

**Q: Why can't an Abode host create an Inn listing?**
`validatePropertyInput(body, req.user.partner_type)` looks up `PARTNER_TYPE_TYPES[partnerType]`; an Abode host gets `['abode','villa','casa']` and an Inn partner gets `['inn']`. A type outside that list returns a field error on `type`. The listing form only offers the allowed types for the signed-in account.

**Q: How do the integrated payment gateways work?**
`server/src/payments.js` lists **22 sandbox gateways** in `PAYMENT_GATEWAYS`: card (Visa/Mastercard/Amex/UnionPay), Apple Pay, Google Pay, PayPal, M-Pesa, MTN MoMo, Airtel Money, Orange Money, SEPA bank transfer (IBAN), iDEAL (10 banks in `IDEAL_BANKS`), Bancontact, BLIK, Klarna, UPI, Alipay, WeChat Pay, PayNow, Pix, Boleto, Mercado Pago, mada and Fawry — each with `group`, `countries` (`'global'` or a list) and `fields`. `methodsForCountry(code)` filters them for the stay's country (`GET /api/intl/payment-methods`). `POST /api/bookings` requires a `payment` object and calls `validatePayment(payment)`, which checks per gateway: cardholder name (≥ 2 chars), card number 13–19 digits **and Luhn-valid** (`luhnValid`), expiry `MM/YY` not in the past, CVV 3–4 digits; mobile money phone 9–15 digits; wallet e-mail; SEPA account holder + IBAN pattern; iDEAL bank; UPI ID `name@bank`; Pix key; PayNow 8-digit phone. It returns `{ gateway, methodLabel, details, reference }`: the label is masked (`Visa •••• 4242`, `M-Pesa ••• 482`, `SEPA •••• 3000`, `UPI • ab•••@bank`) and the reference is `SD-CARD-…`, `SD-MPESA-…`, `SD-SEPA-…` etc. Raw card numbers, CVV, IBAN, UPI IDs and PINs are **never stored**. The booking is inserted with `payment_status='paid'` and a `payments` row (transaction currency, amount, rate) in the same transaction; the widget shows confirmation and the printable receipt. Cancelling refunds it with an `RF-…` reference and sets `payments.status='refunded'`. The adapters are sandbox only (no external call) — a real integration would replace `validatePayment()` with provider calls and webhooks.

**Q: How are prices displayed in each country's local currency?**
All listing prices are stored in base **CNY** (integer cents). The currency now comes from the stay's **country row** in the `countries` table (`currency_code`), which covers every ISO country; `server/src/currencies.js` (copied to `client/src/data/currencies.js`) holds the currency metadata `CURRENCIES` (`name`, `symbol`, `rate` = local units per 1 CNY, `decimals`) and a legacy `CITY_INFO` fallback for listings without a country. `serializeProperty` adds `country`, `countryCode`, `currency` and `currencyName`; the client's `money(value, currency, rate)` formats with `Intl.NumberFormat` (`MAD 2,335.20`, `KES 12,376`, `R 2,278.40`, `¥880.00`). Because rates are indicative, each booking **snapshots** `currency` and `fx_rate` at creation; `moneyBooking(value, booking)` always uses the snapshot, so receipts, trips, emails and host tables never drift. The platform's own commission/payout statistics stay in base CNY.

**Q: How do coins, awards and coupons work — and how do they interact with the 3% fee?**
`server/src/rewards.js`: `COIN_VALUE_CNY = 0.1` — **1 coin = CNY 0.10**. A paid booking earns `coinsForBooking(subtotalCents) = max(1, floor(subtotalCents / 1000))` — i.e. 1 coin per ¥10 the guest actually pays — recorded in `coin_transactions` and added to `users.coins`. Feedback earns `FEEDBACK_COINS = 100`. `REDEEM_TIERS` (200 coins → ¥20 off, 500 → ¥60 off, 1000 → 15% off capped at ¥200, all with a minimum spend and 90-day expiry) are exchanged through `POST /api/rewards/redeem`, which deducts the coins and calls `issueCoupon()` to create a `COINS-…` coupon. At checkout the guest picks a coupon; `couponValidity()` checks status, expiry and `min_spend`, `couponDiscountCents()` computes `min(fixed | percent × gross, max_discount, gross)`, and **the discount is subtracted before commission**: `subtotal = gross − discount`, `commission = round(subtotal × 0.03)`, `payout = subtotal − commission`. Using a coupon marks it `used`; cancelling restores it (`active`, or `expired` if its date passed) and reverses the booking's coins (capped at the current balance so it can never go negative). `evaluateAwards()` grants the six badges (First Journey, Explorer, Globetrotter, Feedback Star, Trusted Voice, Coin Collector) once each in `user_awards`. New travelers get a `WELCOME…` coupon on registration.

**Q: How does the two-sided check-in / check-out work, and why is it transparent?**
Each booking stores four timestamps: `guest_checked_in_at`, `host_checked_in_at`, `guest_checked_out_at`, `host_checked_out_at`. The guest has *Confirm check-in* / *Confirm check-out* buttons in *My trips* (`POST /api/bookings/:id/check-in|check-out`); the host has the same buttons in the host dashboard (`POST /api/partner/bookings/:id/check-in|check-out`). `syncStayStatus(db, id)` then derives the status: both check-in stamps → `checked_in`; both check-out stamps → `completed` (and queues the feedback-request email). Check-in opens on the check-in date (`today >= check_in`, otherwise `409 CHECKIN_NOT_OPEN`); check-out requires status `checked_in`; repeating a confirmation returns `409 ALREADY_CHECKED_IN` / `ALREADY_CHECKED_OUT`. `serializeBooking` returns all four timestamps to **both** sides, so the guest and the host see the same timeline in their own dashboards, and neither can cancel once either check-in stamp exists.

**Q: How are the emails implemented without an SMTP server?**
`server/src/mailer.js` writes every message into the `emails` table (`user_id`, `to_email`, `subject`, `kind`, `booking_id`, `body`, `read_at`) through `queueEmail()`. Builders compose plain-text bodies: `queueBookingConfirmedEmails()` (guest: payment receipt, price breakdown in the booking's local currency, check-in note, coins earned; host: new paid booking notice), `queueBookingCancelledEmail()` (refund reference), `queueReviewRequestEmail()` (once per completed stay), `queueReviewEmails()` (host: new feedback; guest: thanks + coins), `queueWelcomeEmail()` (welcome coupon). The booking widget previews the confirmation email, and `GET /api/emails` returns the signed-in user's inbox (`WHERE user_id = ? OR lower(to_email) = lower(?)`) with `POST /api/emails/:id/read` to mark read. Swapping in a real transport only means calling it inside `queueEmail()`.

**Q: How do reviews work?**
`POST /api/bookings/:id/review` accepts `{ rating: 1-5, comment }` only from the booking's guest, only when the stay is `completed`, and only once (`reviews.booking_id` is UNIQUE → `409 ALREADY_REVIEWED`). The comment must be 5–600 characters. The review is stored with `coins_awarded = 100`, the guest gets 100 coins and awards are re-evaluated, the host receives a "new feedback" email and the guest a "thanks" email. `GET /api/properties/:id` returns up to 20 reviews plus `rating { count, average }`, which the detail page shows as stars, an average and a review list; the guest's *Rewards* page also lists their feedback history.

**Q: How are stay photos stored, validated and displayed?**
Each listing has a `photos` column (TEXT, JSON array of image paths/URLs, default `'[]'`); `serializeProperty` parses it into `photos: string[]` for every listing response. The **first photo is the cover**. In `validatePropertyInput` (`partner.routes.js`) `photos` must be an array of at most **6** strings, each starting with `/` or `http(s)://`, max 300 characters; duplicates are removed and anything else returns `400` with `fields.photos` (so `javascript:` URLs or plain text are rejected). On `PUT`, omitting `photos` keeps the existing gallery (`values.photos === undefined ? existing.photos : values.photos`). `PropertyCover.vue` renders `<img class="cover-img" :src="photoSrc" loading="lazy">` with `photos[index]` (clamped), or a built-in per-type fallback (`/stays/fallback-abode.jpg`, `-villa`, `-casa`, `-inn`) when a listing has no photos; if the image fails to load (`@error`) it finally falls back to the inline SVG artwork, so a card is never empty. The seeded photos live in `client/public/stays/` (28 JPEGs ≤ 1280 px, free-licensed — see `docs/PHOTO_CREDITS.md`) and are attached in `seed.js` via `PROPERTY_PHOTOS`.

**Q: How does the scroll rail let a guest browse stays without opening one?**
`client/src/components/StayRail.vue` is a horizontal track (`overflow-x: auto`, `scroll-snap-type: x mandatory`, hidden scrollbar, each card `flex: 0 0 330px` with `scroll-snap-align: start`). Four ways to scroll: **arrow buttons** (`step(dir)` scrolls by one card width + gap, disabled at the ends), **mouse drag** (a `pointerdown` on the track registers window-level `pointermove`/`pointerup` listeners; only after the pointer moves more than 6 px does `moved` become true and `scrollLeft` follow the drag), **keyboard ← / →** when the track is focused, and **native touch swipe** (touch events are ignored by the drag code so the browser's own scrolling and snapping handle them). After a real drag the click that the browser fires on mouse-up is swallowed by `@click.capture` (`if (moved) { preventDefault(); stopPropagation(); }`), so finishing a drag over a card never opens that stay; a plain click (no movement) is untouched and follows the card's `RouterLink`. A hint line, a `role="list"`/`aria-label` region and a progress thumb (`scrollLeft / (scrollWidth − clientWidth)`) make the affordance obvious. The rail is used on the home page ("Featured stays"), in Explore's **Grid / Scroll view** toggle and on the property page ("More stays to consider").

**Q: Why not use `setPointerCapture` on pointerdown for the drag?**
Because pointer capture retargets the following `click` event to the capturing element (the track) instead of the card link, so a normal click would no longer open the stay. Using window-level listeners and only engaging the drag after a 6 px threshold keeps plain clicks intact. This was caught by the Playwright check "clicking a card opens that stay".

**Q: How does the property photo gallery work?**
`PropertyView.vue` keeps `activePhoto = ref(0)` and a `photos` computed array (`property.photos`, or the fallback). The hero `PropertyCover` receives `:index="activePhoto"`; `prevPhoto()` / `nextPhoto()` wrap around modulo `photos.length`; each thumbnail in `.gallery-thumbs` calls `setPhoto(i)` and gets `.active` when selected; a counter shows `activePhoto + 1 / photos.length photos`. `load()` resets `activePhoto` to 0 when the route id changes, so opening another stay from the "More stays to consider" rail starts at its first photo.

**Q: How does a host add photos to a listing?**
In `PropertyForm.vue` the **Photos** section keeps `photos = ref([...(props.property?.photos || [])])`. The host can (a) click one of the **sample photos** for the selected stay type (`SAMPLE_PHOTOS[type]` — 5 built-in images per type, toggled with `togglePhoto()`), (b) paste an image URL into `#pf-photo-url` and press *Add photo* (`addPhoto()` checks `PHOTO_URL_RE = /^(\/|https?:\/\/)/`, duplicates and the 6-photo limit), or (c) remove a photo with ✕ (`removePhoto(i)`). The first photo carries a **Cover** tag. On submit the array is sent as `photos` and the server validates it again; a typed-but-not-added URL is added automatically before saving. A listing with no photos shows "No photos yet — your listing will use the built-in *type* photo until you add your own."

**Q: Where do the photos come from and what about licences?**
They are free-licensed stock photographs from Wikimedia Commons and Openverse (CC0 / public domain, CC BY, CC BY-SA), resized to ≤ 1280 px and re-encoded as JPEG with `sips`. They are illustrative (same kind of stay and city, not the actual property). Every file is credited in `docs/PHOTO_CREDITS.md` with its original title, creator, licence and source link, which satisfies the attribution requirement of CC BY / CC BY-SA. They are plain static files served from `client/public/stays/` (Vite copies them to `dist/stays/`), and are referenced by path in the seed and in the listing form's samples.

**Q: Where does the geographical data come from, and what are the licences?**
Two open datasets, bundled in `server/data/geo/` (~5 MB) so the app works offline and on a fresh clone:

| Dataset | Files used | What it gives | Licence | Attribution |
| --- | --- | --- | --- | --- |
| **GeoNames** — <https://www.geonames.org> | `countryInfo.txt`, `admin1CodesASCII.txt`, `admin2Codes.txt`, `cities5000.zip` | 3 803 states/provinces/regions, 47 802 districts/counties, 70 271 cities (population > 5 000) with lat/lng and timezone; country centroids/calling codes | **CC BY 4.0** | "This product uses data from GeoNames (https://www.geonames.org), licensed under CC BY 4.0." |
| **mledoze/countries** — <https://github.com/mledoze/countries> | `dist/countries.json` | 250 ISO 3166-1 countries/territories: alpha-2/3, numeric, names, region/subregion, currency, capital, coordinates, English demonym → nationality, UN membership | **ODbL 1.0** | "Country, currency and nationality data derived from mledoze/countries, licensed under ODbL 1.0." |

RestCountries v3.1 was considered and rejected because it is deprecated. The attribution is shown in the product footer (`App.vue`), returned by `GET /api/config` (`geoAttribution`), displayed in the admin **Data provenance** table and stored per import in `geo_imports`; full notes are in [`GEO_DATA.md`](GEO_DATA.md).

**Q: How do you update the dataset?**
```bash
cd server
npm run geo:update     # node scripts/update-geo-data.js — downloads the raw GeoNames + mledoze files into a temp dir,
                       # unzips cities5000.zip (needs the `unzip` binary), applies cleaning rules and rewrites
                       # data/geo/*.tsv + cities.tsv.gz + meta.json (counts, source URLs, licences, retrieval date)
npm run geo:import -- --force   # reloads the TSVs into SQLite with natural-key upserts
```
`importBundledGeo` upserts by natural key — `countries.code`, `nationalities.code`, `admin1(country_code, code)`, `admin2(admin1_id, code)`, `cities.geoname_id` — so re-importing never duplicates rows and **never deletes user-submitted cities** (`source='user'`, `geoname_id NULL`); every run also appends a row to `geo_imports` with dataset, URL, licence, attribution, record count and timestamp. On a normal start `ensureGeoData(db)` imports only when the `countries` table is empty. To widen coverage, change the download from `cities5000.zip` to `cities1000.zip` (or `cities15000.zip` for a smaller file) in `update-geo-data.js` and re-run both commands.

**Q: How is nationality kept separate from country of residence?**
They are different columns and different tables. **Residence** is `users.residence_country_code / residence_region_id / residence_city_id / residence_city` (where the person lives, one place). **Nationality** is many-to-many: `user_nationalities(user_id, nationality_id)` → `nationalities(id, code, name, female_form, country_code, kind)`, where `kind` is `'national'` (250 demonyms, one per country, e.g. *Kenyan*, *Cabo Verdean*) or `'status'` (`STATELESS`, `REFUGEE`, `ASYLUM_SEEKER`, `PREFER_NOT_TO_SAY`). A user can hold up to 8 nationalities (`parseNationalityInput`), e.g. Priya Nair in the seed is Indian **and** Kenyan while living in Nairobi. The UI reflects the separation: `GeoPicker` collects residence (country → region → city), `NationalityPicker` is a separate multi-select with quick chips for the four statuses. Nationality is **optional** and collected only at registration and on `/profile` — never on listings, bookings or search.

**Q: What about countries that have no states or provinces?**
`GET /api/geo/countries/:code` returns `hasRegions: false` when `admin1` has no rows for that country; `GeoPicker` then skips the region step and shows only Country → City (and district only if one exists). 22 countries/territories have no region level in the bundled data — Antarctica, Aruba, Bouvet Island, British Indian Ocean Territory, British Virgin Islands, Christmas Island, Cocos (Keeling) Islands, Curaçao, Falkland Islands, Gibraltar, Heard Island and McDonald Islands, Niue, Norfolk Island, Pitcairn Islands, Saint Barthélemy, Saint Martin, **Singapore**, Sint Maarten, South Georgia, Turks and Caicos Islands, Vatican City and Western Sahara. The seed includes a Singapore request (Kampong Glam) that exercises this path.

**Q: How do the cascading dropdowns and autocomplete stay fast with ~70 000 cities?**
- **Server**: every list endpoint is `LIMIT/OFFSET` paginated with a hard cap (`/countries` 50 default / 300 max, `/regions` and `/districts` 50 / 300, `/cities` 20 / 50, `/nationalities` 30 / 300) and returns `{ items, total, page, limit, pages, hasMore }`. Searches run against a pre-computed, lower-cased, accent-folded `search_name` column (`searchKey()`) with `LIKE` and `ESCAPE`, backed by composite indexes (`idx_cities_country_search (country_code, search_name)`, `idx_cities_admin1_search`, `idx_cities_country_pop`, `idx_admin1_country_search`, `idx_admin2_admin1_search`, `idx_countries_search`, `idx_nationalities_search`). Cities rank **prefix matches first, then by population descending** (so "nai" returns Nairobi before Naivasha's smaller neighbours); regions/districts rank prefix first then alphabetical, and also match on contains so "city of cape town" is found by typing "cape". Results are mapped through tiny serializers — never a full table dump.
- **Client**: `GeoSearchSelect.vue` is an ARIA combobox with a **220 ms debounce**, so a word is one request; the `geo` Pinia store caches every response by query key (`countries`, `regions:KE`, `cities:KE|1553|…`) and de-duplicates in-flight requests, so reopening a dropdown or having two pickers on the same page costs nothing. "Load more results" fetches the next page and appends (de-duplicated by id). The district step is only queried when the region list comes back non-empty.

**Q: How does search by proximity work?**
`GET /api/properties?near=-1.286,36.817&radius=25&sort=distance`. The server parses `near` (`parseLatLng`, "lat,lng"), validates `radius` 1–500 km (default 50) and applies a **bounding-box pre-filter** (`p.latitude BETWEEN … AND p.longitude BETWEEN …`, using `idx_properties_latlng`) followed by an exact great-circle check through the registered SQL function `geo_distance_km(lat1, lng1, lat2, lng2)` — a Haversine with R = 6371.0088 km (`server/src/geo/normalize.js`), registered on the connection with `db.function('geo_distance_km', { deterministic: true }, …)`. With `sort=distance` the same function orders the results and `serializeProperty` adds `distanceKm` (1 decimal) so cards can show "2.3 km away". In the UI, Explore's **Distance** select uses the selected city's centre as the origin ("Within 25 km of Nairobi"), the **Use my location** button calls `navigator.geolocation.getCurrentPosition`, and the Property page's "Nearby stays" rail calls the same endpoint for 25 km around the listing. The property detail page links to `explore?near=lat,lng&radius=25&sort=distance`.

**Q: How do the non-destructive migrations work and what happened to existing records?**
Four layers, in order, every time `openDb()` runs (`server/src/db.js`):
1. `schema.sql` — `CREATE TABLE/INDEX IF NOT EXISTS`, so a fresh DB gets the complete current schema and an existing DB is untouched.
2. `runMigrations(db)` (`server/src/migrate.js`) — reads `server/src/migrations/` in filename order: `001_geo_schema.sql` (geo tables, `IF NOT EXISTS`), `002_geo_columns.js` (inspects `PRAGMA table_info(users)` / `PRAGMA table_info(properties)` and only `ALTER TABLE … ADD COLUMN` for missing ones, then creates `idx_properties_country (status, country_code)`, `idx_properties_region`, `idx_properties_district`, `idx_properties_city_id`, `idx_properties_latlng`), `003_international.js` (rebuilds `payments` with currency columns and adds `exchange_rates`, `address_formats`, `tax_rules`, `country_regulations`, `landmarks`) and **`004_session_revocation.js`** (adds `users.token_version`, `users.password_changed_at` and the `sessions` table). Each migration runs inside a transaction and is recorded by **id** in `schema_migrations (id, applied_at)` (the column is `id`, not `name`) so it never runs twice. The live DB shows 4 rows: `001_geo_schema.sql`, `002_geo_columns.js`, `003_international.js`, `004_session_revocation.js`.
3. `ensureGeoData(db)` — imports the bundled geo data if `countries` is empty, then `backfillLegacyGeo(db)` matches the legacy `properties.city` text against the imported cities (country hinted from `CITY_INFO` when known) and fills `country_code / region_id / district_id / city_id / latitude / longitude` **only `WHERE country_code IS NULL`**. Rows that cannot be matched keep their `city` text and still work through the legacy `city LIKE` filter.
4. International reference data — `ensureExchangeRates(db)`, `ensureIntlData(db)` and `ensureTaxData(db)` load the 166 currencies (indicative rates from `server/data/intl/exchange-rates.json`), 55 address formats, 54 tax rules, 20 accommodation regulations and 112 landmarks when their tables are empty.

Tests 29–30 in `server/tests/migrations.test.js` build a database with the old 10-table schema and a listing, run the upgrade, and assert the listing, its booking and the old columns are intact while the new geo columns and tables exist; reopening the DB re-runs migrations and the geo import to prove they are idempotent. Test 42 in `server/tests/v9.test.js` opens a v8-era database and asserts migration 004 added `token_version` (default 0), `password_changed_at` and the `sessions` table.

**Q: How is personal location data protected?**
- Nationality and residence are **optional** everywhere and only collected at registration and on the profile page — the listing form and booking flow never ask for them.
- `GET /api/auth/me` / `POST /api/auth/login` / `POST /api/auth/register` return `profileFor(db, user)` = the user's own fields plus their own `residence` and `nationalities`; there is **no public endpoint** that returns another user's nationality or residence. Public property listings and `GET /api/properties` payloads contain only the listing's own location, never guest data (checked by a Playwright check that the public payload contains no `nationalit|residence` key).
- The admin dashboard shows only **anonymous aggregates** — `geo.topNationalities` and `geo.topResidenceCountries` are `GROUP BY … COUNT(*)` top-8 lists with no names or emails, plus table counts. `location_requests.user_id` is exposed to admins only as a member id for follow-up.
- **Attribution/credits**: photos in `docs/PHOTO_CREDITS.md`, geo data in the footer + `GET /api/config` + admin provenance panel.

**Q: How does "suggest a missing place" work end to end?**
1. **Submit** — `GeoPicker`'s "Can't find your city or region? Suggest it" (home search, Explore filters, listing form) opens `LocationRequestModal.vue`: country (`#lr-country`), optional region/district (only when the country has regions), city name, optional latitude/longitude, note. `POST /api/geo/location-requests` is open to signed-in **and** anonymous visitors (`optionalUserId(req)` stores the user id when a valid Bearer token is present), validates the country/region relationship, names (2–80 chars), coordinate ranges and rejects a duplicate pending request for the same country + city with `409 ALREADY_REQUESTED`. The modal shows a thank-you panel.
2. **Review** — admins see the queue in the admin dashboard (tabs *Pending / Approved / Rejected / All*). **Approve…** opens a panel pre-filled from the request: the region search box auto-matches `region_name` against the country's regions (`startApprove` → `geo.loadCountry` + `geo.searchRegions`), with editable latitude/longitude and an admin note. `POST /api/admin/location-requests/:id/approve` resolves the region (body `regionId` → request `region_id` → name match), then either **links** an existing city with the same name in that country (`existed: true`) or inserts a new `cities` row with `source='user'` and `geoname_id NULL` — it becomes selectable everywhere immediately — and marks the request `approved` with `reviewed_by`, `reviewed_at`, `created_city_id`.
3. **Reject** — `POST /api/admin/location-requests/:id/reject { reason }` requires a 3–300 character reason stored in `admin_note`. Both endpoints return `409 INVALID_STATUS` if the request was already handled.

**Q: Why upgrade `better-sqlite3` to `^13.2.0`?**
The geo feature needs a custom SQL function for proximity ordering, and the bundled SQLite must be recent enough for the composite indexes and `ON CONFLICT` upserts the import relies on. `better-sqlite3` 13.2.0 ships SQLite 3.54.1 and supports Node 22 (the build machine ran Node 22.23.4; `engines: node >= 22`; `^11` would have worked but 13 is the current line and prebuilt binaries exist for Node 22 on macOS/Windows/Linux). The upgrade is source-compatible: the API (`new Database(path)`, `prepare().get/all/run`, `transaction()`, `db.function()`) is unchanged, so no existing query was rewritten. `README.md` now lists Node ≥ 22 as a prerequisite.

**Q: How are the dropdowns accessible and mobile-friendly?**
`GeoSearchSelect.vue` follows the WAI-ARIA **combobox** pattern: a labelled `role="combobox"` input with `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant` and `aria-describedby` for hints/errors; the popup is `role="listbox"` with `role="option"` items carrying `aria-selected`; keyboard **↑ / ↓** move the active option, **Enter** selects, **Esc** closes, **Tab** closes and keeps the choice; a pointerdown outside closes the popup; the active option scrolls into view. `NationalityPicker` uses chips with a labelled remove button and supports ArrowDown/Up/Enter/Escape/Backspace. On narrow screens the pickers collapse to one column (`@media (max-width: 1020px)` / `760px`), the popup is positioned absolutely under the input so it never pushes the submit button, and the Playwright run confirmed **no horizontal overflow at 390 px** and that the dropdown fits inside the viewport.

**Q: How do you test it?** (updated for v9)
`npm test --prefix server` (= `node --test tests/*.test.js`) runs **42 `node:test` tests in three files** against temporary SQLite databases (the working DB is never touched): `tests/api.test.js` tests 1–28 (registration, stay types, listing validation/approval, photos, grading, booking & 3% commission, overlap/adjacent dates, blocked dates, cancellations, partner/admin stats, payment gateways + local currency, coupons/coins/awards, two-sided check-in/out + feedback, e-mail outbox, and thirteen geo / international groups: geo reference data, geo cascade, nationality & residence, listing location, accommodation search, missing locations, multi-currency, phone codes, address formats, time zones, taxes & regulations, 22 payment methods and distances, recommendations); `tests/migrations.test.js` tests 29–30 (legacy DB upgraded non-destructively with backfill; migrations + import idempotent); `tests/v9.test.js` tests 31–42 (money rounding policy, scrypt + server-side logout revocation, role enforcement, host→admin→guest setup, date/capacity field errors, authoritative amounts with zero guest fee, immutable currency snapshot, receipt HTML access control, tolerant destination suggestions, `q=` search with availability + capacity, admin analytics KPIs and empty-window safety, migration 004). `cd e2e && npm test` (`e2e/run.mjs`, Playwright headless Chromium) runs **12 browser journeys** (J01–J11 incl. J02b) against the built client and an isolated seeded DB — register/login, destination search with typo, check-out auto-adjust, booking with sandbox card and receipt, overlapping-booking refusal, cancel + restore availability, host listing management, admin grading + BI panel, language/RTL + currency persistence, refresh persistence, server-restart persistence, and mobile 390×844 navigation + booking; every journey also fails on unexpected console/page errors. Results are archived in `docs/test-results/e2e-results.json` and summarised in [`TEST_REPORT.md`](TEST_REPORT.md). Earlier rounds also ran ad-hoc headless checks (112, 39 and 57 checks) that were not kept as a repeatable suite; v9 replaced them with the 12-journey runner.

**Q: How would you add a new field to a listing, e.g. "wifi speed"?**
Add a column in `server/src/schema.sql` **and** a new migration in `server/src/migrations/` (`003_…sql` or `.js`, guarded by `PRAGMA table_info` so it is non-destructive and idempotent — the geo columns in `002_geo_columns.js` are the template), include it in `validatePropertyInput`, the `INSERT`/`UPDATE` SQL in `routes/partner.routes.js`, `serializeProperty` in `utils.js`, the form in `PropertyForm.vue` and the detail page in `PropertyView.vue`. Re-run `npm run reset` for the demo database.

**Q: What would you improve next?** (updated after v9)
Done in v9: server-side token revocation, fuzzy/typo-tolerant destination search, printable receipts, admin business-intelligence KPIs, scrypt hardening, the account drop-down and accessibility pass. Still open: real payment gateway APIs instead of sandbox adapters, a real SMTP/e-mail provider, live FX rates with scheduled refresh, professional linguistic review and full translation of secondary screens (R7.5), display-currency conversion on the remaining partner/admin tables (R7.6), **file uploads for host photos** (today photos are URLs or built-in samples), a date picker that greys out unavailable nights, push/in-app notifications for the check-in handshake, and for geography a **map pin picker** for coordinates, a smaller-threshold city dataset (`cities1000`) or per-country downloads, and per-country region names localised beyond the English GeoNames labels.

---

## Part C — v9 questions (Q42–Q71)

These are the questions a marker is most likely to ask about the v9 additions. Each answer names the real file or function; nothing here is aspirational.

**Q: What changed in v9?**
A technical-completion and academic-readiness pass. Features: server-authoritative money with integer minor units and currency-specific decimals (`money.js`, `format.js`), immutable currency/FX snapshots on every booking, a typo-tolerant destination search (`geo/search.js`), a printable A4 receipt (`receipt.js`, `BookingReceipt.vue`), admin business-intelligence KPIs with a date filter and zero-safe empty states (`analytics.js`, `AdminView.vue`), scrypt password hashing with `needsRehash`, server-side token revocation (`token_version`, migration 004, `sessions` audit table), a 231-key × 4-language dictionary with RTL support, a proper account drop-down (Escape, focus return, outside click), a skip link and mobile nav. Tests grew to 42 `node:test` cases plus 12 repeatable Playwright journeys. Six new docs (ARCHITECTURE, DATABASE, INTERNATIONAL, TEST_REPORT, ASSESSMENT_MATRIX, V9_CHECKLIST) joined the refresh of the existing ones.

**Q: Why store money in integer minor units instead of floats?**
Binary floating point cannot represent 0.1 exactly; repeated multiplication drifts and two servers can round differently. `money.js` keeps the booking subtotal in **CNY cents** (integers) and converts once: `toMinorUnits(cents, rate, decimals) = Math.round((cents / 100) * rate * 10^decimals)`; `fromMinorUnits` reverses it for display; `commissionOf(subtotalCents, rateBp = 300)` returns `Math.round(subtotalCents * rateBp / 10000)` — integer maths, no float in the path. The client mirrors the same formulas in `format.js` so what is shown equals what is charged.

**Q: Walk me through the MAD example.**
Test 31 in `v9.test.js` fixes it (`toMinorUnits`): a 1,680.00 CNY subtotal at MAD rate 1.53764 → 1,680 × 1.53764 = 2,583.2352 → **2,583.24** MAD (2 decimals); × 3 = **7,749.72**. KES has 0 decimals: a 1,000.00 CNY amount (100 000 cents) at 19.52 → `toMinorUnits(100000, 19.52, 0)` = **19,520** shillings, no fractional part. `decimalsFor(code, meta)` reads the currency metadata seeded from `exchange-rates.json` (JPY/KES/VND 0; BHD/KWD/OMR/TND/JOD 3; most others 2) so every currency rounds to the right number of places.

**Q: How do you know the price the guest sees is what they pay?**
The server is authoritative. `POST /api/bookings` recomputes from the listing's `price_per_night` and `cleaning_fee` (INTEGER cents stored in the database), the stay dates and the **server's own** tax rules and FX rate; any amount the client sends is ignored. The guest pays a zero fee: the 3% is charged to the host out of the nightly subtotal (`commission_amount = commissionOf(subtotalCents)`), taxes are excluded from the commission base and the guest is shown `taxAmount + subtotal` only. Test 36 sends a tampered client `subtotal`/`commission`/`total` in the body and asserts the server ignores them.

**Q: What is a currency snapshot and why is it immutable?**
A booking stores `payment_currency`, `payment_rate`, `payment_amount` (and `payments.charge_currency`, `charge_amount`, `charge_rate`) at the moment of payment, plus `fx_rate`, `tax_amount`/`tax_details` and `commission_rate`. If today's ECB-style rate moves tomorrow, the receipt and the admin KPIs for an old booking still show the amount the guest actually paid. `serializeBooking` returns `paymentCurrency`, `paymentRate`, `paymentAmount`; the receipt prints the stay-currency total **and** the transaction-currency total with the rate used. Test 37 (37) books in USD, then changes the rate table and checks `paymentRate`, `paymentCurrency`, `paymentAmount` and `fxRate` are unchanged.

**Q: What is the difference between property, display and transaction currency?**
- **Transaction currency** — what the guest is charged (`payments.currency`, `payments.amount`, `bookings.payment_*`); fixed per booking.
- **Property (stay) currency** — the listing's local currency, derived from the property's country (`currencyForCountry(db, country_code, geo.currency)`, from `countries.currency_code`) and snapshotted on the booking as `bookings.currency`; the host's prices and payouts are expressed in it.
- **Display currency** — what the user wants to *see*: `users.display_currency` persisted in `localStorage['staydirect_display_currency']`, chosen with the header `CurrencySwitcher` (`data-testid="currency-switcher"`), exposed by `useIntlStore.displayCurrency`; it changes formatting only, never what is owed.
The three are deliberately separate so a French tourist browsing in EUR cannot change the price a Nairobi host set in KES.

**Q: Where are the exchange rates from and how current are they?**
`server/data/intl/exchange-rates.json`: base **CNY**, **166** currencies + CNY, provider exchangerate-api.com (open.er-api.com), `updatedAt 2026-12-23T00:02:31Z`, fetched 2026-12-23. They are **indicative** — the UI says so — and bundled with the repo so the demo works offline. `npm run fx:update --prefix server` runs `scripts/update-fx-rates.js` to refresh from the provider and re-seed `exchange_rates` via `ensureExchangeRates(db)`. Because bookings snapshot the rate, refreshing never rewrites history.

**Q: What are the admin KPIs and their formulas?**
`computeKpis(db, { from, to })` in `analytics.js` returns `{ kpis, destinations, topProperties, monthly, empty, definitions }` for `GET /api/admin/analytics?from=&to=`. Definitions are exposed in the `definitions` object and written on the page: **eligible** = `confirmed | checked_in | completed` (cancelled bookings are excluded from GMV, commission and nights but counted in `totalReservations` and `cancelledReservations`). Gross booking value = Σ subtotal (CNY cents, before taxes, after coupon). Eligible commission = Σ `commission_amount` = 3% of eligible subtotal. Average booking value = GMV ÷ number of eligible bookings (**null** when none — never NaN/∞). Average length of stay = Σ nights ÷ eligible bookings (null when none). Cancellation rate = cancelled ÷ all bookings in the window (null when no bookings). Occupancy = reserved nights (clipped to the window) ÷ capacity nights (Σ nights in window × approved listings that exist in the window), computed only over **approved** listings; null only when there are no approved listings. Destination and property rankings are top 10 by city / listing; `monthly` is zero-filled per month so the chart never has holes.

**Q: How does the date filter work, and what does an empty window look like?**
`from`/`to` are inclusive on `check_in`; default is the last 12 months; invalid or reversed dates fall back to the default (`period.valid`). The admin page has `data-testid="bi-panel"`, inputs `bi-from` / `bi-to`, the `.bi-filter` form and `.bi-kpis` tiles. A window with no bookings does **not** error: every count is 0, averages are null or shown as "—", the panel shows *No bookings in this period*, and the destination/monthly sections render an explicit empty state. Test 41 and J07 both assert that.

**Q: How does the receipt work — is it a real PDF?**
`GET /api/bookings/:id/receipt` (guest, owning host or admin only — 403/404 otherwise) calls `renderReceiptHtml(booking, { guest, property })` in `receipt.js`, which returns a self-contained A4 HTML document (`@page { size: A4; margin: 14mm }`) with a status pill (PAID / CANCELLED / REFUNDED), line items (nights × rate, cleaning, coupon, subtotal, taxes, total paid in the transaction currency, and stay-currency total + rate if converted, StayDirect fee 3% borne by the host, host payout) and a sandbox notice. The browser's own dialog does the PDF: `BookingReceipt.vue` opens the window and triggers `print()`; the page's **Print / Save as PDF** button calls it again. No PDF library, so no paid dependency and nothing fabricated.

**Q: What is scrypt and why change from the earlier hashing?**
`auth.js`: `SCRYPT = { N: 32768, r: 8, p: 3, keylen: 64 }`, random 16-byte salt via `crypto.randomBytes`, `crypto.scryptSync` — a memory-hard KDF, so GPUs buy an attacker far less than for bcrypt/SHA. The stored format is self-describing (`scrypt$N$r$p$salt$hash`). `verifyPassword` uses `timingSafeEqual`; on a successful login `needsRehash(stored)` upgrades a row written with weaker parameters or an older scheme, and `POST /api/auth/password` re-hashes on change. Passwords are never logged or returned (`serializeUser` omits the hash).

**Q: How does logout actually revoke a token if JWT-style tokens are stateless?**
The tokens are stateless HMAC-SHA256 signatures (`{ sub, role, iat, exp, tv }`) — so they carry no server session — but verification is *not* purely stateless: `tv` is the user's `token_version`. `verifyToken` recomputes the signature and compares `payload.tv` with the **current** `users.token_version` in the database plus `password_changed_at`. `POST /api/auth/logout` increments `token_version`; `POST /api/auth/password` does the same. Every token issued earlier stops verifying at once (401) even though it has not expired (TTL 168 h, `config.tokenTtlHours`). Migration `004_session_revocation.js` adds `token_version` (default 0) and the `sessions` audit table (`event` — `register`, `login`, `logout`, `password_change` — plus `user_id`, `token_version`, `user_agent`, `created_at`) — so the sessions are auditable. Test 32 checks that the old token fails after logout (401).

**Q: What does the role matrix look like and how is it enforced?**
Roles are `guest`, `partner`, `admin`; `requireRole(...roles)` runs after `requireAuth` on every protected route (admin routes accept only `admin`; partner routes only `partner`; `POST /api/bookings` accepts `guest` and `partner`; ownership of a booking is checked against `guest_id`). The hierarchy is per-route, not "admin can do anything": admin can grade and approve listings and see analytics but cannot create bookings for another user; hosts cannot grade their own listing (J06: 403). An invalid token, expired token or revoked token all return 401 with a JSON `error.code`. The tests Tests 33 and 38 exercise cross-role and cross-user access (403/401).

**Q: How are dates validated, and what is the auto-adjust?**
`utils.js`: `isValidDate` (real calendar date, rejects 2027-02-30 and slashes), `todayStr`, `addDays`, `nightsBetween`, `validateStayRange` — check-in ≥ today, check-out > check-in, stay ≤ `config.maxNightsPerBooking` (30). Guests < 1 and > `maxGuestsPerBooking` (12) are rejected. On the client, `BookingWidget.vue` moves check-out forward automatically when the user picks a check-in equal to or after the current check-out (`if (form.checkOut <= value) form.checkOut = addDaysISO(value, 1)`) — J02b moves the check-in to 2027-02-27 and the check-out becomes 2027-02-28. The server repeats every check (never trusts the picker). Test 35 asserts the field-level 400 responses with `fields.*` messages.

**Q: How does the typo-tolerant destination search work?**
`geo/search.js`. `editDistance(a, b, max)` is the optimal-string-alignment (Damerau) distance — transpositions count as one edit, so `nairboi` → `nairobi` is 1. `similarity(query, candidate)` layers exact 1.0, prefix 0.9, word-prefix 0.8, word-wise 0.78, edit distance within `max` for the length (0.4), and containment 0.6. `suggestDestinations(db, rawQuery, { limit })` folds accents/diacritics (`foldAscii`), searches cities, regions, countries and landmarks with SQL `LIKE` pre-filters, scores candidates and returns `{ kind, id, label, subtitle, filter, score }`, deduplicated. `GET /api/geo/destinations?q=nairboi` returns Nairobi with `subtitle "Nairobi County, Kenya · city (did you mean?)"`, score 0.4, and `fuzzy: true`. `resolveDestinations` is the variant used server-side by Explore when the query is typed rather than picked.

**Q: When a guest types a destination, how does the search respect dates, availability and capacity?**
`GET /api/properties?q=…&checkIn=&checkOut=&guests=` — the `q` parameter is matched against city, region, country, property name and landmark labels, and then the normal availability filter runs: properties overlapped by a confirmed booking or a blocked date for the requested range are excluded, and `capacity >= guests`. So typing "Nairobi" with 5–8 Feb only returns stays that can actually take the booking. Test 40 checks that a booked stay disappears for the booked dates and reappears when the dates move.

**Q: How complete is the translation and how do you know?**
`client/src/i18n/index.js` ships four dictionaries — `en`, `fr`, `sw`, `ar` — each with the **same 231 keys** (`coverageReport()` returns 231/231, 100%, missing 0, extra 0, for each). `t(key, vars)` falls back: requested locale → `en` → the key itself; missing keys are reported through `reportMissingKey`. Key groups: nav 13, footer 9, home 57, type 4, receipt 32, price 2, search 10, bk 53, prop 19, time 2, err 19, geo 11. `setLocale` + `applyDocument` set `<html lang>` and `dir="rtl"` for Arabic (J08 switches ar → RTL and fr → LTR). Persistence: the chosen locale is stored in `localStorage['staydirect_locale']`, and when signed in the profile form saves `users.locale`; `intl.applyUserPreferences(user)` re-applies it on the next sign-in. Honest limit: dictionaries were written by the developer, not reviewed by native speakers, and some secondary panels (parts of the rewards detail, the partner listing form and blocks modal, some admin tables, the location-request modal placeholder) are still English — tracked as PARTIAL R7.5 in `ASSESSMENT_MATRIX.md`.

**Q: How is RTL handled?**
`applyDocument(locale)` sets `document.documentElement.dir = locale.rtl ? 'rtl' : 'ltr'` and `lang`; CSS uses logical properties where it matters (`margin-inline`, `padding-inline`, `inset-inline`), the navbar flex order reverses automatically, and the `CurrencySwitcher`/`LanguageSwitcher` are never clipped because the header uses wrapping flex containers. J08 asserts `dir=rtl` after selecting Arabic and back to `ltr` for French, and that headline text is translated ("Trouvez un séjour. Réservez en direct.").

**Q: What is left untranslated or unconverted?**
Only what is listed as PARTIAL: (R7.5) the secondary panels above and server-provided data such as property descriptions and city labels, which stay in English; (R7.6) display-currency conversion is applied to the main guest-facing pages and the receipt, but several partner/admin tables still show CNY/raw amounts. Everything the brief required for the primary journeys (home, explore, property, booking, receipt, trips, auth, errors geo) is covered.

**Q: What accessibility work was done and how is it verified?**
`NavBar.vue` has a **Skip to main content** link (`.skip-link` → `#main`), `aria-label="Main navigation"`, the hamburger button with `aria-expanded`/`aria-controls`, and the account **drop-down**: `aria-haspopup="menu"`, `aria-expanded`, `aria-controls="account-menu"`, `role="menu"` / `role="menuitem"`, `aria-label="<name> — account menu"`, closes on Escape (and returns focus to the button), on outside click and after choosing an item (`data-testid="account-menu-button"`, `account-menu`). `GeoSearchSelect.vue` is a WAI-ARIA combobox (see Part B). Decorative glyphs are `aria-hidden="true"`; images carry alt text; `:focus-visible` outlines are defined in `styles.css`; contrast of brand colours on white/dark was checked by hand (primary text ≥ 4.5:1). J11 asserts 0 horizontal overflow at 390×844 and that the mobile menu opens with `aria-expanded=true`; the combobox, its `aria-activedescendant` and the pickers' keyboard handling were checked in the earlier geo round (draft-tested in the 112/39/57 ad-hoc checks — see TEST_REPORT §6). No automated axe audit was run — stated as a limitation.

**Q: How did you fix the nav wrapping and the currency selector clipping?**
The header wraps with `flex-wrap: wrap` and the link row collapses to the hamburger below the breakpoint; the switchers sit in a `.nav-tools` group with `flex: 0 0 auto` and `max-width: 100%`. J11 (390 px) computes `document.documentElement.scrollWidth - clientWidth === 0`; the preliminary screenshots `docs/screenshots-v9/` show the header at desktop and mobile widths. The currency `<select data-testid="currency-switcher">` is fully visible in both.

**Q: What is Playwright and how is the e2e suite structured?**
Playwright drives a real headless Chromium. `e2e/run.mjs` (≈950 lines) creates a fresh temp SQLite file in the OS temp folder, seeds it with `seed.js`, starts the production server on a free port serving the already-built `client/dist` (run `npm run build` first), runs **12 journeys** (J01 register → logout → login → wrong password; J02 destination search with typo + dates; J02b check-out auto-adjust; J03 booking with sandbox card + commission 51 + overlap 409; J04 browser attempt refused with friendly error; J05 blocked before → cancel in Trips → re-bookable; J06 host listing create/edit + self-grade 403; J07 admin approve/grade + BI panel + empty window; J08 ar/fr RTL + EUR persistence; J09 refresh persistence; J10 server restart persistence; J11 390×844 mobile nav + booking), writes `docs/test-results/e2e-results.json` and exits non-zero on failure. `findChrome()` uses `CHROME_PATH` or the cached `chrome-headless-shell` so no browser download is needed. Env overrides: `E2E_PORT`, `E2E_KEEP=1` (keep the temp DB), `E2E_REPORT`.

**Q: How do you know the browser logs no errors?**
Every page opened in `run.mjs` attaches a listener (`page.on('console')` + `page.on('pageerror')`) collecting errors. `assertNoConsoleErrors(page)` fails a journey if any unexpected console error or uncaught exception was logged; deliberate 4xx network lines (e.g. the 409 overlap in J03) are filtered by the `/Failed to load resource/` pattern. All 12 journeys call it before returning, and the FAIL branch appends the captured text to the JSON. Latest run: 12/12, zero unexpected errors.

**Q: How do you test without breaking the working database?**
Every test creates its own temp SQLite file (`fs.mkdtempSync`), runs migrations + import, and deletes it; the e2e runner copies the seeded DB to a temp dir and starts its own server on `E2E_PORT`. The demo DB `server/data/staydirect.db` is git-ignored and never touched by `npm test`, and `npm run reset` rebuilds it from `seed.js` on demand. The fresh-install check (`docs/TEST_REPORT.md` §4) copied the tree to `/tmp/staydirect-fresh-v9-final`, ran `npm install` on both sides, `npm run build`, `npm run reset`, `npm test` and real `curl` probes against a server on port 4311.

**Q: What is in migration 004 and why a JS migration?**
`server/src/migrations/004_session_revocation.js` adds `users.token_version INTEGER NOT NULL DEFAULT 0`, creates `sessions (id, user_id REFERENCES users(id), event, token_version, user_agent, created_at)` with an index `idx_sessions_user`, and is guarded by `PRAGMA table_info` so it can be re-run on an already-migrated DB. JS is used where SQL DDL alone is not enough (conditional column adds, backfills); `migrate.js` records applied files in `schema_migrations (id PK, applied_at)`. The live DB shows 4 rows; tests 29–30 (fresh/legacy/repeat) and test 42 (v9 migration 004) cover it.

**Q: What does the 3% commission apply to in a booking with taxes and a coupon?**
`commissionOf(subtotalCents, 300)` on the **host subtotal after the coupon and before taxes**: the guest pays `subtotal − coupon + taxes`, the host gets `subtotal − coupon − commission`, StayDirect keeps the commission and the tax is passed through. The receipt prints both sides. Test 36 checks the zero guest fee and that taxes are not in the commission base.

**Q: Is the payment sandbox safe to demo, and what is stored?**
`payments.js` defines **22 gateways** (card, Apple Pay, Google Pay, PayPal, M-Pesa, MTN MoMo, Airtel Money, Orange Money, SEPA, iDEAL, Bancontact, BLIK, Klarna, UPI, Alipay, WeChat Pay, PayNow, Pix, Boleto, Mercado Pago, Mada, Fawry). Each is listed only in its countries (`methodsForCountry`). `validatePayment` checks format (Luhn for cards, expiry not in the past, CVV 3–4 digits, phone 9–15 digits, IBAN pattern, UPI `x@bank`, Pix key, 8-digit PayNow) and returns a synthetic reference `SD-<PREFIX>-<10 hex>` plus masked details (`last4`, `brand`, `phoneLast3`, masked e-mail, `ibanLast4`, `vpa`). Raw card number, CVV, PIN, full IBAN/UPI ID and phone are **never** stored. No gateway is called; the page says sandbox. This is a demonstration of the integration contract, not a PCI-compliant processor.

**Q: What are the known gaps after v9?**
Sandbox payments only; e-mail is an outbox table (`emails`) not SMTP; FX is a bundled indicative snapshot; translation and display-currency PARTIALs (R7.5/R7.6); headless Chromium only (no Safari/Firefox run); no automated axe audit; SQLite/single Node process concurrency; no git remote (nothing pushed); photo uploads are URLs/samples; the date picker does not grey out unavailable nights; no push notifications for the check-in handshake. `TEST_REPORT.md` §6 and `ASSESSMENT_MATRIX.md` list them.

---

## Part D — Practical exercises (26)

Hands-on tasks for the operational part of the assessment. Each has an expected outcome you can check yourself. Run everything from the project root `/Users/pro/WorkBuddy AI/spaces/2026_12_15_18-25-52/staydirect/staydirect` (or your clone).

| # | Task | Expected outcome |
| --- | --- | --- |
| E1 | `node -v && npm -v` and read `package.json` engines | Node ≥ 22 (build machine 22.23.4); root scripts `setup/dev:server/dev:client/build/start/test/reset` |
| E2 | `npm run setup` on a fresh clone | server + client installed, `run reset` seeds: 5 demo accounts, 25 tables, 70,271 cities, 250 countries, 166 exchange rates, 4 migrations |
| E3 | `npm test --prefix server` | 42 tests pass: `api.test.js` 1–28, `migrations.test.js` 29–30, `v9.test.js` 31–42 |
| E4 | Run only the v9 file: `node --test server/tests/v9.test.js` (or `npm test --prefix server`, tests 31–42) | 12 tests pass (tests 31–42) |
| E5 | Open `server/data/staydirect.db` with `sqlite3 server/data/staydirect.db ".tables"` | 25 tables incl. `sessions`, `exchange_rates`, `address_formats`, `tax_rules`, `country_regulations`, `landmarks` |
| E6 | `sqlite3 … "SELECT id, applied_at FROM schema_migrations"` | 4 rows: 001, 002, 003, 004 (column is `id`, not `name`) |
| E7 | `sqlite3 … "SELECT COUNT(*) FROM cities; SELECT COUNT(*) FROM countries; SELECT COUNT(*) FROM exchange_rates"` | 70271, 250, 166 |
| E8 | `sqlite3 … "PRAGMA foreign_key_list(bookings)"` and count FKs across tables | bookings has 2 FKs; 42 FK constraints on 20 tables in total |
| E9 | Start the API (`npm run dev:server`) and `curl -s localhost:4000/api/health` | `{"ok":true}` |
| E10 | `curl -s "localhost:4000/api/geo/destinations?q=nairboi&limit=2"` | `fuzzy: true`; first suggestion Nairobi, city, subtitle "Nairobi County, Kenya · city (did you mean?)", score 0.4 |
| E11 | `curl -s "localhost:4000/api/properties?q=kenya&limit=2"` | `#4 Kilimani Garden Abode`, cityId 86, timezone Africa/Nairobi, currency KES |
| E12 | `curl -s localhost:4000/api/config` | `commissionRate: 0.03`, `currency: "CNY"`, `paymentGateways: 22` |
| E13 | `node -e "import('./server/src/money.js').then(m=>{console.log(m.toMinorUnits(100000,19.52,0))})"` (from repo root with `"type":"module"` tools) or run test 31 directly | `19520`; MAD 1680×1.53764 → 2583.24, ×3 → 7749.72 |
| E14 | In `server/src/money.js`, temporarily set `commissionOf` default `rateBp` to 500 and run the commission test | the commission test fails (expected 3% = 51 on 1700); **revert** the change |
| E15 | Log in as admin: `curl -s -X POST localhost:4000/api/auth/login -H "Content-Type: application/json" -d '{"email":"admin@staydirect.local","password":"Admin123!"}'` | `token` + `user{role:"admin"}`; a row appears in `sessions` with event `login` |
| E16 | With that token, `curl -s -H "Authorization: Bearer $T" "localhost:4000/api/admin/analytics?from=2026-01-01&to=2026-12-31"` | `kpis` object: `eligibleStatuses`, `grossBookingValue`, `averageBookingValue`, `occupancyRate`, `definitions`; `monthly` zero-filled |
| E17 | Call the same with `from=2030-01-01&to=2030-12-31` | `empty: true`, counts 0, averages null — no error |
| E18 | Log out (`POST /api/auth/logout` with the token) then reuse the token | 401 (revoked); `users.token_version` incremented; `sessions` row `logout` |
| E19 | In the browser log in as `maria@homes.test / Partner123!` and try to open `/admin` | redirected/blocked; the admin routes return 403 |
| E20 | As a guest, try `POST /api/properties/:id/reviews` twice | second call 409 `ALREADY_REVIEWED`; cancel a completed booking → 409 `INVALID_STATUS` |
| E21 | Book a stay through the UI with card `4242 4242 4242 4242` | confirmation ref `SD-CARD-…`; receipt button opens a printable A4 page; `payments.details` shows only `last4`/`brand` |
| E22 | Switch language to العربية then Français, switch currency to EUR, refresh | `dir=rtl` then `ltr`, headline "Trouvez un séjour. Réservez en direct.", EUR still selected after reload |
| E23 | Run `cd e2e && npm test` (after `npm install` there once) | 12/12 journeys pass; `docs/test-results/e2e-results.json` rewritten with `ranAt` and 12 PASS results |
| E24 | Temporarily add `console.error('boom')` in `client/src/views/HomeView.vue`, rebuild, rerun one journey | the journey fails with the captured console text in `detail`; **revert** and rebuild |
| E25 | Change `COMMISSION_RATE=0.05` in the environment and restart the server, book a stay | `commission_amount` = 5% of the subtotal; unset it to restore 3% |
| E26 | Inspect `server/data/intl/exchange-rates.json` (`updatedAt`, `base`, item count); with network run `npm run fx:update --prefix server` (or `npm run fx:import --prefix server` to re-seed from the bundled file only) | `updatedAt` (2026-12-23 when bundled), base CNY, 166 currencies; `ensureExchangeRates` re-seeds `exchange_rates` (still 166 rows) |

> Exercise hygiene: tasks E14, E24 and E25 change code or configuration — revert them and rerun `npm test --prefix server` and `npm run build` before finishing.

---

## Part E — Lecturer appendix

### Glossary

| Term | Meaning in StayDirect |
| --- | --- |
| Abode / Villa / Casa / Inn | The four stay types. An Abode is a host-managed shared or small home (graded by admin), a Villa a whole luxury property, a Casa a family home, an Inn a small hotel/guesthouse with staff. Each host account is tied to one type (`hosts.type`) and cannot create listings of another type. |
| Commission (3%) | StayDirect's only revenue: 3% of the host subtotal (after coupon, before taxes), integer basis points via `commissionOf(subtotalCents, 300)`. Zero to the guest. |
| Eligible booking | Status `confirmed`, `checked_in` or `completed` — counted in GMV, commission, nights; `cancelled` excluded from GMV but included in the cancellation rate denominator. |
| Minor units | Smallest currency unit as an integer (cents, pence, centimes; KES and JPY have 0, BHD/KWD/OMR have 3). |
| Base currency (CNY) | The single reporting currency for the DB (`config.currency`), all subtotals stored in CNY cents; display/transaction currencies convert from it. |
| Display / transaction / stay currency | What you see / what you pay / what the host priced. See Q on currency snapshot. |
| FX snapshot | Rate and amount frozen on the booking row at payment time. |
| `token_version` | Per-user counter embedded in the signed token; bumped on logout/password change → old tokens fail. |
| revoke | Logout invalidates all tokens issued before it. |
| `sessions` | Audit log of login/register/logout/password_change with user id, IP, user agent. |
| Outbox | `emails` table with `status = queued/sent/failed` — the mailer queues, never sends over SMTP in the demo. |
| BI KPIs | Business-intelligence figures from `computeKpis`: GMV, eligible commission, average booking value, average length of stay, cancellation rate, occupancy, top destinations, top properties, monthly trend. |
| Occupancy | Reserved nights (clipped to the filter window) ÷ capacity nights (approved listings × nights in window). |
| Fuzzy search | Tolerant matching using Damerau–Levenshtein edit distance and prefix/word scoring. |
| Sandbox payment | A validated-but-not-charged adapter that returns a synthetic reference and masked details. |
| RTL | Right-to-left layout direction for Arabic (`dir="rtl"`). |
| PARTIAL | A requirement that is implemented for the main path but has a documented gap (see `ASSESSMENT_MATRIX.md`). |
| Baseline v8 (`799dcd5`, tag `v8.0.0-baseline`) | The last stable commit before the v9 branch; v9 sits on `feature/staydirect-v9`. |

### File map (quick reference)

- `server/src/index.js`, `app.js` — HTTP entry, CORS, JSON, `/api/config`, `/api/health`, SPA static serving.
- `server/src/db.js`, `migrate.js`, `migrations/001…004` — SQLite connection, ordered migrations tracked in `schema_migrations(id, applied_at)`.
- `server/src/auth.js`, `routes/auth.routes.js` — scrypt, token sign/verify, `token_version`, sessions log, register/login/logout/password.
- `server/src/money.js`, `analytics.js`, `receipt.js`, `payments.js`, `rewards.js`, `availability.js`, `mailer.js`, `utils.js`.
- `server/src/geo/` — `normalize.js`, `import.js`, `service.js`, `search.js`. `server/src/intl/` — currencies, taxes, phone, address formats, timezones, nationalities. `server/src/routes/` — 10 routers, 64 handlers.
- `client/src/views/` — 10 views. `client/src/components/` — 18 components. `client/src/stores/` — 9 Pinia stores. `client/src/i18n/index.js`, `format.js`, `styles.css`.
- `server/tests/` — `api.test.js`, `migrations.test.js`, `v9.test.js`. `e2e/` — `run.mjs`, `screenshots.mjs`, `package.json`.
- `docs/` — see the table below.

### Commands

| Command | Does |
| --- | --- |
| `npm run setup` | installs server and client, resets the demo DB |
| `npm run dev:server` / `npm run dev:client` | API on `:4000`, Vite on `:5173` with `/api` proxy |
| `npm run build` / `npm start` | production build into `client/dist`, serve everything from Express |
| `npm test` | `node --test server/tests/*.test.js` (42 tests, temp DBs) |
| `npm run reset` | re-seed the demo DB (5 accounts, 9 listings, 8 bookings, 25 emails) |
| `npm run fx:update` | refresh bundled exchange rates from the provider |
| `cd e2e && npm install && npm test` | 12 Playwright journeys against an isolated DB |
| `PORT=4311 node server/src/index.js` | run a second instance on another port (fresh-install probe) |

### Documentation map

| File | What it answers |
| --- | --- |
| `README.md` | what the project is, how to run, current features, structure |
| `docs/FINAL_REPORT.md` | the written report: problem, design, implementation, testing, limitations |
| `docs/ARCHITECTURE.md` | layers, request lifecycle, module table, API table, security model, booking lifecycle |
| `docs/DATABASE.md` | Mermaid ERD, 25 tables, FKs, migrations, 15 read-only queries |
| `docs/INTERNATIONAL.md` | i18n, currencies, taxes, phone/address, 22 payment methods, distances |
| `docs/TEST_REPORT.md` | environment, 42 unit tests, 12 journeys, fresh-install evidence, limitations |
| `docs/ASSESSMENT_MATRIX.md` | 84 requirements traced to evidence with PASS/PARTIAL status |
| `docs/V9_CHECKLIST.md` | stage-by-stage v9 progress and verified counts |
| `docs/QA_PREP.md` | this file |
| `docs/DEMO_GUIDE.md` | 5/10/15-minute demo scripts |
| `docs/CHANGELOG.md` | v1 → v9 history |
| `docs/screenshots-v9/` | preliminary screenshots (not final) |

### Design decisions you may be asked to defend

1. **Express + SQLite over Laravel/PostgreSQL:** single-file database, zero-config demo, synchronous transactions in `better-sqlite3` make the overlap guard easy to reason about; the schema is normalised and the migration runner is plain SQL/JS.
2. **Vue 3 + Pinia over React/Redux:** smaller study surface; Composition API and `<script setup>` keep each view self-contained; Pinia stores map 1:1 to domains.
3. **Base currency CNY in the DB:** one reporting currency for the admin KPIs; every guest-facing amount is converted at read time with the snapshot rate.
4. **Signed token + `token_version` over server sessions:** no cookie/CSRF surface for the SPA, but still revocable; the `sessions` table keeps an audit trail.
5. **Sandbox payments:** production gateways require merchant accounts and PCI scope — out of scope for an academic deliverable; the adapter contract and validation rules are real.
6. **Outbox e-mails:** deterministic tests and a visible table; swapping in SMTP is one function (`queueEmail` → transport) with no schema change.
7. **Bundled FX + `fx:update`:** reproducible offline demo, honest "indicative" labelling, snapshot immutability.

### Common follow-up questions — short honest answers

- **"Is it production ready?"** No — it is assessment-ready. Payments are sandbox, e-mail is an outbox, FX is a dated snapshot, translation needs a native review. The technical structure (auth, money, tests, docs) is production-shaped.
- **"Why 2 PARTIAL rows in the matrix?"** R7.5 translation coverage on secondary panels and R7.6 display conversion on partner/admin tables; both are documented, nothing is marked PASS without evidence.
- **"Can you show me a test failing?"** Yes — exercises E14/E24: break the commission rate or inject a console error and the relevant test/journey fails with the exact message.
- **"What did you learn?"** Integer money and server-authoritative totals; revocation needs state; fuzzy search is scoring, not magic; tests are only useful when they are repeatable.
- **"What would you do with two more weeks?"** Real gateway integration in sandbox mode, SMTP, native-speaker translation review, axe audit, photo uploads, date picker greying out, and a CI workflow running `npm test` + `e2e`.

### Rubric mapping (summary)

`docs/ASSESSMENT_MATRIX.md` maps every one of the 84 requirement rows to code, a test or a document. For the oral: bring `ARCHITECTURE.md` (layers), `DATABASE.md` (ERD), `TEST_REPORT.md` (numbers), `INTERNATIONAL.md` (currencies/payments) and this file. Start with the 5-minute demo in `DEMO_GUIDE.md`.

**Q: What did each automated test actually assert — can you walk me through the v9 file?**
`server/tests/v9.test.js` holds 12 tests (numbers 31–42; the test names are listed in `docs/TEST_REPORT.md`): (31) `toMinorUnits` rounds 1,680.00 CNY × 1.53764 to MAD 2,583.24 and ×3 to 7,749.72, KES has 0 decimals → 19,520, and `commissionOf` stays an integer; (32) a salted scrypt hash is stored and verifies, logout revokes every earlier token (401) and writes a `logout` session, a password change revokes earlier tokens too; (33) guest → partner route 403, partner → admin route 403, anonymous → protected 401; (34) host creates a pending listing, admin approves it, guest books it — 201 → 200 → 201; (35) bad dates and guest counts return 400 with `fields.checkIn/checkOut/guests` messages; (36) tampered body amounts are ignored, commission is 3% of host subtotal only, guest fee zero; (37) paying in USD stores `paymentRate/paymentCurrency/paymentAmount/fxRate` and changing the rate table afterwards leaves them unchanged; (38) the receipt HTML has every required field and is 403 for unrelated users; (39) `q=Nairboi` suggests Nairobi (transposed letters), `q=yaounde` finds Yaoundé (accents folded), `q=Harbour` finds the property, a one-letter query gives guidance; (40) `q=` combines with dates and guests and respects availability/capacity; (41) KPIs exclude cancelled bookings and an empty window returns GMV 0, null averages, no NaN and 12 zero-filled months; (42) `users` gains `token_version` and `password_changed_at`, `sessions` exists and `schema_migrations` records 004.

**Q: How do you respond if the marker asks for proof rather than description?**
Show the artefacts, in this order: `docs/TEST_REPORT.md` §1–§3 (environment, 42 tests, 12 journeys, `ranAt` timestamp), `docs/test-results/e2e-results.json`, `docs/screenshots-v9/` (27 images + 1 PDF, see `manifest.json`), `docs/ASSESSMENT_MATRIX.md` (84 rows with evidence column), then run `npm test --prefix server` live (≈8 s) and show `curl` probes from exercise E9–E17. If asked to break something, use E14 (commission rate) — the failing assertion prints the expected vs actual values.
