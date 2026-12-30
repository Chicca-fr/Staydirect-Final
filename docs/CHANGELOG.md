# StayDirect — Changelog

All notable changes to the StayDirect project, from the first commit to the v9 submission. Versions v1–v7 are taken from the git history (commit messages) and `docs/REQUIREMENTS_PROMPT.md`; v8 is the stable baseline `799dcd5` (tag `v8.0.0-baseline`); v9 is the current branch `feature/staydirect-v9`.

## v9 — Technical completion and academic readiness (current)

Branch `feature/staydirect-v9` from `799dcd5`. Commit message: `StayDirect v9 - Technical completion and academic readiness`. No push, no final assessment tag, baseline tag kept.

### Added

- **Money policy** — `server/src/money.js` and its client mirror in `client/src/format.js`: `decimalsFor(code, meta)`, `toMinorUnits(cents, rate, decimals)`, `fromMinorUnits`, `convertCents`, `discountInMinorUnits`, `lineMinor`, `commissionOf(subtotalCents, rateBp = 300)`; integer minor units; currency-specific decimals (0 for KES/JPY…, 2 for MAD/EUR/USD…, 3 for BHD/KWD…); MAD 1,680 × 1.53764 = 2,583.24, × 3 = 7,749.72; server-authoritative totals, zero guest fee, 3 % on the host subtotal after coupon and before taxes.
- **Immutable currency snapshot** — `bookings.payment_currency`, `payment_rate`, `payment_amount`, `fx_rate`, `commission_rate` (tax snapshot in `tax_amount`/`tax_details`; `payments.charge_currency`/`charge_amount`/`charge_rate`); `serializeBooking` returns `paymentCurrency`, `paymentRate`, `paymentAmount`. Stay currency derived from the country (`bookings.currency`), display currency (`users.display_currency`, `localStorage['staydirect_display_currency']`, `useIntlStore.displayCurrency`) and transaction currency are distinct.
- **Typo-tolerant destination search** — `server/src/geo/search.js`: `editDistance` (optimal string alignment), `similarity`, `suggestDestinations`, `resolveDestinations`, `foldAscii`; `GET /api/geo/destinations?q=…` → `{ query, fuzzy, suggestions, message }` (e.g. `nairboi` → Nairobi, score 0.4, *"did you mean?"*); `GET /api/properties?q=` combines free text with dates, availability and capacity.
- **Printable receipt** — `server/src/receipt.js` (`formatMoney`, `renderReceiptHtml`): A4 `@page`, print / save-as-PDF button, status pill, line items, totals in transaction and stay currency with the rate, 3 % fee paid by host, host payout, sandbox notice; `GET /api/bookings/:id/receipt` restricted to guest, listing host or admin; `client/src/components/BookingReceipt.vue`.
- **Admin business intelligence** — `server/src/analytics.js` (`computeKpis(db, { from, to })`, `ELIGIBLE_STATUSES`): guests, hosts, active properties, reservations by status, GMV, eligible commission, average booking value, average length of stay, cancellation rate, occupancy, most booked destinations (top 10), top properties (top 10), monthly trend (12 zero-filled months), date filter (inclusive on `check_in`, default last 12 months), `definitions` exposed, divide-by-zero safe (nulls), zero-safe empty window; `GET /api/admin/analytics`; BI panel in `AdminView.vue` (`data-testid="bi-panel"`, `bi-from`, `bi-to`, `.bi-kpis`, `.bi-dest-row`, empty state *No bookings in this period*).
- **Account security** — scrypt (`N=32768, r=8, p=3, keylen=64`), self-describing hash format, `needsRehash`, timing-safe verification; signed token payload `{ sub, role, iat, exp, tv }` with `tv = users.token_version`; `POST /api/auth/logout` and `POST /api/auth/password` bump `token_version` (earlier tokens rejected with 401); `sessions` audit table (`login`, `register`, `logout`, `password_change`); migration `004_session_revocation.js`.
- **Translations** — 231 keys per locale in four languages (en, fr, sw, ar): +19 `err.*` and +11 `geo.*`; `coverageReport()` 100 % per locale, missing 0, extra 0; RTL for Arabic; fallback requested → en → key.
- **Account drop-down and accessibility** — profile drop-down in the header (`role="menu"`, `aria-haspopup`, `aria-expanded`, `aria-controls`, `aria-label`, Escape closes and returns focus, outside click and navigation close), skip link to `#main`, hamburger with `aria-expanded` / `aria-controls`, no horizontal overflow at 390 px, currency selector never clipped.
- **Tests** — `server/tests/v9.test.js` tests 31–42 (money policy, scrypt and logout revocation, roles, host→admin→guest setup, date/capacity field errors, authoritative amounts, currency snapshot, receipt, tolerant search, `q=` with availability, analytics KPIs and empty window, migration 004); migrations test extended for 004; repeatable Playwright runner `e2e/run.mjs` (12 journeys J01–J11 incl. J02b, console/page-error assertion `assertNoConsoleErrors`, archived JSON `docs/test-results/e2e-results.json`), `e2e/screenshots.mjs`; 42 unit tests in total.
- **Documentation** — new: `docs/ARCHITECTURE.md`, `docs/DATABASE.md` (Mermaid ERD, 25 tables, 42 FKs, migrations, 15 queries), `docs/INTERNATIONAL.md`, `docs/TEST_REPORT.md`, `docs/ASSESSMENT_MATRIX.md` (84 requirements, 82 PASS / 2 PARTIAL), `docs/V9_CHECKLIST.md`, `docs/DEMO_GUIDE.md` (5/10/15-minute), `docs/CHANGELOG.md`; refreshed: `README.md`, `docs/FINAL_REPORT.md`, `docs/QA_PREP.md` (69 questions, 26 exercises, lecturer appendix), `docs/REQUIREMENTS_PROMPT.md` (v8 reconstructed, v9 brief), `docs/GEO_DATA.md` (v9 `destinations` endpoint and migration table), `docs/GIT_PUSH_GUIDE.md` (rewritten for the v9 branch), `docs/PHOTO_CREDITS.md` (verified against the 28 files), and `PROGRESS.md` at the repository root.
- **Preliminary screenshots** — `docs/screenshots-v9/` (26 images + 1 PDF + `manifest.json`), separate from the final set.

