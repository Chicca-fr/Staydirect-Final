import { serializeProperty } from '../utils.js';
import { PROPERTY_GEO_COLUMNS, PROPERTY_GEO_JOINS } from '../geo/service.js';
import { haversineKm } from '../geo/normalize.js';

/**
 * Location-based recommendations.
 *
 * Recommendations are computed from what we already know about a place or a guest — no
 * external service, no tracking:
 *  - similar to a stay: same city / region / country, distance, same stay type, similar price,
 *    official grade and guest rating;
 *  - for a guest: the destination of their most recent stay, otherwise their country of
 *    residence, otherwise the top-rated stays.
 * Every recommendation carries a short human-readable `reason`.
 */

const CANDIDATE_SELECT = `
  SELECT p.*, ${PROPERTY_GEO_COLUMNS}, u.name AS owner_name,
         COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.property_id = p.id), 0) AS avg_rating,
         (SELECT COUNT(*) FROM reviews r WHERE r.property_id = p.id) AS review_count
  FROM properties p
  JOIN users u ON u.id = p.owner_id
  ${PROPERTY_GEO_JOINS}
  WHERE p.status = 'approved'
`;

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Scores one candidate against an anchor.
 * anchor: { id?, cityId, regionId, countryCode, latitude, longitude, price, type }
 */
function scoreCandidate(c, anchor) {
  let score = 0;
  let sameCity = false;
  let sameRegion = false;
  let sameCountry = false;
  let km = null;

  if (anchor.cityId && c.city_id && c.city_id === anchor.cityId) {
    sameCity = true;
    score += 40;
  } else if (anchor.regionId && c.region_id && c.region_id === anchor.regionId) {
    sameRegion = true;
    score += 22;
  } else if (anchor.countryCode && c.country_code && c.country_code === anchor.countryCode) {
    sameCountry = true;
    score += 12;
  }

  if (anchor.latitude != null && anchor.longitude != null && c.latitude != null && c.longitude != null) {
    km = haversineKm(anchor.latitude, anchor.longitude, c.latitude, c.longitude);
    score += Math.max(0, 18 - km / 15); // fades out around 270 km
  }

  const sameType = anchor.type && c.type === anchor.type;
  if (sameType) score += 8;

  let priceClose = false;
  if (anchor.price > 0 && c.price_per_night > 0) {
    const ratio = Math.max(c.price_per_night / anchor.price, anchor.price / c.price_per_night);
    priceClose = ratio <= 1.35;
    score += Math.max(0, 14 - (ratio - 1) * 10);
  }

  score += (c.grade || 0) * 1.5;
  score += Math.min(5, (c.avg_rating || 0) * 2);

  let reason = 'Top rated stay';
  if (sameCity) reason = 'Same neighbourhood';
  else if (sameRegion) reason = 'Same region';
  else if (sameType && priceClose) reason = 'Similar stay';
  else if (sameType) reason = 'Similar stay type';
  else if (sameCountry) reason = `More in ${c.country_name || 'the same country'}`;
  else if (priceClose) reason = 'Similar price';

  return { score, reason, sameCity, km };
}

/**
 * "Recommended for you" on a property page: stays similar to this one, nearest/same area first.
 */
