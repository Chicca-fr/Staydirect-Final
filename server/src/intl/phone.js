/**
 * International telephone numbers.
 *
 * Dial codes come from the `countries` table (GeoNames `phone_code`, e.g. +254), with a few
 * corrections where the source carries a sample area code instead of the country code.
 * A phone number is stored as { countryCode (ISO2), national, e164 } — e.g.
 * { countryCode: 'KE', national: '712345678', e164: '+254712345678' }.
 */

/**
 * Countries whose GeoNames phone_code is a sample subscriber number (or a province/area code)
 * rather than the country's international dial code. Only the dial code is stored here; the
 * subscriber numbers typed by users are parsed separately.
 */
export const DIAL_CODE_OVERRIDES = {
  US: '+1',
  CA: '+1',
  RU: '+7',
  KZ: '+7',
  // North American Numbering Plan territories: GeoNames carries a sample area code (+1246, +1876…).
  AG: '+1', AI: '+1', BB: '+1', BM: '+1', BS: '+1', DM: '+1', DO: '+1', GD: '+1', GU: '+1',
  JM: '+1', KN: '+1', KY: '+1', LC: '+1', MP: '+1', MS: '+1', PR: '+1', SX: '+1', TC: '+1',
  TT: '+1', VC: '+1', VG: '+1', VI: '+1', UM: '+1',
  // Other territories whose GeoNames value is a province or sample number.
  AS: '+1', // American Samoa (NANP)
  AX: '+358', // Åland Islands (Finland)
  SJ: '+47', // Svalbard and Jan Mayen (Norway)
  VA: '+39', // Vatican City (Italy)
  EH: '+212', // Western Sahara (Morocco)
};

/** Expected length of the national (significant) number, without the dial code. */
export const NATIONAL_LENGTH = {
  US: [10, 10], CA: [10, 10], GB: [10, 10], CN: [10, 11], SG: [8, 8], AE: [9, 9],
  NG: [10, 10], ZA: [9, 9], MA: [9, 9], JP: [10, 11], IN: [10, 10], BR: [10, 11],
  DE: [7, 11], FR: [9, 9], ES: [9, 9], IT: [9, 10], NL: [9, 9], KE: [9, 9], TZ: [9, 9],
  UG: [9, 9], GH: [9, 9], EG: [10, 10], ET: [9, 9], RW: [9, 9], ZM: [9, 9], AU: [9, 9],
  NZ: [8, 10], KR: [9, 10], ID: [9, 12], PH: [10, 10], TH: [9, 9], VN: [9, 10], MY: [9, 10],
  TR: [10, 10], RU: [10, 10], SA: [9, 9], PK: [10, 10], BD: [10, 10], PT: [9, 9],
  SE: [7, 9], NO: [8, 8], DK: [8, 8], FI: [7, 10], CH: [9, 9], AT: [7, 13], BE: [8, 9],
  PL: [9, 9], GR: [10, 10], IE: [7, 9], MX: [10, 10], AR: [10, 10], CL: [9, 9], CO: [10, 10],
};

/** The dial code of a country row ("+254") or '' when unknown. */
export function dialCodeFor(countryCode, row = null) {
  if (!countryCode) return '';
  const override = DIAL_CODE_OVERRIDES[countryCode];
  if (override) return override;
  const raw = row?.phone_code ?? '';
  const match = String(raw).match(/\+\d[\d\s-]*/);
  if (!match) return '';
  const code = match[0].replace(/[\s-]/g, '');
  // GeoNames sometimes stores a long sample number (+3906698). Dial codes are at most 3 digits
  // (IT +39, VA +39); anything longer starts with a known 1–3 digit code — keep the shortest
  // valid prefix (1 for NANP, 2 for the rest) so the picker never shows a subscriber number.
  if (code.length <= 4) return code;
  const digits = code.slice(1);
  if (digits[0] === '1') return '+1';
  // Some GeoNames rows hold several codes ("+35818", "+4779"): the leading 2–3 digits are the
  // country code (+358 Finland, +47 Norway, +39 Italy).
  return `+${digits.slice(0, digits.startsWith('39') ? 2 : 3)}`;
}

/** All countries with a dial code, ordered by name — for the phone country-code picker. */
export function listPhoneCodes(db) {
  const rows = db.prepare('SELECT code, name, phone_code FROM countries ORDER BY name COLLATE NOCASE').all();
  const items = [];
  for (const r of rows) {
    const dialCode = dialCodeFor(r.code, r);
    if (dialCode) items.push({ code: r.code, name: r.name, dialCode });
  }
  return items;
}

/**
 * Validates and normalises a phone number for a country.
 * Returns { fields, value } — fields is empty when valid.
 */
export function parsePhone(db, { countryCode, phone }, { required = false } = {}) {
  const fields = {};
  const raw = typeof phone === 'string' ? phone.trim() : '';
  if (!raw) {
    if (required) fields.phone = 'Enter your phone number.';
    return { fields, value: null };
  }
  const cc = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : '';
  if (!cc) {
    fields.phoneCountryCode = 'Choose the country code for your phone number.';
    return { fields, value: null };
  }
  const country = db.prepare('SELECT code, name, phone_code FROM countries WHERE code = ?').get(cc);
  if (!country) {
    fields.phoneCountryCode = 'Choose a valid phone country code.';
    return { fields, value: null };
  }
  const dialCode = dialCodeFor(country.code, country);
  if (!dialCode) {
    fields.phoneCountryCode = 'That country has no international dial code.';
    return { fields, value: null };
  }

  // Strip formatting, a leading "+", a trunk "0" and (if the user typed it) the dial code itself.
  let digits = raw.replace(/[\s().\-/]/g, '').replace(/^\+/, '');
  const dialDigits = dialCode.replace('+', '');
  if (digits.startsWith(dialDigits) && digits.length > dialDigits.length + 5) digits = digits.slice(dialDigits.length);
  digits = digits.replace(/^0+/, '');
  if (!/^\d+$/.test(digits)) {
    fields.phone = 'Phone number must contain digits only (plus an optional country code).';
    return { fields, value: null };
  }
  const [min, max] = NATIONAL_LENGTH[country.code] || [6, 12];
  if (digits.length < min || digits.length > max) {
    const expected = min === max ? `${min}` : `${min}–${max}`;
    fields.phone = `Enter a valid ${country.name} phone number (${expected} digits after ${dialCode}).`;
    return { fields, value: null };
  }
  return {
    fields: {},
    value: { countryCode: country.code, national: digits, e164: `${dialCode}${digits}` },
  };
}

/** Splits a stored E.164 number back into a display string: "+254 712 345678". */
export function formatPhone(countryCode, national, db) {
  if (!national) return '';
  const country = countryCode ? db.prepare('SELECT code, phone_code FROM countries WHERE code = ?').get(countryCode) : null;
  const dial = dialCodeFor(countryCode, country);
  const groups = String(national).replace(/(\d{3})(?=\d)/g, '$1 ').trim();
  return `${dial} ${groups}`.trim();
}
