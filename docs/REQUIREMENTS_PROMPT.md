# StayDirect — Requirements Prompt

This document contains the requirements prompt used to build the project, followed by the follow-up prompts that changed the scope, as required by the brief ("Save the prompt you used and any follow-up prompts that changed the requirements").

> **Provenance.** Prompt v1–v7 and the v9 brief are saved as received. The **v8** write-up is *reconstructed*: its prompt text was not saved verbatim, so the v8 section summarises the international features that exist in the code at baseline `799dcd5` (tag `v8.0.0-baseline`) and is labelled as reconstructed. v9 is the last prompt that changed the requirements.

---

## 1. Final requirements prompt (requirements contract)

> Build **StayDirect**, a full-stack booking platform where **homes and hotels register their own listings** and guests book them directly. The platform charges a **flat 3% commission on each booking** (paid by the partner, never added as a guest service fee). All UI text and documentation must be in English.
>
> **Required stack:** Vue 3 single-page application with Pinia for state management, an Express REST API, and SQLite for persistence.

### Users and roles

1. **Guest (traveler)** — signs up with name, email and password; searches, books and cancels stays.
2. **Partner** — signs up as either a **home owner** or a **hotel**; manages listings, availability and bookings. A partner account can only create listings of its own type (home partners list homes, hotel partners list hotels).
3. **Admin** — reviews listings and sees platform statistics, including the 3% commission revenue. Admin accounts are provisioned by the system, not through public sign-up.

### What users can do (normal behaviour)

**Guest**

- Search approved listings by city (partial match), property type, number of guests, and an optional date range; sort by recommended or price. Date search returns only listings free for the whole requested stay.
- Open a listing to see description, amenities, capacity, price per night, cleaning fee, and the date ranges that are already booked or closed by the host.
- Pick check-in, check-out and guests, see a live breakdown (nights × nightly rate, cleaning fee, total), and confirm a booking. The confirmation shows the total paid, the 3% platform fee and the host's 97% payout.
- See all their bookings in *My trips* with status, dates, fee breakdown and a cancel action for confirmed bookings before check-in day. Cancelling releases the dates immediately and voids the commission.
- Register, sign in and sign out. Signed-out visitors can browse and search, and are sent to sign in when they try to book, then returned to the listing.

**Partner (home owner / hotel)**

- Register as a partner choosing "home" or "hotel", or sign in.
- Create a listing with name, city, address, description (min 20 characters), price per night, optional cleaning fee, max guests, bedrooms and amenities. New listings are saved as **pending review** and are not publicly visible or bookable until an admin approves them.
- Edit their own listings; editing a rejected listing resubmits it as pending. Archive a listing that has no confirmed bookings.
- View all bookings for their listings with guest name, dates, total, 3% fee, 97% payout and status; cancel a confirmed booking with an optional reason.
- Block date ranges (start date, end date, optional reason) so guests cannot book them, and remove blocks. Blocking cannot start in the past and cannot overlap a confirmed booking or another block.
- See a dashboard summary: gross bookings, platform fee (3%), net payout, confirmed/completed/cancelled counts, and per-listing earnings.

**Admin**

- See all listings, filter by status, approve pending listings, and reject pending listings with a required reason (shown to the partner).
- See platform stats: gross booking value, commission revenue (3%), partner payouts (97%), bookings by status, user and listing counts, and the most recent bookings.

### How the app must respond in error cases

- Invalid registration (short name, invalid email, password under 8 characters or without a letter and a number, partner without a type, duplicate email) returns a clear message and per-field errors.
- Wrong email or password returns "Incorrect email or password" without revealing which was wrong.
- Booking validation errors: missing/invalid dates, check-out on or before check-in, check-in in the past, more than 30 nights, guests not a whole number or above the listing's max guests — each shows a message next to the field.
- Booking a listing that is not approved, or booking your own listing, is refused with a clear message.
- Booking dates that overlap an existing confirmed booking or a host-blocked range returns **HTTP 409** with "Sorry, those dates were just booked by someone else…" or "The host has closed one or more of those dates…"; the UI shows the message in the booking panel and keeps the form so the guest can change dates.
- Cancelling an already cancelled/completed booking, cancelling someone else's booking, or cancelling once the stay has started is refused with a clear message.
- Partner actions on another partner's listing/booking, guest-only or admin-only endpoints are refused (403); missing/expired login returns 401 and the UI redirects to sign-in.
- Blocking dates that overlap a confirmed booking returns 409 and explains which booking blocks it.
- All errors use one JSON shape: `{ "error": { "code", "message", "fields"? } }`.

### What data is saved

- **Users:** name, unique email, hashed password, role, partner type.
- **Listings:** owner, name, type, city, address, description, nightly price, cleaning fee, max guests, bedrooms, amenities, status, rejection reason.
- **Blocked dates:** listing, start date, end date, reason.
- **Bookings:** listing, guest, check-in, check-out, nights, guests, nightly rate, cleaning fee, subtotal, commission rate (3%), commission amount, payout amount, status, cancellation details.

