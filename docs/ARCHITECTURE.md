# StayDirect v9 — Architecture

Version 9.0 (technical completion and academic readiness). This document describes how the system is built, how a request travels through it, and why the main technical decisions were taken. Companion documents: [`DATABASE.md`](DATABASE.md) (schema, ERD, queries), [`INTERNATIONAL.md`](INTERNATIONAL.md) (languages, currencies, payment methods), [`ASSESSMENT_MATRIX.md`](ASSESSMENT_MATRIX.md) (requirement traceability), [`TEST_REPORT.md`](TEST_REPORT.md) (verification evidence).

---

## 1. System overview

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  Browser — Vue 3 SPA (client/dist, built by Vite)                             │
│                                                                              │
│  views/*.vue ──▶ stores/*.js (Pinia, 9 stores) ──▶ api.js (fetch + Bearer)    │
│  components/*.vue (18)     i18n/index.js (en fr sw ar, RTL)                  │
│  format.js (money, minorUnits, moneyBooking)   intl.js (display currency)    │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │  HTTP JSON  /api/*   (dev: Vite proxy → :4000)
┌───────────────────────────────▼──────────────────────────────────────────────┐
│  Express 4 REST API (server/src/app.js)                                       │
│  routes/*.routes.js (10 routers, 64 endpoints)                                │
│  auth.js requireAuth / requireRole / optionalAuth  (HMAC token + token_version)│
│  money.js  analytics.js  receipt.js  availability.js  rewards.js  payments.js │
│  mailer.js  geo/*  intl/*                                                     │
│  utils.js (ApiError, validation, serializers)                                 │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │  better-sqlite3 (synchronous, prepared statements, transactions)
┌───────────────────────────────▼──────────────────────────────────────────────┐
│  SQLite database  server/data/staydirect.db  (WAL, foreign_keys = ON)         │
│  25 tables · 42 foreign-key constraints · 4 migrations in schema_migrations    │
└──────────────────────────────────────────────────────────────────────────────┘
```

| Layer | Technology | Where |
| --- | --- | --- |
| Presentation | Vue 3 single-file components, Vue Router 4, hand-written CSS design system (no UI framework) | `client/src/views`, `client/src/components`, `client/src/styles.css` |
| Client state | Pinia stores (options API) | `client/src/stores/` — 9 stores: `auth`, `properties`, `bookings`, `partner`, `admin`, `rewards`, `emails`, `geo`, `intl` |
| Client services | `api.js` (fetch wrapper, `ApiError`), `format.js`, `i18n/index.js`, `data/currencies.js` | `client/src/` |
| HTTP API | Express 4, JSON only, one error envelope | `server/src/app.js`, `server/src/routes/` |
| Domain logic | pure modules with unit tests | `server/src/money.js`, `analytics.js`, `receipt.js`, `auth.js`, `payments.js`, `rewards.js`, `availability.js`, `geo/search.js`, `intl/*` |
| Persistence | SQLite 3.54.1 via `better-sqlite3 ^13.2.0` | `server/src/db.js`, `schema.sql`, `migrations/` |
| Verification | `node:test` (42 tests) + Playwright journeys (12) | `server/tests/`, `e2e/run.mjs` |

---

## 2. Request lifecycle

Example: a guest presses **Pay & reserve** on a property page.

1. `BookingWidget.vue` `validate()` checks dates, guests, coupon minimum and the selected payment method's fields using localised `err.*` messages; then calls `bookings.create(payload)`.
2. `stores/bookings.js` `create()` calls `api('/bookings', { method: 'POST', body })`.
3. `api.js` attaches `Authorization: Bearer <token>` and sends `fetch('/api/bookings')`.
4. `app.js` runs `express.json({ limit: '100kb' })`, then routes `/api/bookings` to `bookings.routes.js`.
5. `requireAuth` verifies the HMAC-SHA256 token: signature, expiry (7 days), `payload.tv === users.token_version`, and `iat >= password_changed_at`; it loads the fresh user row. `requireRole('guest', 'partner')` then checks the role.
6. The handler validates input (`validateStayRange`, guests capacity, card/mobile/payee fields through `validatePayment`), loads the property, checks it is approved and not the caller's own listing, and validates the coupon.
7. Amounts are computed centrally (see §4): nightly line, gross, discount, host subtotal, taxes (`computeTaxes`), total, 3 % commission (`commissionOf`) and payout.
8. Inside one `db.transaction()`: re-check overlaps (`findOverlappingBooking`, `findOverlappingBlock`), insert the booking with all money and currency snapshots (stay currency, transaction currency, FX rates), insert the `payments` row, mark the coupon used, add coins/awards (`addCoins`, `evaluateAwards`) and queue e-mails (`queueBookingConfirmedEmails`).
9. SQLite executes the prepared statements under WAL; `better-sqlite3` transactions are synchronous, so concurrent requests on the single Node process are serialised — the second overlapping request gets `409 DATES_UNAVAILABLE`.
10. The API replies `201 { booking, payment, emails, coinsEarned, newAwards }`; the store stores the result; the component shows the confirmation card and the printable receipt (`BookingReceipt.vue`).

Errors never escape as HTML: the central error handler in `app.js` maps `ApiError` to `{ "error": { "code", "message", "fields"? } }` with the matching HTTP status (400 validation, 401 unauthenticated, 403 wrong role/owner, 404 not found, 409 business conflict).

---

## 3. Server modules

| Module | Responsibility |
| --- | --- |
| `index.js` | Opens the DB (`openDb()`), starts Express on `config.port` (env `PORT`, default 4000) |
| `app.js` | Middleware, mounts 10 routers under `/api/*`, `/api/config`, `/api/health`, static `client/dist` + SPA fallback, 404 for unknown `/api/*`, error handler |
| `config.js` | `port`, `dbPath`, `commissionRate` (0.03, env `COMMISSION_RATE`), `tokenSecret`, `tokenTtlHours` (168), `maxNightsPerBooking` 30, `maxGuestsPerBooking` 12, base currency CNY |
| `db.js` | `openDb()`: WAL, `foreign_keys = ON`, runs `schema.sql`, `runMigrations`, `ensureGeoData`, international reference data, registers `geo_distance_km()` |
| `schema.sql` | Complete current schema (`CREATE TABLE IF NOT EXISTS …`, CHECK constraints, indexes) |
| `migrate.js` | Runs `migrations/*.sql` and `*.js` in filename order inside transactions; records `id` in `schema_migrations` |
| `auth.js` | `hashPassword` / `verifyPassword` (scrypt N=32768, r=8, p=3, 64-byte key, `scrypt$N$r$p$salt$hash`; legacy `salt:hash` re-hashed at login), `signToken` / `verifyToken` (HMAC-SHA256, 7-day TTL, `tv` token version), `requireAuth`, `requireRole`, `optionalAuth` |
| `money.js` | `decimalsFor`, `toMinorUnits`, `fromMinorUnits`, `convertCents`, `lineMinor`, `commissionOf(subtotalCents, rateBp = 300)` — one rounding policy |
| `availability.js` | Overlap queries (`findOverlappingBooking`, `findOverlappingBlock`), `settlePastBookings`, `syncStayStatus` (two-sided check-in/out) |
| `payments.js` | 22 `PAYMENT_GATEWAYS` metadata, `publicGateways()`, `methodsForCountry(countryCode)`, `validatePayment(payment)` returning `{ fields, gateway, methodLabel, details, reference }`: Card/mada (Luhn, expiry, CVV), mobile money (phone), e-mail wallets, IBAN (SEPA), iDEAL bank, UPI VPA, PIX key, wallet accounts, redirect methods; masked labels and `SD-…` references; sandbox only |
| `intl/currencies.js`, `intl/data.js`, `intl/phone.js`, `intl/address.js`, `intl/taxes.js`, `intl/landmarks.js`, `intl/recommendations.js`, `intl/locales.js` | Reference data and validation for the international layer — see [`INTERNATIONAL.md`](INTERNATIONAL.md) |
| `geo/normalize.js`, `geo/import.js`, `geo/service.js`, `geo/search.js` | GeoNames import, location validation, `suggestDestinations` / `resolveDestinations` (fuzzy, tolerant, ranked), proximity via Haversine |
| `analytics.js` | `computeKpis(db, { from, to })` — administrative KPIs, mathematically documented definitions, zero-safe |
| `receipt.js` | `renderReceiptHtml(booking, { guest, property })` — standalone A4 HTML receipt from stored snapshots |
| `rewards.js` | Coin value ¥0.10, earning `floor(subtotal / 1000)` per paid booking, `FEEDBACK_COINS = 100`, `REDEEM_TIERS` (200/500/1000), `AWARDS` (6), `couponValidity`, `couponDiscountCents`, `issueCoupon` |
| `mailer.js` | Outbox: `queueEmail()` + builders (confirmation, host notice, cancellation, review request, review, welcome) written to `emails` |
| `utils.js` | `ApiError`, date helpers, `validateStayRange`, serializers (`serializeUser`, `serializeProperty`, `serializeBooking` incl. `paymentCurrency` / `paymentAmount` / `paymentRate`, `profileFor`) |
| `routes/*.routes.js` | See endpoint table §5 |
| `seed.js` | Demo data: 5 accounts, 9 listings in 5 countries (7 approved, 2 pending), bookings in different states, coupons, awards, e-mails, location requests |

---

## 4. Money model (single source of truth)

| Concept | Stored where | Meaning |
| --- | --- | --- |
| Base amount | every `*_cents` column, integer **CNY cents** | CNY is the platform reporting currency |
| Property (stay) currency | derived at read time from the listing's country (`countries.currency_code`) and returned by `serializeProperty` as `currency`/`currencyName`; snapshotted on the booking as `bookings.currency` | the local currency the host prices in |
| Display currency | `users.display_currency` + `localStorage` `staydirect_display_currency` | the guest's preferred viewing currency; **indicative** only |
| Transaction currency | `bookings.payment_currency`, `payment_rate`, `payment_amount` (plus `payments.charge_currency`, `charge_amount`, `charge_rate`) | the currency the guest actually pays in and the rate used at that moment |
| Historical FX rate | `bookings.fx_rate` (stay currency), `payment_rate` (transaction currency), `tax_amount`/`tax_details`, `commission_rate` | snapshots that never change after creation |

Rounding policy (`server/src/money.js`, mirrored in `client/src/format.js`):

- each **line** is converted once to integer minor units of the target currency: `toMinorUnits(cents, rate, decimals)` = `Math.round(cents / 100 × rate × 10^decimals)`;
- decimals: 2 for most currencies, **0** for zero-decimal currencies (KES, NGN, XAF, JPY …);
- totals are the **sum of already-rounded lines**, so `unit × nights` always reconciles with the subtotal;
- commission is `commissionOf(subtotalCents, 300)` — integer arithmetic `round(subtotal × 300 / 10000)`;
- guest service fee is **0**: commission is charged on the host subtotal only (after coupon discount, before taxes, which are passed through).

Regression example (unit test `money policy` in `server/tests/v9.test.js`): MAD 2,583.24 × 3 nights = **7,749.72** (naive floating point gives 7,749.71).

---

## 5. REST API (64 endpoints in 10 routers)

| Router | Mount | Endpoints |
| --- | --- | --- |
| `auth.routes.js` | `/api/auth` | `POST /register`, `POST /login`, `POST /logout`, `GET /me`, `PUT /profile`, `POST /password` |
| `properties.routes.js` | `/api/properties` | `GET /` (filters: `q`, destination, country, region, district, cityId, type, guests, checkIn/checkOut, near/radius, sort, page), `GET /:id`, `GET /:id/recommendations` |
| `bookings.routes.js` | `/api/bookings` | `POST /`, `GET /me`, `GET /:id/receipt`, `POST /:id/check-in`, `POST /:id/check-out`, `POST /:id/cancel`, `POST /:id/review` |
| `partner.routes.js` | `/api/partner` | `GET /properties`, `POST /properties`, `PUT /properties/:id`, `DELETE /properties/:id`, `GET /properties/:id/blocked-dates`, `POST /properties/:id/blocked-dates`, `DELETE /properties/:id/blocked-dates/:blockId`, `GET /bookings`, `POST /bookings/:id/cancel`, `POST /bookings/:id/check-in`, `POST /bookings/:id/check-out`, `GET /summary` |
| `admin.routes.js` | `/api/admin` | `GET /properties`, `POST /properties/:id/approve`, `POST /properties/:id/grade`, `POST /properties/:id/reject`, `GET /analytics` (v9), `GET /stats`, `GET /location-requests`, `POST /location-requests/:id/approve`, `POST /location-requests/:id/reject` |
| `rewards.routes.js` | `/api/rewards` | `GET /summary`, `POST /redeem` |
| `emails.routes.js` | `/api/emails` | `GET /`, `POST /:id/read` |
| `geo.routes.js` | `/api/geo` | `GET /countries`, `GET /countries/:code`, `GET /countries/:code/regions`, `GET /regions/:id/districts`, `GET /destinations` (v9), `GET /cities`, `GET /nationalities`, `GET /describe`, `POST /location-requests` |
| `intl.routes.js` | `/api/intl` | `GET /currencies`, `GET /currencies/:code`, `GET /phone-codes`, `GET /phone/validate`, `GET /address-formats`, `GET /address-format/:country`, `GET /address/validate-postal`, `GET /locales`, `GET /taxes`, `GET /payment-methods`, `GET /landmarks`, `GET /summary`, `GET /locale/:code` |
| `recommendations.routes.js` | `/api/recommendations` | `GET /` |
| `app.js` | `/api` | `GET /config`, `GET /health` |

Role guard summary: public (browse, geo, intl, config, health); `requireAuth` (book, my trips, receipt, review, cancel, profile, rewards, e-mails, check-in/out); `requireRole('partner')` (partner router); `requireRole('admin')` (admin router). Owners still see only their own rows (every partner query filters `owner_id = req.user.id`, receipts allow the guest, the listing's host or an admin).

---

## 6. Frontend

| Area | Files | Notes |
| --- | --- | --- |
| Shell | `App.vue`, `main.js`, `router.js` | `<main id="main">` skip-link target; router guards `requiresAuth`, `role`, `guestOnly` via `auth.init()`; `homeForRole()` |
| Navigation | `NavBar.vue` | Skip link, wrapping link row, language + currency switchers (`.nav-intl`), guest coin chip, account menu (`data-testid="account-menu-button"` / `account-menu`, `aria-haspopup="menu"`, `role="menu"`, items `role="menuitem"`, guest reward redemption tiers `.account-redeem-item`), mobile toggle (`data-testid="nav-toggle"`, `aria-expanded`, `aria-controls="main-nav-links"`), Escape and click-outside close, focus returns to the button |
| Booking | `BookingWidget.vue`, `BookingReceipt.vue` | Live breakdown from rounded lines, coupon, 22 payment methods (`.pay-option[data-gateway]`), localised validation, confirmation card, collapsible `<details class="receipt-details">` containing the receipt and a **Print / Save as PDF** button (`data-testid="print-receipt"` → `window.print()`) |
| Localisation | `i18n/index.js`, `LanguageSwitcher.vue`, `CurrencySwitcher.vue` | 4 locales, 231 keys each, `t()`, `setLocale()`, `coverageReport()`, `reportMissingKey()`, RTL flag |
| Search & geo | `GeoSearchSelect.vue`, `GeoPicker.vue`, `NationalityPicker.vue`, `LocationRequestModal.vue`, `PhoneInput.vue`, `LocalTime.vue` | ARIA combobox, cascade, multi-select nationalities |
| Listings | `PropertyCard.vue`, `PropertyCover.vue`, `StayRail.vue`, `PropertyForm.vue`, `BlocksModal.vue`, `GradeBadge.vue`, `BrandLogo.vue` | Cover photo with descriptive `alt` and fallback chain, scroll rail, photo editor, grade badge |
| Views | `HomeView`, `HostsView`, `ExploreView`, `PropertyView`, `AuthView`, `TripsView`, `RewardsView`, `ProfileView`, `PartnerView`, `AdminView` | Admin has the **Business intelligence** panel (`data-testid="bi-panel"`, `bi-from` / `bi-to`, KPI grid, destinations bars, top properties, 12-month trend) |
| Styles | `styles.css` | CSS variables, focus-visible ring, `[dir="rtl"]` mirrors, `@media print` receipt-only A4 layout (`.receipt-sheet`), responsive breakpoints 1020 / 760 / 520 px |

---

## 7. Security model

| Concern | Implementation |
| --- | --- |
| Password storage | scrypt (N=32768, r=8, p=3, keylen 64), per-user 16-byte random salt, constant-time compare (`timingSafeEqual`), format `scrypt$N$r$p$salt$hash`; legacy `salt:hash` re-hashed on next login |
| Session token | `base64url(payload).base64url(HMAC-SHA256(payload, TOKEN_SECRET))`, payload `{ sub, role, iat, exp, tv }`, TTL 7 days |
| Revocation | `POST /api/auth/logout` increments `users.token_version`; `POST /api/auth/password` changes the hash and increments the version; `verifyToken` rejects any token whose `tv` differs or that was issued before `password_changed_at`. `sessions` audit table records login/register/logout/password_change |
| Authorisation | `requireRole(...)` on every privileged route; ownership checks inside handlers; grading admin-only; partner cannot set `grade` (400 field error) |
| Injection | every query uses prepared statements with bound parameters; only whitelisted ORDER BY fragments are interpolated; `LIKE` input is escaped |
| Input limits | JSON body ≤ 100 kB; string lengths, enumerations and numeric ranges validated; dates must be real calendar dates in `YYYY-MM-DD` |
| Payment data | raw card number, CVV, IBAN, UPI ID, phone and e-mail are **never stored** — only masked labels (`Visa •••• 4242`, `SEPA •••• 3000`), last digits where useful and sandbox references (`SD-CARD-…`); CVV is validated and discarded with the request |
| Secrets | none committed (`TOKEN_SECRET` env, dev default documented as change-me); private DB files, `SD/` copies, exports and credentials are git-ignored |
| Personal location data | nationality/residence optional and returned only to the owner; admin sees anonymous aggregates |
| Transport | local HTTP only; production would terminate TLS in front of Express |

---

## 8. Booking life cycle & data integrity

```
pending listing ──admin approve──▶ approved ──guest books──▶ confirmed ──both check in──▶ checked_in ──both check out──▶ completed
                 └─admin reject──▶ rejected                         │                                                    │
                                                                    └──cancel (before check-in)──▶ cancelled            └──review (once)
confirmed/checked_in with check_out < today ──settlePastBookings()──▶ completed
```

- **Transactions**: every multi-row write (booking + payment + coupon + coins + awards + e-mails; cancellation + refund + coupon restore + coin reversal; approval + grade) runs inside `db.transaction()`.
- **Overlap rule**: half-open interval `[check_in, check_out)`; SQL `check_in < :out AND check_out > :in` on active statuses; adjacency allowed.
- **Status transitions** are checked in the handler: only a `confirmed` booking can be cancelled (otherwise `409 INVALID_STATUS`), check-out requires `checked_in`, and a repeated confirmation returns `409 ALREADY_CHECKED_IN` / `ALREADY_CHECKED_OUT`.
- **Idempotency guards**: one review per booking (`UNIQUE booking_id`), awards inserted `ON CONFLICT DO NOTHING`, coupon marked `used` inside the same transaction.

Full table-level detail: [`DATABASE.md`](DATABASE.md).

---

## 9. International layer (summary)

- **Currencies**: `exchange_rates` table (166 currencies) seeded from `server/data/intl/exchange-rates.json` (open.er-api.com snapshot dated 2026-12-23, *indicative* rates per 1 CNY). Display conversion is one-way (CNY → target) at the snapshot rate; actual charges store their own rate.
- **Languages**: en / fr / sw / ar in `client/src/i18n/index.js`; Arabic switches `dir="rtl"`; settings persist in `localStorage` and on the user profile (`locale`, `display_currency`).
- **Local rules data**: 55 address formats, 54 tax rules + 20 accommodation regulations, 112 landmarks, phone dial codes for 250 countries/territories.

Details and known gaps: [`INTERNATIONAL.md`](INTERNATIONAL.md).

---

## 10. Key decisions and trade-offs

| Decision | Why | Trade-off |
| --- | --- | --- |
| SQLite + `better-sqlite3` (synchronous) | zero-config single file; transactions serialise writes so overlap checks are race-free without locking code | single process; not for multi-instance deployment |
| Integer CNY cents everywhere | exact money arithmetic; no float drift | every display conversion must go through `money.js` / `format.js` |
| HMAC stateless tokens + `token_version` | no server session store needed; logout still revocable | revocation is all-or-nothing per user (all devices) |
| Sandbox payment adapters | no paid services, reproducible demos and tests | no real money movement; `payments.js` would be replaced by provider calls |
| In-app e-mail outbox | works offline, testable | no real SMTP delivery |
| Hand-written CSS | no UI framework weight, full control of RTL and print | more CSS to maintain |
| i18n as a plain JS dictionary | zero dependencies, tree-shakeable, `coverageReport()` in tests | secondary pages still partly English (documented) |
| Data-driven fuzzy search in JS | typo tolerance across 70k cities without FTS extensions | in-memory scoring per request; fine at this scale |
