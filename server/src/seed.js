import fs from 'node:fs';
import { config } from './config.js';
import { getDb, closeDb } from './db.js';
import { hashPassword } from './auth.js';
import { addDays, nightsBetween, todayStr } from './utils.js';
import { cityInfo } from './currencies.js';
import { currencyForCountry, rateFor, convertCents } from './intl/currencies.js';
import { parsePhone } from './intl/phone.js';
import { computeTaxes } from './intl/taxes.js';
import { intlDataCounts } from './intl/data.js';
import { addCoins, coinsForBooking, evaluateAwards, couponDiscountCents, FEEDBACK_COINS } from './rewards.js';
import {
  queueBookingConfirmedEmails,
  queueBookingCancelledEmail,
  queueReviewRequestEmail,
  queueReviewEmails,
  queueWelcomeEmail,
} from './mailer.js';

/**
 * Seeds demo data. Safe to run repeatedly: it only inserts when the database is empty.
 * Use `npm run reset` (node src/seed.js --reset) to delete the database file and rebuild it.
 */

if (process.argv.includes('--reset')) {
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = config.dbPath + suffix;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  console.log(`Removed database at ${config.dbPath}`);
}

const db = getDb();
const existing = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
if (existing > 0) {
  console.log(`Database already has ${existing} users. Run "npm run reset" to rebuild the demo data.`);
  process.exit(0);
}

const today = todayStr();
const d = (offset) => addDays(today, offset);

