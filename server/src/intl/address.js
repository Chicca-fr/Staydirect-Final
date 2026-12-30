/**
 * Country-specific address formats.
 *
 * Addresses are stored in structured fields (street address, district, city, region, postal
 * code). How those fields are labelled and ordered differs by country — a US address ends with
 * "CA 94103", a Japanese address starts with the postal code and the prefecture, a UAE address
 * usually has no postal code at all. `address_formats` stores one row per country plus a
 * default (`country_code = '*'`) used for countries without a dedicated format.
 *
 * `order` lists the address parts in display order; `postal_regex` validates the postal code
 * (when one is provided — or required).
 */

export const DEFAULT_ADDRESS_FORMAT = {
  countryCode: '*',
  regionLabel: 'State / province / region',
  localityLabel: 'City',
  postalLabel: 'Postal code',
  postalRequired: false,
  postalRegex: null,
  order: ['street', 'district', 'locality', 'region', 'postal'],
  note: 'Enter the street address, city, region and (if used locally) the postal code.',
  source: 'default',
};

const f = (countryCode, regionLabel, localityLabel, postalLabel, postalRegex, postalRequired, order, note = '') => ({
  countryCode,
  regionLabel,
  localityLabel,
  postalLabel,
  postalRequired,
  postalRegex,
  order,
  note,
  source: 'StayDirect address format table',
});

