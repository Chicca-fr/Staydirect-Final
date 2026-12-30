import express from 'express';
import { getDb } from '../db.js';
import { hashPassword, verifyPassword, needsRehash, signToken, requireAuth, verifyToken } from '../auth.js';
import { ApiError, serializeUser, serializeCoupon } from '../utils.js';
import { issueCoupon } from '../rewards.js';
import { queueWelcomeEmail } from '../mailer.js';
import {
  nationalitiesForUser,
  parseNationalityInput,
  parseResidenceInput,
  residenceForUser,
  setUserNationalities,
} from '../geo/service.js';
import { parsePhone, formatPhone } from '../intl/phone.js';
import { normalizeLocale, DEFAULT_LOCALE } from '../intl/locales.js';
import { getCurrency } from '../intl/currencies.js';

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Appends a sign-in / sign-out event to the sessions audit log (never fails the request). */
function logSession(db, userId, event, tokenVersion = 0, req = null) {
  try {
    const ua = req ? String(req.headers['user-agent'] || '').slice(0, 200) : null;
    db.prepare('INSERT INTO sessions (user_id, event, token_version, user_agent) VALUES (?, ?, ?, ?)').run(
      userId, event, Number(tokenVersion || 0), ua
    );
  } catch {
    /* audit logging must never block authentication */
  }
}

/** International phone of a user (null when not set). */
function phoneForUser(db, user) {
  if (!user.phone_e164) return null;
  return {
    countryCode: user.phone_country_code,
    national: user.phone_national,
    e164: user.phone_e164,
    formatted: formatPhone(user.phone_country_code, user.phone_national, db),
  };
}

/**
 * User object returned only to the account owner (register / login / me / profile).
 * Residence, nationalities and phone are personal data: they are never included in public
 * payloads (property listings, reviews, bookings) or in admin aggregates.
 */
function profileFor(db, user) {
  return {
    ...serializeUser(user),
    residence: residenceForUser(db, user),
    nationalities: nationalitiesForUser(db, user.id),
    phone: phoneForUser(db, user),
    locale: user.locale || DEFAULT_LOCALE,
    displayCurrency: user.display_currency || null,
  };
}

/** Validates optional interface preferences (language + display currency). */
function parsePreferences(db, body) {
  const fields = {};
  let locale;
  let displayCurrency;
  if (body.locale !== undefined) {
    if (body.locale === null || body.locale === '') locale = null;
    else {
      const code = normalizeLocale(body.locale);
      if (!code) fields.locale = 'Choose a supported language (en, fr, sw or ar).';
      else locale = code;
    }
  }
  if (body.displayCurrency !== undefined) {
    if (body.displayCurrency === null || body.displayCurrency === '') displayCurrency = null;
    else {
      const row = getCurrency(db, String(body.displayCurrency));
      if (!row) fields.displayCurrency = 'Choose a supported currency.';
      else displayCurrency = row.code;
    }
  }
  return { fields, locale, displayCurrency };
}

/**
 * POST /api/auth/register
 * Creates a guest account, or a partner account (Abode host / Inn partner) that can list properties.
 * Optional personal details: country of residence + city and one or more nationalities
 * (multiple citizenships and statuses such as Stateless are supported). Nationality is kept
 * separate from country of residence and is only collected here and in the profile page.
 */
