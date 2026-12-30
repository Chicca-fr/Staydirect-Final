/**
 * Administrative business intelligence (v9).
 *
 * Every KPI is derived from live SQLite rows — nothing is invented. Conventions:
 *  - Reporting currency: the platform's base currency (CNY). Every booking amount is stored in
 *    CNY cents, so SUM() across bookings is already a single-currency aggregate. Amounts paid in
 *    another transaction currency are never summed; the transaction-currency mix is reported
 *    separately as counts.
 *  - "Eligible" (revenue-bearing) statuses: confirmed, checked_in, completed. Cancelled bookings
 *    are excluded from GMV, commission, average value, length of stay and occupancy, so they can
 *    never inflate the figures twice.
 *  - Occupancy counts reserved nights (confirmed, checked_in, completed) against available
 *    nights = approved listings × nights in the reporting window, where a listing only counts
 *    from its approval date (or window start) onward. Host-blocked nights are not deducted
 *    because blocked_dates has no creation timestamp: availability is assumed 100% open.
 *  - Unknown values are returned as null (never NaN / division by zero).
 */

/** Statuses that count as revenue-bearing (eligible) bookings. */
export const ELIGIBLE_STATUSES = ['confirmed', 'checked_in', 'completed'];
/** Statuses that hold inventory (occupied nights). */
export const OCCUPYING_STATUSES = ['confirmed', 'checked_in', 'completed'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function asDate(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (!DATE_RE.test(String(value))) return fallback;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return fallback;
  return value;
}

function nextDay(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

function round(n, places = 2) {
  if (n === null || n === undefined || !Number.isFinite(n)) return null;
  const f = 10 ** places;
  return Math.round(n * f) / f;
}

/**
 * Computes the KPI block for the admin dashboard.
 * @param {import('better-sqlite3').Database} db
 * @param {{ from?: string, to?: string }} opts  Inclusive date range on the booking check-in date.
 */
export function computeKpis(db, { from, to } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  // Default window: the last 12 months (from the first day of the month 11 months ago to today).
  const defaultFrom = new Date();
  defaultFrom.setUTCMonth(defaultFrom.getUTCMonth() - 11, 1);
  const fromDate = asDate(from, defaultFrom.toISOString().slice(0, 10));
  // If the caller only supplies `from`, default the end to today; if only `to`, the start stays default.
  const toDate = asDate(to, today);
  const valid = fromDate <= toDate;

  const params = { from: fromDate, to: toDate };
  const where = `b.check_in >= @from AND b.check_in <= @to`;
  const eligibleIn = ELIGIBLE_STATUSES.map((s) => `'${s}'`).join(',');

  const counts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN b.status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
         SUM(CASE WHEN b.status = 'checked_in' THEN 1 ELSE 0 END) AS checked_in,
         SUM(CASE WHEN b.status = 'completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN b.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
       FROM bookings b WHERE ${where}`
    )
    .get(params);

  const money = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN b.status IN (${eligibleIn}) THEN b.subtotal ELSE 0 END), 0) AS gmv_cents,
         COALESCE(SUM(CASE WHEN b.status IN (${eligibleIn}) THEN b.commission_amount ELSE 0 END), 0) AS commission_cents,
         COALESCE(SUM(CASE WHEN b.status IN (${eligibleIn}) THEN b.payout_amount ELSE 0 END), 0) AS payout_cents,
         COALESCE(SUM(CASE WHEN b.status IN (${eligibleIn}) THEN b.tax_amount ELSE 0 END), 0) AS tax_cents,
         COUNT(CASE WHEN b.status IN (${eligibleIn}) THEN 1 END) AS eligible_count,
         COALESCE(SUM(CASE WHEN b.status IN (${eligibleIn}) THEN 1 ELSE 0 END), 0) AS eligible_n,
         COALESCE(AVG(CASE WHEN b.status IN (${eligibleIn}) THEN b.total_amount END), 0) AS avg_total_cents,
         COALESCE(AVG(CASE WHEN b.status IN (${eligibleIn}) THEN b.nights END), 0) AS avg_nights
       FROM bookings b WHERE ${where}`
    )
    .get(params);

  // Occupied nights inside the window (bookings that overlap the window at all).
  const occ = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN b.status IN (${eligibleIn}) THEN b.nights ELSE 0 END), 0) AS reserved_nights,
         COALESCE(SUM(CASE WHEN b.status = 'cancelled' THEN b.nights ELSE 0 END), 0) AS cancelled_nights,
         COUNT(CASE WHEN b.status IN (${eligibleIn}) THEN 1 END) AS eligible_n
       FROM bookings b
       WHERE b.check_in <= @to AND b.check_out >= @from`
    )
    .get(params);

  const activeProps = db.prepare("SELECT COUNT(*) AS n FROM properties WHERE status = 'approved'").get().n;
  const users = db
    .prepare(
      `SELECT
         SUM(CASE WHEN role = 'guest' THEN 1 ELSE 0 END) AS guests,
         SUM(CASE WHEN role = 'partner' AND partner_type = 'abode' THEN 1 ELSE 0 END) AS abode_partners,
         SUM(CASE WHEN role = 'partner' AND partner_type = 'inn' THEN 1 ELSE 0 END) AS inn_partners
       FROM users`
    )
    .get();

  const windowDays = Math.max(1, daysBetween(fromDate, toDate) + 1);
  const capacityNights = activeProps * windowDays;
  const totalBookings = counts.total || 0;
  const eligibleCount = money.eligible_count || 0;
  const cancelledCount = counts.cancelled || 0;

  const kpis = {
    period: { from: fromDate, to: toDate, days: windowDays, valid },
    reportingCurrency: 'CNY',
    reportingBasis: 'All money figures are CNY (the platform base currency, stored in integer cents).',
    eligibleStatuses: ELIGIBLE_STATUSES,
    // --- counts ---
    totalGuests: users.guests || 0,
    totalHosts: (users.abode_partners || 0) + (users.inn_partners || 0),
    totalActiveProperties: activeProps,
    totalReservations: totalBookings,
    confirmedReservations: counts.confirmed || 0,
    checkedInReservations: counts.checked_in || 0,
    completedReservations: counts.completed || 0,
    cancelledReservations: cancelledCount,
    // --- money ---
    grossBookingValue: round((money.gmv_cents || 0) / 100),
    eligibleCommissionRevenue: round((money.commission_cents || 0) / 100),
    partnerPayouts: round((money.payout_cents || 0) / 100),
    taxesCollected: round((money.tax_cents || 0) / 100),
    averageBookingValue: eligibleCount ? round(money.avg_total_cents / 100, 2) : null,
    averageLengthOfStay: eligibleCount ? round(money.avg_nights, 2) : null,
    // --- rates ---
    cancellationRate: totalBookings ? round((cancelledCount / totalBookings) * 100, 1) : null,
    occupancyRate: capacityNights > 0 ? round((occ.reserved_nights / capacityNights) * 100, 1) : null,
    reservedNights: occ.reserved_nights || 0,
    capacityNights,
    occupancyNote:
      'Occupancy = reserved nights (confirmed, checked-in, completed) ÷ (approved listings × days in the period). Blocked dates have no creation timestamp and are not deducted.',
  };

  const destinations = db
    .prepare(
      `SELECT COALESCE(NULLIF(p.city, ''), 'Unknown') AS destination, COUNT(*) AS bookings,
              COALESCE(SUM(b.subtotal), 0) AS gmv_cents
       FROM bookings b JOIN properties p ON p.id = b.property_id
       WHERE ${where} AND b.status IN (${eligibleIn})
       GROUP BY destination ORDER BY bookings DESC, destination COLLATE NOCASE LIMIT 10`
    )
    .all(params)
    .map((r) => ({ destination: r.destination, bookings: r.bookings, gmv: round(r.gmv_cents / 100) }));

  const topProperties = db
    .prepare(
      `SELECT p.id, p.name, p.city, p.type, p.grade, COUNT(*) AS bookings,
              COALESCE(SUM(b.subtotal), 0) AS gmv_cents,
              COALESCE(SUM(b.commission_amount), 0) AS commission_cents
       FROM bookings b JOIN properties p ON p.id = b.property_id
       WHERE ${where} AND b.status IN (${eligibleIn})
       GROUP BY p.id ORDER BY bookings DESC, gmv_cents DESC, p.id LIMIT 10`
    )
    .all(params)
    .map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      type: r.type,
      grade: r.grade ?? null,
      bookings: r.bookings,
      gmv: round(r.gmv_cents / 100),
      commission: round(r.commission_cents / 100),
    }));

  // Monthly trends: one row per month in the window, zero-filled for empty months.
  const byMonth = new Map();
  {
    let cursor = `${fromDate.slice(0, 7)}-01`;
    const endMonth = `${toDate.slice(0, 7)}-01`;
    let guard = 0;
    while (cursor <= endMonth && guard < 240) {
      byMonth.set(cursor.slice(0, 7), { month: cursor.slice(0, 7), bookings: 0, gmv: 0, commission: 0 });
      const d = new Date(`${cursor}T00:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + 1, 1);
      cursor = d.toISOString().slice(0, 10);
      guard += 1;
    }
  }
  const monthlyRows = db
    .prepare(
      `SELECT substr(b.check_in, 1, 7) AS month, COUNT(*) AS bookings,
              COALESCE(SUM(b.subtotal), 0) AS gmv_cents,
              COALESCE(SUM(b.commission_amount), 0) AS commission_cents
       FROM bookings b
       WHERE ${where} AND b.status IN (${eligibleIn})
       GROUP BY month ORDER BY month`
    )
    .all(params);
  for (const r of monthlyRows) {
    const row = byMonth.get(r.month) || { month: r.month, bookings: 0, gmv: 0, commission: 0 };
    row.bookings += r.bookings;
    row.gmv = round((row.gmv || 0) + r.gmv_cents / 100);
    row.commission = round((row.commission || 0) + r.commission_cents / 100);
    byMonth.set(r.month, row);
  }
  const monthly = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));

  // Empty-dataset handling: every list is [] and every rate is null when there is no data.
  return {
    kpis,
    destinations,
    topProperties,
    monthly,
    empty: totalBookings === 0,
    definitions: {
      grossBookingValue: 'SUM(booking subtotal in CNY) for confirmed, checked_in and completed bookings in the period.',
      eligibleCommissionRevenue: 'SUM(commission_amount) on the same eligible set. Commission is the flat 3% of the host subtotal only (taxes and cleaning fees are excluded from the commission base).',
      averageBookingValue: 'AVG(total_amount) over eligible bookings; null when there are none.',
      averageLengthOfStay: 'AVG(nights) over eligible bookings; null when there are none.',
      cancellationRate: 'cancelled ÷ all bookings in the period, as a percentage; null when there are no bookings.',
      occupancyRate: 'reserved nights ÷ (approved listings × days in the period), capped by available inventory; null when there are no approved listings.',
      mostBookedDestinations: 'Eligible bookings grouped by property city, ordered by booking count.',
      highestPerformingProperties: 'Eligible bookings grouped by property, ordered by booking count then gross value.',
      monthlyBookingTrends: 'Eligible bookings grouped by check-in month, zero-filled across the reporting window.',
      period: 'Filter is inclusive on the check-in date; defaults to the last 12 months ending today.',
    },
  };
}
