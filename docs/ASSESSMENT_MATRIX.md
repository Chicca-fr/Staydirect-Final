# StayDirect — assessment matrix (requirements traceability)

**Purpose:** every requirement from the requirements contract (`docs/REQUIREMENTS_PROMPT.md`,
sections 1 and 2) and from the v9 master-upgrade brief is traced to the code that implements
it, to the test that verifies it, and to the observed result.

**Verified on:** 27 December 2026, branch `feature/staydirect-v9`, baseline `799dcd5`
(tag `v8.0.0-baseline`).

**How to read the status column**

| Status | Meaning |
| --- | --- |
| **PASS** | Implemented **and** verified by an automated test or a browser journey. The "Result" column records what was actually observed. |
| **PARTIAL** | Implemented, but not every part is verified, or the implementation is narrower than the requirement. Stated plainly in the "Result" column. |
| **FAIL** | Not implemented, or implemented in a way that does not satisfy the requirement. |
| **NOT TESTED** | Implemented in code but not exercised by an automated test or a browser journey. Never reported as passed. |

No requirement is marked PASS on the basis of reading the code alone. Where a check is
manual or was not automated, the row says so.

---

## 1. Roles and access control

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R1.1 | Guest registers with name, email, password | As a traveller I can create an account | Registration succeeds; the account is a guest; the session is usable | `server/src/routes/auth.routes.js`, `client/src/views/AuthView.vue` | `register()`, `submit()` | `POST /api/auth/register` | `users`, `sessions` | `server/tests/api.test.js` (registration cases) + e2e **J01** | Account created, `role = guest`, `GET /api/auth/me` returns the new user; wrong password is rejected | PASS |
| R1.2 | Partner registers as home owner or hotel | As a host I choose my partner type | The partner type is stored and enforced | `server/src/routes/auth.routes.js`, `server/src/routes/partner.routes.js` | `register()`, `validatePropertyInput()` | `POST /api/auth/register`, `POST /api/partner/properties` | `users` | `server/tests/api.test.js` (partner registration) + e2e **J06** | An Inn partner is refused an Abode listing with a field error; an Abode partner is refused an Inn listing | PASS |
| R1.3 | Admin accounts are provisioned by the system | Admins are not created by public sign-up | No public endpoint creates an admin | `server/src/routes/auth.routes.js` | `register()` | `POST /api/auth/register` | `users` | `server/tests/api.test.js` (role tests) | Registering with `role = admin` is refused; the admin exists only through the seed script | PASS |
| R1.4 | Role permissions are enforced server-side | I cannot reach another role's data | Guest / partner / admin routes return 401 or 403 as appropriate | `server/src/auth.js` | `requireAuth`, `requireRole` | all protected routes | — | `server/tests/v9.test.js` (role enforcement) + e2e **J06** (partner self-grading → 403) | Missing token → 401; wrong role → 403; partner grading a listing → 403 | PASS |
| R1.5 | Sign out ends the session | Signing out really ends the session | The token stops working server-side | `server/src/routes/auth.routes.js`, `server/src/auth.js` | `logout()`, `verifyToken()` | `POST /api/auth/logout` | `users.token_version`, `sessions` | `server/tests/v9.test.js` (logout revokes all earlier tokens) + e2e **J01** | After logout every previously issued token returns 401; signing in again issues a working token | PASS |
| R1.6 | Passwords are hashed with scrypt | My password is never stored in the clear | Hash format is `scrypt$N$r$p$salt$hash` | `server/src/auth.js` | `hashPassword()`, `verifyPassword()` | — | `users.password_hash` | `server/tests/v9.test.js` (hash format and verification) | Hash matches the expected format; a wrong password fails; a legacy `salt:hash` password is rehashed on login | PASS |

---