router.post('/register', (req, res) => {
  const { name, email, password, role = 'guest', partnerType = null } = req.body || {};
  const fields = {};

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 60) {
    fields.name = 'Name must be between 2 and 60 characters.';
  }
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
    fields.email = 'Please enter a valid email address.';
  }
  if (typeof password !== 'string' || password.length < 8) {
    fields.password = 'Password must be at least 8 characters.';
  } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    fields.password = 'Password must contain at least one letter and one number.';
  }
  if (!['guest', 'partner'].includes(role)) {
    fields.role = 'Role must be either guest or partner.';
  }
  if (role === 'partner' && !['abode', 'inn'].includes(partnerType)) {
    fields.partnerType = 'Choose whether you are an Abode host or an Inn partner.';
  }

  // Optional geography (only validated when something was sent).
  const db = getDb();
  const { fields: residenceFields, values: residence } = parseResidenceInput(db, req.body || {});
  const { fields: nationalityFields, ids: nationalityIds } = parseNationalityInput(db, req.body?.nationalities);
  Object.assign(fields, residenceFields, nationalityFields);

  // Optional international phone (dial code + national number), language and display currency.
  const { fields: phoneFields, value: phone } = parsePhone(db, {
    countryCode: req.body?.phoneCountryCode,
    phone: req.body?.phone,
  });
  Object.assign(fields, phoneFields);
  const prefs = parsePreferences(db, req.body || {});
  Object.assign(fields, prefs.fields);

  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.', {
      email: 'This email is already registered. Try signing in instead.',
    });
  }

  const createUser = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, partner_type,
                            residence_country_code, residence_region_id, residence_city_id, residence_city,
                            phone_country_code, phone_national, phone_e164, locale, display_currency)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name.trim(),
        normalizedEmail,
        hashPassword(password),
        role,
        role === 'partner' ? partnerType : null,
        residence?.countryCode ?? null,
        residence?.regionId ?? null,
        residence?.cityId ?? null,
        residence?.cityName ?? null,
        phone?.countryCode ?? null,
        phone?.national ?? null,
        phone?.e164 ?? null,
        prefs.locale ?? null,
        prefs.displayCurrency ?? null
      );
    if (nationalityIds.length) setUserNationalities(db, info.lastInsertRowid, nationalityIds);
    return db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  });
  const user = createUser();

  // Welcome gift for every new account: a 10% coupon (max ¥100 off) + a welcome email.
  const welcomeCoupon = issueCoupon(db, user.id, {
    label: 'Welcome gift: 10% off (max ¥100)',
    kind: 'percent',
    value: 10,
    minSpend: 30000,
    maxDiscount: 10000,
    source: 'welcome',
    expiresDays: 90,
  });
  queueWelcomeEmail(db, user, welcomeCoupon);
  logSession(db, user.id, 'register', user.token_version, req);

  res.status(201).json({
    token: signToken(user),
    user: profileFor(db, user),
    welcomeCoupon: serializeCoupon(welcomeCoupon),
  });
});

/** POST /api/auth/login */
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const fields = {};
  if (typeof email !== 'string' || !email.trim()) fields.email = 'Email is required.';
  if (typeof password !== 'string' || !password) fields.password = 'Password is required.';
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please enter your email and password.', fields);
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }
  // Transparent upgrade: hashes created with older scrypt parameters are re-hashed on login.
  if (needsRehash(user.password_hash)) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), user.id);
  }
  logSession(db, user.id, 'login', user.token_version, req);
  res.json({ token: signToken(user), user: profileFor(db, user) });
});

/**
 * POST /api/auth/logout — server-side revocation.
 * Increments the account's token version, so the bearer token used for this request (and every
 * other token issued before the logout) is rejected from now on. The token itself is stateless
 * (HMAC-signed); revocation is checked in verifyToken() against users.token_version.
 */
router.post('/logout', (req, res) => {
  const db = getDb();
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (payload) {
    db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(payload.sub);
    const row = db.prepare('SELECT token_version FROM users WHERE id = ?').get(payload.sub);
    logSession(db, payload.sub, 'logout', row?.token_version || 0, req);
  }
  // Idempotent: logging out without a valid token still succeeds (the client clears its state).
  res.json({ ok: true, revoked: Boolean(payload) });
});

/** GET /api/auth/me — the signed-in account with its own residence and nationalities. */
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: profileFor(getDb(), req.user) });
});

/**
 * PUT /api/auth/profile — update the signed-in account's own profile.
 * Only the account owner can read or change their residence and nationalities.
 * Sending any residence key replaces the residence (send empty strings to clear it);
 * sending `nationalities` replaces the list ([] clears it); omitting them keeps them.
 */
