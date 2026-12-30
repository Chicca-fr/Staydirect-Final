import { CITY_INFO } from '../currencies.js';
import { getAddressFormat, validatePostalCode } from '../intl/address.js';
import { canonicalCityName, cleanText, searchKey } from './normalize.js';

/**
 * Shared SQL fragments so every query that returns a property also returns the names and
 * currency of its country, region, district and city without extra round-trips.
 */
export const PROPERTY_GEO_COLUMNS = `
  c.name AS country_name, c.currency_code AS country_currency,
  a1.name AS region_name, a2.name AS district_name, ci.name AS city_name,
  ci.timezone AS city_timezone
`;

export const PROPERTY_GEO_JOINS = `
  LEFT JOIN countries c ON c.code = p.country_code
  LEFT JOIN admin1 a1 ON a1.id = p.region_id
  LEFT JOIN admin2 a2 ON a2.id = p.district_id
  LEFT JOIN cities ci ON ci.id = p.city_id
`;

/* ------------------------------ Lookups ------------------------------ */

/**
 * IANA time zone for a country (optionally biased by coordinates): the time zone of the most
 * populous city in that country, or of the nearest city when coordinates are given. Used for
 * cities added by admins (user-submitted locations) so every city carries a time zone.
 */
export function timezoneFor(db, countryCode, latitude = null, longitude = null) {
  const code = String(countryCode || '').toUpperCase();
  if (!code) return null;
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    const near = db
      .prepare(
        `SELECT timezone FROM cities
         WHERE country_code = ? AND timezone IS NOT NULL AND timezone <> ''
         ORDER BY ((latitude - ?) * (latitude - ?) + (longitude - ?) * (longitude - ?)) ASC LIMIT 1`
      )
      .get(code, latitude, latitude, longitude, longitude);
    if (near?.timezone) return near.timezone;
  }
  const top = db
    .prepare(
      `SELECT timezone FROM cities
       WHERE country_code = ? AND timezone IS NOT NULL AND timezone <> ''
       ORDER BY population DESC LIMIT 1`
    )
    .get(code);
  return top?.timezone || null;
}

export const getCountry = (db, code) =>
  db.prepare('SELECT * FROM countries WHERE code = ?').get(String(code || '').toUpperCase()) || null;

export const getAdmin1 = (db, id) => db.prepare('SELECT * FROM admin1 WHERE id = ?').get(Number(id)) || null;
export const getAdmin2 = (db, id) => db.prepare('SELECT * FROM admin2 WHERE id = ?').get(Number(id)) || null;

export function getCity(db, id) {
  return (
    db
      .prepare(
        `SELECT ci.*, a1.name AS region_name, a2.name AS district_name, co.name AS country_name
         FROM cities ci
         LEFT JOIN admin1 a1 ON a1.id = ci.admin1_id
         LEFT JOIN admin2 a2 ON a2.id = ci.admin2_id
         LEFT JOIN countries co ON co.code = ci.country_code
         WHERE ci.id = ?`
      )
      .get(Number(id)) || null
  );
}

/** Maps a legacy country display name (as used in currencies.js CITY_INFO) to an ISO code. */
export function countryCodeFromName(db, name) {
  if (!name) return null;
  let key = searchKey(name);
  const direct = db.prepare('SELECT code FROM countries WHERE search_name LIKE ? LIMIT 1').get(`%${key}%`);
  if (direct) return direct.code;
  if (key.endsWith(', china')) {
    key = key.replace(/,\s*china$/, '');
    const stripped = db.prepare('SELECT code FROM countries WHERE search_name LIKE ? LIMIT 1').get(`%${key}%`);
    if (stripped) return stripped.code;
  }
  return null;
}

/** Finds the most populous city matching a name, optionally restricted to one country. */
export function findCityByName(db, name, countryCode = null) {
  const city = canonicalCityName(name);
  if (!city) return null;
  const sql = `SELECT ci.*, a1.name AS region_name, a2.name AS district_name, co.name AS country_name
               FROM cities ci
               LEFT JOIN admin1 a1 ON a1.id = ci.admin1_id
               LEFT JOIN admin2 a2 ON a2.id = ci.admin2_id
               LEFT JOIN countries co ON co.code = ci.country_code
               WHERE ${countryCode ? 'ci.country_code = ? AND ' : ''}
                     (ci.name = ? COLLATE NOCASE OR ci.ascii_name = ? COLLATE NOCASE)
               ORDER BY ci.population DESC LIMIT 1`;
  return (countryCode ? db.prepare(sql).get(countryCode, city, city) : db.prepare(sql).get(city, city)) || null;
}

