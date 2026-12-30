# StayDirect — Final Project Report (Version 9)

**Project:** StayDirect — a direct-booking marketplace for independent stays (abodes, villas, casas and inns), with a flat 3 % host commission.
**Version:** 9.0 — Technical completion and academic readiness
**Repository:** `/Users/pro/WorkBuddy AI/spaces/2026_12_15_18-25-52/staydirect` — branch `feature/staydirect-v9`, based on commit `799dcd5` (tag `v8.0.0-baseline`). No remote is configured; nothing has been pushed.
**Date:** 27 December 2026
**Report status:** describes the code and the verification results actually present in the repository. Test results are in [`docs/TEST_REPORT.md`](TEST_REPORT.md); the requirement-by-requirement traceability is in [`docs/ASSESSMENT_MATRIX.md`](ASSESSMENT_MATRIX.md).

---

## 1. Introduction

StayDirect lets a traveller search for a stay by destination and dates, book it directly with the host, pay through a sandbox payment method in a currency they choose, and receive a printable receipt. Hosts list their properties (each listing is approved and graded by an administrator before it goes live), see their payouts and confirm check-in and check-out. The platform keeps a flat **3 % commission** on the host's subtotal — never on taxes, never charged to the guest.

The project started in v1 as a study-room booking site and was reshaped over nine versions: v2 introduced the 3 % StayDirect theme, v3 the Abode/Villa/Casa/Inn vocabulary and official grading, v4 the guest-focused home page and host page, v5 payment methods, two-sided check-in/out, coins, awards, coupons and e-mail confirmations, v6 stay photos and the horizontal scroll rail, v7 global geographical data and nationality management, v8 internationalisation (four languages, 166 currencies, taxes, phone and address formats, 22 payment methods, local time, recommendations) and **v9 the final academic and technical upgrade** documented here.

Version 9 was about correctness and trust rather than new features: money is rounded once per amount in integer minor units, the server is authoritative on every price and date, a booking's currency snapshot never moves, sessions can be revoked, the admin has a business-intelligence panel, receipts are printable, the interface is accessible and the whole stack has automated tests and browser journeys behind it. All existing work was preserved; the baseline commit `799dcd5` is untouched and reachable through tag `v8.0.0-baseline`.

## 2. Background and problem statement

Independent hosts — guest-house owners, families with a spare abode, small inns — depend on large booking platforms that charge 15–25 % commission, obscure the final price (service fees, taxes, currency conversion added at checkout) and bury the host behind a ranking algorithm. Guests, in turn, see a price in one currency and are charged in another, and they often cannot tell whether the total they saw is the total they will pay.

StayDirect takes the opposite position:

- **One transparent fee.** A flat **3 %** of the host's nightly subtotal + cleaning fee (after coupon), charged to the host. The guest pays the subtotal plus taxes and a **zero** guest service fee.
- **A final price the server computes.** The browser may display any currency, but the server recomputes the total from the listing's price, the dates, its own tax rules and its own exchange-rate table. Any amount sent by the client is ignored.
- **Local identity.** Every listing and guest is placed with structured geography (country → region → district → city) and a nationality distinct from the country of residence; prices are shown in the stay's local currency, converted with the currency's own number of decimal places (0 for KES/JPY, 3 for BHD/KWD/OMR/TND/JOD, 2 otherwise).
- **A booking you can prove.** Each booking stores the exchange rates, tax breakdown and commission rate used at the moment of payment; a later rate change never alters it; the guest can print an A4 receipt with every required field.

The problem statement therefore has five parts: (1) transparent, auditable money; (2) reliable availability and date validation; (3) secure authentication and server-enforced permissions; (4) a working multilingual, multi-currency, multi-country experience; and (5) evidence that all of it works.

## 3. Project objectives

| # | Objective | How v9 meets it | Evidence |
| --- | --- | --- | --- |
| O1 | Preserve all previous work | v1–v8 remain in git history; `799dcd5` tagged `v8.0.0-baseline`; v9 is a separate branch | `git log`, `docs/CHANGELOG.md` |
| O2 | Money that reconciles | Integer minor units; one rounding step per amount; MAD 1,680.00 CNY → 2,583.24 per night → 7,749.72 for 3 nights (not 7,749.71) | `server/src/money.js`, test 31 |
| O3 | Server-authoritative pricing | `POST /api/bookings` recomputes subtotal, commission, taxes and totals; tampered body ignored | `bookings.routes.js`, test 36 |
| O4 | Immutable snapshots | `currency`, `fx_rate`, `payment_currency`, `payment_rate`, `payment_amount`, `tax_amount`, `tax_details`, `commission_rate` frozen at booking | test 37 |
| O5 | Reliable date/capacity rules | Past, same-day, reversed and impossible dates rejected with field errors; check-out auto-adjusts in the UI | test 35, journey J02b |
| O6 | Tolerant search | `GET /api/geo/destinations?q=` across country, city and property name; "Nairboi" → Nairobi; `q=` on `/api/properties` combines with dates and guests | `server/src/geo/search.js`, tests 39–40 |
| O7 | Secure auth | scrypt (N=32768, r=8, p=3, 64-byte key); JWT with `tv`; logout and password change bump `token_version`; `sessions` audit | `server/src/auth.js`, tests 32, 42 |
| O8 | Role permissions on the server | `guest` / `partner` / `admin`; `requireRole`; ownership checks; receipt restricted to guest, owning host, admin | tests 33, 38 |
| O9 | Admin business intelligence | `GET /api/admin/analytics` → KPIs, destinations, top properties, monthly series; empty and zero-safe | `server/src/analytics.js`, test 41, journey J07 |
| O10 | Printable receipt | Server-rendered A4 HTML + on-screen `BookingReceipt` | `server/src/receipt.js`, test 38, `docs/screenshots-v9/12-receipt-print-view.pdf` |
| O11 | International experience | 4 languages × 231 keys incl. Arabic RTL; 166 currencies; 22 payment methods; per-country taxes, phone and address formats | `docs/INTERNATIONAL.md`, journeys J08–J09 |
| O12 | Accessibility & UI quality | Skip link, ARIA account menu with Escape-to-close, focus-visible rings, alt text, no horizontal scroll at 390 px | `NavBar.vue`, `styles.css`, journey J11 |
| O13 | Automated evidence | 42 server tests, 12 Playwright journeys, fresh-install check, 26 screenshots + 1 PDF | `docs/TEST_REPORT.md`, `docs/test-results/e2e-results.json` |
| O14 | Academic documentation | README, this report, traceability matrix, architecture, database, internationalisation, test report, demo guide, changelog, Q&A pack | `docs/` |

