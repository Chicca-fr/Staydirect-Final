/**
 * Printable booking receipt (v9).
 *
 * One source of truth for the receipt layout: the client renders the same structure in
 * BookingReceipt.vue (printable A4 page with "Print / Save as PDF"), and the server can emit a
 * standalone A4 HTML document at GET /api/bookings/:id/receipt (for e-mail, sharing or printing
 * from any device). Amounts are the snapshots stored on the booking: stay currency, the
 * currency the guest actually paid in, and the exchange rate used — never recalculated.
 */
import { currencyMeta } from './currencies.js';

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Formats an amount (major units) in a currency using the currency's decimals and symbol. */
export function formatMoney(amount, currency) {
  const meta = currencyMeta(currency || 'CNY');
  const n = Number(amount || 0);
  let text;
  try {
    text = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: meta.code,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: meta.decimals,
      maximumFractionDigits: meta.decimals,
    }).format(n);
  } catch {
    text = `${meta.symbol} ${n.toFixed(meta.decimals)}`;
  }
  return text.replace('CN¥', '¥');
}

/**
 * Builds the printable HTML document for a serialized booking (see serializeBooking in utils.js).
 * Returns a complete HTML page (UTF-8) that prints cleanly to A4 / PDF.
 */
export function renderReceiptHtml(booking, { guest = null, property = null } = {}) {
  const b = booking;
  const stayCur = b.currency || 'CNY';
  const m = (v) => esc(formatMoney(v, stayCur));
  const paidCur = b.paymentCurrency || stayCur;
  const paidConverted = paidCur !== stayCur;
  const charged = esc(formatMoney(b.paymentAmount, paidCur));
  const statusLabel =
    b.status === 'cancelled' ? 'CANCELLED' : b.paymentStatus === 'refunded' ? 'REFUNDED' : 'PAID';
  const rows = [];
  const row = (label, value, cls = '') => `<tr class="${cls}"><td>${label}</td><td class="num">${value}</td></tr>`;

  rows.push(row(`${esc(formatMoney(b.nightlyRate, stayCur))} × ${b.nights} ${b.nights === 1 ? 'night' : 'nights'}`, m(b.nightlyRate * b.nights)));
  if (b.cleaningFee > 0) rows.push(row('Cleaning fee', m(b.cleaningFee)));
  if (b.discountAmount > 0) rows.push(row(`Coupon ${esc(b.couponCode || '')}`, `− ${m(b.discountAmount)}`, 'discount'));
  rows.push(row('Subtotal', m(b.subtotal)));
  for (const tx of b.taxDetails || []) {
    rows.push(row(`${esc(tx.name)}${tx.ratePercent ? ` (${tx.ratePercent}%)` : ''}`, m(tx.amount)));
  }
  rows.push(row('Total paid', paidConverted ? charged : m(b.totalAmount), 'total'));
  if (paidConverted) {
    rows.push(row(`Total in stay currency (${esc(stayCur)})`, m(b.totalAmount)));
    rows.push(row(`Exchange rate used (1 CNY)`, `${esc(b.paymentRate)} ${esc(paidCur)}`));
  }
  rows.push(row('StayDirect fee (3%) — paid by the host', m(b.commissionAmount)));
  rows.push(row('Host payout', m(b.payoutAmount)));

  const addressParts = property
    ? [property.address, property.city, property.country].filter(Boolean).join(', ')
    : [b.propertyCity].filter(Boolean).join(', ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>StayDirect receipt — Booking #${esc(b.id)}</title>
<style>
  :root { --ink: #1c2430; --muted: #6b7580; --line: #e4ded2; --teal: #11736b; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: var(--ink); background: #f6f3ee; }
  .sheet { max-width: 760px; margin: 0 auto; background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 36px 40px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid var(--ink); padding-bottom: 16px; }
  .brand { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
  .brand span { color: var(--teal); }
  .muted { color: var(--muted); font-size: 12.5px; }
  .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #e2f2ef; color: var(--teal); }
  h1 { font-size: 18px; margin: 22px 0 4px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 28px; margin: 18px 0; }
  .k { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); font-weight: 700; }
  .v { font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  td { padding: 7px 0; border-bottom: 1px dashed var(--line); }
  td.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  tr.total td { font-weight: 800; font-size: 16px; border-bottom: 2px solid var(--ink); }
  tr.discount td { color: var(--teal); }
  .note { margin-top: 20px; padding: 12px 14px; background: #faf7f1; border: 1px solid var(--line); border-radius: 10px; font-size: 12.5px; color: #4c5866; }
  .foot { margin-top: 26px; font-size: 11.5px; color: var(--muted); text-align: center; }
  .print-bar { max-width: 760px; margin: 0 auto 16px; display: flex; justify-content: flex-end; }
  .print-bar button { background: var(--ink); color: #fff; border: 0; border-radius: 999px; padding: 10px 20px; font-weight: 700; cursor: pointer; }
  @media print {
    body { background: #fff; padding: 0; }
    .print-bar { display: none; }
    .sheet { border: 0; border-radius: 0; padding: 24px 28px; max-width: none; }
    @page { size: A4; margin: 14mm; }
  }
</style>
</head>
<body>
  <div class="print-bar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
  <div class="sheet">
    <div class="head">
      <div>
        <div class="brand">Stay<span>Direct</span></div>
        <div class="muted">Direct booking receipt</div>
      </div>
      <div style="text-align:right">
        <div class="pill">${statusLabel}</div>
        <div class="muted" style="margin-top:6px">Booking #${esc(b.id)}</div>
      </div>
    </div>

    <h1>${esc(b.propertyName || 'Your stay')}</h1>
    <div class="muted">${esc(addressParts || '')}</div>

    <div class="grid">
      <div><div class="k">Guest</div><div class="v">${esc(b.guestName || guest?.name || '—')}</div>${b.guestEmail ? `<div class="muted">${esc(b.guestEmail)}</div>` : ''}</div>
      <div><div class="k">Booked on</div><div class="v">${esc(b.createdAt || '')}</div></div>
      <div><div class="k">Check-in</div><div class="v">${esc(b.checkIn)}</div></div>
      <div><div class="k">Check-out</div><div class="v">${esc(b.checkOut)}</div></div>
      <div><div class="k">Stay</div><div class="v">${esc(b.nights)} ${b.nights === 1 ? 'night' : 'nights'} · ${esc(b.guests)} ${b.guests === 1 ? 'guest' : 'guests'}</div></div>
      <div><div class="k">Payment</div><div class="v">${esc(b.paymentMethod || '—')}</div><div class="muted">${esc(b.paymentRef || '')}${b.paidAt ? ` · ${esc(b.paidAt)}` : ''}</div></div>
    </div>

    <table>
      <tbody>
        ${rows.join('\n        ')}
      </tbody>
    </table>

    <div class="note">
      <strong>Payment notice — sandbox mode.</strong> StayDirect is a student project. Payments are simulated in
      sandbox mode through the selected gateway and no real money is collected. The amounts above were
      snapshotted when the booking was created: the stay currency (${esc(stayCur)}) and the currency you paid
      in (${esc(paidCur)}) never change afterwards. ${paidConverted ? `You paid ${charged} at 1 CNY = ${esc(b.paymentRate)} ${esc(paidCur)}.` : ''}
      ${b.status === 'cancelled' ? `This booking was cancelled${b.cancelledBy ? ` by the ${esc(b.cancelledBy)}` : ''}${b.refundRef ? ` and refunded (ref ${esc(b.refundRef)})` : ''}.` : ''}
    </div>

    <div class="foot">StayDirect · flat 3% host commission · questions? Contact the host through your Trips page.</div>
  </div>
</body>
</html>`;
}
