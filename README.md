# StayDirect — Abodes, Villas, Casas & Inns Booking Platform with a Flat 3% Commission

Final assessment project: an individual full-stack web application built with **Vue 3 + Pinia**, an **Express REST API** and **SQLite**.

StayDirect lets **Abode hosts** (listing **Abodes** — homes, **Villas** — luxurious homes, and **Casas** — a distinct home-style stay) and **Inn partners** (listing **Inns** — hotels) register and list their places, lets **guests** search and book them directly, and charges the host one **flat 3% commission on each booking** — shown transparently on every booking, with 97% paid out to the host. Listings are reviewed and **officially graded by the StayDirect grading team only**; hosts may merely suggest a grade.

Checkout offers **22 simulated local payment methods** filtered by the stay's country (card, Apple Pay, Google Pay, PayPal, M-Pesa, MTN MoMo, Airtel Money, Orange Money, SEPA, iDEAL, Bancontact, BLIK, Klarna, UPI, Alipay, WeChat Pay, PayNow, Pix, Boleto, Mercado Pago, Mada, Fawry — sandbox adapters), **166 currencies** are supported with prices shown in the **local currency of each stay's country** and converted to the currency the user chooses, **check-in and check-out are confirmed by both guest and host**, guests earn **coins, awards and coupons**, and every booking confirmation / review / cancellation is recorded in an **email outbox** the user reads in the inbox. The interface is available in **English, French, Swahili and Arabic (right-to-left)**. Every guest also gets a **printable A4 booking receipt** (print / save as PDF). Every stay now shows **real photos** (gallery on the detail page, host-editable in the listing form), and stays can be **scrolled sideways** in a rail — on the home page, in Explore's Scroll view and under "More stays to consider" — so guests can compare options without opening them; a stay opens only when its card is clicked.

**Version 9** completed the platform for the assessment: server-authoritative money in **integer minor units** with currency-specific decimals (MAD 2,583.24 × 3 = 7,749.72; zero guest fee; 3 % on the host subtotal only), an **immutable currency/FX snapshot** on every booking, **typo-tolerant destination search** (`nairboi` → Nairobi) that respects dates, availability and capacity, **scrypt** password hashing with **server-side token revocation** (`token_version`, `sessions` audit table), an admin **business-intelligence panel** (GMV, eligible commission, average booking value, average length of stay, cancellation rate, occupancy, top destinations, top properties, monthly trend — with a date filter, documented formulas and zero-safe empty states), an account drop-down and accessibility pass, **42 automated tests** and **12 repeatable Playwright browser journeys**. The traceability matrix, architecture, database, internationalisation, test report, demo guide, Q&A notes and changelog are in [`docs/`](docs/).

A **global geography and nationality system** backs every location field: all **250 ISO 3166 countries and territories**, **254 nationalities and statuses** (multiple citizenship, Stateless, Refugee, Asylum seeker, Prefer not to say), **3 803 states/provinces/regions**, **47 802 districts/counties** and **70 271 cities** from **GeoNames** (CC BY 4.0) and **mledoze/countries** (ODbL 1.0) live in indexed SQLite tables and are served by paginated, searchable, cascading autocomplete endpoints (Country → Region → District → City). Nationality is kept separate from country of residence and private to the account owner, guests can search by country, region, city or distance, and missing locations can be suggested for admin review.

---

## Project preview

![StayDirect home page — guest booking outlook](docs/screenshots/home.png)

**v9 preliminary screenshots** (fresh captures of the v9 build — *preliminary*, not the final assessment set) are in [`docs/screenshots-v9/`](docs/screenshots-v9/): home, explore, hosts, register, login, property detail, booking widget, payment, confirmation, receipt (screen + A4 PDF), trips, cancel, rewards, profile, account menu, Arabic RTL, EUR/French, host dashboard, admin BI panel (and empty window), mobile home, mobile menu and mobile property. Within them, selected views:

| v9 screen | File |
| --- | --- |
| Admin business-intelligence panel | `docs/screenshots-v9/23-admin-bi-panel.png` |
| Booking receipt (print view) | `docs/screenshots-v9/12-receipt-print-view.png` · `12-receipt-print-view.pdf` |
| Arabic — right-to-left | `docs/screenshots-v9/19-language-arabic-rtl.png` |
| EUR + French | `docs/screenshots-v9/20-currency-eur-french.png` |
| Account drop-down | `docs/screenshots-v9/18-account-menu.png` |
| Mobile navigation open | `docs/screenshots-v9/25-mobile-nav-open.png` |

The table below lists the **v6–v7 screenshot set** (`docs/screenshots/`), which was not regenerated in v9:

| Screen | Screenshot |
| --- | --- |
| Hosts landing page (pitch, payout receipt, earnings calculator) | `docs/screenshots/hosts.png` |
| Explore & search stays (country → region → city cascade, photos, local-currency prices, Grid / Scroll view toggle) | `docs/screenshots/explore.png` |
| **Geo cascade in the hero search** — Country → State/Province/Region → City, filtered by country | `docs/screenshots/geo-home-hero.png` |
| **Proximity search** — “Within 25 km of Nairobi”, nearest first, distance chip on every card | `docs/screenshots/geo-explore-proximity.png` |
| **Suggest a missing location** — public form (country, region, city, optional coordinates & note) | `docs/screenshots/geo-location-request.png` |
| **Registration** — optional private “Residence & nationality” section (cascade + multiple nationalities/status) | `docs/screenshots/geo-register.png` |
| **My profile** (`/profile`) — residence cascade, nationality chips & status shortcuts, privacy panel | `docs/screenshots/geo-profile.png` |
| **Nearby stays** — distance rail on the property page (within 25 km, closest first) | `docs/screenshots/geo-nearby.png` |
| **Admin · global location coverage** — dataset counts, anonymous top nationalities/residence, provenance | `docs/screenshots/admin-dashboard.png` |
| **Admin · missing location requests** — approve (region pre-filled, lat/lng, note) or reject with a reason | `docs/screenshots/geo-admin-requests.png` |
| Explore in **Scroll view** — horizontal rail with arrows, hint and progress bar (no need to open a stay to compare) | `docs/screenshots/explore-scroll.png` |
| Property detail: **photo gallery**, local-currency pricing, **Location block** (country, region, city, postal code, coordinates), guest feedback, nearby rail | `docs/screenshots/property-detail.png` |
| Checkout with payment gateways → payment receipt, coupon, coins & confirmation email | `docs/screenshots/booking-confirmed.png` |
| Booking rejected when dates overlap | `docs/screenshots/booking-error.png` |
| My trips: receipts, fee breakdown, two-sided check-in/out handshake | `docs/screenshots/my-trips.png` |
| Guest confirms check-in (waiting for host) | `docs/screenshots/checkin-guest.png` |
| Guest leaves feedback (stars + comment, +100 coins) | `docs/screenshots/trips-feedback.png` |
| Rewards & coupons: coin wallet, redeem tiers, coupons, awards, coin activity | `docs/screenshots/rewards.png` |
| Inbox: booking confirmations, cancellations, feedback requests, welcome email | `docs/screenshots/inbox.png` |
| Host dashboard (Abode host — listings with their cover photos) | `docs/screenshots/partner-dashboard.png` |
| Host · create a listing (Abode / Villa / Casa, **Country → Region → District → City cascade**, street address, postal code, coordinates, suggested grade, **photo editor**) | `docs/screenshots/partner-new-listing.png` |
| Host · manage availability | `docs/screenshots/partner-availability.png` |
| Host · bookings, payment methods, check-in/out confirmations & payouts | `docs/screenshots/partner-bookings.png` |
| Host confirms the guest's check-in (two-sided handshake) | `docs/screenshots/partner-checkin.png` |
| Admin dashboard (approvals, grading, 3% revenue + payments/reviews stats, **global location coverage & dataset provenance**) | `docs/screenshots/admin-dashboard.png` |
| Admin · official grade review card | `docs/screenshots/admin-grade-review.png` |
| Mobile home page (cascade stacks into one column) | `docs/screenshots/mobile-home.png` |
| Mobile home page — full page (search, stay types, featured rail) | `docs/screenshots/mobile-home-full.png` |
| Mobile Explore with proximity search | `docs/screenshots/mobile-geo-explore.png` |

---

## Project overview

### Theme

A direct-booking marketplace where **abodes, villas, casas and inns register their own listings** and guests book them for a flat **3% platform fee per booking** instead of the 15–25% commission typical of large booking sites.

### Stay type vocabulary

| Term | Meaning | Listed by |
| --- | --- | --- |
| **Abode** | A home — house, flat or apartment | Abode host |
| **Villa** | A luxurious home with space to spare | Abode host |
| **Casa** | A distinct home-style stay, kept separate from an Abode or Villa | Abode host |
| **Inn** | A hotel or guesthouse with rooms and services | Inn partner |

### Guest home page and host page

- **Home (`/`) is the guest booking outlook.** It shows what a traveler sees while making a booking: a search card (**Country → State/Province/Region → City cascade**, dates, guests), a **live booking preview** that prices a real stay in the stay's **local currency** (nights × rate + cleaning fee, "Guest service fee 0", total on the Reserve button), **clickable stay-type cards** (Abode / Villa / Casa / Inn) that open Explore filtered to that type, featured stays, and a 4-step "what booking looks like" walkthrough.
- **Hosts (`/hosts`) is the host outlook.** The host pitch ("Host with StayDirect. Keep 97% of every booking."), the payout receipt, the 3% / ¥0 / 97% stats, how hosting works and the earnings calculator live here, linked from the navbar ("List your place") and a compact CTA at the bottom of the home page.
- **Logo:** gradient squircle with a roof, arched doorway and gold sparkle + "Stay*Direct*" serif wordmark and the tagline "Abodes · Villas · Casas · Inns" — the logo itself carries no "3%" text or badge.

### Intended users

| User | What they want | What they can do in StayDirect |
| --- | --- | --- |
| **Abode host** (partner) | Rent out an abode, villa or casa without high fees | Register as an Abode host, create Abode/Villa/Casa listings with a **structured country → region → district → city location, street address, postal code and coordinates**, suggest a grade, manage prices, block dates, view bookings and payouts, **confirm check-in / check-out** from the dashboard |
| **Inn partner** (partner) | Fill rooms directly and keep more of each reservation | Register as an Inn partner, list Inns, suggest a grade, manage availability, view bookings and payouts, confirm check-in / check-out |
| **Traveler** (guest) | Book a trustworthy stay at a transparent price | Search by **country, region, city or distance** (plus type, dates and guests), see prices in the local currency, save an optional **country of residence and nationalities** in a private profile, **pay by card / M-Pesa / MTN MoMo / PayPal**, get a confirmation email, **confirm check-in and check-out**, leave feedback, collect **coins, awards and coupons**, cancel before check-in |
| **Platform admin** | Keep listings genuine, grade them fairly and monitor revenue | Approve or reject new listings with a reason, assign or update the **official grade**, review **missing-location suggestions** (approve adds the city to the database, reject needs a reason), see **global location coverage** and anonymous nationality/residence totals, view platform statistics, commission revenue, payments, reviews, coupons and emails |

### Problem the app solves

- Large booking platforms charge hosts 15–25% per reservation and add guest service fees, so neither side sees a simple, fair price.
- Independent hosts and small inns need an easy way to publish rooms, keep availability accurate, and get paid predictably.
- Guests need real-time availability (no double bookings), a clear all-in price, and a trustworthy grade that is not self-awarded by hosts.

### Main features

