# StayDirect v9 — Internationalisation & Localisation

This document describes the international layer of StayDirect: **four interface languages**, **display-currency conversion**, the **distinction between the property currency, the display currency, the transaction currency and the historical FX rate**, local taxes and regulations, phone numbers, address formats, nationalities and the international payment methods. It also states, honestly, what is **not** finished.

Companion documents: [`ARCHITECTURE.md`](ARCHITECTURE.md) (money model), [`PHOTO_CREDITS.md`](PHOTO_CREDITS.md), [`GEO_DATA.md`](GEO_DATA.md).

---

## 1. Languages

| Code | Language | Name shown | Direction | Dictionary keys |
| --- | --- | --- | --- | --- |
| `en` | English | English | LTR | 231 |
| `fr` | French | Français | LTR | 231 |
| `sw` | Swahili | Kiswahili | LTR | 231 |
| `ar` | Arabic | العربية | **RTL** | 231 |

Implementation: `client/src/i18n/index.js` (no dependency).

- `LOCALES` lists code, English name, native name and direction.
- `locale` is a Vue `ref` initialised from `localStorage['staydirect_locale']` (`stored()`), falling back to `en`; `dir` is a computed direction.
- `translate(key, params, code)` looks the key up in the active dictionary, **falls back to English**, then to the key itself; `{name}` placeholders are replaced from `params`.
- `t(key, params)` is the reactive helper used in templates and computed values (`void locale.value` makes computed properties re-run on change).
- `setLocale(code)` normalises the code (`fr-CA` → `fr`), stores it, and calls `applyDocument()` which sets `<html lang>` and `<html dir>`.
- `reportMissingKey(key)` logs `[i18n] missing key: …` in development; `coverageReport()` returns, per locale, `{ total, translated, percent, missing, extra }`.

**Verification** — `coverageReport()` executed against the module:

```
en 231 231 100 missing 0 extra 0
fr 231 231 100 missing 0 extra 0
sw 231 231 100 missing 0 extra 0
ar 231 231 100 missing 0 extra 0
```

Key groups: `nav.*` (13), `footer.*` (9), `home.*` (57), `type.*` (4), `receipt.*` (32), `price.*` (2), `search.*` (10), `bk.*` (53, checkout and payment), `prop.*` (19), `time.*` (2), `err.*` (19, booking and payment validation — added in v9), `geo.*` (11, cascading picker placeholders and the "suggest a missing place" link — added in v9).

**What is translated:** header and navigation (desktop and mobile), footer, the home page (hero search card, trust points, booking preview, steps, CTA), search and listing cards, property page, the whole booking widget (price breakdown, taxes, coupon, all 22 payment methods and their validation errors), the confirmation receipt, and the geo pickers (placeholders, "change" links, suggest-location link).

**What is NOT yet translated (known gap, reported as PARTIAL R7.5 in [`ASSESSMENT_MATRIX.md`](ASSESSMENT_MATRIX.md)):** several secondary screens still contain English strings — the Rewards detail panels, parts of the partner listing form and blocks modal, some admin tables and the location-request modal placeholder (`LocationRequestModal.vue`). The data returned by the server (property descriptions, review text, e-mail bodies, tax names) is stored in English. The `nav.languageNote` key states this in the switcher's tooltip.

**Honesty note:** the French, Swahili and Arabic dictionaries were written by the developer during the project and checked mechanically (same key set in all four, no empty values, placeholders present). They have **not** been reviewed by a professional translator or a native-speaker linguist; a real deployment should commission a linguistic review.

**RTL:** when `dir="rtl"` is set, the stylesheet mirrors the layout through `[dir="rtl"]` rules (nav order, text alignment, the account menu anchored to the inline-end side, the receipt grid, the geo picker arrows). The e2e journey **J08** switches to Arabic and asserts `dir="rtl"`, `lang="ar"` and an Arabic headline, then switches to French and asserts `dir="ltr"` and a French headline.