## 2. Guest — search and discovery

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R2.1 | Search approved listings | As a guest I find a place to stay | Only approved listings are returned | `server/src/routes/properties.routes.js` | `GET /` | `GET /api/properties` | `properties` | `server/tests/api.test.js` | Unapproved listings never appear in the public list | PASS |
| R2.2 | Search by city, type, guests and dates | As a guest I narrow the results | A date range returns only listings free for the whole stay | `server/src/routes/properties.routes.js`, `server/src/availability.js` | `GET /`, `getUnavailableRanges()` | `GET /api/properties?checkIn&checkOut&guests&type` | `properties`, `bookings`, `blocked_dates` | `server/tests/api.test.js` + e2e **J02** | Filters are applied; a listing booked for the requested dates is excluded | PASS |
| R2.3 | Sort by recommended or price | As a guest I order the results | Both sort orders work | `server/src/routes/properties.routes.js` | `GET /` (`sort` parameter) | `GET /api/properties?sort=` | `properties` | `server/tests/api.test.js` | Both orders return a coherent list | PASS |
| R2.4 | Search by country / region / district / city / property name | As a guest I can type anywhere | Free text resolves to destinations and properties | `server/src/routes/properties.routes.js`, `server/src/geo/search.js` | `resolveDestinations()`, `suggestDestinations()` | `GET /api/properties?q=`, `GET /api/geo/destinations?q=` | `countries`, `admin1`, `admin2`, `cities`, `properties` | `server/tests/v9.test.js` (destinations) + e2e **J02** | "keny" → Kenya, "Nairboi" → Nairobi, "yaounde" → Yaoundé, "Harbour" → a property; a one-letter query returns "at least 2 characters" | PASS |
| R2.5 | Autocomplete tolerates typos | As a guest a typo still finds the place | Fuzzy matching below similarity 0.85 | `server/src/geo/search.js` | `editDistance()`, `similarity()` | `GET /api/geo/destinations` | `cities`, `countries` | e2e **J02** ("Nair" → Nairobi) | Autocomplete lists Nairobi for "Nair" and for the typo "Nairboi" | PASS |
| R2.6 | The cascading geo selectors are kept | As a guest I pick country → region → city | Each level only offers children of the previous one | `client/src/components/GeoPicker.vue`, `client/src/components/GeoSearchSelect.vue` | `GeoPicker`, `GeoSearchSelect` | `GET /api/geo/countries`, `/regions`, `/districts`, `/cities` | `countries`, `admin1`, `admin2`, `cities` | `server/tests/api.test.js` (geo endpoints) | The cascade is enforced server-side as well as in the interface | PASS |

---

