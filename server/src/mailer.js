import { toYuan } from './utils.js';
import { formatLocal, currencyMeta } from './currencies.js';

/**
 * Transactional email outbox.
 * No external SMTP is configured in this assessment project: every message is rendered as
 * plain text and stored in the `emails` table, so the guest, the host and the admin can read
 * exactly what was sent (booking confirmations, review requests, review notifications...).
 */

export function queueEmail(db, { userId = null, to, subject, kind, bookingId = null, body }) {
  const info = db
    .prepare('INSERT INTO emails (user_id, to_email, subject, kind, booking_id, body) VALUES (?, ?, ?, ?, ?, ?)')
    .run(userId, to, subject, kind, bookingId, body);
  return db.prepare('SELECT * FROM emails WHERE id = ?').get(info.lastInsertRowid);
}

/** Loads everything an email template needs about a booking. */
export function loadEmailContext(db, bookingId) {
  const row = db
    .prepare(
      `SELECT b.*, p.name AS property_name, p.city AS property_city, p.address AS property_address, p.owner_id,
              u.name AS guest_name, u.email AS guest_email,
              o.name AS host_name, o.email AS host_email
       FROM bookings b
       JOIN properties p ON p.id = b.property_id
       JOIN users u ON u.id = b.guest_id
       JOIN users o ON o.id = p.owner_id
       WHERE b.id = ?`
    )
    .get(bookingId);
  if (!row) return null;
  const cur = row.currency || 'CNY';
  const fx = row.fx_rate || 1;
  const meta = currencyMeta(cur);
  const local = (cents) => formatLocal(toYuan(cents), cur, fx);
  return { row, cur, fx, meta, local };
}

function priceLines(ctx) {
  const { row, local, cur, fx, meta } = ctx;
  const lines = [
    `  ${local(row.nightly_rate)} × ${row.nights} ${row.nights === 1 ? 'night' : 'nights'}   ${local(row.nightly_rate * row.nights)}`,
  ];
  if (row.cleaning_fee > 0) lines.push(`  Cleaning fee   ${local(row.cleaning_fee)}`);
  if (row.discount_amount > 0) lines.push(`  Coupon ${row.coupon_code || ''}   − ${local(row.discount_amount)}`);
  lines.push(`  Subtotal (host amount)   ${local(row.subtotal)}`);
  // Country-specific taxes (VAT/GST, city tax, levies) added on top of the host's subtotal.
  let taxLines = [];
  try {
    taxLines = JSON.parse(row.tax_details || '[]');
  } catch {
    taxLines = [];
  }
  for (const t of taxLines) {
    const pct = t.rateBp ? ` (${t.ratePercent ?? Math.round(t.rateBp) / 100}%)` : '';
    lines.push(`  ${t.name}${pct}   ${local(t.amountCents || 0)}`);
  }
  if (row.tax_amount > 0) lines.push(`  Taxes & fees total   ${local(row.tax_amount)}`);
  const totalCents = row.total_amount ?? row.subtotal + (row.tax_amount || 0);
  lines.push(`  Total paid   ${local(totalCents)}`);
  if (row.payment_currency && row.payment_currency !== cur && row.payment_amount != null) {
    lines.push(`  Charged   ${row.payment_currency} ${Number(row.payment_amount).toFixed(2)} (1 CNY = ${row.payment_rate} ${row.payment_currency})`);
  }
  lines.push(`  Guest service fee   ${local(0)}`);
  lines.push(`  Platform fee (${Math.round(row.commission_rate * 100)}%)   ${local(row.commission_amount)}   (deducted from the host's payout)`);
  lines.push(`  Host receives   ${local(row.payout_amount)}`);
  lines.push(`  (Base currency CNY: ¥${toYuan(totalCents).toFixed(2)} · 1 CNY = ${fx} ${cur}${meta.name ? `, ${meta.name}` : ''})`);
  return lines.join('\n');
}

const STAY_CHECKS_NOTE =
  'Check-in and check-out use a two-sided confirmation: each side presses the button in their own\n' +
  'account and both timestamps are visible to both of you, so there is a shared record of the stay.';

/* ------------------------------ Booking ------------------------------ */

