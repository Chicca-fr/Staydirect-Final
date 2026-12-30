import { ensureExchangeRates } from './currencies.js';
import { DEFAULT_ADDRESS_FORMAT, ADDRESS_FORMATS } from './address.js';
import { ensureTaxData, taxDataCounts } from './taxes.js';
import { ensureLandmarkData } from './landmarks.js';

/**
 * Startup bootstrap for the international reference tables. Called from src/db.js right after
 * the geo dataset is loaded, so a fresh database (or one upgraded by migration 003) gets:
 *   - exchange_rates  ← server/data/intl/exchange-rates.json (refresh with `npm run fx:update`)
 *   - address_formats ← src/intl/address.js (55 country layouts + '*' default)
 *   - tax_rules / country_regulations ← src/intl/taxes.js
 *   - landmarks       ← src/intl/landmarks.js (resolved against the imported cities)
 * Every step is idempotent: existing rows are only rewritten when the table is empty or
 * `force` is passed, so edits made in the database survive restarts.
 */

export function ensureAddressFormats(db, { force = false } = {}) {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM address_formats').get().n;
  if (existing > 0 && !force) return { formats: 0 };
  const upsert = db.prepare(
    `INSERT INTO address_formats
       (country_code, region_label, locality_label, postal_label, postal_required, postal_regex, field_order, note, source, updated_at)
     VALUES (@country_code, @region_label, @locality_label, @postal_label, @postal_required, @postal_regex, @field_order, @note, @source, datetime('now'))
     ON CONFLICT(country_code) DO UPDATE SET
       region_label = excluded.region_label, locality_label = excluded.locality_label,
       postal_label = excluded.postal_label, postal_required = excluded.postal_required,
       postal_regex = excluded.postal_regex, field_order = excluded.field_order,
       note = excluded.note, source = excluded.source, updated_at = datetime('now')`
  );
  const run = db.transaction(() => {
    const all = [DEFAULT_ADDRESS_FORMAT, ...ADDRESS_FORMATS];
    for (const f of all) {
      upsert.run({
        country_code: f.countryCode,
        region_label: f.regionLabel,
        locality_label: f.localityLabel,
        postal_label: f.postalLabel,
        postal_required: f.postalRequired ? 1 : 0,
        postal_regex: f.postalRegex || null,
        field_order: JSON.stringify(f.order),
        note: f.note || '',
        source: f.source || 'bundled',
      });
    }
    return all.length;
  });
  return { formats: run() };
}

export function ensureIntlData(db, { force = false } = {}) {
  const fx = ensureExchangeRates(db, { force });
  const addresses = ensureAddressFormats(db, { force });
  const taxes = ensureTaxData(db, { force });
  const landmarks = ensureLandmarkData(db, { force });
  return { fx, addresses, taxes, landmarks };
}

/** Row counts for the admin dashboard and the startup log. */
export function intlDataCounts(db) {
  return {
    currencies: db.prepare('SELECT COUNT(*) AS n FROM exchange_rates').get().n,
    addressFormats: db.prepare('SELECT COUNT(*) AS n FROM address_formats').get().n,
    ...taxDataCounts(db),
    landmarks: db.prepare('SELECT COUNT(*) AS n FROM landmarks').get().n,
    landmarkCities: db.prepare('SELECT COUNT(DISTINCT city_id) AS n FROM landmarks').get().n,
  };
}