**Guests**
- Guest-focused home page: search card, **live booking preview** (pick dates on a real stay, see the full breakdown in local currency and a Reserve button with the exact total), **clickable stay-type cards** (Abode / Villa / Casa / Inn → Explore filtered by type), **featured stays in a horizontal photo rail** and the 4-step booking walkthrough.
- **Photos on every stay**: cards show the stay's cover photo and a "N photos" badge; the detail page has a **gallery** (main photo, prev/next, "1 / 3 photos" counter, thumbnails). Listings without photos fall back to a built-in photo for their stay type, so no card is ever blank.
- **Scroll without opening**: the featured rail on the home page, Explore's **Grid / Scroll view** toggle and the "More stays to consider" rail on the detail page let guests swipe, drag, use ← / → or the ‹ › buttons to move sideways through the options; a stay opens only when its card is clicked (a drag never opens one).
- The booking preview's Reserve link carries the chosen dates and guest count to the property page, where the booking widget is pre-filled from the URL.
- **Global location search**: cascading **Country → State/Province/Region → City** autocomplete (searchable, keyboard accessible, regions and cities filtered by the selected country; countries without regions such as Singapore skip the region step). Search approved stays by country, region, city, stay type, guests, check-in and check-out dates; sort by recommended, nearest, grade, or price.
- **Proximity search**: pick a city and “Within 5 / 10 / 25 / 50 / 100 / 250 km”, or press **Use my location**; results are sorted by great-circle distance and each card shows “N km away”. Results are paginated with **Load more stays**.
- **Private residence & nationality**: optional during registration and editable in **My profile** (`/profile`) — country of residence (cascade) is kept separate from nationality; multiple citizenships and statuses (Stateless, Refugee, Asylum seeker, Prefer not to say) are supported; only the account owner can see them.
- **Suggest a missing location** from any location picker (no account needed); an administrator reviews it and approving it adds the city to the database for everyone.
- **Local-currency prices everywhere**: every city is mapped to its country and currency (e.g. Marrakech → MAD, Nairobi → KES, Cape Town → ZAR, Lagos → NGN, Hangzhou → CNY, London → GBP, New York → USD, Tokyo → JPY), so cards, the detail page, the booking widget, receipts and emails show the price in the local currency of the stay's country. Bookings snapshot the currency and FX rate at booking time.
- **Typo-tolerant destination search**: the destination box suggests countries, regions, cities, landmarks and property names even when the text is misspelled or unaccented (`nairboi` → *Nairobi — did you mean?*); a typed destination combined with dates, guests and filters only returns stays that are actually available for those dates and big enough.
- **Dates that make sense**: check-in cannot be in the past, check-out must be after check-in, stays are capped at 30 nights; moving the check-in to or past the current check-out **auto-adjusts the check-out** (+1 day). Field-level messages sit next to each input and the server re-validates everything.
- **Four languages, right-to-left included**: English, French, Swahili and Arabic from the header switcher (231 message keys per language, 100 % coverage), `<html lang>` and `dir="rtl"` for Arabic, the choice persisted for the browser and on the profile.
- **Money you can trust**: the server computes every amount in integer minor units with the right number of decimals per currency (0 for KES/JPY, 2 for MAD/EUR/USD, 3 for BHD/KWD…), one rounding step per amount, the guest pays **zero service fee**, the 3 % commission is taken from the host subtotal only, and any amount sent by the browser is ignored. The booking keeps an **immutable snapshot** of the stay currency, the payment currency and their rates.
- **Printable booking receipt**: every confirmed booking has an A4 receipt (`GET /api/bookings/:id/receipt`) with guest, stay, dates, line items, taxes, total paid in the transaction currency, stay-currency total and rate, the 3 % fee paid by the host, the host payout and a sandbox notice — with a **Print / Save as PDF** button.
- Live availability: date search hides listings that are already booked or closed by the host.
- Property detail page with amenities, stay facts, official grade, guest reviews & average rating, occupied/blocked date ranges and a live price breakdown.
- **Integrated payment gateways at checkout**: Card (Visa/Mastercard/UnionPay, Luhn + expiry + CVV validation), **M-Pesa**, **MTN MoMo** (mobile-money phone number) and **PayPal** (email) — sandbox adapters that validate the details, store only a masked method (`Visa •••• 4242`, `M-Pesa ••• 482`, `MTN MoMo ••• 517`, `PayPal al•••@guest.test`) and return a transaction reference (`SD-CARD-…`, `SD-MPESA-…`, `SD-MOMO-…`, `SD-PP-…`).
- **Coupons at checkout**: active coupons are listed in the booking widget; the discount is applied before the 3% fee (the host still keeps 97% of what the guest actually pays). Minimum-spend rules are validated client- and server-side.
- Booking confirmation with the payment receipt, local-currency price breakdown, coupon line, the exact 3% platform fee / 97% host payout, **coins earned + new awards** and a preview of the confirmation email.
- **Two-sided check-in & check-out**: the guest presses "Confirm check-in" in *My trips* from the check-in day; the host presses "Confirm check-in" in the host dashboard. The stay becomes **Checked in** only when both have confirmed, and both timestamps are visible to both sides. The same handshake completes the stay at check-out (both confirming marks it **Completed** and queues the feedback-request email). Neither side can cancel once check-in has been confirmed.
- **Feedback & reviews**: after a completed stay the guest rates 1–5 stars and writes a comment; the review is published on the listing (with average rating), earns **+100 coins** and the ⭐ Feedback Star award, and emails the host + the guest.
- **Coins, awards & coupons** (`/rewards`): 1 coin = ¥0.10; guests earn 1 coin per ¥10 paid on every booking and 100 coins per feedback; coins are redeemed for coupons (¥20 off / ¥60 off / 15% off up to ¥200, 90-day validity); six awards (First Journey, Explorer, Globetrotter, Feedback Star, Trusted Voice, Coin Collector); coupon wallet, feedback history and coin ledger. The header shows the live coin balance.
- *My trips*: bookings with status badges, payment receipt, fee breakdown, handshake timeline, cancel before check-in (payment refunded, coupon restored, coins reversed, dates released) and the **Inbox** tab with every email sent to the guest.
- **Email outbox**: booking confirmation (receipt + local-currency breakdown + check-in note + coins), host new-booking notice, cancellation & refund, feedback request, review received/thanks, and welcome email with the welcome coupon. No SMTP is required — emails are stored in the `emails` table and readable via the API and the Inbox tab.

**Hosts (Abode hosts & Inn partners)**
- Hosts landing page (`/hosts`): the host pitch, a sample payout receipt (guest pays → 3% fee → host receives), 3% / ¥0 / 97% stats, how hosting works and a live earnings calculator (rate × nights → fee → 97% payout, compared with a 20% commission site).
- Register as an **Abode host** (can list Abodes, Villas and Casas) or an **Inn partner** (can list Inns); each account can only publish its own listing types.
- Create and edit listings (name, stay type, **country → region → district (optional) → city** cascade, **street address**, optional **postal code** and **latitude/longitude** pre-filled from the city centre, description, nightly price, cleaning fee, max guests, bedrooms, amenities, optional **suggested grade**, and **photos**). New listings start as **Pending review** and need admin approval before they are public.
- **Photo editor**: add up to 6 photos per listing — pick from built-in sample photos for the selected stay type, paste any `/stays/…` or `https://…` image URL, remove photos, and see which one is the **Cover** (first photo). A listing without photos uses the built-in photo for its stay type.
- **Grading is not up to hosts**: the host may only *suggest* a grade (1–5); the official grade is assigned by the platform admin, and any attempt to set `grade` through the API is rejected with a field error.
- Archive a listing (only when it has no confirmed bookings).
- Manage availability: block date ranges (maintenance, personal use) with an optional reason; blocks cannot overlap active bookings and cannot be in the past.
- Bookings table with guest, dates, local-currency total, 3% fee, 97% payout, **payment method**, **check-in/out handshake status (guest ✓ / host ✓ with timestamps)** and status; the host **confirms check-in and check-out** from here and can cancel a confirmed booking with a reason (guest refunded).
- Earnings summary: gross bookings, platform fee (3%), net payout, confirmed / checked-in / completed counts, listing status counts.
- Each listing card shows its full location — city, region, country, postal code and coordinates — so hosts can check what guests see.

**Admin**
- Approve or reject pending listings; rejecting requires a reason that the host sees and can fix by resubmitting.
- **Official grading**: pick a grade (1–5) while approving, or change/clear the grade of any live listing later (`POST /api/admin/properties/:id/grade`). The review card shows the host's suggestion next to the official grade.
- **Business intelligence panel** (top of the admin dashboard, v9): date filter *From / To* (inclusive on check-in, default last 12 months) and KPI tiles — guests, hosts, active properties, reservations by status, gross booking value, eligible commission revenue, partner payouts, taxes collected, average booking value, average length of stay, cancellation rate, occupancy (reserved nights ÷ capacity nights of approved listings) — plus *Most booked destinations*, *Highest performing properties* and a *Monthly booking trend*; the formulas are printed in the panel and returned in `definitions`; an empty period shows *No bookings in this period* with zero counts and no NaN.
- Platform stats: gross booking value (GMV), **commission revenue (3%)**, host payouts (97%), bookings by status (confirmed / checked in / completed / cancelled), member and listing counts, plus **payments (paid volume, refunds), reviews & average rating, coupons and emails sent**.
- Recent bookings table with local-currency total, fee, payout, payment method and status.
- **Global location coverage**: counts of countries/territories, nationalities, regions, districts, cities and member-suggested cities; **anonymous** top nationalities and top countries of residence; dataset provenance (source, licence, attribution, import time) from `geo_imports`.
- **Missing location requests**: filter pending / approved / rejected / all, approve a suggestion (region pre-selected when it can be matched, optional latitude/longitude and reviewer note) — which adds the city with `source = 'user'` or links an existing one — or reject it with a required reason.

### Payments, local currency, check-in/out, rewards & emails

| Area | How it works |
| --- | --- |
| **Payment methods (22, sandbox)** | `server/src/payments.js` defines `PAYMENT_GATEWAYS` — card, Apple Pay, Google Pay, PayPal, M-Pesa, MTN MoMo, Airtel Money, Orange Money, SEPA, iDEAL, Bancontact, BLIK, Klarna, UPI, Alipay, WeChat Pay, PayNow, Pix, Boleto, Mercado Pago, Mada, Fawry — and `validatePayment()`. `methodsForCountry(countryCode)` lists what a stay's country can use. Each adapter validates its fields (Luhn card number, expiry not past, CVV, phone digits, IBAN pattern, UPI `name@bank`, Pix key, 8-digit PayNow…), returns `{ gateway, methodLabel, details, reference }` with a synthetic `SD-<PREFIX>-…` reference and stores only **masked** details (`last4`, `brand`, `phoneLast3`, masked e-mail, `ibanLast4`, masked UPI). Raw card number, CVV, PIN, IBAN, UPI ID and phone are never stored. No gateway is called. Refunds get an `RF-…` reference. Full list: [`docs/INTERNATIONAL.md`](docs/INTERNATIONAL.md). |
| **Currencies & FX** | Prices are stored in base **CNY cents**; **166 currencies** and rates come from the bundled `server/data/intl/exchange-rates.json` (dated snapshot, indicative; refresh with `npm run fx:update --prefix server`). Property (stay) currency, the user's **display** currency and the **transaction** currency of a payment are kept distinct: `users.display_currency` / `localStorage['staydirect_display_currency']` only changes formatting, while the booking snapshots `currency` + `fx_rate` (stay) and `payment_currency` + `payment_rate` + `payment_amount` (charged) so receipts never change when rates move. Rounding: `server/src/money.js` (mirrored in `client/src/format.js`). |
| **Check-in / check-out** | Four timestamps on the booking (`guest_checked_in_at`, `host_checked_in_at`, `guest_checked_out_at`, `host_checked_out_at`). `syncStayStatus()` sets `checked_in` when both check-in stamps exist and `completed` when both check-out stamps exist. Check-in opens on the check-in date; check-out requires `checked_in`. |
| **Coins, awards, coupons** | `server/src/rewards.js`: `coinsForBooking(subtotalCents) = max(1, floor(subtotal / 1000))` (1 coin per ¥10), `FEEDBACK_COINS = 100`, `REDEEM_TIERS` (200 / 500 / 1000 coins), `AWARDS` and `evaluateAwards()`, `issueCoupon()`, `couponDiscountCents()`, `couponValidity()`. `coin_transactions` is the ledger; cancelling a booking reverses its coins and restores the coupon. |
| **Emails** | `server/src/mailer.js` writes into the `emails` table (kind, subject, body, to, booking, read_at). Kinds: `booking_confirmation`, `host_new_booking`, `booking_cancelled`, `review_request`, `review_received`, `review_thanks`, `welcome`. `GET /api/emails` returns the signed-in user's inbox; `POST /api/emails/:id/read` marks one read. |

