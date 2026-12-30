import express from 'express';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { settlePastBookings, findOverlappingBooking, findOverlappingBlock, syncStayStatus } from '../availability.js';
import { refundReference } from '../payments.js';
import { queueBookingCancelledEmail } from '../mailer.js';
import { reverseBookingCoins } from '../rewards.js';
import {
  ApiError,
  isValidDate,
  parseMoneyToCents,
  todayStr,
  toYuan,
  serializeProperty,
  serializeBooking,
} from '../utils.js';
import { PROPERTY_TYPES, PARTNER_TYPE_TYPES, isValidGrade } from '../constants.js';
import { PROPERTY_GEO_COLUMNS, PROPERTY_GEO_JOINS, resolvePropertyLocation } from '../geo/service.js';

const router = express.Router();

// Every route in this file is for partner accounts (Abode hosts and Inn partners).
router.use(requireAuth, requireRole('partner'));

const PROPERTY_SELECT = `
  SELECT p.*, ${PROPERTY_GEO_COLUMNS}, u.name AS owner_name
  FROM properties p
  JOIN users u ON u.id = p.owner_id
  ${PROPERTY_GEO_JOINS}
`;

/** Validates create/update payload for a listing. Returns { values, fields }. */
function validatePropertyInput(body, partnerType, db) {
  const fields = {};
  const b = body || {};

  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (name.length < 3 || name.length > 80) fields.name = 'Name must be between 3 and 80 characters.';

  const allowedTypes = PARTNER_TYPE_TYPES[partnerType] || [];
  if (!PROPERTY_TYPES.includes(b.type)) {
    fields.type = 'Type must be Abode, Villa, Casa or Inn.';
  } else if (!allowedTypes.includes(b.type)) {
    fields.type =
      partnerType === 'inn'
        ? 'Your account is an Inn partner, so you can only list Inns.'
        : 'Your account is an Abode host, so you can list Abodes, Villas or Casas — not Inns.';
  }

  // Grading is never up to the host: the official `grade` is assigned by platform admins only.
  // A host may attach an optional `suggestedGrade` (1-5) for the grading team to consider.
  if (b.grade !== undefined && b.grade !== null && b.grade !== '') {
    fields.grade = 'Only the StayDirect grading team can assign an official grade. You can suggest a grade instead.';
  }
  let suggestedGrade = null;
  if (b.suggestedGrade !== undefined && b.suggestedGrade !== null && b.suggestedGrade !== '') {
    const g = Number(b.suggestedGrade);
    if (!isValidGrade(g)) fields.suggestedGrade = 'Suggested grade must be a whole number from 1 to 5.';
    else suggestedGrade = g;
  }

  // Location: country → region → (optional district) → city, validated against the geo tables.
  // Legacy payloads that only send `city` text are resolved against the dataset.
  const { fields: geoFields, location } = resolvePropertyLocation(db, b);
  Object.assign(fields, geoFields);

  const address = typeof b.address === 'string' ? b.address.trim() : '';
  if (address.length < 3 || address.length > 120) fields.address = 'Address must be between 3 and 120 characters.';

  const description = typeof b.description === 'string' ? b.description.trim() : '';
  if (description.length < 20 || description.length > 2000) {
    fields.description = 'Description must be between 20 and 2000 characters.';
  }

  const priceCents = parseMoneyToCents(b.pricePerNight);
  if (priceCents === null || priceCents > 10_000_000) {
    fields.pricePerNight = 'Price per night must be a positive amount with at most 2 decimals.';
  }

  const cleaningCents = b.cleaningFee === '' || b.cleaningFee === undefined || b.cleaningFee === null
    ? 0
    : parseMoneyToCents(b.cleaningFee, { allowZero: true });
  if (cleaningCents === null || cleaningCents > 5_000_000) {
    fields.cleaningFee = 'Cleaning fee must be 0 or a positive amount with at most 2 decimals.';
  }

  const maxGuests = Number(b.maxGuests);
  if (!Number.isInteger(maxGuests) || maxGuests < 1 || maxGuests > config.maxGuestsPerBooking) {
    fields.maxGuests = `Max guests must be a whole number between 1 and ${config.maxGuestsPerBooking}.`;
  }

  const bedrooms = b.bedrooms === '' || b.bedrooms === undefined || b.bedrooms === null ? 1 : Number(b.bedrooms);
  if (!Number.isInteger(bedrooms) || bedrooms < 0 || bedrooms > 20) {
    fields.bedrooms = 'Bedrooms must be a whole number between 0 and 20.';
  }

  let amenities = [];
  if (b.amenities !== undefined) {
    if (!Array.isArray(b.amenities) || b.amenities.some((a) => typeof a !== 'string' || a.length > 30)) {
      fields.amenities = 'Amenities must be a list of short text items.';
    } else {
      amenities = [...new Set(b.amenities.map((a) => a.trim()).filter(Boolean))].slice(0, 20);
    }
  }

  // Photos: up to 6 image URLs — either site paths ("/stays/…") or full http(s) URLs.
  let photos;
  if (b.photos !== undefined) {
    const PHOTO_RE = /^(\/|https?:\/\/)/;
    if (
      !Array.isArray(b.photos) ||
      b.photos.length > 6 ||
      b.photos.some((p) => typeof p !== 'string' || p.trim().length > 300 || !PHOTO_RE.test(p.trim()))
    ) {
      fields.photos = 'Photos must be up to 6 image URLs starting with / or http(s)://.';
    } else {
      photos = JSON.stringify([...new Set(b.photos.map((p) => p.trim()).filter(Boolean))].slice(0, 6));
    }
  }

  return {
    fields,
    values: {
      name,
      type: b.type,
      city: location.cityName,
      address,
      country_code: location.countryCode,
      region_id: location.regionId,
      district_id: location.districtId,
      city_id: location.cityId,
      postal_code: location.postalCode,
      latitude: location.latitude,
      longitude: location.longitude,
      description,
      price_per_night: priceCents,
      cleaning_fee: cleaningCents ?? 0,
      max_guests: maxGuests,
      bedrooms,
      amenities: JSON.stringify(amenities),
      photos,
      suggested_grade: suggestedGrade,
    },
  };
}