## 4. Business model

- **Revenue:** StayDirect keeps **3 % of the host's subtotal** — defined as (nightly rate × nights) + cleaning fee − coupon discount. The rate is stored in basis points (`commissionRate: 0.03` → 300 bp) and applied with integer arithmetic: `commissionOf(subtotalCents, rateBp) = Math.round(subtotal × rateBp / 10000)`.
- **Taxes are never in the commission base.** Taxes computed for the stay's country (VAT, city tax, tourism levy, service charge — 54 rules across countries) are added to the guest's total and passed through; `commission + payout === subtotal` is asserted in test 36.
- **The guest pays no service fee.** `guestServiceFee` is 0; the guest's total is `subtotal + taxes`.
- **Example (South Africa, from test 36):** 3 nights × 500 + 100 cleaning = subtotal 1,600 (CNY basis); commission 3 % = 48.00; host payout 1,552.00; VAT 15 % = 240.00; guest total 1,840.00. Stay currency ZAR; `fx_rate` from `exchange_rates`.
- **What the host sees:** the payout (`payoutAmount`) and, per booking, the commission and its rate. What the admin sees: GMV (Σ subtotal of eligible bookings), eligible commission revenue (Σ commission of eligible bookings), payouts, taxes.
- **Rewards as growth loop (not revenue):** guests earn 1 coin per ¥10 of booking, coins redeem into coupons, and five awards (First Journey, Explorer, Globetrotter, Feedback Star, Coin Collector) plus a welcome coupon and a +100-coin reward for feedback. Coupons reduce the subtotal *before* commission, so the host and StayDirect share the discount.

## 5. Functional requirements

| ID | Requirement | Implemented in | Verified by |
| --- | --- | --- | --- |
| FR1 | Register / sign in / sign out; password change | `routes/auth.routes.js`, `auth.js`, `AuthView.vue` | tests 32, 33; J01 |
| FR2 | Browse and search stays by destination, dates, guests, type, country/region/city, proximity, free text `q` | `routes/properties.routes.js`, `ExploreView.vue`, `geo/search.js` | tests 15–19, 27, 28, 39, 40; J02 |
| FR3 | Stay detail with gallery, local time, distances, recommendations | `PropertyView.vue`, `intl/recommendations.js`, `LocalTime.vue` | tests 24, 27, 28 |
| FR4 | Book with date and capacity validation; check-out auto-adjust | `BookingWidget.vue`, `bookings.routes.js` | test 35; J02b, J03 |
| FR5 | Pay with one of 22 sandbox methods, in the chosen currency | `payments.js`, `BookingWidget.vue` | tests 11, 26, 36, 37; J03 |
| FR6 | Booking confirmation, e-mail outbox and inbox, printable receipt | `mailer.js`, `receipt.js`, `BookingReceipt.vue`, `TripsView.vue` | tests 14, 38; J03 |
| FR7 | Cancel (guest or host) with refund reference, coupon restore, coin reversal | `bookings.routes.js`, `partner.routes.js` | tests 9, 12; J05 |
| FR8 | Two-sided check-in / check-out | `bookings.routes.js` | test 13 |
| FR9 | Reviews after completion: rating, comment, +100 coins | `bookings.routes.js`, `TripsView.vue` | test 13 |
| FR10 | Host lists properties (pending → admin approval → grade), blocks dates, manages bookings | `partner.routes.js`, `PartnerView.vue`, `PropertyForm.vue` | tests 2–5, 8, 18; J06 |
| FR11 | Admin approves / rejects / grades, reviews missing-location requests, sees analytics | `admin.routes.js`, `AdminView.vue`, `analytics.js` | tests 10, 20, 41; J07 |
| FR12 | International: 4 languages, RTL, 166 currencies, per-country taxes/phone/address | `i18n/index.js`, `intl/*`, `exchange_rates` | tests 21–26; J08, J09 |
| FR13 | Missing-location suggestion flow | `location_requests`, `LocationRequestModal.vue` | test 20 |

## 6. Non-functional requirements

