import crypto from 'node:crypto';
import { addDays, todayStr } from './utils.js';
import { cityInfo } from './currencies.js';

/**
 * Coins, awards and coupons.
 * - 1 coin = CNY 0.10. Guests earn coins on every paid booking (1 coin per CNY 10 spent)
 *   and for leaving feedback after a completed stay.
 * - Coins can be redeemed for coupons, and coupons reduce the guest's booking subtotal.
 * - Awards are badges unlocked by bookings and feedback.
 */

export const COIN_VALUE_CNY = 0.1;
export const FEEDBACK_COINS = 100;

/** Coins earned on a booking: 1 coin per CNY 10 of the amount the guest pays. */
export function coinsForBooking(subtotalCents) {
  return Math.max(1, Math.floor(Number(subtotalCents) / 1000));
}

/** Coupons a guest can get by redeeming coins. */
export const REDEEM_TIERS = [
  {
    id: 'small',
    coins: 200,
    title: '¥20 off',
    label: '¥20 off your next stay',
    kind: 'fixed',
    value: 2000,
    minSpend: 10000,
    maxDiscount: null,
    expiresDays: 90,
  },
  {
    id: 'medium',
    coins: 500,
    title: '¥60 off',
    label: '¥60 off your next stay',
    kind: 'fixed',
    value: 6000,
    minSpend: 30000,
    maxDiscount: null,
    expiresDays: 90,
  },
  {
    id: 'large',
    coins: 1000,
    title: '15% off',
    label: '15% off (max ¥200)',
    kind: 'percent',
    value: 15,
    minSpend: 50000,
    maxDiscount: 20000,
    expiresDays: 90,
  },
];

export const AWARDS = [
  { code: 'first_journey', title: 'First Journey', icon: '🧳', description: 'Completed your first paid booking on StayDirect.' },
  { code: 'explorer', title: 'Explorer', icon: '🧭', description: 'Booked three stays.' },
  { code: 'globetrotter', title: 'Globetrotter', icon: '🌍', description: 'Stayed in three different countries.' },
  { code: 'feedback_star', title: 'Feedback Star', icon: '⭐', description: 'Shared your first piece of stay feedback.' },
  { code: 'trusted_voice', title: 'Trusted Voice', icon: '💬', description: 'Shared three pieces of stay feedback.' },
  { code: 'coin_collector', title: 'Coin Collector', icon: '🪙', description: 'Earned 500 coins in total.' },
];

export function awardInfo(code) {
  return AWARDS.find((a) => a.code === code) || { code, title: code, icon: '🏅', description: '' };
}

/** Adds (or spends, when negative) coins and records the movement in the ledger. */
export function addCoins(db, userId, amount, reason, bookingId = null) {
  const delta = Math.trunc(Number(amount) || 0);
  if (!delta) return db.prepare('SELECT coins FROM users WHERE id = ?').get(userId)?.coins ?? 0;
  db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(delta, userId);
  db.prepare('INSERT INTO coin_transactions (user_id, amount, reason, booking_id) VALUES (?, ?, ?, ?)').run(
    userId,
    delta,
    reason,
    bookingId
  );
  return db.prepare('SELECT coins FROM users WHERE id = ?').get(userId).coins;
}

/**
 * Reverses the coins earned on a booking that is cancelled and refunded (capped at the
 * guest's current balance so the balance can never go negative).
 */
export function reverseBookingCoins(db, booking) {
  const earned = coinsForBooking(booking.subtotal);
  const user = db.prepare('SELECT coins FROM users WHERE id = ?').get(booking.guest_id);
  const amount = Math.min(earned, user?.coins || 0);
  if (amount > 0) {
    addCoins(db, booking.guest_id, -amount, `Booking #${booking.id} cancelled — coins reversed`, booking.id);
  }
  return amount;
}

/* ------------------------------ Coupons ------------------------------ */

