# StayDirect v9 — development checklist

Working notes for the v9 academic and technical upgrade. Updated as each stage completes.

- **Canonical directory:** `/Users/pro/WorkBuddy AI/spaces/2026_12_15_18-25-52/staydirect`
- **Baseline:** commit `799dcd5` (tag `v8.0.0-baseline`), branch `main`
- **Working branch:** `feature/staydirect-v9`
- **Started:** 27 December 2026

## Figures — stated in the brief vs. verified in the repository

| Figure | Stated | Verified (v9) | Discrepancy / note |
| --- | --- | --- | --- |
| Views | 10 | 10 | none |
| Components | 17 | **18** | `ls client/src/components/*.vue` → 18 files. v9 added `BookingReceipt.vue`; `GeoSearchSelect.vue` was already present in v8 (the v8 note counted 13 components, which also omitted `LocalTime.vue` and `PhoneInput.vue`). |
| Pinia stores | 9 | 9 | none |
| REST endpoints | 59 | **64** (+2 in `app.js`) | Router handlers (`grep -c "router\.(get|post|put|delete)("`): admin 9, auth 6, bookings 7, emails 2, geo 9, intl 13, partner 12, properties 3, recommendations 1, rewards 2 = **64**. v9 added 5: `GET /api/bookings/:id/receipt`, `GET /api/admin/analytics`, `POST /api/auth/logout`, `POST /api/auth/password`, `GET /api/geo/destinations`. `app.js` also serves `GET /api/config` and `GET /api/health` (66 HTTP routes in total). |
| Tables | 24 | **25** | +`sessions` (login / logout / password-change audit) |
| Foreign keys | 36 | **42** | `PRAGMA foreign_key_list` across all 25 tables → 42 constraints on 20 tables; `sessions.user_id` (migration 004) is the only one added in v9 (`sessions` has 1; migration 003 rebuilt `payments` and added the international tables) |
| Migrations | 3 | **4** | +`004_session_revocation.js` |
| Automated tests | 30 | **42** | 28 API + 2 migration + 12 v9 (money, auth, roles, dates, capacity, authoritative amounts, FX snapshot, receipt, destinations, analytics, migration 004) |
| Browser journeys | — | **12** | New `e2e/` suite (Playwright) — J01, J02, J02b, J03, J04, J05, J06, J07, J08, J09, J10, J11, all passing (`docs/test-results/e2e-results.json`) |
| Payment methods | 22 | 22 | Sandbox adapters only |
| Languages | 4 | 4 | en, fr, sw, ar — **231 keys each** (`coverageReport()` in `client/src/i18n/index.js`: 231/231/100 % per locale; was 201 before v9: +19 `err.*` + 11 `geo.*`) |
| Commission | 3 % | 3 % | `config.commissionRate = 0.03`, applied to the host subtotal only |

## Stage A — Repository verification and preservation

- [x] Verified repository contains `799dcd5` (HEAD, branch `main`, tag `v8.0.0-baseline`)
- [x] Created branch `feature/staydirect-v9`
- [x] Baseline commit and tags untouched; working DB untouched
- [x] `.gitignore` extended with `SD/`, `exports/`, `docs/final-screenshots/`, `docs/screenshots-v9/` kept as tracked evidence

## Stage B — Functional corrections

- [x] Money rounding: server stores integer CNY cents; display multiplies the float rate then rounds once per amount to the target currency's minor units. MAD 2,583.24 × 3 nights = **7,749.72** (rate 1.53764 × 1680 = 2583.2352 → 2,583.24; ×3 raw = 7,749.71). Fix implemented in `server/src/money.js` (`toMinorUnits`, `lineMinor`, `convertCents`) and `client/src/format.js` (`minorUnits`, `lineMinor`, `convertBreakdown`); the naive float path is kept as a regression test.
- [x] Homepage date rule: homepage preview watcher cleared check-out instead of moving it; the search form had no watcher. All three now move check-out to check-in + 1 night when invalid.
- [x] Booking widget: same auto-adjust on check-in change.
- [x] Payment method list: local gateways are filtered by country; the "not available here" hint is shown.
- [x] Currency snapshots: the booking stores the stay currency, the transaction currency and the historical FX rate; later rate-table changes never rewrite a stored booking (verified in `server/tests/v9.test.js`).
- [x] Date and capacity validation on both sides: check-out > check-in, minimum 1 night, no past bookings, capacity ≥ guests, zero/negative guests rejected.
- [x] Destination search by country / region / district / city / property name with database-backed autocomplete and typo tolerance (`server/src/geo/search.js`), keeping the cascading geo selectors.