| ID | Requirement | How it is met |
| --- | --- | --- |
| NFR1 | **Security** | scrypt password hashes with transparent legacy rehash; JWT `{sub, role, iat, exp, tv}` verified against `users.token_version`; logout/password change revoke all earlier tokens (401); parameterised SQL everywhere; no raw card/CVV/PIN stored; roles enforced server-side; analytics payload carries no personal e-mail |
| NFR2 | **Correctness of money** | integer minor units (`money.js`, `format.js`); single rounding per amount; snapshot columns; `decimalsFor` per currency |
| NFR3 | **Reliability** | bookings created inside a SQLite transaction with overlap checks → 409 with a friendly message; a failing payment leaves no booking, no payment row, no coupon consumed |
| NFR4 | **Usability** | guest-first home page; clear field-level error messages localised (19 `err.*` keys); auto-adjusting dates; focus rings; skip link |
| NFR5 | **Accessibility** | ARIA menu pattern (`aria-haspopup`, `aria-expanded`, `aria-controls`, `role="menu"`, Escape closes and refocuses), labelled inputs, alt text, RTL mirroring, 390 px layout without horizontal scroll |
| NFR6 | **Internationalisation** | 4 locales × 231 keys at 100 %; `dir="rtl"` for Arabic; `lang` attribute and title updated on switch; locale persisted (`staydirect_locale`) and saved on the profile |
| NFR7 | **Performance & footprint** | Vite production bundle ~183 kB JS (66 kB gzip); SQLite embedded, no external services; FX snapshot bundled (no runtime network call) |
| NFR8 | **Testability** | 42 `node:test` tests against temporary databases; 12 Playwright journeys against a seeded temp DB; `data-testid` hooks |
| NFR9 | **Portability** | Node 22 + npm; `npm run setup` → `npm run build` → `npm start`; verified on a clean copy |
| NFR10 | **Maintainability & honesty** | module boundaries (`money`, `analytics`, `receipt`, `payments`, `geo/search`, `intl/*`); docs state known gaps (two PARTIAL rows, sandbox payments, bundled FX) |

## 7. System architecture

```
┌──────────────────────────── Browser (Vue 3 SPA, Vite) ────────────────────────────┐
│  views/ (10)  ←  stores/ (9 Pinia)  ←  api.js (fetch, JWT header)                  │
│  components/ (18)   i18n/index.js (en, fr, sw, ar · RTL)   format.js (mirror of money.js) │
└──────────────────────────────────────┬─────────────────────────────────────────────┘
                                       │ /api/*  (JSON; /receipt → text/html)
┌──────────────────────────────────────▼─────────────────────────────────────────────┐
│                       Express 4 app (server/src/index.js, app.js)                   │
│  routes/ 10 routers, 64 handlers: auth 6 · bookings 7 · properties 3 · partner 12   │
│           admin 9 · geo 9 · intl 13 · recommendations 1 · rewards 2 · emails 2      │
│  + GET /api/config, GET /api/health                                                 │
│  auth.js (requireAuth, requireRole, optionalAuth) · CORS · JSON · error handler     │
│  domain: money.js · analytics.js · receipt.js · payments.js · mailer.js             │
│          geo/{import,normalize,search,service}.js · intl/{address,data,locales,     │
│          currencies,landmarks,phone,taxes,recommendations}.js                       │
│  migrate.js → schema.sql + migrations 001…004 (schema_migrations)                   │
└──────────────────────────────────────┬─────────────────────────────────────────────┘
                                       │ better-sqlite3 (synchronous)
                              server/data/staydirect.db  (25 tables, 42 FKs)
                              server/data/geo/*          (GeoNames, mledoze/countries)
                              server/data/intl/exchange-rates.json (166 currencies, 2026-12-23)
```

**Request flow (booking):** `BookingWidget` → `POST /api/bookings` with `{ propertyId, checkIn, checkOut, guests, couponCode?, payment: { gateway, currency, … } }` → `requireAuth, requireRole('guest','partner')` → `validateStayRange` (real dates, check-in ≥ today, check-out > check-in, ≤ 30 nights, guests 1…capacity) → `db.transaction`: overlap + blocked-date checks → recompute `subtotalCents`, `commissionCents`, taxes, `totalCents`, convert with `toMinorUnits(cents, rate, decimalsFor(currency))` → `validatePayment` (sandbox) → insert booking, payment, coupon use, coins, e-mails → `201 { booking, payment: { gateway, reference, methodLabel, amount, … } }`.

**Key design decisions:** server-authoritative amounts; snapshots stored, not derived; single rounding step; stateless token + version counter for revocation; analytics computed by SQL over eligible statuses only; search as pure functions (`editDistance`, `similarity`, `suggestDestinations`) so it is unit-testable; the client mirrors `money.js` in `format.js` only for display.

More detail: [`docs/ARCHITECTURE.md`](ARCHITECTURE.md).

## 8. Database design

- **Engine:** SQLite via `better-sqlite3` ^13.2.0 (synchronous, single file `server/data/staydirect.db`, WAL mode).
- **Size:** **25 tables** (plus `sqlite_sequence`), **42 foreign keys** across 20 tables, **4 migrations** recorded in `schema_migrations (id PK, applied_at)`.
- **Migrations:** `001_geo_schema.sql` (geo tables + columns), `002_geo_columns.js` (columns/backfill in JS), `003_international.js` (exchange rates, address formats, tax rules, regulations, landmarks, payment gateway CHECK widened, user locale/display currency/phone, booking payment snapshot columns), `004_session_revocation.js` (`users.token_version`, `users.password_changed_at`, `sessions`). All are idempotent and non-destructive (tests 29–30, 42).

