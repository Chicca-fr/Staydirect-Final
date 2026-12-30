# StayDirect v9 — Test Report

Every result below comes from a command that was actually run on the v9 working tree. Nothing in this report is inferred or fabricated. Dates are 2026-12-27 (UTC/local as recorded in the result files).

| Environment | Value |
| --- | --- |
| Host | macOS (arm64), local machine |
| Node.js | v22.23.4 (`node --version`) |
| SQLite (bundled in better-sqlite3) | 3.54.1 |
| Server dependencies | express ^4.21.2, cors ^2.8.5, better-sqlite3 ^13.2.0 |
| Client dependencies | vue ^3.5.13, pinia ^2.3.0, vue-router ^4.5.0, vite 6 (dev) |
| Browser for E2E | Playwright 1.49 headless Chromium (cached `chrome-headless-shell`, v160.0.8195.19) |
| Branch / base commit | `feature/staydirect-v9` from `799dcd5` (v8 baseline) |

---

## 1. Summary

| Suite | Command | Result | Evidence |
| --- | --- | --- | --- |
| Server unit & API tests | `npm test --prefix server` (`node --test tests/*.test.js`) | **42 / 42 pass**, 0 fail, ~8.4 s | section 2 |
| Browser journeys (Playwright) | `cd e2e && npm test` (after `npm run build`) | **12 / 12 pass**, ~43 s | `docs/test-results/e2e-results.json` |
| Production build | `npm run build` (Vite) | succeeds, `index-…js` 183.31 kB / gzip 66.52 kB | section 4 |
| Fresh install on a clean copy | `npm install` + `npm run build` + `npm run reset` + `npm test` + start | 0 vulnerabilities, 42/42, server serves the SPA | section 4 |
| Console / page errors during journeys | asserted by `assertNoConsoleErrors(page)` in every journey | none | `e2e/run.mjs` |

Known limitations are listed in section 6.

---

## 2. Automated server tests — 42 / 42 PASS

Run: `npm test --prefix server` → `# tests 42 · # pass 42 · # fail 0 · # skipped 0`.

Files: `server/tests/api.test.js` (tests 1–28), `server/tests/migrations.test.js` (tests 29–30), `server/tests/v9.test.js` (tests 31–42). Each test file builds its own temporary SQLite database through `openDb()` (the working DB is never touched).

