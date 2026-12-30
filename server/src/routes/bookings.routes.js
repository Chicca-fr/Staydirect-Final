import express from 'express';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { settlePastBookings, findOverlappingBooking, findOverlappingBlock, syncStayStatus } from '../availability.js';
import {
  ApiError,
  validateStayRange,
  nightsBetween,
  todayStr,
  toYuan,
  serializeBooking,
  serializeEmail,
  serializeReview,
} from '../utils.js';
import { cityInfo } from '../currencies.js';
import { currencyForCountry, getCurrency, rateFor, convertCents } from '../intl/currencies.js';
import { toMinorUnits, fromMinorUnits, decimalsFor, commissionOf } from '../money.js';
import { computeTaxes } from '../intl/taxes.js';
import { validatePayment, refundReference } from '../payments.js';
import { renderReceiptHtml } from '../receipt.js';
import {
  queueBookingConfirmedEmails,
  queueBookingCancelledEmail,
  queueReviewEmails,
} from '../mailer.js';
import {
  coinsForBooking,
  addCoins,
  evaluateAwards,
  couponValidity,
  reverseBookingCoins,
  FEEDBACK_COINS,
} from '../rewards.js';

const router = express.Router();

const BOOKING_SELECT = `
  SELECT b.*, p.name AS property_name, p.city AS property_city, p.type AS property_type,
         u.name AS guest_name, u.email AS guest_email,
         EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS reviewed
  FROM bookings b
  JOIN properties p ON p.id = b.property_id
  JOIN users u ON u.id = b.guest_id
`;

function loadBooking(id) {
  return getDb().prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(id);
}

/** Loads one of the signed-in guest's bookings or throws a 404/403. */
function ownBookingOr404(id, userId) {
  const booking = getDb().prepare('SELECT * FROM bookings WHERE id = ?').get(Number(id));
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
  if (booking.guest_id !== userId) throw new ApiError(403, 'FORBIDDEN', 'This booking belongs to another guest.');
  return booking;
}

/**
 * POST /api/bookings
 * Creates a paid, confirmed booking through one of the integrated payment gateways.
 *
 * Body: { propertyId, checkIn, checkOut, guests, couponCode?, payment: { gateway, ...instrument } }
 *
 * Money rules (all in base CNY cents, then snapshotted in the stay's local currency):
 *  - gross      = nightly rate × nights + cleaning fee
 *  - discount   = coupon discount (if a valid coupon is applied)
 *  - subtotal   = gross − discount           → the host's amount (commission base)
 *  - tax        = country VAT/GST/city tax/levies on the subtotal (tax_rules)
 *  - total      = subtotal + tax             → what the guest is charged
 *  - commission = 3% of subtotal             → platform fee, deducted from the host (taxes are never commissioned)
 *  - payout     = subtotal − commission      → 97% paid to the host
 *
 * The guest may pay in their own display currency (`payment.currency`); the exchange rate is
 * snapshotted on the booking and on the payment record. Without it the stay's local currency
 * is charged.
 *
 * Side effects in the same transaction: payment record, coupon marked as used, coins earned,
 * awards evaluated, and confirmation emails queued for both the guest and the host.
 */