| Group | Tables |
| --- | --- |
| People & access | `users`, `sessions`, `user_nationalities` |
| Marketplace | `properties`, `blocked_dates`, `bookings`, `payments`, `reviews` |
| Promotions | `coupons`, `user_awards`, `coin_transactions` |
| Messaging | `emails` |
| Geography | `countries`, `nationalities`, `admin1`, `admin2`, `cities`, `location_requests`, `geo_imports` |
| International reference | `exchange_rates`, `address_formats`, `tax_rules`, `country_regulations`, `landmarks` |
| Meta | `schema_migrations` |

**Money columns:** `properties.price_per_night`, `cleaning_fee` are INTEGER cents (CNY basis); `bookings.nightly_rate`, `cleaning_fee`, `discount_amount`, `subtotal`, `tax_amount`, `commission_amount`, `payout_amount` and `total_amount` are stored as INTEGER minor units (CNY basis; e.g. 216000 = ¥2,160.00, 6480 = ¥64.80 commission); `payments.amount` is also integer CNY minor units; `payments.local_amount`, `charge_amount`, `refund_amount` and `bookings.payment_amount` are REAL amounts in their snapshot currency (e.g. ZAR 49,752.58), paired with the currency and the rate. `commission_rate`, `fx_rate` and `payment_rate` are REAL snapshots.

**Invariants:** a booking's snapshot columns never change after insert (test 37); `payments.reference` unique; one review per booking (`reviews.booking_id` unique); one award per user and code; `coupons.code` unique; `exchange_rates.code` PK = ISO 4217 (166 rows, `decimals` 0–3).

**Seed data (`server/src/seed.js`, relative to today):** 5 users (admin, 2 partners, 2 guests), **9 listings** (7 approved, 2 pending) across 6 countries, 8 bookings (2 completed, 5 confirmed, 1 cancelled), 8 payments, 25 e-mails, 2 reviews, 3 coupons, 2 location requests, 1 blocked range, 10 user awards, 9 coin transactions. The user's working database additionally contains one listing created during manual testing (10 listings total); that is not part of the seed.

Full data dictionary: [`docs/DATABASE.md`](DATABASE.md).

## 9. Frontend implementation

Vue 3 (`<script setup>`) + Pinia + Vue Router + Vite. **10 views** (`HomeView, ExploreView, PropertyView, HostsView, AuthView, TripsView, RewardsView, ProfileView, PartnerView, AdminView`), **18 components** (`BlocksModal, BookingReceipt, BookingWidget, BrandLogo, CurrencySwitcher, GeoPicker, GeoSearchSelect, GradeBadge, LanguageSwitcher, LocalTime, LocationRequestModal, NationalityPicker, NavBar, PhoneInput, PropertyCard, PropertyCover, PropertyForm, StayRail`), **9 stores** (`admin, auth, bookings, emails, geo, intl, partner, properties, rewards`). Routes are guarded by `meta.requiresAuth` / `meta.role` / `meta.guestOnly`.