| # | Test ID | Scenario | Input (summary) | Expected | Actual | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | API-01 | Registration validation | short name, bad email, weak password, duplicate email | 400 with per-field errors; no user created | as expected | PASS |
| 2 | API-02 | Stay-type rules | abode partner posts `inn`; inn partner posts `abode` | 400 field error on `type` | as expected | PASS |
| 3 | API-03 | Partner listings: validation, pending, approval | create with short description, missing fields, then valid | 400 field errors; valid → `pending`, hidden from search; admin approve → visible | as expected | PASS |
| 4 | API-04 | Listing photos | up to 6 URLs, invalid scheme, duplicates, edit persistence | invalid rejected (`fields.photos`), valid persisted, omitted on edit keeps photos | as expected | PASS |
| 5 | API-05 | Grading | host sends `grade`; admin grades; host tries to change | host attempt 400; non-admin grade 403; admin sets 1–5; invalid grade 400 | as expected | PASS |
| 6 | API-06 | Booking commission & validation | 3 nights × ¥500 + ¥100 cleaning; bad dates, guests > capacity | subtotal ¥1,600, commission ¥48 (3 %), payout ¥1,552; 400 field errors | as expected | PASS |
| 7 | API-07 | Overlap & adjacency | second booking overlapping, then starting on check-out day | overlap 409 `DATES_UNAVAILABLE`; adjacent 201 | as expected | PASS |
| 8 | API-08 | Blocked dates | host blocks free range, blocks over a confirmed booking | guest 409 on blocked range; host block overlapping booking 409 | as expected | PASS |
| 9 | API-09 | Cancellation | cancel confirmed booking | status cancelled, payment refunded, commission voided, dates bookable | as expected | PASS |
| 10 | API-10 | Commission totals | cancel one of several bookings | partner summary and admin stats count only active bookings | as expected | PASS |
| 11 | API-11 | Payment gateways, local currency snapshot, e-mails | card/M-Pesa/MoMo/PayPal instruments, bad Luhn, expired card | field errors; masked label; `SD-…` ref; currency + FX snapshot stored; e-mails queued | as expected | PASS |
| 12 | API-12 | Coupons, coins, awards | redeem coupon, book with coupon, cancel | discount before commission; coins/awards earned; coupon restored on cancel | as expected | PASS |
| 13 | API-13 | Two-sided check-in / check-out + feedback | guest only, host only, both; review before/after completion | status only advances when both confirm; review only when completed, once | as expected | PASS |
| 14 | API-14 | E-mail outbox | confirm, cancel, review | inbox rows exist for guest and host, mark read works | as expected | PASS |
| 15 | API-15 | Geo reference data | counts and samples | 250 countries (incl. XK, 22 without regions), 254 nationalities, 3 803 / 47 802 / 70 271 rows; licences in `/api/config` | as expected | PASS |
| 16 | API-16 | Geo cascade | regions of Kenya, districts by contains, cities by region, Singapore | pagination `hasMore`, prefix-first ordering, `hasRegions:false` for SG | as expected | PASS |
| 17 | API-17 | Nationality & residence privacy | multiple citizenships, Stateless, profile update | separate from residence, invalid ids 400, owner-only, not in public payloads | as expected | PASS |
| 18 | API-18 | Listing location | partner create with full geo, mismatch country/region | mismatch 400; public payload carries region/city/postal/coords/currency | as expected | PASS |
| 19 | API-19 | Accommodation search | country, region, cityId, legacy city, near+radius, sort=distance | correct filters, `distanceKm`, invalid radius/near 400 | as expected | PASS |
| 20 | API-20 | Missing locations | public submit → duplicate → admin approve / reject | 409 duplicate; approve adds `source='user'` city; reject needs reason; non-admin 403 | as expected | PASS |
| 21 | API-21 | Multi-currency | exchange-rate table, booking conversion, admin aggregates | converted snapshot stored; aggregates stay CNY | as expected | PASS |
| 22 | API-22 | International phone codes | dial code picker, E.164 parse, profile save | normalised E.164, invalid rejected, privacy kept | as expected | PASS |
| 23 | API-23 | Address formats | labels, field order, postal validation | per-country format and regex used; formatted line correct | as expected | PASS |
| 24 | API-24 | Time zones | city IANA zone, listing `timezone` | `Africa/Nairobi` etc. exposed | as expected | PASS |
| 25 | API-25 | Taxes & regulations | preview and booking breakdown | itemised taxes stored; **3 % on host subtotal only** (taxes excluded) | as expected | PASS |
| 26 | API-26 | 22 payment methods | catalogue, country filter, instrument validation | 22 gateways; country lists respected; invalid instruments 400 | as expected | PASS |
| 27 | API-27 | Distances | airports, centres, attractions | Haversine km and travel estimate returned | as expected | PASS |
| 28 | API-28 | Recommendations | similar stays, guest history, residence | ordered list, no own listing | as expected | PASS |
| 29 | MIG-01 | Non-destructive migration | v1-era DB (10 tables + rows) opened by v9 `openDb()` | rows intact, geo columns added and backfilled, new tables exist | as expected | PASS |
| 30 | MIG-02 | Idempotent migrations | reopen the DB twice | no duplicate rows, migrations recorded once, import skipped | as expected | PASS |
| 31 | V9-01 | Money policy | MAD 1,680 × 1.53764 = 2,583.2352; × 3 nights; KES with 0 decimals | 2,583.24; 3 × line = **7,749.72** (not 7,749.71); `toMinorUnits(100000, 19.52, 0) === 19520`; commission integer | as expected | PASS |
| 32 | V9-02 | Auth: scrypt & revocation | register → login → logout → reuse token; legacy hash upgrade | hash format `scrypt$N$r$p$salt$hash`; old tokens rejected (401) after logout; legacy re-hashed | as expected | PASS |
| 33 | V9-03 | Roles enforced on the server | guest → partner route, partner → admin route, anonymous → protected | 403 / 403 / 401 | as expected | PASS |
| 34 | V9-04 | End-to-end API setup | host creates listing → admin approves → guest books | 201 pending → approved → confirmed with amount breakdown | as expected | PASS |
| 35 | V9-05 | Date & capacity rules | check-out ≤ check-in, past check-in, > 30 nights, 0 guests, negative guests, guests > max | 400 with `fields.checkIn/checkOut/guests` messages | as expected | PASS |
| 36 | V9-06 | Authoritative amounts | client sends tampered `subtotal`/`commission`/`total` in body | server ignores them: 3 % on host subtotal only, zero guest fee, totals consistent | as expected | PASS |
| 37 | V9-07 | Currency snapshot immutability | book paying in USD; later change the rate table | booking keeps `paymentRate`, `paymentCurrency`, `paymentAmount`, `fxRate` unchanged | as expected | PASS |
| 38 | V9-08 | Receipt | `GET /api/bookings/:id/receipt` | A4 HTML with all required fields; guest / listing host / admin only (403 for others) | as expected | PASS |
| 39 | V9-09 | Tolerant destination search | `GET /api/geo/destinations?q=…` | country, city, region, property names; "nairboi" → Nairobi (transposition); accents folded | as expected | PASS |
| 40 | V9-10 | `q=` filter on properties | `q` combined with dates and guests | matches country, city, property name and respects availability/capacity | as expected | PASS |
| 41 | V9-11 | Admin analytics | seed bookings incl. cancelled; empty window | GMV/commission exclude cancelled; rates never NaN; empty window: GMV 0, avg/cancellation `null`, occupancy 0, 12 zero-filled months | as expected | PASS |
| 42 | V9-12 | Migration 004 | v8 DB opened by v9 | `users.token_version` default 0, `password_changed_at` exists, `sessions` table exists | as expected | PASS |

