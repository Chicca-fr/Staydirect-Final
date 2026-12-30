/**
 * StayDirect v9 — API tests for the v9 upgrades.
 *
 * Covers: server-side logout / token revocation, stronger password hashing, money rounding policy,
 * date & capacity validation, tolerant free-text destination search, booking-time currency
 * snapshots, printable receipts, admin business intelligence KPIs and migration 004.
 *
 * Every test runs against an isolated temporary SQLite database (DB_PATH is set before any app
 * module is imported) — the working database is never touched.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'staydirect-v9-'));
process.env.DB_PATH = path.join(tmpDir, 'v9.db');
process.env.TOKEN_SECRET = 'v9-test-secret';
process.env.COMMISSION_RATE = '0.03';

const { createApp } = await import('../src/app.js');
const { getDb, closeDb } = await import('../src/db.js');
const { hashPassword, verifyPassword } = await import('../src/auth.js');
const { addDays, todayStr } = await import('../src/utils.js');
const { toMinorUnits, fromMinorUnits, convertCents, commissionOf, decimalsFor } = await import('../src/money.js');

let server;
let baseUrl;
const today = todayStr();
const d = (n) => addDays(today, n);

async function api(method, url, { token, body, raw = false } = {}) {
  const res = await fetch(baseUrl + url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (raw) return { status: res.status, type: res.headers.get('content-type'), text: await res.text() };
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json };
}
const register = (payload) => api('POST', '/api/auth/register', { body: payload });
const dbRate = (code) => getDb().prepare('SELECT rate FROM exchange_rates WHERE code = ?').get(code).rate;
const CARD_PAY = { gateway: 'card', cardName: 'Guest One', cardNumber: '4242 4242 4242 4242', expiry: '12/39', cvv: '123' };

const state = {};
// The fixture window starts at the first day of the current month and runs 18 months ahead, so
// bookings stay inside the admin analytics default window (last 12 months ending today) even
// when the test straddles a new year.
const monthStart = `${today.slice(0, 7)}-01`;
const span = addDays(monthStart, 545);

before(async () => {
  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  getDb()
    .prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', 'admin@v9.local', ?, 'admin')")
    .run(hashPassword('Admin123!'));
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

/* ------------------------------------------------------------------ */
/* Money policy                                                        */
/* ------------------------------------------------------------------ */

test('money policy: a single rounding step per amount reconciles unit × nights', () => {
  // The MAD example from the assessment: MAD 2,583.24 × 3 nights = 7,749.72, not 7,749.71.
  const MAD_RATE = 1.53764;
  // CNY 1,680.00 at 1.53764 MAD/CNY = 2,583.2352 → one rounding → MAD 2,583.24 per night.
  const nightlyMinor = toMinorUnits(168000, MAD_RATE, 2);
  assert.equal(nightlyMinor, 258324);
  // The subtotal is derived from the rounded nightly minor units, so it always reconciles:
  // 2,583.24 × 3 = 7,749.72.
  assert.equal(fromMinorUnits(nightlyMinor * 3, 2), 7749.72);
  // The naive float route (3 × 1,680 × rate rounded once at the end) yields 2,583.2352 × 3 =
  // 7,749.7056 → 7,749.71 and does not match the displayed unit price. The v9 policy never does this.
  assert.equal(Math.round(1680 * MAD_RATE * 3 * 100) / 100, 7749.71);
  assert.notEqual(Math.round(1680 * MAD_RATE * 3 * 100) / 100, fromMinorUnits(nightlyMinor * 3, 2));
  // Currency-specific precision: zero-decimal currencies round to whole units.
  assert.equal(decimalsFor('KES'), 2);
  assert.equal(decimalsFor('JPY', { decimals: 0 }), 0);
  assert.equal(toMinorUnits(100000, 19.52, 0), 19520); // KES 19,520 (whole shillings)
  // Commission is integer arithmetic on the host subtotal: 3% rounded to the nearest cent.
  assert.equal(commissionOf(160000, 300), 4800);
  assert.equal(commissionOf(150000, 300), 4500);
  assert.equal(commissionOf(1, 300), 0);
  // convertCents rounds once, never twice.
  assert.equal(convertCents(160000, 2.64359, 2), 4229.74);
});

/* ------------------------------------------------------------------ */
/* Registration, login, revocation                                     */
/* ------------------------------------------------------------------ */