router.post('/', requireAuth, requireRole('guest', 'partner'), (req, res) => {
  const db = getDb();
  settlePastBookings(db);

  const { propertyId, checkIn, checkOut, guests, couponCode, payment } = req.body || {};
  const fields = {};

  const pid = Number(propertyId);
  if (!Number.isInteger(pid) || pid < 1) fields.propertyId = 'Choose a property to book.';

  const guestCount = Number(guests);
  if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > config.maxGuestsPerBooking) {
    fields.guests = `Guests must be a whole number between 1 and ${config.maxGuestsPerBooking}.`;
  }

  Object.assign(fields, validateStayRange(checkIn, checkOut));
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }

  // Payment gateway validation (22 international sandbox adapters: cards, wallets, mobile money,
  // bank transfers and local schemes — see src/payments.js).
  const pay = validatePayment(payment);
  if (Object.keys(pay.fields).length) {
    throw new ApiError(400, 'PAYMENT_REQUIRED', 'Please complete the payment details.', pay.fields);
  }
  // Optional payment currency must be supported (checked before any DB work is done).
  const requestedPayCurrency = typeof payment?.currency === 'string' ? payment.currency.trim().toUpperCase() : '';
  if (requestedPayCurrency && requestedPayCurrency !== 'CNY' && !getCurrency(db, requestedPayCurrency)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', {
      currency: 'Choose a supported payment currency.',
    });
  }

  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(pid);
  if (!property) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'This property does not exist.');
  if (property.status !== 'approved') {
    throw new ApiError(409, 'PROPERTY_NOT_AVAILABLE', 'This property is not open for booking.');
  }
  if (property.owner_id === req.user.id) {
    throw new ApiError(403, 'OWN_PROPERTY', 'You cannot book your own listing.');
  }
  if (guestCount > property.max_guests) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', {
      guests: `This property hosts up to ${property.max_guests} guests.`,
    });
  }

  const nights = nightsBetween(checkIn, checkOut);
  // Gross in CNY cents: nightly rate × nights + cleaning fee (discount and taxes are applied below).
  const grossCents = property.price_per_night * nights + property.cleaning_fee;

  // Optional coupon: validated against the gross subtotal before the discount.
  let coupon = null;
  let discountCents = 0;
  const code = typeof couponCode === 'string' ? couponCode.trim().toUpperCase() : '';
  if (code) {
    coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND user_id = ?').get(code, req.user.id);
    const validity = couponValidity(coupon, grossCents);
    if (!validity.ok) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', { couponCode: validity.reason });
    }
    discountCents = validity.discountCents;
  }

  const subtotalCents = grossCents - discountCents;
  const commissionCents = commissionOf(subtotalCents, Math.round(config.commissionRate * 10000));
  const payoutCents = subtotalCents - commissionCents;

  // Local-currency snapshot: every price of this booking is shown in the stay's local currency
  // (ISO 4217 currency of the property's country, from the exchange_rates table).
  const geo = cityInfo(property.city);
  const currency = currencyForCountry(db, property.country_code, geo.currency);
  const fxRate = rateFor(db, currency);

  // Country-specific taxes and accommodation regulations (added on top of the host's subtotal).
  const taxes = computeTaxes(db, property.country_code, { subtotalCents, nights, guests: guestCount });
  const taxCents = taxes.totalCents;
  const totalCents = subtotalCents + taxCents;
  // Each amount is converted once, to the currency's minor unit (2 decimals, or 0 for
  // zero-decimal currencies) — never as an unrounded float. See src/money.js for the policy.
  const stayDecimals = decimalsFor(currency);
  const stayMinor = {
    subtotal: toMinorUnits(subtotalCents, fxRate, stayDecimals),
    tax: toMinorUnits(taxCents, fxRate, stayDecimals),
    total: toMinorUnits(totalCents, fxRate, stayDecimals),
  };
  const localSubtotal = fromMinorUnits(stayMinor.subtotal, stayDecimals);
  const localTax = fromMinorUnits(stayMinor.tax, stayDecimals);
  const localTotal = fromMinorUnits(stayMinor.total, stayDecimals);

  // Currency the guest chose to pay in at checkout (defaults to the stay's local currency).
  let payCurrency = currency;
  let payRate = fxRate;
  if (requestedPayCurrency && requestedPayCurrency !== currency) {
    const chosen = getCurrency(db, requestedPayCurrency);
    if (!chosen) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', {
        currency: 'Choose a supported payment currency.',
      });
    }
    payCurrency = chosen.code;
    payRate = chosen.rate;
  }
  const payDecimals = decimalsFor(payCurrency);
  const payMinor = {
    subtotal: toMinorUnits(subtotalCents, payRate, payDecimals),
    tax: toMinorUnits(taxCents, payRate, payDecimals),
    total: toMinorUnits(totalCents, payRate, payDecimals),
  };
  const payAmount = fromMinorUnits(payMinor.total, payDecimals);

  const createBooking = db.transaction(() => {
    if (findOverlappingBooking(db, pid, checkIn, checkOut)) {
      throw new ApiError(409, 'DATES_UNAVAILABLE', 'Sorry, those dates were just booked by someone else. Please choose different dates.');
    }
    if (findOverlappingBlock(db, pid, checkIn, checkOut)) {
      throw new ApiError(409, 'DATES_UNAVAILABLE', 'The host has closed one or more of those dates. Please choose different dates.');
    }

    const info = db
      .prepare(
        `INSERT INTO bookings
          (property_id, guest_id, check_in, check_out, nights, guests, nightly_rate, cleaning_fee,
           discount_amount, coupon_code, subtotal, tax_amount, tax_details, total_amount,
           commission_rate, commission_amount, payout_amount, currency, fx_rate,
           payment_currency, payment_amount, payment_rate,
           payment_gateway, payment_ref, payment_method, payment_status, paid_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', datetime('now'), 'confirmed')`
      )
      .run(
        pid,
        req.user.id,
        checkIn,
        checkOut,
        nights,
        guestCount,
        property.price_per_night,
        property.cleaning_fee,
        discountCents,
        coupon ? coupon.code : null,
        subtotalCents,
        taxCents,
        JSON.stringify(taxes.lines),
        totalCents,
        config.commissionRate,
        commissionCents,
        payoutCents,
        currency,
        fxRate,
        payCurrency,
        payAmount,
        payRate,
        pay.gateway,
        pay.reference,
        pay.methodLabel
      );
    const bookingId = info.lastInsertRowid;

    // Payment gateway transaction record (shared receipt for guest and host).
    // `amount`/`local_amount` are the total charged (subtotal + country taxes) in CNY / stay
    // currency; `charge_*` is what the guest actually paid in their chosen currency.
    db.prepare(
      `INSERT INTO payments
        (booking_id, gateway, reference, method_label, amount, currency, local_amount,
         charge_currency, charge_amount, charge_rate, status, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?)`
    ).run(
      bookingId,
      pay.gateway,
      pay.reference,
      pay.methodLabel,
      totalCents,
      currency,
      localTotal,
      payCurrency,
      payAmount,
      payRate,
      JSON.stringify({
        ...(pay.details || {}),
        taxCents,
        // Charge breakdown in the charged currency's minor units: subtotal + tax = amount.
        chargeBreakdown: {
          currency: payCurrency,
          decimals: payDecimals,
          subtotalMinor: payMinor.subtotal,
          taxMinor: payMinor.tax,
          totalMinor: payMinor.total,
        },
      })
    );

    // Mark the coupon as used (single use, tied to this booking so it can be restored on cancel).
    if (coupon) {
      const used = db
        .prepare("UPDATE coupons SET status = 'used', used_booking_id = ?, used_at = datetime('now') WHERE id = ? AND status = 'active'")
        .run(bookingId, coupon.id);
      if (used.changes !== 1) {
        throw new ApiError(409, 'COUPON_UNAVAILABLE', 'That coupon is no longer available.');
      }
    }

    // Coins + awards for the guest.
    const coinsEarned = coinsForBooking(subtotalCents);
    addCoins(db, req.user.id, coinsEarned, `Booking #${bookingId} reward`, bookingId);
    const newAwards = evaluateAwards(db, req.user.id);

    // Confirmation emails (guest receipt + host new-booking notice).
    const emails = queueBookingConfirmedEmails(db, bookingId, { coinsEarned, newAwards });

    return { bookingId, coinsEarned, newAwards, emails };
  });

  const result = createBooking();
  res.status(201).json({
    booking: serializeBooking(loadBooking(result.bookingId)),
    payment: {
      gateway: pay.gateway,
      reference: pay.reference,
      methodLabel: pay.methodLabel,
      amount: toYuan(totalCents),
      subtotal: toYuan(subtotalCents),
      taxAmount: toYuan(taxCents),
      total: toYuan(totalCents),
      currency,
      fxRate,
      localAmount: localTotal,
      localSubtotal,
      localTax,
      // Charge breakdown in the charged currency (subtotal + tax = total, all rounded minor units).
      chargeCurrency: payCurrency,
      chargeAmount: payAmount,
      chargeSubtotal: fromMinorUnits(payMinor.subtotal, payDecimals),
      chargeTax: fromMinorUnits(payMinor.tax, payDecimals),
      chargeRate: payRate,
      mode: 'sandbox',
    },
    emails: result.emails.map(serializeEmail),
    coinsEarned: result.coinsEarned,
    newAwards: result.newAwards,
  });
});