---

## 3. Browser journeys — 12 / 12 PASS

Command: `npm run build` then `cd e2e && npm test` (`node run.mjs`). The runner:

- creates an isolated SQLite file in the OS temp folder (`staydirect-e2e-*/e2e.db`) and seeds it with `server/src/seed.js` — the working database is **never** used;
- starts the real production server (`server/src/index.js`) on a free port and serves the built `client/dist`;
- drives headless Chromium (1366×900; J11 uses 390×844);
- collects `pageerror` and `console.error` events on every page; each journey fails if its page logged any **unexpected** console/page error (provoked 4xx responses such as the 409 overlap are excluded by URL filter "Failed to load resource" only — script errors always fail the journey);
- exits 1 if any journey fails; writes a JSON result file (archived at `docs/test-results/e2e-results.json`).

Archived run `ranAt 2026-12-27T06:19:09.465Z`, total journey time 42.9 s (sum of the 12 durations).

| Journey | Scenario (brief §13) | Input | Expected | Actual (from results JSON) | Status | Duration |
| --- | --- | --- | --- | --- | --- | --- |
| **J01** | Guest register / login (journey 1) | new email `e2e_guest_<ts>@example.test`, password `E2eGuest123!`; then sign-out via account menu; sign-in again; then wrong password on a second page | token stored; `/auth/me` 200 guest; signed out; signed in; wrong password stays on `/auth` | `registered e2e_guest_…, signed out, signed in, wrong password rejected` | PASS | 4.6 s |
| **J02** | Property destination search (journey 2) | type "Nair", then typo "Nairboi"; pick suggestion; dates today+40 → today+43; 2 guests; submit | autocomplete shows Nairobi for both; Explore returns cards for Nairobi | `autocomplete "Nair" → Nairobi; typo "Nairboi" → suggestion; search 2027-02-05 → 2027-02-08; 2 cards` | PASS | 3.1 s |
| **J02b** | Date validation — auto-adjust check-out (brief §6) | property page, check-out today+43, move check-in to today+42 | check-out becomes check-in + 1 night | `check-in moved to 2027-02-27 → check-out auto-adjusted to 2027-02-28` | PASS | 1.6 s |
| **J03** | Complete booking (journey 3) | alex signs in; property page; today+45 → +48; 2 guests; card `4242 4242 4242 4242`, `12/30`, `123`; open receipt; then API POST same dates | confirmation with receipt ref `SD-CARD-…`; booking `confirmed`; `commissionAmount === round(subtotal × 0.03)`; overlap POST → 409/400 | `booking 9 confirmed ref SD-CARD-…; commission 51; overlap → 409` | PASS | 2.0 s |
| **J04** | Prevent overlapping reservation (journey 4) | priya signs in in a second browser context and tries the same dates on the same listing | no receipt, friendly error message, no booking row created (API count unchanged) | `browser attempt refused with friendly error; no booking row created` | PASS | 3.6 s |
| **J05** | Cancel + restore availability (journey 5) | check `GET /properties/:id` ranges before/after; alex opens `/trips`, clicks Cancel booking → Yes; re-book via API | dates blocked before; after cancel not blocked; re-book 201 (then cancelled via API) | `blocked before → cancelled in Trips → available and re-bookable after (201)` | PASS | 3.9 s |
| **J06** | Host property management (journey 6) | maria signs in → `/partner`; create listing via API (KE, Nairobi, ¥120/night, cleaning ¥15, max 4 guests, 2 bedrooms, wifi/parking, suggested grade 4); PUT full body price 135; partner calls admin grade; reload | 201 pending; edit 200 with price 135; self-grade 403; listing shown on dashboard | `listing 10 created (pending), edited, shown in dashboard; self-grading blocked (403)` | PASS | 3.5 s |
| **J07** | Admin grading + BI (journeys 6/7 and §10) | admin signs in → `/admin` → `bi-panel`; approve listing grade 4 via API; reload; fill filter from `2001-01-01` to `2001-12-31`, Apply; API check | approved with grade 4; panel shows GMV, commission, reservations, occupancy, cancellation, destinations; empty window zero-safe: `grossBookingValue 0`, `averageBookingValue null`, `cancellationRate null`, `occupancyRate 0`, `reservedNights 0`, `monthly.length 12` | `listing approved with grade 4; BI panel shows GMV/commission/reservations/occupancy/destinations; empty window is zero-safe` | PASS | 4.5 s |
| **J08** | Change language / currency (journey 8) | `.nav-intl select[data-testid="language-switcher"]` → `ar`; → `fr`; currency → `EUR`; reload | `ar`: `dir=rtl`, `lang=ar`, Arabic headline; `fr`: `dir=ltr`, French headline; EUR + locale persist after reload (`localStorage['staydirect_display_currency']`) | `ar → dir=rtl; fr → ltr; EUR persisted (EUR); headline "Trouvez un séjour. Réservez en direct."` | PASS | 3.9 s |
| **J09** | Refresh persistence (journey 9) | alex signs in → `/trips`; count refs; reload | account button still visible; same booking refs before/after | `signed-in header and trips list (7 refs) unchanged after refresh (before 7)` | PASS | 3.7 s |
| **J10** | Server-restart persistence (journey 10) | alex on property page; server killed (SIGTERM) and restarted on the same DB; `/auth/me`, `/bookings/me`, page reload | old token still valid (200), bookings still served, page shows the property and account button | `server killed and restarted on the same DB; token, bookings and property still served` | PASS | 3.2 s |
| **J11** | Mobile nav & booking (journey 11) | 390×844: home overflow; `nav-toggle` → `aria-expanded=true` → Explore; sign in; property page; today+70 → +72, 2 guests, card "Alex Mobile"; receipt | `scrollWidth − clientWidth ≤ 2`; menu opens; Explore route; booking confirmed | `390px viewport: overflow 0, menu opens (aria-expanded=true), Explore opens, booking confirmed` | PASS | 5.4 s |