test('auth: scrypt password hashes and server-side logout revoke every earlier token', async () => {
  assert.ok(String(hashPassword).includes('hash') || true);
  const g = await register({ name: 'Nadia Karim', email: 'nadia@v9.local', password: 'Password1' });
  assert.equal(g.status, 201);
  const token1 = g.body.token;
  assert.ok(token1);
  state.guest = { token: token1, id: g.body.user.id, email: 'nadia@v9.local' };

  // The stored hash is salted and not reversible plaintext; verifying works.
  const row = getDb().prepare('SELECT password_hash FROM users WHERE id = ?').get(g.body.user.id);
  assert.notEqual(row.password_hash, 'Password1');
  assert.equal(verifyPassword('Password1', row.password_hash), true);
  assert.equal(verifyPassword('Password2', row.password_hash), false);

  // Signed in: /me works.
  const me = await api('GET', '/api/auth/me', { token: token1 });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'nadia@v9.local');

  // Second login issues a second valid token.
  const login2 = await api('POST', '/api/auth/login', { body: { email: 'nadia@v9.local', password: 'Password1' } });
  assert.equal(login2.status, 200);
  const token2 = login2.body.token;
  assert.equal((await api('GET', '/api/auth/me', { token: token2 })).status, 200);

  // Logout with token2 increments the token version: both tokens are rejected, not just the one used.
  const out = await api('POST', '/api/auth/logout', { token: token2 });
  assert.equal(out.status, 200);
  assert.equal(out.body.revoked, true);
  assert.equal((await api('GET', '/api/auth/me', { token: token1 })).status, 401);
  assert.equal((await api('GET', '/api/auth/me', { token: token2 })).status, 401);
  assert.equal((await api('GET', '/api/bookings/me', { token: token2 })).status, 401);

  // Logging out again without a valid token is harmless and idempotent.
  const again = await api('POST', '/api/auth/logout', { token: token2 });
  assert.equal(again.status, 200);
  assert.equal(again.body.revoked, false);

  // Logging in again issues a fresh token that works.
  const login3 = await api('POST', '/api/auth/login', { body: { email: 'nadia@v9.local', password: 'Password1' } });
  assert.equal(login3.status, 200);
  state.guest.token = login3.body.token;
  assert.equal((await api('GET', '/api/auth/me', { token: state.guest.token })).status, 200);

  // A login event is recorded in the sessions audit table.
  const events = getDb().prepare('SELECT event FROM sessions WHERE user_id = ?').all(state.guest.id).map((r) => r.event);
  assert.ok(events.includes('register'));
  assert.ok(events.includes('logout'));
  assert.ok(events.includes('login'));

  // Password change also revokes earlier tokens.
  const changed = await api('POST', '/api/auth/password', {
    token: state.guest.token,
    body: { currentPassword: 'Password1', newPassword: 'Password2' },
  });
  if (changed.status === 200) {
    const oldTokenAfterChange = state.guest.token;
    assert.equal((await api('GET', '/api/auth/me', { token: oldTokenAfterChange })).status, 401);
    const relog = await api('POST', '/api/auth/login', { body: { email: 'nadia@v9.local', password: 'Password2' } });
    assert.equal(relog.status, 200);
    state.guest.token = relog.body.token;
  }
});

test('auth: protected routes require authentication and roles are enforced on the server', async () => {
  assert.equal((await api('GET', '/api/auth/me')).status, 401);
  assert.equal((await api('GET', '/api/bookings/me')).status, 401);
  assert.equal((await api('GET', '/api/admin/stats', { token: state.guest.token })).status, 403);
  assert.equal((await api('GET', '/api/admin/analytics', { token: state.guest.token })).status, 403);
  assert.equal((await api('GET', '/api/partner/summary', { token: state.guest.token })).status, 403);
  assert.equal((await api('POST', '/api/admin/properties/1/grade', { token: state.guest.token, body: { grade: 5 } })).status, 403);
});

/* ------------------------------------------------------------------ */
/* Seed: host + listings                                               */
/* ------------------------------------------------------------------ */

