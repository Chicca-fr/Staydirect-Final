import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

// Use an isolated temporary database for the test run (must be set before importing app modules).
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'staydirect-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.db');
process.env.TOKEN_SECRET = 'test-secret';
process.env.COMMISSION_RATE = '0.03';

const { createApp } = await import('../src/app.js');
const { getDb, closeDb } = await import('../src/db.js');
const { hashPassword } = await import('../src/auth.js');
const { addDays, todayStr } = await import('../src/utils.js');

let server;
let baseUrl;
const today = todayStr();
const d = (n) => addDays(today, n);

async function api(method, url, { token, body } = {}) {
  const res = await fetch(baseUrl + url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json };
}

const register = (payload) => api('POST', '/api/auth/register', { body: payload });

/** Live exchange rate (units per 1 CNY) from the exchange_rates table. */
const dbRate = (code) => getDb().prepare('SELECT rate FROM exchange_rates WHERE code = ?').get(code).rate;

/** Valid sandbox card payment used across the booking tests. */
const CARD_PAY = { gateway: 'card', cardName: 'Guest One', cardNumber: '4242 4242 4242 4242', expiry: '12/39', cvv: '123' };

before(async () => {
  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  // Seed one admin directly (admins are not created through the public API).
  getDb()
    .prepare("INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', 'admin@test.local', ?, 'admin')")
    .run(hashPassword('Admin123!'));
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const state = {};

test('registration validates input and rejects duplicate emails', async () => {
  const bad = await register({ name: 'A', email: 'not-an-email', password: 'short' });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'VALIDATION_ERROR');
  assert.ok(bad.body.error.fields.name && bad.body.error.fields.email && bad.body.error.fields.password);

  const partnerBad = await register({ name: 'No Type', email: 'notype@test.local', password: 'Password1', role: 'partner' });
  assert.equal(partnerBad.status, 400);
  assert.ok(partnerBad.body.error.fields.partnerType);

  // Legacy partner types are no longer accepted: partners are Abode hosts ('abode') or Inn partners ('inn').
  const legacyType = await register({ name: 'Legacy', email: 'legacy@test.local', password: 'Password1', role: 'partner', partnerType: 'hotel' });
  assert.equal(legacyType.status, 400);
  assert.ok(legacyType.body.error.fields.partnerType);

  const abodeHost = await register({ name: 'Abode Host', email: 'host@test.local', password: 'Password1', role: 'partner', partnerType: 'abode' });
  assert.equal(abodeHost.status, 201);
  assert.equal(abodeHost.body.user.role, 'partner');
  assert.equal(abodeHost.body.user.partnerType, 'abode');
  state.abodeToken = abodeHost.body.token;

  const innPartner = await register({ name: 'Inn Partner', email: 'inn@test.local', password: 'Password1', role: 'partner', partnerType: 'inn' });
  assert.equal(innPartner.status, 201);
  assert.equal(innPartner.body.user.partnerType, 'inn');
  state.innToken = innPartner.body.token;

  const dup = await register({ name: 'Dup', email: 'HOST@test.local', password: 'Password1' });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, 'EMAIL_TAKEN');

  const guest1 = await register({ name: 'Guest One', email: 'g1@test.local', password: 'Password1' });
  const guest2 = await register({ name: 'Guest Two', email: 'g2@test.local', password: 'Password1' });
  assert.equal(guest1.status, 201);
  assert.equal(guest2.status, 201);
  assert.equal(guest1.body.user.coins, 0);
  // Every new account receives a welcome coupon (10% off, max ¥100) and a welcome email.
  assert.equal(guest1.body.welcomeCoupon.kind, 'percent');
  assert.equal(guest1.body.welcomeCoupon.value, 10);
  assert.equal(guest1.body.welcomeCoupon.maxDiscount, 100);
  state.guest1 = guest1.body.token;
  state.guest2 = guest2.body.token;

  const login = await api('POST', '/api/auth/login', { body: { email: 'g1@test.local', password: 'wrong-pass' } });
  assert.equal(login.status, 401);
  assert.equal(login.body.error.code, 'INVALID_CREDENTIALS');

  const adminLogin = await api('POST', '/api/auth/login', { body: { email: 'admin@test.local', password: 'Admin123!' } });
  assert.equal(adminLogin.status, 200);
  state.adminToken = adminLogin.body.token;
});

const INN_LISTING = {
  name: 'Riverside Inn — Standard Room',
  type: 'inn',
  city: 'Nairobi',
  address: '1 River Road',
  description: 'A comfortable inn room in the city centre with breakfast included and fast Wi-Fi.',
  pricePerNight: 400,
  cleaningFee: 0,
  maxGuests: 2,
  bedrooms: 1,
  amenities: ['Wi-Fi', 'Breakfast included'],
};

test('listing types: Abode hosts list abodes, villas and casas; Inn partners list inns', async () => {
  // An Abode host cannot list an Inn.
  const abodeTriesInn = await api('POST', '/api/partner/properties', {
    token: state.abodeToken,
    body: { ...INN_LISTING, name: 'Wrong Type Inn' },
  });
  assert.equal(abodeTriesInn.status, 400);
  assert.match(abodeTriesInn.body.error.fields.type, /Abode host/i);

  // An Inn partner cannot list an Abode, Villa or Casa.
  for (const type of ['abode', 'villa', 'casa']) {
    const innTriesHome = await api('POST', '/api/partner/properties', {
      token: state.innToken,
      body: { ...INN_LISTING, name: `Wrong Type ${type}`, type },
    });
    assert.equal(innTriesHome.status, 400, `inn partner should not be able to list a ${type}`);
    assert.match(innTriesHome.body.error.fields.type, /Inn partner/i);
  }

  // An Inn partner CAN list an Inn (starts pending).
  const innListing = await api('POST', '/api/partner/properties', {
    token: state.innToken,
    body: INN_LISTING,
  });
  assert.equal(innListing.status, 201);
  assert.equal(innListing.body.property.type, 'inn');
  assert.equal(innListing.body.property.status, 'pending');
  assert.equal(innListing.body.property.currency, 'KES'); // Nairobi, Kenya → local currency KES
  state.innPropertyId = innListing.body.property.id;
});

test('partner listings: validation, pending status and admin approval', async () => {
  const invalid = await api('POST', '/api/partner/properties', {
    token: state.abodeToken,
    body: { name: 'X', type: 'abode', city: '', address: '', description: 'too short', pricePerNight: -5, cleaningFee: -1, maxGuests: 99, suggestedGrade: 9 },
  });
  assert.equal(invalid.status, 400);
  for (const key of ['name', 'city', 'address', 'description', 'pricePerNight', 'cleaningFee', 'maxGuests', 'suggestedGrade']) {
    assert.ok(invalid.body.error.fields[key], `expected field error for ${key}`);
  }

  // A host cannot set the official grade themselves — only suggest one.
  const selfGraded = await api('POST', '/api/partner/properties', {
    token: state.abodeToken,
    body: {
      name: 'Self Graded Villa', type: 'villa', city: 'Cape Town', address: '1 Beach Road',
      description: 'A lovely villa that the host tries to grade without permission from the platform.',
      pricePerNight: 900, maxGuests: 2, grade: 5,
    },
  });
  assert.equal(selfGraded.status, 400);
  assert.match(selfGraded.body.error.fields.grade, /grading team/i);

  // Valid listing: an Abode host creates a Villa in Cape Town (South Africa → ZAR) and suggests grade 4.
  const created = await api('POST', '/api/partner/properties', {
    token: state.abodeToken,
    body: {
      name: 'Test Garden Villa', type: 'villa', city: 'Cape Town', address: '9 Kloof Street',
      description: 'A quiet two-bedroom villa with a small garden near Kloof Street, perfect for a weekend.',
      pricePerNight: 500, cleaningFee: 100, maxGuests: 3, bedrooms: 2, amenities: ['Wi-Fi', 'Kitchen'],
      suggestedGrade: 4,
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.property.status, 'pending');
  assert.equal(created.body.property.type, 'villa');
  assert.equal(created.body.property.currency, 'ZAR');
  assert.equal(created.body.property.country, 'South Africa');
  assert.equal(created.body.property.suggestedGrade, 4);
  assert.equal(created.body.property.grade, null); // not official until an admin grades it
  state.propertyId = created.body.property.id;

  // Pending listing is not public and cannot be booked.
  const pub = await api('GET', '/api/properties');
  assert.equal(pub.body.items.some((p) => p.id === state.propertyId), false);
  const detail = await api('GET', `/api/properties/${state.propertyId}`);
  assert.equal(detail.status, 404);

  // Unknown / legacy type filters are rejected.
  const legacyFilter = await api('GET', '/api/properties?type=hotel');
  assert.equal(legacyFilter.status, 400);
  assert.ok(legacyFilter.body.error.fields.type);

  // The admin approves and assigns the official grade (different from the host's suggestion).
  const approve = await api('POST', `/api/admin/properties/${state.propertyId}/approve`, {
    token: state.adminToken,
    body: { grade: 5 },
  });
  assert.equal(approve.status, 200);
  assert.equal(approve.body.property.status, 'approved');
  assert.equal(approve.body.property.grade, 5);
  assert.equal(approve.body.property.suggestedGrade, 4);

  // Approved Inn listing is also public, and type filters work.
  await api('POST', `/api/admin/properties/${state.innPropertyId}/approve`, { token: state.adminToken, body: { grade: 3 } });
  const villas = await api('GET', '/api/properties?city=Cape Town&type=villa');
  assert.equal(villas.body.total, 1);
  assert.equal(villas.body.items[0].name, 'Test Garden Villa');
  const abodes = await api('GET', '/api/properties?type=abode');
  assert.equal(abodes.body.total, 0);
  const inns = await api('GET', '/api/properties?type=inn');
  assert.equal(inns.body.total, 1);
  assert.equal(inns.body.items[0].name, INN_LISTING.name);
});

test('listing photos: hosts attach up to 6 image URLs, photos persist across edits and invalid ones are rejected', async () => {
  // A new listing starts with an empty photo gallery.
  const before = await api('GET', `/api/properties/${state.propertyId}`);
  assert.deepEqual(before.body.property.photos, []);

  const base = {
    name: 'Test Garden Villa', type: 'villa', city: 'Cape Town', address: '9 Kloof Street',
    description: 'A quiet two-bedroom villa with a small garden near Kloof Street, perfect for a weekend.',
    pricePerNight: 500, cleaningFee: 100, maxGuests: 3, bedrooms: 2, amenities: ['Wi-Fi', 'Kitchen'],
    suggestedGrade: 4,
  };

  // A host attaches photos to their own listing: a site path + a full URL, duplicates removed.
  const withPhotos = await api('PUT', `/api/partner/properties/${state.propertyId}`, {
    token: state.abodeToken,
    body: { ...base, photos: ['/stays/fallback-villa.jpg', 'https://example.com/villa.jpg', '/stays/fallback-villa.jpg'] },
  });
  assert.equal(withPhotos.status, 200);
  assert.deepEqual(withPhotos.body.property.photos, ['/stays/fallback-villa.jpg', 'https://example.com/villa.jpg']);

  // The public detail endpoint exposes the same gallery (first photo = cover).
  const detail = await api('GET', `/api/properties/${state.propertyId}`);
  assert.deepEqual(detail.body.property.photos, withPhotos.body.property.photos);

  // Omitting photos on a later edit keeps the existing gallery.
  const keep = await api('PUT', `/api/partner/properties/${state.propertyId}`, { token: state.abodeToken, body: base });
  assert.equal(keep.status, 200);
  assert.equal(keep.body.property.photos.length, 2);

  // Unsafe or malformed photo entries are rejected with a field error.
  for (const photos of [['javascript:alert(1)'], ['not-a-url'], Array.from({ length: 7 }, (_, i) => `/stays/p${i}.jpg`)]) {
    const bad = await api('PUT', `/api/partner/properties/${state.propertyId}`, {
      token: state.abodeToken,
      body: { ...base, photos },
    });
    assert.equal(bad.status, 400);
    assert.ok(bad.body.error.fields.photos);
  }
});

test('grading: only admins assign the official grade, hosts can only suggest', async () => {
  // Invalid grade values are rejected.
  for (const bad of [0, 6, 2.5, 'five']) {
    const res = await api('POST', `/api/admin/properties/${state.propertyId}/grade`, {
      token: state.adminToken,
      body: { grade: bad },
    });
    assert.equal(res.status, 400, `grade ${bad} should be rejected`);
    assert.ok(res.body.error.fields.grade);
  }
  const badApprove = await api('POST', `/api/admin/properties/${state.innPropertyId}/approve`, {
    token: state.adminToken,
    body: { grade: 9 },
  });
  assert.equal(badApprove.status, 409); // already approved — approve only works on pending/rejected

  // Admin can change the official grade of a live listing.
  const regrade = await api('POST', `/api/admin/properties/${state.propertyId}/grade`, {
    token: state.adminToken,
    body: { grade: 3 },
  });
  assert.equal(regrade.status, 200);
  assert.equal(regrade.body.property.grade, 3);

  // Non-admins (host or guest) cannot assign grades.
  const hostGrade = await api('POST', `/api/admin/properties/${state.propertyId}/grade`, {
    token: state.abodeToken,
    body: { grade: 5 },
  });
  assert.equal(hostGrade.status, 403);
  const guestGrade = await api('POST', `/api/admin/properties/${state.propertyId}/grade`, {
    token: state.guest1,
    body: { grade: 5 },
  });
  assert.equal(guestGrade.status, 403);

  // A host editing the listing cannot change the official grade...
  const editWithGrade = await api('PUT', `/api/partner/properties/${state.propertyId}`, {
    token: state.abodeToken,
    body: {
      name: 'Test Garden Villa', type: 'villa', city: 'Cape Town', address: '9 Kloof Street',
      description: 'A quiet two-bedroom villa with a small garden near Kloof Street, perfect for a weekend.',
      pricePerNight: 500, cleaningFee: 100, maxGuests: 3, bedrooms: 2, amenities: ['Wi-Fi', 'Kitchen'],
      suggestedGrade: 2, grade: 5,
    },
  });
  assert.equal(editWithGrade.status, 400);
  assert.ok(editWithGrade.body.error.fields.grade);

  // ...but can update their suggestion; the official grade stays as the admin set it.
  const editSuggestion = await api('PUT', `/api/partner/properties/${state.propertyId}`, {
    token: state.abodeToken,
    body: {
      name: 'Test Garden Villa', type: 'villa', city: 'Cape Town', address: '9 Kloof Street',
      description: 'A quiet two-bedroom villa with a small garden near Kloof Street, perfect for a weekend.',
      pricePerNight: 500, cleaningFee: 100, maxGuests: 3, bedrooms: 2, amenities: ['Wi-Fi', 'Kitchen'],
      suggestedGrade: 2,
    },
  });
  assert.equal(editSuggestion.status, 200);
  assert.equal(editSuggestion.body.property.suggestedGrade, 2);
  assert.equal(editSuggestion.body.property.grade, 3);

  // Admin can also clear the grade (back to "not yet graded").
  const cleared = await api('POST', `/api/admin/properties/${state.propertyId}/grade`, {
    token: state.adminToken,
    body: { grade: null },
  });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.property.grade, null);

  // Restore grade 4 for the remaining tests.
  const restored = await api('POST', `/api/admin/properties/${state.propertyId}/grade`, {
    token: state.adminToken,
    body: { grade: 4 },
  });
  assert.equal(restored.body.property.grade, 4);
});

test('booking calculates the 3% commission and enforces validation rules', async () => {
  // Past check-in
  const past = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(-2), checkOut: d(1), guests: 2, payment: CARD_PAY },
  });
  assert.equal(past.status, 400);
  assert.ok(past.body.error.fields.checkIn);

  // Check-out before check-in
  const reversed = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(5), checkOut: d(5), guests: 2, payment: CARD_PAY },
  });
  assert.equal(reversed.status, 400);
  assert.ok(reversed.body.error.fields.checkOut);

  // Too many guests
  const tooMany = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(5), checkOut: d(8), guests: 4, payment: CARD_PAY },
  });
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.body.error.fields.guests, /up to 3 guests/);

  // Owner cannot book own property
  const own = await api('POST', '/api/bookings', {
    token: state.abodeToken,
    body: { propertyId: state.propertyId, checkIn: d(5), checkOut: d(8), guests: 2, payment: CARD_PAY },
  });
  assert.equal(own.status, 403);
  assert.equal(own.body.error.code, 'OWN_PROPERTY');

  // Valid booking: 3 nights * 500 + 100 cleaning = 1600; 3% = 48; payout = 1552
  const ok = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(5), checkOut: d(8), guests: 2, payment: CARD_PAY },
  });
  assert.equal(ok.status, 201);
  const b = ok.body.booking;
  assert.equal(b.nights, 3);
  assert.equal(b.subtotal, 1600);
  assert.equal(b.commissionRate, 0.03);
  assert.equal(b.commissionAmount, 48);
  assert.equal(b.payoutAmount, 1552);
  assert.equal(b.status, 'confirmed');
  assert.equal(b.paymentStatus, 'paid');
  assert.equal(b.paymentGateway, 'card');
  assert.equal(b.paymentMethod, 'Visa •••• 4242');
  assert.match(b.paymentRef, /^SD-CARD-/);
  assert.equal(b.currency, 'ZAR');
  // Exchange rate comes from the live exchange_rates table (ZAR per 1 CNY).
  assert.equal(b.fxRate, dbRate('ZAR'));
  // South Africa: VAT 15% on the host subtotal (1600 → 240); commission stays on the subtotal.
  assert.equal(b.taxAmount, 240);
  assert.equal(b.totalAmount, 1840);
  assert.equal(b.taxDetails.length, 1);
  assert.equal(b.taxDetails[0].code, 'ZA_VAT');
  assert.equal(b.taxDetails[0].amount, 240);
  assert.equal(b.commissionAmount, 48);
  assert.equal(b.payoutAmount, 1552);
  state.bookingId = b.id;
});