/* -------------------------- Serialization -------------------------- */

export function serializeNationality(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    femaleForm: row.female_form || null,
    kind: row.kind,
    countryCode: row.country_code || null,
  };
}

export function nationalitiesForUser(db, userId) {
  return db
    .prepare(
      `SELECT n.* FROM user_nationalities un JOIN nationalities n ON n.id = un.nationality_id
       WHERE un.user_id = ? ORDER BY n.kind DESC, n.name COLLATE NOCASE`
    )
    .all(userId)
    .map(serializeNationality);
}

/** Country of residence of a user (kept separate from nationality). Returns null when unset. */
export function residenceForUser(db, user) {
  if (!user) return null;
  const countryCode = user.residence_country_code || null;
  if (!countryCode && !user.residence_city && !user.residence_city_id) return null;
  const country = countryCode ? getCountry(db, countryCode) : null;
  const region = user.residence_region_id ? getAdmin1(db, user.residence_region_id) : null;
  const city = user.residence_city_id ? getCity(db, user.residence_city_id) : null;
  return {
    countryCode: country?.code || countryCode,
    countryName: country?.name || null,
    regionId: region?.id || null,
    regionName: region?.name || null,
    cityId: city?.id || null,
    cityName: city?.name || user.residence_city || null,
  };
}

/* --------------------------- Validation --------------------------- */

const isBlank = (v) => v === undefined || v === null || v === '';

/** Parses a list of nationality ids/codes. Returns { fields, ids }. */
export function parseNationalityInput(db, raw) {
  const fields = {};
  if (isBlank(raw)) return { fields, ids: [] };
  if (!Array.isArray(raw)) {
    fields.nationalities = 'Nationalities must be a list.';
    return { fields, ids: [] };
  }
  if (raw.length > 8) {
    fields.nationalities = 'Please select at most 8 nationalities.';
    return { fields, ids: [] };
  }
  const ids = new Set();
  const find = db.prepare('SELECT id FROM nationalities WHERE id = ? OR code = ? COLLATE NOCASE');
  for (const item of raw) {
    const row = typeof item === 'number' || /^\d+$/.test(String(item)) ? find.get(Number(item), String(item)) : find.get(-1, String(item));
    if (!row) {
      fields.nationalities = 'One of the selected nationalities is not recognised.';
      return { fields, ids: [] };
    }
    ids.add(row.id);
  }
  return { fields, ids: [...ids] };
}

/** Replaces a user's nationalities (supports multiple citizenships and statuses). */
export function setUserNationalities(db, userId, ids) {
  db.prepare('DELETE FROM user_nationalities WHERE user_id = ?').run(userId);
  const insert = db.prepare('INSERT OR IGNORE INTO user_nationalities (user_id, nationality_id) VALUES (?, ?)');
  for (const id of ids) insert.run(userId, id);
}

/**
 * Validates a country-of-residence payload. Returns { fields, values } where values is null
 * when the user cleared their residence.
 */
