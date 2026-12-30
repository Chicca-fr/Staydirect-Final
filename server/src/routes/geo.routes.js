import express from 'express';
import { getDb } from '../db.js';
import { verifyToken } from '../auth.js';
import { ApiError } from '../utils.js';
import { cleanText, searchKey } from '../geo/normalize.js';
import { describeGeo, getAdmin1, getCountry, serializeLocationRequest, serializeNationality } from '../geo/service.js';
import { suggestDestinations } from '../geo/search.js';

const router = express.Router();

/* ------------------------------ Helpers ------------------------------ */

function pagination(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  let limit = Number.parseInt(query.limit, 10);
  if (!Number.isFinite(limit) || limit < 1) limit = defaultLimit;
  limit = Math.min(limit, maxLimit);
  return { page, limit, offset: (page - 1) * limit };
}

const pageMeta = (total, page, limit) => ({
  total,
  page,
  limit,
  pages: Math.max(1, Math.ceil(total / limit)),
  hasMore: page * limit < total,
});

/** Escapes LIKE wildcards so user input is matched literally (use with ESCAPE '\'). */
const likeEscape = (value) => value.replace(/[\\%_]/g, (m) => `\\${m}`);

function serializeCountry(row) {
  return {
    code: row.code,
    iso3: row.iso3,
    numericCode: row.numeric_code || null,
    name: row.name,
    officialName: row.official_name || null,
    region: row.region || null,
    subregion: row.subregion || null,
    currencyCode: row.currency_code || null,
    currencyName: row.currency_name || null,
    phoneCode: row.phone_code || null,
    capital: row.capital || null,
    latitude: row.latitude,
    longitude: row.longitude,
    isIso: row.is_iso === 1,
    regionCount: row.region_count ?? undefined,
    cityCount: row.city_count ?? undefined,
  };
}

function serializeCity(row) {
  return {
    id: row.id,
    name: row.name,
    asciiName: row.ascii_name || row.name,
    countryCode: row.country_code,
    countryName: row.country_name || null,
    regionId: row.admin1_id ?? null,
    regionName: row.region_name || null,
    districtId: row.admin2_id ?? null,
    districtName: row.district_name || null,
    latitude: row.latitude,
    longitude: row.longitude,
    timezone: row.timezone || null,
    population: row.population,
    source: row.source,
  };
}

/* ----------------------------- Countries ----------------------------- */

/** GET /api/geo/countries?q=&region=&page=&limit= — searchable, paginated list of all countries. */
router.get('/countries', (req, res) => {
  const db = getDb();
  const { page, limit, offset } = pagination(req.query, { defaultLimit: 50, maxLimit: 300 });
  const q = cleanText(req.query.q);
  const where = [];
  const params = { limit, offset };

  if (q) {
    where.push("c.search_name LIKE @q ESCAPE '\\'");
    params.q = `%${likeEscape(searchKey(q))}%`;
  }
  if (req.query.region) {
    where.push('c.region = @region');
    params.region = cleanText(req.query.region);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const total = db.prepare(`SELECT COUNT(*) AS n FROM countries c ${whereSql}`).get(params).n;
  const rows = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM admin1 a WHERE a.country_code = c.code) AS region_count
       FROM countries c ${whereSql}
       ORDER BY c.name COLLATE NOCASE ASC
       LIMIT @limit OFFSET @offset`
    )
    .all(params);

  res.json({ items: rows.map(serializeCountry), ...pageMeta(total, page, limit) });
});

/** GET /api/geo/countries/:code — country details incl. whether it has a region level. */
router.get('/countries/:code', (req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM admin1 a WHERE a.country_code = c.code) AS region_count,
              (SELECT COUNT(*) FROM cities ci WHERE ci.country_code = c.code) AS city_count
       FROM countries c WHERE c.code = ?`
    )
    .get(String(req.params.code || '').toUpperCase());
  if (!row) throw new ApiError(404, 'COUNTRY_NOT_FOUND', 'Country not found.');
  res.json({
    country: {
      ...serializeCountry(row),
      hasRegions: row.region_count > 0,
    },
  });
});