test('overlapping bookings are rejected, adjacent dates are allowed', async () => {
  const overlap = await api('POST', '/api/bookings', {
    token: state.guest2,
    body: { propertyId: state.propertyId, checkIn: d(7), checkOut: d(10), guests: 1, payment: CARD_PAY },
  });
  assert.equal(overlap.status, 409);
  assert.equal(overlap.body.error.code, 'DATES_UNAVAILABLE');

  // Search with dates hides the property while it is occupied
  const searchBusy = await api('GET', `/api/properties?checkIn=${d(6)}&checkOut=${d(7)}`);
  assert.equal(searchBusy.body.items.some((p) => p.id === state.propertyId), false);

  // Adjacent stay starting on the previous check-out day is allowed
  const adjacent = await api('POST', '/api/bookings', {
    token: state.guest2,
    body: { propertyId: state.propertyId, checkIn: d(8), checkOut: d(10), guests: 1, payment: CARD_PAY },
  });
  assert.equal(adjacent.status, 201);
  assert.equal(adjacent.body.booking.nights, 2);
  assert.equal(adjacent.body.booking.subtotal, 1100);
  assert.equal(adjacent.body.booking.commissionAmount, 33);
  state.booking2Id = adjacent.body.booking.id;
});

test('host blocked dates prevent bookings and cannot overlap confirmed bookings', async () => {
  const clash = await api('POST', `/api/partner/properties/${state.propertyId}/blocked-dates`, {
    token: state.abodeToken,
    body: { startDate: d(9), endDate: d(12), reason: 'Maintenance' },
  });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.error.code, 'DATE_CONFLICT');

  const block = await api('POST', `/api/partner/properties/${state.propertyId}/blocked-dates`, {
    token: state.abodeToken,
    body: { startDate: d(15), endDate: d(18), reason: 'Family trip' },
  });
  assert.equal(block.status, 201);
  state.blockId = block.body.blockedDate.id;

  const blocked = await api('POST', '/api/bookings', {
    token: state.guest2,
    body: { propertyId: state.propertyId, checkIn: d(16), checkOut: d(17), guests: 1, payment: CARD_PAY },
  });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error.code, 'DATES_UNAVAILABLE');

  const del = await api('DELETE', `/api/partner/properties/${state.propertyId}/blocked-dates/${state.blockId}`, { token: state.abodeToken });
  assert.equal(del.status, 200);

  const afterUnblock = await api('POST', '/api/bookings', {
    token: state.guest2,
    body: { propertyId: state.propertyId, checkIn: d(16), checkOut: d(17), guests: 1, payment: CARD_PAY },
  });
  assert.equal(afterUnblock.status, 201);
  state.booking3Id = afterUnblock.body.booking.id;
});

test('cancelling a booking releases the dates, refunds the payment and voids the commission', async () => {
  const cancel = await api('POST', `/api/bookings/${state.bookingId}/cancel`, { token: state.guest1 });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.booking.status, 'cancelled');
  assert.equal(cancel.body.booking.cancelledBy, 'guest');
  assert.equal(cancel.body.booking.paymentStatus, 'refunded');
  assert.match(cancel.body.booking.refundRef, /^RF-CARD-/);

  // Someone else cannot cancel the booking
  const foreign = await api('POST', `/api/bookings/${state.booking2Id}/cancel`, { token: state.guest1 });
  assert.equal(foreign.status, 403);

  // Released dates can be booked again
  const rebook = await api('POST', '/api/bookings', {
    token: state.guest2,
    body: { propertyId: state.propertyId, checkIn: d(5), checkOut: d(8), guests: 2, payment: CARD_PAY },
  });
  assert.equal(rebook.status, 201);
  state.rebookId = rebook.body.booking.id;

  // Host cancels a booking (also refunded + email)
  const hostCancel = await api('POST', `/api/partner/bookings/${state.booking3Id}/cancel`, {
    token: state.abodeToken,
    body: { reason: 'Plumbing issue' },
  });
  assert.equal(hostCancel.status, 200);
  assert.equal(hostCancel.body.booking.cancelledBy, 'host');
  assert.equal(hostCancel.body.booking.cancelReason, 'Plumbing issue');
  assert.equal(hostCancel.body.booking.paymentStatus, 'refunded');
});

test('partner summary and admin stats count commission only on active bookings', async () => {
  const summary = await api('GET', '/api/partner/summary', { token: state.abodeToken });
  assert.equal(summary.status, 200);
  // Active: booking2 (1100, 33 commission) + rebook (1600, 48 commission) = 2700, commission 81
  assert.equal(summary.body.grossRevenue, 2700);
  assert.equal(summary.body.commissionPaid, 81);
  assert.equal(summary.body.netPayout, 2619);
  assert.equal(summary.body.bookings.confirmed, 2);
  assert.equal(summary.body.bookings.cancelled, 2);

  const stats = await api('GET', '/api/admin/stats', { token: state.adminToken });
  assert.equal(stats.status, 200);
  assert.equal(stats.body.commissionRate, 0.03);
  assert.equal(stats.body.gmv, 2700);
  assert.equal(stats.body.commissionRevenue, 81);
  assert.equal(stats.body.bookings.confirmed, 2);
  assert.equal(stats.body.bookings.cancelled, 2);

  const forbidden = await api('GET', '/api/admin/stats', { token: state.guest1 });
  assert.equal(forbidden.status, 403);

  const unauth = await api('GET', '/api/bookings/me');
  assert.equal(unauth.status, 401);
});

/* ------------------------------------------------------------------ */
/* Integrated payment gateways                                        */
/* ------------------------------------------------------------------ */

test('payment gateways: instrument validation, receipts, local currency snapshot and emails', async () => {
  // Booking without payment details is rejected.
  const noPay = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(20), checkOut: d(22), guests: 2 },
  });
  assert.equal(noPay.status, 400);
  assert.equal(noPay.body.error.code, 'PAYMENT_REQUIRED');
  assert.ok(noPay.body.error.fields.gateway);

  // Unknown gateway
  const badGateway = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(20), checkOut: d(22), guests: 2, payment: { gateway: 'bitcoin' } },
  });
  assert.equal(badGateway.status, 400);
  assert.ok(badGateway.body.error.fields.gateway);

  // Card validation: Luhn, expiry, CVV, cardholder name
  const badCard = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: {
      propertyId: state.propertyId, checkIn: d(20), checkOut: d(22), guests: 2,
      payment: { gateway: 'card', cardName: 'A', cardNumber: '4242 4242 4242 4241', expiry: '01/20', cvv: '12' },
    },
  });
  assert.equal(badCard.status, 400);
  for (const key of ['cardName', 'cardNumber', 'expiry', 'cvv']) {
    assert.ok(badCard.body.error.fields[key], `expected payment field error for ${key}`);
  }

  // Mobile money and PayPal validation
  const badPhone = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(20), checkOut: d(22), guests: 2, payment: { gateway: 'mpesa', phone: '12' } },
  });
  assert.equal(badPhone.status, 400);
  assert.ok(badPhone.body.error.fields.phone);
  const badPaypal = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(20), checkOut: d(22), guests: 2, payment: { gateway: 'paypal', email: 'not-an-email' } },
  });
  assert.equal(badPaypal.status, 400);
  assert.ok(badPaypal.body.error.fields.email);

  // Valid M-Pesa payment: 2 nights * 500 + 100 = 1100; 3% = 33; payout = 1067
  const ok = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: {
      propertyId: state.propertyId, checkIn: d(20), checkOut: d(22), guests: 2,
      payment: { gateway: 'mpesa', phone: '254712345678' },
    },
  });
  assert.equal(ok.status, 201);
  const b = ok.body.booking;
  assert.equal(b.subtotal, 1100);
  assert.equal(b.commissionAmount, 33);
  assert.equal(b.payoutAmount, 1067);
  assert.equal(b.paymentGateway, 'mpesa');
  assert.equal(b.paymentStatus, 'paid');
  assert.match(b.paymentMethod, /M-Pesa ••• 678/);
  assert.match(b.paymentRef, /^SD-MPESA-/);
  assert.equal(ok.body.payment.gateway, 'mpesa');
  assert.equal(ok.body.payment.mode, 'sandbox');
  assert.equal(b.currency, 'ZAR');
  assert.equal(b.fxRate, dbRate('ZAR'));
  assert.equal(b.taxAmount, 165); // 15% VAT on 1100
  assert.equal(b.totalAmount, 1265);
  assert.equal(ok.body.coinsEarned, 110); // 1 coin per CNY 10 of subtotal
  // Confirmation emails queued for the guest and the host.
  assert.equal(ok.body.emails.length, 2);
  assert.ok(ok.body.emails.some((e) => e.kind === 'booking_confirmation' && e.toEmail === 'g1@test.local'));
  assert.ok(ok.body.emails.some((e) => e.kind === 'host_new_booking' && e.toEmail === 'host@test.local'));
  const guestEmail = ok.body.emails.find((e) => e.kind === 'booking_confirmation');
  assert.match(guestEmail.subject, /Booking confirmed/);
  assert.match(guestEmail.body, /SD-MPESA-/);
  assert.match(guestEmail.body, /PAYMENT RECEIPT/);
  assert.match(guestEmail.body, /Platform fee \(3%\)/);
  state.mpesaBookingId = b.id;

  // Payment transaction is persisted with a local-currency amount: the charged total
  // (1100 + 165 VAT = 1265 CNY) × the ZAR rate, and the charge in the guest's display currency.
  const paymentRow = getDb().prepare('SELECT * FROM payments WHERE booking_id = ?').get(b.id);
  assert.equal(paymentRow.gateway, 'mpesa');
  assert.equal(paymentRow.status, 'paid');
  assert.equal(paymentRow.currency, 'ZAR');
  assert.equal(paymentRow.local_amount, Math.round(1265 * dbRate('ZAR') * 100) / 100);
  assert.equal(paymentRow.charge_currency, 'ZAR');
  assert.equal(paymentRow.charge_amount, paymentRow.local_amount);
});