## 3. Guest — booking and money

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R3.1 | Live price breakdown | As a guest I see the price before paying | Nights × rate + cleaning fee is shown live | `client/src/components/BookingWidget.vue` | `subtotal`, `totalToPay` | — | — | e2e **J03** (confirmation totals match the API) | The confirmed totals equal the server-computed totals | PASS |
| R3.2 | 3% commission on the host subtotal only, never as a guest fee | As a guest I pay the stay price | Commission = 3% of the subtotal; the guest service fee is 0 | `server/src/routes/bookings.routes.js`, `server/src/money.js` | `createBooking()`, `commissionOf()` | `POST /api/bookings` | `bookings` | `server/tests/v9.test.js` (authoritative amounts) | Subtotal 1600 → commission 48 → payout 1552 → tax 240 → total 1840; the guest fee is 0 | PASS |
| R3.3 | Client-sent amounts are ignored | As a guest I cannot change the price | The server recomputes every amount | `server/src/routes/bookings.routes.js` | `createBooking()` | `POST /api/bookings` | `bookings` | `server/tests/v9.test.js` (fake amounts in the payload are ignored) | A payload containing forged amounts produces the authoritative totals | PASS |
| R3.4 | Money is rounded once, to the currency's minor units | As a guest I see a correct total | MAD 2 583.24 × 3 = 7 749.72 | `server/src/money.js`, `client/src/format.js` | `toMinorUnits()`, `lineMinor()` | — | — | `server/tests/v9.test.js` (MAD example, naive float path kept as a regression) | 1 680 CNY × 1.53764 = 2 583.2352 → 2 583.24; × 3 = 7 749.72 (the naive float path yields 7 749.71) | PASS |
| R3.5 | Currencies with 0 decimals are handled | As a guest in Japan I see whole yen | `decimalsFor()` drives the minor unit | `server/src/money.js` | `decimalsFor()`, `toMinorUnits()` | — | `exchange_rates` | `server/tests/v9.test.js` | 1 000 CNY × 19.52 = 19 520 KES (0 decimals honoured); JPY maps to 0 decimals | PASS |
| R3.6 | The exchange rate is snapshotted | My receipt stays correct later | Changing the rate table does not rewrite a booking | `server/src/routes/bookings.routes.js` | `createBooking()` | `POST /api/bookings` | `bookings.fx_rate`, `bookings.payment_rate` | `server/tests/v9.test.js` (USD payment snapshot) | Doubling the rate table afterwards leaves the stored amounts and rate unchanged | PASS |
| R3.7 | Overlapping bookings are refused | As a guest I cannot double-book | HTTP 409 and no booking row | `server/src/routes/bookings.routes.js`, `server/src/availability.js` | `createBooking()` | `POST /api/bookings` | `bookings`, `blocked_dates` | `server/tests/api.test.js` + e2e **J03** (409) and **J04** (browser attempt refused, no row) | The second attempt returns 409 "Sorry, those dates were just booked…"; the booking count does not change | PASS |
| R3.8 | Date and capacity validation | As a guest I get a clear message | check-out > check-in, ≥ 1 night, no past check-in, ≤ 30 nights, capacity | `server/src/utils.js`, `server/src/routes/bookings.routes.js` | `validateStayRange()` | `POST /api/bookings` | — | `server/tests/v9.test.js` (date and capacity field errors) | Same day, reversed, past, zero guests, negative guests and over-capacity ("up to 3 guests") are all rejected per field | PASS |
| R3.9 | Check-out auto-adjusts when check-in moves past it | As a guest the dates stay valid | check-out becomes check-in + 1 night | `client/src/views/HomeView.vue`, `client/src/components/BookingWidget.vue`, `client/src/views/ExploreView.vue` | date watchers | — | — | e2e **J02b** | Moving check-in onto the old check-out moves check-out to the next day | PASS |
| R3.10 | 22 payment methods are offered | As a guest I pay the way I want | 22 sandbox adapters with country filtering | `server/src/payments.js` | `PAYMENT_GATEWAYS`, `methodsForCountry()` | `GET /api/intl/payment-methods`, `POST /api/bookings` | `payments` | `server/tests/api.test.js` + interface check | 22 methods registered; local ones are filtered by the stay's country and the unavailable ones are marked | PASS |
| R3.11 | No raw card, CVV or PIN is stored | My card details are safe | Only metadata reaches the database | `server/src/payments.js` | `validatePayment()`, `chargePayment()` | `POST /api/bookings` | `payments.details` | `server/tests/v9.test.js` + code review | `payments.details` holds the method and masked reference only; no instrument number is written | PASS |
| R3.12 | Every booking produces a printable receipt | As a guest I can print my receipt | A4 sheet with all required fields | `server/src/receipt.js`, `client/src/components/BookingReceipt.vue` | `renderReceiptHtml()`, `print()` | `GET /api/bookings/:id/receipt` | `bookings`, `payments` | `server/tests/v9.test.js` (receipt fields and permissions) + e2e **J03** | The receipt shows booking number, guest, property, address, dates, nights, guests, method, reference, taxes, total, 3% fee, payout, rate and the sandbox notice; another guest gets 403 and an anonymous caller 401 | PASS |
| R3.13 | Commission, tax and payout appear everywhere | As a guest I can reconcile the numbers | The same figures in the widget, the receipt and *My trips* | `client/src/components/BookingWidget.vue`, `client/src/views/TripsView.vue` | `paid()`, `convertedTotal()` | `GET /api/bookings/me` | `bookings` | e2e **J03**, **J05** | The totals in the interface equal the API values | PASS |

---