export function recommendForProperty(db, property, { limit = 6 } = {}) {
  const max = Math.min(Math.max(Number(limit) || 6, 1), 12);
  const anchor = {
    id: property.id,
    cityId: property.city_id,
    regionId: property.region_id,
    countryCode: property.country_code,
    latitude: property.latitude,
    longitude: property.longitude,
    price: property.price_per_night,
    type: property.type,
  };
  const rows = db.prepare(CANDIDATE_SELECT).all().filter((r) => r.id !== property.id);
  const scored = rows
    .map((row) => {
      const { score, reason, km } = scoreCandidate(row, anchor);
      return { row, score, reason, km };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.row.id - b.row.id)
    .slice(0, max);

  return scored.map(({ row, score, reason, km }) => {
    const item = serializeProperty(row, { ownerName: row.owner_name });
    return {
      ...item,
      rating: { count: row.review_count || 0, average: row.review_count ? round1(row.avg_rating) : null },
      reason,
      score: round1(score),
      ...(km != null ? { distanceKm: round1(km) } : {}),
    };
  });
}

/**
 * "Recommended for you" for the signed-in guest (or an anonymous visitor):
 *  - last stay destination → stays in/near that area;
 *  - otherwise country of residence → stays in that country;
 *  - otherwise → top-rated stays.
 */
export function recommendForUser(db, user, { limit = 8 } = {}) {
  const max = Math.min(Math.max(Number(limit) || 8, 1), 12);
  const rows = db.prepare(CANDIDATE_SELECT).all();

  let basis = 'top_rated';
  let label = 'Top rated stays';
  let anchor = null;
  let excludeIds = new Set();

  if (user) {
    const lastStay = db
      .prepare(
        `SELECT p.id, p.city_id, p.region_id, p.country_code, p.latitude, p.longitude,
                p.price_per_night, p.type, p.city, c.name AS country_name
         FROM bookings b
         JOIN properties p ON p.id = b.property_id
         LEFT JOIN countries c ON c.code = p.country_code
         WHERE b.guest_id = ? AND b.status <> 'cancelled'
         ORDER BY b.check_in DESC, b.id DESC LIMIT 1`
      )
      .get(user.id);
    const bookedIds = db.prepare('SELECT DISTINCT property_id FROM bookings WHERE guest_id = ?').all(user.id).map((r) => r.property_id);
    excludeIds = new Set(bookedIds);

    if (lastStay) {
      basis = 'last_stay';
      label = `Because you stayed in ${lastStay.city}`;
      anchor = {
        cityId: lastStay.city_id,
        regionId: lastStay.region_id,
        countryCode: lastStay.country_code,
        latitude: lastStay.latitude,
        longitude: lastStay.longitude,
        price: lastStay.price_per_night,
        type: lastStay.type,
      };
    } else if (user.residence_country_code) {
      const country = db.prepare('SELECT name FROM countries WHERE code = ?').get(user.residence_country_code);
      basis = 'residence';
      label = `Popular in ${country?.name || 'your country of residence'}`;
      anchor = { countryCode: user.residence_country_code, price: 0, type: null };
    }
  }

  let picked;
  if (anchor) {
    picked = rows
      .filter((r) => !excludeIds.has(r.id))
      .map((row) => ({ row, ...scoreCandidate(row, anchor) }))
      // Recommendations must share at least the anchor country (or be within 270 km).
      .filter((x) => x.score > 0 && (x.km != null ? x.km <= 270 : x.sameCountry || x.sameRegion || x.sameCity))
      .sort((a, b) => b.score - a.score || a.row.id - b.row.id)
      .slice(0, max);
  } else {
    picked = rows
      .map((row) => ({
        row,
        score: (row.grade || 0) * 3 + Math.min(5, (row.avg_rating || 0) * 2) + (row.review_count ? 1 : 0),
        reason: 'Top rated stay',
        km: null,
      }))
      .sort((a, b) => b.score - a.score || b.row.id - a.row.id)
      .slice(0, max);
  }

  // If a destination has fewer matches than requested, top up with top-rated stays.
  if (picked.length < max) {
    const seen = new Set(picked.map((p) => p.row.id));
    const fill = rows
      .filter((r) => !seen.has(r.id) && !excludeIds.has(r.id))
      .sort((a, b) => (b.grade || 0) - (a.grade || 0) || (b.avg_rating || 0) - (a.avg_rating || 0) || b.id - a.id)
      .slice(0, max - picked.length)
      .map((row) => ({ row, score: (row.grade || 0) * 3, reason: 'Top rated stay', km: null }));
    picked = [...picked, ...fill];
  }

  return {
    basis,
    label,
    items: picked.map(({ row, score, reason, km }) => ({
      ...serializeProperty(row, { ownerName: row.owner_name }),
      rating: { count: row.review_count || 0, average: row.review_count ? round1(row.avg_rating) : null },
      reason,
      score: round1(score),
      ...(km != null ? { distanceKm: round1(km) } : {}),
    })),
  };
}