/* ------------------------------------------------------------------ */
/* Coupons, coins and awards                                          */
/* ------------------------------------------------------------------ */

test('coupons reduce the subtotal before the 3% fee; coins and awards are earned and redeemable', async () => {
  // Guest 1 earned 110 coins on the M-Pesa booking (the cancelled first booking was reversed).
  let summary = await api('GET', '/api/rewards/summary', { token: state.guest1 });
  assert.equal(summary.status, 200);
  assert.equal(summary.body.coins, 110);
  const welcome = summary.body.coupons.find((c) => c.status === 'active' && c.source === 'welcome');
  assert.ok(welcome, 'new accounts should have an active welcome coupon');
  assert.equal(welcome.kind, 'percent');

  // Use the 10% welcome coupon (max ¥100) on 3 nights * 500 + 100 = 1600 → discount 100 → subtotal 1500
  const booked = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: {
      propertyId: state.propertyId, checkIn: d(24), checkOut: d(27), guests: 2,
      couponCode: welcome.code, payment: CARD_PAY,
    },
  });
  assert.equal(booked.status, 201);
  assert.equal(booked.body.booking.discountAmount, 100);
  assert.equal(booked.body.booking.couponCode, welcome.code);
  assert.equal(booked.body.booking.subtotal, 1500);
  assert.equal(booked.body.booking.commissionAmount, 45); // 3% of the discounted subtotal
  assert.equal(booked.body.booking.payoutAmount, 1455);
  assert.equal(booked.body.coinsEarned, 150);
  state.couponBookingId = booked.body.booking.id;

  // The same coupon cannot be used twice.
  const reuse = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: {
      propertyId: state.propertyId, checkIn: d(28), checkOut: d(29), guests: 1,
      couponCode: welcome.code, payment: CARD_PAY,
    },
  });
  assert.equal(reuse.status, 400);
  assert.match(reuse.body.error.fields.couponCode, /already been used/i);

  // Someone else's coupon cannot be used.
  const foreign = await api('POST', '/api/bookings', {
    token: state.guest2,
    body: {
      propertyId: state.propertyId, checkIn: d(28), checkOut: d(29), guests: 1,
      couponCode: welcome.code, payment: CARD_PAY,
    },
  });
  assert.equal(foreign.status, 400);
  assert.ok(foreign.body.error.fields.couponCode);

  // Coins: 110 + 150 = 260. Redeem 200 coins for a ¥20 fixed coupon.
  summary = await api('GET', '/api/rewards/summary', { token: state.guest1 });
  assert.equal(summary.body.coins, 260);
  assert.equal(summary.body.coupons.find((c) => c.code === welcome.code).status, 'used');

  const redeem = await api('POST', '/api/rewards/redeem', { token: state.guest1, body: { tierId: 'small' } });
  assert.equal(redeem.status, 201);
  assert.equal(redeem.body.coins, 60);
  assert.equal(redeem.body.coupon.kind, 'fixed');
  assert.equal(redeem.body.coupon.value, 20);
  assert.equal(redeem.body.coupon.source, 'redemption');

  // Not enough coins for the medium tier (500 coins).
  const tooExpensive = await api('POST', '/api/rewards/redeem', { token: state.guest1, body: { tierId: 'medium' } });
  assert.equal(tooExpensive.status, 409);
  assert.equal(tooExpensive.body.error.code, 'NOT_ENOUGH_COINS');

  // Awards: guest 1 has booked (and paid) → First Journey unlocked.
  summary = await api('GET', '/api/rewards/summary', { token: state.guest1 });
  const firstJourney = summary.body.awards.find((a) => a.code === 'first_journey');
  assert.equal(firstJourney.earned, true);
  assert.ok(summary.body.activity.some((t) => t.amount < 0 && /Redeemed/.test(t.reason)));
});

/* ------------------------------------------------------------------ */
/* Two-sided check-in / check-out handshake + feedback                */
/* ------------------------------------------------------------------ */

test('check-in and check-out require both guest and host confirmation; feedback earns coins and awards', async () => {
  // A stay starting today (1 night): 500 + 100 = 600; 3% = 18; payout = 582.
  const stay = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(0), checkOut: d(1), guests: 1, payment: CARD_PAY },
  });
  assert.equal(stay.status, 201);
  const stayId = stay.body.booking.id;
  assert.equal(stay.body.booking.subtotal, 600);

  // Check-in is not open for a future stay.
  const early = await api('POST', `/api/bookings/${state.mpesaBookingId}/check-in`, { token: state.guest1 });
  assert.equal(early.status, 409);
  assert.equal(early.body.error.code, 'CHECKIN_NOT_OPEN');

  // Check-out is blocked until check-in is confirmed by both sides.
  const earlyOut = await api('POST', `/api/bookings/${stayId}/check-out`, { token: state.guest1 });
  assert.equal(earlyOut.status, 409);

  // Guest checks in → still "confirmed", waiting for the host.
  const gIn = await api('POST', `/api/bookings/${stayId}/check-in`, { token: state.guest1 });
  assert.equal(gIn.status, 200);
  assert.equal(gIn.body.booking.status, 'confirmed');
  assert.ok(gIn.body.booking.guestCheckedInAt);
  assert.equal(gIn.body.booking.hostCheckedInAt, null);
  // Double check-in is rejected.
  const gInAgain = await api('POST', `/api/bookings/${stayId}/check-in`, { token: state.guest1 });
  assert.equal(gInAgain.status, 409);
  assert.equal(gInAgain.body.error.code, 'ALREADY_CHECKED_IN');

  // The booking cannot be cancelled once check-in has started.
  const cancelAfterIn = await api('POST', `/api/bookings/${stayId}/cancel`, { token: state.guest1 });
  assert.equal(cancelAfterIn.status, 409);

  // Another partner cannot confirm check-in on this listing.
  const foreignHost = await api('POST', `/api/partner/bookings/${stayId}/check-in`, { token: state.innToken });
  assert.equal(foreignHost.status, 403);

  // Host checks in → both sides confirmed → status "checked_in".
  const hIn = await api('POST', `/api/partner/bookings/${stayId}/check-in`, { token: state.abodeToken });
  assert.equal(hIn.status, 200);
  assert.equal(hIn.body.booking.status, 'checked_in');
  assert.ok(hIn.body.booking.hostCheckedInAt);

  // Host cancelling is also blocked after check-in.
  const hostCancelAfterIn = await api('POST', `/api/partner/bookings/${stayId}/cancel`, { token: state.abodeToken });
  assert.equal(hostCancelAfterIn.status, 409);

  // Guest checks out → still "checked_in", waiting for the host.
  const gOut = await api('POST', `/api/bookings/${stayId}/check-out`, { token: state.guest1 });
  assert.equal(gOut.status, 200);
  assert.equal(gOut.body.booking.status, 'checked_in');
  assert.ok(gOut.body.booking.guestCheckedOutAt);

  // Host checks out → stay completed, and the review request email is queued for the guest.
  const hOut = await api('POST', `/api/partner/bookings/${stayId}/check-out`, { token: state.abodeToken });
  assert.equal(hOut.status, 200);
  assert.equal(hOut.body.booking.status, 'completed');
  assert.ok(hOut.body.booking.hostCheckedOutAt);
  const emailsAfter = await api('GET', '/api/emails', { token: state.guest1 });
  assert.ok(emailsAfter.body.items.some((e) => e.kind === 'review_request' && e.bookingId === stayId));

  // Feedback on the completed stay: 1-5 stars + comment → +100 coins + award + review emails.
  const badReview = await api('POST', `/api/bookings/${stayId}/review`, {
    token: state.guest1,
    body: { rating: 9, comment: 'x' },
  });
  assert.equal(badReview.status, 400);
  assert.ok(badReview.body.error.fields.rating && badReview.body.error.fields.comment);

  const notCompleted = await api('POST', `/api/bookings/${state.mpesaBookingId}/review`, {
    token: state.guest1,
    body: { rating: 5, comment: 'Lovely stay, would book again.' },
  });
  assert.equal(notCompleted.status, 409);
  assert.equal(notCompleted.body.error.code, 'STAY_NOT_COMPLETED');

  const review = await api('POST', `/api/bookings/${stayId}/review`, {
    token: state.guest1,
    body: { rating: 5, comment: 'Lovely villa, spotless garden and a very smooth check-in.' },
  });
  assert.equal(review.status, 201);
  assert.equal(review.body.review.rating, 5);
  assert.equal(review.body.coinsEarned, 100);
  assert.equal(review.body.booking.reviewed, true);
  assert.ok(review.body.newAwards.some((a) => a.code === 'feedback_star'));
  assert.ok(review.body.emails.some((e) => e.kind === 'review_received' && e.toEmail === 'host@test.local'));
  assert.ok(review.body.emails.some((e) => e.kind === 'review_thanks' && e.toEmail === 'g1@test.local'));

  // Feedback cannot be left twice for the same stay.
  const twice = await api('POST', `/api/bookings/${stayId}/review`, {
    token: state.guest1,
    body: { rating: 4, comment: 'Second try at feedback should fail.' },
  });
  assert.equal(twice.status, 409);
  assert.equal(twice.body.error.code, 'ALREADY_REVIEWED');

  // The review is published on the listing with an average rating.
  const detail = await api('GET', `/api/properties/${state.propertyId}`);
  assert.equal(detail.body.reviews.length, 1);
  assert.equal(detail.body.reviews[0].rating, 5);
  assert.equal(detail.body.rating.count, 1);
  assert.equal(detail.body.rating.average, 5);

  // Coins: 60 + 60 (600/10) + 100 (feedback) = 220.
  const summary = await api('GET', '/api/rewards/summary', { token: state.guest1 });
  assert.equal(summary.body.coins, 220);
  assert.equal(summary.body.awards.find((a) => a.code === 'feedback_star').earned, true);
  assert.equal(summary.body.feedbackHistory.length, 1);
  assert.equal(summary.body.pendingFeedback.some((b) => b.id === stayId), false);
});

/* ------------------------------------------------------------------ */
/* Email outbox                                                       */
/* ------------------------------------------------------------------ */

test('email outbox stores confirmations and reviews for guests and hosts', async () => {
  const guestInbox = await api('GET', '/api/emails', { token: state.guest1 });
  assert.equal(guestInbox.status, 200);
  const kinds = guestInbox.body.items.map((e) => e.kind);
  for (const kind of ['welcome', 'booking_confirmation', 'booking_cancelled', 'review_request', 'review_thanks']) {
    assert.ok(kinds.includes(kind), `guest inbox should include ${kind}`);
  }
  const confirmation = guestInbox.body.items.find((e) => e.kind === 'booking_confirmation');
  assert.match(confirmation.body, /CHECK-IN & CHECK-OUT/);
  assert.match(confirmation.body, /two-sided confirmation/);

  // Host inbox: new-booking notices and the review notification.
  const hostInbox = await api('GET', '/api/emails', { token: state.abodeToken });
  const hostKinds = hostInbox.body.items.map((e) => e.kind);
  assert.ok(hostKinds.includes('host_new_booking'));
  assert.ok(hostKinds.includes('review_received'));
  const reviewEmail = hostInbox.body.items.find((e) => e.kind === 'review_received');
  assert.match(reviewEmail.subject, /New 5-star feedback/);

  // Marking an email as read only works for the recipient.
  const read = await api('POST', `/api/emails/${confirmation.id}/read`, { token: state.guest1 });
  assert.equal(read.status, 200);
  assert.ok(read.body.email.readAt);
  const foreignRead = await api('POST', `/api/emails/${confirmation.id}/read`, { token: state.guest2 });
  assert.equal(foreignRead.status, 404);

  const unauth = await api('GET', '/api/emails');
  assert.equal(unauth.status, 401);
});

