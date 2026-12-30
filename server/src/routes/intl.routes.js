import express from 'express';
import { getDb } from '../db.js';
import { ApiError, toYuan } from '../utils.js';
import { listCurrencies, getCurrency } from '../intl/currencies.js';
import { listPhoneCodes, parsePhone, formatPhone } from '../intl/phone.js';
import { listAddressFormats, getAddressFormat, validatePostalCode } from '../intl/address.js';
import { getCountryTaxes, computeTaxes, allTaxRules } from '../intl/taxes.js';
import { LOCALES, DEFAULT_LOCALE, normalizeLocale } from '../intl/locales.js';
import { listLandmarks } from '../intl/landmarks.js';
import { methodsForCountry, publicGateways, IDEAL_BANKS } from '../payments.js';
import { intlDataCounts } from '../intl/data.js';

const router = express.Router();

/** GET /api/intl/currencies — every supported currency with its rate per 1 CNY. */
router.get('/currencies', (_req, res) => {
  res.json(listCurrencies(getDb()));
});

/** GET /api/intl/currencies/:code — one currency row. */
router.get('/currencies/:code', (req, res) => {
  const row = getCurrency(getDb(), req.params.code);
  if (!row) throw new ApiError(404, 'CURRENCY_NOT_FOUND', 'That currency is not supported.');
  res.json({ currency: row });
});

/** GET /api/intl/phone-codes — countries with their international dial code. */
router.get('/phone-codes', (_req, res) => {
  const items = listPhoneCodes(getDb());
  res.json({ count: items.length, items });
});

/**
 * GET /api/intl/phone/validate?country=KE&phone=712345678
 * Helper used by the profile / checkout forms to preview the E.164 formatting (the real
 * validation happens when the number is saved).
 */
router.get('/phone/validate', (req, res) => {
  const db = getDb();
  const { fields, value } = parsePhone(db, { countryCode: req.query.country, phone: req.query.phone });
  res.json({
    valid: Object.keys(fields).length === 0,
    fields,
    value,
    formatted: value ? formatPhone(value.countryCode, value.national, db) : null,
  });
});

/** GET /api/intl/address-formats — country-specific address layouts (default '*' first). */
router.get('/address-formats', (_req, res) => {
  res.json({ items: listAddressFormats(getDb()) });
});

/** GET /api/intl/address-format/:country — one country's layout (falls back to '*'). */
router.get('/address-format/:country', (req, res) => {
  res.json({ format: getAddressFormat(getDb(), req.params.country) });
});

/** GET /api/intl/address/validate-postal?country=KE&postalCode=00100 */
router.get('/address/validate-postal', (req, res) => {
  const format = getAddressFormat(getDb(), req.query.country);
  const error = validatePostalCode(format, req.query.postalCode);
  res.json({ valid: !error, error: error || null, format });
});

/** GET /api/intl/locales — languages offered by the interface. */
router.get('/locales', (_req, res) => {
  res.json({ default: DEFAULT_LOCALE, items: LOCALES });
});

/**
 * GET /api/intl/taxes?country=KE[&subtotal=100&nights=2&guests=2]
 * Tax rules + accommodation regulations for a country, with an optional live preview.
 */
router.get('/taxes', (req, res) => {
  const db = getDb();
  const country = String(req.query.country || '').trim().toUpperCase();
  if (!country) throw new ApiError(400, 'VALIDATION_ERROR', 'country is required (ISO 3166-1 alpha-2 code).', { country: 'Choose a country.' });
  const data = getCountryTaxes(db, country);
  const out = { ...data };
  if (req.query.subtotal !== undefined && req.query.subtotal !== '') {
    const subtotal = Number(req.query.subtotal);
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'subtotal must be a positive amount in CNY.', { subtotal: 'Enter a valid amount.' });
    }
    const nights = Math.max(0, Math.floor(Number(req.query.nights) || 0));
    const guests = Math.max(0, Math.floor(Number(req.query.guests) || 0));
    const preview = computeTaxes(db, country, { subtotalCents: Math.round(subtotal * 100), nights, guests });
    out.preview = {
      subtotal,
      nights,
      guests,
      taxTotal: toYuan(preview.totalCents),
      total: toYuan(Math.round(subtotal * 100) + preview.totalCents),
      lines: preview.lines.map((l) => ({ ...l, amount: toYuan(l.amountCents) })),
    };
  }
  res.json(out);
});

/** GET /api/intl/payment-methods[?country=KE] — international payment methods (optionally filtered). */
router.get('/payment-methods', (req, res) => {
  const country = String(req.query.country || '').trim().toUpperCase();
  const items = country ? methodsForCountry(country) : publicGateways();
  res.json({ countryCode: country || null, count: items.length, items, idealBanks: IDEAL_BANKS });
});

/** GET /api/intl/landmarks?cityId=&kind=centre|airport|attraction&limit= */
router.get('/landmarks', (req, res) => {
  const items = listLandmarks(getDb(), {
    cityId: req.query.cityId || null,
    kind: req.query.kind || '',
    limit: req.query.limit || 50,
  });
  res.json({ count: items.length, items });
});

/** GET /api/intl/summary — row counts and data provenance for the admin dashboard. */
router.get('/summary', (_req, res) => {
  const db = getDb();
  const fx = listCurrencies(db);
  res.json({
    counts: intlDataCounts(db),
    exchangeRates: { base: fx.base, updatedAt: fx.updatedAt, source: fx.source, note: fx.note },
    locales: LOCALES.map((l) => l.code),
    paymentMethods: publicGateways().length,
    phoneCodes: listPhoneCodes(db).length,
    idealBanks: IDEAL_BANKS,
    taxRulesByCountry: allTaxRules(db),
  });
});

/** GET /api/intl/locale/:code — resolves a language tag (e.g. fr-CA → fr). */
router.get('/locale/:code', (req, res) => {
  const code = normalizeLocale(req.params.code);
  if (!code) throw new ApiError(404, 'LOCALE_NOT_FOUND', 'That language is not supported.');
  res.json({ locale: LOCALES.find((l) => l.code === code) });
});

export default router;