**Persistence:** the choice is saved in `localStorage` and also sent to `PUT /api/auth/profile { locale }` for signed-in users; `useIntlStore().applyUserPreferences(user)` re-applies the profile language and currency after sign-in. J08 confirms it survives a page reload.

---

## 2. The four currency concepts

| Concept | Where it lives | Who sets it | What it means | Is it a snapshot? |
| --- | --- | --- | --- | --- |
| **Base currency** | all `*_cents` columns (integer CNY cents) | platform | the reporting currency of the platform and of every admin figure | n/a — stored amounts never change |
| **Property currency** (stay currency) | derived from `countries.currency_code` of the listing's country (no stored column); `serializeProperty` returns `currency` + `currencyName` | host's location | the local currency the host actually prices in (e.g. KES in Kenya, MAD in Morocco) | rate snapshotted on the booking as `bookings.fx_rate` |
| **Display currency** | `users.display_currency`, `localStorage['staydirect_display_currency']`, `intl.displayCurrency` store state; switcher in the header (`data-testid="currency-switcher"`) | guest | the guest's preferred *viewing* currency; `''`/"Local" means show each stay in its own currency; **indicative** — just for orientation | never stored on a booking |
| **Transaction currency** | `payments.currency` + `payments.amount`, `bookings.payment_currency`, `bookings.payment_rate`, `bookings.payment_amount`; `payments.charge_currency`, `charge_amount`, `charge_rate` | chosen at checkout | what the guest is actually charged in, at the rate current at that moment | **yes — immutable** |
| **Historical FX rate** | `bookings.fx_rate` (1 CNY → stay currency), `bookings.payment_rate` (1 CNY → transaction currency), `payments.charge_rate`, `bookings.tax_amount`/`tax_details`, `bookings.commission_rate` | captured inside the booking transaction | the exact rate used for every derived figure | **yes — immutable** |

**Rules enforced in code**

1. A booking row is written once with its rates; receipts, *My trips*, the partner dashboard and the API receipt (`renderReceiptHtml`) read **only the snapshots** (`moneyBooking(value, booking)` in `client/src/format.js`). A later change to the rate table cannot alter a historical booking — verified by unit test *"currency snapshot: paying in USD stores the booking-time rate and never changes later"* in `server/tests/v9.test.js`.
2. The display currency is applied at render time only, never written back to a booking.
3. Admin KPIs are reported in CNY only (`reportingCurrency: 'CNY'` in `computeKpis`); transaction-currency amounts are never summed with CNY amounts.
4. The server is **authoritative** for amounts: the client shows rounded lines for preview, the booking is recomputed on the server from the stored nightly rate, cleaning fee, dates, coupon and tax rules, and the response replaces the preview.

**Conversion maths** — see [`ARCHITECTURE.md`](ARCHITECTURE.md) §4. Example from the test-suite: MAD 1,680 CNY (i.e. 168000 cents) at 1.53764 → 2,583.2352 → **MAD 2,583.24**; three nights are summed as rounded lines → **MAD 7,749.72** (not 7,749.71 as naive floats produce). Zero-decimal currency: `toMinorUnits(100000, 19.52, 0) === 19520` (KES 19,520).

**FX source.** `server/data/intl/exchange-rates.json` is a snapshot of <https://open.er-api.com> (provider exchangerate-api.com) fetched 2026-12-23, base CNY, 166 currencies, with each currency's name, symbol, decimals and indicative mid-market rate per 1 CNY. `ensureExchangeRates(db)` loads it into `exchange_rates` (table holds 166 rows in the live DB); `server/scripts/fx-update` (`npm run fx:update`) refreshes the file. Rates are **indicative** and not refreshed automatically — a production system would need a licensed rate feed with daily refresh and separate buy/sell spreads.

**What is NOT yet converted to the display currency (known gap, PARTIAL R7.6):** the header selector, listing cards, property page, booking widget and receipt are converted; some secondary tables (partner earnings rows and a few admin tables) still show base CNY. Admin KPIs are intentionally CNY-only.

---

## 3. Local taxes and regulations