### Global geography & nationality

| Area | How it works |
| --- | --- |
| **Datasets** | **GeoNames** (CC BY 4.0) supplies countries (`countryInfo.txt`), states/provinces/regions (`admin1CodesASCII.txt`), districts/counties (`admin2Codes.txt`) and cities with population > 5 000 (`cities5000.zip`, **70 271** cities). **mledoze/countries** (ODbL 1.0) supplies ISO 3166-1 alpha-2/alpha-3/numeric codes, official names, regions, currencies, phone codes, coordinates and English demonyms. Bundled as compact TSVs in `server/data/geo/` (≈ 5 MB); the app never calls an external service at runtime. Full details, licences and update steps: [`docs/GEO_DATA.md`](docs/GEO_DATA.md) |
| **Coverage** | **250** countries/territories (249 ISO 3166-1 codes + Kosovo `XK`, user-assigned), **254** nationalities (one demonym per country/territory with shared demonyms disambiguated, plus **Stateless**, **Refugee**, **Asylum seeker**, **Prefer not to say**), **3 803** regions, **47 802** districts, **70 271** cities. **22** countries/territories have no region level (e.g. Singapore, Vatican City, Gibraltar) — their cities are listed directly under the country |
| **Storage** | Indexed SQLite tables `countries`, `nationalities`, `admin1`, `admin2`, `cities` (with `source = 'geonames' \| 'user'`), `user_nationalities`, `location_requests`, `geo_imports`; `users` gains `residence_country_code`, `residence_region_id`, `residence_city_id`, `residence_city`; `properties` gains `country_code`, `region_id`, `district_id`, `city_id`, `postal_code`, `latitude`, `longitude` + 5 location indexes. Legacy `properties.city` text is kept and backfilled |
| **Migrations** | `runMigrations()` applies `server/src/migrations/001_geo_schema.sql` (geo tables/indexes, `IF NOT EXISTS`) and `002_geo_columns.js` (columns added only if missing via `PRAGMA table_info`), recorded in `schema_migrations`. `ensureGeoData()` imports the bundled dataset on first start and **backfills legacy listings** (alias-aware: *Marrakech* → *Marrakesh*) without touching users, bookings, payments, reviews or emails |
| **API** | `/api/geo/countries`, `/api/geo/countries/:code`, `/api/geo/countries/:code/regions`, `/api/geo/regions/:id/districts`, `/api/geo/cities`, `/api/geo/nationalities`, `/api/geo/describe`, `POST /api/geo/location-requests` — all paginated (`page`, `limit`, `hasMore`), debounced autocomplete, parent-filtered, backed by `(country_code, search_name)` / `(admin1_id, search_name)` indexes. `GET /api/properties` adds `country`, `region`, `district`, `cityId`, `near=lat,lng` + `radius` (km, 1–500), `sort=distance`, `page`/`limit` |
| **Proximity** | Bounding-box prefilter on `idx_properties_latlng (latitude, longitude)` followed by the exact great-circle distance (Haversine, R = 6371.0088 km) exposed to SQLite as `geo_distance_km()`. Results return `distanceKm` and sort nearest first |
| **UI components** | `GeoSearchSelect.vue` (ARIA combobox + listbox, ↑ ↓ Enter Esc, debounce, “Load more results”, clear button), `GeoPicker.vue` (Country → Region → District → City cascade; hidden region/district steps; inline or block layout), `NationalityPicker.vue` (multi-select chips, status shortcuts, max 8), `LocationRequestModal.vue` (“Can’t find your city? Suggest a location”) and the `geo` Pinia store with per-query caching |
| **Integration** | Registration (optional private section), `/profile` (My profile), home hero search, Explore filters (cascade + proximity + distance sort + Load more + legacy `?city=` links), listing form (geo required, street address, postal code, coordinates), host dashboard cards, property page (Location block + Nearby stays rail), admin dashboard (coverage, provenance, location-request review), footer attribution |
| **Privacy** | Residence and nationalities are returned **only to the account owner** (`/api/auth/me`, `/login`, `/register`, `PUT /api/auth/profile`); public listing/booking payloads contain neither; admins see **anonymous aggregate counts only**; location suggestions expose a member id only — no names or emails |
| **Attribution** | Footer: *Geographical data: GeoNames (CC BY 4.0) · country & nationality reference: mledoze/countries (ODbL 1.0)*; also shown in the admin coverage card and `GET /api/config` → `geoAttribution` |

### Grading scale (official, admin-assigned)

| Grade | Name |
| --- | --- |
| 1 | Basic |
| 2 | Standard |
| 3 | Comfort |
| 4 | Premium |
| 5 | Signature |

A listing's `grade` is `NULL` until an admin grades it ("Not yet graded"). The host's optional `suggested_grade` is stored separately and never becomes the official grade on its own.

### How the flat 3% works

1. The guest's **gross** price is `nightly rate × nights + cleaning fee`. There are no guest service fees.
2. If a **coupon** is applied, `discount = couponDiscountCents(coupon, gross)` (fixed amount, or percentage capped at `maxDiscount`, never more than the gross), and the **subtotal** is `gross − discount`. This is what the guest actually pays.
3. The platform fee is **3% of the subtotal**: `commission = commissionOf(subtotalCents, 300) = round(subtotal × 300 / 10000)` in integer cents (basis points, `config.commissionRate`). Taxes are **not** part of the commission base and are added on top of the guest total by the country's tax rules (`intl/taxes.js`).
4. The host's payout is `subtotal − commission` (97%).
5. The nightly rate, cleaning fee, discount, coupon code, subtotal, commission rate, commission amount and payout — plus the **currency and FX-rate snapshot** and the **payment receipt** — are stored on the booking row, so later price edits never change an existing booking.
6. **Cancelled bookings are never charged**: the payment is refunded (`RF-…` reference), the coupon is restored, the coins earned on the booking are reversed, and commission and payouts in host/admin statistics only count `confirmed`, `checked_in` and `completed` bookings.
7. The rate lives in one place — `server/src/config.js` (`commissionRate`, env `COMMISSION_RATE`, default `0.03`).

| Example (base CNY) | Amount |
| --- | --- |
| 3 nights × ¥680 + ¥120 cleaning fee | Gross **¥2,160.00** |
| Welcome coupon 10% off (max ¥100) | **− ¥100.00** |
| Guest pays (subtotal) | **¥2,060.00** |
| StayDirect platform fee (3%) | **¥61.80** |
| Host receives (97%) | **¥1,998.20** |

The same booking is converted to the local currency of the stay's country with the bundled indicative rate for that currency (e.g. Nairobi → **KES**, Marrakech → **MAD** 1.53764, Cape Town → **ZAR**, Lagos → **NGN**, Hangzhou → **CNY** 1) and, if the user chose another display currency, shown in that currency too. Conversion uses **integer minor units with currency-specific decimals** and a single rounding step per amount: a 1,680.00 CNY subtotal × 1.53764 → 2,583.2352 → **2,583.24 MAD**; × 3 → **7,749.72** (not 7,749.71 as naive float rounds can give).

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Vue 3 (Composition API, `<script setup>`), Pinia (**9 stores**: auth, intl, properties, bookings, partner, admin, rewards, emails, geo), Vue Router 4, Vite 6, hand-written CSS (responsive, RTL-aware, no UI framework) — **10 views, 18 components** |
| Backend | Node.js, Express 4 REST API, `cors` — **64 route handlers in 10 routers** + `GET /api/config`, `GET /api/health` |
| Database | SQLite via `better-sqlite3` **^13.2.0** (requires **Node.js ≥ 22**; SQLite 3.54, WAL mode, foreign keys, transactions, custom `geo_distance_km()` SQL function) — **25 tables, 42 foreign keys, 4 versioned migrations** (`schema_migrations(id, applied_at)`) |
| Payments | **22** local payment adapters in **sandbox mode** — validation, masked method labels, transaction references (`SD-…`) and refund references (`RF-…`); no money moves |
| Currencies | **166 currencies** from a bundled indicative FX snapshot (base CNY); display, stay and transaction currency kept distinct; booking-time snapshot; integer minor units |
| Emails | Built-in email outbox (`emails` table + `/api/emails`) for confirmations, receipts, cancellations, review requests and welcome mail — no SMTP needed |
| Geography | Bundled **GeoNames** (CC BY 4.0) + **mledoze/countries** (ODbL 1.0) dataset in `server/data/geo/` → indexed SQLite tables (`countries`, `admin1`, `admin2`, `cities`, `nationalities`, `user_nationalities`, `location_requests`, `geo_imports`); import/update scripts `npm run geo:update` / `npm run geo:import` |
| Photos | Per-listing photo gallery (`properties.photos` JSON array, max 6, first = cover), served as static files from `client/public/stays/` (28 free-licensed JPEGs, see `docs/PHOTO_CREDITS.md`), with per-stay-type fallback photos and SVG art as the last resort |
| Auth | Passwords hashed with **scrypt** (`N=32768, r=8, p=3, keylen=64`, per-user salt, automatic re-hash); HMAC-SHA256 bearer tokens (no extra dependency) carrying `token_version` — **server-side logout / password change revokes every earlier token**; `sessions` audit table; role checks on every protected route |
| Tests | Node built-in test runner (`node --test`): **42 tests** (`api.test.js` 1–28, `migrations.test.js` 29–30, `v9.test.js` 31–42) against temporary databases; **Playwright** repeatable runner `e2e/run.mjs`: **12 browser journeys** (J01–J11, incl. J02b) with console-error assertions, results in `docs/test-results/e2e-results.json` and [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) |

### How a request travels

```
Vue component → Pinia store action → api.js fetch('/api/...')  (Bearer token)
      → Express router (auth middleware → validation → business rules)
      → better-sqlite3 prepared statements (SQLite file)
      → JSON response { ... } or { error: { code, message, fields } }
      → Pinia state updates → Vue re-renders
```

In development Vite proxies `/api` to `http://localhost:4000`. In production Express serves the built SPA from `client/dist` on the same port.

### Project structure