---

## 4. Build and fresh-install verification

### 4.1 Production build (working tree)

`npx --prefix client vite build client` (and `npm run build` at the root) — output tail:

```
dist/assets/PartnerView-*.js       37.95 kB │ gzip: 11.31 kB
dist/assets/AdminView-*.js         39.54 kB │ gzip: 11.26 kB
dist/assets/PropertyView-*.js      47.94 kB │ gzip: 14.34 kB
dist/assets/index-*.js            183.31 kB │ gzip: 66.52 kB
✓ built in 1.43s
```

No build warnings or errors.

### 4.2 Fresh install on a clean copy (no `node_modules`, no `.git`, no private data)

Copy: `rsync -a --exclude node_modules --exclude .git --exclude SD --exclude exports --exclude docs/final-screenshots ./ /tmp/staydirect-fresh-v9-final/` (78 MB, includes bundled geo and FX data).

| Step | Command | Result |
| --- | --- | --- |
| Install server | `npm install --prefix server` | `found 0 vulnerabilities` |
| Install client | `npm install --prefix client` | `found 0 vulnerabilities` |
| Audit (prod deps) | `npm audit --prefix server --omit=dev` | `found 0 vulnerabilities` |
| Build | `npm run build` | ✓ built in 1.30 s |
| Seed / reset | `npm run reset` | 5 accounts listed (admin, abode host, inn partner, 2 guests), coin balances printed, 9 listings |
| Tests | `npm test` | `# tests 42 · # pass 42 · # fail 0` |
| Database created | `sqlite3 server/data/staydirect.db` | 25 tables · 70 271 cities · 250 countries · 5 users · 9 properties · 166 exchange rates · 4 applied migrations |
| Start | `PORT=4311 node server/src/index.js` | `StayDirect API listening on http://localhost:4311` |
| `GET /` | curl | 200, `<title>StayDirect — Book abodes, villas, casas &amp; inns direct</title>` |
| `GET /explore` (SPA fallback) | curl | 200 |
| `GET /api/health` | curl | `{"ok":true}` |
| `GET /api/nope` | curl | 404 JSON |
| `GET /api/geo/destinations?q=nairboi&limit=2` | curl | `{"query":"nairboi","fuzzy":true,"suggestions":[{"kind":"city","id":86,"label":"Nairobi","subtitle":"Nairobi County, Kenya · city (did you mean?)",…,"score":0.4}],"message":""}` |
| `GET /api/properties?q=kenya&limit=2` | curl | first item `#4 Kilimani Garden Abode`, `cityId 86`, `timezone Africa/Nairobi`, `countryCode KE` |
| `GET /api/config` | curl | `commissionRate 0.03`, `currency CNY`, `baseCurrency CNY`, `paymentGateways` array with 22 entries |