export function parseResidenceInput(db, body) {
  const fields = {};
  const b = body || {};
  const countryRaw = typeof b.residenceCountry === 'string' ? b.residenceCountry.trim().toUpperCase() : '';
  let country = null;
  if (countryRaw) {
    country = getCountry(db, countryRaw);
    if (!country) fields.residenceCountry = 'Choose a valid country of residence.';
  }

  let region = null;
  if (!isBlank(b.residenceRegionId)) {
    region = getAdmin1(db, b.residenceRegionId);
    if (!region) fields.residenceRegionId = 'Choose a valid region.';
    else if (country && region.country_code !== country.code) {
      fields.residenceRegionId = 'That region does not belong to the selected country.';
    }
  }

  let city = null;
  if (!isBlank(b.residenceCityId)) {
    city = getCity(db, b.residenceCityId);
    if (!city) fields.residenceCityId = 'Choose a valid city.';
    else if (country && city.country_code !== country.code) {
      fields.residenceCityId = 'That city does not belong to the selected country.';
    } else if (region && city.admin1_id && city.admin1_id !== region.id) {
      fields.residenceCityId = 'That city does not belong to the selected region.';
    }
  }

  const cityText = typeof b.residenceCity === 'string' ? cleanText(b.residenceCity) : '';
  if (cityText.length > 80) fields.residenceCity = 'City name must be 80 characters or fewer.';
  if (Object.keys(fields).length) return { fields, values: null };

  if (!country && city) country = getCountry(db, city.country_code);
  if (!country && region) country = getCountry(db, region.country_code);
  if (city && !region && city.admin1_id) region = getAdmin1(db, city.admin1_id);

  const nothing = !country && !region && !city && !cityText;
  if (nothing) return { fields, values: null };
  if (!country) {
    fields.residenceCountry = 'Choose a country of residence.';
    return { fields, values: null };
  }
  return {
    fields,
    values: {
      countryCode: country.code,
      regionId: region?.id ?? null,
      cityId: city?.id ?? null,
      cityName: city?.name || cityText || null,
    },
  };
}

const POSTAL_RE = /^[A-Za-z0-9][A-Za-z0-9 -]{0,18}[A-Za-z0-9]$|^[A-Za-z0-9]$/;

/**
 * Validates and resolves the location of a listing.
 * New payloads send countryCode + cityId (+ optional regionId, districtId, postalCode, latitude,
 * longitude). Legacy payloads that only send a `city` text are resolved against the geo tables
 * (via CITY_INFO when known) so existing integrations and tests keep working.
 */
export function resolvePropertyLocation(db, body) {
  const b = body || {};
  const fields = {};

  const countryRaw = typeof b.countryCode === 'string' ? b.countryCode.trim().toUpperCase() : '';
  let country = null;
  if (countryRaw) {
    country = getCountry(db, countryRaw);
    if (!country) fields.countryCode = 'Choose a valid country.';
  }

  let region = null;
  if (!isBlank(b.regionId)) {
    region = getAdmin1(db, b.regionId);
    if (!region) fields.regionId = 'Choose a valid state, province or region.';
    else if (country && region.country_code !== country.code) {
      fields.regionId = 'That region does not belong to the selected country.';
    }
  }

  let district = null;
  if (!isBlank(b.districtId)) {
    district = getAdmin2(db, b.districtId);
    if (!district) fields.districtId = 'Choose a valid district.';
    else if (region && district.admin1_id !== region.id) {
      fields.districtId = 'That district does not belong to the selected region.';
    } else if (country && district.country_code !== country.code) {
      fields.districtId = 'That district does not belong to the selected country.';
    }
  }

  let city = null;
  if (!isBlank(b.cityId)) {
    city = getCity(db, b.cityId);
    if (!city) fields.cityId = 'Choose a valid city.';
    else if (country && city.country_code !== country.code) {
      fields.cityId = 'That city does not belong to the selected country.';
    } else if (region && city.admin1_id && city.admin1_id !== region.id) {
      fields.cityId = 'That city does not belong to the selected region.';
    } else if (district && city.admin2_id && city.admin2_id !== district.id) {
      fields.cityId = 'That city does not belong to the selected district.';
    }
  }

  const cityText = typeof b.city === 'string' ? cleanText(b.city) : '';

  if (!city && !cityText) {
    fields.city = 'City is required (2-50 characters).';
  } else if (!city && (cityText.length < 2 || cityText.length > 50)) {
    fields.city = 'City is required (2-50 characters).';
  }

  // Derive country / region / district from the city when they were not sent.
  if (!country && city) country = getCountry(db, city.country_code);
  if (!country && region) country = getCountry(db, region.country_code);

  // Legacy / partial payload: try to match the city text against the geo dataset.
  if (!city && cityText && !fields.city) {
    const hintCountry = country?.code || (CITY_INFO[cityText] ? countryCodeFromName(db, CITY_INFO[cityText].country) : null);
    const match = findCityByName(db, cityText, hintCountry) || (hintCountry ? findCityByName(db, cityText, null) : null);
    if (match) {
      city = match;
      if (!country) country = getCountry(db, match.country_code);
      if (!region && match.admin1_id) region = getAdmin1(db, match.admin1_id);
      if (!district && match.admin2_id) district = getAdmin2(db, match.admin2_id);
    }
  }
  if (city && !country) country = getCountry(db, city.country_code);

  // Postal code (optional; when provided it must match the country's address format)
  let postalCode = null;
  if (!isBlank(b.postalCode)) {
    if (typeof b.postalCode !== 'string') {
      fields.postalCode = 'Postal code must be text.';
    } else {
      const pc = cleanText(b.postalCode);
      if (!POSTAL_RE.test(pc)) fields.postalCode = 'Postal code must be 1-20 letters, digits, spaces or hyphens.';
      else {
        const format = getAddressFormat(db, country?.code || '');
        const formatError = validatePostalCode({ ...format, postalRequired: false }, pc);
        if (formatError) fields.postalCode = formatError;
        else postalCode = pc;
      }
    }
  }

  // Coordinates (optional; default to the city centre)
  let latitude = null;
  let longitude = null;
  const hasLat = !isBlank(b.latitude);
  const hasLng = !isBlank(b.longitude);
  if (hasLat !== hasLng) {
    fields.latitude = 'Latitude and longitude must be provided together.';
    fields.longitude = 'Latitude and longitude must be provided together.';
  } else if (hasLat && hasLng) {
    const lat = Number(b.latitude);
    const lng = Number(b.longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) fields.latitude = 'Latitude must be between -90 and 90.';
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) fields.longitude = 'Longitude must be between -180 and 180.';
    if (!fields.latitude && !fields.longitude) {
      latitude = Math.round(lat * 1e6) / 1e6;
      longitude = Math.round(lng * 1e6) / 1e6;
    }
  } else if (city) {
    latitude = city.latitude;
    longitude = city.longitude;
  }

  return {
    fields,
    location: {
      countryCode: country?.code || null,
      regionId: region?.id ?? city?.admin1_id ?? null,
      districtId: district?.id ?? city?.admin2_id ?? null,
      cityId: city?.id || null,
      cityName: city?.name || cityText,
      postalCode,
      latitude,
      longitude,
    },
  };
}