export const ADDRESS_FORMATS = [
  // --- North America ---
  f('US', 'State', 'City', 'ZIP code', '^\\d{5}(-\\d{4})?$', true, ['street', 'locality', 'region', 'postal'], 'Street number and name, city, two-letter state, 5-digit ZIP.'),
  f('CA', 'Province / territory', 'City', 'Postal code', '^[A-Za-z]\\d[A-Za-z][ -]?\\d[A-Za-z]\\d$', true, ['street', 'locality', 'region', 'postal'], 'Street address, city, province, then the letter-number postal code (e.g. K1A 0B1).'),
  f('MX', 'State', 'City / municipality', 'Código postal', '^\\d{5}$', true, ['street', 'locality', 'region', 'postal']),

  // --- Europe ---
  f('GB', 'County', 'Town / city', 'Postcode', '^[A-Za-z]{1,2}\\d[A-Za-z\\d]?\\s?\\d[A-Za-z]{2}$', true, ['street', 'locality', 'region', 'postal'], 'House number and street, town, optional county, then the postcode (e.g. SW1A 1AA).'),
  f('IE', 'County', 'Town / city', 'Eircode', '^[A-Za-z]\\d{2}\\s?[A-Za-z\\d]{4}$', false, ['street', 'locality', 'region', 'postal']),
  f('FR', 'Region', 'City / commune', 'Code postal', '^\\d{5}$', true, ['street', 'postal', 'locality', 'region'], 'Postal code comes before the city (e.g. 75001 Paris).'),
  f('DE', 'State (Bundesland)', 'City / town', 'Postleitzahl', '^\\d{5}$', true, ['street', 'postal', 'locality', 'region'], 'Postal code comes before the city (e.g. 10115 Berlin).'),
  f('AT', 'State (Bundesland)', 'City / town', 'Postleitzahl', '^\\d{4}$', true, ['street', 'postal', 'locality', 'region']),
  f('CH', 'Canton', 'City / town', 'PLZ', '^\\d{4}$', true, ['street', 'postal', 'locality', 'region']),
  f('IT', 'Region', 'City / comune', 'CAP', '^\\d{5}$', true, ['street', 'postal', 'locality', 'region']),
  f('ES', 'Province', 'City / town', 'Código postal', '^\\d{5}$', true, ['street', 'postal', 'locality', 'region']),
  f('PT', 'District', 'City / town', 'Código postal', '^\\d{4}-\\d{3}$', true, ['street', 'postal', 'locality', 'region']),
  f('NL', 'Province', 'City / town', 'Postcode', '^\\d{4}\\s?[A-Za-z]{2}$', true, ['street', 'postal', 'locality', 'region'], 'Postal code comes before the city (e.g. 1012 JS Amsterdam).'),
  f('BE', 'Province', 'City / town', 'Postcode', '^\\d{4}$', true, ['street', 'postal', 'locality', 'region']),
  f('PL', 'Voivodeship', 'City / town', 'Kod pocztowy', '^\\d{2}-\\d{3}$', true, ['street', 'postal', 'locality', 'region']),
  f('SE', 'County', 'City / town', 'Postnummer', '^\\d{3}\\s?\\d{2}$', true, ['street', 'postal', 'locality', 'region']),
  f('NO', 'County', 'City / town', 'Postnummer', '^\\d{4}$', true, ['street', 'postal', 'locality', 'region']),
  f('DK', 'Region', 'City / town', 'Postnummer', '^\\d{4}$', true, ['street', 'postal', 'locality', 'region']),
  f('GR', 'Region', 'City / town', 'Postal code', '^\\d{3}\\s?\\d{2}$', true, ['street', 'postal', 'locality', 'region']),
  f('TR', 'Province', 'District / city', 'Postal code', '^\\d{5}$', false, ['street', 'locality', 'region', 'postal']),
  f('RU', 'Region / oblast', 'City', 'Postal code', '^\\d{6}$', true, ['street', 'locality', 'region', 'postal']),

  // --- Asia ---
  f('JP', 'Prefecture', 'City / ward', 'Postal code', '^\\d{3}-?\\d{4}$', true, ['postal', 'region', 'locality', 'street'], 'Postal code first, then prefecture, city or ward, block number and building.'),
  f('CN', 'Province / municipality', 'City / district', 'Postal code', '^\\d{6}$', false, ['postal', 'region', 'locality', 'street'], 'Postal code first, then province or municipality, city or district, street and building.'),
  f('HK', 'District', 'Area / district', 'Postal code', null, false, ['street', 'district', 'locality', 'region'], 'Hong Kong addresses usually have no postal code — the district and street identify the place.'),
  f('SG', 'Region', 'City / area', 'Postal code', '^\\d{6}$', true, ['street', 'locality', 'postal'], 'Singapore has no region level: street, building/unit and the 6-digit postal code.'),
  f('KR', 'Province', 'City / district', 'Postal code', '^\\d{5}$', true, ['street', 'locality', 'region', 'postal']),
  f('IN', 'State', 'City', 'PIN code', '^\\d{6}$', true, ['street', 'locality', 'region', 'postal']),
  f('PK', 'Province', 'City', 'Postal code', '^\\d{5}$', false, ['street', 'locality', 'region', 'postal']),
  f('BD', 'Division', 'City / town', 'Postal code', '^\\d{4}$', false, ['street', 'locality', 'region', 'postal']),
  f('ID', 'Province', 'City / regency', 'Postal code', '^\\d{5}$', false, ['street', 'district', 'locality', 'region', 'postal']),
  f('MY', 'State', 'City / town', 'Postcode', '^\\d{5}$', true, ['street', 'locality', 'region', 'postal']),
  f('TH', 'Province', 'District / city', 'Postal code', '^\\d{5}$', true, ['street', 'locality', 'region', 'postal']),
  f('PH', 'Province', 'City / municipality', 'Postal code', '^\\d{4}$', true, ['street', 'locality', 'region', 'postal']),
  f('VN', 'Province / city', 'District', 'Postal code', '^\\d{5,6}$', false, ['street', 'locality', 'region', 'postal']),

  // --- Middle East ---
  f('AE', 'Emirate', 'City / area', 'Postal code (optional)', null, false, ['street', 'district', 'locality', 'region'], 'UAE addresses are usually descriptive (building, street, area) with an optional P.O. Box.'),
  f('SA', 'Region', 'City', 'Postal code', '^\\d{5}(-\\d{4})?$', false, ['street', 'district', 'locality', 'region', 'postal']),

  // --- Africa ---
  f('KE', 'County', 'Town / city', 'Postal code', '^\\d{5}$', false, ['street', 'locality', 'region', 'postal'], 'County and town identify the address; a 5-digit postal code is optional.'),
  f('NG', 'State', 'City / area', 'Postal code', '^\\d{6}$', false, ['street', 'locality', 'region', 'postal']),
  f('ZA', 'Province', 'City / suburb', 'Postal code', '^\\d{4}$', true, ['street', 'locality', 'region', 'postal']),
  f('MA', 'Region', 'City', 'Code postal', '^\\d{5}$', false, ['street', 'district', 'locality', 'region', 'postal']),
  f('EG', 'Governorate', 'City / district', 'Postal code', '^\\d{5}$', false, ['street', 'district', 'locality', 'region', 'postal']),
  f('GH', 'Region', 'Town / city', 'Postal code', null, false, ['street', 'locality', 'region', 'postal'], 'A Ghana Post GPS code (e.g. GA-123-4567) may be entered as the postal code.'),
  f('TZ', 'Region', 'City / town', 'Postal code', '^\\d{5}$', false, ['street', 'locality', 'region', 'postal']),
  f('UG', 'District', 'Town / city', 'Postal code', null, false, ['street', 'locality', 'region', 'postal']),
  f('RW', 'Province', 'District / town', 'Postal code', null, false, ['street', 'district', 'locality', 'region', 'postal']),
  f('ET', 'Region', 'City', 'Postal code', '^\\d{4}$', false, ['street', 'locality', 'region', 'postal']),
  f('CI', 'District', 'City / commune', 'Postal code', null, false, ['street', 'locality', 'region', 'postal']),
  f('SN', 'Region', 'City', 'Postal code', '^\\d{5}$', false, ['street', 'locality', 'region', 'postal']),

  // --- Oceania & South America ---
  f('AU', 'State / territory', 'Suburb / town', 'Postcode', '^\\d{4}$', true, ['street', 'locality', 'region', 'postal']),
  f('NZ', 'Region', 'City / town', 'Postcode', '^\\d{4}$', true, ['street', 'locality', 'region', 'postal']),
  f('BR', 'State', 'City', 'CEP', '^\\d{5}-?\\d{3}$', true, ['street', 'district', 'locality', 'region', 'postal']),
  f('AR', 'Province', 'City', 'Código postal', '^[A-Za-z]?\\d{4}[A-Za-z]{0,3}$', true, ['street', 'locality', 'region', 'postal']),
  f('CL', 'Region', 'City / commune', 'Código postal', '^\\d{7}$', false, ['street', 'locality', 'region', 'postal']),
  f('CO', 'Department', 'City', 'Código postal', '^\\d{6}$', false, ['street', 'locality', 'region', 'postal']),
];

