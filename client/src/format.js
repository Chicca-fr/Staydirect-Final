/** Display helpers shared across components. */
import { CURRENCIES, currencyMeta } from './data/currencies.js';

const fmtCache = new Map();

function formatter(currency, decimals, locale = 'en-US') {
  const key = `${locale}:${currency}:${decimals}`;
  if (!fmtCache.has(key)) {
    try {
      fmtCache.set(
        key,
        new Intl.NumberFormat(locale, {
          style: 'currency',
          currency,
          currencyDisplay: 'narrowSymbol',
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      );
    } catch {
      fmtCache.set(key, null);
    }
  }
  return fmtCache.get(key);
}

/**
 * Formats a base-CNY amount in a local currency.
 *  - money(1600)            → "¥1,600" (base CNY)
 *  - money(680, 'KES')      → "Ksh 12,376" (local currency of the stay's country)
 *  - money(680, 'KES', 18.2) → uses a snapshotted rate (bookings store their own fxRate)
 *  - money(680, 'KES', null, 'fr') → number formatting in another interface language
 */
export function money(value, currency = 'CNY', rate = null, locale = 'en-US') {
  const n = Number(value || 0);
  const code = CURRENCIES[currency] ? currency : 'USD';
  const meta = currencyMeta(code);
  const r = rate ?? meta.rate;
  const local = code === 'CNY' ? n : n * r;
  const fmt = formatter(code, meta.decimals, locale);
  if (!fmt) return `${meta.symbol} ${local.toFixed(meta.decimals)}`;
  return fmt.format(local).replace('CN¥', '¥');
}

/**
 * Converts a base-CNY amount to the integer minor units of `currency` (2 decimals for most
 * currencies, 0 for zero-decimal ones such as KES or NGN). One rounding per amount — the
 * single definition behind every converted price on the page (mirrors server/src/money.js).
 *   minorUnits(2583.2352, 'MAD') → 258324  (MAD 2,583.24)
 */
export function minorUnits(valueCny, currency = 'CNY', rate = null) {
  const meta = currencyMeta(currency);
  const r = rate ?? meta.rate;
  const factor = 10 ** meta.decimals;
  const minor = Number(valueCny || 0) * r * factor;
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor);
}

/** Formats integer minor units of `currency` as a currency string ("MAD 2,583.24", "KSh 24,693"). */
export function moneyMinor(minor, currency = 'CNY', locale = 'en-US') {
  const code = CURRENCIES[currency] ? currency : 'USD';
  const meta = currencyMeta(code);
  const factor = 10 ** meta.decimals;
  const fmt = formatter(code, meta.decimals, locale);
  const value = Number(minor || 0) / factor;
  if (!fmt) return `${meta.symbol} ${value.toFixed(meta.decimals)}`;
  return fmt.format(value).replace('CN¥', '¥');
}

/**
 * A price line in the stay's currency, rounded once at this line (so `× nights` always
 * reconciles with the subtotal shown next to it). Returns integer minor units.
 */
export function lineMinor(valueCny, currency = 'CNY', rate = null) {
  return minorUnits(valueCny, currency, rate);
}

/**
 * Splits a base-CNY breakdown (subtotal, tax total) into the stay currency exactly as the
 * server will snapshot it: each line is rounded once to the currency's minor unit; the total
 * is converted independently and equals subtotalMinor + taxMinor whenever that is exact
 * (single line), otherwise the converted total is authoritative.
 */
export function convertBreakdown({ subtotalCny, taxCny = 0, currency = 'CNY', rate = null }) {
  const meta = currencyMeta(currency);
  const subtotalMinor = minorUnits(subtotalCny, currency, rate);
  const taxMinor = minorUnits(taxCny, currency, rate);
  const totalMinor = minorUnits(Number(subtotalCny || 0) + Number(taxCny || 0), currency, rate);
  return { currency, decimals: meta.decimals, subtotalMinor, taxMinor, totalMinor };
}

/** Plain integer money conversion: base-CNY amount → major units in `currency`. */
export function convertMoney(valueCny, currency = 'CNY', rate = null) {
  const meta = currencyMeta(currency);
  return minorUnits(valueCny, currency, rate) / 10 ** meta.decimals;
}

/**
 * Display-currency conversion: an amount in `fromCurrency` (a stay's local currency or CNY)
 * shown in the guest's chosen display currency. Rounded once to the display currency's minor
 * unit (integer maths), so "MAD 2,583.24" shown in USD is converted and rounded a single time.
 * Returns null when no display currency is active or it equals the amount's own currency
 * (so callers can show the local price only).
 */
export function moneyDisplay(value, displayCurrency, { fromCurrency = 'CNY', fromRate = null, locale = 'en-US' } = {}) {
  const minor = displayMinor(value, displayCurrency, { fromCurrency, fromRate });
  if (minor === null) return null;
  return moneyMinor(minor, displayCurrency, locale);
}

/**
 * Integer minor units of `value` (in `fromCurrency`) expressed in `displayCurrency`.
 * Returns null when no conversion applies (no display currency, same currency, unknown rate).
 */
export function displayMinor(value, displayCurrency, { fromCurrency = 'CNY', fromRate = null } = {}) {
  if (!displayCurrency) return null;
  const from = fromCurrency || 'CNY';
  if (from === displayCurrency) return null;
  const fromMeta = currencyMeta(from);
  const toMeta = currencyMeta(displayCurrency);
  const valueMinor = Math.round(Number(value || 0) * 10 ** fromMeta.decimals);
  const rate = fromRate ?? fromMeta.rate;
  if (!Number.isFinite(valueMinor) || !Number.isFinite(rate) || rate <= 0) return null;
  // from minor → CNY major → display major → display minor
  const inCny = valueMinor / 10 ** fromMeta.decimals / rate;
  const out = inCny * toMeta.rate * 10 ** toMeta.decimals;
  if (!Number.isFinite(out)) return null;
  return Math.round(out);
}

/**
 * A money cell that always shows the original amount in its own currency and, when a display
 * currency is active, the converted amount underneath (labelled "≈ … display · indicative").
 * Keeps original, display and transaction currency visibly distinct (v9 requirement).
 */
export function moneyPair(value, currency, displayCurrency, { rate = null, locale = 'en-US' } = {}) {
  const meta = currencyMeta(currency || 'CNY');
  const r = rate ?? meta.rate;
  const original = moneyMinor(minorUnits(value, currency || 'CNY', r), currency || 'CNY', locale);
  const minor = displayMinor(value, displayCurrency, { fromCurrency: currency || 'CNY', fromRate: r });
  if (minor === null) return { original, display: null };
  return { original, display: moneyMinor(minor, displayCurrency, locale) };
}

/** Formats a base-CNY amount in the local currency snapshotted on a booking. */
export function moneyBooking(value, booking) {
  return money(value, booking?.currency || 'CNY', booking?.fxRate ?? 1);
}

/** 1,234 → "1,234" */
export function coins(value) {
  return new Intl.NumberFormat('en-US').format(Math.round(Number(value || 0)));
}

export function percent(rate) {
  return `${Math.round(Number(rate || 0) * 10000) / 100}%`;
}

/** Local ISO date YYYY-MM-DD for Date (avoids UTC off-by-one errors). */
export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO() {
  return toISODate(new Date());
}

export function addDaysISO(iso, days) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const a = Date.parse(`${checkIn}T00:00:00Z`);
  const b = Date.parse(`${checkOut}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 2026-12-20 -> "20 Dec 2026" */
export function prettyDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** 2026-12-20 -> "20 Dec" */
export function shortDate(iso) {
  if (!iso) return '';
  const [, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

export function prettyRange(start, end) {
  return `${shortDate(start)} – ${prettyDate(end)}`;
}

/** "2026-12-17 10:20:00" -> "17 Dec 2026 · 10:20" */
export function prettyDateTime(value) {
  if (!value) return '';
  const [datePart, timePart = ''] = String(value).split(/[ T]/);
  const day = prettyDate(datePart);
  const hm = timePart.slice(0, 5);
  return hm ? `${day} · ${hm}` : day;
}

export const STATUS_LABELS = {
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  completed: 'Completed',
  cancelled: 'Cancelled',
  pending: 'Pending review',
  approved: 'Live',
  rejected: 'Rejected',
  archived: 'Archived',
};

export const PAYMENT_STATUS_LABELS = {
  unpaid: 'Unpaid',
  paid: 'Paid',
  refunded: 'Refunded',
};

export const EMAIL_KIND_LABELS = {
  booking_confirmation: 'Booking confirmation',
  host_new_booking: 'New booking',
  booking_cancelled: 'Cancellation & refund',
  review_request: 'Feedback request',
  review_received: 'New feedback',
  review_thanks: 'Thanks for feedback',
  welcome: 'Welcome',
};