### Changed

- `server/src/auth.js` — scrypt hashing with rehash; tokens carry `token_version`.
- `server/src/routes/auth.routes.js` — logout and password endpoints, session audit rows, register/login write `token_version`.
- `server/src/routes/bookings.routes.js` — authoritative calculation, snapshot fields, receipt endpoint, stricter transition guards (`409 INVALID_STATUS`, `409 ALREADY_CHECKED_IN`, `409 ALREADY_CHECKED_OUT`, `409 ALREADY_REVIEWED`).
- `server/src/routes/admin.routes.js` — `GET /analytics`.
- `server/src/routes/geo.routes.js` — `GET /destinations`.
- `server/src/routes/properties.routes.js` — `q=` tolerant filter with availability and capacity.
- `server/src/intl/currencies.js` — rate helpers used by the snapshot.
- `server/src/migrate.js` — runs 004.
- `client/src/views/AdminView.vue` — BI panel; `ExploreView.vue`, `HomeView.vue`, `TripsView.vue`, `BookingWidget.vue` (check-out auto-adjust, receipt, field errors), `PropertyCard.vue`, `GeoPicker.vue`, `NavBar.vue`, `App.vue`, `styles.css`.
- `client/src/stores/admin.js` (analytics), `auth.js` (logout call), `properties.js` (destination search).
- `client/src/i18n/index.js` — 231 keys × 4.
- `.gitignore` — `SD/`, `exports/`, `docs/final-screenshots/`.

### Fixed

- Header navigation wrapping on medium widths and the clipped currency selector.
- Profile drop-down: now closes on Escape, outside click and navigation, returns focus.
- Admin BI destination labels overlapping their bars; receipt clipped in the narrow sidebar (on-screen width and `@media print` A4 sheet rewritten).
- A v8 data shape issue in `payments` handled by rebuilding the table in migration 003 within a transaction (no data loss; legacy rows preserved).
- Two ad-hoc browser checks from earlier rounds replaced by the repeatable 12-journey runner.

### Known gaps after v9

- Payments are sandbox only (format validation, masked storage, synthetic reference — no real gateway).
- E-mail is an outbox table (`emails`), not SMTP.
- FX is a bundled indicative snapshot dated 2026-12-23 (`npm run fx:update --prefix server` refreshes it).
- Translation PARTIAL (R7.5): secondary panels still English; dictionaries not professionally reviewed.
- Display-currency PARTIAL (R7.6): some partner/admin tables still raw/CNY.
- Headless Chromium only; no automated axe audit; SQLite single process; no git remote; photo uploads are URLs or built-in samples; no greying-out of unavailable nights in the date picker; no push notifications.

---

## v8 — Stable baseline after personalisation (`799dcd5`, 2026-12-26, tag `v8.0.0-baseline`)

International features carried into v9 (see `docs/INTERNATIONAL.md` and `docs/REQUIREMENTS_PROMPT.md`, v8 section is reconstructed).

