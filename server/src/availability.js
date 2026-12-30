import { todayStr } from './utils.js';
import { queueReviewRequestEmail } from './mailer.js';

/** Statuses that count as a real (earning) booking: confirmed, checked in, completed. */
export const ACTIVE_STATUSES = ['confirmed', 'checked_in', 'completed'];

/** Statuses that hold the dates and block other bookings. */
export const OCCUPYING_STATUSES = ['confirmed', 'checked_in'];

/**
 * A stay whose check-out day is over is automatically marked as completed (no cron job needed).
 * On the check-out day itself the booking stays active so the guest and host can complete the
 * two-sided check-out. Completing a stay queues the "How was your stay?" review email once.
 */
export function settlePastBookings(db, today = todayStr()) {
  const rows = db
    .prepare(`SELECT id FROM bookings WHERE status IN ('confirmed', 'checked_in') AND check_out < ?`)
    .all(today);
  for (const r of rows) {
    db.prepare(`UPDATE bookings SET status = 'completed' WHERE id = ?`).run(r.id);
    queueReviewRequestEmail(db, r.id);
  }
}

/**
 * Recomputes a booking's status from the two-sided check-in / check-out handshake:
 *  - both guest and host confirmed check-in  → status 'checked_in'
 *  - both guest and host confirmed check-out → status 'completed' (+ review request email)
 */
export function syncStayStatus(db, bookingId) {
  const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
  if (!b || b.status === 'cancelled' || b.status === 'completed') return b;
  let next = b.status;
  if (b.guest_checked_out_at && b.host_checked_out_at) next = 'completed';
  else if (b.guest_checked_in_at && b.host_checked_in_at) next = 'checked_in';
  if (next !== b.status) {
    db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(next, bookingId);
    if (next === 'completed') queueReviewRequestEmail(db, bookingId);
  }
  return db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
}

/**
 * Range semantics: a stay occupies nights [checkIn, checkOut).
 * Two ranges overlap when: existing.start < new.end AND existing.end > new.start.
 */
export function findOverlappingBooking(db, propertyId, start, end) {
  return db
    .prepare(
      `SELECT id, check_in, check_out FROM bookings
       WHERE property_id = ? AND status IN ('confirmed', 'checked_in')
         AND check_in < ? AND check_out > ?
       LIMIT 1`
    )
    .get(propertyId, end, start);
}

export function findOverlappingBlock(db, propertyId, start, end) {
  return db
    .prepare(
      `SELECT id, start_date, end_date, reason FROM blocked_dates
       WHERE property_id = ? AND start_date < ? AND end_date > ?
       LIMIT 1`
    )
    .get(propertyId, end, start);
}

export function getUnavailableRanges(db, propertyId) {
  const bookedRanges = db
    .prepare(
      `SELECT check_in AS start, check_out AS end FROM bookings
       WHERE property_id = ? AND status IN ('confirmed', 'checked_in') ORDER BY check_in`
    )
    .all(propertyId);
  const blockedRanges = db
    .prepare(
      `SELECT id, start_date AS start, end_date AS end, reason FROM blocked_dates
       WHERE property_id = ? ORDER BY start_date`
    )
    .all(propertyId);
  return { bookedRanges, blockedRanges };
}