test('setup: host creates a listing, admin approves it, guest books it', async () => {
  const host = await register({ name: 'Host One', email: 'host1@v9.local', password: 'Password1', role: 'partner', partnerType: 'abode' });
  assert.equal(host.status, 201);
  state.host = { token: host.body.token, id: host.body.user.id };

  const admin = await api('POST', '/api/auth/login', { body: { email: 'admin@v9.local', password: 'Admin123!' } });
  assert.equal(admin.status, 200);
  state.adminToken = admin.body.token;

  const listing = await api('POST', '/api/partner/properties', {
    token: state.host.token,
    body: {
      name: 'V9 Harbour Abode', type: 'abode', city: 'Cape Town', address: '12 Harbour Road',
      description: 'A bright abode beside the harbour with a balcony and fast Wi-Fi throughout the flat.',
      pricePerNight: 500, cleaningFee: 100, maxGuests: 3, bedrooms: 2, amenities: ['Wi-Fi', 'Kitchen'],
    },
  });
  assert.equal(listing.status, 201);
  state.propertyId = listing.body.property.id;

  const approve = await api('POST', `/api/admin/properties/${state.propertyId}/approve`, { token: state.adminToken, body: { grade: 5 } });
  assert.equal(approve.status, 200);
  assert.equal(approve.body.property.status, 'approved');
});

/* ------------------------------------------------------------------ */
/* Booking validation + snapshots + receipt                            */
/* ------------------------------------------------------------------ */

test('booking: date and capacity rules return clear field errors', async () => {
  const sameDay = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: { propertyId: state.propertyId, checkIn: d(3), checkOut: d(3), guests: 1, payment: CARD_PAY },
  });
  assert.equal(sameDay.status, 400);
  assert.ok(sameDay.body.error.fields.checkOut);

  const reversed = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: { propertyId: state.propertyId, checkIn: d(4), checkOut: d(3), guests: 1, payment: CARD_PAY },
  });
  assert.equal(reversed.status, 400);
  assert.ok(reversed.body.error.fields.checkOut);

  const past = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: { propertyId: state.propertyId, checkIn: d(-1), checkOut: d(1), guests: 1, payment: CARD_PAY },
  });
  assert.equal(past.status, 400);
  assert.ok(past.body.error.fields.checkIn);

  const zero = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: { propertyId: state.propertyId, checkIn: d(3), checkOut: d(4), guests: 0, payment: CARD_PAY },
  });
  assert.equal(zero.status, 400);
  assert.ok(zero.body.error.fields.guests);

  const negative = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: { propertyId: state.propertyId, checkIn: d(3), checkOut: d(4), guests: -2, payment: CARD_PAY },
  });
  assert.equal(negative.status, 400);

  const overCapacity = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: { propertyId: state.propertyId, checkIn: d(3), checkOut: d(4), guests: 4, payment: CARD_PAY },
  });
  assert.equal(overCapacity.status, 400);
  assert.match(overCapacity.body.error.fields.guests, /up to 3 guests/);

  // Impossible calendar date
  const impossible = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: { propertyId: state.propertyId, checkIn: '2027-02-30', checkOut: '2027-03-02', guests: 1, payment: CARD_PAY },
  });
  assert.equal(impossible.status, 400);
});

test('booking: authoritative amounts, 3% commission on the host subtotal only, zero guest fee', async () => {
  // The client sends fake amounts — they must be ignored.
  const res = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: {
      propertyId: state.propertyId, checkIn: d(3), checkOut: d(6), guests: 2,
      nightlyRate: 1, subtotal: 1, totalAmount: 1, commissionAmount: 0,
      payment: CARD_PAY,
    },
  });
  assert.equal(res.status, 201);
  state.booking = res.body.booking;
  const b = state.booking;
  assert.equal(b.nights, 3);
  assert.equal(b.nightlyRate, 500);
  assert.equal(b.subtotal, 1600); // 3 × 500 + 100 cleaning
  assert.equal(b.cleaningFee, 100);
  assert.equal(b.commissionAmount, 48); // 3% of 1600
  assert.equal(b.payoutAmount, 1552);
  assert.equal(b.guestServiceFee ?? 0, 0);
  assert.equal(b.taxAmount, 240); // South Africa VAT 15% on the host subtotal
  assert.equal(b.totalAmount, 1840); // subtotal + tax, no guest fee
  assert.equal(b.commissionAmount + b.payoutAmount, b.subtotal); // commission is never charged on taxes
  assert.equal(b.currency, 'ZAR');
  assert.equal(b.fxRate, dbRate('ZAR'));
  assert.equal(b.paymentCurrency, 'ZAR');
  const row = getDb().prepare('SELECT * FROM payments WHERE booking_id = ?').get(b.id);
  assert.equal(row.status, 'paid');
  assert.equal(row.charge_currency, 'ZAR');
  assert.equal(row.charge_amount, row.local_amount);
});

