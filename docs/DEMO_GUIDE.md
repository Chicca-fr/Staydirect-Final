# StayDirect — Live Demonstration Guide

Three timed scripts for the oral assessment: **5 minutes** (quick walk-through), **10 minutes** (standard) and **15 minutes** (full, with the technical evidence). Each step names the account, the exact route or click, and the expected screen. Nothing in this guide is aspirational: every screen listed exists in v9.

> Before you start: `npm run setup` once (installs server + client and resets the demo DB), then `npm run build` and `npm start` → open **http://localhost:4000**. For the e2e/screenshots run see `TEST_REPORT.md` §7.

## Demo accounts (safe, seeded)

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| Admin | `admin@staydirect.local` | `Admin123!` | moderation, grades, BI panel, location requests |
| Host (Abode) | `maria@homes.test` | `Partner123!` | abode / villa / casa listings |
| Host (Inn) | `hotel@staydirect.test` | `Partner123!` | inn listings |
| Guest | `alex@guest.test` | `Guest123!` | has bookings, coins and awards |
| Guest | `priya@guest.test` | `Guest123!` | second guest, useful for two-account checks |

Seed password rules: ≥ 8 characters, a letter and a number. Never use real card data — the payment screen is a **sandbox**: use `4242 4242 4242 4242`, any future expiry `12/29`, CVV `123`, name `ALEX WANG`.

---

## 1. Five-minute demo

Goal: show one complete journey and the main differentiators.

| Time | Do | Expect to see |
| --- | --- | --- |
| 0:00 | Open `http://localhost:4000/` | Home page: hero search with the cascading Country → Region → City pickers, destination search box, currency switcher and language switcher in the header, featured stays rail |
| 0:30 | Type `nairboi` in the destination box (and press the search) | Suggestions include **Nairobi** with the note *"Nairobi County, Kenya · city (did you mean?)"*; choosing it lands on **Explore** (`/explore`) with the city filter applied |
| 1:00 | On Explore pick dates 5–8 Feb 2027, 2 guests, open a Nairobi stay | Detail page `/properties/:id`: gallery, price in **KES**, nights × rate + cleaning + local taxes, total in the stay currency and an indicative conversion to the display currency |
| 1:45 | Click **Sign in** → `alex@guest.test / Guest123!`, return to the stay, set check-in/check-out | Booking widget: live breakdown — **service fee for guest: zero**, 3 % `StayDirect fee` shown as paid by the host, host payout 97 %. Move the check-in to or past the check-out shown → the check-out **auto-adjusts** (+1 day) |
| 2:15 | Choose **Card**, pay with the sandbox card → **Pay & reserve** | Confirmation with reference `SD-CARD-…`, total paid, commission; buttons for receipt and *My trips* |
| 2:45 | Open the **receipt** (print icon / link) | A4 receipt page: guest, property, dates, nights, line items, taxes, total in transaction currency, stay-currency total + rate, 3 % fee paid by host, host payout, sandbox notice; **Print / Save as PDF** button |
| 3:15 | Go to **My trips** (`/trips`) → cancel the new booking | Dialog asks for confirmation; after cancel the status is *cancelled*, coins restored; open Explore with the same dates → the stay is **bookable again** |
| 4:00 | Header → **Language: العربية**; then **Français**; currency → **EUR**; refresh | Layout flips to RTL for Arabic and back for French; headline *"Trouvez un séjour. Réservez en direct."*; EUR persists after refresh |
| 4:40 | Sign out via the account drop-down (Escape closes it) | Back on the public home page; the drop-down closed with Escape and returned focus to the avatar button |

Talking points while it runs: server-authoritative amounts, integer minor units (MAD 2,583.24 × 3 = 7,749.72), zero guest fee, immutable currency snapshot on the booking.

## 2. Ten-minute demo (standard)

Everything in the 5-minute demo, then the host and admin sides.

| Time | Do | Expect to see |
| --- | --- | --- |
| 0:00–4:30 | 5-minute demo (above), slightly compressed: register a new guest (name, e-mail, password with a letter and a number) instead of signing in, so J01 is visible too | Account created and signed in; a welcome coupon is waiting on `/rewards` |
| 4:30 | Book a stay in **Nairobi** for 5–8 Feb 2027 with `alex@guest.test` again, but first attempt the same dates in a second tab | Second attempt: the booking keeps the previous state, the first tab shows the confirmation; a refresh shows the stay as unavailable for those dates |
| 5:30 | Open a second tab/browser with `priya@guest.test`, try the same stay and dates | Error in the booking panel: *"Sorry, those dates were just booked by someone else…"* (HTTP 409); the form stays so the dates can be changed |
| 6:00 | Sign in as `maria@homes.test` → `/partner` (Host dashboard) | Tabs **My listings** / **Bookings**, summary cards (gross, 3 % fee, net payout), listing cards with status and grade |
| 6:30 | **Add listing** → fill name, type, geo cascade (Country → Region → City), address, description ≥ 20 chars, price, guests, photos (pick built-in samples or paste a URL) → save | Toast "*… submitted for review and grading*"; the new listing is **pending** and not visible on Explore |
| 7:15 | Explain the grade field: the host may only **suggest** a grade (a non-binding note for the reviewer). Try it: `curl -X PUT localhost:4000/api/partner/properties/<id> -H "Authorization: Bearer <host token>" -H "Content-Type: application/json" -d '{"grade":5}'` | **400** with `fields.grade`: *"Only the StayDirect grading team can assign an official grade. You can suggest a grade instead."* — and a partner token on the admin grading endpoint gets **403** |
| 7:30 | Sign in as `admin@staydirect.local` → `/admin` | **Business intelligence** panel (first card): date filter *From / To* with **Apply / Reset**, KPI tiles (guests, hosts, active properties, reservations by status, GMV, eligible commission, average booking value, average length of stay, cancellation rate, occupancy), *Most booked destinations* bars, *Highest performing properties*, *Monthly booking trend* |
| 8:00 | Set From `2030-01-01` To `2030-12-31` → **Apply** | Empty state *"No bookings in this period"*; counts 0, averages "—", no error, no NaN. Reset |
| 8:30 | In the moderation table approve the new listing and give it a grade | Status approved; grade badge appears on the listing in Explore with its photos |
| 9:00 | `alex@guest.test` → `/rewards` and `/profile` | Coins balance, the awards already earned (First Journey, Explorer, Feedback Star …), coupon list, redeem tiers (200 / 500 / 1000 coins → ¥20 / ¥60 / 15 % coupon); profile with residence cascade, nationalities (private), locale and display currency |
| 9:30 | `priya@guest.test` → `/trips` → on a completed stay (e.g. *Riverside Loft Abode*) open the review form → 5 stars + comment | Review appears on the listing with the new average; +100 coins (the 100-coin feedback bonus was already counted when the seed created the stay); Feedback Star is already held from the seed, so the badge list does not grow; a second review is refused (409 `ALREADY_REVIEWED`) |
| 10:00 | Taking 20 s: restart the server (`Ctrl+C`, `npm start`) and refresh the browser | Session, the new listing, the booking and its receipt are still there — SQLite persistence (the step is mandatory in the 15-minute run, where the clock switches at 10:00) |

