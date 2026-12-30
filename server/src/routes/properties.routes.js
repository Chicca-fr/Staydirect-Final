import express from 'express';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { settlePastBookings, getUnavailableRanges } from '../availability.js';
import { ApiError, isValidDate, nightsBetween, serializeProperty, serializeReview } from '../utils.js';
import { PROPERTY_TYPES } from '../constants.js';
import { parseLatLng } from '../geo/normalize.js';
import { todayStr } from '../utils.js';
import { resolveDestinations } from '../geo/search.js';
import { getAddressFormat, formatAddressLine } from '../intl/address.js';
import { getCountryTaxes } from '../intl/taxes.js';
import { distancesForProperty } from '../intl/landmarks.js';
import { recommendForProperty } from '../intl/recommendations.js';
import { methodsForCountry } from '../payments.js';
import {
  PROPERTY_GEO_COLUMNS,
  PROPERTY_GEO_JOINS,
  getAdmin1,
  getAdmin2,
  getCity,
  getCountry,
} from '../geo/service.js';

const router = express.Router();

/** Escapes LIKE wildcards so a city search term is matched literally. */
const likeEscape = (value) => String(value).replace(/[\\%_]/g, (m) => `\\${m}`);

/**
 * GET /api/properties
 * Public search of approved listings.
 * Query:
 *   country  ISO 3166-1 alpha-2 (e.g. KE)
 *   region   admin1 id (state / province / region)
 *   district admin2 id (optional)
 *   cityId   cities.id (exact) or city=<text> (legacy substring match)
 *   q        free text: country, region, district, city or property name (tolerant, see geo/search.js)
 *   propertyId  a single listing id (used when a search suggestion names a property)
 *   type     abode|villa|casa|inn
 *   guests   minimum max_guests
 *   checkIn / checkOut  availability range
 *   near     "lat,lng" + radius (km, default 50, max 500) for proximity search
 *   sort     recommended|price_asc|price_desc|grade_desc|distance
 *   page / limit  pagination (default 1 / 24, max 100)
 */