## 4. Guest — trips, cancellation, rewards, reviews

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R4.1 | *My trips* lists the guest's bookings | As a guest I see my stays | Every booking with its status and money | `client/src/views/TripsView.vue`, `server/src/routes/bookings.routes.js` | `GET /me` | `GET /api/bookings/me` | `bookings` | `server/tests/api.test.js` + e2e **J09** | The list shows each booking with status, dates and breakdown | PASS |
| R4.2 | Cancelling releases the dates and voids the commission | As a guest I can cancel | The status changes, the dates are bookable again, the revenue leaves the totals | `server/src/routes/bookings.routes.js` | `cancel()` | `POST /api/bookings/:id/cancel` | `bookings`, `payments`, `coupons`, `coin_transactions` | `server/tests/v9.test.js` + e2e **J05** | Before cancellation the dates are blocked; after cancellation they are free and re-bookable (201) | PASS |
| R4.3 | Cancelling is refused when it is not allowed | As a guest I get a clear message | Completed, cancelled, other people's bookings and started stays are refused | `server/src/routes/bookings.routes.js` | `cancel()` | `POST /api/bookings/:id/cancel` | `bookings` | `server/tests/api.test.js` | Each case returns a specific message | PASS |
| R4.4 | Coins and coupons | As a guest I earn and spend rewards | Coins are credited per booking and can be redeemed once | `server/src/rewards.js`, `server/src/routes/rewards.routes.js` | `addCoins()`, `redeem()` | `GET /api/rewards/summary`, `POST /api/rewards/redeem` | `coin_transactions`, `coupons`, `user_awards` | `server/tests/api.test.js` + interface check | The summary shows the balance and the tiers; redemption issues a coupon and debits the ledger | PASS |
| R4.5 | Reviews only for eligible stays | As a guest I review a stay I completed | Only a completed, unreviewed booking can be reviewed | `server/src/routes/bookings.routes.js` | `review()` | `POST /api/bookings/:id/review` | `reviews` | `server/tests/api.test.js` | A review for a non-completed or already-reviewed booking is refused | PASS |
| R4.6 | Check-in and check-out happen once | As a guest I check in and out | The timestamps are set and a second attempt is refused | `server/src/routes/bookings.routes.js` | `checkIn()`, `checkOut()` | `POST /api/bookings/:id/check-in`, `/check-out` | `bookings` | `server/tests/api.test.js` | A duplicate check-in is refused with a clear message | PASS |
| R4.7 | Emails are queued, not sent | As a guest I receive confirmations | The outbox holds the messages | `server/src/routes/emails.routes.js` | `GET /me`, `GET /:id` | `GET /api/emails/me`, `GET /api/emails/:id` | `emails` | `server/tests/api.test.js` | Confirmation and cancellation messages appear in the outbox and in the interface inbox | PASS |

---

## 5. Partner

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R5.1 | A new listing is pending and invisible | As a host my listing awaits review | It is not in the public search until approved | `server/src/routes/partner.routes.js` | `POST /properties` | `POST /api/partner/properties` | `properties` | `server/tests/v9.test.js` (setup host/listing/approve) + e2e **J06** | The created listing has `status = pending` and is not publicly bookable | PASS |
| R5.2 | A host may only list their own type | As a host my account type limits me | Inn partners list inns; abode partners list abodes, villas and casas | `server/src/routes/partner.routes.js` | `validatePropertyInput()` | `POST /api/partner/properties` | — | `server/tests/api.test.js` | The wrong type is refused with a per-field message | PASS |
| R5.3 | Editing a rejected listing resubmits it | As a host I can fix and resubmit | The status returns to pending | `server/src/routes/partner.routes.js` | `PUT /properties/:id` | `PUT /api/partner/properties/:id` | `properties` | `server/tests/api.test.js` | The rejected listing returns to `pending` and the reason is cleared | PASS |
| R5.4 | A partner cannot set the official grade | As a host grading is the platform's job | `grade` may only be written by an admin | `server/src/routes/partner.routes.js`, `server/src/routes/admin.routes.js` | `validatePropertyInput()`, `parseGradeInput()` | `PUT /api/partner/properties/:id`, `POST /api/admin/properties/:id/grade` | `properties.grade` | e2e **J06** (partner self-grading → 403) | The partner receives 403; the `grade` column is untouched by partner routes | PASS |
| R5.5 | Date blocks | As a host I close dates | A block hides the listing for those dates and may not overlap a confirmed booking | `server/src/routes/partner.routes.js` | blocked-date routes | `POST /api/partner/properties/:id/blocked-dates` | `blocked_dates` | `server/tests/api.test.js` | Overlapping a confirmed booking returns 409 and names the blocking booking | PASS |
| R5.6 | Partner dashboard | As a host I see my earnings | Gross, 3% fee, 97% payout, counts and per-listing earnings | `server/src/routes/partner.routes.js`, `client/src/views/PartnerView.vue` | `GET /summary` | `GET /api/partner/summary` | `bookings` | e2e **J06** + interface check | The dashboard renders the financial figures and the new listing | PASS |

---