export function queueBookingConfirmedEmails(db, bookingId, { coinsEarned = 0, newAwards = [] } = {}) {
  const ctx = loadEmailContext(db, bookingId);
  if (!ctx) return [];
  const { row, local, cur } = ctx;
  const sent = [];

  const guestBody = [
    `Hi ${row.guest_name},`,
    '',
    `Your stay is confirmed and paid. Here is everything about booking #${row.id}.`,
    '',
    `Stay: ${row.property_name}`,
    `Address: ${row.property_address}, ${row.property_city}`,
    `Dates: ${row.check_in} → ${row.check_out} (${row.nights} ${row.nights === 1 ? 'night' : 'nights'})`,
    `Guests: ${row.guests}`,
    `Host: ${row.host_name}`,
    '',
    'PAYMENT RECEIPT',
    `  Method: ${row.payment_method || 'Card'} (${row.payment_gateway} gateway)`,
    `  Transaction: ${row.payment_ref || '—'}`,
    `  Status: ${row.payment_status === 'paid' ? 'PAID' : row.payment_status}`,
    '',
    `PRICE BREAKDOWN — shown in ${cur}, the local currency of ${row.property_city}`,
    priceLines(ctx),
    '',
    'CHECK-IN & CHECK-OUT',
    STAY_CHECKS_NOTE,
    'When you arrive, open My trips and press "Check in". Your host confirms from the host dashboard.',
    'Free cancellation any time before your check-in day — the payment is refunded in full.',
    '',
    coinsEarned > 0
      ? `REWARDS: you earned ${coinsEarned} coins on this booking (1 coin = CNY 0.10). Redeem them for coupons in Rewards.`
      : 'REWARDS: collect coins on every booking and redeem them for coupons.',
    ...(newAwards.length ? [`New award unlocked: ${newAwards.map((a) => `${a.icon} ${a.title}`).join(', ')}`] : []),
    '',
    '— StayDirect · Abodes, Villas, Casas & Inns',
  ].join('\n');

  sent.push(
    queueEmail(db, {
      userId: row.guest_id,
      to: row.guest_email,
      subject: `Booking confirmed #${row.id} — ${row.property_name} (${row.check_in} → ${row.check_out})`,
      kind: 'booking_confirmation',
      bookingId: row.id,
      body: guestBody,
    })
  );

  const hostBody = [
    `Hi ${row.host_name},`,
    '',
    `${row.guest_name} just booked ${row.property_name} — booking #${row.id}.`,
    '',
    `Dates: ${row.check_in} → ${row.check_out} (${row.nights} ${row.nights === 1 ? 'night' : 'nights'})`,
    `Guests: ${row.guests}`,
    `Guest: ${row.guest_name} (${row.guest_email})`,
    '',
    'PAYMENT (shared with the guest for transparency)',
    `  Method: ${row.payment_method || 'Card'} (${row.payment_gateway} gateway)`,
    `  Transaction: ${row.payment_ref || '—'}`,
    `  Status: ${row.payment_status === 'paid' ? 'PAID' : row.payment_status}`,
    '',
    `YOUR PAYOUT — shown in ${cur}, the local currency of ${row.property_city}`,
    priceLines(ctx),
    '',
    'STAY VERIFICATION',
    STAY_CHECKS_NOTE,
    'Confirm the guest\'s check-in and check-out from Host dashboard → Bookings.',
    '',
    '— StayDirect',
  ].join('\n');

  sent.push(
    queueEmail(db, {
      userId: row.owner_id,
      to: row.host_email,
      subject: `New paid booking #${row.id} — ${row.property_name} (${row.check_in} → ${row.check_out})`,
      kind: 'host_new_booking',
      bookingId: row.id,
      body: hostBody,
    })
  );

  return sent;
}

export function queueBookingCancelledEmail(db, bookingId, { refundRef = null, cancelledBy = 'guest' } = {}) {
  const ctx = loadEmailContext(db, bookingId);
  if (!ctx) return null;
  const { row, local } = ctx;
  const body = [
    `Hi ${row.guest_name},`,
    '',
    `Booking #${row.id} for ${row.property_name} (${row.check_in} → ${row.check_out}) was cancelled by ${cancelledBy}.`,
    '',
    'REFUND',
    `  Amount: ${local(row.total_amount ?? row.subtotal)}`,
    `  Method: ${row.payment_method || 'Card'} (${row.payment_gateway} gateway)`,
    `  Refund reference: ${refundRef || row.refund_ref || '—'}`,
    `  Status: ${row.payment_status === 'refunded' ? 'REFUNDED' : row.payment_status}`,
    '',
    'The dates were released for other guests and the platform fee is voided (no commission is charged).',
    row.coupon_code ? `Your coupon ${row.coupon_code} was returned to your account and can be used again before it expires.` : null,
    '',
    '— StayDirect',
  ]
    .filter((line) => line !== null)
    .join('\n');
  return queueEmail(db, {
    userId: row.guest_id,
    to: row.guest_email,
    subject: `Booking cancelled & refunded #${row.id} — ${row.property_name}`,
    kind: 'booking_cancelled',
    bookingId: row.id,
    body,
  });
}