## 3. Fifteen-minute demo (full, with evidence)

The 10-minute demo, then the security, database and testing evidence. Use a terminal window next to the browser.

| Time | Do | Expect to see |
| --- | --- | --- |
| 0:00–10:00 | 10-minute demo | as above |
| 10:00 | Terminal: `npm test --prefix server` | 42 tests pass in ≈8 s: API 1–28, migrations 29–30, v9 31–42 — against temporary databases, the demo DB is untouched |
| 11:00 | Terminal: `sqlite3 server/data/staydirect.db ".tables"` and `SELECT id, applied_at FROM schema_migrations` | 25 tables; 4 migrations (001–004) |
| 11:30 | Terminal: `curl -s "localhost:4000/api/geo/destinations?q=nairboi&limit=2"` and `curl -s localhost:4000/api/config` | Fuzzy Nairobi suggestion (score 0.4); `commissionRate 0.03`, `currency CNY`, `paymentGateways 22` |
| 12:00 | Terminal: log in as admin with `curl`, call `GET /api/admin/analytics?from=2026-01-01&to=2026-12-31`, then `POST /api/auth/logout`, then reuse the token | KPIs JSON with `definitions`; after logout the same token returns **401** (revoked via `token_version`); `sessions` table shows the login/logout events |
| 12:45 | Open `docs/DATABASE.md` | Mermaid ERD of the 25 tables and the foreign keys; the 15 read-only queries |
| 13:15 | Open `docs/ASSESSMENT_MATRIX.md` | 84 requirements each traced to code, test, endpoint, table and result: 82 PASS, 2 PARTIAL (R7.5 translation gaps on secondary panels, R7.6 display currency on some partner/admin tables) |
| 13:45 | Open `docs/TEST_REPORT.md` and `docs/test-results/e2e-results.json` | 42/42 unit, 12/12 Playwright journeys with `ranAt`, the fresh-install table |
| 14:15 | Optional: `cd e2e && npm test` (needs `npm run build` first) | 12 journeys pass (≈43 s); `docs/test-results/e2e-results.json` rewritten |
| 14:45 | Close with `docs/ARCHITECTURE.md` layer diagram | One sentence per layer; request lifecycle of *Pay & reserve* |

## If something goes wrong

| Problem | Fix |
| --- | --- |
| Port 4000 busy | `PORT=4100 npm start` and open `http://localhost:4100` |
| Demo DB looks odd after experiments | `npm run reset` (re-seeds the 5 accounts and 9 listings) |
| `client/dist` missing for e2e | `npm run build` in the project root, then `cd e2e && npm test` |
| No browser for Playwright | `npx playwright install chromium` in `e2e/`, or set `CHROME_PATH` to a Chrome/Chromium binary |
| Offline | Everything works offline: geo data, FX snapshot (dated 2026-12-23) and photos are bundled in the repository |
| Dates in the past | The seed bookings are relative to the seed date; pick future dates for new bookings (e.g. 5–8 Feb 2027) |

## What to say — and what not to say

- **Do say:** the payment flow is a **simulated sandbox** (22 local methods, format validation, masked storage, synthetic references); e-mail is an **outbox** table read in *My trips → Inbox*; exchange rates are an **indicative bundled snapshot**; the dictionaries were written by the developer and **not** professionally reviewed; two matrix rows are PARTIAL and why.
- **Do not say:** that real money is charged, that e-mails are delivered by SMTP, that the app is production-deployed, or that a grade is guaranteed.
- **If asked for proof:** `docs/TEST_REPORT.md` → live `npm test` → `docs/ASSESSMENT_MATRIX.md` → `docs/test-results/e2e-results.json` → `docs/screenshots-v9/` (preliminary images, not the final set).

## Demo checklist (print me)

- [ ] `npm run setup` completed; `npm run build`; `npm start`; home page loads at `http://localhost:4000`
- [ ] Second browser profile / incognito ready for the two-guest overlap demo
- [ ] Terminal open in the project root with `npm test --prefix server` already run once
- [ ] `sqlite3` available (or use the `curl` probes only)
- [ ] `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/TEST_REPORT.md`, `docs/ASSESSMENT_MATRIX.md` open in tabs
- [ ] The sandbox card `4242 4242 4242 4040` is **not** used; use `4242 4242 4242 4242`, `12/29`, `123`