- Four languages (en, fr, sw, ar) with 201 keys each, RTL for Arabic, header switchers, persistence, English fallback.
- 166 currencies with bundled exchange rates (base CNY) and a header currency switcher; `exchange_rates`, `address_formats` (55), `tax_rules` (54), `country_regulations` (20), `landmarks` (112) tables (migration `003_international.js`); `intl.routes.js` 13 endpoints and `recommendations.routes.js` 1 endpoint; local taxes at checkout; phone/address formats; local time.
- 22 simulated payment methods filtered by country (`payments.js`), masked storage.
- Stats at baseline: 10 views, 17 components, 9 stores, 59 endpoints, 23 tables, 3 migrations, 30 tests (28 API + 2 migrations), 4 languages, 3 % commission.

## v7 — Global geographical location and nationality management (`e2797c7`, 2026-12-24; also tagged `v1.0.0-assessment` as the baseline kept for the assessment)

- GeoNames dataset: 250 countries/territories, 3 803 admin1 regions, 47 802 admin2 districts, 70 271 cities (population > 5 000); 254 nationalities incl. stateless/refugee/asylum/prefer-not-to-say; mledoze/countries metadata; licences in `docs/GEO_DATA.md`.
- New indexed tables `countries`, `admin1`, `admin2`, `cities` (source geonames | user), `nationalities`, `user_nationalities`, `location_requests`, `geo_imports`, `schema_migrations`; migrations `001_geo_schema.sql`, `002_geo_columns.js` with backfill; legacy rows preserved.
- Accessible combobox `GeoSearchSelect.vue`, cascading `GeoPicker.vue` (country → region → district → city; region hidden when none), `NationalityPicker.vue`, `LocationRequestModal.vue`.
- Search by country/region/city and proximity (`near=lat,lng&radius=`, `sort=distance`), pagination; admin review of missing locations (approve links or creates a user city; reject with reason); privacy: residence/nationalities only for the owner, anonymous aggregates for admins.
- `better-sqlite3` upgraded to `^13.2.0` (SQLite 3.54.1, Node ≥ 22).
- Tests: 22 API tests in `api.test.js` + 2 in `migrations.test.js`; ad-hoc 57-check browser pass.

## v6 — Stay photos, horizontal scroll rail, gallery and host photo editor (`f8d9e60`, 2026-12-22)

- `properties.photos` (JSON array, first = cover, ≤ 6), 28 free-licensed JPEGs in `client/public/stays/`, per-type fallback photos, SVG fallback.
- `StayRail.vue` horizontal rail with scroll-snap, arrows, drag-to-scroll, keyboard ← →, swipe; used on Home, Explore (Grid / Scroll toggle) and property page ("More stays").
- Detail-page gallery with thumbnails and counter; host photo editor (samples, URLs, remove, cover).
- New `PHOTO_CREDITS.md`, `FINAL_REPORT.md`, `GIT_PUSH_GUIDE.md`; photos covered by new API tests; 39-check browser verification.

## v5 — Payments, check-in/out, coins & awards, e-mail outbox, local-currency pricing (`205e024`, 2026-12-17; polish `9d045e4`, 2026-12-22)

- Simulated gateways (later 22 methods); two-sided check-in / check-out; coins (`COIN_VALUE_CNY = 0.1`), awards, coupons and redemption tiers; email outbox (`emails` table); reviews after completed stays; local-currency pricing snapshot on bookings.
- New tables `payments`, `coin_transactions`, `coupons`, `user_awards`, `emails`, `reviews`; `mailer.js`, `rewards.js`, `availability.js`.
- At v5 the API test file grew from 7 to 13 `node:test` tests; the ad-hoc browser check count (112) comes from the v6 notes.

## v4 — Guest booking outlook, clickable stay types, host page split, logo without 3 % (`69f1049`, 2026-12-15)

- Home page became the guest booking view; stay types clickable; `/hosts` holds the 3 % pitch; logo without the 3 % badge.

## v3 — Stay types, African main cities, new logo, admin-only grading (`0b00617`, 2026-12-15)

- Abode / Villa / Casa / Inn (typology: shared/small home, luxury villa, family house, small hotel/guesthouse); hosts tied to a type and cannot create another type.
- 54 African main cities with local currencies; admin-only official grading, hosts may suggest; new brand logo.

## v2 — Scope change (follow-up prompt adopted with `e83eaf7`, 2026-12-17)

- Scope reworked per follow-up prompt (see `docs/REQUIREMENTS_PROMPT.md`, Prompt v2): listings registered by homes and hotels themselves, flat 3 % commission paid by the partner. The early commits (`0b00617`, `69f1049`) already carry the reworked guest/host outlook; `e83eaf7` regenerated the screenshots and restored the docs on top of it.

## v1 — Initial build (`fc85ad2`, 2026-12-15)

- Vue 3 + Pinia + Vue Router + Vite SPA; Express 4 REST API; SQLite via better-sqlite3; roles guest / partner / admin; listings, bookings, blocked dates, admin moderation and stats; flat 3 % commission; 7 `node:test` tests in `server/tests/api.test.js` (63 files, ≈9,600 lines).