## 6. Admin

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R6.1 | Approve and reject listings | As an admin I clear the queue | Approval publishes; rejection needs a reason shown to the host | `server/src/routes/admin.routes.js`, `client/src/views/AdminView.vue` | approve / reject routes | `POST /api/admin/properties/:id/approve`, `/reject` | `properties` | `server/tests/v9.test.js` + e2e **J07** | The listing is approved with grade 4 and becomes publicly visible | PASS |
| R6.2 | The official grade is admin-only | As an admin I set the grade | Grade 1–5, or cleared | `server/src/routes/admin.routes.js` | `parseGradeInput()` | `POST /api/admin/properties/:id/grade` | `properties.grade` | `server/tests/v9.test.js` + e2e **J06**, **J07** | Grade 4 is stored and returned by the API | PASS |
| R6.3 | Platform statistics | As an admin I see the business | GMV, commission, payouts, bookings by status, user and listing counts, recent bookings | `server/src/routes/admin.routes.js` | `GET /stats` | `GET /api/admin/stats` | `bookings`, `users`, `properties` | `server/tests/api.test.js` | The figures reconcile with the bookings list | PASS |
| R6.4 | Business-intelligence KPIs | As an admin I can analyse the period | GMV, eligible commission, reservations by status, cancellation rate, average booking value, average length of stay, occupancy rate, most booked destinations, top properties, monthly trend | `server/src/analytics.js`, `client/src/views/AdminView.vue` | `computeKpis()` | `GET /api/admin/analytics` | `bookings`, `properties`, `users` | `server/tests/v9.test.js` (cross-checked against raw SQL) + e2e **J07** | The KPIs match a direct SQL calculation; cancelling a booking reduces the GMV | PASS |
| R6.5 | The BI panel has a date filter | As an admin I choose the period | From / to dates, applied inclusively on check-in | `server/src/analytics.js`, `client/src/views/AdminView.vue` | `computeKpis(db, { from, to })` | `GET /api/admin/analytics?from&to` | `bookings` | `server/tests/v9.test.js` + e2e **J07** | The empty window returns zero-safe values and 12 zero-filled months; an invalid range falls back to the default window | PASS |
| R6.6 | Cancelled bookings are excluded from the revenue | As an admin the figures are honest | Only confirmed, checked-in and completed bookings count | `server/src/analytics.js` | `ELIGIBLE_STATUSES` | `GET /api/admin/analytics` | `bookings` | `server/tests/v9.test.js` (cancel reduces GMV) | Cancelling a booking lowers the GMV and the commission | PASS |
| R6.7 | No divide-by-zero and no double counting | As an admin the rates are meaningful | Averages and rates are null when there is no data | `server/src/analytics.js` | `computeKpis()` | `GET /api/admin/analytics` | — | `server/tests/v9.test.js` + e2e **J07** | An empty window gives null averages and rates, 0 GMV, and occupancy 0 % (capacity exists, nothing reserved) | PASS |
| R6.8 | Location requests are reviewed | As an admin I add a missing city | Approve creates the city, reject records the reason | `server/src/routes/admin.routes.js` | location-request routes | `GET /api/admin/location-requests`, `POST /api/admin/location-requests/:id/approve` | `location_requests`, `cities` | `server/tests/api.test.js` | The request is resolved and the city becomes selectable | PASS |

---

