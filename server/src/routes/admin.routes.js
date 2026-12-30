import express from 'express';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { settlePastBookings } from '../availability.js';
import { ApiError, toYuan, serializeProperty, serializeBooking } from '../utils.js';
import { isValidGrade } from '../constants.js';
import { GATEWAY_IDS } from '../payments.js';
import { computeKpis } from '../analytics.js';
import { cleanText, searchKey } from '../geo/normalize.js';
import {
  PROPERTY_GEO_COLUMNS,
  PROPERTY_GEO_JOINS,
  getAdmin1,
  getCountry,
  serializeLocationRequest,
  timezoneFor,
} from '../geo/service.js';

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

const ADMIN_PROPERTY_SELECT = `
  SELECT p.*, ${PROPERTY_GEO_COLUMNS}, u.name AS owner_name, u.email AS owner_email, u.partner_type AS owner_partner_type
  FROM properties p
  JOIN users u ON u.id = p.owner_id
  ${PROPERTY_GEO_JOINS}
`;

/** Reads an optional grade from a request body. Returns { value } or throws a field error. */
function parseGradeInput(body, { allowClear = false } = {}) {
  const raw = body?.grade;
  if (raw === undefined || raw === null || raw === '') {
    return { value: allowClear ? null : undefined };
  }
  const grade = Number(raw);
  if (!isValidGrade(grade)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Grade must be a whole number from 1 to 5.', {
      grade: 'Grade must be a whole number from 1 to 5.',
    });
  }
  return { value: grade };
}

/** GET /api/admin/properties?status=pending — review listings submitted by partners. */
router.get('/properties', (req, res) => {
  const db = getDb();
  const { status } = req.query;
  const params = [];
  let where = '';
  if (status) {
    if (!['pending', 'approved', 'rejected', 'archived'].includes(status)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Status filter is invalid.');
    }
    where = 'WHERE p.status = ?';
    params.push(status);
  }
  const rows = db
    .prepare(
      `${ADMIN_PROPERTY_SELECT}
       ${where}
       ORDER BY CASE p.status WHEN 'pending' THEN 0 ELSE 1 END, p.created_at DESC, p.id DESC`
    )
    .all(...params);
  res.json({
    items: rows.map((r) => ({
      ...serializeProperty(r, { ownerName: r.owner_name }),
      ownerEmail: r.owner_email,
      ownerPartnerType: r.owner_partner_type,
    })),
  });
});

/**
 * POST /api/admin/properties/:id/approve { grade? }
 * Pending/rejected listings become publicly bookable. The admin may assign the official
 * grade (1-5) at the same time; when omitted the existing grade (if any) is kept.
 */
router.post('/properties/:id/approve', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(Number(req.params.id));
  if (!row) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');
  if (!['pending', 'rejected'].includes(row.status)) {
    throw new ApiError(409, 'INVALID_STATUS', `Only pending or rejected listings can be approved (this one is ${row.status}).`);
  }
  const { value: grade } = parseGradeInput(req.body);
  const nextGrade = grade === undefined ? row.grade : grade;
  db.prepare(`UPDATE properties SET status='approved', rejection_reason=NULL, grade=? WHERE id=?`)
    .run(nextGrade ?? null, row.id);
  const updated = db
    .prepare(`${ADMIN_PROPERTY_SELECT} WHERE p.id=?`)
    .get(row.id);
  res.json({ property: serializeProperty(updated, { ownerName: updated.owner_name }) });
});

/**
 * POST /api/admin/properties/:id/grade { grade: 1-5 | null }
 * The official grade is assigned by the platform only — never by hosts.
 * Sending null (or an empty value) removes the grade.
 */
router.post('/properties/:id/grade', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(Number(req.params.id));
  if (!row) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');
  const { value: grade } = parseGradeInput(req.body, { allowClear: true });
  db.prepare('UPDATE properties SET grade=? WHERE id=?').run(grade, row.id);
  const updated = db
    .prepare(`${ADMIN_PROPERTY_SELECT} WHERE p.id=?`)
    .get(row.id);
  res.json({ property: serializeProperty(updated, { ownerName: updated.owner_name }) });
});