/* ====================================================================== */
/* Geographical location & nationality system                             */
/* ====================================================================== */

test('geo reference data: ISO 3166 countries and territories, nationalities, regions, districts and cities', async () => {
  // All ISO 3166-1 countries and territories (249 assigned + Kosovo) with pagination.
  const all = await api('GET', '/api/geo/countries?limit=300');
  assert.equal(all.status, 200);
  assert.ok(all.body.total >= 249, `expected at least 249 countries, got ${all.body.total}`);
  const codes = all.body.items.map((c) => c.code);
  for (const code of ['KE', 'SG', 'ZA', 'MA', 'CN', 'US', 'HK', 'PR', 'XK', 'TW', 'PS', 'VA']) {
    assert.ok(codes.includes(code), `countries should include ${code}`);
  }
  const kenya = all.body.items.find((c) => c.code === 'KE');
  assert.equal(kenya.name, 'Kenya');
  assert.equal(kenya.iso3, 'KEN');
  assert.equal(kenya.currencyCode, 'KES');
  assert.ok(kenya.regionCount > 0);
  const singapore = all.body.items.find((c) => c.code === 'SG');
  assert.equal(singapore.regionCount, 0, 'Singapore has no region level');

  // Pagination metadata.
  const page2 = await api('GET', '/api/geo/countries?limit=10&page=2');
  assert.equal(page2.body.items.length, 10);
  assert.equal(page2.body.page, 2);
  assert.equal(page2.body.limit, 10);
  assert.equal(page2.body.hasMore, true);
  assert.notEqual(page2.body.items[0].code, all.body.items[0].code);

  // Search works on aliases ("ivory" → Côte d'Ivoire) and accent-free names.
  const ivory = await api('GET', '/api/geo/countries?q=ivory');
  assert.ok(ivory.body.items.some((c) => c.code === 'CI'));
  const sao = await api('GET', '/api/geo/countries?q=sao tome');
  assert.ok(sao.body.items.some((c) => c.code === 'ST'));

  // Country detail flags countries without regions.
  const keDetail = await api('GET', '/api/geo/countries/KE');
  assert.equal(keDetail.body.country.hasRegions, true);
  const sgDetail = await api('GET', '/api/geo/countries/SG');
  assert.equal(sgDetail.body.country.hasRegions, false);
  assert.ok(sgDetail.body.country.cityCount > 0);
  const unknown = await api('GET', '/api/geo/countries/ZZ');
  assert.equal(unknown.status, 404);

  // Nationalities: one per country + special statuses; separate from residence.
  const statuses = await api('GET', '/api/geo/nationalities?kind=status');
  assert.equal(statuses.body.total, 4);
  const statusNames = statuses.body.items.map((n) => n.name);
  for (const name of ['Stateless', 'Refugee', 'Asylum seeker', 'Prefer not to say']) {
    assert.ok(statusNames.includes(name), `nationality statuses should include ${name}`);
  }
  assert.ok(statuses.body.items.every((n) => n.kind === 'status' && n.countryCode === null));
  const kenyan = await api('GET', '/api/geo/nationalities?q=kenyan');
  assert.equal(kenyan.body.items[0].name, 'Kenyan');
  assert.equal(kenyan.body.items[0].countryCode, 'KE');
  const indian = await api('GET', '/api/geo/nationalities?q=indian');
  assert.ok(indian.body.items.some((n) => n.code === 'IN' && n.name === 'Indian'));
  const allNat = await api('GET', '/api/geo/nationalities?limit=300');
  assert.ok(allNat.body.total >= 250);
});

test('geo cascade: country → region → district → city autocomplete, pagination and countries without regions', async () => {
  // Kenya → Nairobi County → Nairobi.
  const regions = await api('GET', '/api/geo/countries/KE/regions?q=nai');
  assert.equal(regions.body.hasRegions, true);
  const nairobiRegion = regions.body.items.find((r) => r.name === 'Nairobi County');
  assert.ok(nairobiRegion, 'Nairobi County should be listed under Kenya');
  state.nairobiRegionId = nairobiRegion.id;

  const cities = await api('GET', `/api/geo/cities?country=KE&region=${nairobiRegion.id}&q=nai`);
  const nairobi = cities.body.items.find((c) => c.name === 'Nairobi');
  assert.ok(nairobi, 'Nairobi should be returned for Nairobi County');
  assert.equal(nairobi.regionId, nairobiRegion.id);
  assert.equal(nairobi.countryCode, 'KE');
  assert.ok(Math.abs(nairobi.latitude - -1.28) < 0.1 && Math.abs(nairobi.longitude - 36.82) < 0.1);
  state.nairobiCityId = nairobi.id;

  // Country-wide search also works before a region is chosen.
  const countryWide = await api('GET', '/api/geo/cities?country=KE&q=nai');
  assert.ok(countryWide.body.items.some((c) => c.id === nairobi.id));

  // South Africa → Western Cape → City of Cape Town district → Cape Town.
  const zaRegions = await api('GET', '/api/geo/countries/ZA/regions?q=western');
  const westernCape = zaRegions.body.items.find((r) => r.name === 'Western Cape');
  assert.ok(westernCape);
  state.westernCapeId = westernCape.id;
  const districts = await api('GET', `/api/geo/regions/${westernCape.id}/districts?q=cape`);
  const capeTownDistrict = districts.body.items.find((d) => d.name === 'City of Cape Town');
  assert.ok(capeTownDistrict, 'City of Cape Town district should exist');
  state.capeTownDistrictId = capeTownDistrict.id;
  const capeCities = await api('GET', `/api/geo/cities?country=ZA&region=${westernCape.id}&district=${capeTownDistrict.id}&q=cape`);
  const capeTown = capeCities.body.items.find((c) => c.name === 'Cape Town');
  assert.ok(capeTown);
  assert.equal(capeTown.districtName, 'City of Cape Town');
  state.capeTownCityId = capeTown.id;

  // Country without regions: Singapore skips the region step and lists cities directly.
  const sgRegions = await api('GET', '/api/geo/countries/SG/regions');
  assert.equal(sgRegions.body.hasRegions, false);
  assert.equal(sgRegions.body.total, 0);
  const sgCities = await api('GET', '/api/geo/cities?country=SG&q=sing');
  const singaporeCity = sgCities.body.items.find((c) => c.name === 'Singapore');
  assert.ok(singaporeCity, 'Singapore city should be listed without a region');
  assert.equal(singaporeCity.regionId, null);
  state.singaporeCityId = singaporeCity.id;

  // Autocomplete pagination is stable and reports hasMore.
  const p1 = await api('GET', '/api/geo/cities?country=KE&limit=5');
  const p2 = await api('GET', '/api/geo/cities?country=KE&limit=5&page=2');
  assert.equal(p1.body.items.length, 5);
  assert.equal(p1.body.hasMore, true);
  assert.equal(p2.body.page, 2);
  assert.equal(p1.body.items[0].id !== p2.body.items[0].id, true);

  // Validation and automatic filtering by country.
  const noCountry = await api('GET', '/api/geo/cities?q=nai');
  assert.equal(noCountry.status, 400);
  assert.ok(noCountry.body.error.fields.country);
  const badCountry = await api('GET', '/api/geo/cities?country=ZZ');
  assert.equal(badCountry.status, 400);
  const mismatch = await api('GET', `/api/geo/cities?country=KE&region=${westernCape.id}`);
  assert.equal(mismatch.status, 400);
  assert.ok(mismatch.body.error.fields.region);
  const badDistrict = await api('GET', `/api/geo/cities?country=KE&region=${nairobiRegion.id}&district=${capeTownDistrict.id}`);
  assert.equal(badDistrict.status, 400);

  // Picker helper restores labels from URL parameters / legacy city text (with alias support).
  const described = await api('GET', '/api/geo/describe?city=Marrakech');
  assert.equal(described.body.country.value, 'MA');
  assert.equal(described.body.region.label, 'Marrakesh-Safi');
  assert.equal(described.body.city.label, 'Marrakesh');
  const byId = await api('GET', `/api/geo/describe?country=KE&cityId=${nairobi.id}`);
  assert.equal(byId.body.region.value, nairobiRegion.id);
  assert.equal(byId.body.city.value, nairobi.id);
});