```
staydirect/
├── package.json                  # convenience scripts (setup, build, start, test, reset)
├── README.md
├── docs/
│   ├── ASSESSMENT_MATRIX.md      # 84 requirements → code / test / endpoint / table / result (82 PASS, 2 PARTIAL)
│   ├── ARCHITECTURE.md           # layers, request lifecycle, module / API tables, security model
│   ├── DATABASE.md               # Mermaid ERD, 25 tables, 42 FKs, migrations, 15 read-only queries
│   ├── INTERNATIONAL.md          # i18n, currencies, taxes, phone/address, 22 payment methods, distances
│   ├── TEST_REPORT.md            # environment, 42 unit tests, 12 journeys, fresh-install evidence
│   ├── DEMO_GUIDE.md             # 5 / 10 / 15-minute demo scripts
│   ├── CHANGELOG.md              # v1 → v9
│   ├── V9_CHECKLIST.md           # stage-by-stage v9 progress and verified counts
│   ├── REQUIREMENTS_PROMPT.md    # requirements contract + follow-up prompts (v1–v9)
│   ├── QA_PREP.md                # 69 questions, 26 exercises, lecturer appendix
│   ├── GEO_DATA.md               # geo datasets, licences, attribution, import/update procedure
│   ├── PHOTO_CREDITS.md          # sources, creators and licences of the stay photos
│   ├── FINAL_REPORT.md           # project report
│   ├── GIT_PUSH_GUIDE.md         # commit & push guide for VS Code / Gitee
│   ├── test-results/e2e-results.json   # archived Playwright run
│   ├── screenshots-v9/           # v9 preliminary screenshots + receipt PDF + manifest
│   └── screenshots/              # earlier (v6–v7) screenshots referenced below
├── e2e/
│   ├── run.mjs                   # 12 Playwright journeys against an isolated DB
│   ├── screenshots.mjs           # capture docs/screenshots-v9/
│   └── package.json              # playwright ^1.49
├── server/
│   ├── package.json
│   ├── scripts/
│   │   ├── update-geo-data.js    # npm run geo:update — GeoNames + mledoze/countries → server/data/geo/
│   │   ├── import-geo.js         # npm run geo:import [-- --force]
│   │   └── update-fx-rates.js    # npm run fx:update — refresh server/data/intl/exchange-rates.json
│   ├── src/
│   │   ├── index.js / app.js     # HTTP server; Express app, /api/config, /api/health, static SPA, error handler
│   │   ├── config.js             # port, DB path, commission rate (0.03), token TTL, limits
│   │   ├── constants.js          # stay types, partner types, grade scale
│   │   ├── db.js / migrate.js    # SQLite open, schema, runMigrations() → schema_migrations(id, applied_at)
│   │   ├── migrations/
│   │   │   ├── 001_geo_schema.sql           # geo tables & indexes
│   │   │   ├── 002_geo_columns.js           # users/properties geo columns + backfill
│   │   │   ├── 003_international.js         # intl tables, booking currency/tax columns, payments rebuild
│   │   │   └── 004_session_revocation.js    # token_version, password_changed_at, sessions table
│   │   ├── auth.js               # scrypt, HMAC tokens, token_version check, requireAuth / requireRole
│   │   ├── money.js              # integer minor units, decimals per currency, commissionOf()
│   │   ├── analytics.js          # computeKpis(db,{from,to}) — admin BI
│   │   ├── receipt.js            # renderReceiptHtml(booking) — A4 receipt
│   │   ├── payments.js           # 22 sandbox gateways, validation, masking, references
│   │   ├── rewards.js            # coins, redeem tiers, awards, coupons
│   │   ├── mailer.js             # email outbox
│   │   ├── availability.js       # overlap queries, settle past stays, stay status sync
│   │   ├── utils.js              # ApiError, date/money helpers, serializers
│   │   ├── geo/                  # normalize.js, import.js, service.js, search.js (fuzzy suggestions)
│   │   ├── intl/                 # currencies.js, taxes.js, phone.js, address.js, locales.js, landmarks.js, recommendations.js, data.js
│   │   ├── routes/               # 10 routers, 64 handlers: auth, properties, bookings, partner, admin,
│   │   │                         #   rewards, emails, geo, intl, recommendations
│   │   └── seed.js               # demo accounts, 9 listings, 8 bookings, payments, 25 emails, coupons, awards
│   ├── tests/
│   │   ├── api.test.js           # tests 1–28
│   │   ├── migrations.test.js    # tests 29–30
│   │   └── v9.test.js            # tests 31–42
│   └── data/
│       ├── geo/                  # bundled GeoNames + mledoze/countries (≈ 5 MB)
│       ├── intl/exchange-rates.json   # 166 currencies, base CNY, indicative snapshot
│       └── staydirect.db         # created on first run (git-ignored)
└── client/
    ├── index.html / vite.config.js
    ├── public/stays/             # 28 stay photos + 4 per-type fallback covers
    └── src/
        ├── main.js, App.vue, router.js, api.js, constants.js, format.js, styles.css
        ├── i18n/index.js         # en, fr, sw, ar — 231 keys each, RTL, coverageReport()
        ├── stores/               # 9 Pinia stores: auth, intl, properties, bookings, partner, admin, rewards, emails, geo
        ├── components/           # 18: BrandLogo, CurrencySwitcher, GradeBadge, LanguageSwitcher, LocalTime, NavBar,
        │                         #   PhoneInput, PropertyCard, PropertyCover, StayRail, BookingWidget, BookingReceipt,
        │                         #   PropertyForm, BlocksModal, GeoSearchSelect, GeoPicker, NationalityPicker, LocationRequestModal
        └── views/                # 10: Home, Hosts, Explore, Property, Auth, Trips, Profile, Rewards, Partner, Admin
```

---

## Local setup

### Prerequisites

- **Node.js 22 or newer** (tested with Node 22.23.4 and npm 10.x) — required by `better-sqlite3` ^13.2.0
- **npm** (bundled with Node)
- **Git**
- No global database server is needed — SQLite is embedded and the database file is created automatically.
- `better-sqlite3` ^13.2.0 ships prebuilt binaries for common platforms; if none matches your machine, a C++ build toolchain (Xcode Command Line Tools / build-essential / MSVC) is required to compile it.
- `unzip` on the PATH is only needed when refreshing the geo dataset with `npm run geo:update` (macOS/Linux include it).

### 1. Install dependencies and initialise the database

```bash
cd staydirect
npm run setup
```

`setup` runs `npm install` in `server/` and `client/`, then `npm run reset` in `server/` which creates `server/data/staydirect.db` from `server/src/schema.sql`, runs the migrations, imports the bundled geo dataset (`server/data/geo/`) and loads demo data. Updating an existing database is automatic on the next start (no reset needed).

To refresh the geographical data from upstream later:

```bash
cd server
npm run geo:update              # download GeoNames + mledoze/countries, rebuild server/data/geo/
npm run geo:import -- --force   # load the refreshed files into SQLite
```

Equivalent manual commands:

```bash
cd server && npm install && npm run reset
cd ../client && npm install
```

### 2. Run in development (two terminals)

```bash
# Terminal 1 — REST API on http://localhost:4000
cd server
npm run dev

# Terminal 2 — Vue SPA on http://localhost:5173 (proxies /api to :4000)
cd client
npm run dev
```

Open **http://localhost:5173**.

### 3. Or run as a single production server

```bash
npm run build     # builds client/dist
npm start         # Express serves API + SPA on http://localhost:4000
```

Open **http://localhost:4000**.

### Configuration (optional environment variables)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | Express server port |
| `DB_PATH` | `server/data/staydirect.db` | SQLite database file location |
| `COMMISSION_RATE` | `0.03` | Flat platform commission (3%) |
| `TOKEN_SECRET` | dev secret | HMAC signing key for login tokens — change in production |
| `TOKEN_TTL_HOURS` | `168` | Login token lifetime |

### Demo accounts