/** POST /api/admin/properties/:id/reject { reason } */
router.post('/properties/:id/reject', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(Number(req.params.id));
  if (!row) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property not found.');
  if (row.status !== 'pending') {
    throw new ApiError(409, 'INVALID_STATUS', 'Only pending listings can be rejected.');
  }
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 3 || reason.length > 300) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please give a short reason for rejecting this listing.', {
      reason: 'Reason must be between 3 and 300 characters.',
    });
  }
  db.prepare(`UPDATE properties SET status='rejected', rejection_reason=? WHERE id=?`).run(reason, row.id);
  const updated = db
    .prepare(`${ADMIN_PROPERTY_SELECT} WHERE p.id=?`)
    .get(row.id);
  res.json({ property: serializeProperty(updated, { ownerName: updated.owner_name }) });
});

/**
 * GET /api/admin/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD — business intelligence KPIs computed
 * from live SQLite data. The date range is inclusive on the booking check-in date and defaults
 * to the last 12 months. See server/src/analytics.js for the KPI definitions.
 */
router.get('/analytics', (req, res) => {
  const db = getDb();
  settlePastBookings(db);
  const { from, to } = req.query || {};
  const result = computeKpis(db, { from, to });
  res.json(result);
});

/** GET /api/admin/stats — platform activity and the 3% commission revenue. */
router.get('/stats', (req, res) => {
  const db = getDb();
  settlePastBookings(db);

  const users = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN role='guest' THEN 1 ELSE 0 END) AS guests,
         SUM(CASE WHEN role='partner' AND partner_type='abode' THEN 1 ELSE 0 END) AS abode_partners,
         SUM(CASE WHEN role='partner' AND partner_type='inn' THEN 1 ELSE 0 END) AS inn_partners
       FROM users`
    )
    .get();

  const properties = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) AS approved,
         SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END) AS rejected,
         SUM(CASE WHEN status='archived' THEN 1 ELSE 0 END) AS archived
       FROM properties`
    )
    .get();

  const bookings = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status='confirmed' THEN 1 ELSE 0 END) AS confirmed,
         SUM(CASE WHEN status='checked_in' THEN 1 ELSE 0 END) AS checked_in,
         SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled,
         COALESCE(SUM(CASE WHEN status IN ('confirmed','checked_in','completed') THEN subtotal ELSE 0 END), 0) AS gmv_cents,
         COALESCE(SUM(CASE WHEN status IN ('confirmed','checked_in','completed') THEN commission_amount ELSE 0 END), 0) AS commission_cents,
         COALESCE(SUM(CASE WHEN status IN ('confirmed','checked_in','completed') THEN payout_amount ELSE 0 END), 0) AS payout_cents
       FROM bookings`
    )
    .get();

  const community = {
    reviews: db.prepare('SELECT COUNT(*) AS n, COALESCE(AVG(rating), 0) AS avg FROM reviews').get(),
    couponsActive: db.prepare("SELECT COUNT(*) AS n FROM coupons WHERE status = 'active'").get().n,
    couponsUsed: db.prepare("SELECT COUNT(*) AS n FROM coupons WHERE status = 'used'").get().n,
    emails: db.prepare('SELECT COUNT(*) AS n FROM emails').get().n,
    paymentsPaid: db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'paid'").get(),
    paymentsRefunded: db.prepare("SELECT COUNT(*) AS n FROM payments WHERE status = 'refunded'").get().n,
  };

  // Geographical coverage and ANONYMOUS aggregates only: counts per nationality / country of
  // residence. No member names, emails or individual profiles are exposed here.
  const countOf = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  const geo = {
    countries: countOf('countries'),
    nationalities: countOf('nationalities'),
    regions: countOf('admin1'),
    districts: countOf('admin2'),
    cities: countOf('cities'),
    userCities: db.prepare("SELECT COUNT(*) AS n FROM cities WHERE source = 'user'").get().n,
    pendingLocationRequests: db.prepare("SELECT COUNT(*) AS n FROM location_requests WHERE status = 'pending'").get().n,
    topNationalities: db
      .prepare(
        `SELECT n.name, COUNT(*) AS count FROM user_nationalities un
         JOIN nationalities n ON n.id = un.nationality_id
         GROUP BY n.id ORDER BY count DESC, n.name COLLATE NOCASE ASC LIMIT 8`
      )
      .all(),
    topResidenceCountries: db
      .prepare(
        `SELECT c.name, c.code, COUNT(*) AS count FROM users u
         JOIN countries c ON c.code = u.residence_country_code
         WHERE u.residence_country_code IS NOT NULL
         GROUP BY c.code ORDER BY count DESC, c.name COLLATE NOCASE ASC LIMIT 8`
      )
      .all(),
    imports: db
      .prepare('SELECT dataset, name, version, source_url, licence, attribution, imported_at FROM geo_imports ORDER BY id DESC LIMIT 6')
      .all(),
  };

  // International layer: reference data sizes and anonymous usage aggregates only.
  const intl = {
    currencies: countOf('exchange_rates'),
    addressFormats: db.prepare("SELECT COUNT(*) AS n FROM address_formats WHERE country_code <> '*'").get().n,
    taxRules: db.prepare('SELECT COUNT(*) AS n FROM tax_rules WHERE active = 1').get().n,
    taxCountries: db.prepare('SELECT COUNT(DISTINCT country_code) AS n FROM tax_rules WHERE active = 1').get().n,
    regulations: countOf('country_regulations'),
    landmarks: countOf('landmarks'),
    landmarkCities: db.prepare('SELECT COUNT(DISTINCT city_id) AS n FROM landmarks').get().n,
    fxUpdatedAt: db.prepare('SELECT MAX(updated_at) AS u FROM exchange_rates').get().u || null,
    phoneNumbers: db.prepare('SELECT COUNT(*) AS n FROM users WHERE phone_e164 IS NOT NULL').get().n,
    paymentMethods: GATEWAY_IDS.length,
    taxesCollected: toYuan(db.prepare("SELECT COALESCE(SUM(tax_amount), 0) AS t FROM bookings WHERE status IN ('confirmed','checked_in','completed')").get().t),
    topPaymentCurrencies: db
      .prepare(
        `SELECT payment_currency AS currency, COUNT(*) AS count FROM bookings
         WHERE payment_currency IS NOT NULL GROUP BY payment_currency ORDER BY count DESC, payment_currency LIMIT 6`
      )
      .all(),
    topPaymentGateways: db
      .prepare(
        `SELECT gateway, COUNT(*) AS count FROM payments
         GROUP BY gateway ORDER BY count DESC, gateway LIMIT 8`
      )
      .all(),
  };

  const recentBookings = db
    .prepare(
      `SELECT b.*, p.name AS property_name, p.city AS property_city, p.type AS property_type, u.name AS guest_name
       FROM bookings b JOIN properties p ON p.id=b.property_id JOIN users u ON u.id=b.guest_id
       ORDER BY b.created_at DESC, b.id DESC LIMIT 8`
    )
    .all()
    .map(serializeBooking);

  res.json({
    commissionRate: config.commissionRate,
    users: {
      total: users.total,
      guests: users.guests || 0,
      abodePartners: users.abode_partners || 0,
      innPartners: users.inn_partners || 0,
    },
    properties: {
      total: properties.total,
      approved: properties.approved || 0,
      pending: properties.pending || 0,
      rejected: properties.rejected || 0,
      archived: properties.archived || 0,
    },
    bookings: {
      total: bookings.total,
      confirmed: bookings.confirmed || 0,
      checkedIn: bookings.checked_in || 0,
      completed: bookings.completed || 0,
      cancelled: bookings.cancelled || 0,
    },
    gmv: toYuan(bookings.gmv_cents),
    commissionRevenue: toYuan(bookings.commission_cents),
    partnerPayouts: toYuan(bookings.payout_cents),
    community: {
      reviews: community.reviews.n,
      averageRating: community.reviews.n ? Math.round(community.reviews.avg * 10) / 10 : null,
      couponsActive: community.couponsActive,
      couponsUsed: community.couponsUsed,
      emailsSent: community.emails,
      paymentsPaid: community.paymentsPaid.n,
      paymentsRefunded: community.paymentsRefunded,
      paymentVolume: toYuan(community.paymentsPaid.total),
    },
    geo,
    intl,
    recentBookings,
  });
});

/* ------------------------- Missing location requests ------------------------- */

/** GET /api/admin/location-requests?status=pending|approved|rejected&page=&limit= */
router.get('/location-requests', (req, res) => {
  const db = getDb();
  const { status = '' } = req.query;
  const params = [];
  let where = '';
  if (status) {
    if (!['pending', 'approved', 'rejected'].includes(status)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Status filter is invalid.');
    }
    where = 'WHERE lr.status = ?';
    params.push(status);
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(Math.max(1, Number.parseInt(req.query.limit, 10) || 20), 100);
  const baseFrom = `
    FROM location_requests lr
    JOIN countries c ON c.code = lr.country_code
    LEFT JOIN admin1 a1 ON a1.id = lr.region_id
  `;
  const total = db.prepare(`SELECT COUNT(*) AS n ${baseFrom} ${where}`).get(...params).n;
  const rows = db
    .prepare(
      `SELECT lr.*, c.name AS country_name, a1.name AS admin1_name
       ${baseFrom} ${where}
       ORDER BY CASE lr.status WHEN 'pending' THEN 0 ELSE 1 END, lr.created_at DESC, lr.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, (page - 1) * limit);
  res.json({
    items: rows.map((r) => serializeLocationRequest(db, r)),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    hasMore: page * limit < total,
  });
});