All data is stored in SQLite and must survive a browser refresh and a server restart.

### Acceptance criteria (observable)

1. A new partner registers as a hotel, creates a listing, and cannot see it in public search until an admin approves it; after approval it appears in search and can be booked.
2. A guest books 3 nights at ¥500 with a ¥100 cleaning fee: total shows **¥1,600**, the platform fee shows **¥48.00 (3%)** and the host payout shows **¥1,552.00** in the confirmation, in *My trips*, in the partner dashboard and in admin stats.
3. A second guest trying to book any overlapping dates gets a visible error and no booking is created; booking starting on the first guest's check-out day succeeds.
4. Cancelling the booking from *My trips* changes the status to Cancelled, removes it from partner/admin revenue, and the same dates can immediately be booked again.
5. A partner blocks a free date range and the listing disappears from date search for those dates; the host cannot block dates overlapping a confirmed booking.
6. Refreshing the browser keeps the user signed in; restarting the server keeps all users, listings, blocks and bookings.
7. Invalid inputs (bad email, weak password, check-out before check-in, guests over capacity) show clear field-level feedback and create nothing.
8. A rejected listing shows the admin's reason to the partner; editing and saving it puts it back into the pending queue.
9. Admin stats show gross booking value, 3% commission revenue and 97% partner payouts that reconcile with the bookings list.
10. `README.md` explains the project overview, exact local setup commands, the local URL, and embeds screenshots of the working app; the repository includes the source code, SQLite schema/initialisation code and this prompt.

---

## 2. Follow-up prompts that changed the requirements

### Prompt v1 — initial theme (superseded)

> Build a full-stack study-room seat booking app: students book time slots in rooms with capacity limits, cancellation frees seats, no double bookings, and an admin manages rooms.

### Prompt v2 — scope change (adopted) 

> While reading and following all instructions on that file I need you to generate a system where homes and hotels can register their platforms at only 3% of each booking being done via the system.

**How the contract changed after v2**

| Area           | v1 (study rooms)          | v2 / final (StayDirect)                                                            |
| -------------- | ------------------------- | ---------------------------------------------------------------------------------- |
| Theme          | Study-room seat booking   | Marketplace where homes and hotels list stays                                      |
| Roles          | Student, admin            | Guest, partner (home / hotel), admin                                               |
| Core entity    | Room + time slot capacity | Listing (home or hotel) + date-range stay                                          |
| Key rule       | Capacity per slot         | No overlapping stays `[checkIn, checkOut)` + host-blocked ranges                   |
| Money          | None                      | Flat **3% commission** per booking, 97% partner payout, transparent breakdown      |
| Extra workflow | –                         | Listing approval/rejection by admin; partner availability blocks; partner earnings |

All stack, verification, README and Q\&A requirements from the assessment brief were kept unchanged.

### Prompt v3 — terminology, African cities, logo and grading (adopted)

> i need african 54 main city states options added and the logo for stay direct is not more interesting, also term then as a home as Abode, if its a luxurious home term it as a villa and for hotel term them as an Inn, distinguish an abode or villa by adding an option for a casa, the option for grading houses is not upto hosts, however they can suggest.

**How the contract changed after v3**

| Area | v2 | v3 |
| --- | --- | --- |
| Stay types | `home` / `hotel` | **Abode** (home), **Villa** (luxurious home), **Casa** (distinct home-style stay), **Inn** (hotel) — `type IN ('abode','villa','casa','inn')` |
| Partner accounts | Home partner / Hotel partner | **Abode host** (`partner_type = 'abode'`, may list Abode, Villa or Casa) / **Inn partner** (`partner_type = 'inn'`, may list Inn) |
| Cities | Free text / 8 Chinese cities | City pickers include the **54 African countries' main cities** (grouped with country names) plus major Chinese cities; seed listings in Nairobi, Marrakech, Cape Town, Lagos and Cairo |
| Logo | Simple house glyph in a flat square | New **BrandLogo** component: gradient squircle, roof + arched doorway and a gold "3%" coin badge with a serif "Stay*Direct*" wordmark; new matching favicon |
| Grading | – | Every listing has an **official `grade` (1–5: Basic, Standard, Comfort, Premium, Signature) assigned only by admins** and a separate optional **`suggested_grade`** from the host. Partner endpoints reject any attempt to set `grade`; admins grade while approving or later via `POST /api/admin/properties/:id/grade` |
| Cover art | Home / hotel line art | Four distinct cover illustrations and palettes (Abode house, Villa with palm, Casa arched courtyard, Inn buildings) |
| Error cases | – | Self-grading by a host → `400` with a field error on `grade`; invalid grade → `400`; non-admin grade call → `403`; unknown/legacy type → `400` |
| Acceptance criteria | – | Host creates a Casa in an African city, suggests grade 4; admin approves with official grade 5; public card shows Grade 5 · Signature; admin can regrade later; host cannot change the official grade by editing |