function ownPropertyOr404(id, userId) {
  const row = getDb().prepare(`${PROPERTY_SELECT} WHERE p.id = ?`).get(id);
  if (!row) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');
  if (row.owner_id !== userId) throw new ApiError(403, 'FORBIDDEN', 'This listing belongs to another partner.');
  return row;
}

/* ------------------------------ Listings ------------------------------ */

/** GET /api/partner/properties — the partner's listings with per-listing earnings. */
router.get('/properties', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const rows = db
    .prepare(
      `SELECT p.*, ${PROPERTY_GEO_COLUMNS}, u.name AS owner_name,
              COALESCE(SUM(CASE WHEN b.status IN ('confirmed','checked_in','completed') THEN b.subtotal ELSE 0 END), 0) AS gross_cents,
              COALESCE(SUM(CASE WHEN b.status IN ('confirmed','checked_in','completed') THEN b.commission_amount ELSE 0 END), 0) AS commission_cents,
              COALESCE(SUM(CASE WHEN b.status IN ('confirmed','checked_in','completed') THEN b.payout_amount ELSE 0 END), 0) AS payout_cents,
              COALESCE(SUM(CASE WHEN b.status IN ('confirmed','checked_in','completed') THEN 1 ELSE 0 END), 0) AS active_bookings
       FROM properties p
       JOIN users u ON u.id = p.owner_id
       LEFT JOIN bookings b ON b.property_id = p.id
       ${PROPERTY_GEO_JOINS}
       WHERE p.owner_id = ?
       GROUP BY p.id
       ORDER BY p.id DESC`
    )
    .all(req.user.id);

  res.json({
    items: rows.map((r) => ({
      ...serializeProperty(r, { ownerName: r.owner_name }),
      stats: {
        grossRevenue: toYuan(r.gross_cents),
        commissionPaid: toYuan(r.commission_cents),
        netPayout: toYuan(r.payout_cents),
        bookings: r.active_bookings,
      },
    })),
    commissionRate: config.commissionRate,
  });
});