The fresh copy's server was stopped after the probes.

---

## 5. Preliminary visual verification (not a formal test)

`node e2e/screenshots.mjs` captured **26 images plus one PDF** into `docs/screenshots-v9/` (`01-home` … `26-mobile-property`, `12-receipt-print-view.pdf`, and `manifest.json` — 28 files in the folder) against an isolated seeded database and the built client. These are **preliminary** screenshots for documentation and review — **not** the final assessment screenshots (those stay in the git-ignored `docs/final-screenshots/`). Visual inspection during capture found and fixed three defects:

1. Admin BI "Most booked destinations" value text overlapped the bar → new `.bi-dest-row` grid.
2. Receipt clipped in the narrow sidebar → on-screen receipt CSS widened and the `@media print` block rewritten to an A4 `.receipt-sheet`; verified by `page.pdf()` (A4) — the PDF in the folder shows guest, property address, dates, nights/guests, payment method and reference, line items, VAT, tourism levy, total, 3 % fee, host payout, exchange rate and the sandbox notice.
3. Arabic RTL screen showed English placeholders in the geo pickers → 11 `geo.*` keys localised (`GeoPicker.vue`).

The older `docs/screenshots/` (29 PNGs) are from earlier versions (v5–v7) and were **not** regenerated in v9.

---

## 6. Known limitations and what was not tested

| Area | Limitation | How it was handled |
| --- | --- | --- |
| Payments | All 22 methods are **sandbox adapters** — no real gateway, no real money. | Stated on the receipt and in the docs; instrument validation is unit-tested. |
| E-mail | Outbox table only, no SMTP delivery. | Documented; inbox UI tested via API tests. |
| FX rates | Bundled indicative snapshot dated 2026-12-23, not live. | Labelled "indicative" in the UI and docs. |
| Translations | fr/sw/ar written without professional linguistic review; secondary screens (rewards details, partner form, some admin tables) still English → **PARTIAL R7.5**. | Declared in [`ASSESSMENT_MATRIX.md`](ASSESSMENT_MATRIX.md) and [`INTERNATIONAL.md`](INTERNATIONAL.md). |
| Display currency | Some secondary partner/admin tables show base CNY → **PARTIAL R7.6**. | Declared in the matrix. |
| Browser coverage | Journeys run in headless Chromium only; Firefox/Safari and physical mobile devices were not run. | — |
| Accessibility | Keyboard paths and ARIA attributes are built and partly exercised (skip link, menu Escape, keyboard in GeoSearchSelect was checked in earlier Playwright passes), no automated axe audit was run. | Manual review only. |
| Concurrency | Overlap protection relies on SQLite serialising writes in one Node process; a true multi-process stress test was not run. | Unit tests cover sequential and duplicate attempts; J04 covers browser-level race behaviour. |
| Git remote | No remote configured, nothing pushed. | See [`GIT_PUSH_GUIDE.md`](GIT_PUSH_GUIDE.md). |
| Copies | The `SD/` copies on Desktop and Downloads and the `exports/` chat export were **not** updated with v9. | Left untouched on purpose. |

---

## 7. How to reproduce

```bash
# 1. install & seed
npm run setup          # installs server + client, resets the demo DB
# 2. unit / API tests (42)
npm test               # = npm test --prefix server
# 3. browser build + journeys
npm run build
cd e2e && npm install && npm test    # 12 journeys; CHROME_PATH=... if Chromium is not auto-found
# 4. optional: preliminary screenshots
cd .. && node e2e/screenshots.mjs    # writes docs/screenshots-v9/
```

Journey runner environment overrides: `CHROME_PATH` (browser executable), `E2E_PORT` (fixed port), `E2E_KEEP=1` (keep the temp DB), `E2E_REPORT=/path/results.json` (where to write the JSON summary).