### Prompt v4 — guest booking outlook, clickable stay types, logo without 3% (adopted, superseded by v5/v6)

> i dont like the new logo you can't put 3% on the logo and also this is the outlook is for hosts, generate the booking part for users, things they can see while trying to make a booking, on the main page and if types of houses on the front page are not clickable to show the outlook of the house type dont put the house types on the top

**How the contract changed after v4**

| Area | v3 | v4 / current |
| --- | --- | --- |
| Logo | Gradient squircle with a gold **"3%" coin** badge | Same gradient squircle, roof + arched doorway and gold sparkle, serif "Stay*Direct*" wordmark and tagline "Abodes · Villas · Casas · Inns" — **no "3%" text or badge anywhere in the logo or favicon** |
| Home page (`/`) | Mixed host pitch: "3% per booking" hero, payout receipt, 3%/¥0/97% stats, how-hosting-works, earnings calculator | **Guest booking outlook**: search card (city incl. 54 African cities, dates, guests), **live booking preview** of a real stay with date/guest pickers, price breakdown (nights × rate, cleaning fee, "Guest service fee ¥0", total) and a Reserve button showing the exact total; featured stays; 4-step "what booking looks like" walkthrough; compact host CTA |
| Stay types on the home page | Listed as static text/chips (not clickable) | **Clickable stay-type cards** (Abode / Villa / Casa / Inn) at the top of the home page, each linking to `/explore?type=<type>` so the visitor sees that type's outlook; card shows a cover sample, live count and "View … →" |
| Host outlook | Lived in `HomeView` | Moved to its own page **`/hosts`** (`HostsView.vue`): host hero "Keep 97% of every booking", payout receipt, 3%/¥0/97% stats, how hosting works, earnings calculator. Linked from the navbar ("List your place"), the footer and the home CTA |
| Booking widget | Dates always started empty | `BookingWidget` reads `?checkIn=&checkOut=&guests=` from the route (validated: not in the past, check-out after check-in, within max guests), so the home page's Reserve link opens the stay with the dates and guests pre-filled |
| Acceptance criteria | – | No "3%" inside the logo; home hero speaks to guests; home shows a working price preview whose Reserve link pre-fills the booking widget; every stay-type card navigates to a filtered Explore list; `/hosts` still explains the flat 3% with receipt and calculator |

### Prompt v5 — payments, check-in/out, coins & awards, emails, local currencies (adopted, superseded by v6)

> add the following intergrated payment gates, check out and check in to have a button to assure the client and hosts transparency, add a button for coins and awards for feedbacks and coupons, implement email reviews on booking confirmantions and prices should be displayed as per local currency of each state globally

**How the contract changed after v5**