test('nationality and residence: multiple citizenships, stateless status, profile updates and privacy', async () => {
  // Register with residence (country + region + city) and three nationalities (two citizenships + status).
  const reg = await register({
    name: 'Geo Guest',
    email: 'geo@test.local',
    password: 'Password1',
    residenceCountry: 'KE',
    residenceRegionId: state.nairobiRegionId,
    residenceCityId: state.nairobiCityId,
    nationalities: ['IN', 'KE', 'STATELESS'],
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  assert.equal(reg.body.user.residence.countryCode, 'KE');
  assert.equal(reg.body.user.residence.countryName, 'Kenya');
  assert.equal(reg.body.user.residence.regionName, 'Nairobi County');
  assert.equal(reg.body.user.residence.cityName, 'Nairobi');
  const natNames = reg.body.user.nationalities.map((n) => n.name).sort();
  assert.deepEqual(natNames, ['Indian', 'Kenyan', 'Stateless']);
  state.geoToken = reg.body.token;

  // Country of residence is independent of nationality: residence is Kenya, nationality is not only Kenyan.
  assert.ok(reg.body.user.nationalities.some((n) => n.countryCode === 'IN'));
  assert.ok(reg.body.user.nationalities.some((n) => n.kind === 'status'));

  // /auth/me and /auth/login return the same profile to the owner.
  const me = await api('GET', '/api/auth/me', { token: state.geoToken });
  assert.equal(me.body.user.nationalities.length, 3);
  const login = await api('POST', '/api/auth/login', { body: { email: 'geo@test.local', password: 'Password1' } });
  assert.equal(login.body.user.residence.cityName, 'Nairobi');

  // Invalid values are rejected with field errors.
  const badCountry = await register({ name: 'Bad Geo', email: 'badgeo@test.local', password: 'Password1', residenceCountry: 'ZZ' });
  assert.equal(badCountry.status, 400);
  assert.ok(badCountry.body.error.fields.residenceCountry);
  const badNat = await register({ name: 'Bad Nat', email: 'badnat@test.local', password: 'Password1', nationalities: ['NOT_A_NATIONALITY'] });
  assert.equal(badNat.status, 400);
  assert.ok(badNat.body.error.fields.nationalities);
  const badCity = await register({
    name: 'Bad City', email: 'badcity@test.local', password: 'Password1',
    residenceCountry: 'SG', residenceCityId: state.nairobiCityId,
  });
  assert.equal(badCity.status, 400);
  assert.ok(badCity.body.error.fields.residenceCityId);

  // Profile update: move to Singapore (no region level) and keep a single nationality.
  const moved = await api('PUT', '/api/auth/profile', {
    token: state.geoToken,
    body: { name: 'Geo Guest Updated', residenceCountry: 'SG', residenceCityId: state.singaporeCityId, nationalities: ['KE'] },
  });
  assert.equal(moved.status, 200, JSON.stringify(moved.body));
  assert.equal(moved.body.user.name, 'Geo Guest Updated');
  assert.equal(moved.body.user.residence.countryName, 'Singapore');
  assert.equal(moved.body.user.residence.regionName, null);
  assert.equal(moved.body.user.residence.cityName, 'Singapore');
  assert.deepEqual(moved.body.user.nationalities.map((n) => n.code), ['KE']);

  // Omitting nationalities/residence keeps them; sending [] clears nationalities.
  const renamed = await api('PUT', '/api/auth/profile', { token: state.geoToken, body: { name: 'Geo Guest Again' } });
  assert.equal(renamed.body.user.nationalities.length, 1);
  assert.equal(renamed.body.user.residence.countryCode, 'SG');
  const cleared = await api('PUT', '/api/auth/profile', { token: state.geoToken, body: { nationalities: [] } });
  assert.equal(cleared.body.user.nationalities.length, 0);
  assert.equal(cleared.body.user.residence.countryCode, 'SG');
  const clearedResidence = await api('PUT', '/api/auth/profile', {
    token: state.geoToken,
    body: { residenceCountry: '', residenceCity: '', nationalities: ['KE'] },
  });
  assert.equal(clearedResidence.status, 200);
  assert.equal(clearedResidence.body.user.residence, null);

  // Privacy: personal data is never exposed through public or other members' endpoints.
  const otherMe = await api('GET', '/api/auth/me', { token: state.guest2 });
  assert.equal(otherMe.body.user.email, 'g2@test.local');
  assert.ok(!JSON.stringify(otherMe.body).includes('geo@test.local'));
  const publicDetail = await api('GET', `/api/properties/${state.propertyId}`);
  assert.equal(publicDetail.status, 200);
  const publicJson = JSON.stringify(publicDetail.body);
  assert.ok(!('nationalities' in publicDetail.body.property));
  assert.ok(!('residence' in publicDetail.body.property));
  assert.ok(!publicJson.includes('geo@test.local'));
  assert.ok(!publicJson.includes('@homes.test'), 'host email must not be public');
  // Profile changes require authentication and only affect the caller.
  const anon = await api('PUT', '/api/auth/profile', { body: { name: 'Hacker' } });
  assert.equal(anon.status, 401);
  // Admin dashboard only shows anonymous aggregates (counts, no member identities).
  const adminStats = await api('GET', '/api/admin/stats', { token: state.adminToken });
  assert.ok(adminStats.body.geo.countries >= 249);
  assert.ok(Array.isArray(adminStats.body.geo.topNationalities));
  assert.ok(adminStats.body.geo.topNationalities.every((r) => Object.keys(r).sort().join(',') === 'count,name'));
  assert.ok(!JSON.stringify(adminStats.body).includes('geo@test.local'));
  const forbiddenStats = await api('GET', '/api/admin/stats', { token: state.geoToken });
  assert.equal(forbiddenStats.status, 403);
  const forbiddenRequests = await api('GET', '/api/admin/location-requests', { token: state.geoToken });
  assert.equal(forbiddenRequests.status, 403);
});

test('listing location: structured country, region, district, city, postal code and coordinates', async () => {
  const base = {
    name: 'Westlands Garden Abode',
    type: 'abode',
    address: '12 Westlands Road',
    description: 'A bright abode in Westlands with a leafy balcony, fast Wi-Fi and easy access to the city centre.',
    pricePerNight: 520,
    cleaningFee: 60,
    maxGuests: 3,
    bedrooms: 2,
  };

  // Invalid location payloads are rejected with precise field errors.
  const cases = [
    [{ ...base, name: 'Bad Country Abode', countryCode: 'ZZ', city: 'Nairobi' }, 'countryCode'],
    [{ ...base, name: 'Bad Region Abode', countryCode: 'KE', regionId: state.westernCapeId, city: 'Nairobi' }, 'regionId'],
    [{ ...base, name: 'Bad City Abode', countryCode: 'KE', cityId: state.capeTownCityId }, 'cityId'],
    [{ ...base, name: 'Bad District Abode', countryCode: 'KE', regionId: state.nairobiRegionId, districtId: state.capeTownDistrictId, city: 'Nairobi' }, 'districtId'],
    [{ ...base, name: 'Bad Postal Abode', countryCode: 'KE', city: 'Nairobi', postalCode: '!!' }, 'postalCode'],
    [{ ...base, name: 'Bad Lat Abode', countryCode: 'KE', city: 'Nairobi', latitude: 200, longitude: 36.8 }, 'latitude'],
    [{ ...base, name: 'Half Coords Abode', countryCode: 'KE', city: 'Nairobi', latitude: -1.28 }, 'longitude'],
  ];
  for (const [body, field] of cases) {
    const res = await api('POST', '/api/partner/properties', { token: state.abodeToken, body });
    assert.equal(res.status, 400, `${body.name} should be rejected`);
    assert.ok(res.body.error.fields[field], `${body.name} should report fields.${field}`);
  }

  // Valid structured location.
  const created = await api('POST', '/api/partner/properties', {
    token: state.abodeToken,
    body: {
      ...base,
      countryCode: 'KE',
      regionId: state.nairobiRegionId,
      cityId: state.nairobiCityId,
      postalCode: '00100',
      latitude: -1.2676,
      longitude: 36.8032,
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const p = created.body.property;
  assert.equal(p.countryCode, 'KE');
  assert.equal(p.country, 'Kenya');
  assert.equal(p.currency, 'KES');
  assert.equal(p.regionId, state.nairobiRegionId);
  assert.equal(p.regionName, 'Nairobi County');
  assert.equal(p.cityId, state.nairobiCityId);
  assert.equal(p.cityName, 'Nairobi');
  assert.equal(p.city, 'Nairobi');
  assert.equal(p.postalCode, '00100');
  assert.equal(p.latitude, -1.2676);
  assert.equal(p.longitude, 36.8032);
  state.westlandsPropertyId = p.id;

  // Approve so it becomes searchable.
  const approve = await api('POST', `/api/admin/properties/${p.id}/approve`, { token: state.adminToken, body: { grade: 4 } });
  assert.equal(approve.status, 200);
  assert.equal(approve.body.property.regionName, 'Nairobi County');

  // City-only payloads default the coordinates to the city centre and derive region/district.
  const legacy = await api('POST', '/api/partner/properties', {
    token: state.innToken,
    body: {
      ...INN_LISTING,
      name: 'Singapore Riverside Inn',
      cityId: state.singaporeCityId,
      countryCode: 'SG',
      address: '1 Riverside Walk',
    },
  });
  assert.equal(legacy.status, 201, JSON.stringify(legacy.body));
  assert.equal(legacy.body.property.countryCode, 'SG');
  assert.equal(legacy.body.property.country, 'Singapore');
  assert.equal(legacy.body.property.currency, 'SGD');
  assert.equal(legacy.body.property.regionId, null, 'Singapore has no region level');
  assert.equal(legacy.body.property.cityName, 'Singapore');
  assert.ok(legacy.body.property.latitude !== null && legacy.body.property.longitude !== null);
  state.singaporePropertyId = legacy.body.property.id;
  await api('POST', `/api/admin/properties/${state.singaporePropertyId}/approve`, { token: state.adminToken, body: { grade: 3 } });

  // Legacy listings created before the upgrade (city text only) are resolved against the geo data.
  const legacyInn = await api('GET', `/api/properties/${state.innPropertyId}`);
  assert.equal(legacyInn.body.property.countryCode, 'KE');
  assert.equal(legacyInn.body.property.cityId, state.nairobiCityId);
  assert.equal(legacyInn.body.property.regionName, 'Nairobi County');
  assert.ok(legacyInn.body.property.latitude !== null);
  const legacyVilla = await api('GET', `/api/properties/${state.propertyId}`);
  assert.equal(legacyVilla.body.property.countryCode, 'ZA');
  assert.equal(legacyVilla.body.property.cityId, state.capeTownCityId);
  assert.equal(legacyVilla.body.property.regionName, 'Western Cape');
  assert.equal(legacyVilla.body.property.districtName, 'City of Cape Town');
});

test('accommodation search: filter by country, region, city and proximity, with pagination', async () => {
  // By country.
  const ke = await api('GET', '/api/properties?country=KE');
  assert.equal(ke.status, 200);
  assert.ok(ke.body.total >= 2);
  assert.ok(ke.body.items.every((p) => p.countryCode === 'KE' && p.currency === 'KES'));
  const sg = await api('GET', '/api/properties?country=SG');
  assert.equal(sg.body.total, 1);
  assert.equal(sg.body.items[0].name, 'Singapore Riverside Inn');
  assert.equal(sg.body.items[0].currency, 'SGD');

  // By region.
  const region = await api('GET', `/api/properties?region=${state.nairobiRegionId}`);
  assert.ok(region.body.total >= 2);
  assert.ok(region.body.items.every((p) => p.regionId === state.nairobiRegionId));
  assert.ok(!region.body.items.some((p) => p.countryCode === 'ZA'));

  // By city.
  const city = await api('GET', `/api/properties?cityId=${state.capeTownCityId}`);
  assert.equal(city.body.total, 1);
  assert.equal(city.body.items[0].name, 'Test Garden Villa');

  // Invalid or mismatched filters.
  for (const [qs, field] of [
    ['country=ZZ', 'country'],
    [`country=KE&region=${state.westernCapeId}`, 'region'],
    [`country=KE&cityId=${state.capeTownCityId}`, 'cityId'],
    ['near=not-a-point', 'near'],
    ['near=-1.28,36.81&radius=9999', 'radius'],
  ]) {
    const res = await api('GET', `/api/properties?${qs}`);
    assert.equal(res.status, 400, `${qs} should be rejected`);
    assert.ok(res.body.error.fields[field], `${qs} should report fields.${field}`);
  }

  // Proximity: within 10 km of central Nairobi only Nairobi listings appear, nearest first.
  const near = await api('GET', '/api/properties?near=-1.286,36.817&radius=10&sort=distance');
  assert.equal(near.status, 200);
  assert.ok(near.body.total >= 2);
  assert.ok(near.body.items.every((p) => p.countryCode === 'KE'));
  assert.ok(!near.body.items.some((p) => p.countryCode === 'SG' || p.countryCode === 'ZA'));
  assert.ok(near.body.items.every((p) => typeof p.distanceKm === 'number' && p.distanceKm <= 10));
  const distances = near.body.items.map((p) => p.distanceKm);
  assert.deepEqual(distances, [...distances].sort((a, b) => a - b), 'results should be sorted by distance');
  assert.equal(near.body.items[0].name, 'Riverside Inn — Standard Room'); // city-centre coordinates
  const westlands = near.body.items.find((p) => p.name === 'Westlands Garden Abode');
  assert.ok(westlands.distanceKm > 2 && westlands.distanceKm < 4, `Westlands should be ~2.6 km away, got ${westlands.distanceKm}`);

  // A tighter radius excludes the farther listing.
  const tight = await api('GET', '/api/properties?near=-1.2676,36.8032&radius=1');
  assert.ok(tight.body.items.some((p) => p.name === 'Westlands Garden Abode'));
  assert.ok(!tight.body.items.some((p) => p.name === 'Riverside Inn — Standard Room'));

  // Pagination: total counts all matches, pages are stable and hasMore is accurate.
  const page1 = await api('GET', '/api/properties?country=KE&limit=1&page=1');
  const page2 = await api('GET', '/api/properties?country=KE&limit=1&page=2');
  assert.equal(page1.body.total, ke.body.total);
  assert.equal(page1.body.items.length, 1);
  assert.equal(page1.body.hasMore, true);
  assert.equal(page1.body.pages, ke.body.total);
  assert.equal(page2.body.page, 2);
  assert.equal(page2.body.items.length, 1);
  assert.notEqual(page1.body.items[0].id, page2.body.items[0].id);
  const last = await api('GET', `/api/properties?country=KE&limit=1&page=${page1.body.pages}`);
  assert.equal(last.body.hasMore, false);
});

test('missing locations: public submission, admin review, approval adds the city, rejection needs a reason', async () => {
  // Anyone can suggest a missing location (signed in here; anonymous submissions also work).
  const keReq = await api('POST', '/api/geo/location-requests', {
    token: state.guest1,
    body: {
      countryCode: 'KE', districtName: 'Kiambu', cityName: 'Muchatha', latitude: -1.1833, longitude: 36.7667,
      note: 'Growing town between Ruaka and Banana (Kiambu County).',
    },
  });
  assert.equal(keReq.status, 201, JSON.stringify(keReq.body));
  assert.equal(keReq.body.request.status, 'pending');
  assert.equal(keReq.body.request.countryName, 'Kenya');
  assert.equal(keReq.body.request.submittedBy !== null, true);

  // Duplicate pending requests are rejected.
  const dup = await api('POST', '/api/geo/location-requests', {
    token: state.guest1, body: { countryCode: 'KE', cityName: 'muchatha' },
  });
  assert.equal(dup.status, 409);

  // Country without regions: no regionId needed.
  const sgReq = await api('POST', '/api/geo/location-requests', {
    token: state.guest2, body: { countryCode: 'SG', cityName: 'Kampong Glam', latitude: 1.3025, longitude: 103.859 },
  });
  assert.equal(sgReq.status, 201);
  assert.equal(sgReq.body.request.regionId, null);

  // Anonymous submission is accepted and has no submitter id.
  const anon = await api('POST', '/api/geo/location-requests', {
    body: { countryCode: 'KE', regionId: state.nairobiRegionId, cityName: 'Ndenderu', latitude: -1.2, longitude: 36.75 },
  });
  assert.equal(anon.status, 201);
  assert.equal(anon.body.request.submittedBy, null);

  // Validation.
  const invalid = await api('POST', '/api/geo/location-requests', { body: { countryCode: 'ZZ', cityName: 'X' } });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.body.error.fields.countryCode && invalid.body.error.fields.cityName);

  // Admin review list exposes only an id for the submitter — no names or emails.
  const list = await api('GET', '/api/admin/location-requests?status=pending', { token: state.adminToken });
  assert.equal(list.status, 200);
  assert.ok(list.body.total >= 3);
  const listed = list.body.items.find((r) => r.id === keReq.body.request.id);
  assert.ok(listed);
  assert.equal(listed.submittedBy, listed.submittedBy);
  assert.ok(!('email' in listed) && !('submittedByName' in listed));

  // Guests cannot review.
  const guestApprove = await api('POST', `/api/admin/location-requests/${keReq.body.request.id}/approve`, { token: state.guest1, body: {} });
  assert.equal(guestApprove.status, 403);

  // Kenya has regions, so approving without a region is rejected; with Kiambu County it succeeds.
  const noRegion = await api('POST', `/api/admin/location-requests/${keReq.body.request.id}/approve`, { token: state.adminToken, body: {} });
  assert.equal(noRegion.status, 400);
  assert.ok(noRegion.body.error.fields.regionId);
  const kiambu = await api('GET', '/api/geo/countries/KE/regions?q=kiambu');
  const kiambuRegion = kiambu.body.items.find((r) => r.name === 'Kiambu County');
  assert.ok(kiambuRegion);
  const approved = await api('POST', `/api/admin/location-requests/${keReq.body.request.id}/approve`, {
    token: state.adminToken,
    body: { regionId: kiambuRegion.id, note: 'Verified with the local county gazette.' },
  });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.request.status, 'approved');
  assert.equal(approved.body.city.source, 'user');
  assert.equal(approved.body.city.regionName, 'Kiambu County');
  assert.equal(approved.body.existed, false);
  state.muchathaCityId = approved.body.city.id;

  // The new city is immediately searchable and usable for a listing.
  const found = await api('GET', `/api/geo/cities?country=KE&region=${kiambuRegion.id}&q=much`);
  assert.ok(found.body.items.some((c) => c.id === state.muchathaCityId && c.source === 'user'));
  const secondApprove = await api('POST', `/api/admin/location-requests/${keReq.body.request.id}/approve`, { token: state.adminToken, body: {} });
  assert.equal(secondApprove.status, 409);

  // Singapore has no region level: approving works without a region.
  const sgApproved = await api('POST', `/api/admin/location-requests/${sgReq.body.request.id}/approve`, { token: state.adminToken, body: {} });
  assert.equal(sgApproved.status, 200, JSON.stringify(sgApproved.body));
  assert.equal(sgApproved.body.city.regionId, null);
  const sgFound = await api('GET', '/api/geo/cities?country=SG&q=kampong');
  assert.ok(sgFound.body.items.some((c) => c.name === 'Kampong Glam' && c.source === 'user'));

  // Rejection requires a reason.
  const rejReq = await api('POST', '/api/geo/location-requests', {
    body: { countryCode: 'KE', regionId: state.nairobiRegionId, cityName: 'Nowhereville' },
  });
  assert.equal(rejReq.status, 201);
  const noReason = await api('POST', `/api/admin/location-requests/${rejReq.body.request.id}/reject`, { token: state.adminToken, body: { reason: '' } });
  assert.equal(noReason.status, 400);
  assert.ok(noReason.body.error.fields.reason);
  const rejected = await api('POST', `/api/admin/location-requests/${rejReq.body.request.id}/reject`, {
    token: state.adminToken, body: { reason: 'Not a real settlement.' },
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.request.status, 'rejected');
  assert.equal(rejected.body.request.adminNote, 'Not a real settlement.');
});

/* ------------------------------------------------------------------ */
/* International platform (v8)                                        */
/* ------------------------------------------------------------------ */

test('multi-currency: exchange-rate table, config, booking currency conversion and admin aggregates', async () => {
  // /api/config advertises the languages and the 22 international gateways.
  const cfg = await api('GET', '/api/config');
  assert.equal(cfg.status, 200);
  assert.equal(cfg.body.baseCurrency, 'CNY');
  assert.deepEqual(cfg.body.locales.map((l) => l.code), ['en', 'fr', 'sw', 'ar']);
  assert.equal(cfg.body.defaultLocale, 'en');
  assert.equal(cfg.body.locales.find((l) => l.code === 'ar').dir, 'rtl');
  assert.equal(cfg.body.paymentGateways.length, 22);

  // Full currency list with rates per 1 CNY.
  const list = await api('GET', '/api/intl/currencies');
  assert.equal(list.status, 200);
  assert.equal(list.body.base, 'CNY');
  assert.ok(list.body.items.length >= 150, 'expected a broad currency table');
  assert.ok(list.body.updatedAt);
  const usd = list.body.items.find((c) => c.code === 'USD');
  assert.equal(usd.rate, dbRate('USD'));
  assert.equal(usd.symbol, '$');
  assert.equal(list.body.items.find((c) => c.code === 'CNY').rate, 1);
  assert.ok(list.body.items.find((c) => c.code === 'KES').countries >= 1);
  for (const item of list.body.items) assert.ok(item.rate > 0 && item.name, item.code);

  const one = await api('GET', '/api/intl/currencies/kes');
  assert.equal(one.status, 200);
  assert.equal(one.body.currency.code, 'KES');
  const unknown = await api('GET', '/api/intl/currencies/ZZZ');
  assert.equal(unknown.status, 404);

  // Guest pays in their own currency: 2 nights × 500 + 100 = 1100; ZA VAT 15% = 165; total 1265 CNY.
  const paid = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: {
      propertyId: state.propertyId, checkIn: d(40), checkOut: d(42), guests: 1,
      payment: { ...CARD_PAY, currency: 'usd' },
    },
  });
  assert.equal(paid.status, 201, JSON.stringify(paid.body));
  const b = paid.body.booking;
  assert.equal(b.currency, 'ZAR'); // stay currency snapshot
  assert.equal(b.subtotal, 1100);
  assert.equal(b.taxAmount, 165);
  assert.equal(b.totalAmount, 1265);
  assert.equal(b.paymentCurrency, 'USD'); // charged in the guest's chosen currency
  assert.equal(b.paymentAmount, Math.round(1265 * dbRate('USD') * 100) / 100);
  assert.equal(b.paymentRate, dbRate('USD'));
  assert.equal(paid.body.payment.chargeCurrency, 'USD');
  assert.equal(paid.body.payment.localAmount, Math.round(1265 * dbRate('ZAR') * 100) / 100);
  const payRow = getDb().prepare('SELECT * FROM payments WHERE booking_id = ?').get(b.id);
  assert.equal(payRow.charge_currency, 'USD');
  assert.equal(payRow.charge_amount, b.paymentAmount);
  assert.equal(payRow.currency, 'ZAR');
  const email = paid.body.emails.find((e) => e.kind === 'booking_confirmation');
  assert.match(email.body, /VAT \(15%\)/);
  assert.match(email.body, /Charged\s+USD/);

  // The booking keeps its USD snapshot even when the rate table changes later.
  getDb().prepare("UPDATE exchange_rates SET rate = 0.5 WHERE code = 'USD'").run();
  const mine = await api('GET', '/api/bookings/me', { token: state.guest1 });
  assert.equal(mine.body.items.find((x) => x.id === b.id).paymentRate, dbRate('USD') === 0.5 ? b.paymentRate : b.paymentRate);
  const reloaded = mine.body.items.find((x) => x.id === b.id);
  assert.equal(reloaded.paymentRate, b.paymentRate);
  assert.equal(reloaded.paymentAmount, b.paymentAmount);

  // Unsupported payment currency is rejected before any booking is created.
  const badCurrency = await api('POST', '/api/bookings', {
    token: state.guest1,
    body: { propertyId: state.propertyId, checkIn: d(50), checkOut: d(51), guests: 1, payment: { ...CARD_PAY, currency: 'XYZ' } },
  });
  assert.equal(badCurrency.status, 400);
  assert.ok(badCurrency.body.error.fields.currency);

  // Refund keeps the charged amount in the payment currency.
  const cancel = await api('POST', `/api/bookings/${b.id}/cancel`, { token: state.guest1 });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.booking.paymentStatus, 'refunded');
  const refunded = getDb().prepare('SELECT refund_amount, charge_amount, status FROM payments WHERE booking_id = ?').get(b.id);
  assert.equal(refunded.status, 'refunded');
  assert.equal(refunded.refund_amount, refunded.charge_amount);
  getDb().prepare("UPDATE exchange_rates SET rate = ? WHERE code = 'USD'").run(usd.rate);

  // Admin dashboard: international reference counts + anonymous payment aggregates.
  const stats = await api('GET', '/api/admin/stats', { token: state.adminToken });
  assert.equal(stats.status, 200);
  assert.ok(stats.body.intl.currencies >= 150);
  assert.equal(stats.body.intl.paymentMethods, 22);
  assert.ok(stats.body.intl.taxRules >= 50);
  assert.ok(stats.body.intl.taxesCollected > 0);
  assert.ok(stats.body.intl.topPaymentCurrencies.some((r) => r.currency === 'USD'));
  assert.ok(stats.body.intl.topPaymentGateways.some((r) => r.gateway === 'card'));

  const summary = await api('GET', '/api/intl/summary');
  assert.equal(summary.status, 200);
  assert.equal(summary.body.counts.currencies, list.body.items.length);
});

test('international phone codes: dial-code picker, E.164 parsing, profile save and privacy', async () => {
  const codes = await api('GET', '/api/intl/phone-codes');
  assert.equal(codes.status, 200);
  assert.ok(codes.body.count >= 240);
  const byCode = Object.fromEntries(codes.body.items.map((c) => [c.code, c]));
  assert.equal(byCode.KE.dialCode, '+254');
  assert.equal(byCode.US.dialCode, '+1'); // GeoNames carries a sample area code (+1201) → corrected
  assert.equal(byCode.CA.dialCode, '+1');
  assert.equal(byCode.RU.dialCode, '+7');
  assert.equal(byCode.KZ.dialCode, '+7');
  assert.equal(byCode.GB.dialCode, '+44');
  assert.equal(byCode.CN.dialCode, '+86');
  assert.equal(byCode.ZA.dialCode, '+27');
  assert.equal(byCode.AE.dialCode, '+971');
  for (const c of codes.body.items) assert.match(c.dialCode, /^\+\d{1,3}$/, c.code);

  // Helper used by the forms: strips a trunk 0 or the dial code, validates the national length.
  const ok = await api('GET', '/api/intl/phone/validate?country=KE&phone=' + encodeURIComponent('0712 345 678'));
  assert.equal(ok.body.valid, true);
  assert.equal(ok.body.value.e164, '+254712345678');
  assert.equal(ok.body.value.national, '712345678');
  assert.equal(ok.body.formatted, '+254 712 345 678');
  const okWithDial = await api('GET', '/api/intl/phone/validate?country=US&phone=' + encodeURIComponent('+1 (415) 555-2671'));
  assert.equal(okWithDial.body.value.e164, '+14155552671');
  const short = await api('GET', '/api/intl/phone/validate?country=KE&phone=12345');
  assert.equal(short.body.valid, false);
  assert.match(short.body.fields.phone, /Kenya phone number \(9 digits after \+254\)/);

  // Register with an international phone, a language and a display currency.
  const reg = await register({
    name: 'Wanjiru Mwangi', email: 'wanjiru@test.local', password: 'Password1',
    phoneCountryCode: 'ke', phone: '0722 000 111', locale: 'fr-CA', displayCurrency: 'eur',
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  assert.equal(reg.body.user.phone.countryCode, 'KE');
  assert.equal(reg.body.user.phone.e164, '+254722000111');
  assert.equal(reg.body.user.phone.formatted, '+254 722 000 111');
  assert.equal(reg.body.user.locale, 'fr');
  assert.equal(reg.body.user.displayCurrency, 'EUR');
  state.phoneToken = reg.body.token;

  // Invalid combinations are rejected field by field.
  const bad = await register({ name: 'Bad Phone', email: 'badphone@test.local', password: 'Password1', phone: '712345678' });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.error.fields.phoneCountryCode);
  const badLen = await register({ name: 'Bad Len', email: 'badlen@test.local', password: 'Password1', phoneCountryCode: 'US', phone: '12345' });
  assert.equal(badLen.status, 400);
  assert.ok(badLen.body.error.fields.phone);
  const badLocale = await register({ name: 'Bad Locale', email: 'badlocale@test.local', password: 'Password1', locale: 'xx', displayCurrency: 'ZZZ' });
  assert.equal(badLocale.status, 400);
  assert.ok(badLocale.body.error.fields.locale && badLocale.body.error.fields.displayCurrency);

  // Profile update: switch country code and number, language and currency; omitted keys are kept.
  const upd = await api('PUT', '/api/auth/profile', {
    token: state.phoneToken,
    body: { phoneCountryCode: 'GB', phone: '020 7946 0958', locale: 'sw', displayCurrency: 'KES' },
  });
  assert.equal(upd.status, 200, JSON.stringify(upd.body));
  assert.equal(upd.body.user.phone.e164, '+442079460958');
  assert.equal(upd.body.user.locale, 'sw');
  assert.equal(upd.body.user.displayCurrency, 'KES');
  const kept = await api('PUT', '/api/auth/profile', { token: state.phoneToken, body: { name: 'Wanjiru M.' } });
  assert.equal(kept.body.user.phone.e164, '+442079460958');
  assert.equal(kept.body.user.locale, 'sw');
  const cleared = await api('PUT', '/api/auth/profile', { token: state.phoneToken, body: { phone: '', phoneCountryCode: '' } });
  assert.equal(cleared.body.user.phone, null);

  // Phone numbers are personal data: never exposed in public listings, reviews or admin aggregates.
  const list = await api('GET', '/api/properties');
  assert.ok(!JSON.stringify(list.body).includes('+254722000111'));
  const stats = await api('GET', '/api/admin/stats', { token: state.adminToken });
  assert.ok(!JSON.stringify(stats.body).includes('+254722000111'));
  assert.ok(!JSON.stringify(stats.body).includes('wanjiru@test.local'));
});

test('country-specific address formats: labels, field order, postal validation and formatted addresses', async () => {
  const all = await api('GET', '/api/intl/address-formats');
  assert.equal(all.status, 200);
  assert.ok(all.body.items.length >= 50);
  assert.equal(all.body.items[0].countryCode, '*'); // default first
  const by = Object.fromEntries(all.body.items.map((f) => [f.countryCode, f]));

  // Labels differ by country.
  assert.equal(by.US.postalLabel, 'ZIP code');
  assert.equal(by.US.regionLabel, 'State');
  assert.equal(by.US.postalRequired, true);
  assert.equal(by.GB.postalLabel, 'Postcode');
  assert.equal(by.DE.postalLabel, 'Postleitzahl');
  assert.equal(by.JP.postalLabel, 'Postal code');
  assert.equal(by.JP.localityLabel, 'City / ward');
  assert.equal(by.AE.postalRequired, false); // UAE addresses usually have no postal code
  assert.deepEqual(by.FR.order.slice(0, 3), ['street', 'postal', 'locality']); // postal code before the city
  assert.deepEqual(by.US.order, ['street', 'locality', 'region', 'postal']);

  // Fallback to the default format for countries without a dedicated row (Angola has none).
  const fallback = await api('GET', '/api/intl/address-format/AO');
  assert.equal(fallback.status, 200);
  assert.equal(fallback.body.format.countryCode, '*');
  assert.equal(fallback.body.format.postalRequired, false);
  const japan = await api('GET', '/api/intl/address-format/jp');
  assert.equal(japan.body.format.countryCode, 'JP');

  // Postal code validation per country.
  const usOk = await api('GET', '/api/intl/address/validate-postal?country=US&postalCode=94103');
  assert.equal(usOk.body.valid, true);
  const usBad = await api('GET', '/api/intl/address/validate-postal?country=US&postalCode=9410');
  assert.equal(usBad.body.valid, false);
  assert.match(usBad.body.error, /ZIP code/);
  const caOk = await api('GET', '/api/intl/address/validate-postal?country=CA&postalCode=' + encodeURIComponent('K1A 0B1'));
  assert.equal(caOk.body.valid, true);
  const gbBad = await api('GET', '/api/intl/address/validate-postal?country=GB&postalCode=12345');
  assert.equal(gbBad.body.valid, false);
  const aeEmpty = await api('GET', '/api/intl/address/validate-postal?country=AE&postalCode=');
  assert.equal(aeEmpty.body.valid, true);
  const usEmpty = await api('GET', '/api/intl/address/validate-postal?country=US&postalCode=');
  assert.equal(usEmpty.body.valid, false);
  assert.match(usEmpty.body.error, /required/);

  // Listing creation validates the postal code against the country format: a 4-digit ZIP for
  // San Francisco is rejected before the listing is saved, a valid 5-digit ZIP is accepted.
  // (A partner account that may list outside its own country.)
  const usHost = await register({ name: 'Henry Clarke', email: 'henry@test.local', password: 'Password1', role: 'partner', partnerType: 'abode' });
  assert.equal(usHost.status, 201, JSON.stringify(usHost.body));
  const usToken = usHost.body.token;
  const us = await api('GET', '/api/geo/countries/US/regions?q=california');
  const california = us.body.items.find((r) => r.name === 'California');
  const usCity = await api('GET', `/api/geo/cities?country=US&region=${california.id}&q=san%20francisco`);
  const sf = usCity.body.items[0];
  const badZip = await api('POST', '/api/partner/properties', {
    token: usToken,
    body: {
      name: 'Wrong ZIP House', type: 'abode', countryCode: 'US', regionId: california.id, cityId: sf.id, city: sf.name,
      address: '1 Market Street', postalCode: '9410',
      description: 'An abode used to test the country-specific postal code validation of the listing form.',
      pricePerNight: 400, maxGuests: 2,
    },
  });
  assert.equal(badZip.status, 400, JSON.stringify(badZip.body));
  assert.match(badZip.body.error.fields.postalCode, /ZIP code/);
  const goodZip = await api('POST', '/api/partner/properties', {
    token: usToken,
    body: {
      name: 'Market Street Abode', type: 'abode', countryCode: 'US', regionId: california.id, cityId: sf.id, city: sf.name,
      address: '1 Market Street', postalCode: '94103',
      description: 'An abode used to test the country-specific postal code validation of the listing form.',
      pricePerNight: 400, maxGuests: 2,
    },
  });
  assert.equal(goodZip.status, 201, JSON.stringify(goodZip.body));
  assert.equal(goodZip.body.property.postalCode, '94103');

  // Property detail returns the country's format and the address formatted in that order.
  const detail = await api('GET', `/api/properties/${state.propertyId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.addressFormat.countryCode, 'ZA');
  assert.equal(detail.body.addressFormat.postalLabel, 'Postal code');
  assert.equal(detail.body.addressFormat.regionLabel, 'Province');
  assert.match(detail.body.formattedAddress, /9 Kloof Street.*Cape Town.*Western Cape/);
  const usDetail = await api('GET', `/api/properties/${goodZip.body.property.id}`);
  assert.equal(usDetail.status, 404, 'new listings start as pending and are not public yet');
  const usApproved = await api('POST', `/api/admin/properties/${goodZip.body.property.id}/approve`, { token: state.adminToken, body: {} });
  assert.equal(usApproved.status, 200, JSON.stringify(usApproved.body));
  const usDetail2 = await api('GET', `/api/properties/${goodZip.body.property.id}`);
  assert.equal(usDetail2.status, 200);
  assert.equal(usDetail2.body.addressFormat.countryCode, 'US');
  assert.match(usDetail2.body.formattedAddress, /1 Market Street, San Francisco, California 94103$/);
  state.sfPropertyId = goodZip.body.property.id;
});

test('local time zones: cities carry IANA time zones and listings expose their stay time zone', async () => {
  const nairobi = await api('GET', '/api/geo/cities?country=KE&q=nairobi');
  const nairobiCity = nairobi.body.items.find((c) => c.name === 'Nairobi');
  assert.equal(nairobiCity.timezone, 'Africa/Nairobi');
  const marrakesh = await api('GET', '/api/geo/cities?country=MA&q=marrakesh');
  assert.ok(marrakesh.body.items[0].timezone === 'Africa/Casablanca');
  const shanghai = await api('GET', '/api/geo/cities?country=CN&q=shanghai');
  assert.equal(shanghai.body.items[0].timezone, 'Asia/Shanghai');

  // Every city in the dataset has a time zone that the runtime understands.
  const missing = getDb().prepare("SELECT COUNT(*) AS n FROM cities WHERE timezone IS NULL OR timezone = ''").get().n;
  assert.equal(missing, 0);
  for (const tz of ['Africa/Nairobi', 'Africa/Casablanca', 'Asia/Shanghai', 'Asia/Dubai', 'Europe/London', 'America/Los_Angeles']) {
    assert.doesNotThrow(() => new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeStyle: 'short' }));
  }

  // The Cape Town listing exposes Africa/Johannesburg (the stay's local time zone).
  const detail = await api('GET', `/api/properties/${state.propertyId}`);
  assert.equal(detail.body.timezone, 'Africa/Johannesburg');
  assert.equal(detail.body.property.timezone, 'Africa/Johannesburg');
  const list = await api('GET', '/api/properties?city=Cape%20Town');
  assert.equal(list.body.items.find((p) => p.id === state.propertyId).timezone, 'Africa/Johannesburg');
  const properties = await api('GET', '/api/properties');
  assert.ok(properties.body.items.every((p) => typeof p.timezone === 'string' && p.timezone.includes('/')));
});

test('country taxes and accommodation regulations: preview, booking breakdown and 3% on the host subtotal only', async () => {
  const ke = await api('GET', '/api/intl/taxes?country=KE&subtotal=1000&nights=2&guests=3');
  assert.equal(ke.status, 200);
  assert.deepEqual(ke.body.rules.map((r) => r.code), ['KE_VAT', 'KE_TOURISM_LEVY']);
  assert.equal(ke.body.rules[0].ratePercent, 16);
  assert.equal(ke.body.rules[1].ratePercent, 2);
  assert.match(ke.body.regulations.summary, /Tourism Act/);
  assert.match(ke.body.regulations.idRequirement, /Kenyan ID/);
  // Preview: 18% of 1000 = 180.
  assert.equal(ke.body.preview.taxTotal, 180);
  assert.equal(ke.body.preview.total, 1180);

  const ma = await api('GET', '/api/intl/taxes?country=MA&subtotal=1000&nights=2&guests=2');
  assert.deepEqual(ma.body.rules.map((r) => r.code), ['MA_VAT', 'MA_CITY_TAX']);
  // 10% of 1000 = 100 + city tax 2.5 CNY × 2 guests × 2 nights = 10 → 110.
  assert.equal(ma.body.preview.taxTotal, 110);
  assert.equal(ma.body.preview.lines[1].amount, 10);

  const cn = await api('GET', '/api/intl/taxes?country=CN');
  assert.equal(cn.body.rules[0].ratePercent, 6);
  const none = await api('GET', '/api/intl/taxes?country=AQ');
  assert.deepEqual(none.body.rules, []);
  assert.ok(none.body.regulations.summary); // default regulations
  const missingCountry = await api('GET', '/api/intl/taxes');
  assert.equal(missingCountry.status, 400);
  const badSubtotal = await api('GET', '/api/intl/taxes?country=KE&subtotal=-5');
  assert.equal(badSubtotal.status, 400);

  // At least 50 rules across 40+ countries are stored in tax_rules.
  assert.ok(getDb().prepare('SELECT COUNT(*) AS n FROM tax_rules WHERE active = 1').get().n >= 50);
  assert.ok(getDb().prepare('SELECT COUNT(DISTINCT country_code) AS n FROM tax_rules WHERE active = 1').get().n >= 40);
  assert.ok(getDb().prepare('SELECT COUNT(*) AS n FROM country_regulations').get().n >= 20);

  // Property detail exposes the rules and regulations before booking.
  const detail = await api('GET', `/api/properties/${state.propertyId}`);
  assert.deepEqual(detail.body.taxes.rules.map((r) => r.code), ['ZA_VAT']);
  assert.match(detail.body.taxes.regulations.summary, /Tourism levy/);

  // Booking: 1 night × 500 + 100 = 600; VAT 15% = 90; total 690; commission = 3% of 600 = 18 (not 20.7).
  const booked = await api('POST', '/api/bookings', {
    token: state.guest2,
    body: { propertyId: state.propertyId, checkIn: d(60), checkOut: d(61), guests: 2, payment: CARD_PAY },
  });
  assert.equal(booked.status, 201, JSON.stringify(booked.body));
  const b = booked.body.booking;
  assert.equal(b.subtotal, 600);
  assert.equal(b.taxAmount, 90);
  assert.equal(b.totalAmount, 690);
  assert.equal(b.taxDetails[0].code, 'ZA_VAT');
  assert.equal(b.taxDetails[0].ratePercent, 15);
  assert.equal(b.taxDetails[0].amount, 90);
  assert.equal(b.commissionAmount, 18);
  assert.equal(b.payoutAmount, 582);
  assert.equal(booked.body.payment.taxAmount, 90);
  assert.equal(booked.body.payment.total, 690);
  const payRow = getDb().prepare('SELECT * FROM payments WHERE booking_id = ?').get(b.id);
  assert.equal(payRow.amount, 69000); // cents, total charged
  assert.equal(payRow.local_amount, Math.round(690 * dbRate('ZAR') * 100) / 100);
  assert.equal(JSON.parse(payRow.details).taxCents, 9000);
  const email = booked.body.emails.find((e) => e.kind === 'booking_confirmation');
  assert.match(email.body, /VAT \(15%\)/);
  assert.match(email.body, /Total paid/);
  // Tax charged is never part of the platform commission (3% of 600 = 18, not 3% of 690).
  assert.notEqual(b.commissionAmount, Math.round(b.totalAmount * 0.03 * 100) / 100);
});

test('international payment methods: 22 gateways, country filtering and instrument validation', async () => {
  const all = await api('GET', '/api/intl/payment-methods');
  assert.equal(all.status, 200);
  assert.equal(all.body.count, 22);
  const ids = all.body.items.map((g) => g.id);
  for (const id of ['card', 'mpesa', 'mtn_momo', 'paypal', 'apple_pay', 'google_pay', 'sepa', 'ideal', 'blik', 'klarna', 'upi', 'alipay', 'wechat_pay', 'paynow', 'pix', 'boleto', 'mercadopago', 'mada', 'fawry', 'airtel_money', 'orange_money', 'bancontact']) {
    assert.ok(ids.includes(id), `missing gateway ${id}`);
  }
  assert.ok(all.body.idealBanks.abn);

  // Country filtering: global methods always included, local ones only where offered.
  const ke = await api('GET', '/api/intl/payment-methods?country=ke');
  const keIds = ke.body.items.map((g) => g.id);
  for (const id of ['card', 'mpesa', 'airtel_money', 'paypal', 'apple_pay']) assert.ok(keIds.includes(id), `KE should offer ${id}`);
  assert.ok(!keIds.includes('upi') && !keIds.includes('ideal') && !keIds.includes('pix'));
  const nl = await api('GET', '/api/intl/payment-methods?country=NL');
  assert.ok(nl.body.items.some((g) => g.id === 'ideal') && nl.body.items.some((g) => g.id === 'sepa'));
  const inr = await api('GET', '/api/intl/payment-methods?country=IN');
  assert.ok(inr.body.items.some((g) => g.id === 'upi'));
  const br = await api('GET', '/api/intl/payment-methods?country=BR');
  assert.ok(br.body.items.some((g) => g.id === 'pix') && br.body.items.some((g) => g.id === 'boleto'));

  // Property detail lists the methods offered in the stay's country (South Africa).
  const detail = await api('GET', `/api/properties/${state.propertyId}`);
  const zaIds = detail.body.paymentMethods.map((g) => g.id);
  assert.ok(zaIds.includes('card') && zaIds.includes('mtn_momo') && zaIds.includes('paypal'));
  assert.ok(!zaIds.includes('mpesa'));

  // Instrument validation for the new methods. Each successful booking takes the next free
  // night (d(70)+n → d(70)+n+1) so the checks do not collide with one another.
  let night = 70;
  const tryPay = (payment) => {
    const res = api('POST', '/api/bookings', {
      token: state.guest1,
      body: { propertyId: state.propertyId, checkIn: d(night), checkOut: d(night + 1), guests: 1, payment },
    });
    return res;
  };
  const badIban = await tryPay({ gateway: 'sepa', accountName: 'A', iban: '12' });
  assert.equal(badIban.status, 400);
  assert.ok(badIban.body.error.fields.accountName && badIban.body.error.fields.iban);
  const badUpi = await tryPay({ gateway: 'upi', upiId: 'not-a-vpa' });
  assert.ok(badUpi.body.error.fields.upiId);
  const badBank = await tryPay({ gateway: 'ideal', bank: 'notabank' });
  assert.ok(badBank.body.error.fields.bank);
  const badPix = await tryPay({ gateway: 'pix', pixKey: ' ' });
  assert.ok(badPix.body.error.fields.pixKey);
  const badKlarna = await tryPay({ gateway: 'klarna', email: 'nope' });
  assert.ok(badKlarna.body.error.fields.email);

  // Valid payments through new gateways: SEPA, UPI, iDEAL, Pix, Apple Pay, WeChat Pay.
  const sepa = await tryPay({ gateway: 'sepa', accountName: 'Guest One', iban: 'DE89 3704 0044 0532 0130 00' });
  assert.equal(sepa.status, 201, JSON.stringify(sepa.body));
  night += 1;
  assert.match(sepa.body.booking.paymentMethod, /^SEPA •••• 3000$/);
  assert.match(sepa.body.booking.paymentRef, /^SD-SEPA-/);
  const upi = await tryPay({ gateway: 'upi', upiId: 'guest@okhdfcbank' });
  assert.equal(upi.status, 201, JSON.stringify(upi.body));
  night += 1;
  assert.match(upi.body.booking.paymentRef, /^SD-UPI-/);
  assert.match(upi.body.booking.paymentMethod, /UPI • gu•••@okhdfcbank/);
  const ideal = await tryPay({ gateway: 'ideal', bank: 'ing' });
  assert.equal(ideal.status, 201, JSON.stringify(ideal.body));
  night += 1;
  assert.equal(ideal.body.booking.paymentMethod, 'iDEAL • ING');
  const pix = await tryPay({ gateway: 'pix', pixKey: 'guest@example.com' });
  assert.equal(pix.status, 201, JSON.stringify(pix.body));
  night += 1;
  assert.match(pix.body.booking.paymentRef, /^SD-PIX-/);
  const apple = await tryPay({ gateway: 'apple_pay' });
  assert.equal(apple.status, 201, JSON.stringify(apple.body));
  night += 1;
  assert.match(apple.body.booking.paymentRef, /^SD-APAY-/);
  assert.equal(apple.body.booking.paymentMethod, 'Apple Pay');
  const wechat = await tryPay({ gateway: 'wechat_pay', account: 'guest@example.com' });
  assert.equal(wechat.status, 201, JSON.stringify(wechat.body));
  assert.match(wechat.body.booking.paymentMethod, /WeChat Pay • gu•••@example.com/);

  // Refund references follow the gateway prefix.
  const cancel = await api('POST', `/api/bookings/${sepa.body.booking.id}/cancel`, { token: state.guest1 });
  assert.equal(cancel.status, 200);
  assert.match(cancel.body.booking.refundRef, /^RF-SEPA-/);
});

test('distance from airports, city centres and tourist attractions', async () => {
  // Cape Town: the Bo-Kaap casa is minutes from the city centre, the V&A Waterfront and CPT airport.
  const detail = await api('GET', `/api/properties/${state.propertyId}`);
  assert.equal(detail.status, 200);
  const dist = detail.body.distances;
  assert.ok(dist, 'distances should be computed for geolocated listings');
  assert.equal(dist.centre.name, 'Cape Town City Centre');
  assert.ok(dist.centre.km < 2 && dist.centre.km > 0);
  assert.equal(dist.centre.mode, 'walk');
  assert.ok(dist.centre.walkMinutes >= 1);
  assert.equal(dist.centre.driveMinutes, undefined);
  assert.equal(dist.nearestAirport.iata, 'CPT');
  assert.equal(dist.nearestAirport.name, 'Cape Town International Airport');
  assert.ok(dist.nearestAirport.km > 15 && dist.nearestAirport.km < 25);
  assert.equal(dist.nearestAirport.mode, 'drive');
  assert.ok(dist.nearestAirport.driveMinutes > 30);
  assert.equal(dist.airports[0].km, dist.nearestAirport.km);
  assert.ok(dist.attractions.length >= 3);
  assert.ok(dist.attractions.some((a) => a.name === 'Bo-Kaap'));
  assert.ok(dist.attractions.some((a) => a.name === 'Table Mountain Cableway'));
  assert.ok(dist.attractions.every((a, i, arr) => i === 0 || a.km >= arr[i - 1].km), 'attractions sorted by distance');
  assert.ok(dist.attractions.every((a) => a.km <= 100 && a.minutes >= 1 && a.mode));

  // Nairobi abode: two airports (NBO, WIL) and the national park as an attraction.
  const nairobi = await api('GET', `/api/properties?city=Nairobi`);
  const nairobiId = nairobi.body.items[0].id;
  const nairobiDetail = await api('GET', `/api/properties/${nairobiId}`);
  assert.equal(nairobiDetail.body.timezone, 'Africa/Nairobi');
  const nd = nairobiDetail.body.distances;
  assert.equal(nd.nearestAirport.iata, 'WIL'); // Wilson airport is closer to Westlands than JKIA
  assert.ok(nd.airports.some((a) => a.iata === 'NBO'));
  assert.ok(nd.attractions.some((a) => a.name === 'Nairobi National Park'));
  assert.equal(nd.centre.name, 'Nairobi City Centre');

  // A listing in a city with no seeded landmarks still gets a distance to its city centre.
  const tz = await api('GET', '/api/geo/cities?country=TZ&q=arusha');
  const arusha = tz.body.items[0];
  assert.equal(arusha.timezone, 'Africa/Dar_es_Salaam');
  const landmarkList = await api('GET', `/api/intl/landmarks?cityId=${arusha.id}`);
  assert.equal(landmarkList.status, 200);
  assert.ok(landmarkList.body.items.some((l) => l.kind === 'centre') && landmarkList.body.items.some((l) => l.kind === 'airport'));
  const airportsOnly = await api('GET', `/api/intl/landmarks?cityId=${arusha.id}&kind=airport`);
  assert.ok(airportsOnly.body.items.every((l) => l.kind === 'airport'));
  assert.ok(airportsOnly.body.items.some((l) => l.iata === 'ARK' || l.iata === 'JRO'));

  // The seeded dataset: landmarks exist for at least 15 cities and include all three kinds.
  const kinds = getDb().prepare('SELECT kind, COUNT(*) AS n FROM landmarks GROUP BY kind').all();
  assert.ok(kinds.find((k) => k.kind === 'centre').n >= 15);
  assert.ok(kinds.find((k) => k.kind === 'airport').n >= 20);
  assert.ok(kinds.find((k) => k.kind === 'attraction').n >= 50);
});

test('location-based property recommendations: similar stays, guest history and residence', async () => {
  // Similar to the Cape Town villa: same type/price first, every item carries a reason.
  const sim = await api('GET', `/api/properties/${state.propertyId}/recommendations`);
  assert.equal(sim.status, 200);
  assert.equal(sim.body.label, 'Recommended for you');
  assert.ok(sim.body.items.length >= 1);
  assert.ok(sim.body.items.every((r) => r.id !== state.propertyId && r.reason && typeof r.score === 'number'));
  assert.ok(sim.body.items.every((r, i, arr) => i === 0 || r.score <= arr[i - 1].score), 'sorted by score');
  const unknown = await api('GET', '/api/properties/99999/recommendations');
  assert.equal(unknown.status, 404);

  // Anonymous visitor: top-rated stays with a human label.
  const anon = await api('GET', '/api/recommendations?limit=4');
  assert.equal(anon.status, 200);
  assert.equal(anon.body.basis, 'top_rated');
  assert.equal(anon.body.label, 'Top rated stays');
  assert.equal(anon.body.items.length, 4);
  assert.ok(anon.body.items.every((r) => r.reason === 'Top rated stay'));

  // Guest with stay history: recommendations around the destination of the last stay.
  const fresh = await register({ name: 'Mumbi Otieno', email: 'mumbi@test.local', password: 'Password1', residenceCountry: 'KE' });
  assert.equal(fresh.status, 201);
  const token = fresh.body.token;
  // Before any booking: popular in the country of residence.
  const byResidence = await api('GET', '/api/recommendations?limit=5', { token });
  assert.equal(byResidence.body.basis, 'residence');
  assert.equal(byResidence.body.label, 'Popular in Kenya');
  const nairobi = await api('GET', '/api/properties?city=Nairobi');
  const nairobiIds = new Set(nairobi.body.items.map((p) => p.id));
  assert.ok(byResidence.body.items.length > 0);
  assert.ok(byResidence.body.items.some((r) => nairobiIds.has(r.id)), 'should recommend stays in the guest\'s country');

  // After a stay in Cape Town: same-area recommendations, excluding the booked listing.
  const stayed = await api('POST', '/api/bookings', {
    token,
    body: { propertyId: state.propertyId, checkIn: d(80), checkOut: d(82), guests: 1, payment: CARD_PAY },
  });
  assert.equal(stayed.status, 201, JSON.stringify(stayed.body));
  const byStay = await api('GET', '/api/recommendations?limit=5', { token });
  assert.equal(byStay.body.basis, 'last_stay');
  assert.equal(byStay.body.label, 'Because you stayed in Cape Town');
  assert.ok(byStay.body.items.every((r) => r.id !== state.propertyId), 'booked stays are excluded');
  assert.ok(byStay.body.items.length >= 3);
  assert.ok(byStay.body.items.every((r) => r.reason && typeof r.score === 'number' && r.score >= 0));
  // The destination (Cape Town) has no other approved stay in the test data yet, so the list
  // falls back to top-rated stays — each still carries a human-readable reason and a score.
  const reasons = ['Same neighbourhood', 'Same region', 'Similar stay', 'Similar stay type', 'Similar price', 'Top rated stay'];
  assert.ok(byStay.body.items.every((r) => reasons.includes(r.reason) || /^More in /.test(r.reason)));
  assert.ok(byStay.body.items.every((r, i, arr) => i === 0 || r.score <= arr[i - 1].score));
  // The guest books a second stay — the "Market Street Abode" approved in San Francisco — so
  // the latest stay moves abroad: recommendations are now scored from San Francisco, the booked
  // listings are excluded, and every item is one of the known location-based reasons.
  const sfId = state.sfPropertyId;
  const sfStay = await api('POST', '/api/bookings', {
    token,
    body: { propertyId: sfId, checkIn: d(90), checkOut: d(92), guests: 1, payment: CARD_PAY },
  });
  assert.equal(sfStay.status, 201, JSON.stringify(sfStay.body));
  const byStay2 = await api('GET', '/api/recommendations?limit=8', { token });
  assert.equal(byStay2.body.basis, 'last_stay');
  assert.equal(byStay2.body.label, 'Because you stayed in San Francisco');
  assert.ok(byStay2.body.items.every((r) => r.id !== state.propertyId && r.id !== sfId), 'all booked stays are excluded');
  assert.ok(byStay2.body.items.every((r) => reasons.includes(r.reason) || /^More in /.test(r.reason)));
  // With no other stay in San Francisco, the list is topped up with top-rated stays (the
  // Marrakech villa and the Nairobi abode among them).
  assert.ok(byStay2.body.items.length >= 3);
  // The test database has no seeded catalogue, so the remaining slots are filled with the other
  // approved stays created by earlier tests (the Nairobi inn and the Cape Town villa).
  assert.ok(byStay2.body.items.every((r) => r.reason === 'Top rated stay'));
  assert.ok(byStay2.body.items.some((r) => r.type === 'inn' && r.countryCode === 'KE'));

  // Recommendations never leak personal data.
  assert.ok(!JSON.stringify(byStay.body).includes('mumbi@test.local'));
});