/** GET /api/bookings/me — the signed-in guest's bookings (newest first). */
router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const rows = db
    .prepare(`${BOOKING_SELECT} WHERE b.guest_id = ? ORDER BY b.check_in DESC, b.id DESC`)
    .all(req.user.id);
  res.json({ items: rows.map(serializeBooking) });
});

/**
 * GET /api/bookings/:id/receipt — printable receipt (A4 HTML, "Print / Save as PDF").
 * Only the guest who made the booking, the host of the property or an administrator may read it.
 * Returned as `text/html` so it opens directly in a browser tab or can be saved to PDF.
 */
router.get('/:id/receipt', requireAuth, (req, res) => {
  const db = getDb();
  const booking = loadBooking(req.params.id);
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
  const user = req.user;
  let allowed = booking.guest_id === user.id || user.role === 'admin';
  if (!allowed && user.role === 'partner') {
    const prop = db.prepare('SELECT owner_id FROM properties WHERE id = ?').get(booking.property_id);
    allowed = Boolean(prop && prop.owner_id === user.id);
  }
  if (!allowed) throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this receipt.');
  const property = db.prepare('SELECT address, city, country_code FROM properties WHERE id = ?').get(booking.property_id);
  const html = renderReceiptHtml(serializeBooking(booking), {
    guest: { name: booking.guest_name, email: booking.guest_email },
    property,
  });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(html);
});

