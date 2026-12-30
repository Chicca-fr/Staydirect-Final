/**
 * Text normalisation helpers for geographical names.
 * Used by the dataset builder (scripts/update-geo-data.js) and the importer,
 * so search keys are always produced the same way.
 */

const SPECIAL = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  ł: 'l',
  þ: 'th',
  ı: 'i',
  ĸ: 'k',
  ŋ: 'n',
};

/** Folds accents and special letters to plain ASCII: "Yaoundé" → "Yaounde", "Łódź" → "Lodz". */
export function foldAscii(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ßæœøđðłþıĸŋ]/gi, (ch) => SPECIAL[ch.toLowerCase()] || ch)
    .replace(/[’'`´]/g, "'");
}

/** Lowercase, accent-free key used for prefix search (e.g. "sao tome" for "São Tomé"). */
export function searchKey(value) {
  return foldAscii(value).toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Trims and collapses whitespace. */
export function cleanText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Common English spellings that differ from the GeoNames name. Applied when resolving a legacy
 * free-text city ("Marrakech" → "Marrakesh") and when matching seeded listings.
 */
export const CITY_ALIASES = {
  marrakech: 'Marrakesh',
  'new york': 'New York City',
  bombay: 'Mumbai',
  calcutta: 'Kolkata',
  peking: 'Beijing',
  rangoon: 'Yangon',
  saigon: 'Ho Chi Minh City',
  'mexico city': 'Mexico City',
};

/** Returns the GeoNames-style city name for a common alias, or the trimmed input unchanged. */
export function canonicalCityName(name) {
  const cleaned = cleanText(name);
  return CITY_ALIASES[searchKey(cleaned)] || cleaned;
}

/** Parses a latitude/longitude pair from a "lat,lng" string. Returns null when invalid. */
export function parseLatLng(value) {
  if (typeof value !== 'string') return null;
  const parts = value.split(',').map((p) => Number(p.trim()));
  if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
  const [lat, lng] = parts;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/** Great-circle distance in kilometres between two WGS84 points. */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (Number(d) * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