## Stage C — Authentication and database

- [x] Server-side logout and token revocation (`POST /api/auth/logout` bumps `token_version`; every earlier token stops working).
- [x] scrypt password hashing (`scrypt$N$r$p$salt$hash`, N=32768, r=8, p=3, 64-byte key) with transparent rehash of legacy hashes on login.
- [x] Token expiry (7 days), `password_changed_at` check, `sessions` audit table (login / register / logout / password_change).
- [x] Role permissions enforced server-side: guest, abode partner, inn partner, admin (401 / 403 checks).
- [x] Parameterised SQL everywhere; no secrets committed; no raw card / CVV / PIN storage; sandbox payments only.

## Stage D — Receipt, dashboard, interface

- [x] Printable receipt: on-screen `BookingReceipt` component + server-rendered A4 HTML (`GET /api/bookings/:id/receipt`) with print / save-as-PDF, all required fields (booking number, guest, property, dates, nights, guests, payment method and reference, taxes, total, 3 % fee, host payout, exchange rate, sandbox notice).
- [x] Admin business-intelligence KPIs (`GET /api/admin/analytics` + `AdminView` panel): GMV, eligible commission, reservations by status, cancellation rate, average booking value, average length of stay, occupancy rate, most booked destinations, top properties, monthly trend, with a date filter, documented formulas, zero-safe behaviour and no double counting.
- [x] Profile drop-down in the header (account menu, rewards redemption, sign out) with `aria-haspopup` / `aria-expanded`, click-outside and Escape handling, and a keyboard skip link.
- [x] Navigation wrapping fixed, visible focus rings, `alt` text on listing photos, no clipped currency selector, no horizontal scroll at 390 px.
- [x] Booking validation messages localised (19 `err.*` keys × 4 languages) together with 11 geo keys (`geo.*`).

## Stage E — Tests

- [x] New API tests — `server/tests/v9.test.js`, 12 new cases (42 total, all passing)
- [x] Browser (Playwright) e2e — `e2e/run.mjs`, 12 journeys, all passing
- [x] Fresh install check — clean copy, `npm install` (0 vulnerabilities), build, seed, 42/42 tests, server serving the built client
- [x] Preliminary screenshots — `docs/screenshots-v9/` (26 images + 1 PDF + manifest), separate from the final set

## Stage F — Documentation

- [x] README, FINAL_REPORT, QA_PREP, REQUIREMENTS_PROMPT, GEO_DATA, GIT_PUSH_GUIDE, PHOTO_CREDITS
- [x] INTERNATIONAL.md, DATABASE.md, ASSESSMENT_MATRIX.md, TEST_REPORT.md, ARCHITECTURE.md, DEMO_GUIDE.md, CHANGELOG.md

## Stage G — Audit and commit

- [x] Final audit: 42/42 unit tests, 12/12 browser journeys, fresh install, production build
- [x] Commit "StayDirect v9 - Technical completion and academic readiness" on `feature/staydirect-v9` (not pushed)
- [x] No final assessment tag created; no push performed

## Known gaps carried into the final report (stated honestly)

- The interface is translated for the header, footer, home page, search, listing cards, checkout and receipt; several secondary pages (rewards, partner forms, some admin tables) still use English strings.
- Display-currency conversion covers the prices shown in the interface; the underlying stored amounts remain CNY base with per-booking currency snapshots.
- All payment adapters are sandbox / simulated — no real money moves and no real gateway credentials exist in the repository.
- Exchange rates are indicative reference rates bundled with the project, not a live feed.
- The repository has no remote: the commit stays local, exactly as instructed.