| Area | v4 | v5 / current |
| --- | --- | --- |
| **Payments** | Booking recorded a total only — no gateway | **Four integrated payment gateways at checkout**: Card (Visa/Mastercard/UnionPay — Luhn, MM/YY not past, CVV, cardholder name), **M-Pesa** and **MTN MoMo** (mobile-money phone 9–15 digits), **PayPal** (email). Sandbox adapters validate the details, store a masked method (`Visa •••• 4242`, `M-Pesa ••• 482`, `MTN MoMo ••• 517`, `PayPal al•••@guest.test`) and return a transaction reference (`SD-CARD-…`, `SD-MPESA-…`, `SD-MOMO-…`, `SD-PP-…`). A booking requires a valid payment; cancellation refunds it (`RF-…`). New tables: `payments`; new booking columns: `payment_gateway`, `payment_ref`, `payment_method`, `payment_status`, `paid_at`, `refund_ref`, `refunded_at` |
| **Check-in / check-out** | Status went `confirmed → completed` automatically from the date; no buttons | **Two-sided handshake for transparency**: the guest presses *Confirm check-in* in *My trips* (from the check-in date) and the host presses *Confirm check-in* in the host dashboard; the booking becomes **Checked in** only when both confirmed, and both timestamps are visible to both sides. Both confirming check-out (or the check-out date passing) completes the stay. New status `checked_in`; new columns `guest_checked_in_at`, `host_checked_in_at`, `guest_checked_out_at`, `host_checked_out_at`; `syncStayStatus()` in `availability.js`; cancellation closes once check-in is confirmed |
| **Coins, awards & coupons** | – | **Coins** (1 coin = CNY 0.10): 1 coin per ¥10 paid on a booking, **+100 coins** per feedback; redeemed for coupons (¥20 off / ¥60 off / 15% off max ¥200, 90-day validity). **Coupons** (fixed or percent, min-spend, max-discount, expiry, `active`/`used`/`expired`) are applied at checkout *before* the 3% fee; cancelling restores them; new travelers get a welcome coupon (10% off, max ¥100). **Awards** (First Journey, Explorer, Globetrotter, Feedback Star, Trusted Voice, Coin Collector) unlock automatically. New tables: `coupons`, `user_awards`, `coin_transactions`; `users.coins`; endpoints `/api/rewards/summary`, `/api/rewards/redeem`; page `/rewards`; header coin chip |
| **Feedback / reviews** | – | After a completed stay the guest leaves a **1–5 star rating + comment** from *My trips*; the review is published on the listing with the average rating (`GET /api/properties/:id` returns `reviews` + `rating`), earns 100 coins and the Feedback Star award. New table: `reviews`; endpoint `POST /api/bookings/:id/review` |
| **Emails** | – | **Email outbox** (`emails` table): booking confirmation to the guest (payment receipt, local-currency price breakdown, check-in note, coins earned) + new-booking notice to the host, cancellation & refund, feedback request after a completed stay, review received (host) / thanks (guest), welcome email with the welcome coupon. Confirmation is previewed in the booking widget and every email is readable in the *Inbox* tab (`GET /api/emails`, `POST /api/emails/:id/read`). No SMTP is required |
| **Local-currency pricing** | Every price shown in ¥ (CNY) | **Prices are displayed in the local currency of each country worldwide.** `currencies.js` (server + client) maps each city to `{ country, currency }` and holds FX rates (e.g. Marrakech → MAD 1.39, Nairobi → KES 18.2, Cape Town → ZAR 2.56, Lagos → NGN 211, Cairo → EGP 6.83, Hangzhou → CNY 1, London → GBP, New York → USD, Tokyo → JPY). Cards, detail page, booking widget, receipts, trips, host/admin tables and emails show the local amount; bookings snapshot `currency` + `fx_rate`; listings expose `country`, `currency`, `currencyName` |
| Acceptance criteria | – | A booking cannot be made without a valid gateway payment; confirmation shows the receipt, local-currency breakdown, coupon line, 3% fee, coins and email preview; guest and host each have a check-in and check-out button and both timestamps are visible to both; feedback earns 100 coins and unlocks awards; coins redeem into coupons that apply at checkout; emails appear in the inbox; the same stay shows MAD in Marrakech, KES in Nairobi, ZAR in Cape Town and CNY in Hangzhou |

### Prompt v6 — stay photos, horizontal scroll rail, gallery and photo editor (adopted, current)

> all the optional stays dont have pictures that illustrate how they look like so add picturees on stays and add a function where one can scroll on the option without clicking enterly to opt to stay then after this modificatuin provide documents that i will add on my vs code and push to git by myself and a report

**How the contract changed after v6**

| Area | v5 | v6 / current |
| --- | --- | --- |
| **Stay photos** | Cards and the detail page showed generated SVG cover art only; there was no photo data | Every stay now has a **photo gallery**. New column `properties.photos` (JSON array of image paths/URLs, default `'[]'`); the **first photo is the cover**. 28 free-licensed JPEGs (≤ 1280 px) live in `client/public/stays/`; the seed attaches 2–3 photos to each of the 7 approved stays. Credits and licences: [`docs/PHOTO_CREDITS.md`](PHOTO_CREDITS.md) |
| **Photo rendering & fallback** | `PropertyCover.vue` drew inline SVG art | `PropertyCover.vue` renders `<img class="cover-img" loading="lazy">` for `photos[index]`; if a listing has no photos or the image fails to load it falls back to a built-in per-type photo (`/stays/fallback-abode.jpg`, `-villa`, `-casa`, `-inn`) and finally to the SVG art. Cards show a "N photos" badge |
| **Scroll without opening** | Stays could only be browsed as a vertical grid; the only way to see a stay was to open it | New `StayRail.vue` horizontal rail: native overflow-x with **scroll-snap**, **‹ › arrow buttons** (scroll one card), **mouse drag-to-scroll** (window-level pointer listeners, engages after 6 px so a plain click still opens the card), **keyboard ← →**, swipe on touch, a hint line ("Swipe, drag or use the arrows … open one only when you want to book") and a progress thumb. **A stay opens only when a card is clicked** — the click that follows a drag is swallowed. Used on the **home page** (featured stays), on **Explore** via a **Grid / Scroll view** toggle, and on the property page ("More stays to consider") |
| **Property gallery** | One static cover | Detail page hero is a **gallery**: main photo, **‹ › previous/next** buttons, "1 / 3 photos" counter, **thumbnail strip** (active thumb highlighted) and the type badge. Choosing a photo updates the cover; navigating to another stay resets to photo 1 |
| **Host photo editor** | Listing form had no photo field | `PropertyForm.vue` gained a **Photos** section: up to **6** photos, first tagged **Cover**, remove (✕), paste any `/stays/…` or `https://…` image URL ("Add photo"), or pick from **built-in sample photos per stay type**. Validation client- and server-side: must be an array of ≤ 6 strings, each starting with `/` or `http(s)://`, ≤ 300 chars, de-duplicated; invalid input → `400` with `fields.photos`; omitting `photos` on `PUT` keeps the existing gallery |
| **API** | `GET /api/properties`, `GET /api/properties/:id`, `POST/PUT /api/partner/properties` had no photos | All listing responses include `photos: string[]`; partner create/edit accept `photos` (validated as above) |
| **Tests & docs** | 13 API test groups, 112 browser checks | **14 API test groups** (new: listing photos — attach up to 6, persist across edits, invalid ones rejected) and a **39-check browser verification** of photos, rail (arrows, drag, keyboard, click-through), Explore toggle, gallery and the photo editor. New docs: `PHOTO_CREDITS.md`, `FINAL_REPORT.md`, `GIT_PUSH_GUIDE.md` |
| Acceptance criteria | – | Every seeded stay shows real photos on cards and the detail page; a listing without photos falls back to its stay-type photo; a guest can scroll the home rail, the Explore scroll view and the "More stays" rail sideways (arrows, drag, keys, swipe) without opening anything, and a card opens only on click; the gallery switches between a stay's photos; a host can add/remove sample or URL photos and the first is the cover; invalid photo values are rejected with `400` |