/** Shapes a location_requests row for the API (never exposes submitter names or emails). */
export function serializeLocationRequest(db, row) {
  const country = row.country_name ? { name: row.country_name } : getCountry(db, row.country_code);
  const regionName = row.admin1_name || row.region_name || (row.region_id ? getAdmin1(db, row.region_id)?.name : null) || null;
  return {
    id: row.id,
    countryCode: row.country_code,
    countryName: country?.name || null,
    regionId: row.region_id || null,
    regionName,
    districtName: row.district_name || null,
    cityName: row.city_name,
    latitude: row.latitude,
    longitude: row.longitude,
    note: row.note || null,
    status: row.status,
    adminNote: row.admin_note || null,
    createdCityId: row.created_city_id || null,
    submittedBy: row.user_id || null, // id only — no member names or emails are exposed
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at || null,
  };
}

/**
 * Resolves picker selections from URL query parameters / legacy city text so the client can
 * restore the Country → Region → City dropdowns (labels included) without extra requests.
 */
export function describeGeo(db, { country, region, cityId, city } = {}) {
  let countryRow = country ? getCountry(db, country) : null;
  let regionRow = !isBlank(region) ? getAdmin1(db, region) : null;
  let cityRow = !isBlank(cityId) ? getCity(db, cityId) : null;

  if (!cityRow && city) {
    cityRow = findCityByName(db, city, countryRow?.code || null);
  }
  if (cityRow) {
    if (!countryRow) countryRow = getCountry(db, cityRow.country_code);
    if (!regionRow && cityRow.admin1_id) regionRow = getAdmin1(db, cityRow.admin1_id);
  }
  if (regionRow && !countryRow) countryRow = getCountry(db, regionRow.country_code);

  return {
    country: countryRow ? { value: countryRow.code, label: countryRow.name } : null,
    region: regionRow ? { value: regionRow.id, label: regionRow.name } : null,
    city: cityRow
      ? {
          value: cityRow.id,
          label: cityRow.name,
          latitude: cityRow.latitude,
          longitude: cityRow.longitude,
          countryCode: cityRow.country_code,
          regionId: cityRow.admin1_id || null,
          regionName: cityRow.region_name || null,
          districtId: cityRow.admin2_id || null,
          districtName: cityRow.district_name || null,
        }
      : null,
  };
}