/**
 * POST /api/bookings/:id/check-in
 * Guest side of the two-sided check-in handshake. Opens on the check-in date; the booking
 * becomes "checked_in" once the host has confirmed from the host dashboard too.
 */
router.post('/:id/check-in', requireAuth, (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const booking = ownBookingOr404(req.params.id, req.user.id);
  if (booking.status === 'cancelled') throw new ApiError(409, 'INVALID_STATUS', 'This booking was cancelled.');
  if (booking.status === 'completed') throw new ApiError(409, 'INVALID_STATUS', 'This stay is already completed.');
  if (booking.status === 'checked_in' || booking.guest_checked_in_at) {
    throw new ApiError(409, 'ALREADY_CHECKED_IN', 'You have already confirmed check-in for this stay.');
  }
  const today = todayStr();
  if (today < booking.check_in) {
    throw new ApiError(409, 'CHECKIN_NOT_OPEN', `Check-in opens on ${booking.check_in}.`);
  }
  db.prepare("UPDATE bookings SET guest_checked_in_at = datetime('now') WHERE id = ?").run(booking.id);
  syncStayStatus(db, booking.id);
  res.json({ booking: serializeBooking(loadBooking(booking.id)) });
});

/**
 * POST /api/bookings/:id/check-out
 * Guest side of the two-sided check-out handshake (available once both sides confirmed check-in).
 */
router.post('/:id/check-out', requireAuth, (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const booking = ownBookingOr404(req.params.id, req.user.id);
  if (booking.status !== 'checked_in') {
    throw new ApiError(
      409,
      'INVALID_STATUS',
      booking.status === 'completed'
        ? 'This stay is already completed.'
        : 'Check-in must be confirmed by both you and the host before check-out.'
    );
  }
  if (booking.guest_checked_out_at) {
    throw new ApiError(409, 'ALREADY_CHECKED_OUT', 'You have already confirmed check-out for this stay.');
  }
  db.prepare("UPDATE bookings SET guest_checked_out_at = datetime('now') WHERE id = ?").run(booking.id);
  syncStayStatus(db, booking.id);
  res.json({ booking: serializeBooking(loadBooking(booking.id)) });
});

/**
 * POST /api/bookings/:id/cancel
 * Guests can cancel their own paid booking any time before the check-in day and before any
 * check-in confirmation. Cancelling releases the dates, refunds the payment (sandbox refund
 * reference), restores the coupon and voids the commission.
 */