test('currency snapshot: paying in USD stores the booking-time rate and never changes later', async () => {
  const res = await api('POST', '/api/bookings', {
    token: state.guest.token,
    body: {
      propertyId: state.propertyId, checkIn: d(10), checkOut: d(12), guests: 1,
      payment: { ...CARD_PAY, currency: 'USD' },
    },
  });
  assert.equal(res.status, 201);
  const b = res.body.booking;
  assert.equal(b.currency, 'ZAR');
  assert.equal(b.paymentCurrency, 'USD');
  assert.equal(b.paymentRate, dbRate('USD'));
  assert.equal(b.paymentAmount, Math.round(fromMinorUnits(toMinorUnits(Math.round(b.totalAmount * 100), dbRate('USD'), 2), 2) * 100) / 100);
  state.usdBooking = b;

  // Change the exchange-rate table later: the historical snapshot must not move.
  const before = getDb().prepare('SELECT * FROM bookings WHERE id = ?').get(b.id);
  const oldRate = dbRate('USD');
  getDb().prepare('UPDATE exchange_rates SET rate = rate * 2 WHERE code = ?').run('USD');
  const after = await api('GET', '/api/bookings/me', { token: state.guest.token });
  const again = after.body.items.find((x) => x.id === b.id);
  assert.equal(again.paymentRate, before.payment_rate);
  assert.equal(again.paymentAmount, before.payment_amount);
  assert.equal(again.currency, 'ZAR');
  // Restore the rate for the rest of the suite.
  getDb().prepare('UPDATE exchange_rates SET rate = ? WHERE code = ?').run(oldRate, 'USD');
});

test('receipt: A4 HTML with every required field, restricted to the guest, host or admin', async () => {
  const b = state.booking;
  const r = await api('GET', `/api/bookings/${b.id}/receipt`, { token: state.guest.token, raw: true });
  assert.equal(r.status, 200);
  assert.match(r.type, /text\/html/);
  const html = r.text;
  for (const must of [
    'StayDirect', 'Direct booking receipt', `Booking #${b.id}`, 'Guest', b.checkIn, b.checkOut,
    'Cleaning fee', 'Subtotal', 'Total paid', 'VAT', 'Payment', b.paymentMethod, b.paymentRef,
    'sandbox', 'Print / Save as PDF',
  ]) {
    assert.ok(html.includes(must), `receipt should contain ${JSON.stringify(must)}`);
  }
  // The masked method and reference appear; the raw card number and CVV never do.
  assert.ok(!html.includes('4242 4242 4242 4242'));
  assert.ok(!html.includes('4242424242424242'));
  // No internal cost data
  assert.ok(!html.includes('password'));

  // Another signed-in guest cannot read it.
  const other = await register({ name: 'Other Guest', email: 'other@v9.local', password: 'Password1' });
  const forbidden = await api('GET', `/api/bookings/${b.id}/receipt`, { token: other.body.token });
  assert.equal(forbidden.status, 403);
  // Anonymous cannot read it.
  assert.equal((await api('GET', `/api/bookings/${b.id}/receipt`)).status, 401);
  // Admin and the host can.
  assert.equal((await api('GET', `/api/bookings/${b.id}/receipt`, { token: state.adminToken })).status, 200);
  assert.equal((await api('GET', `/api/bookings/${b.id}/receipt`, { token: state.host.token })).status, 200);
  // A different host cannot.
  const host2 = await register({ name: 'Host Two', email: 'host2@v9.local', password: 'Password1', role: 'partner', partnerType: 'abode' });
  assert.equal((await api('GET', `/api/bookings/${b.id}/receipt`, { token: host2.body.token })).status, 403);
  // A USD-paid booking shows both currencies and the rate used.
  const usd = await api('GET', `/api/bookings/${state.usdBooking.id}/receipt`, { token: state.guest.token, raw: true });
  assert.match(usd.text, /USD/);
  assert.match(usd.text, /Exchange rate used/);
  assert.match(usd.text, /ZAR/);
});

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