### Prompt v7 — global geographical location & nationality management (adopted, superseded by v8/v9)

> Upgrade the existing StayDirect website by implementing a comprehensive global geographical location and nationality management system. Preserve the existing Vue.js frontend, Express.js backend, SQLite database, website design, booking functionality, admin dashboard and existing business logic. Implement the following requirements: 1. Include all ISO 3166 countries and territories. 2. Include a comprehensive nationality dataset, with support for multiple citizenships, stateless persons and other applicable statuses. 3. Include worldwide states, provinces, regions, districts and cities using a reliable geographical dataset such as GeoNames. 4. Implement searchable cascading dropdown menus: Country → State/Province/Region → City. 5. Keep nationality separate from country of residence. 6. Automatically filter administrative regions and cities according to the selected country. 7. Support countries without states or provinces. 8. Include street addresses, optional postal codes, latitude and longitude. 9. Integrate the location system into customer registration, property registration, accommodation search, customer profiles, partner dashboards and administrator dashboards. 10. Store geographical data in the existing SQLite database using properly indexed relational tables. 11. Implement efficient API endpoints, pagination and autocomplete so that large geographical datasets do not slow down the website. 12. Allow users to submit missing locations for administrator review. 13. Allow accommodation searches by country, city, region and geographical proximity. 14. Maintain mobile responsiveness and accessibility. 15. Use non-destructive database migrations and preserve all existing records. 16. Collect nationality only where necessary and restrict access to personal information. 17. Document dataset sources, licences, attribution requirements and update procedures. 18. Ensure compatibility with the project's existing Node.js environment and updated better-sqlite3 dependency. Do not regenerate the entire website or remove existing functionality. Deliver the updated source code, database migration files, geographical data import scripts and documentation.

**How the contract changed after v7**

