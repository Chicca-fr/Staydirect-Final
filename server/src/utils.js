import { config } from './config.js';
import { cityInfo, currencyMeta, convertFromCny } from './currencies.js';

/** Error type carrying an HTTP status, a stable machine-readable code and optional field errors. */
export class ApiError extends Error {
  constructor(status, code, message, fields = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/* ------------------------------------------------------------------ */
/* Money helpers: the database stores integer cents, the API speaks yuan */
/* ------------------------------------------------------------------ */

export const toCents = (yuan) => Math.round(Number(yuan) * 100);
export const toYuan = (cents) => Math.round(Number(cents)) / 100;

/** Validates a positive money amount (yuan) with at most 2 decimals. Returns cents or null. */
export function parseMoneyToCents(value, { allowZero = false } = {}) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (allowZero ? n < 0 : n <= 0) return null;
  const cents = Math.round(n * 100);
  if (Math.abs(n * 100 - cents) > 1e-6) return null; // more than 2 decimals
  return cents;
}

/* ------------------------------------------------------------------ */
/* Date helpers: all dates are ISO strings YYYY-MM-DD (lexicographically sortable) */
/* ------------------------------------------------------------------ */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Strictly validates a calendar date string such as 2026-02-30 (rejected). */
export function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Today's date in the server's local timezone. */
export function todayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function nightsBetween(checkIn, checkOut) {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);
}

/**
 * Validates a [checkIn, checkOut) range for a new booking.
 * Returns a field-error map (empty object when valid).
 */
export function validateStayRange(checkIn, checkOut, { allowPast = false } = {}) {
  const fields = {};
  const today = todayStr();
  if (!isValidDate(checkIn)) fields.checkIn = 'Check-in must be a valid date (YYYY-MM-DD).';
  if (!isValidDate(checkOut)) fields.checkOut = 'Check-out must be a valid date (YYYY-MM-DD).';
  if (Object.keys(fields).length) return fields;

  if (checkOut <= checkIn) {
    fields.checkOut = 'Check-out must be after check-in.';
    return fields;
  }
  if (!allowPast && checkIn < today) {
    fields.checkIn = 'Check-in cannot be in the past.';
  }
  const nights = nightsBetween(checkIn, checkOut);
  if (nights > config.maxNightsPerBooking) {
    fields.checkOut = `A single booking can be at most ${config.maxNightsPerBooking} nights.`;
  }
  return fields;
}

/* ------------------------------------------------------------------ */
/* Serializers: convert database rows into camelCase API objects        */
/* ------------------------------------------------------------------ */

export function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    partnerType: row.partner_type,
    coins: row.coins ?? 0,
    createdAt: row.created_at,
  };
}

export function serializeProperty(row, { ownerName = null } = {}) {
  if (!row) return null;
  let amenities = [];
  try {
    amenities = JSON.parse(row.amenities || '[]');
  } catch {
    amenities = [];
  }
  let photos = [];
  try {
    const parsed = JSON.parse(row.photos || '[]');
    photos = Array.isArray(parsed) ? parsed.filter((p) => typeof p === 'string' && p) : [];
  } catch {
    photos = [];
  }
  const legacy = cityInfo(row.city);
  // Structured location (geo tables joined in the query) with legacy city-based fallbacks.
  const countryName = row.country_name || legacy.country;
  const currency = row.country_currency || legacy.currency;
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerName: ownerName ?? row.owner_name ?? null,
    name: row.name,
    type: row.type,
    city: row.city,
    cityId: row.city_id ?? null,
    cityName: row.city_name || row.city,
    timezone: row.city_timezone || null,
    country: countryName,
    countryCode: row.country_code || null,
    regionId: row.region_id ?? null,
    regionName: row.region_name || null,
    districtId: row.district_id ?? null,
    districtName: row.district_name || null,
    postalCode: row.postal_code || null,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    currency,
    currencyName: currencyMeta(currency).name,
    address: row.address,
    description: row.description,
    pricePerNight: toYuan(row.price_per_night),
    cleaningFee: toYuan(row.cleaning_fee),
    maxGuests: row.max_guests,
    bedrooms: row.bedrooms,
    amenities,
    photos,
    suggestedGrade: row.suggested_grade ?? null,
    grade: row.grade ?? null,
    status: row.status,
    rejectionReason: row.rejection_reason || null,
    createdAt: row.created_at,
    ...(row.distance_km !== undefined && row.distance_km !== null
      ? { distanceKm: Math.round(row.distance_km * 10) / 10 }
      : {}),
  };
}