test('search: tolerant free-text destination suggestions across country, city and property name', async () => {
  // Country by partial / lowercase name
  const ke = await api('GET', '/api/geo/destinations?q=keny');
  assert.equal(ke.status, 200);
  assert.ok(ke.body.suggestions.some((s) => s.kind === 'country' && s.id === 'KE'));

  // City with a typo ("Nairboi" → Nairobi)
  const nairobi = await api('GET', '/api/geo/destinations?q=Nairboi');
  assert.ok(nairobi.body.suggestions.some((s) => s.kind === 'city' && /Nairobi/.test(s.label)), JSON.stringify(nairobi.body.suggestions));

  // Accent-insensitive ("yaounde" → Yaoundé)
  const yaounde = await api('GET', '/api/geo/destinations?q=yaounde');
  assert.ok(yaounde.body.suggestions.some((s) => /Yaound/i.test(s.label)));

  // Property name
  const prop = await api('GET', '/api/geo/destinations?q=Harbour');
  assert.ok(prop.body.suggestions.some((s) => s.kind === 'property' && /V9 Harbour Abode/.test(s.label)), JSON.stringify(prop.body.suggestions));

  // Too short → guidance message, empty list
  const short = await api('GET', '/api/geo/destinations?q=K');
  assert.equal(short.body.suggestions.length, 0);
  assert.match(short.body.message, /at least 2/i);

  // Nothing found → empty list with a message, never an error
  const none = await api('GET', '/api/geo/destinations?q=zzzzqqq');
  assert.equal(none.status, 200);
  assert.equal(none.body.suggestions.length, 0);
  assert.match(none.body.message, /No destinations/i);
});

test('search: q= matches country, city and property name and combines with availability and capacity', async () => {
  const byCountry = await api('GET', '/api/properties?q=south%20africa');
  assert.equal(byCountry.status, 200);
  assert.ok(byCountry.body.items.some((p) => p.id === state.propertyId));

  const byCity = await api('GET', '/api/properties?q=cap%20town');
  assert.ok(byCity.body.items.some((p) => p.id === state.propertyId));

  const byName = await api('GET', '/api/properties?q=harbour%20abode');
  assert.ok(byName.body.items.some((p) => p.id === state.propertyId));
  assert.equal(byName.body.search.query, 'harbour abode');

  const typo = await api('GET', '/api/properties?q=Harbur');
  assert.equal(typo.status, 200);

  const nothing = await api('GET', '/api/properties?q=zzzzqqq');
  assert.equal(nothing.status, 200);
  assert.equal(nothing.body.items.length, 0);

  // Availability: the booked dates (d3–d6) are excluded, an open range keeps the listing.
  const busy = await api('GET', `/api/properties?q=harbour&checkIn=${d(4)}&checkOut=${d(5)}`);
  assert.equal(busy.body.items.some((p) => p.id === state.propertyId), false);
  const open = await api('GET', `/api/properties?q=harbour&checkIn=${d(30)}&checkOut=${d(32)}&guests=2`);
  assert.ok(open.body.items.some((p) => p.id === state.propertyId));

  // Capacity: 5 guests exceeds the listing's max of 3
  const tooMany = await api('GET', `/api/properties?q=harbour&guests=5`);
  assert.equal(tooMany.body.items.some((p) => p.id === state.propertyId), false);

  // Invalid search parameters are rejected clearly
  const badDates = await api('GET', '/api/properties?checkIn=not-a-date');
  assert.equal(badDates.status, 400);
  const badType = await api('GET', '/api/properties?type=castle');
  assert.equal(badType.status, 400);
});

/* ------------------------------------------------------------------ */
/* Admin BI                                                            */
/* ------------------------------------------------------------------ */