/** GET /api/geo/countries/:code/regions?q=&page=&limit= — states / provinces / regions of a country. */
router.get('/countries/:code/regions', (req, res) => {
  const db = getDb();
  const country = getCountry(db, req.params.code);
  if (!country) throw new ApiError(404, 'COUNTRY_NOT_FOUND', 'Country not found.');

  const regionCount = db.prepare('SELECT COUNT(*) AS n FROM admin1 WHERE country_code = ?').get(country.code).n;
  const { page, limit, offset } = pagination(req.query, { defaultLimit: 50, maxLimit: 300 });
  const q = cleanText(req.query.q);
  const params = { code: country.code, limit, offset };
  const where = ['a.country_code = @code'];
  let order = 'ORDER BY a.name COLLATE NOCASE ASC';
  if (q) {
    // Prefix matches rank first; "contains" keeps mid-name matches discoverable (e.g. "county").
    const key = likeEscape(searchKey(q));
    params.qPrefix = `${key}%`;
    params.qContains = `%${key}%`;
    where.push("(a.search_name LIKE @qPrefix ESCAPE '\\' OR a.search_name LIKE @qContains ESCAPE '\\')");
    order = "ORDER BY CASE WHEN a.search_name LIKE @qPrefix ESCAPE '\\' THEN 0 ELSE 1 END, a.name COLLATE NOCASE ASC";
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS n FROM admin1 a ${whereSql}`).get(params).n;
  const rows = db
    .prepare(
      `SELECT a.*, (SELECT COUNT(*) FROM cities ci WHERE ci.admin1_id = a.id) AS city_count
       FROM admin1 a ${whereSql} ${order} LIMIT @limit OFFSET @offset`
    )
    .all(params);

  res.json({
    country: { code: country.code, name: country.name },
    hasRegions: regionCount > 0,
    items: rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      countryCode: r.country_code,
      cityCount: r.city_count,
    })),
    ...pageMeta(total, page, limit),
  });
});

/** GET /api/geo/regions/:id/districts?q=&page=&limit= — districts / counties inside a region. */
router.get('/regions/:id/districts', (req, res) => {
  const db = getDb();
  const region = getAdmin1(db, req.params.id);
  if (!region) throw new ApiError(404, 'REGION_NOT_FOUND', 'Region not found.');

  const { page, limit, offset } = pagination(req.query, { defaultLimit: 50, maxLimit: 300 });
  const q = cleanText(req.query.q);
  const params = { id: region.id, limit, offset };
  const where = ['a.admin1_id = @id'];
  let order = 'ORDER BY a.name COLLATE NOCASE ASC';
  if (q) {
    // Prefix matches rank first; "contains" keeps mid-name matches discoverable
    // (e.g. "cape" inside "City of Cape Town").
    const key = likeEscape(searchKey(q));
    params.qPrefix = `${key}%`;
    params.qContains = `%${key}%`;
    where.push("(a.search_name LIKE @qPrefix ESCAPE '\\' OR a.search_name LIKE @qContains ESCAPE '\\')");
    order = "ORDER BY CASE WHEN a.search_name LIKE @qPrefix ESCAPE '\\' THEN 0 ELSE 1 END, a.name COLLATE NOCASE ASC";
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS n FROM admin2 a ${whereSql}`).get(params).n;
  const rows = db
    .prepare(`SELECT a.* FROM admin2 a ${whereSql} ${order} LIMIT @limit OFFSET @offset`)
    .all(params);

  res.json({
    region: { id: region.id, name: region.name, countryCode: region.country_code },
    items: rows.map((r) => ({ id: r.id, code: r.code, name: r.name, regionId: r.admin1_id, countryCode: r.country_code })),
    ...pageMeta(total, page, limit),
  });
});

/* --------------------------- Destination search --------------------------- */

/**
 * GET /api/geo/destinations?q=nairobi&limit=8
 * Autocomplete across countries, regions, districts, cities and approved property names.
 * Tolerant: accents/case ignored ("yaounde" ≈ "Yaoundé"), prefix and contains matches, common
 * aliases ("marrakech" → Marrakesh) and small typos ("nairboi" → Nairobi). Each suggestion
 * carries the exact /api/properties filter it maps to.
 */
router.get('/destinations', (req, res) => {
  const db = getDb();
  const q = cleanText(req.query.q).slice(0, 80);
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 8, 1), 20);
  if (q.length < 2) return res.json({ query: q, fuzzy: false, suggestions: [], message: q ? 'Type at least 2 characters.' : '' });
  const result = suggestDestinations(db, q, { limit });
  return res.json({ ...result, message: result.suggestions.length ? '' : 'No destinations found for this search.' });
});

/* ------------------------------- Cities ------------------------------- */