export function serializeBooking(row) {
  if (!row) return null;
  const taxCents = row.tax_amount || 0;
  const totalCents = row.total_amount ?? (row.subtotal + taxCents);
  let taxLines = [];
  try {
    const parsed = JSON.parse(row.tax_details || '[]');
    if (Array.isArray(parsed)) {
      taxLines = parsed.map((l) => ({
        code: l.code,
        name: l.name,
        kind: l.kind,
        rateBp: l.rateBp || 0,
        ratePercent: l.ratePercent || (l.rateBp ? l.rateBp / 100 : 0),
        perGuestNightCents: l.perGuestNightCents || 0,
        perNightCents: l.perNightCents || 0,
        amount: toYuan(l.amountCents || 0),
        note: l.note || '',
      }));
    }
  } catch {
    taxLines = [];
  }
  const stayCurrency = row.currency || 'CNY';
  const paymentCurrency = row.payment_currency || stayCurrency;
  const paymentRate = row.payment_rate ?? row.fx_rate ?? 1;
  const paymentAmount =
    row.payment_amount != null
      ? row.payment_amount
      : Math.round(convertFromCny(toYuan(totalCents), paymentCurrency, paymentRate) * 100) / 100;
  return {
    id: row.id,
    propertyId: row.property_id,
    propertyName: row.property_name ?? null,
    propertyCity: row.property_city ?? null,
    propertyType: row.property_type ?? null,
    guestId: row.guest_id,
    guestName: row.guest_name ?? null,
    guestEmail: row.guest_email ?? null,
    checkIn: row.check_in,
    checkOut: row.check_out,
    nights: row.nights,
    guests: row.guests,
    nightlyRate: toYuan(row.nightly_rate),
    cleaningFee: toYuan(row.cleaning_fee),
    discountAmount: toYuan(row.discount_amount || 0),
    couponCode: row.coupon_code || null,
    subtotal: toYuan(row.subtotal),
    // Country taxes are added on top of the host's subtotal; commission is never charged on them.
    taxAmount: toYuan(taxCents),
    taxDetails: taxLines,
    totalAmount: toYuan(totalCents),
    commissionRate: row.commission_rate,
    commissionAmount: toYuan(row.commission_amount),
    payoutAmount: toYuan(row.payout_amount),
    // Local currency snapshot (currency of the stay's country at booking time)
    currency: stayCurrency,
    fxRate: row.fx_rate || 1,
    // Currency the guest actually paid in (may be their display currency, e.g. USD)
    paymentCurrency,
    paymentAmount,
    paymentRate,
    // Payment gateway receipt
    paymentGateway: row.payment_gateway || null,
    paymentRef: row.payment_ref || null,
    paymentMethod: row.payment_method || null,
    paymentStatus: row.payment_status || 'unpaid',
    paidAt: row.paid_at || null,
    refundRef: row.refund_ref || null,
    refundedAt: row.refunded_at || null,
    // Stay lifecycle + two-sided check-in / check-out handshake
    status: row.status,
    guestCheckedInAt: row.guest_checked_in_at || null,
    hostCheckedInAt: row.host_checked_in_at || null,
    guestCheckedOutAt: row.guest_checked_out_at || null,
    hostCheckedOutAt: row.host_checked_out_at || null,
    reviewed: Boolean(row.reviewed),
    cancelledBy: row.cancelled_by || null,
    cancelReason: row.cancel_reason || null,
    cancelledAt: row.cancelled_at || null,
    createdAt: row.created_at,
  };
}

export function serializeReview(row) {
  if (!row) return null;
  return {
    id: row.id,
    bookingId: row.booking_id,
    propertyId: row.property_id,
    guestId: row.guest_id,
    guestName: row.guest_name ?? null,
    rating: row.rating,
    comment: row.comment,
    coinsAwarded: row.coins_awarded || 0,
    createdAt: row.created_at,
  };
}

export function serializeCoupon(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    label: row.label,
    kind: row.kind,
    // fixed coupons: value in CNY yuan; percent coupons: percentage (e.g. 10)
    value: row.kind === 'fixed' ? toYuan(row.value) : row.value,
    minSpend: toYuan(row.min_spend || 0),
    maxDiscount: row.max_discount === null || row.max_discount === undefined ? null : toYuan(row.max_discount),
    source: row.source,
    status: row.status,
    expiresAt: row.expires_at || null,
    usedBookingId: row.used_booking_id || null,
    usedAt: row.used_at || null,
    createdAt: row.created_at,
  };
}

export function serializeEmail(row) {
  if (!row) return null;
  return {
    id: row.id,
    toEmail: row.to_email,
    subject: row.subject,
    kind: row.kind,
    bookingId: row.booking_id || null,
    body: row.body,
    readAt: row.read_at || null,
    createdAt: row.created_at,
  };
}