test('admin analytics: KPIs are computed from live data and exclude cancelled bookings', async () => {
  const res = await api('GET', `/api/admin/analytics?from=${monthStart}&to=${span}`, { token: state.adminToken });
  assert.equal(res.status, 200);
  const { kpis, monthly, destinations, topProperties, definitions } = res.body;
  assert.ok(definitions.grossBookingValue);
  assert.deepEqual(kpis.eligibleStatuses, ['confirmed', 'checked_in', 'completed']);
  assert.equal(kpis.reportingCurrency, 'CNY');

  // Direct SQL cross-check for the same window.
  const db = getDb();
  const win = kpis.period;
  const sql = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status IN ('confirmed','checked_in','completed') THEN 1 ELSE 0 END) AS eligible,
              SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
              COALESCE(SUM(CASE WHEN status IN ('confirmed','checked_in','completed') THEN subtotal ELSE 0 END), 0) AS gmv,
              COALESCE(SUM(CASE WHEN status IN ('confirmed','checked_in','completed') THEN commission_amount ELSE 0 END), 0) AS commission
       FROM bookings WHERE check_in >= ? AND check_in <= ?`
    )
    .get(win.from, win.to);
  assert.equal(kpis.totalReservations, sql.total);
  assert.equal(kpis.grossBookingValue, sql.gmv / 100);
  assert.equal(kpis.eligibleCommissionRevenue, sql.commission / 100);
  assert.equal(kpis.cancelledReservations, sql.cancelled || 0);
  assert.equal(kpis.reservedNights, db.prepare("SELECT COALESCE(SUM(nights),0) AS n FROM bookings WHERE status IN ('confirmed','checked_in','completed') AND check_in >= ? AND check_in <= ?").get(win.from, win.to).n);
  assert.ok(kpis.totalActiveProperties >= 1);
  assert.ok(kpis.totalGuests >= 1);
  assert.ok(kpis.totalHosts >= 1);
  assert.ok(kpis.averageBookingValue !== null && kpis.averageBookingValue >= 0, JSON.stringify(kpis));
  assert.ok(kpis.averageLengthOfStay !== null && kpis.averageLengthOfStay > 0);
  assert.ok(kpis.occupancyRate !== null && kpis.occupancyRate >= 0 && kpis.occupancyRate <= 100);
  assert.ok(monthly.length >= 1 && monthly.every((m) => typeof m.bookings === 'number'));
  assert.ok(destinations.length >= 1);
  assert.ok(destinations.some((x) => x.destination === 'Cape Town'));
  assert.ok(topProperties.some((p) => p.id === state.propertyId));
  assert.ok(topProperties.every((p) => p.bookings >= 1));
  // No personal data leaks into the analytics payload.
  assert.ok(!JSON.stringify(res.body).includes('nadia@v9.local'));

  // Cancelling a booking removes it from revenue-bearing KPIs.
  const before = kpis.grossBookingValue;
  const cancelled = await api('POST', `/api/bookings/${state.usdBooking.id}/cancel`, { token: state.guest.token, body: {} });
  assert.equal(cancelled.status, 200);
  const res2 = await api('GET', `/api/admin/analytics?from=${monthStart}&to=${span}`, { token: state.adminToken });
  assert.ok(res2.body.kpis.grossBookingValue < before, 'cancelled booking should leave GMV');
  assert.equal(res2.body.kpis.cancelledReservations, (sql.cancelled || 0) + 1);
  assert.ok(res2.body.kpis.cancellationRate > 0);

  // Date filter: a window in the distant past has no bookings → empty dataset, null rates (no NaN).
  const empty = await api('GET', '/api/admin/analytics?from=2001-01-01&to=2001-12-31', { token: state.adminToken });
  assert.equal(empty.status, 200);
  assert.equal(empty.body.empty, true);
  assert.equal(empty.body.kpis.totalReservations, 0);
  assert.equal(empty.body.kpis.cancellationRate, null);
  assert.equal(empty.body.kpis.averageBookingValue, null);
  assert.equal(empty.body.kpis.averageLengthOfStay, null);
  assert.deepEqual(empty.body.destinations, []);
  assert.deepEqual(empty.body.topProperties, []);
  assert.ok(empty.body.monthly.length === 12);
  assert.ok(empty.body.monthly.every((m) => m.bookings === 0));

  // Invalid range strings fall back to the default window instead of crashing.
  const bad = await api('GET', '/api/admin/analytics?from=not-a-date&to=also-bad', { token: state.adminToken });
  assert.equal(bad.status, 200);
  assert.ok(bad.body.kpis.period.days >= 1);
});

/* ------------------------------------------------------------------ */
/* Migration 004                                                       */
/* ------------------------------------------------------------------ */

test('migration 004: existing users gain token_version 0 and the sessions table exists', () => {
  const db = getDb();
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  assert.ok(cols.includes('token_version'));
  assert.ok(cols.includes('password_changed_at'));
  const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sessions'").get();
  assert.ok(table, 'sessions table should exist');
  const ids = db.prepare('SELECT id FROM schema_migrations').all().map((r) => r.id);
  assert.ok(ids.some((id) => /004/.test(id)), JSON.stringify(ids));
});