router.get('/', (req, res) => {
  const db = getDb();
  settlePastBookings(db);

  const {
    city = '',
    type = '',
    guests = '',
    checkIn = '',
    checkOut = '',
    sort = 'recommended',
    country = '',
    region = '',
    district = '',
    cityId = '',
    near = '',
    radius = '',
    page = '',
    limit = '',
    q = '',
    propertyId = '',
  } = req.query;
  const where = ["p.status = 'approved'"];
  const params = {};
  const fields = {};

  /* ------------------------------ Type ------------------------------ */
  if (type) {
    if (!PROPERTY_TYPES.includes(type)) {
      fields.type = 'Type must be Abode, Villa, Casa or Inn.';
    } else {
      where.push('p.type = @type');
      params.type = type;
    }
  }

  /* --------------------------- Location --------------------------- */
  let countryRow = null;
  if (country) {
    countryRow = getCountry(db, country);
    if (!countryRow) fields.country = 'Choose a valid country.';
    else {
      where.push('p.country_code = @country');
      params.country = countryRow.code;
    }
  }

  let regionRow = null;
  if (region !== '' && region !== undefined) {
    regionRow = getAdmin1(db, region);
    if (!regionRow) fields.region = 'Choose a valid state, province or region.';
    else if (countryRow && regionRow.country_code !== countryRow.code) {
      fields.region = 'That region does not belong to the selected country.';
    } else {
      where.push('p.region_id = @regionId');
      params.regionId = regionRow.id;
    }
  }

  if (district !== '' && district !== undefined) {
    const districtRow = getAdmin2(db, district);
    if (!districtRow) fields.district = 'Choose a valid district.';
    else if (regionRow && districtRow.admin1_id !== regionRow.id) {
      fields.district = 'That district does not belong to the selected region.';
    } else if (countryRow && districtRow.country_code !== countryRow.code) {
      fields.district = 'That district does not belong to the selected country.';
    } else {
      where.push('p.district_id = @districtId');
      params.districtId = districtRow.id;
    }
  }

  if (cityId !== '' && cityId !== undefined) {
    const cityRow = getCity(db, cityId);
    if (!cityRow) fields.cityId = 'Choose a valid city.';
    else if (countryRow && cityRow.country_code !== countryRow.code) {
      fields.cityId = 'That city does not belong to the selected country.';
    } else if (regionRow && cityRow.admin1_id && cityRow.admin1_id !== regionRow.id) {
      fields.cityId = 'That city does not belong to the selected region.';
    } else {
      where.push('p.city_id = @cityId');
      params.cityId = cityRow.id;
    }
  } else if (city && String(city).trim()) {
    // Legacy free-text city filter (kept for old links such as /explore?city=Nairobi).
    where.push("p.city LIKE @city ESCAPE '\\'");
    params.city = `%${likeEscape(String(city).trim())}%`;
  }

  /* ------------------------ Free-text destination ------------------------ */
  // `q` is understood as a country, region, district, city or property name (accent/case
  // insensitive, tolerant of typos). Explicit filters above still apply, so q narrows them.
  let search = null;
  const qText = String(q || '').trim();
  if (qText) {
    search = resolveDestinations(db, qText, { limit: 12 });
    const placeClauses = [];
    const placeParams = {};
    search.places.forEach((p, i) => {
      if (p.cityId) {
        placeClauses.push(`(p.country_code = @qC${i} AND p.city_id = @qCity${i})`);
        placeParams[`qC${i}`] = p.country;
        placeParams[`qCity${i}`] = p.cityId;
      } else if (p.district) {
        placeClauses.push(`(p.country_code = @qC${i} AND p.district_id = @qD${i})`);
        placeParams[`qC${i}`] = p.country;
        placeParams[`qD${i}`] = p.district;
      } else if (p.region) {
        placeClauses.push(`(p.country_code = @qC${i} AND p.region_id = @qR${i})`);
        placeParams[`qC${i}`] = p.country;
        placeParams[`qR${i}`] = p.region;
      } else if (p.country) {
        placeClauses.push(`p.country_code = @qC${i}`);
        placeParams[`qC${i}`] = p.country;
      }
    });
    Object.assign(params, placeParams);
    const clauses = [...placeClauses];
    if (search.properties.length) {
      clauses.push(`p.id IN (${search.properties.map(Number).join(',')})`);
    }
    if (clauses.length) {
      where.push(`(${clauses.join(' OR ')})`);
    } else {
      // Nothing matched: a free-text search with no results returns an empty list (not an error),
      // with `search.suggestions` empty so the UI can say "no matches".
      where.push('1 = 0');
    }
  }

  if (propertyId !== '' && propertyId !== undefined) {
    const pid = Number(propertyId);
    if (!Number.isInteger(pid) || pid < 1) fields.propertyId = 'Choose a valid property.';
    else {
      where.push('p.id = @propertyId');
      params.propertyId = pid;
    }
  }

  /* --------------------------- Proximity --------------------------- */
  let nearPoint = null;
  let radiusKm = 50;
  if (near !== '' && near !== undefined) {
    nearPoint = parseLatLng(String(near));
    if (!nearPoint) {
      fields.near = 'Near must be a latitude,longitude pair (e.g. -1.286,36.817).';
    } else {
      const r = radius === '' || radius === undefined ? 50 : Number(radius);
      if (!Number.isFinite(r) || r < 1 || r > 500) {
        fields.radius = 'Radius must be between 1 and 500 km.';
      } else {
        radiusKm = r;
        // Bounding box first (uses idx_properties_latlng), then exact great-circle distance.
        const latDelta = radiusKm / 111.045;
        const lngDelta = radiusKm / (111.045 * Math.max(Math.cos((nearPoint.lat * Math.PI) / 180), 0.01));
        where.push('p.latitude IS NOT NULL AND p.longitude IS NOT NULL');
        where.push('p.latitude BETWEEN @minLat AND @maxLat AND p.longitude BETWEEN @minLng AND @maxLng');
        where.push('geo_distance_km(p.latitude, p.longitude, @nearLat, @nearLng) <= @radiusKm');
        params.nearLat = nearPoint.lat;
        params.nearLng = nearPoint.lng;
        params.radiusKm = radiusKm;
        params.minLat = Math.max(-90, nearPoint.lat - latDelta);
        params.maxLat = Math.min(90, nearPoint.lat + latDelta);
        params.minLng = Math.max(-180, nearPoint.lng - lngDelta);
        params.maxLng = Math.min(180, nearPoint.lng + lngDelta);
      }
    }
  }

  /* ----------------------------- Guests ----------------------------- */
  if (guests !== '' && guests !== undefined) {
    const g = Number(guests);
    if (!Number.isInteger(g) || g < 1 || g > config.maxGuestsPerBooking) {
      fields.guests = `Guests must be a whole number between 1 and ${config.maxGuestsPerBooking}.`;
    } else {
      where.push('p.max_guests >= @guests');
      params.guests = g;
    }
  }

  /* ----------------------------- Dates ----------------------------- */
  const hasDates = Boolean(checkIn) || Boolean(checkOut);
  if (hasDates) {
    if (!isValidDate(checkIn)) fields.checkIn = 'Check-in must be a valid date (YYYY-MM-DD).';
    if (!isValidDate(checkOut)) fields.checkOut = 'Check-out must be a valid date (YYYY-MM-DD).';
    if (!fields.checkIn && !fields.checkOut) {
      if (checkIn < todayStr()) {
        fields.checkIn = 'Check-in cannot be in the past.';
      } else if (checkOut <= checkIn) {
        fields.checkOut = 'Check-out must be after check-in.';
      } else if (nightsBetween(checkIn, checkOut) > config.maxNightsPerBooking) {
        fields.checkOut = `A single booking can be at most ${config.maxNightsPerBooking} nights.`;
      } else {
        params.checkIn = checkIn;
        params.checkOut = checkOut;
        where.push(`NOT EXISTS (
          SELECT 1 FROM bookings b
          WHERE b.property_id = p.id AND b.status IN ('confirmed', 'checked_in')
            AND b.check_in < @checkOut AND b.check_out > @checkIn
        )`);
        where.push(`NOT EXISTS (
          SELECT 1 FROM blocked_dates d
          WHERE d.property_id = p.id AND d.start_date < @checkOut AND d.end_date > @checkIn
        )`);
      }
    }
  }

  /* --------------------------- Pagination --------------------------- */
  let pageNum = Number.parseInt(page, 10);
  if (!Number.isFinite(pageNum) || pageNum < 1) pageNum = 1;
  let limitNum = Number.parseInt(limit, 10);
  if (!Number.isFinite(limitNum) || limitNum < 1) limitNum = 24;
  limitNum = Math.min(limitNum, 100);

  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please check your search filters.', fields);
  }

  const orderBy =
    sort === 'distance' && nearPoint
      ? 'distance_km ASC, p.id ASC'
      : sort === 'price_asc'
        ? 'p.price_per_night ASC, p.id ASC'
        : sort === 'price_desc'
          ? 'p.price_per_night DESC, p.id ASC'
          : sort === 'grade_desc'
            ? 'p.grade IS NULL, p.grade DESC, p.id ASC'
            : 'p.created_at DESC, p.id DESC';

  const whereSql = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) AS n FROM properties p WHERE ${whereSql}`).get(params).n;
  const distanceSelect = nearPoint
    ? ', geo_distance_km(p.latitude, p.longitude, @nearLat, @nearLng) AS distance_km'
    : '';
  const rows = db
    .prepare(
      `SELECT p.*, ${PROPERTY_GEO_COLUMNS}, u.name AS owner_name${distanceSelect}
       FROM properties p
       JOIN users u ON u.id = p.owner_id
       ${PROPERTY_GEO_JOINS}
       WHERE ${whereSql}
       ORDER BY ${orderBy}
       LIMIT @limit OFFSET @offset`
    )
    .all({ ...params, limit: limitNum, offset: (pageNum - 1) * limitNum });

  res.json({
    items: rows.map((r) => serializeProperty(r, { ownerName: r.owner_name })),
    total,
    page: pageNum,
    limit: limitNum,
    pages: Math.max(1, Math.ceil(total / limitNum)),
    hasMore: pageNum * limitNum < total,
    commissionRate: config.commissionRate,
    search: search
      ? {
          query: search.query,
          fuzzy: search.fuzzy,
          suggestions: search.suggestions,
        }
      : null,
  });
});

/**
 * GET /api/properties/:id
 * Public detail page for an approved listing, including occupied date ranges.
 */
router.get('/:id', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');

  const row = db
    .prepare(
      `SELECT p.*, ${PROPERTY_GEO_COLUMNS}, u.name AS owner_name
       FROM properties p
       JOIN users u ON u.id = p.owner_id
       ${PROPERTY_GEO_JOINS}
       WHERE p.id = ?`
    )
    .get(id);
  if (!row || row.status !== 'approved') {
    throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'This property does not exist or is not available.');
  }

  const reviews = db
    .prepare(
      `SELECT r.*, u.name AS guest_name FROM reviews r
       JOIN users u ON u.id = r.guest_id
       WHERE r.property_id = ?
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 20`
    )
    .all(id);
  const rating = db
    .prepare('SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS average FROM reviews WHERE property_id = ?')
    .get(id);

  // International context of the stay: local address layout, taxes & regulations, payment
  // methods offered in the country, and distances to the airport / city centre / attractions.
  const addressFormat = getAddressFormat(db, row.country_code);
  const formattedAddress = formatAddressLine(addressFormat, {
    street: row.address,
    district: row.district_name || '',
    locality: row.city_name || row.city,
    region: row.region_name || '',
    postal: row.postal_code || '',
  });

  res.json({
    property: serializeProperty(row, { ownerName: row.owner_name }),
    unavailable: getUnavailableRanges(db, id),
    reviews: reviews.map(serializeReview),
    rating: {
      count: rating.count,
      average: rating.count ? Math.round(rating.average * 10) / 10 : null,
    },
    timezone: row.city_timezone || null,
    addressFormat,
    formattedAddress,
    taxes: getCountryTaxes(db, row.country_code),
    paymentMethods: methodsForCountry(row.country_code),
    distances: distancesForProperty(db, row),
    commissionRate: config.commissionRate,
  });
});

/**
 * GET /api/properties/:id/recommendations?limit=6
 * Location-based "Recommended for you" rail: stays in the same area, of a similar type and
 * price, or top-rated nearby. Every item carries a human-readable reason.
 */
router.get('/:id/recommendations', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');
  const row = db
    .prepare(
      `SELECT p.*, ${PROPERTY_GEO_COLUMNS}, u.name AS owner_name
       FROM properties p
       JOIN users u ON u.id = p.owner_id
       ${PROPERTY_GEO_JOINS}
       WHERE p.id = ?`
    )
    .get(id);
  if (!row || row.status !== 'approved') {
    throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'This property does not exist or is not available.');
  }
  const limit = Number(req.query.limit) || 6;
  const items = recommendForProperty(db, row, { limit });
  res.json({ label: 'Recommended for you', basis: 'similar_stay', count: items.length, items });
});

export default router;
