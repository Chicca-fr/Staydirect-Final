/**
 * Money helpers — one rounding policy for the whole platform.
 *
 * Storage: every price is stored in integer CNY cents (1 CNY = 100 units). Nothing is ever
 * stored as a float.
 *
 * Display / charge: a base-CNY amount is converted to another currency exactly once, and
 * rounded to the minor unit of the target currency (2 decimals, or 0 for currencies such as
 * KES, NGN, JPY). All UI amounts of the same booking (nightly line, subtotal, taxes, total)
 * are derived from already-rounded minor units, so "unit price × nights" always reconciles
 * with the displayed subtotal — see client/src/format.js for the mirror of this policy.
 */

/** Decimal places of a currency (0 for zero-decimal currencies, 2 otherwise). */
export function decimalsFor(code, meta = null) {
  if (meta && Number.isInteger(meta.decimals)) return meta.decimals;
  return Number(code) === 0 ? 0 : 2;
}

/**
 * Converts an integer CNY-cents amount to the target currency at `rate` (units per 1 CNY)
 * and returns the amount in integer minor units of that currency.
 *  - toMinorUnits(126500, 0.148978, 2) → 18846 (USD 188.46)
 *  - toMinorUnits(126500, 19.52, 0)    → 24693 (KES 24,693)
 */
export function toMinorUnits(cents, rate, decimals = 2) {
  const c = Number(cents || 0);
  const r = Number(rate);
  if (!Number.isFinite(c) || !Number.isFinite(r) || r <= 0) return 0;
  const factor = 10 ** decimals;
  // Round half away from zero on the scaled value (amounts are positive in practice).
  return Math.round((c / 100) * r * factor);
}

/** Integer minor units → major-unit number with the currency's decimal precision. */
export function fromMinorUnits(minor, decimals = 2) {
  const n = Number(minor || 0);
  const factor = 10 ** decimals;
  return Math.round(n) / factor;
}

/**
 * Converts CNY cents to a major-unit amount in the target currency, rounded to the
 * currency's minor unit. This is the single definition used for charge/refund snapshots.
 */
export function convertCents(cents, rate, decimals = 2) {
  return fromMinorUnits(toMinorUnits(cents, rate, decimals), decimals);
}

/**
 * Fixed deduction applied to a charge: the CNY-cent equivalent of a coupon discount,
 * expressed in the charge currency's minor units. Used so that
 *   charge total = charge(subtotal + taxes) − charge(discount)
 * rather than charge(subtotal + taxes − discount), which keeps the coupon line reconcilable.
 */
export function discountInMinorUnits(discountCents, rate, decimals = 2) {
  return toMinorUnits(discountCents, rate, decimals);
}

/**
 * Commission on a host subtotal: flat rate (default 3%), rounded to the nearest CNY cent.
 * Integer arithmetic only — no floating-point accumulation.
 */
export function commissionOf(subtotalCents, rateBp = 300) {
  return Math.round((subtotalCents * rateBp) / 10000);
}