export function generateCouponCode(prefix = 'SD') {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/** Creates a coupon for a user and returns the stored row. */
export function issueCoupon(db, userId, { label, kind, value, minSpend = 0, maxDiscount = null, source = 'promo', code = null, expiresDays = 90 }) {
  const expiresAt = addDays(todayStr(), expiresDays);
  const prefix = source === 'welcome' ? 'WELCOME' : source === 'redemption' ? 'COINS' : source === 'feedback' ? 'THANKS' : 'SD';
  let finalCode = code;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = finalCode || generateCouponCode(prefix);
    const clash = db.prepare('SELECT id FROM coupons WHERE code = ?').get(candidate);
    if (!clash) {
      finalCode = candidate;
      break;
    }
    finalCode = null;
  }
  if (!finalCode) finalCode = generateCouponCode('SD');

  const info = db
    .prepare(
      `INSERT INTO coupons (user_id, code, label, kind, value, min_spend, max_discount, source, status, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    )
    .run(userId, finalCode, label, kind, value, minSpend, maxDiscount ?? null, source, expiresAt);
  return db.prepare('SELECT * FROM coupons WHERE id = ?').get(info.lastInsertRowid);
}

/** Discount in CNY cents that a coupon gives on a given subtotal (never more than the subtotal). */
export function couponDiscountCents(coupon, subtotalCents) {
  if (!coupon) return 0;
  let discount =
    coupon.kind === 'percent'
      ? Math.round(subtotalCents * (Number(coupon.value) / 100))
      : Math.round(Number(coupon.value));
  if (coupon.max_discount !== null && coupon.max_discount !== undefined) {
    discount = Math.min(discount, Number(coupon.max_discount));
  }
  return Math.max(0, Math.min(discount, subtotalCents));
}

/** Checks whether a coupon can be used on a subtotal right now. */
export function couponValidity(coupon, subtotalCents, today = todayStr()) {
  if (!coupon) return { ok: false, reason: 'Coupon not found.' };
  if (coupon.status === 'used') return { ok: false, reason: 'This coupon has already been used.' };
  if (coupon.status !== 'active') return { ok: false, reason: 'This coupon is no longer active.' };
  if (coupon.expires_at && coupon.expires_at < today) return { ok: false, reason: 'This coupon has expired.' };
  if (subtotalCents < coupon.min_spend) {
    return { ok: false, reason: `This coupon needs a minimum spend of ¥${Math.round(coupon.min_spend / 100)}.` };
  }
  return { ok: true, discountCents: couponDiscountCents(coupon, subtotalCents) };
}

/* ------------------------------ Awards ------------------------------ */

/**
 * Evaluates every award rule for a user and grants the missing ones.
 * Returns the list of newly earned awards (empty when nothing changed).
 */
export function evaluateAwards(db, userId) {
  const bookings = db
    .prepare(
      `SELECT b.status, p.city FROM bookings b JOIN properties p ON p.id = b.property_id
       WHERE b.guest_id = ? AND b.status IN ('confirmed', 'checked_in', 'completed')`
    )
    .all(userId);
  const reviewCount = db.prepare('SELECT COUNT(*) AS n FROM reviews WHERE guest_id = ?').get(userId).n;
  const lifetimeCoins = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM coin_transactions WHERE user_id = ? AND amount > 0')
    .get(userId).n;

  const countries = new Set(bookings.map((b) => cityInfo(b.city).country));
  const eligible = [];
  if (bookings.length >= 1) eligible.push('first_journey');
  if (bookings.length >= 3) eligible.push('explorer');
  if (countries.size >= 3) eligible.push('globetrotter');
  if (reviewCount >= 1) eligible.push('feedback_star');
  if (reviewCount >= 3) eligible.push('trusted_voice');
  if (lifetimeCoins >= 500) eligible.push('coin_collector');

  const existing = new Set(
    db.prepare('SELECT code FROM user_awards WHERE user_id = ?').all(userId).map((r) => r.code)
  );
  const earned = [];
  for (const code of eligible) {
    if (existing.has(code)) continue;
    db.prepare('INSERT OR IGNORE INTO user_awards (user_id, code) VALUES (?, ?)').run(userId, code);
    earned.push(awardInfo(code));
  }
  return earned;
}