| Area | v6 | v7 / current |
| --- | --- | --- |
| **Datasets** | Cities came from a hand-written list (`client/src/data/cities.js`: 54 African cities + world cities) mapped to currencies; countries/nationalities were not stored | **GeoNames** (CC BY 4.0): 250 countries/territories (249 ISO 3166-1 + Kosovo `XK`), 3 803 admin1 regions, 47 802 admin2 districts, 70 271 cities (population > 5 000); **mledoze/countries** (ODbL 1.0): ISO codes, official names, regions, currencies, phone codes and English demonyms. Bundled in `server/data/geo/` (≈ 5 MB) and imported into SQLite. See [`GEO_DATA.md`](GEO_DATA.md) |
| **Nationalities** | – | 254 nationalities: one per country/territory (shared demonyms disambiguated, e.g. `French` / `French (French Southern and Antarctic Lands)`) plus four statuses — **Stateless, Refugee, Asylum seeker, Prefer not to say**. Users can hold **multiple nationalities** (max 8). Nationality is **separate from country of residence** in the schema, API and UI |
| **Database** | `users` and `properties` had free-text `city` only | New indexed tables `countries`, `admin1`, `admin2`, `cities` (with `source = geonames \| user`), `nationalities`, `user_nationalities`, `location_requests`, `geo_imports`, `schema_migrations`. `users` + residence columns (`residence_country_code`, `residence_region_id`, `residence_city_id`, `residence_city`); `properties` + `country_code`, `region_id`, `district_id`, `city_id`, `postal_code`, `latitude`, `longitude` and five property-location indexes. Legacy `properties.city` is kept and backfilled |
| **Migrations** | `schema.sql` only | `runMigrations()` applies `server/src/migrations/001_geo_schema.sql` (geo tables, `IF NOT EXISTS`) and `002_geo_columns.js` (adds columns guarded by `PRAGMA table_info`), recorded in `schema_migrations`; `ensureGeoData()` imports the dataset when empty and backfills legacy listings by city name (aliases like *Marrakech* → *Marrakesh* included). Existing users, listings, bookings, payments, reviews and emails are preserved |
| **API** | `GET /api/properties?city=` substring only | `/api/geo/countries`, `/api/geo/countries/:code`, `/api/geo/countries/:code/regions`, `/api/geo/regions/:id/districts`, `/api/geo/cities`, `/api/geo/nationalities`, `/api/geo/describe`, `POST /api/geo/location-requests` — all paginated (`page`, `limit`, `hasMore`), searchable and filtered by parent; `GET /api/properties` adds `country`, `region`, `district`, `cityId`, `near=lat,lng` + `radius` (km), `sort=distance`, `page`/`limit`; `PUT /api/auth/profile`; `GET /api/admin/location-requests` + approve/reject; `GET /api/admin/stats` adds anonymous `geo` aggregates and dataset provenance |
| **UI — pickers** | Native `<select>` of ~80 cities | Reusable accessible combobox `GeoSearchSelect.vue` (ARIA combobox/listbox, ↑ ↓ Enter Esc, debounce, "Load more"), cascading `GeoPicker.vue` (Country → Region → District (optional) → City; regions/cities filtered by country; **region hidden for countries without regions** such as Singapore; district hidden when a region has none), multi-select `NationalityPicker.vue` (search, chips, status shortcuts) and `LocationRequestModal.vue` ("Can't find your city? Suggest a location") |
| **UI — integration** | – | **Registration** (optional collapsible "Residence & nationality (private)" section), **My profile** (`/profile`: name, residence cascade, nationalities, privacy explanation), **Home hero** search (country → region → city cascade), **Explore** (cascade filters, proximity "Within N km" from the selected city or "Use my location", distance sort, distance chips on cards, "Load more" pagination, legacy `?city=` links restored via `/api/geo/describe`), **listing form** (geo cascade required, street address, optional postal code and coordinates pre-filled from the city centre), **host dashboard** (region/country/postal/coordinates on listing cards), **property page** (Location block, coordinates, "Nearby stays" rail by distance), **admin dashboard** (global coverage counts, anonymous top nationalities/residence bars, dataset provenance, location-request review with approve/reject) |
| **Privacy** | – | Residence and nationalities are returned **only to the account owner**; public listing/booking payloads contain neither; admins see **anonymous aggregate counts only**; location suggestions expose a member id only (no names or emails) |
| **Docs & tests** | 14 API test groups | **22 API tests in 2 files** (`tests/api.test.js` + `tests/migrations.test.js`) and a **57-check Playwright pass** covering cascade, Singapore, legacy links, proximity, registration, profile, listing creation, admin approval/rejection, nearby rail, privacy, mobile and zero console errors. New [`GEO_DATA.md`](GEO_DATA.md) documents sources, licences (CC BY 4.0 / ODbL 1.0), attribution, schema, import/update commands (`npm run geo:update`, `npm run geo:import -- --force`) and privacy |
| Acceptance criteria | – | Every ISO 3166 country/territory is selectable; nationalities support multiple citizenships and stateless/refugee/asylum/prefer-not-to-say statuses separately from residence; regions and cities are filtered by country and countries without regions skip that step; listings store country, region, district, city, street address, optional postal code and coordinates; guests can search by country, region, city and distance; missing locations can be suggested and are approved or rejected by an admin; existing databases migrate in place with all records intact; data sources, licences and attribution are documented |

### Prompt v8 — international features (adopted at baseline `799dcd5`; prompt text reconstructed)

> *Reconstructed from the implemented code and git history at commit `799dcd5` / tag `v8.0.0-baseline`; the original wording was not saved.*

The v8 baseline made StayDirect usable beyond one country. It is the starting point of the v9 branch and is kept intact (no v8 feature was removed in v9).