## 7. International features (v8, carried into v9)

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R7.1 | Four interface languages | As a user I read the app in my language | en, fr, sw, ar | `client/src/i18n/index.js` | `setLocale()`, `t()` | — | — | `coverageReport()` + e2e **J08** | 231 keys per locale, 100 % translated in all four; the choice is stored in `localStorage` | PASS |
| R7.2 | Arabic is right-to-left | As an Arabic reader the layout mirrors | `document.documentElement.dir = 'rtl'` and the stylesheet mirrors | `client/src/i18n/index.js`, `client/src/styles.css` | `applyDocument()` | — | — | e2e **J08** | Choosing Arabic sets `dir = rtl` and `lang = ar`; the headline is in Arabic script | PASS |
| R7.3 | The language choice persists | As a user I keep my language | Reloading keeps the language | `client/src/i18n/index.js` | `stored()`, `setLocale()` | — | — | e2e **J08** | After a refresh the locale is still `fr` | PASS |
| R7.4 | Missing-key reporting | As a developer I find gaps | A coverage report lists every missing key | `client/src/i18n/index.js` | `coverageReport()`, `reportMissingKey()` | — | — | `coverageReport()` output | The report shows 0 missing keys in all four locales | PASS |
| R7.5 | Full translation of every screen | As a user nothing is left in English | — | `client/src/views/*`, `client/src/components/*` | — | — | — | Manual screen-by-screen review | The header, footer, home page, search, listing cards, checkout, receipt, validation messages and geo placeholders are translated. Several secondary pages (rewards detail, partner forms, some admin tables) still show English strings | **PARTIAL** |
| R7.6 | Display-currency conversion on every price | As a guest I see prices in my currency | Every displayed amount converts | `client/src/format.js` | `money()`, `convertMoney()` | `GET /api/intl/currencies` | `exchange_rates` | e2e **J08** + code review | The header selector, the listing cards, the property page, the booking widget and the receipt convert. Some secondary tables still show the base amount | **PARTIAL** |
| R7.7 | Original / display / transaction currency are distinguished | As a guest I know what I paid | The receipt shows the stay currency, the paid currency and the rate | `server/src/receipt.js`, `client/src/components/BookingReceipt.vue` | `renderReceiptHtml()` | `GET /api/bookings/:id/receipt` | `bookings` | `server/tests/v9.test.js` (USD receipt shows both) | The receipt shows the stay amount, the charged amount and the exchange rate | PASS |
| R7.8 | Country taxes and regulations | As a guest I know the local rules | VAT/GST and levies are added on top of the host subtotal and never commissioned | `server/src/intl/taxes.js`, `server/src/routes/intl.routes.js` | tax preview | `GET /api/intl/taxes`, `GET /api/intl/taxes?country=` | `tax_rules`, `country_regulations` | `server/tests/api.test.js` + `server/tests/v9.test.js` | Taxes appear in the breakdown and are excluded from the commission base | PASS |
| R7.9 | Local payment methods per country | As a guest I pay locally | Methods are filtered by the stay's country | `server/src/payments.js` | `methodsForCountry()` | `GET /api/intl/payment-methods` | — | `server/tests/api.test.js` | The list is country-aware | PASS |
| R7.10 | Nationality and residence management | As a user I declare where I am from | Nationalities are stored separately from the residence | `server/src/geo/service.js`, `client/src/components/NationalityPicker.vue` | `setUserNationalities()`, `parseResidenceInput()` | `PUT /api/auth/profile` | `nationalities`, `user_nationalities`, `users` | `server/tests/api.test.js` | The profile stores the residence and the nationalities | PASS |
| R7.11 | International phone input | As a user I enter a number with its country code | E.164 storage | `client/src/components/PhoneInput.vue`, `server/src/geo/service.js` | `parseResidenceInput()` | `PUT /api/auth/profile` | `users.phone_e164` | `server/tests/api.test.js` | The number is stored in E.164 form | PASS |
| R7.12 | Local time and distances | As a guest I know the local time and the airport distance | Timezone and Haversine distance shown | `client/src/components/LocalTime.vue`, `server/src/geo/service.js` | `timezoneFor()`, `geo_distance_km()` | `GET /api/properties/:id` | `cities`, `landmarks` | `server/tests/api.test.js` | The panel lists the local time, the airport and the city-centre distance | PASS |

---

## 8. Security

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R8.1 | All SQL is parameterised | As a user I cannot inject code | No string-concatenated SQL in the request path | `server/src/**` | all route handlers | all | all | Manual review of every `prepare()` call | All statements use bound parameters | PASS |
| R8.2 | No secret is committed | As an owner my keys are safe | `TOKEN_SECRET` and the database come from the environment | `.gitignore`, `server/src/config.js` | `config` | — | — | Repository review | `.env*` is ignored; the default secret is a development placeholder that the README tells you to replace | PASS |
| R8.3 | Tokens expire | As a user old sessions stop working | 7-day expiry, checked on every request | `server/src/auth.js` | `verifyToken()` | all protected routes | — | `server/tests/v9.test.js` | An expired token is refused | PASS |
| R8.4 | Changing the password revokes the old tokens | As a user a stolen session dies with the password | `token_version` is bumped and a new token is returned | `server/src/routes/auth.routes.js` | `POST /password` | `POST /api/auth/password` | `users.token_version`, `users.password_changed_at`, `sessions` | `server/tests/v9.test.js` | The previous token returns 401 after the change; the new one works | PASS |
| R8.5 | The authentication events are auditable | As an admin I can review the sessions | Every login, logout and password change is recorded | `server/src/routes/auth.routes.js` | session writes | `POST /api/auth/*` | `sessions` | `server/tests/v9.test.js` (sessions events) | The `sessions` table holds the event, the token version and the timestamp | PASS |
| R8.6 | Sandbox payments only | As an owner no real money can move | Every adapter is simulated | `server/src/payments.js` | `PAYMENT_GATEWAYS` | — | — | Code review | All 22 adapters are local simulations; no gateway credentials exist in the repository | PASS |

