import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_CURRENCY, CURRENCIES, currencyMeta, setRuntimeCurrencies } from '../currencies.js';
import { toMinorUnits, fromMinorUnits } from '../money.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const FX_DATA_FILE = path.resolve(__dirname, '..', '..', 'data', 'intl', 'exchange-rates.json');

/**
 * Multi-currency support.
 *
 * All prices are stored in base CNY (integer cents). The `exchange_rates` table holds one row
 * per supported currency with its name, symbol, decimals and rate (units per 1 CNY). It is
 * populated from the bundled snapshot server/data/intl/exchange-rates.json (refreshed with
 * `npm run fx:update`), so the site works offline and rates can be updated without a release.
 */

export function readFxSnapshot() {
  try {
    const raw = JSON.parse(fs.readFileSync(FX_DATA_FILE, 'utf8'));
    if (!raw || typeof raw.items !== 'object') return null;
    return raw;
  } catch {
    return null;
  }
}

/** Loads (or refreshes) the exchange_rates table from the bundled snapshot. Returns rows written. */
export function ensureExchangeRates(db, { force = false } = {}) {
  const snapshot = readFxSnapshot();
  const existing = db.prepare('SELECT COUNT(*) AS n FROM exchange_rates').get().n;
  const newest = db.prepare('SELECT MAX(updated_at) AS u FROM exchange_rates').get().u;
  if (existing > 0 && !force) {
    // Refresh automatically only when a newer snapshot file has been dropped in (fx:update).
    if (!snapshot?.updatedAt || (newest && snapshot.updatedAt <= newest)) {
      registerCurrencies(db);
      return { imported: 0, updatedAt: newest };
    }
  }
  if (!snapshot) {
    // No snapshot on disk: fall back to the curated static list so the feature still works.
    const items = Object.fromEntries(
      Object.entries(CURRENCIES).map(([code, m]) => [code, { name: m.name, symbol: m.symbol, decimals: m.decimals, rate: m.rate }])
    );
    return writeRates(db, { ...items && { items }, base: BASE_CURRENCY, updatedAt: new Date().toISOString(), source: 'bundled-static' });
  }
  return writeRates(db, snapshot);
}

function writeRates(db, snapshot) {
  const upsert = db.prepare(
    `INSERT INTO exchange_rates (code, name, symbol, decimals, rate, updated_at, source)
     VALUES (@code, @name, @symbol, @decimals, @rate, @updated_at, @source)
     ON CONFLICT(code) DO UPDATE SET
       name = excluded.name, symbol = excluded.symbol, decimals = excluded.decimals,
       rate = excluded.rate, updated_at = excluded.updated_at, source = excluded.source`
  );
  const updatedAt = snapshot.updatedAt || new Date().toISOString();
  const source = snapshot.source || 'bundled';
  const run = db.transaction(() => {
    let n = 0;
    for (const [code, meta] of Object.entries(snapshot.items || {})) {
      if (!/^[A-Z]{3}$/.test(code)) continue;
      const rate = Number(meta.rate);
      if (!Number.isFinite(rate) || rate <= 0) continue;
      upsert.run({
        code,
        name: meta.name || currencyMeta(code).name,
        symbol: meta.symbol || currencyMeta(code).symbol,
        decimals: Number.isInteger(meta.decimals) ? meta.decimals : currencyMeta(code).decimals,
        rate,
        updated_at: updatedAt,
        source,
      });
      n += 1;
    }
    return n;
  });
  const imported = run();
  registerCurrencies(db);
  return { imported, updatedAt, source, provider: snapshot.provider || null };
}

/** Pushes the DB currency table into the shared formatter metadata (currencyMeta). */
export function registerCurrencies(db) {
  const rows = db.prepare('SELECT code, name, symbol, decimals, rate FROM exchange_rates').all();
  const map = {};
  for (const r of rows) map[r.code] = { name: r.name, symbol: r.symbol, decimals: r.decimals, rate: r.rate };
  setRuntimeCurrencies(map);
  return rows.length;
}

/** Full list for the client: rate = units of the currency per 1 CNY. */
export function listCurrencies(db) {
  const rows = db
    .prepare(
      `SELECT e.code, e.name, e.symbol, e.decimals, e.rate, e.updated_at, e.source,
              (SELECT COUNT(*) FROM countries c WHERE c.currency_code = e.code) AS country_count
       FROM exchange_rates e
       ORDER BY e.code`
    )
    .all();
  const meta = db.prepare('SELECT MAX(updated_at) AS updatedAt, MAX(source) AS source FROM exchange_rates').get();
  return {
    base: BASE_CURRENCY,
    updatedAt: meta.updatedAt,
    source: meta.source,
    note: 'Rates are units of each currency per 1 CNY (indicative mid-market rates).',
    items: rows.map((r) => ({
      code: r.code,
      name: r.name,
      symbol: r.symbol,
      decimals: r.decimals,
      rate: r.rate,
      countries: r.country_count,
    })),
  };
}

/** One currency row (or null). */
export function getCurrency(db, code) {
  if (typeof code !== 'string') return null;
  return db.prepare('SELECT * FROM exchange_rates WHERE code = ?').get(code.trim().toUpperCase()) || null;
}

/** Rate (units per 1 CNY) for a currency code; falls back to the static table. */
export function rateFor(db, code) {
  const row = getCurrency(db, code);
  if (row) return row.rate;
  return currencyMeta(String(code || '').toUpperCase()).rate;
}

/** Currency of a country (ISO 4217 from the countries table), falling back to the legacy city map. */
export function currencyForCountry(db, countryCode, fallback = 'USD') {
  if (!countryCode) return fallback;
  const row = db.prepare('SELECT currency_code FROM countries WHERE code = ?').get(countryCode);
  return row?.currency_code || fallback;
}

/** Converts base-CNY cents to the target currency amount (not cents), rounded to the
 *  currency's minor unit: 2 decimals for most currencies, 0 for zero-decimal ones (KES, NGN, JPY…). */
export function convertCents(cents, rate, code = null) {
  const decimals = Number.isInteger(currencyMeta(code || 'USD').decimals) ? currencyMeta(code || 'USD').decimals : 2;
  return fromMinorUnits(toMinorUnits(cents, rate || 1, decimals), decimals);
}