All demo passwords follow the same pattern and are listed on the sign-in page under *Demo accounts* (one click fills and signs in).

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@staydirect.local` | `Admin123!` |
| Abode host (Maria Chen — Abodes, Villa, Casa) | `maria@homes.test` | `Partner123!` |
| Inn partner (Lakeside Inn Group) | `hotel@staydirect.test` | `Partner123!` |
| Guest (Alex Wang) | `alex@guest.test` | `Guest123!` |
| Guest (Priya Nair) | `priya@guest.test` | `Guest123!` |

### Reset the demo data

```bash
npm run reset     # deletes server/data/staydirect.db and re-seeds it
```

The seed creates 9 listings: 4 approved Abode-host listings (Abodes in Nairobi, a Villa in Marrakech, a Casa in Cape Town) + 1 pending Casa in Lagos, and 3 approved Inns (Hangzhou ×2, Shanghai) + 1 pending Inn in Cairo; plus 1 host-blocked range and completed/confirmed/cancelled bookings (relative to today's date) so every dashboard has meaningful numbers. Approved listings carry admin-assigned official grades; the two pending listings are ungraded. It also seeds **8 payments** (Card ×4, M-Pesa ×2, MTN MoMo ×1, PayPal ×1 — each with a masked label and an `SD-…` reference), **25 emails** (confirmations, cancellations, review requests, welcome), **2 reviews**, **3 coupons** (`WELCOME10` active for Alex, `SAVE30` used, `STAY50` active for Priya), **10 awards**, coin balances (Alex 728, Priya 850) and one stay starting today for Alex (Bo-Kaap Courtyard Casa) so the two-sided check-in can be tried immediately. Every seeded listing gets 2–3 photos in `properties.photos` (e.g. Riverside Loft Abode → `riverside-loft-abode-1.jpg`, `-2.jpg`; Riad Olive Grove Villa → 3 photos), including the two pending ones (Lagos Island Palm Casa, Nile Corniche Inn — Garden Twin), which show their photos in the host and admin views. A listing created without photos starts with `[]` and falls back to the built-in photo for its stay type. The seed also loads the bundled geo dataset (250 countries, 254 nationalities, 3 803 regions, 47 802 districts, 70 271 cities), gives every listing a structured location (country, region, district, city, postal code and coordinates — e.g. Riad Olive Grove Villa → Morocco / Marrakesh-Safi / Marrakesh / `40000` / `31.6258, -7.9891`), gives the demo members a residence and nationalities (Alex Wang → China, Chinese; Priya Nair → Kenya, Nairobi, Indian + Kenyan) and queues **two pending missing-location requests** (Muchatha in Kiambu County, Kenya; Kampong Glam in Singapore) so the admin review flow can be tried immediately.

---

## Business rules enforced by the API

| Rule | Behaviour | Where |
| --- | --- | --- |
| Roles | `guest`, `partner` (with `partnerType` `abode` = Abode host or `inn` = Inn partner), `admin`. Admin accounts are seeded, never created via the public API. | `routes/auth.routes.js` |
| Stay types | `abode`, `villa`, `casa`, `inn`. Abode hosts may list `abode`, `villa` or `casa`; Inn partners may only list `inn`. Any other value (including legacy `home`/`hotel`) is rejected. | `constants.js`, `routes/partner.routes.js` |
| Grading is not up to hosts | Hosts may send `suggestedGrade` (1–5, optional). Sending an official `grade` from a partner endpoint returns `400` with a field error on `grade`. Only admins can set/clear `grade` (approve body or `POST /api/admin/properties/:id/grade`). Editing a listing never changes its official grade. | `partner.routes.js`, `admin.routes.js` |
| Listing approval | New listings are `pending`, invisible to the public and not bookable until an admin approves them. Rejected listings show the reason; editing them resubmits as `pending`. | `partner.routes.js`, `admin.routes.js` |
| Date validation | `YYYY-MM-DD` real calendar date, check-out after check-in, check-in not in the past, max 30 nights, guests a whole number 1–12 and ≤ listing's max guests — rejected with `400` and `fields.checkIn/checkOut/guests` messages. The widget auto-moves the check-out to check-in + 1 day when the check-in reaches it. | `utils.js` (`isValidDate`, `validateStayRange`), `BookingWidget.vue` |
| No double booking | A stay occupies `[checkIn, checkOut)`; overlap test `existing.start < new.end AND existing.end > new.start`. Check-out day is free for the next check-in. Check and insert run in one SQLite transaction. | `availability.js`, `bookings.routes.js` |
| Host blocked dates | Hosts can block ranges (not in the past, not overlapping confirmed bookings or other blocks); blocked ranges make the dates unbookable and are returned by the public detail endpoint. | `partner.routes.js` |
| Own listing | A partner cannot book their own listing (`403 OWN_PROPERTY`). | `bookings.routes.js` |
| 3% commission | Server-authoritative and snapshotted on the booking in integer cents: `commission = commissionOf(subtotal, rateBp)` = `round(subtotal × 300 / 10000)` where `subtotal = gross − coupon discount`; `payout = subtotal − commission`; taxes are excluded from the base; **zero guest fee**. Any amount sent by the client is ignored. | `money.js`, `bookings.routes.js` |
| Payment required | A booking cannot be created without a valid payment. One of the 22 sandbox gateways validates its fields (Luhn, MM/YY not past, CVV, phone 9–15 digits, IBAN, UPI, Pix, PayNow, e-mail), stores a masked method label + `SD-…` reference and marks the booking `paid`. | `payments.js`, `bookings.routes.js` |
| Coupons | A coupon must be `active`, unexpired, and the gross amount must reach `min_spend`; discount = fixed or percent capped at `max_discount`, never above the gross. Using it marks it `used`; cancelling restores it (`active`, or `expired` if past its date). | `rewards.js`, `bookings.routes.js` |
| Coins & awards | 1 coin = CNY 0.10. Earn `max(1, floor(subtotal_cents / 1000))` coins per paid booking and 100 per feedback. Redeeming deducts coins immediately and issues a coupon. Cancelling reverses the booking's coins (never below 0). Awards are granted by `evaluateAwards()` and stored once per user. | `rewards.js`, `rewards.routes.js` |
| Status lifecycle | `confirmed → checked_in` when **both** guest and host confirm check-in; `checked_in → completed` when **both** confirm check-out (also auto-completed when `check_out < today`). `confirmed → cancelled` by the guest (before check-in day, no check-in stamps) or by the host (no check-in stamps). Cancelled bookings refund the payment, restore the coupon, reverse coins and void the commission. | `availability.js`, `bookings.routes.js`, `partner.routes.js` |
| Check-in / check-out | Check-in opens on the check-in date (`today >= check_in`); check-out requires status `checked_in`. Each side has its own timestamp; both timestamps are returned to both parties. | `bookings.routes.js`, `partner.routes.js` |
| Feedback | Only the guest, only for a `completed` stay, once per booking: rating 1–5, comment 5–600 characters. Published on the listing and counted in the average rating. | `bookings.routes.js`, `properties.routes.js` |
| Currencies | Listings are priced in base CNY; each listing's country gives its stay currency (derived from `countries.currency_code`, returned by the API as `currency`). Bookings snapshot the **stay** currency + `fx_rate` and the **payment** currency + `payment_rate` + `payment_amount`; later rate changes never alter them. Integer minor units with currency-specific decimals (`decimalsFor`); the display currency is formatting only. | `money.js`, `intl/currencies.js`, `bookings.routes.js`, `utils.js` |
| Auth & sessions | scrypt password hashes; signed token `{ sub, role, iat, exp, tv }` valid only while `tv === users.token_version`; `POST /api/auth/logout` and `POST /api/auth/password` bump `token_version` so every earlier token is refused (401); `sessions` row per login/register/logout/password change; token TTL 168 h. | `auth.js`, `auth.routes.js`, migration 004 |
| Roles | `requireRole` per route: admin routes need `admin`, partner routes `partner`, booking actions the owning guest, partner actions the listing owner. Cross-role access → 403, missing/invalid/revoked token → 401. | `auth.js`, all routers |
| Booking state machine | `confirmed → checked_in` (both sides), `checked_in → completed` (both sides or check-out date passed), `confirmed → cancelled` only; cancellation of any other state → `409 INVALID_STATUS`; second check-in → `409 ALREADY_CHECKED_IN`; second check-out → `409 ALREADY_CHECKED_OUT`; second review → `409 ALREADY_REVIEWED`. | `bookings.routes.js`, `partner.routes.js`, `availability.js` |
| Emails | Every confirmation, host notice, cancellation/refund, review request, review notification and welcome is written to `emails`; users only see emails addressed to them (`user_id` or `to_email`). | `mailer.js`, `emails.routes.js` |
| Archive | A listing with confirmed or checked-in bookings cannot be archived. | `partner.routes.js` |
| Listing location | Country + city are required and must exist in the geo tables; region/district must belong to the selected country/region/district; coordinates default to the city centre; postal code is optional (`1–20` letters, digits, spaces or hyphens); invalid or mismatched ids → `400` with `fields`. Legacy payloads that send only `city` text are resolved against the dataset (alias-aware). | `geo/service.js` (`resolvePropertyLocation`), `partner.routes.js` |
| Nationality & residence | Nationality is separate from country of residence. Up to **8** nationalities per member (ids or codes, duplicates removed); statuses (`Stateless`, `Refugee`, `Asylum seeker`, `Prefer not to say`) are valid nationalities. Residence is optional, but a region/city must belong to the chosen country. Only the owner receives `residence` and `nationalities`; admin stats contain anonymous counts only. | `geo/service.js` (`parseNationalityInput`, `parseResidenceInput`, `nationality` helpers), `auth.routes.js` |
| Missing locations | Anyone can submit a suggestion (2–80 char city, optional region/district/note/coordinates); a duplicate pending request for the same country + city → `409 ALREADY_REQUESTED`. Admins approve (adds a `source = 'user'` city or links an existing one; a region is required when the country has regions) or reject with a reason of 3–300 characters. | `geo.routes.js`, `admin.routes.js` |
| Geo search | `country`/`region`/`district`/`cityId` filters must exist and belong together (`400` with `fields`); `near` must be `lat,lng` and `radius` 1–500 km; invalid `page`/`limit` fall back to defaults (max 100 listings per page). | `properties.routes.js`, `geo.routes.js` |
| Migrations | Schema changes are applied as versioned, non-destructive migrations (`schema_migrations`); existing rows are never deleted or rewritten, only new columns are added and legacy listings are backfilled where a city match exists. | `migrate.js`, `migrations/` |
| Error format | Every error is `{ "error": { "code", "message", "fields"? } }` with a proper HTTP status (400 / 401 / 403 / 404 / 409 / 500). | `app.js` |

---

## REST API reference

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/config` | – | Public config: commission rate, limits, today's date, payment gateways, coin value, redeem tiers, awards, **geo attribution** (`geoAttribution`) |
| `POST` | `/api/auth/register` | – | Register a guest or a partner (`role: "partner"`, `partnerType: "abode" \| "inn"`); optional `residenceCountry`, `residenceRegionId`, `residenceCityId`, `residenceCity`, `nationalities` (ids/codes, max 8); travelers receive a welcome coupon + welcome email |
| `POST` | `/api/auth/login` | – | Sign in, returns `{ token, user }`; writes a `login` row to `sessions` |
| `POST` | `/api/auth/logout` | Bearer | Server-side sign-out: bumps `token_version` so every token issued earlier is rejected (401); logs a `logout` session row |
| `POST` | `/api/auth/password` | Bearer | Change password `{ currentPassword, newPassword }`: re-hashes with scrypt, bumps `token_version` (every earlier token is revoked) and returns a fresh `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Current user (incl. `coins`, own `residence` and `nationalities`) |
| `PUT` | `/api/auth/profile` | Bearer | Update own profile: `name`, residence keys (replace the residence; empty strings clear it) and/or `nationalities` (replaces the list, `[]` clears it) |
| `GET` | `/api/properties` | – | Search approved listings: `q` (typo-tolerant free text over country, city, region, property name and landmark, combined with dates, guests and availability), `country` (ISO2), `region` (admin1 id), `district` (admin2 id), `cityId`, legacy `city` text, `type` = `abode\|villa\|casa\|inn`, `guests`, `checkIn`, `checkOut`, `near=lat,lng` + `radius` (km, 1–500, default 50), `sort` = `recommended\|distance\|grade_desc\|price_asc\|price_desc`, `page`/`limit` (default 1/24, max 100). Returns `{ items, total, page, limit, pages, hasMore, commissionRate }`; each item includes `country`, `countryCode`, `regionName`, `districtName`, `cityId`, `cityName`, `postalCode`, `latitude`, `longitude`, `distanceKm` (when `near`), `currency`, `currencyName`, `photos` |
| `GET` | `/api/properties/:id` | – | Listing detail + structured location (`countryCode`, `regionName`, `districtName`, `cityName`, `postalCode`, `latitude`, `longitude`) + `photos` + unavailable ranges + `reviews` + `rating { count, average }` |
| `GET` | `/api/geo/countries` | – | All ISO 3166 countries/territories; `q` (search), `region`, `page`, `limit` (default 50, max 300) |
| `GET` | `/api/geo/countries/:code` | – | One country incl. `hasRegions` (whether it has a region level) |
| `GET` | `/api/geo/countries/:code/regions` | – | States/provinces/regions of a country; `q`, `page`, `limit`; `hasRegions: false` + empty list for countries without regions |
| `GET` | `/api/geo/regions/:id/districts` | – | Districts/counties of a region; `q`, `page`, `limit` |
| `GET` | `/api/geo/cities` | – | Cities of a country (`country` required; optional `region`, `district`, `q`, `page`, `limit` ≤ 50), most populous first |
| `GET` | `/api/geo/nationalities` | – | Nationalities and statuses; `q`, `kind` = `national\|status`, `page`, `limit` (max 300) |
| `GET` | `/api/geo/describe` | – | Resolve picker labels & coordinates from `country`, `region`, `cityId` or legacy `city` text |
| `GET` | `/api/geo/destinations` | – | **Tolerant destination suggestions** for the search box: `?q=` (any spelling), `limit` (≤ 20) → `{ query, fuzzy, suggestions: [{ kind, id, label, subtitle, filter, score }], message }` — `nairboi` → Nairobi (city, *did you mean?*) |
| `POST` | `/api/geo/location-requests` | – (optional Bearer) | Suggest a missing location: `{ countryCode, regionId?, regionName?, districtName?, cityName, latitude?, longitude?, note? }` → `201 { request }` |
| `POST` | `/api/bookings` | Guest / partner | Create a **paid** booking: `{ propertyId, checkIn, checkOut, guests, couponCode?, payment }`. The server computes every amount (client amounts are ignored). `payment` is one of the 22 gateways — e.g. `{ gateway: 'card', cardName, cardNumber, expiry, cvv, currency? }`, `{ gateway: 'mpesa' \| 'mtn_momo' \| 'airtel_money' \| 'orange_money' \| 'fawry', phone }`, `{ gateway: 'paypal' \| 'klarna' \| 'mercadopago', email }`, `{ gateway: 'sepa', accountName, iban }`, `{ gateway: 'ideal', bank }`, `{ gateway: 'upi', upiId }`, `{ gateway: 'pix', pixKey }`, `{ gateway: 'paynow', phone }`, `{ gateway: 'boleto' }`, `{ gateway: 'apple_pay' \| 'google_pay' \| 'bancontact' \| 'blik' }`, wallets `account?` — see `server/src/payments.js` and [`docs/INTERNATIONAL.md`](docs/INTERNATIONAL.md) §5. Returns `201 { booking, payment, … }` with the commission / payout / snapshot breakdownone }` / `{ gateway: 'paypal', email }`. Returns `{ booking, payment, emails, coinsEarned, newAwards }` |
| `GET` | `/api/bookings/me` | Bearer | My bookings (with receipt, stay + payment currency snapshot, handshake timestamps, `reviewed`) |
| `GET` | `/api/bookings/:id/receipt` | Guest (owner) / listing host / admin | **Printable A4 HTML receipt** (`text/html`): guest, stay, dates, line items, taxes, total paid in the transaction currency, stay-currency total + rate, 3 % fee paid by host, host payout, sandbox notice; 403 for anyone else |
| `POST` | `/api/bookings/:id/check-in` | Booking owner | Guest confirms check-in (from the check-in date) |
| `POST` | `/api/bookings/:id/check-out` | Booking owner | Guest confirms check-out (requires status `checked_in`) |
| `POST` | `/api/bookings/:id/cancel` | Booking owner | Cancel a confirmed booking before check-in day: refund, coupon restore, coins reversed, cancellation email |
| `POST` | `/api/bookings/:id/review` | Booking owner | Feedback for a completed stay `{ rating: 1-5, comment }` → +100 coins, awards, emails; returns `{ review, coinsEarned, newAwards, emails, booking }` |
| `GET` | `/api/rewards/summary` | Bearer | Coins, value, coupons, awards (earned/locked), coin activity, stays waiting for feedback, feedback history, redeem tiers |
| `POST` | `/api/rewards/redeem` | Bearer | Redeem coins for a coupon `{ tierId: 'small' \| 'medium' \| 'large' }` → `{ coupon, coins, tier }` |
| `GET` | `/api/emails` | Bearer | The user's email inbox/outbox `{ items, unread }` |
| `POST` | `/api/emails/:id/read` | Bearer (recipient) | Mark an email as read |
| `GET` | `/api/partner/properties` | Partner | My listings + per-listing revenue / fee / payout |
| `POST` | `/api/partner/properties` | Partner | Create a listing (starts `pending`; location: `countryCode`, `regionId?`, `districtId?`, `cityId`/`city`, `address`, `postalCode?`, `latitude?`, `longitude?`; optional `suggestedGrade`; `grade` is rejected; optional `photos`: array of up to 6 image URLs starting with `/` or `http(s)://`) |
| `PUT` | `/api/partner/properties/:id` | Partner (owner) | Edit a listing (can update `suggestedGrade` and `photos`; omitting `photos` keeps the gallery; official `grade` untouched) |
| `DELETE` | `/api/partner/properties/:id` | Partner (owner) | Archive a listing (blocked if it has active bookings) |
| `GET` | `/api/partner/properties/:id/blocked-dates` | Partner (owner) | Blocked ranges + occupied booking ranges |
| `POST` | `/api/partner/properties/:id/blocked-dates` | Partner (owner) | Block a date range |
| `DELETE` | `/api/partner/properties/:id/blocked-dates/:blockId` | Partner (owner) | Remove a blocked range |
| `GET` | `/api/partner/bookings` | Partner | Bookings on my listings (optional `?status=confirmed\|checked_in\|completed\|cancelled`) |
| `POST` | `/api/partner/bookings/:id/check-in` | Partner (owner) | Host confirms check-in (from the check-in date) |
| `POST` | `/api/partner/bookings/:id/check-out` | Partner (owner) | Host confirms check-out (requires status `checked_in`) |
| `POST` | `/api/partner/bookings/:id/cancel` | Partner (owner) | Host cancels a confirmed booking (optional reason) — guest refunded |
| `GET` | `/api/partner/summary` | Partner | Gross, 3% fee, 97% payout, booking counts (`confirmed`, `checkedIn`, `completed`, `cancelled`) |
| `GET` | `/api/admin/properties` | Admin | All listings (optional `?status=pending`) |
| `POST` | `/api/admin/properties/:id/approve` | Admin | Approve a pending/rejected listing; optional `{ grade: 1-5 }` assigns the official grade |
| `POST` | `/api/admin/properties/:id/grade` | Admin | Set (`1-5`) or clear (`null`) the official grade of any listing |
| `POST` | `/api/admin/properties/:id/reject` | Admin | Reject a pending listing (`{ reason }`) |
| `GET` | `/api/admin/analytics` | Admin | **Business intelligence** `?from=YYYY-MM-DD&to=YYYY-MM-DD` (inclusive check-in window, default last 12 months) → `{ kpis, destinations, topProperties, monthly, empty, definitions }`: guests, hosts, active properties, reservations by status, GMV, eligible commission, payouts, taxes, average booking value, average length of stay, cancellation rate, occupancy — null-safe and zero-safe |
| `GET` | `/api/admin/stats` | Admin | GMV, commission revenue, payouts, booking/user/listing counts, community stats (reviews, coupons, emails, payments), `geo` (counts, anonymous top nationalities / residence countries, dataset imports), recent bookings |
| `GET` | `/api/admin/location-requests` | Admin | Missing-location suggestions (`status=pending\|approved\|rejected`, `page`, `limit`), pending first |
| `POST` | `/api/admin/location-requests/:id/approve` | Admin | Approve a pending request: `{ regionId?, latitude?, longitude?, note? }` → adds a `source = 'user'` city (or links an existing one); returns `{ request, city, existed }` |
| `POST` | `/api/admin/location-requests/:id/reject` | Admin | Reject a pending request: `{ reason }` (3–300 chars) |

