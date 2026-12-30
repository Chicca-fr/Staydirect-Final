/**
 * Refreshes the bundled exchange-rate snapshot used for multi-currency display and checkout.
 *
 *   cd server && npm run fx:update
 *
 * Source: open.er-api.com (ExchangeRate-API open endpoint, free, no key) — rates are quoted
 * per 1 CNY (the platform's base currency). Network failure keeps the previous snapshot.
 * The result is written to server/data/intl/exchange-rates.json and imported into the
 * `exchange_rates` table on the next start (or immediately with `npm run fx:import`).
 *
 * Metadata: names/symbols/decimals for the currencies already curated in src/currencies.js
 * are kept as-is (so "KSh", "DH", 0-decimal KES… stay consistent); any additional currency
 * returned by the provider gets its metadata from Intl.DisplayNames / Intl.NumberFormat.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURRENCIES, BASE_CURRENCY } from '../src/currencies.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'data', 'intl');
const OUT_FILE = path.join(OUT_DIR, 'exchange-rates.json');
const API_URL = process.env.FX_API_URL || `https://open.er-api.com/v6/latest/${BASE_CURRENCY}`;
const IMPORT_ONLY = process.argv.includes('--import-only');

function currencyMetaFromIntl(code) {
  let name = code;
  let symbol = code;
  let decimals = 2;
  try {
    name = new Intl.DisplayNames(['en'], { type: 'currency' }).of(code) || code;
  } catch {
    /* unknown code — keep the code as name */
  }
  try {
    const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: code });
    decimals = fmt.resolvedOptions().maximumFractionDigits ?? 2;
    const parts = fmt.formatToParts(1234.56);
    symbol = parts.find((p) => p.type === 'currency')?.value || code;
  } catch {
    /* keep defaults */
  }
  return { name, symbol, decimals };
}

async function main() {
  if (IMPORT_ONLY) {
    // `npm run fx:import`: re-import the snapshot already on disk into the database (no network).
    if (!fs.existsSync(OUT_FILE)) throw new Error('No snapshot found in data/intl/exchange-rates.json — run `npm run fx:update` first.');
    const { getDb, closeDb } = await import('../src/db.js');
    const { ensureExchangeRates } = await import('../src/intl/currencies.js');
    const db = getDb();
    const result = ensureExchangeRates(db, { force: true });
    const total = db.prepare('SELECT COUNT(*) AS n FROM exchange_rates').get().n;
    closeDb();
    console.log(`Imported ${result.imported} exchange rates (${total} currencies in the database), rates as of ${result.updatedAt}.`);
    return;
  }

  console.log(`Fetching ${API_URL} …`);
  const res = await fetch(API_URL, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`FX provider returned HTTP ${res.status}`);
  const data = await res.json();
  if (data.result && data.result !== 'success') throw new Error(`FX provider error: ${data['error-type'] || data.result}`);
  const rates = data.rates && typeof data.rates === 'object' ? data.rates : null;
  if (!rates || typeof rates[BASE_CURRENCY] !== 'number') throw new Error('FX provider response has no rates');

  const items = {};
  for (const [code, rate] of Object.entries(rates)) {
    if (!/^[A-Z]{3}$/.test(code) || typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) continue;
    const curated = CURRENCIES[code];
    const meta = curated ? { name: curated.name, symbol: curated.symbol, decimals: curated.decimals } : currencyMetaFromIntl(code);
    items[code] = { ...meta, rate: Number(rate.toPrecision(6)) };
  }
  // Currencies curated in src/currencies.js that the provider did not return keep their bundled rate.
  for (const [code, meta] of Object.entries(CURRENCIES)) {
    if (!items[code]) items[code] = { name: meta.name, symbol: meta.symbol, decimals: meta.decimals, rate: meta.rate };
  }
  items[BASE_CURRENCY] = { ...(items[BASE_CURRENCY] || { name: 'Chinese yuan', symbol: '¥', decimals: 2 }), rate: 1 };

  const sorted = Object.fromEntries(Object.keys(items).sort().map((k) => [k, items[k]]));
  const payload = {
    base: BASE_CURRENCY,
    source: 'open.er-api.com',
    provider: data.provider || 'https://www.exchangerate-api.com',
    updatedAt: data.time_last_update_utc ? new Date(data.time_last_update_utc).toISOString() : new Date().toISOString(),
    fetchedAt: new Date().toISOString(),
    note: 'Indicative mid-market rates quoted per 1 CNY. Refresh with `npm run fx:update` in server/.',
    items: sorted,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2) + '\n');
  console.log(`Wrote ${Object.keys(sorted).length} currencies → ${OUT_FILE}`);
  console.log(`Rates as of ${payload.updatedAt}`);
}

main().catch((err) => {
  console.error(`FX update failed: ${err.message}`);
  if (fs.existsSync(OUT_FILE)) console.error('The previous snapshot in data/intl/exchange-rates.json was kept.');
  process.exit(1);
});