/**
 * POST /api/admin/location-requests/:id/approve { regionId?, latitude?, longitude?, note? }
 * Adds the suggested city to the `cities` table (source = 'user') so it becomes selectable
 * everywhere immediately. If the city already exists it is linked instead of duplicated.
 */
router.post('/location-requests/:id/approve', (req, res) => {
  const db = getDb();
  const request = db.prepare('SELECT * FROM location_requests WHERE id = ?').get(Number(req.params.id));
  if (!request) throw new ApiError(404, 'LOCATION_REQUEST_NOT_FOUND', 'Location request not found.');
  if (request.status !== 'pending') {
    throw new ApiError(409, 'INVALID_STATUS', `Only pending requests can be approved (this one is ${request.status}).`);
  }
  const country = getCountry(db, request.country_code);
  if (!country) throw new ApiError(409, 'INVALID_COUNTRY', 'The requested country no longer exists in the dataset.');
  const b = req.body || {};
  const fields = {};

  // Region: body.regionId > request.region_id > match request.region_name. Countries without
  // a region level (e.g. Singapore) are allowed to have none.
  let region = null;
  if (b.regionId !== undefined && b.regionId !== null && b.regionId !== '') {
    region = getAdmin1(db, b.regionId);
    if (!region) fields.regionId = 'Choose a valid region.';
    else if (region.country_code !== country.code) fields.regionId = 'That region does not belong to the selected country.';
  } else if (request.region_id) {
    region = getAdmin1(db, request.region_id);
  } else if (request.region_name) {
    region =
      db
        .prepare('SELECT * FROM admin1 WHERE country_code = ? AND lower(name) = lower(?) LIMIT 1')
        .get(country.code, request.region_name) || null;
  }
  const regionCount = db.prepare('SELECT COUNT(*) AS n FROM admin1 WHERE country_code = ?').get(country.code).n;
  if (!region && regionCount > 0 && !fields.regionId) {
    fields.regionId = 'Choose the region this city belongs to.';
  }

  // Coordinates: body > request > country centre.
  let latitude = request.latitude ?? country.latitude ?? 0;
  let longitude = request.longitude ?? country.longitude ?? 0;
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
  const note = cleanText(b.note);
  if (note.length > 300) fields.note = 'Note must be 300 characters or fewer.';
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }

  const cityName = cleanText(request.city_name);
  const approve = db.transaction(() => {
    const existing = region
      ? db
          .prepare(
            `SELECT * FROM cities WHERE country_code = ? AND admin1_id = ? AND lower(name) = lower(?) LIMIT 1`
          )
          .get(country.code, region.id, cityName)
      : db
          .prepare(`SELECT * FROM cities WHERE country_code = ? AND admin1_id IS NULL AND lower(name) = lower(?) LIMIT 1`)
          .get(country.code, cityName);
    let cityId;
    if (existing) {
      cityId = existing.id;
    } else {
      // A new city gets the time zone of the nearest city in its country (or the country's
      // most populous city) so local times keep working for user-submitted locations.
      const timezone = timezoneFor(db, country.code, latitude, longitude);
      const info = db
        .prepare(
          `INSERT INTO cities (country_code, admin1_id, admin2_id, name, ascii_name, search_name, geoname_id, latitude, longitude, population, timezone, source)
           VALUES (?, ?, NULL, ?, ?, ?, NULL, ?, ?, 0, ?, 'user')`
        )
        .run(country.code, region?.id ?? null, cityName, cityName, searchKey(cityName), latitude, longitude, timezone);
      cityId = info.lastInsertRowid;
    }
    db.prepare(
      `UPDATE location_requests
       SET status = 'approved', admin_note = ?, reviewed_by = ?, reviewed_at = datetime('now'), created_city_id = ?
       WHERE id = ?`
    ).run(note || null, req.user.id, cityId, request.id);
    return cityId;
  });
  const cityId = approve();

  const updated = db
    .prepare(
      `SELECT lr.*, c.name AS country_name, a1.name AS admin1_name
       FROM location_requests lr JOIN countries c ON c.code = lr.country_code
       LEFT JOIN admin1 a1 ON a1.id = lr.region_id WHERE lr.id = ?`
    )
    .get(request.id);
  const city = db
    .prepare(
      `SELECT ci.*, a1.name AS region_name, co.name AS country_name FROM cities ci
       LEFT JOIN admin1 a1 ON a1.id = ci.admin1_id LEFT JOIN countries co ON co.code = ci.country_code
       WHERE ci.id = ?`
    )
    .get(cityId);
  res.json({
    request: serializeLocationRequest(db, updated),
    city: {
      id: city.id,
      name: city.name,
      countryCode: city.country_code,
      countryName: city.country_name,
      regionId: city.admin1_id ?? null,
      regionName: city.region_name ?? null,
      latitude: city.latitude,
      longitude: city.longitude,
      source: city.source,
    },
    existed: city.source !== 'user',
  });
});