| Area | v7 | v8 (baseline `799dcd5`) |
| --- | --- | --- |
| **Languages** | English UI | Four languages — **English, French, Swahili, Arabic** — in `client/src/i18n/index.js` with a header switcher, `<html lang>` / `dir="rtl"` for Arabic, persistence and English fallback (**201 keys** per locale before v9) |
| **Currencies** | Local-currency display from a small hand-written rate table | **166 world currencies** seeded from the bundled `server/data/intl/exchange-rates.json` (base CNY), `GET /api/intl/currencies`, `CurrencySwitcher` in the header, `users.display_currency`, currency-specific decimal places |
| **Taxes & regulations** | None | Per-country **tax rules** (`tax_rules`, 54 rows) and entry regulations (`country_regulations`, 20 rows; `GET /api/intl/taxes?country=…`), `computeTaxes()`; bookings store `tax_amount`, `tax_details`, `tax_rate` |
| **Phone, address, nationalities** | – | Phone country codes and digits, per-country **address formats** (55), nationality list — `PhoneInput.vue`, `intl/address.js`, `intl/phone.js` |
| **Payment methods** | 4 simulated gateways (card, PayPal, mobile money, etc.) | **22 simulated local payment methods** (card, Apple Pay, Google Pay, PayPal, M-Pesa, MTN MoMo, Airtel Money, Orange Money, SEPA, iDEAL, Bancontact, BLIK, Klarna, UPI, Alipay, WeChat Pay, PayNow, Pix, Boleto, Mercado Pago, Mada, Fawry) in `server/src/payments.js`, filtered by country (`methodsForCountry`) |
| **Local time & distances** | – | `LocalTime.vue` shows the stay's local time (`timezones`); **112 landmarks** (airports, city centres, attractions) power distance labels and recommendations (`GET /api/intl/recommendations`, `intl/recommendations.js`, `intl/landmarks.js`) |
| **Database** | 14 tables, 2 migrations | +`exchange_rates`, `address_formats`, `tax_rules`, `country_regulations`, `landmarks`, `currencies` metadata — **23 tables, 3 migrations** (`003_international.js`) |
| **API** | 8 routers | + `intl.routes.js` (13 endpoints) and `recommendations.routes.js` (1) — **59 endpoints** in total at baseline |
| **Tests** | 22 API tests | **30 passing tests** (22 API + 2 migration + 6 international/api groups) — counted as 28 in `api.test.js` + 2 in `migrations.test.js` |
| **Frontend** | 9 views | 10 views, 17 components, 9 stores — incl. `CurrencySwitcher.vue`, `LanguageSwitcher.vue`, `PhoneInput.vue`, `LocalTime.vue` |

### Prompt v9 — technical completion and academic readiness (adopted, current)

The brief (saved in full at the time, 22 sections, ≈32,500 characters) asked to continue from the stable baseline without restarting the project:

> PROJECT: STAYDIRECT — VERSION 9.0 – FINAL ACADEMIC AND TECHNICAL UPGRADE. Assessment target 100/100. Existing project: Vue 3, Pinia, Vue Router, Vite, Express REST API, SQLite via better-sqlite3, preserved at commit `799dcd5`, tag `v8.0.0-baseline`, branch `main`. **Section 1 – preservation:** confirm the repository and baseline tag, create branch `feature/staydirect-v9`, keep the baseline commit and tags, never delete user data, keep v1–v8 functionality, no new frameworks, exclude `node_modules`, databases and credentials from git, non-destructive migrations, test against isolated databases, **do not push**, do not touch copies in Downloads/Desktop. **Section 2 – assessment compliance:** inspect the original Final Assessment document if available; the mandatory requirements are an individual full-stack web application, a clearly defined project theme, intended users and business problem, an English requirements contract, and the remaining items listed there; verify the figures stated in the brief and report discrepancies honestly; build `docs/ASSESSMENT_MATRIX.md` tracing every requirement to evidence, never marking untested work as passed. **Section 3 – multilingual:** English, French, Swahili, Arabic; complete coverage, RTL, persistence, fallback, no hardcoded English in covered screens, no claim of professional linguistic review. **Section 4 – currency:** distinguish property currency, customer display currency, booking transaction currency and the historical booking exchange rate; immutable snapshots; indicative rates; currency-specific decimals. **Section 5 – financial accuracy:** exact rounding (MAD 2,583.24 × 3 = 7,749.72), integer minor units, server-authoritative amounts, zero guest fee, 3% on the host subtotal only. **Section 6 – search and dates:** validation and typo-tolerant destination search that respects dates, availability and capacity; keep the cascading geo selectors. **Section 7 – business rules:** the full chain register → book → pay → reserve → availability → host → admin → confirmation → check-in/out → rewards → review, cancellation with refund and restored availability, no overlaps or invalid transitions, no duplicate check-in, reviews or rewards, DB transactions, tests. **Section 8 – security:** server-side logout and token revocation, role permissions, scrypt, token expiry, parameterised SQL, never store raw card/CVV/PIN. **Section 9 – payments & notifications:** review the 22 simulated (sandbox) payment methods, e-mail outbox, printable booking receipt with print / save-as-PDF. **Section 10 – admin BI:** guests, hosts, active properties, reservations by status, GMV, eligible commission, average booking value, average length of stay, cancellation rate, occupancy, most booked destinations, top properties, monthly trends — with date filter, documented formulas, no fabricated data, divide-by-zero safe. **Section 11 – frontend quality:** fix nav wrapping, profile drop-down, accessibility, alt text, keyboard, contrast, labels, no console errors, no horizontal scroll, currency selector not clipped; keep the brand. **Section 12 – database:** `docs/DATABASE.md` with a Mermaid ERD and queries. **Section 13 – testing:** automated tests plus repeatable Playwright journeys (the 11 listed journeys, with J02b date auto-adjust), `docs/TEST_REPORT.md`. **Section 14–16 – documentation:** update README, FINAL_REPORT, QA_PREP (≥ 60 Q&A, ≥ 25 exercises, lecturer appendix), REQUIREMENTS_PROMPT, GEO_DATA, GIT_PUSH_GUIDE, PHOTO_CREDITS; create INTERNATIONAL, DATABASE, ASSESSMENT_MATRIX, TEST_REPORT, ARCHITECTURE, DEMO_GUIDE, CHANGELOG. **Section 17–19 – oral, demo, screenshots:** demo guide in 5/10/15 minutes; preliminary screenshots in a separate folder (not final). **Section 20 – git:** one local commit named exactly `StayDirect v9 - Technical completion and academic readiness`, report the commit ID, do not push, do not create the final assessment tag. **Section 22 – final response:** 32 numbered items and a rubric re-evaluation separating technical readiness from oral performance; no grade guarantee; no fabricated results.