`server/src/intl/taxes.js` keeps `TAX_RULES` (54 rules: VAT/GST, city tax, tourism levy, service charge per country with rate and applicability), `REGULATIONS` (20 accommodation-specific notes, e.g. tourist tax per person per night) and `DEFAULT_REGULATIONS`. `ensureTaxData(db)` seeds `tax_rules` (54 rows) and `country_regulations` (20 rows).

- `GET /api/intl/taxes?country=KE` → rules and regulations for a country.
- `computeTaxes(db, countryCode, { subtotalCents, nights, guests })` → itemised taxes; `POST /api/bookings` stores them as `bookings.tax_amount`, `bookings.tax_details` (JSON) and `bookings.tax_rate`.
- **Commission base excludes taxes:** commission is 3 % of the host subtotal (nightly × nights + cleaning − coupon); taxes are passed through to the host/authority and never commissionable. This is asserted by *"country taxes and accommodation regulations: preview, booking breakdown and 3% on the host subtotal only"* in `server/tests/api.test.js`.

---

## 4. International phone numbers, addresses, nationalities

| Feature | Module | Endpoint | Stored as |
| --- | --- | --- | --- |
| Dial codes for every country/territory, national length rules, E.164 parsing and formatting | `server/src/intl/phone.js` (`listPhoneCodes`, `parsePhone`, `formatPhone`) | `GET /api/intl/phone-codes`, `GET /api/intl/phone/validate` | `users.phone` (E.164), displayed through `PhoneInput.vue` |
| Country-specific address formats: 55 formats (label names, field order, postal regex, whether a postal code is required) + `*` default | `server/src/intl/address.js` (`ADDRESS_FORMATS`, `getAddressFormat`, `validatePostalCode`, `formatAddressLine`) | `GET /api/intl/address-formats`, `/address-format/:country`, `/address/validate-postal` | `properties.address`, `postal_code`; formatted line in serializers |
| Nationalities — 254 entries: one per country plus `STATELESS`, `REFUGEE`, `ASYLUM_SEEKER`, `PREFER_NOT_TO_SAY`; multiple per user; separate from country of residence | `server/src/geo/service.js` | `/api/geo/nationalities` | `user_nationalities(user_id, nationality_id)`; residence in `users.residence_*` |

The datasets are bundled (no network) and documented in [`GEO_DATA.md`](GEO_DATA.md).

---

## 5. Payment methods (22, sandbox only)

`server/src/payments.js` — `PAYMENT_GATEWAYS`; every method has `id`, `name`, `tagline`, `badge`, `group`, `countries` (`'global'` or a list of ISO codes), `fields`, `prefix`. `methodsForCountry(countryCode)` returns global methods plus the country's local ones; `GET /api/intl/payment-methods` exposes the catalogue; `POST /api/bookings` calls `validatePayment(payment)`.