/** POST /api/admin/location-requests/:id/reject { reason } */
router.post('/location-requests/:id/reject', (req, res) => {
  const db = getDb();
  const request = db.prepare('SELECT * FROM location_requests WHERE id = ?').get(Number(req.params.id));
  if (!request) throw new ApiError(404, 'LOCATION_REQUEST_NOT_FOUND', 'Location request not found.');
  if (request.status !== 'pending') {
    throw new ApiError(409, 'INVALID_STATUS', 'Only pending requests can be rejected.');
  }
  const reason = cleanText(req.body?.reason);
  if (reason.length < 3 || reason.length > 300) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please give a short reason for rejecting this request.', {
      reason: 'Reason must be between 3 and 300 characters.',
    });
  }
  db.prepare(
    `UPDATE location_requests SET status = 'rejected', admin_note = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?`
  ).run(reason, req.user.id, request.id);
  const updated = db
    .prepare(
      `SELECT lr.*, c.name AS country_name, a1.name AS admin1_name
       FROM location_requests lr JOIN countries c ON c.code = lr.country_code
       LEFT JOIN admin1 a1 ON a1.id = lr.region_id WHERE lr.id = ?`
    )
    .get(request.id);
  res.json({ request: serializeLocationRequest(db, updated) });
});

export default router;
