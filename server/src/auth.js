import crypto from 'node:crypto';
import { config } from './config.js';
import { getDb } from './db.js';
import { ApiError, serializeUser } from './utils.js';

/* ---------------------------- Passwords (scrypt) ---------------------------- */

/**
 * Cost parameters for new password hashes (OWASP-style interactive login: N = 32768, r = 8, p = 3).
 * Stored hashes are prefixed with "scrypt$N$r$p$" so the parameters can be raised later without
 * invalidating existing accounts. Hashes created before v9 ("salt:hash", Node defaults N=16384,
 * r=8, p=1) still verify and are re-hashed on the next successful login.
 */
export const SCRYPT = { N: 32768, r: 8, p: 3, keylen: 64 };
const SCRYPT_MAX_MEM = 128 * 1024 * 1024;

function scrypt(password, salt, N, r, p, keylen = SCRYPT.keylen) {
  return crypto.scryptSync(password, salt, keylen, { N, r, p, maxmem: SCRYPT_MAX_MEM });
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const { N, r, p } = SCRYPT;
  const hash = scrypt(password, salt, N, r, p).toString('hex');
  return `scrypt$${N}$${r}$${p}$${salt}$${hash}`;
}

/** True when a stored hash needs to be upgraded to the current scrypt parameters. */
export function needsRehash(stored) {
  return !String(stored || '').startsWith(`scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$`);
}

export function verifyPassword(password, stored) {
  const value = String(stored || '');
  if (value.startsWith('scrypt$')) {
    const [, n, r, p, salt, hash] = value.split('$');
    if (!n || !r || !p || !salt || !hash) return false;
    let candidate;
    try {
      candidate = scrypt(password, salt, Number(n), Number(r), Number(p), Buffer.from(hash, 'hex').length || SCRYPT.keylen);
    } catch {
      return false;
    }
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  }
  // Legacy format (v1–v8): "salt:hexHash" produced with Node's default scrypt parameters.
  const [salt, hash] = value.split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

/* ------------------------- Stateless HMAC session tokens ------------------------- */
/* A token is base64url(payload).base64url(hmacSHA256(payload)). No extra dependency. */

const b64url = (buf) => Buffer.from(buf).toString('base64url');

export function signToken(user) {
  // `tv` = the user's token version at sign-in. Logging out increments users.token_version, so
  // every token issued before the logout is rejected by verifyToken() even though it is still
  // within its 7-day lifetime (server-side revocation without a session table).
  const payload = {
    sub: user.id,
    role: user.role,
    tv: Number(user.token_version || 0),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + config.tokenTtlHours * 3600,
  };
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac('sha256', config.tokenSecret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', config.tokenSecret).update(body).digest();
  let provided;
  try {
    provided = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    // Revocation check: a token signed before the last logout carries an older `tv` (or none).
    const row = getDb().prepare('SELECT token_version, password_changed_at FROM users WHERE id = ?').get(payload.sub);
    if (!row) return null;
    if (Number(payload.tv || 0) !== Number(row.token_version || 0)) return null;
    if (row.password_changed_at && (payload.iat || 0) < Math.floor(Date.parse(row.password_changed_at) / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

/* ------------------------------ Express middleware ------------------------------ */

/** Requires a valid `Authorization: Bearer <token>` header and loads the fresh user row. */
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) return next(new ApiError(401, 'UNAUTHENTICATED', 'Please sign in to continue.'));

  const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
  if (!user) return next(new ApiError(401, 'UNAUTHENTICATED', 'Your session is no longer valid. Please sign in again.'));

  req.user = user;
  req.publicUser = serializeUser(user);
  return next();
}

/** Must be used after requireAuth. */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
    }
    return next();
  };
}

/**
 * Loads req.user when a valid token is present, but lets anonymous requests through.
 * Used by endpoints that personalise their answer when signed in (recommendations, profile-aware
 * currency/language hints) while staying public.
 */
export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (payload) {
    const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    if (user) {
      req.user = user;
      req.publicUser = serializeUser(user);
    }
  }
  return next();
}