/**
 * GET /api/geo/cities?country=KE&region=<id>&district=<id>&q=nai&page=&limit=
 * Autocomplete for cities. Cities are always filtered by the selected country and, when given,
 * the selected region/district. Countries without a region level (e.g. Singapore) work with
 * `country` alone.
 */
router.get('/cities', (req, res) => {
  const db = getDb();
  const { page, limit, offset } = pagination(req.query, { defaultLimit: 20, maxLimit: 50 });
  const q = cleanText(req.query.q);
  const params = { limit, offset };
  const where = [];

  let country = null;
  let regionRow = null;
  if (req.query.region) {
    const region = getAdmin1(db, req.query.region);
    if (!region) throw new ApiError(400, 'VALIDATION_ERROR', 'Choose a valid region.', { region: 'Region not found.' });
    regionRow = region;
    params.regionId = region.id;
    where.push('ci.admin1_id = @regionId');
  }
  if (req.query.district) {
    const district = db.prepare('SELECT * FROM admin2 WHERE id = ?').get(Number(req.query.district));
    if (!district) throw new ApiError(400, 'VALIDATION_ERROR', 'Choose a valid district.', { district: 'District not found.' });
    if (regionRow && district.admin1_id !== regionRow.id) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'That district does not belong to the selected region.', {
        district: 'That district does not belong to the selected region.',
      });
    }
    params.districtId = district.id;
    where.push('ci.admin2_id = @districtId');
  }
  if (req.query.country) {
    country = getCountry(db, req.query.country);
    if (!country) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Choose a valid country.', { country: 'Country not found.' });
    }
    if (regionRow && regionRow.country_code !== country.code) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'That region does not belong to the selected country.', {
        region: 'That region does not belong to the selected country.',
      });
    }
    params.country = country.code;
    where.push('ci.country_code = @country');
  } else if (regionRow) {
    country = getCountry(db, regionRow.country_code);
    params.country = regionRow.country_code;
    where.push('ci.country_code = @country');
  }
  if (!params.country) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Choose a country to search cities.', { country: 'Country is required.' });
  }

  const baseJoins = `
    FROM cities ci
    LEFT JOIN admin1 a1 ON a1.id = ci.admin1_id
    LEFT JOIN admin2 a2 ON a2.id = ci.admin2_id
    LEFT JOIN countries co ON co.code = ci.country_code
  `;
  const selectSql = `
    SELECT ci.*, a1.name AS region_name, a2.name AS district_name, co.name AS country_name
    ${baseJoins}
  `;

  let rows;
  let total;
  if (q) {
    // Prefix match first (uses the (country, search_name) index); fall back to "contains" for
    // longer terms when the prefix finds nothing (e.g. "nairobi" inside "nairobi county").
    const prefix = { ...params, q: `${likeEscape(searchKey(q))}%` };
    const wherePrefix = [...where, "ci.search_name LIKE @q ESCAPE '\\'"].join(' AND ');
    total = db.prepare(`SELECT COUNT(*) AS n ${baseJoins} WHERE ${wherePrefix}`).get(prefix).n;
    if (total === 0 && q.length >= 3) {
      const contains = { ...params, q: `%${likeEscape(searchKey(q))}%` };
      const whereContains = [...where, "ci.search_name LIKE @q ESCAPE '\\'"].join(' AND ');
      total = db.prepare(`SELECT COUNT(*) AS n ${baseJoins} WHERE ${whereContains}`).get(contains).n;
      rows = db
        .prepare(`${selectSql} WHERE ${whereContains} ORDER BY ci.population DESC, ci.name COLLATE NOCASE ASC, ci.id ASC LIMIT @limit OFFSET @offset`)
        .all(contains);
    } else {
      rows = db
        .prepare(`${selectSql} WHERE ${wherePrefix} ORDER BY ci.population DESC, ci.name COLLATE NOCASE ASC, ci.id ASC LIMIT @limit OFFSET @offset`)
        .all(prefix);
    }
  } else {
    const whereSql = where.join(' AND ');
    total = db.prepare(`SELECT COUNT(*) AS n ${baseJoins} WHERE ${whereSql}`).get(params).n;
    rows = db
      .prepare(`${selectSql} WHERE ${whereSql} ORDER BY ci.population DESC, ci.name COLLATE NOCASE ASC, ci.id ASC LIMIT @limit OFFSET @offset`)
      .all(params);
  }

  res.json({
    items: rows.map(serializeCity),
    ...pageMeta(total, page, limit),
  });
});