/** POST /api/partner/properties — create a listing; it starts as "pending" until an admin approves it. */
router.post('/properties', (req, res) => {
  const db = getDb();
  const { fields, values } = validatePropertyInput(req.body, req.user.partner_type, db);
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }
  const info = db
    .prepare(
      `INSERT INTO properties
        (owner_id, name, type, city, address, country_code, region_id, district_id, city_id, postal_code, latitude, longitude,
         description, price_per_night, cleaning_fee, max_guests, bedrooms, amenities, photos, suggested_grade, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
    .run(
      req.user.id,
      values.name,
      values.type,
      values.city,
      values.address,
      values.country_code,
      values.region_id,
      values.district_id,
      values.city_id,
      values.postal_code,
      values.latitude,
      values.longitude,
      values.description,
      values.price_per_night,
      values.cleaning_fee,
      values.max_guests,
      values.bedrooms,
      values.amenities,
      values.photos ?? '[]',
      values.suggested_grade
    );
  const row = db.prepare(`${PROPERTY_SELECT} WHERE p.id = ?`).get(info.lastInsertRowid);
  res.status(201).json({ property: serializeProperty(row, { ownerName: row.owner_name }) });
});

/** PUT /api/partner/properties/:id — edit a listing. A rejected listing goes back to "pending" for review. */
router.put('/properties/:id', (req, res) => {
  const db = getDb();
  const existing = ownPropertyOr404(Number(req.params.id), req.user.id);
  if (existing.status === 'archived') {
    throw new ApiError(409, 'PROPERTY_ARCHIVED', 'Archived listings cannot be edited. Create a new listing instead.');
  }
  const { fields, values } = validatePropertyInput(req.body, req.user.partner_type, db);
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }
  const nextStatus = existing.status === 'rejected' ? 'pending' : existing.status;
  // Omitted photos keep the current gallery; a sent list replaces it.
  const nextPhotos = values.photos === undefined ? existing.photos : values.photos;
  // Note: the official `grade` column is intentionally not touched here — only admins can change it.
  db.prepare(
    `UPDATE properties SET name=?, type=?, city=?, address=?, country_code=?, region_id=?, district_id=?, city_id=?,
       postal_code=?, latitude=?, longitude=?, description=?, price_per_night=?,
       cleaning_fee=?, max_guests=?, bedrooms=?, amenities=?, photos=?, suggested_grade=?, status=?, rejection_reason=NULL
     WHERE id=?`
  ).run(
    values.name,
    values.type,
    values.city,
    values.address,
    values.country_code,
    values.region_id,
    values.district_id,
    values.city_id,
    values.postal_code,
    values.latitude,
    values.longitude,
    values.description,
    values.price_per_night,
    values.cleaning_fee,
    values.max_guests,
    values.bedrooms,
    values.amenities,
    nextPhotos,
    values.suggested_grade,
    nextStatus,
    existing.id
  );
  const row = db.prepare(`${PROPERTY_SELECT} WHERE p.id = ?`).get(existing.id);
  res.json({ property: serializeProperty(row, { ownerName: row.owner_name }) });
});

/** DELETE /api/partner/properties/:id — archive a listing (kept for booking history). */
router.delete('/properties/:id', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const existing = ownPropertyOr404(Number(req.params.id), req.user.id);
  const upcoming = db
    .prepare(`SELECT COUNT(*) AS n FROM bookings WHERE property_id = ? AND status IN ('confirmed', 'checked_in')`)
    .get(existing.id).n;
  if (upcoming > 0) {
    throw new ApiError(409, 'HAS_ACTIVE_BOOKINGS', 'This listing still has confirmed bookings. Cancel them before archiving.');
  }
  db.prepare(`UPDATE properties SET status = 'archived' WHERE id = ?`).run(existing.id);
  res.json({ ok: true });
});

/* ---------------------------- Blocked dates ---------------------------- */

/** GET /api/partner/properties/:id/blocked-dates — blocked ranges plus confirmed booking ranges. */
router.get('/properties/:id/blocked-dates', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const property = ownPropertyOr404(Number(req.params.id), req.user.id);
  const blocked = db
    .prepare(`SELECT * FROM blocked_dates WHERE property_id = ? ORDER BY start_date`)
    .all(property.id)
    .map((r) => ({ id: r.id, startDate: r.start_date, endDate: r.end_date, reason: r.reason }));
  const booked = db
    .prepare(`SELECT check_in, check_out FROM bookings WHERE property_id = ? AND status IN ('confirmed', 'checked_in') ORDER BY check_in`)
    .all(property.id)
    .map((r) => ({ checkIn: r.check_in, checkOut: r.check_out }));
  res.json({ blockedDates: blocked, bookedRanges: booked });
});

/** POST /api/partner/properties/:id/blocked-dates — close a date range so nobody can book it. */
router.post('/properties/:id/blocked-dates', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const property = ownPropertyOr404(Number(req.params.id), req.user.id);
  const { startDate, endDate, reason = '' } = req.body || {};
  const fields = {};

  if (property.status !== 'approved') {
    throw new ApiError(409, 'PROPERTY_NOT_APPROVED', 'Only approved listings can block dates.');
  }
  if (!isValidDate(startDate)) fields.startDate = 'Start date must be a valid date (YYYY-MM-DD).';
  if (!isValidDate(endDate)) fields.endDate = 'End date must be a valid date (YYYY-MM-DD).';
  if (!fields.startDate && !fields.endDate) {
    if (endDate <= startDate) fields.endDate = 'End date must be after start date.';
    else if (startDate < todayStr()) fields.startDate = 'You cannot block dates in the past.';
  }
  if (reason && String(reason).length > 120) fields.reason = 'Reason must be 120 characters or fewer.';
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }

  const clashBooking = findOverlappingBooking(db, property.id, startDate, endDate);
  if (clashBooking) {
    throw new ApiError(
      409,
      'DATE_CONFLICT',
      `Those dates overlap a confirmed booking (${clashBooking.check_in} to ${clashBooking.check_out}). Cancel the booking first.`
    );
  }
  const clashBlock = findOverlappingBlock(db, property.id, startDate, endDate);
  if (clashBlock) {
    throw new ApiError(409, 'DATE_CONFLICT', 'Those dates overlap an existing blocked range.');
  }

  const info = db
    .prepare('INSERT INTO blocked_dates (property_id, start_date, end_date, reason) VALUES (?, ?, ?, ?)')
    .run(property.id, startDate, endDate, String(reason).trim() || null);
  res.status(201).json({
    blockedDate: { id: info.lastInsertRowid, startDate, endDate, reason: String(reason).trim() || null },
  });
});

/** DELETE /api/partner/properties/:id/blocked-dates/:blockId */
router.delete('/properties/:id/blocked-dates/:blockId', (req, res) => {
  const db = getDb();
  const property = ownPropertyOr404(Number(req.params.id), req.user.id);
  const info = db
    .prepare('DELETE FROM blocked_dates WHERE id = ? AND property_id = ?')
    .run(Number(req.params.blockId), property.id);
  if (info.changes === 0) throw new ApiError(404, 'BLOCK_NOT_FOUND', 'Blocked range not found.');
  res.json({ ok: true });
});

/* ------------------------- Bookings & earnings ------------------------- */

const PARTNER_BOOKING_SELECT = `
  SELECT b.*, p.name AS property_name, p.city AS property_city, p.type AS property_type,
         u.name AS guest_name, u.email AS guest_email,
         EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS reviewed
  FROM bookings b
  JOIN properties p ON p.id = b.property_id
  JOIN users u ON u.id = b.guest_id
`;

function loadPartnerBooking(id) {
  return getDb().prepare(`${PARTNER_BOOKING_SELECT} WHERE b.id = ?`).get(id);
}

/** Loads a booking on one of the partner's listings or throws a 404/403. */
function ownPartnerBookingOr404(id, userId) {
  const booking = getDb()
    .prepare('SELECT b.*, p.owner_id FROM bookings b JOIN properties p ON p.id = b.property_id WHERE b.id = ?')
    .get(Number(id));
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
  if (booking.owner_id !== userId) throw new ApiError(403, 'FORBIDDEN', 'This booking belongs to another partner.');
  return booking;
}

/** GET /api/partner/bookings — bookings on the partner's listings. Optional ?status=confirmed|checked_in|completed|cancelled */
router.get('/bookings', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const { status } = req.query;
  const params = [req.user.id];
  let filter = '';
  if (status) {
    if (!['confirmed', 'checked_in', 'completed', 'cancelled'].includes(status)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Status filter is invalid.');
    }
    filter = ' AND b.status = ?';
    params.push(status);
  }
  const rows = db
    .prepare(`${PARTNER_BOOKING_SELECT} WHERE p.owner_id = ?${filter} ORDER BY b.check_in DESC, b.id DESC`)
    .all(...params);
  res.json({ items: rows.map(serializeBooking), commissionRate: config.commissionRate });
});

/**
 * POST /api/partner/bookings/:id/cancel — the host cancels a confirmed booking before check-in.
 * The guest's payment is refunded (sandbox refund reference), the coupon is returned and the
 * commission is voided; the guest receives a cancellation/refund email.
 */
router.post('/bookings/:id/cancel', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const booking = ownPartnerBookingOr404(req.params.id, req.user.id);
  if (booking.status !== 'confirmed') {
    throw new ApiError(409, 'INVALID_STATUS', `Only confirmed bookings can be cancelled (this one is ${booking.status.replace('_', ' ')}).`);
  }
  if (booking.guest_checked_in_at || booking.host_checked_in_at) {
    throw new ApiError(409, 'CANNOT_CANCEL', 'Check-in has already been confirmed, so this booking can no longer be cancelled.');
  }
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  const refundRef = booking.payment_status === 'paid' ? refundReference(booking.payment_gateway) : null;
  const cancel = db.transaction(() => {
    db.prepare(
      `UPDATE bookings
       SET status='cancelled', cancelled_by='host', cancel_reason=?, cancelled_at=datetime('now'),
           payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
           refund_ref = ?, refunded_at = datetime('now')
       WHERE id=?`
    ).run(reason || null, refundRef, booking.id);
    if (refundRef) {
      db.prepare(
        "UPDATE payments SET status='refunded', refund_ref=?, refunded_at=datetime('now') WHERE booking_id = ?"
      ).run(refundRef, booking.id);
    }
    if (booking.coupon_code) {
      db.prepare(
        `UPDATE coupons SET status = CASE WHEN expires_at IS NOT NULL AND expires_at < ? THEN 'expired' ELSE 'active' END,
           used_booking_id = NULL, used_at = NULL
         WHERE used_booking_id = ?`
      ).run(todayStr(), booking.id);
    }
    reverseBookingCoins(db, booking);
    queueBookingCancelledEmail(db, booking.id, { refundRef, cancelledBy: 'host' });
  });
  cancel();
  res.json({ booking: serializeBooking(loadPartnerBooking(booking.id)) });
});

/**
 * POST /api/partner/bookings/:id/check-in — host side of the two-sided check-in handshake.
 * Both sides confirming moves the booking to "checked_in"; both timestamps stay visible to both.
 */
router.post('/bookings/:id/check-in', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const booking = ownPartnerBookingOr404(req.params.id, req.user.id);
  if (booking.status === 'cancelled') throw new ApiError(409, 'INVALID_STATUS', 'This booking was cancelled.');
  if (booking.status === 'completed') throw new ApiError(409, 'INVALID_STATUS', 'This stay is already completed.');
  if (booking.status === 'checked_in' || booking.host_checked_in_at) {
    throw new ApiError(409, 'ALREADY_CHECKED_IN', 'You have already confirmed check-in for this stay.');
  }
  const today = todayStr();
  if (today < booking.check_in) {
    throw new ApiError(409, 'CHECKIN_NOT_OPEN', `Check-in opens on ${booking.check_in}.`);
  }
  db.prepare("UPDATE bookings SET host_checked_in_at = datetime('now') WHERE id = ?").run(booking.id);
  syncStayStatus(db, booking.id);
  res.json({ booking: serializeBooking(loadPartnerBooking(booking.id)) });
});

/**
 * POST /api/partner/bookings/:id/check-out — host side of the two-sided check-out handshake.
 * Available once both sides confirmed check-in; both confirming completes the stay.
 */
router.post('/bookings/:id/check-out', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const booking = ownPartnerBookingOr404(req.params.id, req.user.id);
  if (booking.status !== 'checked_in') {
    throw new ApiError(
      409,
      'INVALID_STATUS',
      booking.status === 'completed'
        ? 'This stay is already completed.'
        : 'Check-in must be confirmed by both the guest and the host before check-out.'
    );
  }
  if (booking.host_checked_out_at) {
    throw new ApiError(409, 'ALREADY_CHECKED_OUT', 'You have already confirmed check-out for this stay.');
  }
  db.prepare("UPDATE bookings SET host_checked_out_at = datetime('now') WHERE id = ?").run(booking.id);
  syncStayStatus(db, booking.id);
  res.json({ booking: serializeBooking(loadPartnerBooking(booking.id)) });
});

/** GET /api/partner/summary — lifetime earnings with the 3% platform commission broken out. */
router.get('/summary', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const totals = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN b.status IN ('confirmed','checked_in','completed') THEN b.subtotal ELSE 0 END), 0) AS gross_cents,
         COALESCE(SUM(CASE WHEN b.status IN ('confirmed','checked_in','completed') THEN b.commission_amount ELSE 0 END), 0) AS commission_cents,
         COALESCE(SUM(CASE WHEN b.status IN ('confirmed','checked_in','completed') THEN b.payout_amount ELSE 0 END), 0) AS payout_cents,
         COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN 1 ELSE 0 END), 0) AS confirmed_count,
         COALESCE(SUM(CASE WHEN b.status = 'checked_in' THEN 1 ELSE 0 END), 0) AS checked_in_count,
         COALESCE(SUM(CASE WHEN b.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count,
         COALESCE(SUM(CASE WHEN b.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count
       FROM bookings b JOIN properties p ON p.id = b.property_id
       WHERE p.owner_id = ?`
    )
    .get(req.user.id);

  res.json({
    commissionRate: config.commissionRate,
    grossRevenue: toYuan(totals.gross_cents),
    commissionPaid: toYuan(totals.commission_cents),
    netPayout: toYuan(totals.payout_cents),
    bookings: {
      confirmed: totals.confirmed_count,
      checkedIn: totals.checked_in_count,
      completed: totals.completed_count,
      cancelled: totals.cancelled_count,
    },
  });
});

export default router;