const insertUser = db.prepare(
  'INSERT INTO users (name, email, password_hash, role, partner_type) VALUES (?, ?, ?, ?, ?)'
);
const setUserIntl = db.prepare(
  'UPDATE users SET phone_country_code = ?, phone_national = ?, phone_e164 = ?, locale = ?, display_currency = ? WHERE id = ?'
);
/** Sets a seeded user's international phone (dial code + national number), interface language and display currency. */
function setUserIntlPrefs(userId, phoneCountry, phone, locale, displayCurrency) {
  const parsed = parsePhone(db, { countryCode: phoneCountry, phone });
  if (!parsed.value) throw new Error(`Seed phone ${phoneCountry} ${phone} is invalid: ${JSON.stringify(parsed.fields)}`);
  setUserIntl.run(parsed.value.countryCode, parsed.value.national, parsed.value.e164, locale, displayCurrency, userId);
}
const insertProperty = db.prepare(
  `INSERT INTO properties
     (owner_id, name, type, city, address, country_code, region_id, district_id, city_id, postal_code, latitude, longitude,
      description, price_per_night, cleaning_fee, max_guests, bedrooms,
      amenities, photos, suggested_grade, grade, status, rejection_reason)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);

/** Looks up a city (and its region/district) in the imported geo dataset for seeding. */
const findGeoCity = db.prepare(`
  SELECT ci.id, ci.name, ci.admin1_id, ci.admin2_id, ci.latitude, ci.longitude
  FROM cities ci
  WHERE ci.country_code = ? AND (ci.name = ? COLLATE NOCASE OR ci.ascii_name = ? COLLATE NOCASE)
  ORDER BY ci.population DESC LIMIT 1
`);
function geoCity(countryCode, cityName) {
  const row = findGeoCity.get(countryCode, cityName, cityName);
  if (!row) throw new Error(`Geo dataset has no city "${cityName}" in ${countryCode}. Run "npm run geo:update".`);
  return row;
}

const nationalityId = (code) => {
  const row = db.prepare('SELECT id FROM nationalities WHERE code = ?').get(code);
  if (!row) throw new Error(`Geo dataset has no nationality "${code}".`);
  return row.id;
};
const setUserResidence = db.prepare(
  `UPDATE users SET residence_country_code = ?, residence_region_id = ?, residence_city_id = ?, residence_city = ? WHERE id = ?`
);
const addUserNationality = db.prepare('INSERT OR IGNORE INTO user_nationalities (user_id, nationality_id) VALUES (?, ?)');

/** Sets a seeded user's country of residence and nationalities (separate concepts). */
function setUserLocation(userId, countryCode, cityName, nationalityCodes) {
  const city = geoCity(countryCode, cityName);
  setUserResidence.run(countryCode, city.admin1_id, city.id, city.name, userId);
  for (const code of nationalityCodes) addUserNationality.run(userId, nationalityId(code));
}
const insertBooking = db.prepare(
  `INSERT INTO bookings
     (property_id, guest_id, check_in, check_out, nights, guests, nightly_rate, cleaning_fee,
      discount_amount, coupon_code, subtotal, tax_amount, tax_details, total_amount,
      commission_rate, commission_amount, payout_amount, currency, fx_rate,
      payment_currency, payment_amount, payment_rate,
      payment_gateway, payment_ref, payment_method, payment_status, paid_at,
      refund_ref, refunded_at, status, guest_checked_in_at, host_checked_in_at,
      guest_checked_out_at, host_checked_out_at, cancelled_by, cancelled_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);

const PAY_METHODS = {
  card: ['Visa •••• 4242', 'SD-CARD-7F3A21'],
  mpesa: ['M-Pesa ••• 482', 'SD-MPESA-91C0D4'],
  mtn_momo: ['MTN MoMo ••• 517', 'SD-MOMO-3B77E2'],
  paypal: ['PayPal al•••@guest.test', 'SD-PP-A10F58'],
};

const seed = db.transaction(() => {
  // --- Accounts -------------------------------------------------------------
  // partner_type 'abode' = Abode host (lists Abodes, Villas and Casas), 'inn' = Inn partner (lists Inns)
  const adminId = insertUser.run('Platform Admin', 'admin@staydirect.local', hashPassword('Admin123!'), 'admin', null).lastInsertRowid;
  const mariaId = insertUser.run('Maria Chen', 'maria@homes.test', hashPassword('Partner123!'), 'partner', 'abode').lastInsertRowid;
  const lakesideId = insertUser.run('Lakeside Inn Group', 'hotel@staydirect.test', hashPassword('Partner123!'), 'partner', 'inn').lastInsertRowid;
  const alexId = insertUser.run('Alex Wang', 'alex@guest.test', hashPassword('Guest123!'), 'guest', null).lastInsertRowid;
  const priyaId = insertUser.run('Priya Nair', 'priya@guest.test', hashPassword('Guest123!'), 'guest', null).lastInsertRowid;

  // --- Residence and nationality (kept separate; nationality supports multiple entries) --------
  setUserLocation(adminId, 'CN', 'Beijing', ['CN']);
  setUserLocation(mariaId, 'KE', 'Nairobi', ['CN']); // lives in Nairobi, Chinese national
  setUserLocation(lakesideId, 'CN', 'Hangzhou', ['CN']);
  setUserLocation(alexId, 'CN', 'Shanghai', ['CN']);
  // Priya holds two citizenships — the join table stores both.
  setUserLocation(priyaId, 'KE', 'Nairobi', ['IN', 'KE']);

  // --- International preferences: phone (dial code + national number), language, display currency ---
  setUserIntlPrefs(adminId, 'CN', '13800138000', 'en', 'CNY');
  setUserIntlPrefs(mariaId, 'KE', '712345678', 'en', 'KES');
  setUserIntlPrefs(lakesideId, 'CN', '13800138001', 'en', 'CNY');
  setUserIntlPrefs(alexId, 'CN', '13800138002', 'en', 'USD');
  setUserIntlPrefs(priyaId, 'IN', '9876543210', 'en', 'INR');

  // --- Listings (prices set in base CNY, stored as cents; displayed in local currency) ---
  // [ownerId, name, type, city, address, description, price, cleaning, maxGuests, bedrooms,
  //  amenities, suggestedGrade, grade (official, null = not graded yet), status, rejectionReason]
  const properties = [
    // --- Abode host: Abode, Villa and Casa listings across Africa and China ---
    [mariaId, 'Riverside Loft Abode', 'abode', 'Nairobi', 'Riverside Drive, Westlands',
      'A bright two-bedroom abode on the sixth floor with a sunny balcony overlooking the green Westlands streets. Ten minutes on foot to the matatu hub, with a bakery and a 24-hour shop downstairs.',
      680, 120, 4, 2, ['Wi-Fi', 'Kitchen', 'Washer', 'Air conditioning', 'Balcony'], 4, 4, 'approved', null],
    [mariaId, 'Riad Olive Grove Villa', 'villa', 'Marrakech', '12 Derb Sidi Bouloukat, Medina',
      'A luxurious three-bedroom villa with a private plunge pool, an olive-shaded courtyard and a rooftop terrace facing the Atlas Mountains. Breakfast is served in the garden every morning.',
      1680, 220, 6, 3, ['Wi-Fi', 'Plunge pool', 'Kitchen', 'Air conditioning', 'Courtyard', 'Breakfast included'], 5, 5, 'approved', null],
    [mariaId, 'Bo-Kaap Courtyard Casa', 'casa', 'Cape Town', '24 Rose Street, Bo-Kaap',
      'A character-filled casa in the colourful Bo-Kaap quarter: one bedroom, a private courtyard with a braai and a kitchen made for slow mornings. Table Mountain views from the stoep.',
      890, 90, 2, 1, ['Wi-Fi', 'Kitchen', 'Courtyard', 'Mountain view', 'Air conditioning'], 3, 3, 'approved', null],
    [mariaId, 'Kilimani Garden Abode', 'abode', 'Nairobi', '9 Dennis Pritt Road, Kilimani',
      'A calm two-bedroom abode set in a leafy garden compound in Kilimani. Fast fibre Wi-Fi, a dedicated work desk and a backup water tank keep remote workers happy all week.',
      540, 80, 3, 2, ['Wi-Fi', 'Kitchen', 'Garden', 'Free parking', 'Washer'], 4, 4, 'approved', null],
    [mariaId, 'Lagos Island Palm Casa', 'casa', 'Lagos', '7 Bourdillon Road, Ikoyi',
      'A newly finished casa on Lagos Island with a palm-lined terrace, two bedrooms and a generator-backed power supply. Ten minutes from the Ikoyi link bridge and Victoria Island.',
      620, 70, 4, 2, ['Wi-Fi', 'Kitchen', 'Terrace', 'Free parking', 'Air conditioning'], 4, null, 'pending', null],

    // --- Inn partner: Inn listings ---
    [lakesideId, 'Lakeside Boutique Inn — Deluxe King', 'inn', 'Hangzhou', '1 Beishan Road, Xihu District',
      'A deluxe king room on the lake side of our boutique inn, with floor-to-ceiling windows, a rain shower and a generous breakfast buffet. Guests enjoy free access to the indoor pool and fitness centre.',
      880, 0, 2, 1, ['Breakfast included', 'Pool', 'Gym', 'Parking', 'Wi-Fi'], 4, 4, 'approved', null],
    [lakesideId, 'Lakeside Inn — Family Suite', 'inn', 'Hangzhou', '1 Beishan Road, Xihu District',
      'A spacious two-bedroom suite designed for families: one king bed, two twin beds, a lounge area and a kids welcome kit on arrival. Breakfast for four and pool access are included in the room rate.',
      1280, 0, 4, 2, ['Breakfast included', 'Pool', 'Kids club', 'Parking', 'Wi-Fi'], 4, 4, 'approved', null],
    [lakesideId, 'Harbor View Business Inn', 'inn', 'Shanghai', '168 Zhongshan East Road, Huangpu District',
      'A smart business inn facing the harbor, with a work desk, high-speed Wi-Fi and a meeting room on the second floor. The Bund is a ten-minute walk away and the metro is right outside the door.',
      760, 0, 2, 1, ['Breakfast included', 'Meeting room', 'Gym', 'Wi-Fi'], 3, 3, 'approved', null],
    [lakesideId, 'Nile Corniche Inn — Garden Twin', 'inn', 'Cairo', '15 Corniche El Nil, Garden City',
      'A calm twin room overlooking the inn garden on the Nile Corniche, with two single beds, a writing desk and breakfast included. Newly renovated and waiting for review and grading.',
      620, 0, 2, 1, ['Breakfast included', 'Garden view', 'Wi-Fi'], 3, null, 'pending', null],
  ];

  // Photos for each seeded stay (files live in client/public/stays, served at /stays/<file>.jpg).
  // The first photo is the cover shown on cards; the rest fill the detail-page gallery.
  const PROPERTY_PHOTOS = {
    'Riverside Loft Abode': ['/stays/riverside-loft-abode-1.jpg', '/stays/riverside-loft-abode-2.jpg'],
    'Riad Olive Grove Villa': ['/stays/riad-olive-grove-villa-1.jpg', '/stays/riad-olive-grove-villa-2.jpg', '/stays/riad-olive-grove-villa-3.jpg'],
    'Bo-Kaap Courtyard Casa': ['/stays/bo-kaap-courtyard-casa-1.jpg', '/stays/bo-kaap-courtyard-casa-2.jpg', '/stays/bo-kaap-courtyard-casa-3.jpg'],
    'Kilimani Garden Abode': ['/stays/kilimani-garden-abode-1.jpg', '/stays/kilimani-garden-abode-2.jpg'],
    'Lagos Island Palm Casa': ['/stays/lagos-island-palm-casa-1.jpg', '/stays/lagos-island-palm-casa-2.jpg'],
    'Lakeside Boutique Inn — Deluxe King': ['/stays/lakeside-boutique-inn-1.jpg', '/stays/lakeside-boutique-inn-2.jpg', '/stays/lakeside-boutique-inn-3.jpg'],
    'Lakeside Inn — Family Suite': ['/stays/lakeside-inn-family-suite-1.jpg', '/stays/lakeside-inn-family-suite-2.jpg', '/stays/lakeside-inn-family-suite-3.jpg'],
    'Harbor View Business Inn': ['/stays/harbor-view-business-inn-1.jpg', '/stays/harbor-view-business-inn-2.jpg', '/stays/harbor-view-business-inn-3.jpg'],
    'Nile Corniche Inn — Garden Twin': ['/stays/nile-corniche-inn-1.jpg', '/stays/nile-corniche-inn-2.jpg', '/stays/nile-corniche-inn-3.jpg'],
  };

  // Structured location for each seeded listing: [country, GeoNames city, postal code, lat, lng].
  // Coordinates are placed in the actual neighbourhood of each stay (Westlands, Bo-Kaap, Ikoyi…)
  // so the proximity search returns sensible distances.
  const PROPERTY_GEO = {
    'Riverside Loft Abode': ['KE', 'Nairobi', '00100', -1.2676, 36.8032],
    'Riad Olive Grove Villa': ['MA', 'Marrakesh', '40000', 31.6258, -7.9891],
    'Bo-Kaap Courtyard Casa': ['ZA', 'Cape Town', '8001', -33.9205, 18.4147],
    'Kilimani Garden Abode': ['KE', 'Nairobi', '00100', -1.2921, 36.786],
    'Lagos Island Palm Casa': ['NG', 'Lagos', '101233', 6.452, 3.432],
    'Lakeside Boutique Inn — Deluxe King': ['CN', 'Hangzhou', '310000', 30.25, 120.14],
    'Lakeside Inn — Family Suite': ['CN', 'Hangzhou', '310000', 30.248, 120.144],
    'Harbor View Business Inn': ['CN', 'Shanghai', '200002', 31.24, 121.49],
    'Nile Corniche Inn — Garden Twin': ['EG', 'Cairo', '11511', 30.035, 31.23],
  };

  const propertyIds = properties.map((p) => {
    const geo = PROPERTY_GEO[p[1]];
    const city = geo ? geoCity(geo[0], geo[1]) : null;
    return insertProperty.run(
      p[0], p[1], p[2], p[3], p[4],
      geo?.[0] ?? null, city?.admin1_id ?? null, city?.admin2_id ?? null, city?.id ?? null,
      geo?.[2] ?? null, geo?.[3] ?? null, geo?.[4] ?? null,
      p[5], p[6] * 100, p[7] * 100, p[8], p[9], JSON.stringify(p[10]), JSON.stringify(PROPERTY_PHOTOS[p[1]] || []),
      p[11], p[12], p[13], p[14]
    ).lastInsertRowid;
  });

  // --- A host-blocked range --------------------------------------------------
  db.prepare('INSERT INTO blocked_dates (property_id, start_date, end_date, reason) VALUES (?, ?, ?, ?)')
    .run(propertyIds[1], d(20), d(24), 'Annual courtyard maintenance');

  // --- Coupons ---------------------------------------------------------------
  const insertCoupon = db.prepare(
    `INSERT INTO coupons (user_id, code, label, kind, value, min_spend, max_discount, source, status, expires_at, used_booking_id, used_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  // Alex: active welcome coupon (10% off, max ¥100) + a used ¥30 coupon on a past stay.
  insertCoupon.run(alexId, 'WELCOME10', 'Welcome gift: 10% off (max ¥100)', 'percent', 10, 30000, 10000, 'welcome', 'active', d(90), null, null);
  const save30Id = insertCoupon.run(alexId, 'SAVE30', '¥30 off a past stay', 'fixed', 3000, 10000, null, 'promo', 'used', d(-10), null, `${d(-31)} 09:12:00`).lastInsertRowid;
  // Priya: active ¥50 coupon for her next booking.
  insertCoupon.run(priyaId, 'STAY50', '¥50 off your next stay', 'fixed', 5000, 20000, null, 'promo', 'active', d(60), null, null);
  const save30 = db.prepare('SELECT * FROM coupons WHERE id = ?').get(save30Id);

  // Welcome emails for the seeded travelers (matching their welcome coupons).
  const welcomeAlex = db.prepare("SELECT * FROM coupons WHERE code = 'WELCOME10'").get();
  const stay50 = db.prepare("SELECT * FROM coupons WHERE code = 'STAY50'").get();
  queueWelcomeEmail(db, { id: alexId, name: 'Alex Wang', email: 'alex@guest.test' }, welcomeAlex);
  queueWelcomeEmail(db, { id: priyaId, name: 'Priya Nair', email: 'priya@guest.test' }, stay50);

  // --- Bookings (paid through the integrated gateways) -----------------------
  const addBooking = ({
    propertyId, guestId, checkIn, checkOut, guests, status = 'confirmed',
    gateway = 'card', coupon = null, cancelledBy = null,
  }) => {
    const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId);
    const nights = nightsBetween(checkIn, checkOut);
    const gross = property.price_per_night * nights + property.cleaning_fee;
    const discount = coupon ? couponDiscountCents(coupon, gross) : 0;
    const subtotal = gross - discount;
    const commission = Math.round(subtotal * config.commissionRate);
    const payout = subtotal - commission;
    // Stay currency (ISO 4217 of the property's country) and rate from the exchange_rates table.
    const currency = currencyForCountry(db, property.country_code, cityInfo(property.city).currency);
    const fxRate = rateFor(db, currency);
    // Country-specific taxes (VAT/GST, city tax, levies) on top of the host's subtotal.
    const taxes = computeTaxes(db, property.country_code, { subtotalCents: subtotal, nights, guests });
    const taxCents = taxes.totalCents;
    const total = subtotal + taxCents;
    // The guest pays in their display currency (e.g. Alex in USD, Priya in INR).
    const guest = db.prepare('SELECT display_currency FROM users WHERE id = ?').get(guestId);
    const payCurrency = guest?.display_currency || currency;
    const payRate = rateFor(db, payCurrency);
    const payAmount = Math.round(convertCents(total, payRate) * 100) / 100;
    const [methodLabel, refBase] = PAY_METHODS[gateway];
    const suffix = `${1000 + Math.floor(Math.random() * 8999)}`;
    const paymentRef = `${refBase}-${suffix}`;
    const isCancelled = status === 'cancelled';
    const isCompleted = status === 'completed';
    const refundRef = isCancelled ? `RF-${paymentRef.slice(3)}` : null;
    const guestIn = isCompleted ? `${checkIn} 14:05:00` : null;
    const hostIn = isCompleted ? `${checkIn} 14:12:00` : null;
    const guestOut = isCompleted ? `${checkOut} 10:40:00` : null;
    const hostOut = isCompleted ? `${checkOut} 10:55:00` : null;

    const id = insertBooking.run(
      propertyId, guestId, checkIn, checkOut, nights, guests,
      property.price_per_night, property.cleaning_fee,
      discount, coupon ? coupon.code : null, subtotal, taxCents, JSON.stringify(taxes.lines), total,
      config.commissionRate, commission, payout,
      currency, fxRate, payCurrency, payAmount, payRate,
      gateway, paymentRef, methodLabel,
      isCancelled ? 'refunded' : 'paid',
      refundRef, isCancelled ? `${checkIn} 09:00:00` : null,
      status, guestIn, hostIn, guestOut, hostOut,
      cancelledBy, isCancelled ? `${checkIn} 09:00:00` : null
    ).lastInsertRowid;

    db.prepare(
      `INSERT INTO payments (booking_id, gateway, reference, method_label, amount, currency, local_amount,
                             charge_currency, charge_amount, charge_rate, status, details, refund_ref, refunded_at, refund_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${isCancelled ? "datetime('now')" : 'NULL'}, ?)`
    ).run(
      id, gateway, paymentRef, methodLabel, total, currency,
      Math.round(convertCents(total, fxRate) * 100) / 100,
      payCurrency, payAmount, payRate,
      isCancelled ? 'refunded' : 'paid',
      JSON.stringify(gateway === 'card' ? { brand: 'Visa', last4: '4242' } : { masked: methodLabel }),
      refundRef,
      isCancelled ? payAmount : null
    );

    if (coupon) {
      db.prepare('UPDATE coupons SET status = ?, used_booking_id = ?, used_at = ? WHERE id = ?')
        .run(isCancelled ? 'active' : 'used', isCancelled ? null : id, isCancelled ? null : `${d(-31)} 09:12:00`, coupon.id);
    }

    // Emails + coins (cancelled bookings are refunded and earn no coins).
    if (isCancelled) {
      queueBookingConfirmedEmails(db, id, { coinsEarned: 0 });
      queueBookingCancelledEmail(db, id, { refundRef, cancelledBy: cancelledBy || 'guest' });
      return id;
    }
    const coinsEarned = coinsForBooking(subtotal);
    addCoins(db, guestId, coinsEarned, `Booking #${id} reward`, id);
    queueBookingConfirmedEmails(db, id, { coinsEarned });
    if (isCompleted) queueReviewRequestEmail(db, id);
    return id;
  };

  // Completed stays (past) — the first one carries Alex's used ¥30 coupon.
  const completedRiverside = addBooking({ propertyId: propertyIds[0], guestId: priyaId, checkIn: d(-12), checkOut: d(-9), guests: 2, status: 'completed', gateway: 'mpesa' });
  const completedHarbor = addBooking({ propertyId: propertyIds[7], guestId: alexId, checkIn: d(-30), checkOut: d(-28), guests: 1, status: 'completed', gateway: 'card', coupon: save30 });

  // Upcoming confirmed stays
  addBooking({ propertyId: propertyIds[5], guestId: alexId, checkIn: d(5), checkOut: d(7), guests: 2, status: 'confirmed', gateway: 'paypal' });
  addBooking({ propertyId: propertyIds[5], guestId: priyaId, checkIn: d(3), checkOut: d(5), guests: 1, status: 'confirmed', gateway: 'card' });
  addBooking({ propertyId: propertyIds[1], guestId: priyaId, checkIn: d(10), checkOut: d(12), guests: 4, status: 'confirmed', gateway: 'card' });
  addBooking({ propertyId: propertyIds[3], guestId: alexId, checkIn: d(6), checkOut: d(8), guests: 2, status: 'confirmed', gateway: 'mpesa' });
  // A stay starting today so the two-sided check-in can be tried right away (Alex).
  addBooking({ propertyId: propertyIds[2], guestId: alexId, checkIn: d(0), checkOut: d(2), guests: 2, status: 'confirmed', gateway: 'mtn_momo' });

  // A cancelled booking (payment refunded, commission voided, dates released again)
  addBooking({ propertyId: propertyIds[2], guestId: alexId, checkIn: d(2), checkOut: d(4), guests: 2, status: 'cancelled', cancelledBy: 'guest', gateway: 'card' });

  // --- Feedback / reviews (earn coins + awards) ------------------------------
  const insertReview = db.prepare(
    'INSERT INTO reviews (booking_id, property_id, guest_id, rating, comment, coins_awarded) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const addReview = (bookingId, propertyId, guestId, rating, comment) => {
    const id = insertReview.run(bookingId, propertyId, guestId, rating, comment, FEEDBACK_COINS).lastInsertRowid;
    addCoins(db, guestId, FEEDBACK_COINS, `Feedback for booking #${bookingId}`, bookingId);
    const review = db.prepare('SELECT r.*, u.name AS guest_name FROM reviews r JOIN users u ON u.id = r.guest_id WHERE r.id = ?').get(id);
    queueReviewEmails(db, bookingId, review, { coinsEarned: FEEDBACK_COINS, newAwards: [] });
  };
  addReview(
    completedRiverside, propertyIds[0], priyaId, 5,
    'Spotless abode in Westlands — the balcony was perfect for breakfast and Maria replied within minutes. Check-in with the two-sided confirmation took seconds.'
  );
  addReview(
    completedHarbor, propertyIds[7], alexId, 4,
    'Great location for a business trip; the desk and fast Wi-Fi made working easy. Breakfast could start a little earlier.'
  );

  // --- Missing location requests (pending, for the admin dashboard) --------------------------
  // One with a region (Kiambu County, Kenya) and one for a country without a region level
  // (Singapore) so both approval paths can be tried immediately.
  const kiambu = db.prepare("SELECT id FROM admin1 WHERE country_code = 'KE' AND name = 'Kiambu County'").get();
  const insertLocationRequest = db.prepare(
    `INSERT INTO location_requests (user_id, country_code, region_id, region_name, district_name, city_name, latitude, longitude, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertLocationRequest.run(
    priyaId, 'KE', kiambu?.id ?? null, 'Kiambu County', 'Kiambu', 'Muchatha', -1.1833, 36.7667,
    'Muchatha is a fast-growing town between Ruaka and Banana and is missing from the city list.'
  );
  insertLocationRequest.run(
    alexId, 'SG', null, null, null, 'Kampong Glam', 1.3025, 103.859,
    'Historic district in Singapore with many boutique stays — Singapore has no region level.'
  );

  // --- Awards ----------------------------------------------------------------
  evaluateAwards(db, alexId);
  evaluateAwards(db, priyaId);
  evaluateAwards(db, mariaId);
  evaluateAwards(db, lakesideId);

  return { adminId };
});

seed();

const counts = {
  users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
  properties: db.prepare('SELECT COUNT(*) AS n FROM properties').get().n,
  bookings: db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n,
  payments: db.prepare('SELECT COUNT(*) AS n FROM payments').get().n,
  emails: db.prepare('SELECT COUNT(*) AS n FROM emails').get().n,
  reviews: db.prepare('SELECT COUNT(*) AS n FROM reviews').get().n,
  coupons: db.prepare('SELECT COUNT(*) AS n FROM coupons').get().n,
  awards: db.prepare('SELECT COUNT(*) AS n FROM user_awards').get().n,
  countries: db.prepare('SELECT COUNT(*) AS n FROM countries').get().n,
  regions: db.prepare('SELECT COUNT(*) AS n FROM admin1').get().n,
  cities: db.prepare('SELECT COUNT(*) AS n FROM cities').get().n,
  nationalities: db.prepare('SELECT COUNT(*) AS n FROM nationalities').get().n,
  locationRequests: db.prepare('SELECT COUNT(*) AS n FROM location_requests').get().n,
  ...intlDataCounts(db),
};
console.log('Demo data seeded:', counts);
console.log(`Flat platform commission: ${(config.commissionRate * 100).toFixed(2)}%`);
const coinRows = db.prepare("SELECT name, coins FROM users WHERE role = 'guest' ORDER BY id").all();
console.log('Guest coin balances:', coinRows.map((r) => `${r.name}: ${r.coins} coins`).join(' · '));
console.log('Accounts:');
console.log('  Admin        admin@staydirect.local / Admin123!');
console.log('  Abode host   maria@homes.test / Partner123!');
console.log('  Inn partner  hotel@staydirect.test / Partner123!');
console.log('  Guest        alex@guest.test / Guest123!');
console.log('  Guest        priya@guest.test / Guest123!');