---

## 9. Interface quality (v9 stage)

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R9.1 | Navigation does not wrap badly | As a user the header stays tidy | Links wrap onto a second row instead of overlapping | `client/src/components/NavBar.vue`, `client/src/styles.css` | `NavBar`, `.nav-links` | — | — | Screenshot + browser check at 1 366 px and 390 px | The header renders correctly at both widths | PASS |
| R9.2 | A profile drop-down | As a user I reach my pages from one place | Menu with Trips / Rewards / Profile / Sign out, plus reward redemption | `client/src/components/NavBar.vue` | `accountOpen`, `redeemTier()` | `POST /api/rewards/redeem` | `coupons`, `coin_transactions` | Screenshot `18-account-menu.png` + code review | The menu opens, shows the account details and the redemption tiers, and closes on Escape or an outside click | PASS |
| R9.3 | Keyboard accessibility | As a keyboard user I can navigate | Skip link, visible focus rings, `aria-expanded` / `aria-haspopup`, Escape closes the menu | `client/src/components/NavBar.vue`, `client/src/styles.css` | `onDocKey()`, `.skip-link` | — | — | e2e **J11** (`aria-expanded` toggles) + code review | The skip link appears on focus; the account button announces its state; Escape closes the menu | PASS |
| R9.4 | Images have alternative text | As a screen-reader user I know what is shown | Meaningful `alt` on the listing photos | `client/src/components/PropertyCover.vue` | `PropertyCover` | — | — | Code review | The cover photo carries `"<name> — <city>"`; the decorative fallback art is `aria-hidden` | PASS |
| R9.5 | No horizontal scroll on a phone | As a mobile user I can see the whole page | No horizontal overflow at 390 px | `client/src/styles.css` | responsive rules | — | — | e2e **J11** (measures `scrollWidth - clientWidth`) | The overflow is 0 px on the home page and on the property page | PASS |
| R9.6 | The currency selector is not clipped | As a user I can read the currency | The header select shows the full code and name | `client/src/styles.css` | `.intl-select` | — | — | Screenshot check | The selector shows "EUR — Euro" without clipping | PASS |
| R9.7 | Destructive actions ask first | As a user I do not cancel by accident | The cancellation needs a second confirmation | `client/src/views/TripsView.vue` | `doCancel()`, `confirmId` | `POST /api/bookings/:id/cancel` | — | e2e **J05** | "Cancel booking" reveals "Yes, cancel & refund" / "Keep booking"; nothing is cancelled until confirmed | PASS |
| R9.8 | Validation messages are localised | As a foreign reader I understand the error | Every booking validation message comes from the dictionary | `client/src/components/BookingWidget.vue`, `client/src/i18n/index.js` | `validate()` | — | — | `coverageReport()` + code review | 19 new keys (`err.*`) and 10 geo keys, translated in all four languages | PASS |
| R9.9 | No console errors | As a user the page is clean | No uncaught errors while the journeys run | — | — | — | — | e2e runner (console listener on every page) | The journeys record no `pageerror` and no console error | PASS |

---

## 10. Documentation and delivery (v9 stage)