/* ---------------------------- Nationalities ---------------------------- */

/**
 * GET /api/geo/nationalities?q=&kind=national|status&page=&limit=
 * Nationalities are a separate list from countries of residence: every country/territory has a
 * nationality, plus statuses such as Stateless, Refugee, Asylum seeker and Prefer not to say.
 */
router.get('/nationalities', (req, res) => {
  const db = getDb();
  const { page, limit, offset } = pagination(req.query, { defaultLimit: 30, maxLimit: 300 });
  const q = cleanText(req.query.q);
  const params = { limit, offset };
  const where = [];
  if (q) {
    where.push("n.search_name LIKE @q ESCAPE '\\'");
    params.q = `%${likeEscape(searchKey(q))}%`;
  }
  if (req.query.kind) {
    if (!['national', 'status'].includes(req.query.kind)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Kind must be national or status.', { kind: 'Invalid kind.' });
    }
    where.push('n.kind = @kind');
    params.kind = req.query.kind;
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM nationalities n ${whereSql}`).get(params).n;
  const rows = db
    .prepare(
      `SELECT n.*, c.name AS country_name FROM nationalities n
       LEFT JOIN countries c ON c.code = n.country_code
       ${whereSql}
       ORDER BY CASE n.kind WHEN 'national' THEN 0 ELSE 1 END, n.name COLLATE NOCASE ASC
       LIMIT @limit OFFSET @offset`
    )
    .all(params);

  res.json({
    items: rows.map((r) => ({ ...serializeNationality(r), countryName: r.country_name || null })),
    ...pageMeta(total, page, limit),
  });
});

/* ------------------------------ Describe ------------------------------ */

/** GET /api/geo/describe?country=KE&region=<id>&cityId=<id>&city=Nairobi — labels for pickers. */
router.get('/describe', (req, res) => {
  const db = getDb();
  const { country, region, cityId, city } = req.query;
  res.json(describeGeo(db, { country, region, cityId, city }));
});

/* -------------------------- Missing locations -------------------------- */

function optionalUserId(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) return null;
  const user = getDb().prepare('SELECT id FROM users WHERE id = ?').get(payload.sub);
  return user?.id ?? null;
}

/**
 * POST /api/geo/location-requests — anyone (signed in or not) can suggest a missing city/region.
 * An administrator reviews it in the admin dashboard; approving adds the city to the dataset.
 */
router.post('/location-requests', (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const fields = {};

  const country = getCountry(db, b.countryCode);
  if (!country) fields.countryCode = 'Choose the country for this location.';

  let region = null;
  if (b.regionId !== undefined && b.regionId !== null && b.regionId !== '') {
    region = getAdmin1(db, b.regionId);
    if (!region) fields.regionId = 'Choose a valid region.';
    else if (country && region.country_code !== country.code) fields.regionId = 'That region does not belong to the selected country.';
  }
  const regionName = cleanText(b.regionName);
  if (regionName.length > 80) fields.regionName = 'Region name must be 80 characters or fewer.';
  const districtName = cleanText(b.districtName);
  if (districtName.length > 80) fields.districtName = 'District name must be 80 characters or fewer.';
  const cityName = cleanText(b.cityName);
  if (cityName.length < 2 || cityName.length > 80) fields.cityName = 'City name must be between 2 and 80 characters.';
  const note = cleanText(b.note);
  if (note.length > 300) fields.note = 'Note must be 300 characters or fewer.';

  let latitude = null;
  let longitude = null;
  const hasLat = b.latitude !== undefined && b.latitude !== null && b.latitude !== '';
  const hasLng = b.longitude !== undefined && b.longitude !== null && b.longitude !== '';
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
  }
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }

  const duplicate = db
    .prepare(
      `SELECT id FROM location_requests
       WHERE status = 'pending' AND country_code = ? AND lower(city_name) = lower(?)
       LIMIT 1`
    )
    .get(country.code, cityName);
  if (duplicate) {
    throw new ApiError(409, 'ALREADY_REQUESTED', 'This location has already been suggested and is waiting for review.');
  }

  const info = db
    .prepare(
      `INSERT INTO location_requests (user_id, country_code, region_id, region_name, district_name, city_name, latitude, longitude, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(optionalUserId(req), country.code, region?.id ?? null, regionName || region?.name || null, districtName || null, cityName, latitude, longitude, note || null);
  const row = db.prepare('SELECT * FROM location_requests WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ request: serializeLocationRequest(db, row) });
});

export default router;