router.post('/:id/cancel', requireAuth, (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const booking = ownBookingOr404(req.params.id, req.user.id);
  if (booking.status !== 'confirmed') {
    throw new ApiError(409, 'INVALID_STATUS', `Only confirmed bookings can be cancelled (this one is ${booking.status.replace('_', ' ')}).`);
  }
  if (booking.guest_checked_in_at || booking.host_checked_in_at) {
    throw new ApiError(409, 'CANNOT_CANCEL', 'Check-in has already been confirmed, so this booking can no longer be cancelled online.');
  }
  if (booking.check_in <= todayStr()) {
    throw new ApiError(409, 'CANNOT_CANCEL', 'This stay has already started and can no longer be cancelled online.');
  }
  const refundRef = booking.payment_status === 'paid' ? refundReference(booking.payment_gateway) : null;
  const cancel = db.transaction(() => {
    db.prepare(
      `UPDATE bookings
       SET status='cancelled', cancelled_by='guest', cancelled_at=datetime('now'),
           payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
           refund_ref = ?, refunded_at = datetime('now')
       WHERE id = ?`
    ).run(refundRef, booking.id);
    if (refundRef) {
      // The refund returns the total the guest paid, in the currency they paid in.
      const paidTotal = db.prepare('SELECT charge_amount FROM payments WHERE booking_id = ?').get(booking.id);
      const refundAmount = paidTotal?.charge_amount ?? booking.payment_amount ?? null;
      db.prepare(
        "UPDATE payments SET status='refunded', refund_ref=?, refunded_at=datetime('now'), refund_amount=? WHERE booking_id = ?"
      ).run(refundRef, refundAmount, booking.id);
    }
    // Return the coupon to the guest (unless it has expired in the meantime).
    if (booking.coupon_code) {
      db.prepare(
        `UPDATE coupons SET status = CASE WHEN expires_at IS NOT NULL AND expires_at < ? THEN 'expired' ELSE 'active' END,
           used_booking_id = NULL, used_at = NULL
         WHERE used_booking_id = ?`
      ).run(todayStr(), booking.id);
    }
    reverseBookingCoins(db, booking);
    queueBookingCancelledEmail(db, booking.id, { refundRef, cancelledBy: 'guest' });
  });
  cancel();
  res.json({ booking: serializeBooking(loadBooking(booking.id)) });
});

/**
 * POST /api/bookings/:id/review
 * Feedback for a completed stay: 1-5 stars + comment. Earns FEEDBACK_COINS coins, unlocks
 * awards, publishes the review on the listing and emails the host + the guest.
 */
router.post('/:id/review', requireAuth, (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const booking = ownBookingOr404(req.params.id, req.user.id);
  if (booking.status !== 'completed') {
    throw new ApiError(409, 'STAY_NOT_COMPLETED', 'You can leave feedback once the stay is completed.');
  }
  const already = db.prepare('SELECT id FROM reviews WHERE booking_id = ?').get(booking.id);
  if (already) throw new ApiError(409, 'ALREADY_REVIEWED', 'You have already left feedback for this stay.');

  const { rating, comment } = req.body || {};
  const fields = {};
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) fields.rating = 'Choose a rating from 1 to 5 stars.';
  const text = typeof comment === 'string' ? comment.trim() : '';
  if (text.length < 5 || text.length > 600) fields.comment = 'Feedback must be between 5 and 600 characters.';
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }

  const submit = db.transaction(() => {
    const info = db
      .prepare('INSERT INTO reviews (booking_id, property_id, guest_id, rating, comment, coins_awarded) VALUES (?, ?, ?, ?, ?, ?)')
      .run(booking.id, booking.property_id, req.user.id, stars, text, FEEDBACK_COINS);
    addCoins(db, req.user.id, FEEDBACK_COINS, `Feedback for booking #${booking.id}`, booking.id);
    const newAwards = evaluateAwards(db, req.user.id);
    const review = db
      .prepare(
        `SELECT r.*, u.name AS guest_name FROM reviews r JOIN users u ON u.id = r.guest_id WHERE r.id = ?`
      )
      .get(info.lastInsertRowid);
    const emails = queueReviewEmails(db, booking.id, review, { coinsEarned: FEEDBACK_COINS, newAwards });
    return { review, newAwards, emails };
  });

  const result = submit();
  res.status(201).json({
    review: serializeReview(result.review),
    coinsEarned: FEEDBACK_COINS,
    newAwards: result.newAwards,
    emails: result.emails.map(serializeEmail),
    booking: serializeBooking(loadBooking(booking.id)),
  });
});

export default router;