/* ------------------------------ Reviews ------------------------------ */

/** Sends the "How was your stay?" email once per completed booking. */
export function queueReviewRequestEmail(db, bookingId) {
  const existing = db
    .prepare("SELECT id FROM emails WHERE booking_id = ? AND kind = 'review_request' LIMIT 1")
    .get(bookingId);
  if (existing) return null;
  const ctx = loadEmailContext(db, bookingId);
  if (!ctx) return null;
  const { row } = ctx;
  const body = [
    `Hi ${row.guest_name},`,
    '',
    `How was your stay at ${row.property_name} (${row.property_city})?`,
    '',
    'Share your feedback from My trips — it takes a minute and earns you 100 coins plus the ⭐ Feedback Star award.',
    'Your feedback is published on the listing page to help future guests, and a copy is emailed to the host.',
    '',
    `Stay: ${row.check_in} → ${row.check_out} · Booking #${row.id}`,
    '',
    '— StayDirect',
  ].join('\n');
  return queueEmail(db, {
    userId: row.guest_id,
    to: row.guest_email,
    subject: `How was ${row.property_name}? Leave your feedback and earn 100 coins`,
    kind: 'review_request',
    bookingId: row.id,
    body,
  });
}

export function queueReviewEmails(db, bookingId, review, { coinsEarned = 0, newAwards = [] } = {}) {
  const ctx = loadEmailContext(db, bookingId);
  if (!ctx) return [];
  const { row } = ctx;
  const stars = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
  const sent = [];

  sent.push(
    queueEmail(db, {
      userId: row.owner_id,
      to: row.host_email,
      subject: `New ${review.rating}-star feedback for ${row.property_name}`,
      kind: 'review_received',
      bookingId: row.id,
      body: [
        `Hi ${row.host_name},`,
        '',
        `${row.guest_name} left feedback for ${row.property_name} (booking #${row.id}):`,
        '',
        `  ${stars}  ${review.rating}/5`,
        `  “${review.comment}”`,
        '',
        'The review is now published on your listing page.',
        '',
        '— StayDirect',
      ].join('\n'),
    })
  );

  sent.push(
    queueEmail(db, {
      userId: row.guest_id,
      to: row.guest_email,
      subject: `Thanks for your feedback — ${coinsEarned} coins added`,
      kind: 'review_thanks',
      bookingId: row.id,
      body: [
        `Hi ${row.guest_name},`,
        '',
        `Thank you for rating ${row.property_name} ${review.rating}/5.`,
        `We added ${coinsEarned} coins to your account for the feedback (1 coin = CNY 0.10) — redeem them for coupons in Rewards.`,
        ...(newAwards.length ? [`New award unlocked: ${newAwards.map((a) => `${a.icon} ${a.title}`).join(', ')}`] : []),
        '',
        '— StayDirect',
      ].join('\n'),
    })
  );

  return sent;
}

export function queueWelcomeEmail(db, user, coupon) {
  return queueEmail(db, {
    userId: user.id,
    to: user.email,
    subject: 'Welcome to StayDirect — your welcome coupon is inside',
    kind: 'welcome',
    body: [
      `Hi ${user.name},`,
      '',
      'Welcome to StayDirect — book abodes, villas, casas and inns directly with their hosts.',
      '',
      coupon
        ? `Welcome gift: coupon ${coupon.code} — ${coupon.label}. Apply it at checkout on your first booking.`
        : 'Check Rewards for coupons and coins.',
      '',
      'Every booking shows the full price up front (guest service fee: 0) and both you and your host confirm',
      'check-in and check-out, so the stay record is transparent for everyone.',
      '',
      '— StayDirect',
    ].join('\n'),
  });
}