export function addressFormatFromRow(row) {
  if (!row) return { ...DEFAULT_ADDRESS_FORMAT };
  let order = DEFAULT_ADDRESS_FORMAT.order;
  try {
    const parsed = JSON.parse(row.field_order || '[]');
    if (Array.isArray(parsed) && parsed.length) order = parsed;
  } catch {
    /* keep default order */
  }
  return {
    countryCode: row.country_code,
    regionLabel: row.region_label || DEFAULT_ADDRESS_FORMAT.regionLabel,
    localityLabel: row.locality_label || DEFAULT_ADDRESS_FORMAT.localityLabel,
    postalLabel: row.postal_label || DEFAULT_ADDRESS_FORMAT.postalLabel,
    postalRequired: Boolean(row.postal_required),
    postalRegex: row.postal_regex || null,
    order,
    note: row.note || '',
    source: row.source || 'default',
  };
}

/** The address format of a country, falling back to the default ('*') row. */
export function getAddressFormat(db, countryCode) {
  const code = typeof countryCode === 'string' && countryCode.trim() ? countryCode.trim().toUpperCase() : '*';
  const row =
    db.prepare('SELECT * FROM address_formats WHERE country_code = ?').get(code) ||
    db.prepare("SELECT * FROM address_formats WHERE country_code = '*'").get();
  return addressFormatFromRow(row);
}

/** All stored formats (default first, then alphabetical by country). */
export function listAddressFormats(db) {
  const rows = db.prepare('SELECT * FROM address_formats ORDER BY CASE WHEN country_code = \'*\' THEN 0 ELSE 1 END, country_code').all();
  return rows.map(addressFormatFromRow);
}

/** Validates a postal code against the country's format. Returns an error string or ''. */
export function validatePostalCode(format, postalCode) {
  const value = typeof postalCode === 'string' ? postalCode.trim() : '';
  if (!value) {
    return format.postalRequired ? `${format.postalLabel} is required for this country.` : '';
  }
  if (format.postalRegex) {
    let re;
    try {
      re = new RegExp(format.postalRegex);
    } catch {
      re = null;
    }
    if (re && !re.test(value)) {
      return `${format.postalLabel} does not match the ${format.countryCode === '*' ? 'local' : format.countryCode} format.`;
    }
  }
  return '';
}

/**
 * Formats a structured address for display in the country's order.
 * Returns an array of { key, label, value } in display order (empty parts omitted).
 */
export function formatAddressParts(format, parts = {}) {
  const labels = {
    street: 'Street address',
    district: 'District',
    locality: format.localityLabel,
    region: format.regionLabel,
    postal: format.postalLabel,
  };
  const out = [];
  for (const key of format.order) {
    const value = String(parts[key] ?? '').trim();
    if (!value) continue;
    out.push({ key, label: labels[key] || key, value });
  }
  return out;
}

/** Single-line formatted address, e.g. "12 Rose Street, Bo-Kaap, Cape Town, Western Cape, 8001".
 *  Consecutive parts are joined with ", "; the postal code is attached to the previous part with
 *  a space when it comes last (US "San Francisco, California 94103", UK "London SW1A 1AA"). */
export function formatAddressLine(format, parts = {}) {
  const list = formatAddressParts(format, parts);
  // Collapse consecutive duplicates such as city "Marrakech" / "Marrakesh" appearing twice.
  const seen = new Set();
  const unique = list.filter((p) => {
    const k = p.value.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  let line = '';
  unique.forEach((p, i) => {
    if (i === 0) line = p.value;
    else if (p.key === 'postal' && i === unique.length - 1) line += ` ${p.value}`;
    else line += `, ${p.value}`;
  });
  return line;
}