| # | Method | Group | Countries | Fields validated | Reference prefix |
| --- | --- | --- | --- | --- | --- |
| 1 | Card (Visa · Mastercard · Amex · UnionPay) | card | global | cardholder name, number (13–19 digits, **Luhn**), expiry MM/YY not past, CVV 3–4 digits | `SD-CARD-…` |
| 2 | Apple Pay | wallet | global | — | `SD-APAY-…` |
| 3 | Google Pay | wallet | global | — | `SD-GPAY-…` |
| 4 | PayPal | wallet | global | e-mail | `SD-PP-…` |
| 5 | M-Pesa | mobile money | KE, TZ, MZ, CD, GH, EG, LS | phone: 9–15 digits after removing spaces/dashes and a leading `+` (e.g. `2547XXXXXXXX`); last 3 digits stored | `SD-MPESA-…` |
| 6 | MTN MoMo | mobile money | GH, UG, RW, CM, CI, ZM, NG, ZA, ET, GN, BJ, LR | phone | `SD-MOMO-…` |
| 7 | Airtel Money | mobile money | KE, TZ, UG, RW, ZM, NG, MW, MG, CD, NE, TD, GA, CG | phone | `SD-AIRTEL-…` |
| 8 | Orange Money | mobile money | SN, CI, CM, ML, BF, GN, MG, NE, TD, SL, LR, BW | phone | `SD-ORANGE-…` |
| 9 | SEPA bank transfer | bank | 30 EEA + CH countries | account holder name, IBAN pattern, last 4 digits stored | `SD-SEPA-…` |
| 10 | iDEAL | bank | NL | bank chosen from `IDEAL_BANKS` (10 banks) | `SD-IDEAL-…` |
| 11 | Bancontact | bank | BE | — | `SD-BANCO-…` |
| 12 | BLIK | bank | PL | — | `SD-BLIK-…` |
| 13 | Klarna | local | SE, NO, DK, FI, DE, NL, AT, BE, ES, IT, PL, GB, US, AU | e-mail | `SD-KLARNA-…` |
| 14 | UPI | local | IN | UPI ID `name@bank`, masked VPA stored | `SD-UPI-…` |
| 15 | Alipay | local | CN, HK, MO | optional wallet account (phone/e-mail, masked) | `SD-ALIPAY-…` |
| 16 | WeChat Pay | local | CN | optional wallet account | `SD-WECHAT-…` |
| 17 | PayNow | local | SG | 8-digit Singapore mobile number | `SD-PAYNOW-…` |
| 18 | Pix | local | BR | Pix key (CPF/CNPJ, e-mail, phone or random), last 4 stored | `SD-PIX-…` |
| 19 | Boleto Bancário | local | BR | — (voucher pending) | `SD-BOLETO-…` |
| 20 | Mercado Pago | local | AR, BR, MX, CL, CO, PE, UY | e-mail | `SD-MPAGO-…` |
| 21 | mada | card | SA | cardholder, number (Luhn), expiry, CVV | `SD-MADA-…` |
| 22 | Fawry | local | EG | phone | `SD-FAWRY-…` |

(The exact country lists are in `PAYMENT_GATEWAYS`; the table above is a summary.)

**Safety rules:** the raw card number, CVV, IBAN, UPI ID, phone or e-mail is **never stored**. `validatePayment` keeps only a masked label (`Visa •••• 4242`, `M-Pesa ••• 482`, `SEPA •••• 3000`, `UPI • ab•••@bank`), small `details` fragments (last 3–4 digits where needed for support) and a random reference. Cancelling refunds with an `RF-…` reference and sets `payments.status = 'refunded'`.

**Sandbox notice:** no external gateway is called and no money moves. The confirmation screen and the receipt carry a sandbox notice. A live integration would replace `validatePayment()` with provider calls and a webhook handler; nothing else in the booking flow would change.

---

## 6. Local time and distances

- Cities carry an IANA time zone; `serializeProperty` exposes the stay's time zone and `LocalTime.vue` shows the local time at the property (unit test *"local time zones: cities carry IANA time zones and listings expose their stay time zone"*).
- `server/src/intl/landmarks.js` holds 112 seeded landmarks (`landmarks` table: 28 airports, 20 city centres, 64 tourist attractions) and `distancesForProperty(db, property)` returns Haversine distances + `travelEstimate(km)`; `GET /api/properties/:id` returns `distances` and the property page lists them.

---

## 7. Summary of gaps and next steps

| Area | Status | Next step |
| --- | --- | --- |
| Dictionary completeness | 231/231 keys in 4 locales, mechanically verified | Professional linguistic review of fr / sw / ar |
| Screen coverage | Primary booking flow translated; secondary screens partly English (R7.5 PARTIAL) | Wrap remaining strings in `t()` and add keys |
| Display currency | Applied on main screens; some secondary tables CNY-only (R7.6 PARTIAL) | Use `moneyDisplay()` / `moneyPair()` in partner and admin tables |
| FX rates | Bundled indicative snapshot (2026-12-23) | Licensed live feed with scheduled refresh |
| Payment methods | 22 sandbox adapters | Real PSP integrations and webhooks |
| Tax rules | 54 indicative rules + 20 notes | Verified per-country tax tables with effective dates |
| Time zones / landmarks / address formats | Bundled, no network | Periodic refresh script (same pattern as `geo:update`) |