---

## Database schema

Full definitions: [`server/src/schema.sql`](server/src/schema.sql) plus the four idempotent migrations in `server/src/migrations/` (`001_geo_schema.sql`, `002_geo_columns.js`, `003_international.js`, `004_session_revocation.js`), recorded in `schema_migrations (id PK, applied_at)`. The database has **25 tables** (plus SQLite's internal `sqlite_sequence`) and **42 foreign keys** across 20 tables. Amounts are stored as **INTEGER minor units** (cents for CNY-based columns such as `price_per_night`, `subtotal`, `commission_amount`); per-currency amounts use the currency's own decimals (`decimalsFor`) and every booking snapshots its rates (`fx_rate`, `payment_rate`, `commission_rate`). A detailed data dictionary is in [`docs/DATABASE.md`](docs/DATABASE.md).

### Core tables

| Table | Key columns |
| --- | --- |
| `users` | `id`, `name`, `email` (unique, case-insensitive), `password_hash` (scrypt N=32768, r=8, p=3), `role` (`guest`/`partner`/`admin`), `partner_type` (`abode`/`inn`), `coins` (≥ 0), **`residence_country_code`, `residence_region_id`, `residence_city_id`, `residence_city`** (nullable, private), **`phone_country_code`, `phone_national`, `phone_e164`**, **`locale`** (en/fr/es/ar), **`display_currency`**, **`token_version`** (JWT revocation counter, bumped on logout and password change), **`password_changed_at`**, `created_at` |
| `properties` | `id`, `owner_id → users`, `name`, `type` (`abode`/`villa`/`casa`/`inn`), `city` (display text, kept for compatibility), **`country_code`, `region_id`, `district_id`, `city_id`, `postal_code`, `latitude`, `longitude`**, `address`, `description`, `price_per_night`, `cleaning_fee`, `max_guests`, `bedrooms`, `amenities` (JSON), `photos` (JSON array of image paths/URLs, max 6, first = cover), `suggested_grade` (1–5, host suggestion), `grade` (1–5, official admin-assigned, `NULL` = not graded), `status` (`pending`/`approved`/`rejected`/`archived`), `rejection_reason`, `created_at` |
| `blocked_dates` | `id`, `property_id → properties`, `start_date`, `end_date` (half-open range), `reason`, `created_at` |
| `bookings` | `id`, `property_id`, `guest_id`, `check_in`, `check_out`, `nights`, `guests`, `nightly_rate`, `cleaning_fee`, `discount_amount`, `coupon_code`, `subtotal`, **`tax_amount`, `tax_details` (JSON: rule code, name, rate_bp, amount), `total_amount`**, `commission_rate`, `commission_amount`, `payout_amount`, `currency` (stay/display currency), `fx_rate` (stay currency per 1 CNY), **`payment_currency`, `payment_amount`, `payment_rate`** (what the guest actually paid, in the chosen payment currency), `payment_gateway`, `payment_ref`, `payment_method`, `payment_status` (`unpaid`/`paid`/`refunded`), `paid_at`, `refund_ref`, `refunded_at`, `status` (`confirmed`/`checked_in`/`completed`/`cancelled`), `guest_checked_in_at`, `host_checked_in_at`, `guest_checked_out_at`, `host_checked_out_at`, `cancelled_by`, `cancel_reason`, `cancelled_at`, `created_at` — all money snapshots are immutable after creation (test 37) |
| `payments` | `id`, `booking_id → bookings`, `gateway` (CHECK list of the 22 gateway ids, widened by migration 003), `reference` (unique, `SD-<PREFIX>-<10hex>`), `method_label`, `amount` (CNY cents, legacy column), `currency`, `local_amount`, **`charge_currency`, `charge_amount`, `charge_rate`** (amount actually charged in the payment currency), **`refund_amount`**, `status` (`paid`/`refunded`), `details` (JSON), `refund_ref`, `refunded_at`, `created_at` |
| `reviews` | `id`, `booking_id` (unique), `property_id`, `guest_id`, `rating` (1–5), `comment`, `coins_awarded`, `created_at` |
| `coupons` | `id`, `user_id`, `code` (unique), `label`, `kind` (`fixed`/`percent`), `value`, `min_spend`, `max_discount`, `source` (`welcome`/`redemption`/`feedback`/`promo`), `status` (`active`/`used`/`expired`), `expires_at`, `used_booking_id`, `used_at`, `created_at` |
| `user_awards` | `id`, `user_id`, `code`, `earned_at` — unique `(user_id, code)` |
| `coin_transactions` | `id`, `user_id`, `amount` (+/−), `reason`, `booking_id`, `created_at` |
| `emails` | `id`, `user_id`, `to_email`, `subject`, `kind`, `booking_id`, `body`, `read_at`, `created_at` |
| `sessions` | `id`, `user_id → users`, `event` (`register`/`login`/`logout`/`password_change`), `token_version`, `user_agent`, `created_at` — index `idx_sessions_user` (migration 004) |

### Geography & international reference tables

| Table | Key columns |
| --- | --- |
| `countries` | `code` PK (ISO2), `iso3`, `numeric_code`, `name`, `official_name`, `region`, `subregion`, `currency_code`, `currency_name`, `phone_code`, `capital`, `latitude`, `longitude`, `geoname_id`, `is_iso`, `search_name` — indexes on `search_name`, `region` |
| `nationalities` | `id`, `code` (unique), `name`, `female_form`, `country_code → countries`, `kind` (`national`/`status`), `search_name` — index on `search_name` |
| `admin1` | `id`, `country_code → countries`, `code`, `name`, `geoname_id`, `search_name`, unique `(country_code, code)` — index `(country_code, search_name)` |
| `admin2` | `id`, `country_code`, `admin1_id → admin1`, `code`, `name`, `geoname_id`, `search_name`, unique `(admin1_id, code)` — indexes `(admin1_id, search_name)`, `(country_code)` |
| `cities` | `id`, `country_code → countries`, `admin1_id → admin1`, `admin2_id → admin2`, `name`, `ascii_name`, `search_name`, `geoname_id` (unique), `latitude`, `longitude`, `population`, `timezone`, `source` (`geonames`/`user`), `created_at` — indexes `(country_code, search_name)`, `(admin1_id, search_name)`, `(admin2_id)`, `(country_code, population DESC)` |
| `user_nationalities` | `user_id → users`, `nationality_id → nationalities`, `created_at`, PK `(user_id, nationality_id)` — index on `nationality_id` |
| `location_requests` | `id`, `user_id` (id only), `country_code`, `region_id`, `region_name`, `district_name`, `city_name`, `latitude`, `longitude`, `note`, `status` (`pending`/`approved`/`rejected`), `admin_note`, `reviewed_by`, `reviewed_at`, `created_city_id → cities`, `created_at` — index on `status` |
| `geo_imports` | `id`, `dataset`, `name`, `version`, `source_url`, `licence`, `attribution`, `record_count`, `imported_at`, `details` |
| `exchange_rates` | `code` PK (ISO 4217), `name`, `symbol`, `decimals` (0–3), `rate` (units per 1 CNY), `updated_at`, `source` (`open.er-api.com`) — **166 currencies** loaded by migration 003 / `fx:import` from `server/data/intl/exchange-rates.json` (snapshot 2026-12-23) |
| `address_formats` | `country_code` PK → `countries`, `region_label`, `locality_label`, `postal_label`, `postal_required`, `postal_regex`, `field_order` (JSON), `note`, `source`, `updated_at` |
| `tax_rules` | `id`, `country_code → countries`, `code`, `name`, `kind` (`percent`/`per_guest_night`/`per_night`), `rate_bp` (basis points), `per_guest_night_cents`, `per_night_cents`, `note`, `active` |
| `country_regulations` | `country_code` PK → `countries`, `summary`, `id_requirement`, `tourist_tax_note`, `check_in_note`, `source`, `updated_at` |
| `landmarks` | `id`, `city_id → cities`, `country_code`, `region_id`, `name`, `kind`, `iata`, `latitude`, `longitude`, `source` — 112 landmarks used for local time / recommendation context |
| `schema_migrations` | `id` PK (e.g. `004_session_revocation.js`), `applied_at` — applied migrations, in order |

---

## Testing

See [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) for the full evidence report (commands, per-test results, timings, environment) and the latest machine-readable output in [`docs/test-results/`](docs/test-results/).

### Automated API tests — 42 tests, 3 files

```bash
cd server
npm test          # or from the repo root: npm test
```

`npm test` runs **42 tests** with `node:test` against a **fresh temporary database** (never `server/data/staydirect.db`): `server/tests/api.test.js` (28 tests), `server/tests/migrations.test.js` (2 tests) and `server/tests/v9.test.js` (12 tests).

**API suite — `api.test.js`, 28 tests in file order** (the names below are the actual `test(...)` names; the short descriptions follow the assertions):

1. `registration validates input and rejects duplicate emails` — registration validation, duplicate e-mail, login failure, Abode host / Inn partner registration (legacy partner types rejected), welcome coupon + welcome e-mail for travellers.
2. `listing types: Abode hosts list abodes, villas and casas; Inn partners list inns` — stay-type rules; legacy `type=hotel` filter rejected; listings expose `country`, `currency`, `currencyName` (Nairobi → KES, Cape Town → ZAR).
3. `partner listings: validation, pending status and admin approval` — listing validation, pending → approved flow.
4. `listing photos: hosts attach up to 6 image URLs, photos persist across edits and invalid ones are rejected` — `photos: []` on create, up to 6 `/stays/…` or `https://…` URLs, duplicates removed, persist across edits, `javascript:` URLs / plain text / 7+ photos → `400 fields.photos`.
5. `grading: only admins assign the official grade, hosts can only suggest` — hosts suggest, admins assign/clear, invalid grades rejected, non-admins `403`, editing never overwrites the official grade.
6. `booking calculates the 3% commission and enforces validation rules` — past/reversed dates, too many guests, own listing, 1600 → 48 fee → 1552 payout, missing/bad payment → `400` with field errors.
7. `overlapping bookings are rejected, adjacent dates are allowed` — `409 DATES_UNAVAILABLE`; adjacent dates allowed; date search hides occupied listings.
8. `host blocked dates prevent bookings and cannot overlap confirmed bookings` — conflict with a confirmed booking rejected, free range blocked, booking into blocked range rejected, unblocking re-opens the dates.
9. `cancelling a booking releases the dates, refunds the payment and voids the commission` — refund `RF-…`, coupon restored, coins reversed; foreign cancellation forbidden; host cancellation records the reason and refunds.
10. `partner summary and admin stats count commission only on active bookings` — commission counted only on `confirmed` + `checked_in` + `completed`; role protection (`403`) and missing token (`401`).
11. `payment gateways: instrument validation, receipts, local currency snapshot and emails` — legacy four gateways (Card, M-Pesa, MTN MoMo, PayPal) produce a paid booking with masked labels, `SD-…` references, `paid` status and the local-currency snapshot; invalid gateway rejected.
12. `coupons reduce the subtotal before the 3% fee; coins and awards are earned and redeemable` — coupon before commission, minimum spend, marked used; coins per booking (1 per ¥10); awards unlocked; cancel restores coupon and reverses coins; redeem coins → `COINS-…` coupon, insufficient coins → `409`.
13. `check-in and check-out require both guest and host confirmation; feedback earns coins and awards` — `409 CHECKIN_NOT_OPEN` before the date, both sides → `checked_in`, both check-outs → `completed`, double check-in → `409 ALREADY_CHECKED_IN`, no cancellation after check-in; feedback only for completed stays, once per booking, +100 coins, Feedback Star, review on the property with average rating.
14. `email outbox stores confirmations and reviews for guests and hosts` — guest confirmation + host notice, cancellation/refund, review request, review received/thanks, welcome e-mail; inbox lists only the user's own e-mails and marks them read.
15. `geo reference data: ISO 3166 countries and territories, nationalities, regions, districts and cities` — 250 countries/territories (`XK` not ISO), aliases (*Ivory Coast* → Côte d'Ivoire, accent-folded *São Tomé*), 254 nationalities incl. four statuses, pagination.
16. `geo cascade: country → region → district → city autocomplete, pagination and countries without regions` — Kenya → Nairobi County → Nairobi; South Africa → Western Cape → City of Cape Town → Cape Town; Singapore `hasRegions: false`; validation; `/api/geo/describe` restores labels incl. the alias *Marrakech*.
17. `nationality and residence: multiple citizenships, stateless status, profile updates and privacy` — register with residence + three nationalities; only the owner sees them; profile updates; public payloads and admin stats expose no personal nationality data.
18. `listing location: structured country, region, district, city, postal code and coordinates` — coordinates default to the city centre, legacy text-only payload resolves, mismatched ids rejected with `fields`.
19. `accommodation search: filter by country, region, city and proximity, with pagination` — combined filters, `near` + `radius` with `sort=distance` (nearest first, `distanceKm`), `page`/`limit`/`hasMore`, invalid `near`/`radius` rejected.
20. `missing locations: public submission, admin review, approval adds the city, rejection needs a reason` — anonymous and signed-in submission, duplicate pending → `409`, approval adds `source = 'user'` city (searchable), existing city linked, countries without regions need no region, rejection needs a reason.
21. `multi-currency: exchange-rate table, config, booking currency conversion and admin aggregates` — `exchange_rates` and `/api/config` currencies, booking conversion, admin aggregates.
22. `international phone codes: dial-code picker, E.164 parsing, profile save and privacy`.
23. `country-specific address formats: labels, field order, postal validation and formatted addresses`.
24. `local time zones: cities carry IANA time zones and listings expose their stay time zone`.
25. `country taxes and accommodation regulations: preview, booking breakdown and 3% on the host subtotal only`.
26. `international payment methods: 22 gateways, country filtering and instrument validation`.
27. `distance from airports, city centres and tourist attractions`.
28. `location-based property recommendations: similar stays, guest history and residence`.

**Migrations suite — `migrations.test.js`, 2 tests:**
- `non-destructive migration: existing rows survive, geo columns are added and backfilled` — a database built with the pre-geo schema is opened: rows survive, geo tables/columns are added, migrations 001–002 recorded, dataset imported, the legacy Nairobi listing backfilled (`KE`, Kenya, KES, Nairobi County, coordinates).
- `migrations and geo import are idempotent when the database is reopened` — reopening runs no pending migrations, `ensureGeoData()` returns `{ imported: null, backfilled: 0 }`, counts unchanged.

**v9 suite (`server/tests/v9.test.js`, tests 31–42) — the "money & trust" assertions:**

| # | Test name | What it proves |
| --- | --- | --- |
| 31 | `money policy: a single rounding step per amount reconciles unit × nights` | `toMinorUnits(168000, 1.53764, 2) === 258324` (MAD 2,583.24 per night), and 3 nights = **7,749.72** — the naive float route gives 7,749.71 and is asserted *not* equal. `decimalsFor("JPY", {decimals: 0}) === 0`, `toMinorUnits(100000, 19.52, 0) === 19520` (KES 19,520), `commissionOf(160000, 300) === 4800`, `convertCents` rounds once. |
| 32 | `auth: scrypt password hashes and server-side logout revoke every earlier token` | The stored hash is salted (not plaintext) and verifies; two logins give two valid tokens; `POST /api/auth/logout` returns `{revoked: true}`, bumps `token_version` and **both** tokens now get `401` on `/me` and `/bookings/me`; logging out again is idempotent (`revoked: false`); a fresh login works; `sessions` records `register`, `login`, `logout`; changing the password revokes earlier tokens too. |
| 33 | `auth: protected routes require authentication and roles are enforced on the server` | No token → `401` on `/me` and `/bookings/me`; a guest token → `403` on `/admin/stats`, `/admin/analytics`, `/partner/summary` and `POST /admin/properties/1/grade`. |
| 34 | `setup: host creates a listing, admin approves it, guest books it` | The full happy path used by later tests: partner registers, admin logs in, listing created (pending), admin approves with grade 5. |
| 35 | `booking: date and capacity rules return clear field errors` | Same-day, reversed and past dates → `400` with `fields.checkOut` / `fields.checkIn`; 0 or −2 guests rejected; 4 guests on a 3-guest listing → `fields.guests` "up to 3 guests"; impossible date `2027-02-30` rejected. |
| 36 | `booking: authoritative amounts, 3% commission on the host subtotal only, zero guest fee` | A body with fake `nightlyRate: 1, subtotal: 1, totalAmount: 1, commissionAmount: 0` is ignored: nightly 500 × 3 + 100 cleaning = subtotal 1600, commission **48**, payout **1552**, guest service fee **0**, South Africa VAT 15% = tax 240, total **1840**; `commission + payout === subtotal` (tax is not in the commission base); stay currency ZAR, `fx_rate` = the table rate, payment currency ZAR; `payments` row is `paid` with `charge_currency`/`charge_amount` = `local_amount`. |
| 37 | `currency snapshot: paying in USD stores the booking-time rate and never changes later` | Paying a ZAR stay in USD stores `paymentCurrency: USD`, `paymentRate` = the USD rate and `paymentAmount` from the single-step conversion; doubling the `exchange_rates` row afterwards does not change the stored booking. |
| 38 | `receipt: A4 HTML with every required field, restricted to the guest, host or admin` | `GET /api/bookings/:id/receipt` returns `text/html` containing StayDirect, "Direct booking receipt", booking #, guest, dates, cleaning fee, subtotal, total paid, VAT, payment method, reference, "sandbox", "Print / Save as PDF"; raw card number and CVV never appear; another guest → `403`, anonymous → `401`, a different host → `403`, the owning host and admin → `200`; a USD-paid booking shows both currencies and "Exchange rate used". |
| 39 | `search: tolerant free-text destination suggestions across country, city and property name` | `GET /api/geo/destinations?q=keny` → country KE; `q=Nairboi` → Nairobi; `q=yaounde` → Yaoundé (accent-insensitive); `q=Harbour` → property "V9 Harbour Abode"; one-letter `q=K` → empty list with "at least 2" guidance; `q=zzzzqqq` → `200` with empty list and "No destinations" message, never an error. |
| 40 | `search: q= matches country, city and property name and combines with availability and capacity` | `GET /api/properties?q=south africa` / `q=cap town` / `q=harbour abode` all return the listing (`search.query` echoed); `q=Harbur` still `200`; booked dates exclude the listing, an open range with `guests=2` keeps it; `guests=5` exceeds capacity; `checkIn=not-a-date` and `type=castle` → `400`. |
| 41 | `admin analytics: KPIs are computed from live data and exclude cancelled bookings` | `GET /api/admin/analytics?from&to` is cross-checked against direct SQL: total reservations, GMV = Σ `subtotal` (minor ÷ 100), eligible commission = Σ `commission_amount`, reserved nights, occupancy 0–100, averages non-null, monthly series, destinations (incl. Cape Town), top properties; no guest e-mail leaks; cancelling a booking lowers GMV and raises `cancelledReservations`/`cancellationRate`; `from=2001-01-01&to=2001-12-31` → `empty: true`, `totalReservations: 0`, rates `null` (no NaN), 12 zero months; bad date strings fall back to the default window. |
| 42 | `migration 004: existing users gain token_version 0 and the sessions table exists` | `users` has `token_version` and `password_changed_at`, the `sessions` table exists, and `schema_migrations` contains the `004` migration. |

### End-to-end journeys — 12 Playwright journeys (headless Chromium)

```bash
npm run build                 # e2e serves the prebuilt client/dist
cd e2e && npm install && npm test
```

`e2e/run.mjs` creates a throw-away database in `os.tmpdir()` (`staydirect-e2e-…/e2e.db`), seeds it with `server/src/seed.js`, starts the production Express server on a free port and drives it with Playwright (headless Chromium). It runs **12 journeys** (J01–J11 including J02b) and prints a PASS / FAIL table:

| ID | Journey |
| --- | --- |
| J01 | Guest registers a new account and signs in again |
| J02 | Destination search with autocomplete, dates and capacity |
| J02b | Check-out auto-adjusts when check-in moves past it |
| J03 | Guest completes a booking with the sandbox card and receives a receipt |
| J04 | A second guest cannot book the same dates (server-side overlap guard) |
| J05 | Guest cancels a booking and the dates become available again |
| J06 | Host creates a listing, admin approves and grades it; host sees the dashboard |
| J07 | Admin approves and grades a listing, and reads the BI panel |
| J08 | Switch language to Arabic (RTL) and display currency; settings persist across refresh |
| J09 | Session, language, currency and bookings survive a page refresh |
| J10 | Data persists after the server process is restarted |
| J11 | Mobile (390×844): navigation menu opens and a booking completes without horizontal scroll |

Pages are checked with `assertNoConsoleErrors(page, label)` in every journey (filters the benign `Failed to load resource` noise). Results are written to `docs/test-results/e2e-results.json`. Env overrides: `CHROME_PATH`, `E2E_PORT`, `E2E_KEEP=1` (keep the temp DB), `E2E_REPORT=<path>`.

Screenshots of the v9 UI were captured with `node e2e/screenshots.mjs` into [`docs/screenshots-v9/`](docs/screenshots-v9/) (26 PNG + 1 PDF + `manifest.json`).

### Manual walkthrough

The older manual scripts (112 / 57 / 39 checks from v5–v7) are superseded by the journeys above; the demo script in [`docs/DEMO_GUIDE.md`](docs/DEMO_GUIDE.md) is the recommended 5/10/15-minute walkthrough for the assessment.

---

## Requirements prompt

The requirements contract used to drive the build, plus the follow-up prompts that changed the scope, are saved at [`docs/REQUIREMENTS_PROMPT.md`](docs/REQUIREMENTS_PROMPT.md), each under its own heading with a short note on provenance (v1–v7 and v9 saved as received; v8 reconstructed from the delivered code and docs — it is labelled as such):

- v1 study rooms → v2 StayDirect 3% theme → v3 Abode/Villa/Casa/Inn terminology, African cities, new logo and grading rules → v4 guest booking outlook on the home page, clickable stay-type cards, host page split and logo without "3%" → v5 payment gateways, two-sided check-in/out, coins/awards/coupons, email confirmations and local-currency pricing → v6 stay photos, horizontal scroll rail, gallery and host photo editor → v7 global geographical location & nationality management (GeoNames + mledoze/countries datasets, cascading country → region → district → city pickers, nationality vs residence, proximity search, missing-location review, non-destructive migrations) → v8 internationalisation (4 languages, 166 currencies, taxes, phone/address formats, 22 payment methods, local time, recommendations) → **v9 final academic and technical upgrade** (integer minor-unit money, snapshot immutability, tolerant search, date/availability validation, session revocation, BI panel, printable receipt, accessibility, e2e journeys, documentation).

## Report and push guide

- [`docs/FINAL_REPORT.md`](docs/FINAL_REPORT.md) — the full project report (20 sections: introduction, background, objectives, business model, functional & non-functional requirements, architecture, database, frontend, backend, internationalisation, payment simulation, commission, permissions, dependent workflows, testing, challenges, limitations, future work, conclusion).
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — layers, module map, request flow, security model, analytics and search design.
- [`docs/DATABASE.md`](docs/DATABASE.md) — data dictionary for all 25 tables, 42 foreign keys, 4 migrations, seed data and invariants.
- [`docs/INTERNATIONAL.md`](docs/INTERNATIONAL.md) — languages (4 × 231 keys, RTL), currencies (166, decimals, FX snapshot), taxes, payment methods (22), phone/address formats, landmarks and local time.
- [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) — test strategy, environment, 42/42 unit results, 12/12 journey results, screenshots manifest, known gaps.
- [`docs/ASSESSMENT_MATRIX.md`](docs/ASSESSMENT_MATRIX.md) — requirements traceability matrix (Req ID / user story / acceptance criteria / implementation file / function or component / API endpoint / DB table / verification method / actual test result / status): 84 rows, 82 PASS, 2 PARTIAL (R7.5 translation of secondary screens, R7.6 display-currency conversion in secondary tables) and a summary per area.
- [`docs/V9_CHECKLIST.md`](docs/V9_CHECKLIST.md) — the stage-by-stage v9 execution checklist.
- [`docs/DEMO_GUIDE.md`](docs/DEMO_GUIDE.md) — 5-, 10- and 15-minute live demo scripts with the exact clicks, curl commands and what to say.
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — version history v1 → v9 with commit hashes and the known gaps.
- [`docs/GIT_PUSH_GUIDE.md`](docs/GIT_PUSH_GUIDE.md) — how to commit in VS Code and push to your Git host (Gitee / GitHub) once a remote exists.
- [`docs/PHOTO_CREDITS.md`](docs/PHOTO_CREDITS.md) — creators, licences and sources of all 28 stay photos.
- [`docs/GEO_DATA.md`](docs/GEO_DATA.md) — geographical datasets (GeoNames CC BY 4.0, mledoze/countries ODbL 1.0), attribution, bundled files, schema, API, migrations and the update procedure (`npm run geo:update` → `npm run geo:import -- --force`).
- [`docs/QA_PREP.md`](docs/QA_PREP.md) — Q&A preparation: Part A tables, Part B project questions (Q1–Q41), Part C v9 questions (Q42–Q71), Part D 26 exercises (E1–E26), Part E lecturer appendix.
- `PROGRESS.md` (repository root) — live progress board of the v9 upgrade (stages, verified counts, what is left).

## Q&A preparation

Notes for the Q&A session are in [`docs/QA_PREP.md`](docs/QA_PREP.md): **71 questions** (41 project questions + 30 v9 questions about money, search, auth, analytics, i18n, accessibility and testing), **26 practical exercises** (E1–E26) and a lecturer appendix (glossary, file map, commands, design decisions, rubric mapping). Every answer points at the code, test or file that proves it.

---

## Known limitations / possible next steps

- **Payments are sandbox adapters.** The 22 methods validate real-looking details (Luhn card, expiry, CVV, phone, IBAN, PayPal/bank e-mail), mask the method and produce `SD-<PREFIX>-…` references, but no money moves and no third-party API is called. Swapping in Stripe / Adyen / Safaricom Daraja / MTN MoMo / PayPal REST would replace `validatePayment()` in `server/src/payments.js`.
- **Emails are stored, not sent.** Every e-mail lands in the `emails` table and the Inbox tab; no SMTP provider is wired up (a real transport would plug into `queueEmail()` in `mailer.js`).
- **FX is a bundled snapshot.** `exchange_rates` holds 166 currencies from `open.er-api.com` dated 2026-12-23 (indicative, not authoritative); refresh with `npm run fx:update --prefix server` (needs network) or `npm run fx:import --prefix server`, and each booking snapshots the rate it was priced at. Tax and regulation texts (`tax_rules`, `country_regulations`) are indicative demo content, not legal or tax advice.
- **Session revocation exists but is simple.** JWTs are stateless HMAC tokens with a `tv` claim compared against `users.token_version`; logout and password change bump the version (old tokens → 401). There is no per-device session list, refresh-token rotation or rate limiting.
- **Stay photos are URL-based** (built-in free-licensed files in `client/public/stays/` or any `https://` image URL) — there is no file upload yet; they are illustrative stock photos rather than photos of the actual properties. A listing without photos, or whose photo fails to load, falls back to a built-in per-type photo and finally to the SVG artwork.
- **Two requirements are PARTIAL** (see `docs/ASSESSMENT_MATRIX.md`): **R7.5** — the translation covers the header, footer, home page, search, listing cards, checkout, receipt, validation messages and geo placeholders, but several secondary screens (rewards detail panels, the partner listing form, some admin tables) still show English strings and never call `t()`. **R7.6** — display-currency conversion covers the header selector, listing cards, property page, booking widget and receipt, but some secondary partner/admin tables still show the base (CNY) amount.
- **Reviews** are shown newest-first (max 20) without pagination; listings are paginated (`page`/`limit`, default 24) with a "Load more" button on Explore.
- **The bundled city dataset** covers GeoNames cities with **population > 5 000** (70 271). Smaller villages can be added through the missing-location suggestion flow (`source = 'user'`), or by switching the upstream file in `scripts/update-geo-data.js` and re-importing — see `docs/GEO_DATA.md`.
- **Geo search is tolerant** (accent folding, aliases, edit-distance fuzzy match on destinations via `GET /api/geo/destinations`, e.g. `nairboi` → Nairobi) but the listing filter `q=` is still prefix/contains on names; district (admin2) coverage depends on GeoNames and is missing for some countries.
- **Location suggestions** are reviewed manually by an admin; there is no map picker (latitude/longitude are typed or taken from the suggested request).
- **Accessibility** was implemented (skip link, focus-visible styles, ARIA menu with Escape-to-close, RTL support, labelled inputs) and checked by the journeys, but no automated axe audit or screen-reader session was run.
- **Browser coverage**: the e2e suite runs headless Chromium only; Safari/Firefox were not automated.
- **Single-process SQLite**: fine for a course demo, not for concurrent multi-instance deployment (would need PostgreSQL and a job queue).
- **The `properties.city` legacy text column** is still stored alongside the structured ids for backwards compatibility; the geo ids are the source of truth for filtering.
- **Delivery**: the work is committed locally on branch `feature/staydirect-v9`; no remote is configured, so nothing has been pushed, and no final assessment tag has been created (see `docs/GIT_PUSH_GUIDE.md`).