router.put('/profile', requireAuth, (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const fields = {};

  let nextName = req.user.name;
  if (b.name !== undefined) {
    if (typeof b.name !== 'string' || b.name.trim().length < 2 || b.name.trim().length > 60) {
      fields.name = 'Name must be between 2 and 60 characters.';
    } else {
      nextName = b.name.trim();
    }
  }

  const hasResidenceKeys = ['residenceCountry', 'residenceRegionId', 'residenceCityId', 'residenceCity'].some((k) => k in b);
  let residence = null;
  if (hasResidenceKeys) {
    const parsed = parseResidenceInput(db, b);
    Object.assign(fields, parsed.fields);
    residence = parsed.values;
  }

  let nationalityIds = null;
  if ('nationalities' in b) {
    const parsed = parseNationalityInput(db, b.nationalities);
    Object.assign(fields, parsed.fields);
    nationalityIds = parsed.ids;
  }

  // International phone, language and display currency (optional; omit a key to keep it).
  const hasPhoneKeys = 'phone' in b || 'phoneCountryCode' in b;
  let phone = null;
  if (hasPhoneKeys) {
    const parsed = parsePhone(db, { countryCode: b.phoneCountryCode, phone: b.phone });
    Object.assign(fields, parsed.fields);
    phone = parsed.value; // null clears the stored number
  }
  const prefs = parsePreferences(db, b);
  Object.assign(fields, prefs.fields);

  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  }

  const save = db.transaction(() => {
    if (hasResidenceKeys) {
      db.prepare(
        `UPDATE users SET name = ?, residence_country_code = ?, residence_region_id = ?, residence_city_id = ?, residence_city = ?
         WHERE id = ?`
      ).run(
        nextName,
        residence?.countryCode ?? null,
        residence?.regionId ?? null,
        residence?.cityId ?? null,
        residence?.cityName ?? null,
        req.user.id
      );
    } else {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(nextName, req.user.id);
    }
    if (hasPhoneKeys) {
      db.prepare('UPDATE users SET phone_country_code = ?, phone_national = ?, phone_e164 = ? WHERE id = ?').run(
        phone?.countryCode ?? null,
        phone?.national ?? null,
        phone?.e164 ?? null,
        req.user.id
      );
    }
    if (prefs.locale !== undefined) {
      db.prepare('UPDATE users SET locale = ? WHERE id = ?').run(prefs.locale, req.user.id);
    }
    if (prefs.displayCurrency !== undefined) {
      db.prepare('UPDATE users SET display_currency = ? WHERE id = ?').run(prefs.displayCurrency, req.user.id);
    }
    if (nationalityIds !== null) setUserNationalities(db, req.user.id, nationalityIds);
  });
  save();

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: profileFor(db, user) });
});

/**
 * POST /api/auth/password — change the signed-in account's password.
 * Requires the current password. On success every other token is invalidated (token_version is
 * incremented) and a fresh token is returned so the current device stays signed in.
 */
router.post('/password', requireAuth, (req, res) => {
  const db = getDb();
  const { currentPassword, newPassword } = req.body || {};
  const fields = {};
  if (typeof currentPassword !== 'string' || !currentPassword) fields.currentPassword = 'Enter your current password.';
  if (typeof newPassword !== 'string' || newPassword.length < 8) fields.newPassword = 'Password must be at least 8 characters.';
  else if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) fields.newPassword = 'Password must contain at least one letter and one number.';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields.', fields);
  if (!verifyPassword(currentPassword, req.user.password_hash)) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Your current password is incorrect.', { currentPassword: 'Incorrect password.' });
  }
  db.prepare("UPDATE users SET password_hash = ?, token_version = token_version + 1, password_changed_at = datetime('now') WHERE id = ?")
    .run(hashPassword(newPassword), req.user.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  logSession(db, user.id, 'password_change', user.token_version, req);
  res.json({ token: signToken(user), user: profileFor(db, user) });
});

export default router;