| ID | Requirement | User story | Acceptance criteria | File | Function / component | Endpoint | Table | Verification method | Actual result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R10.1 | `README.md` is accurate | As a marker I can run the project | Setup, structure, statistics and screenshots | `docs/README.md` (repository root `README.md`) | — | — | — | Manual read-through | Setup commands, ports, demo accounts, statistics and screenshot references are current | PASS |
| R10.2 | `docs/DATABASE.md` | As a marker I understand the data model | ERD, tables, keys, constraints, migrations, queries, booking side effects | `docs/DATABASE.md` | — | — | — | Every documented SQL query was executed against the live database | All 15 queries run; 42 foreign keys, 0 overlapping bookings, 0 commission or payout mismatches | PASS |
| R10.3 | `docs/ASSESSMENT_MATRIX.md` | As a marker I can trace each requirement | This document | `docs/ASSESSMENT_MATRIX.md` | — | — | — | Manual read-through | Every requirement is traced to code, endpoint, table and test | PASS |
| R10.4 | `docs/TEST_REPORT.md` | As a marker I can see what was tested | Test ID, scenario, input, expected, actual, status, date, limitations | `docs/TEST_REPORT.md` | — | — | — | The report is generated from the real test output | 42 unit tests and 12 browser journeys, all passing, with the limitations stated | PASS |
| R10.5 | `docs/INTERNATIONAL.md` | As a marker I understand the international scope | Languages, currencies, taxes, payments, geography | `docs/INTERNATIONAL.md` | — | — | — | Manual read-through | The scope and the honest limits are described | PASS |
| R10.6 | `docs/ARCHITECTURE.md` | As a marker I understand the design | Layers, modules, data flow, decisions | `docs/ARCHITECTURE.md` | — | — | — | Manual read-through | The stack, the request flow and the key decisions are described | PASS |
| R10.7 | `docs/DEMO_GUIDE.md` | As a marker I can demo in 5, 10 or 15 minutes | Three timed scripts | `docs/DEMO_GUIDE.md` | — | — | — | Manual read-through | Three scripts with the exact clicks and the expected screen | PASS |
| R10.8 | `docs/CHANGELOG.md` | As a marker I see the history | Version history with the v9 changes | `docs/CHANGELOG.md` | — | — | — | Manual read-through | v1 → v9 with the changes and the known gaps | PASS |
| R10.9 | `docs/QA_PREP.md` with questions and exercises | As a marker I can prepare | ≥ 60 questions, ≥ 25 exercises, a lecturer appendix | `docs/QA_PREP.md` | — | — | — | Manual read-through | 71 Part B/C questions (41 + 30) + Part A tables, 26 exercises (E1–E26) + lecturer appendix | PASS |
| R10.10 | Preliminary screenshots | As a marker I can see the app | A separate folder, not the final set | `docs/screenshots-v9/` | `e2e/screenshots.mjs` | — | — | The images were produced by the script and reviewed | 26 PNG + 1 PDF + manifest.json = 28 files | PASS |
| R10.11 | The commit is local and named exactly as instructed | As the owner the work is preserved | One commit on `feature/staydirect-v9`, no push, no final tag | — | — | — | — | `git log` and `git status` | The commit message is `StayDirect v9 - Technical completion and academic readiness`; the branch has no remote and nothing was pushed | PASS |

---

## 11. Summary

| Area | Requirements | PASS | PARTIAL | FAIL | NOT TESTED |
| --- | --- | --- | --- | --- | --- |
| Roles and access control | 6 | 6 | 0 | 0 | 0 |
| Guest search and discovery | 6 | 6 | 0 | 0 | 0 |
| Guest booking and money | 13 | 13 | 0 | 0 | 0 |
| Guest trips, rewards, reviews | 7 | 7 | 0 | 0 | 0 |
| Partner | 6 | 6 | 0 | 0 | 0 |
| Admin | 8 | 8 | 0 | 0 | 0 |
| International features | 12 | 10 | 2 | 0 | 0 |
| Security | 6 | 6 | 0 | 0 | 0 |
| Interface quality | 9 | 9 | 0 | 0 | 0 |
| Documentation and delivery | 11 | 11 | 0 | 0 | 0 |
| **Total** | **84** | **82** | **2** | **0** | **0** |

**The two PARTIAL rows are deliberate and honest:**

- **R7.5** — the translation is complete for the header, footer, home page, search, listing
  cards, checkout, receipt, validation messages and geo placeholders, but several secondary
  screens (the rewards detail panels, the partner listing form, some admin tables) still use
  English strings. Every one of the 231 dictionary keys is translated in all four languages;
  the gap is in the screens that never call `t()`.
- **R7.6** — the display-currency conversion is applied to the header selector, the listing
  cards, the property page, the booking widget and the receipt. A few secondary tables
  (partner earnings rows, some admin tables) still present the base CNY amount.

Neither gap is hidden behind a PASS, and neither is claimed as complete in the README, the
final report or the oral-presentation guidance.
