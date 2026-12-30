import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Central configuration. Values can be overridden with environment variables,
 * which keeps tests (temporary DB) and deployment (custom port/secret) simple.
 */
export const config = {
  port: Number(process.env.PORT || 4000),
  dbPath: process.env.DB_PATH || path.join(__dirname, '..', 'data', 'staydirect.db'),
  // Flat platform commission charged on every booking: 3% of the booking subtotal.
  commissionRate: Number(process.env.COMMISSION_RATE || 0.03),
  tokenSecret: process.env.TOKEN_SECRET || 'staydirect-local-dev-secret-change-me',
  tokenTtlHours: Number(process.env.TOKEN_TTL_HOURS || 24 * 7),
  maxNightsPerBooking: 30,
  maxGuestsPerBooking: 12,
  currency: 'CNY',
};