- **BookingWidget** — the booking preview is kept: dates with automatic check-out adjustment (`if (form.checkOut <= value) form.checkOut = addDaysISO(value, 1)`), guests, coupon, currency (defaults to the user's `displayCurrency`, else stay currency), payment method picker filtered by country, field-level validation messages from `err.*` keys, and a breakdown showing subtotal, taxes, total and the chosen payment currency.
- **NavBar** — brand logo, main navigation, language and currency switchers, sign-in, and the account drop-down (`account-menu-button`, `account-menu`, `role="menu"`, `role="menuitem"`, Escape refocuses the button); skip link to `#main`; hamburger with `aria-expanded` for mobile.
- **AdminView** — "Business intelligence" panel is the first card on the dashboard: `data-testid="bi-panel"`, `bi-from`/`bi-to` date inputs, `.bi-filter` form, `.bi-kpis` tiles, `.bi-dest-row` destination rows, empty state "No bookings in this period", reset button.
- **TripsView** — trips list and inbox tabs, cancel with confirmation, review modal, receipt view/print.
- **PartnerView** — "Host dashboard" with "My listings" and "bookings" tabs, listing form with suggested grade only, blocked-dates modal, check-in/check-out actions.
- **i18n** — `t(key, params)` with fallback to English then the key; `setLocale` persists and applies `document.documentElement.lang`, `dir` and the title; `coverageReport()` reported 231/231/231/231 when executed.
- **Styling** — one `styles.css` with CSS variables, `.btn:focus-visible, .input:focus-visible, .select:focus-visible` rings, RTL mirroring for `[dir="rtl"]`, responsive breakpoints down to 390 px.

## 10. Backend implementation

Express 4, ES modules, `server/src/index.js` → `app.js`. **64 route handlers in 10 routers** plus `GET /api/config` and `GET /api/health` in `app.js`.

| Area | Modules | Notes |
| --- | --- | --- |
| Auth | `auth.js`, `routes/auth.routes.js` | scrypt `{N:32768, r:8, p:3, keylen:64}`; `signToken` payload `{sub, role, iat, exp, tv}`; `verifyToken` compares `tv` with `users.token_version` and checks `password_changed_at`; `POST /logout` bumps the version, returns `{revoked:true}`, idempotent (`revoked:false`); `POST /password` validates the current password (401 `INVALID_CREDENTIALS`, `fields.currentPassword`), the new one ≥ 8 chars with letter and digit, bumps the version, returns fresh `{token, user}` |
| Bookings | `routes/bookings.routes.js` | `POST /`, `GET /me`, `GET /:id/receipt`, `POST /:id/check-in`, `/:id/check-out`, `/:id/cancel`, `/:id/review` |
| Properties | `routes/properties.routes.js` | public list (`q`, country/region/city, `near`, `radius`, `sort`, `checkIn`, `checkOut`, `guests`, `type`, paging) and detail; the availability filter excludes overlapping confirmed bookings and blocked ranges |
| Partner | `routes/partner.routes.js` | `router.use(requireAuth, requireRole('partner'))`; own listings CRUD (`grade` in the body → 400 "Only the StayDirect grading team can assign an official grade. You can suggest a grade instead."), blocked dates, bookings, check-in/out, cancel, summary |
| Admin | `routes/admin.routes.js` | `router.use(requireAuth, requireRole('admin'))`; approve/reject/grade, stats, analytics, location requests |
| Geo | `routes/geo.routes.js`, `geo/*` | countries, nationalities, regions, districts, cities, describe, destinations (tolerant), missing-location submission |
| Intl | `routes/intl.routes.js`, `intl/*` | currencies, taxes, phone codes, address formats, landmarks, time zones |
| Rewards / emails / recommendations | `rewards.routes.js`, `emails.routes.js`, `recommendations.routes.js` | coins, awards, coupons, inbox, nearby stays |
| Money | `money.js` | `decimalsFor`, `toMinorUnits`, `fromMinorUnits`, `convertCents`, `discountInMinorUnits`, `lineMinor`, `commissionOf` |
| Analytics | `analytics.js` | `computeKpis(db,{from,to})` → `{kpis, destinations, topProperties, monthly, empty, definitions}`; eligible statuses `confirmed`, `checked_in`, `completed`; `from`/`to` inclusive on `check_in`, default last 12 months; empty window → `empty:true`, rates `null` |
| Receipt | `receipt.js` | `renderReceiptHtml(booking,{guest,property})`, `formatMoney`; A4 `@page`, print button, PAID/CANCELLED/REFUNDED pill |
| Payments | `payments.js` | 22 gateways (`PAYMENT_GATEWAYS`, `GATEWAY_IDS`, `gatewayInfo`, `publicGateways`, `methodsForCountry`, `IDEAL_BANKS`, `validatePayment`) → reference `SD-<PREFIX>-<10hex>`, `refundReference` |
| Mailer | `mailer.js` | writes `emails` rows (outbox), never SMTP |

Errors: JSON `{ error: { code, message, fields? } }` with the HTTP status; validation failures carry per-field messages; errors are friendly ("Sorry, those dates were just booked by someone else…", "The host has closed one or more of those dates…").

## 11. Internationalisation

Details: [`docs/INTERNATIONAL.md`](INTERNATIONAL.md).

- **Languages:** English, French, Swahili, Arabic — **231 keys each**, 100 % coverage (`coverageReport()` executed: `en 231, fr 231, sw 231, ar 231`). Arabic sets `dir="rtl"`; the stylesheet mirrors the layout for `[dir="rtl"]`. Locale is stored in `localStorage` (`staydirect_locale`) and on the user profile (`users.locale`); `intl.applyUserPreferences(user)` runs from the NavBar watch on `auth.user`. v9 added 19 `err.*` keys and 11 `geo.*` keys (was 201).
- **Scope honesty:** the header, footer, home page, search, listing cards, booking widget, checkout and receipt are translated; the secondary host/admin/rewards pages still use English labels (stated as a known gap).
- **Currencies:** 166 rows in `exchange_rates` (ISO 4217 code, name, symbol, decimals, rate per 1 CNY, `updated_at`, `source` = open.er-api.com, snapshot 2026-12-23). `decimalsFor(code, meta)` uses the currency's own precision (KES/JPY 0; BHD/KWD/OMR/TND/JOD 3). Refresh: `npm run fx:update --prefix server`, `npm run fx:import --prefix server`.
- **Three currency roles:** display currency (viewer preference, indicative), stay currency (`bookings.currency`, from the country's `currency_code`), transaction currency (`bookings.payment_currency` / `payments.charge_currency`, what the guest pays).
- **Taxes and regulations:** `tax_rules` (54 rules: percent, per-guest-night, per-night; basis points), `country_regulations` (20 rows), preview via `GET /api/intl/taxes?country=…`, itemised in the booking as `tax_amount` / `tax_details`.
- **Geography:** 250 countries/territories, 254 nationalities (incl. Stateless and the status categories), 3,803 admin1, 47,802 admin2, 70,271 cities (population > 5,000), 112 landmarks. Datasets: GeoNames (CC BY 4.0) and mledoze/countries (ODbL 1.0). Cascading pickers; nationalities are separate from residence and private to the owner.
- **Phone & address formats:** dial-code picker with E.164 normalisation (`phone_country_code`, `phone_national`, `phone_e164`); per-country labels, field order and postal regex (`address_formats`).
- **Time & proximity:** IANA time zones on cities, `LocalTime` component, distance to airports/city centres/landmarks, nearby-stay recommendations.

## 12. Payment simulation

Payments are **sandbox adapters** — no money moves and no gateway API is called. `server/src/payments.js` defines **22 methods**: Card, Apple Pay, Google Pay, PayPal, M-Pesa, MTN MoMo, Airtel Money, Orange Money, SEPA bank transfer, iDEAL, Bancontact, BLIK, Klarna, UPI, Alipay, WeChat Pay, PayNow, Pix, Boleto Bancário, Mercado Pago, mada and Fawry — each with an id, label, tagline, badge, supported countries and the fields it needs.

`validatePayment(payment)` → `{ fields, gateway, methodLabel, details, reference }`:

- validates the instrument shape (Luhn for cards, expiry in the future, 3–4 digit CVV, phone format, IBAN checksum, e-mail format) and returns field errors;
- masks the method (`details` keeps only masked values; the raw card number and CVV are never stored — test 38 asserts the receipt never contains the full number);
- produces a reference `SD-<PREFIX>-<10hex>` (e.g. `SD-CARD-DA79D282D3` in journey J03) and a refund reference `RF-<PREFIX>-…`;
- `GET /api/config` exposes `publicGateways()`; the widget filters by the stay's country with `methodsForCountry` and shows a "not available here" hint.

At booking: the payment currency is `payment.currency` if valid (in `currencies` or CNY), else the stay currency; `payRate` = the chosen rate; the amount = `fromMinorUnits(toMinorUnits(totalCents, payRate, payDecimals))`; stored on `bookings.payment_currency` / `payment_amount` / `payment_rate` and `payments.charge_currency` / `charge_amount` / `charge_rate`. Test 36 checks the ZAR charge equals the local amount; test 37 pays a ZAR stay in USD and verifies the stored rate and amount survive an exchange-rate change. Journey J03's demo card is `4242 4242 4242 4242`, `12/29`, `123`.

## 13. Commission calculation

1. `grossCents = price_per_night × nights + cleaning_fee`.
2. `discountCents = discountInMinorUnits(grossCents, coupon)` (fixed or percent with min spend and max discount; never below zero).
3. `subtotalCents = grossCents − discountCents` — the **host subtotal**.
4. `commissionCents = commissionOf(subtotalCents, Math.round(config.commissionRate × 10000))` = `Math.round(subtotal × 300 / 10000)`; `payoutCents = subtotalCents − commissionCents`.
5. Taxes are computed on the country's rules against the host subtotal (`computeTaxes(db, country_code, {subtotalCents, nights, guests})`), `totalCents = subtotalCents + taxCents` — the guest's total. `commission + payout === subtotal`, and the commission does not include tax.
6. Conversion: `toMinorUnits(cents, rate, decimals)` for the stay currency and for the payment currency; `commissionRate` is stored on the booking as a snapshot.

Worked example: 3 × 500 + 100 = 1,600; no coupon; commission 48 (3 %); payout 1,552; SA VAT 15 % → 240; the guest pays 1,840. With a 10 % coupon on the same stay the discount is 160, subtotal 1,440, commission 43.20, payout 1,396.80, and the tax is recalculated on 1,440 (by the tax rule). The MAD rounding example: 1,680.00 CNY × 1.53764 = 2,583.2352 → **2,583.24** per night → × 3 = **7,749.72** (naive float: 7,749.71 — not used). Cancelled bookings are excluded from commission totals and analytics (`eligibleStatuses`).

## 14. User permissions

| Role | Can | Cannot |
| --- | --- | --- |
| Anonymous | browse, search, view a listing, suggest a missing location, register, sign in | book, see any personal data, read a receipt (401) |
| Guest (`guest`) | book (`POST /api/bookings`), see own bookings, receipts, cancel own, check-in/out own side, review completed stays, coins/coupons/awards, inbox, profile (locale, display currency, phone, residence, nationalities), change password, logout | access admin/partner routes (403), read or cancel another guest's booking (403), see others' nationalities |
| Partner (`partner`, `partner_type` abode or inn) | own listings (types limited by partner type), suggested grade only, blocked dates, bookings for own listings, check-in/out, cancel with reason, summary, receipts of own listings' bookings | set an official `grade` (400), approve, see analytics, edit others' listings |
| Admin (`admin`) | approve/reject/grade, stats, analytics, location requests, any receipt | book on behalf of another user; no password or payment data is exposed |

Enforcement: `router.use(requireAuth, requireRole(...))` in `admin.routes.js` (admin) and `partner.routes.js` (partner); `POST /api/bookings` `requireRole('guest','partner')`; ownership checks by `guest_id` / `owner_id`. Tests 33 and 38; journey J06 (self-grading blocked with 403).

## 15. Dependent workflows

**Gold path — guest books a stay:**
search (`GET /api/properties?q=…&checkIn&checkOut&guests`) → detail → `BookingWidget` dates (auto-adjust) → sign in → coupon → choose payment method + currency → `POST /api/bookings` (server recomputes; overlap check in the transaction; `validatePayment`) → `201` with booking + payment reference → `emails` rows for guest and host → coins and awards credited → receipt screen (`BookingReceipt`), printable via `/api/bookings/:id/receipt` → Trips list → optional cancel (`POST /api/bookings/:id/cancel` → `RF-…`, coupon restored, coins reversed, dates released) → from the check-in date on, guest and host check in (`checked_in`) → both check out (`completed`) → review (`+100` coins, Feedback Star).

**Host publishes a stay:** partner registers → `POST /api/partner/properties` → `pending` (hidden from search) → admin `POST /api/admin/properties/:id/approve {grade}` → `approved` + official grade → visible in search with the grade badge → host blocks dates / confirms check-in → the summary shows commission only on eligible bookings.

**Admin reviews a suggestion:** anonymous or guest `POST /api/geo/location-requests` → duplicate pending → 409 → admin lists (`status=pending`) → approve (adds a `source='user'` city) or reject with a reason → the new city becomes searchable.

**Session lifecycle:** register/login → token with `tv = users.token_version`, `sessions` row → logout bumps `token_version` → every earlier token gets 401 → login again gives a fresh token → password change bumps again and returns a new token.

**Money lifecycle:** preview in the display currency → booking snapshot (stay currency, FX, taxes, commission, payment currency) → payment `paid` → cancel `refunded` with `RF-…` → analytics counts only eligible statuses.

## 16. Testing and evaluation

Full evidence: [`docs/TEST_REPORT.md`](TEST_REPORT.md).

| Layer | Command | Result |
| --- | --- | --- |
| Server unit/API tests (`node:test`, temp DB per file) | `npm test --prefix server` | **42 / 42 pass**, 0 fail (~8.4 s) |
| Browser journeys (Playwright, headless Chromium) | `npm run build` then `cd e2e && npm install && npm test` | **12 / 12 pass** (~43 s, `ranAt 2026-12-27T06:19:09.465Z`) |
| Production build | `npm run build` | succeeds, `index-…js` 183.31 kB (gzip 66.52 kB) |
| Fresh install on a clean copy | `npm install`, `npm run build`, `npm run reset`, `npm test`, start | 0 vulnerabilities, 42/42, SPA served |
| Console errors in journeys | `assertNoConsoleErrors(page, label)` | none |
| Preliminary screenshots | `node e2e/screenshots.mjs` | 26 PNG + 1 PDF + `manifest.json` in `docs/screenshots-v9/` (manifest `capturedAt 2026-12-27T06:11:06.040Z`) |

The 12 v9 tests (31–42) cover the money policy, scrypt + revocation, roles, setup flow, date/capacity validation, authoritative amounts, currency snapshot, receipt, tolerant search, `q=` filter, analytics and migration 004 (see the README "Testing" section for the assertion table). The 12 journeys are J01 register/sign-in, J02 destination autocomplete + dates, J02b check-out auto-adjust, J03 booking + receipt, J04 overlap guard, J05 cancel → re-bookable, J06 host listing + self-grade blocked, J07 admin approval + BI panel, J08 Arabic RTL + EUR persistence, J09 refresh persistence, J10 server restart persistence, J11 mobile 390×844.

**Evaluation against the brief:** [`docs/ASSESSMENT_MATRIX.md`](ASSESSMENT_MATRIX.md) — 84 rows, **82 PASS, 2 PARTIAL** (R7.5 *full translation of every screen*: header, footer, home, search, cards, checkout, receipt, validation messages and geo placeholders are translated, but several secondary screens — rewards detail panels, partner listing form, some admin tables — still call no `t()` and show English; R7.6 *display-currency conversion on every price*: selector, cards, property page, booking widget and receipt convert, but some secondary tables still show the base amount). Both are scope gaps, not failures; everything else passes. Figures stated in the brief against the repository: views 10/10; components 17 stated → **18** actual; stores 9/9; endpoints 59 stated → **64** router handlers + 2 app routes; tables 24 stated → **25**; foreign keys 36 stated → **42**; migrations 3 stated → **4**; tests 30 stated → **42** + 12 journeys; payment methods 22/22; languages 4/4 with 231 keys each; commission 3 %.

## 17. Challenges and solutions

| Challenge | Solution |
| --- | --- |
| Floating-point rounding made 3 × MAD 2,583.24 show 7,749.71 | Round once per amount in integer minor units (`toMinorUnits`), derive the subtotal from rounded nightly minor units → 7,749.72; the naive result is asserted *not* equal in test 31 |
| A client could send a tampered price | The server recomputes everything from stored data (test 36) |
| Three currencies (display, stay, payment) and changing FX | Snapshot `currency`, `fx_rate`, `payment_currency`, `payment_rate`, `payment_amount`; rates bundled (`exchange_rates`); test 37 |
| Stateless JWTs cannot be revoked | `tv` claim + `users.token_version`, bumped on logout and password change; `sessions` audit table (migration 004, tests 32 and 42) |
| Typo-prone destination search ("Nairboi") | Normalisation (lowercase, accent folding) + prefix/contains scoring + bounded edit distance, pure functions in `geo/search.js`; guidance for 1-character queries; never errors (test 39) |
| Check-out before check-in after moving check-in | A watcher moves check-out to check-in + 1 night in the booking widget, the home preview and the search form (J02b) |
| Analytics with cancelled bookings and empty windows (NaN) | Eligible statuses only; `null` rates and 12 zero-filled months for empty windows; bad dates fall back to the default; cross-checked with SQL in test 41 |
| Non-destructive schema evolution | Ordered migrations with guards (`PRAGMA table_info`), recorded in `schema_migrations`; legacy rows preserved (tests 29, 30, 42) |
| RTL layout and clipped controls in Arabic / 390 px | `[dir="rtl"]` mirroring, flexible nav wrap, tested in J08 and J11 |
| Legacy password hashes | scrypt with `needsRehash` on login; role vocabulary fixed to `guest/partner/admin` in code and docs |
| Documentation drifting from the code | Every figure re-measured from the database (`PRAGMA table_info`, `PRAGMA foreign_key_list`), from `grep` over routes and from running the suites; `docs/TEST_REPORT.md` records commands and timestamps |

## 18. Limitations

- **Sandbox payments only** — 22 adapters validate and mask instruments, but nothing is charged; real gateways would replace `validatePayment()`.
- **E-mail is an outbox** (`emails` table, Inbox tab); no SMTP transport.
- **FX and tax content are indicative** — `exchange_rates` is an open.er-api.com snapshot dated 2026-12-23 (not authoritative or live); `tax_rules` and `country_regulations` are demo content, not legal or tax advice.
- **Revocation is coarse** — no per-device session list, no refresh-token rotation, no rate limiting.
- **Two PARTIAL requirements** (see the matrix) — R7.5: translation covers the main guest journey, but the rewards detail panels, the partner listing form and some admin tables are still English; R7.6: display-currency conversion covers the selector, cards, property page, booking widget and receipt, but some secondary tables show the base (CNY) amount.
- **Translation scope (R7.5 PARTIAL)** — 231 keys cover header/footer/home/search/cards/checkout/receipt; host, admin and rewards pages remain English.
- **Photos are URL-based** (28 bundled free-licensed sample images in `client/public/stays/`, or any `https://` URL); no upload, and they are illustrative, not photos of the real properties.
- **Accessibility** implemented and partially checked by journeys; no automated axe audit or screen-reader session was run.
- **Browsers** — the e2e suite runs headless Chromium only.
- **SQLite single process** — fine for a demo; a production deployment would need PostgreSQL and background jobs.
- **Geo search tolerance** is on destinations (`/api/geo/destinations`) and on the `q=` filter for country/city/property names; district coverage depends on GeoNames.
- **Delivery** — committed locally on `feature/staydirect-v9`; no remote, not pushed, no final assessment tag.

## 19. Future improvements

1. Real payment integration (Stripe, Adyen, Safaricom Daraja, MTN MoMo, PayPal) behind the existing `validatePayment()` contract, with webhooks and idempotency keys.
2. Finish the translations on the rewards, partner and admin pages and the remaining display-currency conversions in secondary tables (closes R7.5 and R7.6).
3. SMTP/transactional e-mail and check-in reminders; disabled (greyed-out) dates in the calendar UI backed by an availability endpoint.
4. Live FX feed with daily refresh and a visible "rate as of" label; replace demo tax rules with reviewed country data behind an admin editor.
5. File uploads for photos (object storage, resizing) and a map picker for location suggestions.
6. Per-device sessions, refresh-token rotation, rate limiting on auth and booking endpoints; an automated axe accessibility audit and Firefox/WebKit journey runs.
7. Move to PostgreSQL and a job queue for multi-instance deployment; add structured logging and metrics.
9. Push the repository to Gitee/GitHub, add CI running `npm test --prefix server` and `cd e2e && npm test`, and tag the assessed version.

## 20. Conclusion

Version 9 turns StayDirect from a feature-rich coursework prototype into a system that can be defended: the money reconciles to the cent and is computed on the server, snapshots are immutable and auditable, dates and capacities are validated on both sides, sessions can be revoked, permissions are enforced server-side, destinations are found despite typos, the admin has live KPIs, guests can print a receipt, the interface speaks four languages (including right-to-left Arabic), and 42 unit tests plus 12 browser journeys — run on 27 December 2026 — back every claim. The two PARTIAL rows and the sandbox/outbox limitations are stated rather than hidden. The work is committed locally on `feature/staydirect-v9` on top of the untouched v8 baseline `799dcd5`; pushing and tagging the assessed version remain deliberate manual steps for the author.

### Document index

| Document | Content |
| --- | --- |
| [`README.md`](../README.md) | Overview, features, tech stack, structure, setup, API reference, schema, testing, limitations |
| [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) | Layers, module map, request flow, security, analytics, search |
| [`docs/DATABASE.md`](DATABASE.md) | Data dictionary, 25 tables, 42 FKs, migrations, seed, invariants |
| [`docs/INTERNATIONAL.md`](INTERNATIONAL.md) | Languages, currencies, taxes, payment methods, phone/address, landmarks |
| [`docs/TEST_REPORT.md`](TEST_REPORT.md) | Test strategy, environment, 42 + 12 results, screenshot manifest |
| [`docs/ASSESSMENT_MATRIX.md`](ASSESSMENT_MATRIX.md) | Traceability matrix and summary per area |
| [`docs/V9_CHECKLIST.md`](V9_CHECKLIST.md) | Stage-by-stage execution checklist |
| [`docs/DEMO_GUIDE.md`](DEMO_GUIDE.md) | 5 / 10 / 15-minute live demo scripts |
| [`docs/CHANGELOG.md`](CHANGELOG.md) | v1 → v9 history |
| [`docs/QA_PREP.md`](QA_PREP.md) | 71 questions, 26 exercises, lecturer appendix |
| [`docs/REQUIREMENTS_PROMPT.md`](REQUIREMENTS_PROMPT.md) | The requirements contract v1 → v9 |
| [`docs/GIT_PUSH_GUIDE.md`](GIT_PUSH_GUIDE.md) | Commit and push procedure |
| [`docs/GEO_DATA.md`](GEO_DATA.md) | Geo datasets and update procedure |
| [`docs/PHOTO_CREDITS.md`](PHOTO_CREDITS.md) | Photo credits and licences |
| [`PROGRESS.md`](../PROGRESS.md) | Live progress board of the v9 upgrade |