**How the contract changed after v9**

| Area | v8 baseline (`799dcd5`) | v9 / current |
| --- | --- | --- |
| **Money** | Floats/cents mix, client-computed totals accepted | `money.js` + `format.js`: integer minor units, currency-specific decimals, one rounding step per amount, server-authoritative, snapshot rate/currency/amount, zero guest fee, 3% (300 bp) on host subtotal after coupon and before taxes |
| **Search** | Substring `q=`, cascade filters, proximity | + `geo/search.js` tolerant suggestions (`editDistance`, `similarity`, `foldAscii`), `GET /api/geo/destinations?q=`, `q=` combined with dates, availability and capacity |
| **Auth** | HMAC token, logout on client only | scrypt (`N=32768, r=8, p=3, keylen=64`) with `needsRehash`, `token_version` revocation, `sessions` audit, `POST /api/auth/logout` and `/api/auth/password`, migration 004 |
| **Analytics** | `GET /api/admin/stats` totals | `analytics.js` `computeKpis` — `GET /api/admin/analytics?from=&to=` + BI panel in `AdminView.vue` with date filter, zero-safe empty window, formulas exposed in `definitions` |
| **Receipt** | None | `receipt.js` A4 HTML (`GET /api/bookings/:id/receipt`), `BookingReceipt.vue`, print / save-as-PDF |
| **Languages** | 201 keys × 4 | **231 keys × 4** (+19 `err.*`, +11 `geo.*`), `coverageReport()` 100% per locale; RTL verified (J08) |
| **UI/a11y** | Basic header | Account drop-down (menu roles, Escape, focus return, outside click), skip link, mobile hamburger with `aria-expanded`, no horizontal overflow at 390 px, no unexpected console errors |
| **Database** | 23 tables, 3 migrations | **25 tables, 4 migrations, 42 FKs** (`sessions`, `token_version`, rebuilt `payments` with currency columns) |
| **API** | 59 endpoints | **64 route handlers** (+ `GET /api/config`, `GET /api/health`) in 10 routers — new: auth logout/password, `GET /api/bookings/:id/receipt`, `GET /api/admin/analytics`, `GET /api/geo/destinations` |
| **Tests** | 30 tests (28 API + 2 migrations) | **42 unit tests** (28 API + 2 migrations + 12 `v9.test.js`) and **12 repeatable Playwright journeys** (`e2e/run.mjs`, console-error assertion, archived JSON) |
| **Docs** | README, FINAL_REPORT, QA_PREP, GEO_DATA, GIT_PUSH_GUIDE, PHOTO_CREDITS | + ARCHITECTURE, DATABASE, INTERNATIONAL, TEST_REPORT, ASSESSMENT_MATRIX (84 requirements: 82 PASS, 2 PARTIAL), V9_CHECKLIST, DEMO_GUIDE, CHANGELOG; QA_PREP 69 questions + 26 exercises + appendix; REQUIREMENTS_PROMPT v8/v9 |
| **Delivery** | Commits on `main`, tag `v8.0.0-baseline` | Branch `feature/staydirect-v9`, one local commit `StayDirect v9 - Technical completion and academic readiness`, no push, no final tag |
| **Acceptance criteria** | v8 features work | All 84 matrix rows PASS or documented PARTIAL; `npm test` 42/42; `cd e2e && npm test` 12/12; fresh-install verified (install, build, reset, tests, live probes); figures in docs match the code |

